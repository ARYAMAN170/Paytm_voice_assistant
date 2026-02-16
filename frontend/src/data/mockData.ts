import type { Customer, Transaction, DetailTransactionGroup } from "../types";

export const MOCK_CUSTOMERS: Customer[] = [
  { id: "c1", name: "Raju Sharma", avatar: "R", balance: 1500, lastActive: "Today", color: "#e57373" },
  { id: "c2", name: "Amit Singh", avatar: "A", balance: 0, lastActive: "Today", color: "#64b5f6" },
  { id: "c3", name: "Mani Group", avatar: "M", balance: 0, lastActive: "Yesterday", color: "#81c784" },
  { id: "c4", name: "Priya Patel", avatar: "P", balance: 2500, lastActive: "Yesterday", color: "#ba68c8" },
  { id: "c5", name: "Suresh Kumar", avatar: "S", balance: 500, lastActive: "2 days ago", color: "#ffb74d" },
  { id: "c6", name: "Lakshmi Traders", avatar: "L", balance: 0, lastActive: "3 days ago", color: "#4db6ac" },
];

export const MOCK_TXN_HOME: Transaction[] = [
  { id: "t1", name: "Raju", subtext: "Udhaar", amount: 500, type: "debit" },
  { id: "t2", name: "Raju", subtext: "Udhaar", amount: 500, type: "debit" },
  { id: "t3", name: "Raju", subtext: "Udhaar", amount: 500, type: "debit" },
  { id: "t4", name: "Raju", subtext: "Udhaar", amount: 500, type: "debit" },
];

export const MOCK_DETAIL_TXN: DetailTransactionGroup[] = [
  { date: "Today, 20 Oct", items: [{ text: "Credit Given", subtext: "Credit Given | Rice bag", amount: 500, type: "credit" }] },
  {
    date: "Tuesday, 20 Oct",
    items: [{ text: "Credit Given", subtext: "Credit Given | Rice bag", amount: 500, type: "credit" }],
  },
  {
    date: "Wednesday, 21 Oct",
    items: [{ text: "Credit Given", subtext: "Credit Given | Rice bag", amount: 500, type: "credit" }],
  },
  {
    date: "Thursday, 22 Oct",
    items: [{ text: "Credit Given", subtext: "Credit Given | Rice bag", amount: 500, type: "credit" }],
  },
];
