from database import SessionLocal, engine
import models
import sys
from services.sarvam_services import transcribe_audio
# Ensure models are loaded
models.Base.metadata.create_all(bind=engine)


def list_and_delete():
    db = SessionLocal()

    try:
        # 1. Fetch all customers
        customers = db.query(models.Customer).order_by(models.Customer.id).all()

        if not customers:
            print("\n⚠️  Database is empty. No customers to delete.")
            return

        print("\n--- 📋 CURRENT CUSTOMER LIST ---")
        print(f"{'ID':<5} | {'Name':<20} | {'Balance':<10}")
        print("-" * 45)

        for c in customers:
            print(f"{c.id:<5} | {c.name:<20} | {c.current_balance:<10}")
        print("-" * 45)

        # 2. Ask for Input
        user_input = input("\nEnter Customer ID to DELETE (or 'q' to quit): ")

        if user_input.lower() == 'q':
            print("Exiting...")
            return

        try:
            c_id = int(user_input)
        except ValueError:
            print("❌ Invalid ID. Please enter a number.")
            return

        # 3. Find and Delete
        customer_to_delete = db.query(models.Customer).filter(models.Customer.id == c_id).first()

        if customer_to_delete:
            # Confirm
            confirm = input(f"⚠️  Are you sure you want to delete '{customer_to_delete.name}'? (y/n): ")
            if confirm.lower() == 'y':
                # Optional: Delete transactions first to avoid Foreign Key errors
                # (depending on your DB setup, this is safer)
                num_txs = db.query(models.Transaction).filter(models.Transaction.customer_id == c_id).delete()

                db.delete(customer_to_delete)
                db.commit()
                print(f"✅ Successfully deleted '{customer_to_delete.name}' and {num_txs} transactions.")
            else:
                print("❌ Deletion cancelled.")
        else:
            print(f"❌ Customer with ID {c_id} not found.")

    except Exception as e:
        print(f"❌ Error: {e}")
    finally:
        db.close()


if __name__ == "__main__":
    # list_and_delete()
    file = open("test audio fast.mp4", "rb")
    file_bytes = file.read()
    transcribe_audio( file_bytes,"test audio fast.mp4")