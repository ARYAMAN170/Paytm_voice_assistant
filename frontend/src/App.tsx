import { useState } from "react";
import HomeDashboard from "./components/HomeDashboard";
import VoiceInteraction from "./components/VoiceInteraction";
import CustomerKhata from "./components/CustomerKhata";
import CustomerDetail from "./components/CustomerDetail";
import type { Customer } from "./types";

export default function PaytmKhataApp() {
  const [screen, setScreen] = useState<"home" | "khata" | "detail">("home");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isVoiceActive, setVoiceActive] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleRefresh = () => {
    setRefreshKey((prev) => prev + 1);
  };

  const navigate = (target: string, data?: any) => {
    // Intercept "voice" navigation to simple show the overlay instead of changing screen
    if (target === "voice") {
      setVoiceActive(true);
      return;
    }
    
    if (target === "detail" && data) {
      setSelectedCustomer(data as Customer);
    }
    setScreen(target as any);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700;800;900&display=swap');
      `}</style>
      
      {screen === "home" && <HomeDashboard onNavigate={navigate} refreshKey={refreshKey} />}
      {screen === "khata" && <CustomerKhata onBack={() => navigate("home")} onSelectCustomer={(c) => navigate("detail", c)} onVoice={() => setVoiceActive(true)} refreshKey={refreshKey} />}
      {screen === "detail" && selectedCustomer && <CustomerDetail customer={selectedCustomer} onBack={() => navigate("khata")} refreshKey={refreshKey} />}

      {isVoiceActive && <VoiceInteraction onCheck={() => setVoiceActive(false)} onCommandComplete={handleRefresh} />}
    </>
  );
}
