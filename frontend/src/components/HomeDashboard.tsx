import { useState, useEffect } from "react";
import Avatar from "./Avatar";
import MicButton from "./MicButton";
import paytmLogo from "../assets/paytm.png";
import type { Transaction, ApiHistoryTransaction, DailyStats } from "../types";

interface HomeDashboardProps {
  onNavigate: (target: string) => void;
  refreshKey?: number;
}

const HomeDashboard = ({ onNavigate, refreshKey }: HomeDashboardProps) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DailyStats>({
    total_collected: 0,
    cash_collected: 0,
    online_collected: 0
  });

  const fetchHistory = async () => {
    try {
      const response = await fetch("http://localhost:8000/api/v1/recent-transactions?limit=20");
      if (!response.ok) throw new Error("Failed to fetch history");
      
      const data: ApiHistoryTransaction[] = await response.json();
      
      const mapped: Transaction[] = data.map(t => ({
        id: t.id.toString(),
        name: t.customer_name,
        subtext: t.description,
        amount: t.amount,
        type: t.type === "credit_given" ? "debit" : "credit" 
      }));
      setTransactions(mapped);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await fetch("http://localhost:8000/api/v1/analytics/daily-stats");
      if (response.ok) {
        const data: DailyStats = await response.json();
        setStats(data);
      }
    } catch (e) {
      console.error("Failed to fetch stats", e);
    }
  };

  useEffect(() => {
    fetchHistory();
    fetchStats();
  }, [refreshKey]);

  const handleEditTransaction = async (txn: Transaction) => {
    const newAmount = prompt("Enter new amount:", txn.amount.toString());
    if (newAmount === null) return;
    
    const newDesc = prompt("Enter new description:", txn.subtext);
    if (newDesc === null) return;

    try {
      const response = await fetch(`http://localhost:8000/api/v1/transactions/${txn.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(newAmount),
          description: newDesc
        })
      });

      const res = await response.json();
      if (res.status === "success") {
        alert("Updated successfully");
        fetchHistory(); // Refresh list
      } else {
        alert("Update failed");
      }
    } catch (e) {
      console.error(e);
      alert("Error updating transaction");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans max-w-md mx-auto shadow-2xl relative">
      {/* Header */}
      <div className="bg-paytm-cyan px-5 py-4 text-white">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <Avatar letter="U" color="#0099CC" size={36} />
             <div className="bg-white px-2 py-1 rounded">
                <img src={paytmLogo} alt="Paytm" className="h-6 object-contain" />
             </div>
          </div>
          <button 
             onClick={() => window.location.reload()}
             className="bg-transparent border-none cursor-pointer p-1"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 01-3.46 0" />
            </svg>
          </button>
        </div>

        {/* Stats Card */}
        <div className="bg-white rounded-2xl p-5 text-gray-800 shadow-md">
          <div className="text-[13px] text-gray-600 mb-2 font-medium">Today's Total Collection</div>
          <div className="text-4xl font-extrabold text-paytm-navy mb-4">₹ {stats.total_collected.toLocaleString('en-IN')}</div>

          <div className="flex gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1.5">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="#00BAF2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" fill="white" />
                </svg>
                <span className="text-[13px] font-semibold text-gray-700">Online:</span>
              </div>
              <div className="text-lg font-bold text-paytm-navy">₹{stats.online_collected.toLocaleString('en-IN')}</div>
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1.5">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6c757d" strokeWidth="2">
                  <rect x="1" y="4" width="22" height="16" rx="2" />
                  <line x1="1" y1="10" x2="23" y2="10" />
                </svg>
                <span className="text-[13px] font-semibold text-gray-700">Cash:</span>
              </div>
              <div className="text-lg font-bold text-paytm-navy">₹{stats.cash_collected.toLocaleString('en-IN')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="flex-1 p-5 pb-24">
        <div className="text-base font-bold text-gray-800 mb-3 flex justify-between items-center">
          <span>Recent Transactions</span>
          <button
            onClick={() => onNavigate("khata")}
            className="bg-transparent border-none text-paytm-cyan text-sm font-semibold cursor-pointer"
          >
            View All →
          </button>
        </div>

        {loading ? (
             <div className="text-gray-500 text-center py-4">Loading history...</div>
        ) : transactions.length === 0 ? (
             <div className="text-gray-500 text-center py-4">No recent transactions</div>
        ) : (
            transactions.map((txn) => (
            <div
                key={txn.id}
                className="bg-white rounded-xl p-3.5 mb-2.5 flex items-center justify-between shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
            >
                <div className="flex items-center gap-3">
                <div 
                    className={`w-2 h-2 rounded-full shrink-0 ${txn.type === "credit" ? 'bg-paytm-success' : 'bg-paytm-success'}`} 
                /> 
                {/* Note: In original code both were success/green in Mock. 
                    If 'debit' (money I gave), usually red. 'credit' (money I got), green.
                    Correcting logic based on typical app flow:
                    type 'debit' = I gave = Red.
                    type 'credit' = I got = Green.
                */}
                <div>
                    <div className="text-sm font-semibold text-gray-800">
                    {txn.name} {txn.subtext && <span className="text-[13px] text-gray-500">({txn.subtext})</span>}
                    </div>
                </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className={`text-[15px] font-bold ${txn.type === "credit" ? 'text-paytm-success' : 'text-paytm-danger'}`}>
                        {txn.type === "credit" ? "+" : "-"}₹{txn.amount}
                    </div>
                    {/* Edit Icon */}
                    <button 
                        onClick={(e) => {
                            e.stopPropagation();
                            handleEditTransaction(txn);
                        }}
                        className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400"
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                    </button>
                </div>
            </div>
            ))
        )}
      </div>

      {/* Floating Mic Button */}
      <div className="fixed bottom-7 left-1/2 -translate-x-1/2 w-full max-w-md z-50 flex justify-end px-7 pointer-events-none">
        <div className="pointer-events-auto">
          <MicButton large active={false} onClick={() => onNavigate("voice")} />
        </div>
      </div>
    </div>
  );
};

export default HomeDashboard;
