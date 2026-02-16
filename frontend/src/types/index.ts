export interface Customer {
  id: string;
  name: string;
  avatar: string;
  balance: number;
  lastActive: string;
  color: string;
  phone?: string;
}

export interface ApiCustomer {
  id: number;
  name: string;
  current_balance: number;
  phone: string;
}

export interface Transaction {
  id: string;
  name: string;
  subtext: string;
  amount: number;
  type: "debit" | "credit";
}

export interface DetailTransactionItem {
  text: string;
  subtext: string;
  amount: number;
  type: "credit" | "debit";
}

export interface VoiceCommandResponse {
  status: string;
  transcript: string;
  intent: string;
  voice_reply: string;
  data: any | null;
  audio_base64?: string;
}

export interface ApiHistoryTransaction {
  id: number;
  amount: number;
  type: "credit_given" | "payment_received";
  date: string;
  description: string;
  customer_name: string;
  customer_id: number;
}

export interface ApiCustomerTransaction {
  id: number;
  amount: number;
  type: "credit_given" | "payment_received";
  description: string;
  timestamp: string;
  customer_id: number;
}

export interface ApiCustomerDetailResponse {
  customer: ApiCustomer;
  transactions: ApiCustomerTransaction[];
}

export interface DailyStats {
  total_collected: number;
  cash_collected: number;
  online_collected: number;
}

export interface DetailTransactionGroup {
  date: string;
  items: DetailTransactionItem[];
}
