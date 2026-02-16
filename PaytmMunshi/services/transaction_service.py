from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta
from rapidfuzz import process, fuzz
import models

# ==========================================
# 0. LANGUAGE DICTIONARIES (TEMPLATES)
# ==========================================
RESPONSE_TEMPLATES = {
    "en-IN": {
        "ask_name": "Who is this for?",
        "ask_amount": "I missed the amount. How much?",
        "ask_confirm_new": "New customer {name}. Check spelling?",
        "ask_confirm_fuzzy": "Is this a new customer, {name}?",
        "auto_correct": "Correcting {old} to {new}. ",
        "credit_success": "Done. Added {amount} to {name}'s account. New balance: {balance}.",
        "payment_success": "Received {amount} from {name}. Remaining balance: {balance}.",
        "error_system": "System error.",
        "error_general": "Something went wrong.",
        "time_query_success": "In that period, you gave {credit} credit and collected {payment} rupees.",
        "time_query_error": "I had trouble calculating the dates.",
        "simple_query_balance": "{name} currently owes you {balance} rupees.",
        "simple_query_not_found": "I couldn't find a customer named {name}.",
        "simple_query_highest": "{name} owes the most: {balance} rupees.",
        "simple_query_empty": "Your ledger is empty."
    },
    "hi-IN": {
        "ask_name": "Yeh kiske liye likhna hai?",
        "ask_amount": "Kitne rupay likhne hain?",
        "ask_confirm_new": "Kya yeh naya customer {name} hai?",
        "ask_confirm_fuzzy": "Kya yeh naya customer {name} hai?",
        "auto_correct": "{old} ko {new} kar diya. ",
        "credit_success": "Theek hai. {name} ke khaate mein {amount} likh diye. Balance hai {balance}.",
        "payment_success": "Badhiya. {name} se {amount} mil gaye. Ab balance hai {balance}.",
        "error_system": "System error.",
        "error_general": "Kuch gadbad ho gayi.",
        "time_query_success": "Uss samay mein, {credit} ka udhaar diya aur {payment} rupay wapas aaye.",
        "time_query_error": "Mujhe tareekh samajhne mein dikkat huyi.",
        "simple_query_balance": "{name} ke naam par {balance} rupay baaki hain.",
        "simple_query_not_found": "{name} naam ka customer nahi mila.",
        "simple_query_highest": "Sabse zyada udhaar {name} par hai: {balance} rupay.",
        "simple_query_empty": "Abhi koi hisaab nahi hai."
    }
}


def get_msg(lang_code, key, **kwargs):
    """
    Helper to fetch the correct string and format it.
    Falls back to 'en-IN' if the language code isn't found.
    """
    # Default to English if lang_code is missing or invalid
    templates = RESPONSE_TEMPLATES.get(lang_code, RESPONSE_TEMPLATES["en-IN"])
    msg = templates.get(key, "")
    return msg.format(**kwargs)


