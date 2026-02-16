import { useState, useEffect } from "react";
import type { Customer, ApiCustomer, ApiCustomerDetailResponse, DetailTransactionGroup } from "../types";

interface CustomerDetailProps {
  customer: Customer;
  onBack: () => void;
  refreshKey?: number;
}

const CustomerDetail = ({ customer, onBack, refreshKey }: CustomerDetailProps) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [activeCustomer, setActiveCustomer] = useState(customer);
  const [currentName, setCurrentName] = useState(customer.name);
  const [transactions, setTransactions] = useState<DetailTransactionGroup[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setActiveCustomer(customer);
    setCurrentName(customer.name);
  }, [customer]);

  useEffect(() => {
    const fetchCustomerDetails = async () => {
      try {
        setLoading(true);
        const response = await fetch(`http://localhost:8000/api/v1/customers/${customer.id}`);
        if (!response.ok) return;
        
        const data: ApiCustomerDetailResponse = await response.json();
        
        // Update customer info
        setActiveCustomer(prev => ({
          ...prev,
          name: data.customer.name,
          balance: data.customer.current_balance,
          phone: data.customer.phone
        }));
        setCurrentName(data.customer.name);
        
        // Process transactions
        const groups: { [key: string]: any[] } = {};
        
        // Sort transactions by date descending (newest first)
        const currentTxns = data.transactions || [];
        currentTxns.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        currentTxns.forEach(txn => {
           const dateObj = new Date(txn.timestamp);
           const dateStr = dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
           
           if (!groups[dateStr]) {
             groups[dateStr] = [];
           }
           
           groups[dateStr].push({
             text: txn.description || (txn.type === 'credit_given' ? 'Credit Given' : 'Payment Received'),
             subtext: dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
             amount: txn.amount,
             type: txn.type === 'payment_received' ? 'credit' : 'debit'
           });
        });

        const mappedGroups: DetailTransactionGroup[] = Object.keys(groups).map(date => ({
          date,
          items: groups[date]
        }));
        
        setTransactions(mappedGroups);

      } catch (error) {
        console.error("Failed to refresh customer details", error);
      } finally {
        setLoading(false);
      }
    };

    fetchCustomerDetails();
  }, [refreshKey, customer.id]);

  const handleRename = async () => {
    const newName = prompt("Enter new name for local customer:", currentName);
    if (!newName || newName === currentName) return;

    try {
      const response = await fetch(`http://localhost:8000/api/v1/customers/${activeCustomer.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName })
      });

      const data = await response.json();
      if (data.status === "success") {
        setCurrentName(newName);        setActiveCustomer(prev => ({ ...prev, name: newName }));        alert(data.message || "Renamed successfully");
      } else {
        alert("Rename failed");
      }
    } catch (e) {
      console.error(e);
      alert("Error renaming customer");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-md mx-auto shadow-2xl relative">
      {/* Header */}
      <div className="bg-paytm-cyan px-5 py-4 text-white">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="bg-transparent border-none cursor-pointer p-1">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>
            <span 
                className="text-lg font-bold border-b border-transparent hover:border-white/50 cursor-pointer flex items-center gap-2"
                onClick={handleRename}
            >
                {activeCustomer.name}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="opacity-70">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
            </span>
          </div>
          <button className="bg-transparent border-none cursor-pointer p-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
            </svg>
          </button>
        </div>

        {/* Balance Banner */}
        <div className={`rounded-xl p-4.5 text-center text-white shadow-sm ${activeCustomer.balance >= 0 ? 'bg-paytm-danger' : 'bg-paytm-success'}`}>
          <div className="text-[13px] font-semibold mb-1.5">
            {activeCustomer.balance >= 0 ? `${currentName} will pay you` : `Advance from ${currentName}`}
          </div>
          <div className="text-3xl font-extrabold">₹ {Math.abs(activeCustomer.balance)}</div>
        </div>
      </div>

      {/* Transaction History */}
      <div className="flex-1 p-5 pb-24">
        {loading ? (
           <div className="text-center py-10 text-gray-500">Loading transactions...</div>
        ) : transactions.length === 0 ? (
           <div className="text-center py-10 text-gray-500">No transactions found</div>
        ) : (
          transactions.map((group, idx) => (
          <div key={idx} className="mb-6">
            <div className="text-[13px] font-semibold text-gray-600 mb-2.5">{group.date}</div>
            {group.items.map((txn, i) => (
              <div
                key={i}
                className="bg-white rounded-xl p-3.5 mb-2.5 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-2 h-2 rounded-full shrink-0 ${txn.type === "credit" ? 'bg-paytm-success' : 'bg-paytm-danger'}`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-gray-800">{txn.text}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{txn.subtext}</div>
                  </div>
                </div>
                <div
                  className={`text-[15px] font-bold ${txn.type === "credit" ? 'text-paytm-success' : 'text-paytm-danger'}`}
                >
                  {txn.type === "credit" ? "+" : "-"}₹{txn.amount}
                </div>
              </div>
            ))}
          </div>
        )))}
      </div>

      {/* Bottom Action Bar */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white px-5 py-3 border-t border-gray-200 flex gap-3 z-40">
        <button className="flex-1 py-3.5 rounded-xl border-1.5 border-gray-300 bg-white text-gray-700 text-sm font-semibold cursor-pointer flex items-center justify-center gap-2 hover:bg-gray-50 transition-colors">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          Send Reminder
        </button>
        <button className="flex-1 py-3.5 rounded-xl border-none bg-paytm-navy text-white text-sm font-bold cursor-pointer hover:bg-opacity-90 transition-opacity">
          Settle / Add Payment
        </button>
      </div>
    </div>
  );
};

export default CustomerDetail;
