import os
import json
from datetime import datetime
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

# Initialize Groq Client
# Ensure GROQ_API_KEY is in your .env file
client = Groq(api_key=os.environ.get("GROQ_API_KEY"))


# ==========================================
# 1. THE ROUTER (The Traffic Cop)
# ==========================================
def identify_intent(user_text: str):
    """
    Decides which category the user's request falls into.
    """
    system_prompt = """
    Classify the user's intent into ONE of these categories:
    1. "add_transaction" -> User wants to record a sale, credit, or payment (e.g., "Raju 500 udhaar", "Write 200 for Sharma").
    2. "time_query" -> User asks for history/stats with a time element (e.g., "Show me sales of last week", "Profit today after 5pm", "Kal ka hisaab").
    3. "simple_query" -> General questions about entities (e.g., "Who owes me the most?", "What is Raju's balance?").
    4. "unknown" -> Gibberish or unrelated.

    Output strictly valid JSON: {"intent": "category_name"}
    """

    try:
        completion = client.chat.completions.create(
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_text}
            ],
            model="openai/gpt-oss-20b",  # Intelligent enough for classification
            temperature=0,
            response_format={"type": "json_object"}
        )
        return json.loads(completion.choices[0].message.content).get("intent")
    except Exception as e:
        print(f"Router Error: {e}")
        return "unknown"


# ==========================================
# 2. WORKER A: The Accountant (Transaction Data)
# ==========================================
def extract_transaction_details(user_text: str):
    """
    Extracts Name, Amount, and Type from the text.
    """
    system_prompt = """
    Extracts Name, Amount, and Type.
    Assumption: All voice entries are CASH or CREDIT.
    """
    system_prompt = """
    You are an AI accountant. Extract transaction details:
    1. customer_name
    2. amount
    3. type ("credit_given" or "payment_received")
    
    CRITICAL RULES FOR "TYPE":
    - If customer GAVE money (e.g., "Raju gave 500", "Received 200"), type is "payment_received".
    - If shopkeeper GAVE goods/money (e.g., "Gave Raju 500", "500 udhaar", "Credit to Amit"), type is "credit_given".
    
    Input: "Raju gave 500" -> Output: {"customer_name": "Raju", "amount": 500, "type": "payment_received"}
    Input: "Raju took 500" -> Output: {"customer_name": "Raju", "amount": 500, "type": "credit_given"}
    
    Output strictly VALID JSON.
    """

    completion = client.chat.completions.create(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_text}
        ],
        model="openai/gpt-oss-20b",
        temperature=0,
        response_format={"type": "json_object"}
    )
    return json.loads(completion.choices[0].message.content)


# ==========================================
# 3. WORKER B: The Analyst (Time Calculations)
# ==========================================
def extract_time_constraints(user_text: str):
    """
    Calculates exact start/end timestamps based on the user's query relative to NOW.
    """
    # Get current server time so the AI has a reference point
    current_time_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    current_day = datetime.now().strftime("%A")  # e.g., "Monday"

    system_prompt = f"""
    Current Reference Time: {current_time_str} ({current_day})

    The user is asking for data based on a time range.
    Calculate the precise 'start' and 'end' timestamps formatted as 'YYYY-MM-DD HH:MM:SS'.

    Rules:
    - "Today" -> Start: Today 00:00:00, End: Today 23:59:59
    - "Yesterday" -> Start: Yesterday 00:00:00, End: Yesterday 23:59:59
    - "Last 2 hours" -> Start: [Now - 2h], End: [Now]
    - "Today after 5pm" -> Start: Today 17:00:00, End: Today 23:59:59

    Output strictly VALID JSON: {{"start": "YYYY-MM-DD HH:MM:SS", "end": "YYYY-MM-DD HH:MM:SS"}}
    """

    completion = client.chat.completions.create(
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_text}
        ],
        model="openai/gpt-oss-20b",
        temperature=0,
        response_format={"type": "json_object"}
    )
    #print(completion.choices[0].message.content)
    return json.loads(completion.choices[0].message.content)


# ==========================================
# 4. WORKER C: The Information Desk (Entity Extraction)
# ==========================================
def extract_entity_for_query(user_text: str):
    """
    Just finds who the user is talking about for simple queries.
    """
    system_prompt = """
    Extract the entity name (person) from the query.

    You MUST output valid JSON.

    Input: "How much does Raju owe?" -> Output: {"name": "Raju"}
    Input: "Who owes the most?" -> Output: {"name": null}
    """

    completion = client.chat.completions.create(
        messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": user_text}],
        model="openai/gpt-oss-120b",  # <--- FIXED: Use a valid Groq model
        temperature=0,
        response_format={"type": "json_object"}
    )
    return json.loads(completion.choices[0].message.content)


# ==========================================
# 5. THE ORCHESTRATOR (Main Function)
# ==========================================
def process_voice_command(user_text: str):
    """
    This is the ONLY function main.py calls.
    It routes the text to the right worker and returns a standardized response.
    """
    print(f"🧠 AI Processing: '{user_text}'")

    # Step 1: Identify Intent
    intent = identify_intent(user_text)
    print(f"🚦 Router Decision: {intent}")

    response = {
        "intent": intent,
        "data": {},
        "original_text": user_text
    }

    try:
        # Step 2: Route to Specialist
        if intent == "add_transaction":
            response["data"] = extract_transaction_details(user_text)

        elif intent == "time_query":
            response["data"] = extract_time_constraints(user_text)

        elif intent == "simple_query":
            response["data"] = extract_entity_for_query(user_text)

        # "unknown" intent returns empty data

    except Exception as e:
        print(f"❌ Worker Error: {e}")
        response["intent"] = "error"

    return response