# ==========================================
# 1. HANDLE "ADD TRANSACTION" INTENT
# ==========================================
def handle_add_transaction(db: Session, data: dict, language_code: str = "en-IN"):
    name = data.get("customer_name")
    amount = data.get("amount")
    t_type = data.get("type")

    # Validation
    invalid_names = ["him", "her", "them", "unknown", None, ""]

    if not name or name.lower() in invalid_names:
        return {
            "status": "incomplete_info",
            "voice_reply": get_msg(language_code, "ask_name"),
            "data": None
        }
    if not amount:
        return {
            "status": "incomplete_info",
            "voice_reply": get_msg(language_code, "ask_amount"),
            "data": None
        }

    # ==========================================
    # 1. EXACT MATCH (Case-Insensitive)
    # ==========================================
    exact_match = db.query(models.Customer).filter(func.lower(models.Customer.name) == name.lower()).first()

    final_customer = None
    execute_transaction = False
    reply_prefix = ""

    if exact_match:
        final_customer = exact_match
        execute_transaction = True
    else:
        # ==========================================
        # 2. FUZZY MATCHING (Check for Typos)
        # ==========================================
        all_customers = db.query(models.Customer).all()
        customer_map = {c.name: c for c in all_customers}
        all_names = list(customer_map.keys())

        # If DB is empty, we MUST ask to create
        if not all_names:
            return {
                "status": "requires_confirmation",
                "voice_reply": get_msg(language_code, "ask_confirm_new", name=name),
                "data": {
                    "intent": "confirm_new_customer",
                    "draft_amount": amount,
                    "draft_type": t_type,
                    "candidates": [],
                    "new_customer_name": name
                }
            }

        # Check for similar names
        match = process.extractOne(name, all_names, scorer=fuzz.WRatio)
        best_name = match[0]
        score = match[1]

        if score >= 90:
            # 3. HIGH CONFIDENCE AUTO-CORRECT
            final_customer = customer_map[best_name]
            execute_transaction = True
            # Optional: Add prefix saying "Correcting A to B"
            reply_prefix = get_msg(language_code, "auto_correct", old=name, new=best_name)

        else:
            # 4. LOW CONFIDENCE / NEW USER -> ASK UI
            candidates = []
            results = process.extract(name, all_names, limit=3, scorer=fuzz.WRatio)
            for match_name, match_score, _ in results:
                if match_score > 50:
                    c_obj = customer_map[match_name]
                    candidates.append({"id": c_obj.id, "name": c_obj.name, "score": match_score})

            return {
                "status": "requires_confirmation",
                "voice_reply": get_msg(language_code, "ask_confirm_fuzzy", name=name),
                "data": {
                    "intent": "confirm_new_customer",
                    "draft_amount": amount,
                    "draft_type": t_type,
                    "candidates": candidates,
                    "new_customer_name": name
                }
            }

    # ==========================================
    # 5. EXECUTION (Only runs if Exact or >90% Match)
    # ==========================================
    if execute_transaction and final_customer:
        try:
            amount = float(amount)
            if t_type == "credit_given":
                final_customer.current_balance += amount
                msg_key = "credit_success"
            elif t_type == "payment_received":
                final_customer.current_balance -= amount
                msg_key = "payment_success"
            else:
                # Default fallback if type is unknown (assume credit)
                final_customer.current_balance += amount
                msg_key = "credit_success"

            new_tx = models.Transaction(
                customer_id=final_customer.id,
                amount=amount,
                type=t_type,
                description="Voice Entry"
            )
            db.add(new_tx)
            db.commit()
            db.refresh(final_customer)

            # Generate the localized success message
            success_msg = get_msg(language_code, msg_key,
                                  name=final_customer.name,
                                  amount=int(amount),
                                  balance=int(final_customer.current_balance))

            final_reply = reply_prefix + success_msg

            return {
                "status": "success",
                "voice_reply": final_reply,
                "data": {"new_balance": final_customer.current_balance}
            }
        except Exception as e:
            print(f"Error: {e}")
            return {"status": "error", "voice_reply": get_msg(language_code, "error_system")}

    return {"status": "error", "voice_reply": get_msg(language_code, "error_general")}


# ==========================================
# 2. HANDLE "TIME QUERY" INTENT
# ==========================================
def handle_time_query(db: Session, data: dict, language_code: str = "en-IN"):
    start_str = data.get("start")
    end_str = data.get("end")

    if not start_str or not end_str:
        return {"voice_reply": get_msg(language_code, "time_query_error")}

    try:
        start_dt = datetime.strptime(start_str, "%Y-%m-%d %H:%M:%S")
        end_dt = datetime.strptime(end_str, "%Y-%m-%d %H:%M:%S")

        # Adjust timezone if needed (e.g. UTC to IST)
        # start_dt = start_dt - timedelta(hours=5, minutes=30)
        # end_dt = end_dt - timedelta(hours=5, minutes=30)

        txs = db.query(models.Transaction).filter(
            models.Transaction.timestamp >= start_dt,
            models.Transaction.timestamp <= end_dt
        ).all()

        total_sales = sum(t.amount for t in txs if t.type == "credit_given")
        total_recovered = sum(t.amount for t in txs if t.type == "payment_received")

        reply = get_msg(language_code, "time_query_success",
                        credit=int(total_sales),
                        payment=int(total_recovered))

        return {
            "status": "success",
            "voice_reply": reply,
            "data": {"total_sales": total_sales, "total_recovered": total_recovered, "count": len(txs)}
        }
    except Exception:
        return {"status": "error", "voice_reply": get_msg(language_code, "time_query_error")}


# ==========================================
# 3. HANDLE "SIMPLE QUERY" INTENT
# ==========================================
def handle_simple_query(db: Session, data: dict, language_code: str = "en-IN"):
    target_name = data.get("name")

    if target_name:
        customer = db.query(models.Customer).filter(models.Customer.name == target_name).first()
        if customer:
            reply = get_msg(language_code, "simple_query_balance",
                            name=target_name,
                            balance=int(customer.current_balance))
            return {"voice_reply": reply}
        else:
            reply = get_msg(language_code, "simple_query_not_found", name=target_name)
            return {"voice_reply": reply}
    else:
        # Highest debtor logic
        highest = db.query(models.Customer).order_by(models.Customer.current_balance.desc()).first()
        if highest:
            reply = get_msg(language_code, "simple_query_highest",
                            name=highest.name,
                            balance=int(highest.current_balance))
            return {"voice_reply": reply}
        else:
            return {"voice_reply": get_msg(language_code, "simple_query_empty")}