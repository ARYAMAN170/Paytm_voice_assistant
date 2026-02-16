from fastapi import FastAPI, UploadFile, File, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func
from dotenv import load_dotenv
from pydantic import BaseModel
# Import our modules
import models, database
from services import sarvam_services, groq_services,transaction_service
from datetime import datetime, time

# Load API Keys
load_dotenv()

# Create DB Tables
models.Base.metadata.create_all(bind=database.engine)

app = FastAPI(title="Digital Munshi API")

# Allow React Native app to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# 1. THE "BRAIN" ENDPOINT (Voice Command)
# ==========================================
@app.post("/api/v1/voice-command")
async def process_voice(file: UploadFile = File(...), db: Session = Depends(database.get_db)):
    """
    The Master Endpoint (Refactored).
    1. Transcribes Audio
    2. Routes Intent
    3. Delegates to Transaction Service (Logic Layer)
    4. Generates Audio Response
    """

    # 1. READ & TRANSCRIBE
    file_bytes = await file.read()
    transcript, language_code = sarvam_services.transcribe_audio(file_bytes, file.filename)
    if not transcript:
        raise HTTPException(status_code=500, detail="Failed to transcribe audio")

    # 2. PROCESS INTENT (GROQ)
    ai_result = groq_services.process_voice_command(transcript)
    intent = ai_result.get("intent")
    data = ai_result.get("data", {})

    # 3. DELEGATE TO SERVICE LAYER (The Critical Fix)
    result_payload = {}
    if intent == "add_transaction":
        result_payload = transaction_service.handle_add_transaction(db, data, language_code)
    elif intent == "time_query":
        result_payload = transaction_service.handle_time_query(db, data, language_code)
    elif intent == "simple_query":
        result_payload = transaction_service.handle_simple_query(db, data, language_code)
    else:
        # Fallback for unknown intents
        result_payload = {
            "status": "error",
            "voice_reply": "Sorry, I didn't understand that request."
        }

    # Check for errors from the service layer
    if result_payload.get("status") == "error":
        response_payload = {
            "status": "error",
            "transcript": transcript,
            "intent": intent,
            "voice_reply": result_payload.get("voice_reply", "Done."),
            "data": result_payload.get("data") # This carries the 'candidates' for the UI!
        }
    else:
        response_payload = {
            "status": result_payload.get("status", "success"),
            "transcript": transcript,
            "intent": intent,
            "voice_reply": result_payload.get("voice_reply", "Done."),
            "data": result_payload.get("data") # This carries the 'candidates' for the UI!
        }

    # 5. GENERATE AUDIO (TTS)
    # Only generate audio if there is a reply text
    if response_payload["voice_reply"]:
        response_payload["audio_base64"] = sarvam_services.text_to_speech(response_payload["voice_reply"])
    else:
        response_payload["audio_base64"] = None

    return response_payload

# ==========================================
# 2. DASHBOARD ENDPOINT (Dynamic Filtering)
# ==========================================
@app.get("/api/v1/dashboard")
def get_dashboard_stats(
        filter_type: str = "today",  # today, week, month
        db: Session = Depends(database.get_db)
):
    """
    Returns Sales, Credit, and Cash stats based on filter.
    """
    now = datetime.now(datetime.UTC)
    start_timestamp = None

    if filter_type == "today":
        start_timestamp = datetime(now.year, now.month, now.day)
    elif filter_type == "week":
        # Approximate last 7 days
        start_timestamp = now.replace(hour=0, minute=0, second=0)  # Reset time part
        # Logic to subtract 7 days would go here using timedelta
        # Keeping it simple for snippet: just returns all time for now if not today

    query = db.query(models.Transaction)

    if start_timestamp:
        query = query.filter(models.Transaction.timestamp >= start_timestamp)

    filtered_tx = query.all()

    total_sales = sum(tx.amount for tx in filtered_tx if tx.type == "credit_given")
    cash_collected = sum(tx.amount for tx in filtered_tx if tx.type == "payment_received")

    return {
        "filter": filter_type,
        "metrics": {
            "total_sales": total_sales,
            "cash_collected": cash_collected
        }
    }


