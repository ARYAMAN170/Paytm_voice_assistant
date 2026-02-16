import { useState, useEffect } from "react";
import Avatar from "./Avatar";
import MicButton from "./MicButton";
import type { Customer, ApiCustomer } from "../types";

interface CustomerKhataProps {
  onBack: () => void;
  onSelectCustomer: (c: Customer) => void;
  onVoice: () => void;
  refreshKey?: number;
}

// Colors for avatars since API doesn't provide them
const AVATAR_COLORS = [
  "#e57373", "#64b5f6", "#81c784", "#ba68c8", 
  "#ffb74d", "#4db6ac", "#ff8a65", "#9575cd"
];

const getRandomColor = (id: number) => AVATAR_COLORS[id % AVATAR_COLORS.length];

const CustomerKhata = ({ onBack, onSelectCustomer, onVoice, refreshKey }: CustomerKhataProps) => {
  const [search, setSearch] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        const response = await fetch("http://localhost:8000/api/v1/customers");
        if (!response.ok) {
          throw new Error("Failed to fetch customers");
        }
        const data: ApiCustomer[] = await response.json();
        
        // Map API data to UI Customer type
        const mappedCustomers: Customer[] = data.map((c) => ({
          id: c.id.toString(),
          name: c.name,
          balance: c.current_balance,
          phone: c.phone,
          // Generate missing UI fields
          avatar: c.name.charAt(0).toUpperCase(),
          lastActive: "Today", // Default for now
          color: getRandomColor(c.id),
        }));

        setCustomers(mappedCustomers);
      } catch (err) {
        setError("Could not load customers. Please check your connection.");
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchCustomers();
  }, [refreshKey]);

  const totalToCollect = customers.reduce((sum, c) => sum + (c.balance > 0 ? c.balance : 0), 0);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col max-w-md mx-auto shadow-2xl relative">
      {/* Header */}
      <div className="bg-paytm-cyan px-5 py-4 text-white">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={onBack} className="bg-transparent border-none cursor-pointer p-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="text-lg font-bold">Customer Khata</span>
        </div>

        {/* Search */}
        <div className="relative">
          <input
            type="text"
            placeholder="Search details (Name, Phone)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full py-3 px-4 pl-11 rounded-xl border-none text-sm outline-none text-gray-800 placeholder-gray-400 bg-white"
          />
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#adb5bd"
            strokeWidth="2"
            className="absolute left-3.5 top-1/2 -translate-y-1/2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        </div>

        {/* Total To Collect Banner */}
        <div className="bg-paytm-danger rounded-xl py-3 px-4 mt-3 flex justify-between items-center text-white">
          <span className="text-[13px] font-semibold">Total To Collect:</span>
          <span className="text-lg font-extrabold">₹ {totalToCollect.toLocaleString()}</span>
        </div>
      </div>

      {/* Customer List */}
      <div className="flex-1 p-5 pb-24">
        {loading && <div className="text-center text-gray-500 mt-10">Loading customers...</div>}
        
        {error && (
            <div className="text-center text-red-500 mt-10 bg-red-50 p-4 rounded-xl border border-red-100">
                {error}
                <button 
                    onClick={() => window.location.reload()} 
                    className="block mx-auto mt-2 text-sm underline font-semibold"
                >
                    Retry
                </button>
            </div>
        )}

        {!loading && !error && customers
          .filter((c) => 
            c.name.toLowerCase().includes(search.toLowerCase()) || 
            (c.phone && c.phone.includes(search))
          )
          .map((customer) => (
            <div
              key={customer.id}
              onClick={() => onSelectCustomer(customer)}
              className="bg-white rounded-xl p-3.5 mb-3 flex items-center justify-between cursor-pointer shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Avatar letter={customer.avatar} color={customer.color} size={44} />
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-gray-800 truncate">{customer.name}</div>
                  <div className="text-xs text-gray-500">{customer.phone}</div>
                </div>
              </div>

              <div className="text-right shrink-0 ml-3">
                <div className="text-xs text-gray-500 mb-0.5">Balance</div>
                <div
                  className={`text-[15px] font-bold ${customer.balance > 0 ? 'text-paytm-danger' : customer.balance < 0 ? 'text-paytm-success' : 'text-gray-600'}`}
                >
                  ₹ {Math.abs(customer.balance)}
                  {customer.balance < 0 && <span className="text-[10px] font-normal ml-1 text-gray-500">(Adv)</span>}
                </div>
              </div>

              <button className="bg-transparent border-none cursor-pointer ml-2 p-1 text-paytm-cyan">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 8v8M8 12h8" stroke="white" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ))}
          
          {!loading && !error && customers.length === 0 && (
              <div className="text-center text-gray-400 mt-10">
                  No customers found
              </div>
          )}
      </div>

      {/* Floating Mic Button */}
      <div className="fixed bottom-7 left-1/2 -translate-x-1/2 w-full max-w-md z-50 flex justify-end px-7 pointer-events-none">
        <div className="pointer-events-auto">
          <MicButton onClick={onVoice} />
        </div>
      </div>
    </div>
  );
};

export default CustomerKhata;