class CustomerUpdate(BaseModel):
    name: str


@app.put("/api/v1/customers/{customer_id}")
def update_customer_name(customer_id: int, update_data: CustomerUpdate, db: Session = Depends(database.get_db)):
    """
    Fix a misspelled customer name.
    Example: Change "Raj" (id: 5) -> "Raju"
    """
    customer = db.query(models.Customer).filter(models.Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    old_name = customer.name
    customer.name = update_data.name
    db.commit()

    return {"status": "success", "message": f"Renamed {old_name} to {customer.name}"}

@app.get("/api/v1/customers")
def get_customers(db: Session = Depends(database.get_db)):
    # Returns customers sorted by who owes the most (descending)
    return db.query(models.Customer).order_by(models.Customer.current_balance.desc()).all()


class TransactionUpdate(BaseModel):
    amount: float
    description: str


@app.put("/api/v1/transactions/{transaction_id}")
def update_transaction(transaction_id: int, update_data: TransactionUpdate, db: Session = Depends(database.get_db)):
    """
    Edit a transaction and auto-correct the customer's balance.
    """
    # 1. Find the transaction
    tx = db.query(models.Transaction).filter(models.Transaction.id == transaction_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")

    # 2. Find the associated customer
    customer = db.query(models.Customer).filter(models.Customer.id == tx.customer_id).first()

    # 3. REVERSE the old effect on balance
    # If it was credit given, we remove that amount from balance
    if tx.type == "credit_given":
        customer.current_balance -= tx.amount
    elif tx.type == "payment_received":
        customer.current_balance += tx.amount

    # 4. APPLY the NEW effect on balance
    tx.amount = update_data.amount  # Update tx object
    tx.description = update_data.description

    if tx.type == "credit_given":
        customer.current_balance += tx.amount
    elif tx.type == "payment_received":
        customer.current_balance -= tx.amount

    db.commit()

    return {
        "status": "success",
        "message": "Transaction updated and balance recalculated.",
        "new_balance": customer.current_balance
    }


@app.get("/api/v1/recent-transactions")
def get_recent_transactions(limit: int = 20, db: Session = Depends(database.get_db)):
    """
    Fetches the latest transactions with Customer Names for the UI.
    """
    # Query Transactions + Join with Customer table to get names
    results = db.query(
        models.Transaction,
        models.Customer.name.label("customer_name")
    ).join(
        models.Customer, models.Transaction.customer_id == models.Customer.id
    ).order_by(
        models.Transaction.timestamp.desc()
    ).limit(limit).all()

    # Format the output nicely for JSON
    response_data = []
    for tx, cust_name in results:
        response_data.append({
            "id": tx.id,
            "amount": tx.amount,
            "type": tx.type,  # 'credit_given' or 'payment_received'
            "date": tx.timestamp.strftime("%Y-%m-%d %H:%M"),  # Formatting date
            "description": tx.description,
            "customer_name": cust_name,  # Critical for UI
            "customer_id": tx.customer_id
        })

    return response_data


@app.get("/api/v1/customers/{customer_id}")
def get_customer_details(customer_id: int, db: Session = Depends(database.get_db)):
    """
    Get a single customer's details and their full transaction history.
    """
    # 1. Fetch Customer Profile
    customer = db.query(models.Customer).filter(models.Customer.id == customer_id).first()

    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    # 2. Fetch their Transactions (Newest first)
    transactions = db.query(models.Transaction).filter(
        models.Transaction.customer_id == customer_id
    ).order_by(models.Transaction.timestamp.desc()).all()

    # 3. Return combined data
    return {
        "customer": {
            "id": customer.id,
            "name": customer.name,
            "phone": customer.phone,
            "current_balance": customer.current_balance
        },
        "transactions": transactions
    }


@app.get("/api/v1/analytics/daily-stats")
def get_daily_stats(db: Session = Depends(database.get_db)):
    """
    Returns today's stats with robust date filtering.
    """
    # 1. Get accurate Start and End of "Today"
    # Note: If your server is UTC, this works. If local, ensure alignment.
    today = datetime.utcnow().date()
    start_of_day = datetime.combine(today, time.min)
    end_of_day = datetime.combine(today, time.max)

    # 2. Query ALL transactions for today
    todays_txs = db.query(models.Transaction).filter(
        models.Transaction.timestamp >= start_of_day,
        models.Transaction.timestamp <= end_of_day
    ).all()

    # 3. Calculate Stats Manually (Python side is safer for small data than SQL grouping)
    cash_collected = 0.0
    credit_given = 0.0  # This is "Sales" (Udhaar)

    for tx in todays_txs:
        if tx.type == "payment_received":
            cash_collected += tx.amount
        elif tx.type == "credit_given":
            credit_given += tx.amount

    # Mock Online Data
    online_collected = 8000.0

    # 4. Total Cash Flow (Cash In + Online In)
    total_collected = cash_collected + online_collected

    return {
        "status": "success",
        "date": str(today),
        "total_collected": total_collected,
        "cash_collected": cash_collected,  # Money IN (Collection)
        "online_collected": online_collected,
        "credit_given_today": credit_given,  # Money OUT (Sales/Udhaar)
        "transaction_count": len(todays_txs)
    }

class NewCustomerTransaction(BaseModel):
    name: str       # The edited name from the UI Input box (e.g., "Nitin")
    amount: float   # From the previous draft response
    type: str       # "credit_given" or "payment_received"
    mode: str = "cash" # Default to cash
@app.post("/api/v1/transactions/new-customer")
def create_customer_and_transaction(
        tx_data: NewCustomerTransaction,
        db: Session = Depends(database.get_db)
):
    """
    Called when the user clicks 'Save & Add Transaction' in the popup.
    1. Creates the new customer 'Nitin'.
    2. Immediately adds the transaction.
    """
    # 1. Create the Customer
    new_customer = models.Customer(name=tx_data.name, current_balance=0.0)
    db.add(new_customer)
    db.commit()
    db.refresh(new_customer)

    # 2. Add the Transaction
    if tx_data.type == "credit_given":
        new_customer.current_balance += tx_data.amount
    elif tx_data.type == "payment_received":
        new_customer.current_balance -= tx_data.amount

    new_tx = models.Transaction(
        customer_id=new_customer.id,
        amount=tx_data.amount,
        type=tx_data.type,
        description="Voice Entry (New Customer)"
    )
    db.add(new_tx)
    db.commit()

    # 3. Return Success to close the modal
    return {
        "status": "success",
        "message": f"Created {tx_data.name} and added transaction.",
        "new_balance": new_customer.current_balance
    }
# 1. Define the Schema (If not already defined)
class ManualTransactionRequest(BaseModel):
    customer_id: int
    amount: float
    type: str          # "credit_given" or "payment_received"
    mode: str = "cash" # Default to cash for manual confirmations

# 2. The Endpoint
@app.post("/api/v1/transactions")
def add_transaction_manual(
    tx_data: ManualTransactionRequest,
    db: Session = Depends(database.get_db)
):
    """
    Called when the user selects an EXISTING customer from the
    'Did you mean...?' list to resolve ambiguity.
    """
    # 1. Fetch the Customer
    customer = db.query(models.Customer).filter(models.Customer.id == tx_data.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    # 2. Update Balance
    if tx_data.type == "credit_given":
        customer.current_balance += tx_data.amount
    elif tx_data.type == "payment_received":
        customer.current_balance -= tx_data.amount

    # 3. Create Transaction Record
    new_tx = models.Transaction(
        customer_id=customer.id,
        amount=tx_data.amount,
        type=tx_data.type,
        description="Voice Entry (Confirmed Manually)"
    )
    db.add(new_tx)
    db.commit()
    db.refresh(customer)

    return {
        "status": "success",
        "voice_reply": f"Done. Added {int(tx_data.amount)} to {customer.name}.",
        "new_balance": customer.current_balance
    }