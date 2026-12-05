"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  ChefHat,
  MessageCircle,
  Pencil,
  Send,
  ShoppingBag,
  TrendingUp,
  X,
} from "lucide-react";

type Channel = "whatsapp" | "instagram";

interface MenuItem {
  id: string;
  name: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
}

interface ChatMessage {
  id: string;
  channel: Channel;
  sender: "customer" | "agent" | "chef";
  text: string;
  createdAt: string;
  flagged?: boolean;
  corrected?: boolean;
  correctionText?: string;
}

interface OrderItem {
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

interface Order {
  id: string;
  channel: Channel;
  customerName: string;
  items: OrderItem[];
  total: number;
  status: "pending" | "accepted" | "rejected";
  rejectReason?: string;
  createdAt: string;
}

interface AgentActivity {
  id: string;
  channel: Channel;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  createdAt: string;
}

interface ChefRule {
  id: string;
  ruleText: string;
  wrongReply: string;
  correctReply: string;
  sourceMessageId: string;
  createdAt: string;
}

interface ConversationMeta {
  channel: Channel;
  customerName: string;
  handle: string;
  flagged: boolean;
  flagReason?: string;
}

interface AppState {
  menu: MenuItem[];
  conversations: Record<Channel, ConversationMeta>;
  messages: ChatMessage[];
  orders: Order[];
  revenue: number;
  stats: {
    totalOrders: number;
    acceptedOrders: number;
    pendingOrders: number;
    whatsappOrders: number;
    instagramOrders: number;
    whatsappRevenue: number;
    instagramRevenue: number;
  };
  activity: AgentActivity[];
  chefRules: ChefRule[];
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatToolCall(tool: string, args: Record<string, unknown>) {
  const values = Object.values(args).map((v) =>
    typeof v === "string" ? v : JSON.stringify(v)
  );
  return `${tool}(${values.join(", ")})`;
}

const QUICK_PROMPTS = [
  "Assalam-o-Alaikum, aaj ka menu aur prices kya hain?",
  "2 Chicken Biryani order kar dein please",
  "Do you have Shami Kabab? And I have a peanut allergy.",
];

export default function HomePage() {
  const [state, setState] = useState<AppState | null>(null);
  const [activeChannel, setActiveChannel] = useState<Channel>("whatsapp");
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("Out of ingredients today");

  const [correctingMsgId, setCorrectingMsgId] = useState<string | null>(null);
  const [correctReplyText, setCorrectReplyText] = useState("");
  const [savingRule, setSavingRule] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as AppState;
        setState(data);
      }
    } catch {
      // Ignore transient poll failure
    }
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.ok && active) {
          const data = (await res.json()) as AppState;
          setState(data);
        }
      } catch {
        // Ignore transient poll failure
      }
    };

    const initialTimer = setTimeout(poll, 0);
    const timer = setInterval(poll, 2000);
    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, []);

  const channelMessages =
    state?.messages.filter((m) => m.channel === activeChannel) ?? [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [channelMessages.length, activeChannel, sending]);

  async function handleSend(textToSend?: string) {
    const text = (textToSend ?? inputText).trim();
    if (!text || sending) return;

    setChatError(null);
    if (!textToSend) setInputText("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: activeChannel, text }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setChatError(data.error || "Failed to get reply from ChefAgent");
      }
      await fetchState();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Network error");
    } finally {
      setSending(false);
    }
  }

  async function handleOrderAction(
    orderId: string,
    action: "accept" | "reject",
    reason?: string
  ) {
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Order action failed");
      } else {
        setRejectingOrderId(null);
      }
      await fetchState();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update order");
    }
  }

  async function handleSaveCorrection(messageId: string) {
    const text = correctReplyText.trim();
    if (!text || savingRule) return;
    setSavingRule(true);
    setActionError(null);
    try {
      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, correctReply: text }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Failed to save rule");
      } else {
        setCorrectingMsgId(null);
        setCorrectReplyText("");
      }
      await fetchState();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save rule");
    } finally {
      setSavingRule(false);
    }
  }

  const activeMeta = state?.conversations[activeChannel];
  const pendingOrders = state?.orders.filter((o) => o.status === "pending") ?? [];
  const agentReplies = (state?.messages.filter((m) => m.sender === "agent") ?? [])
    .slice()
    .reverse();

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-slate-100">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <ChefHat className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 leading-tight">
              ChefAgent
            </h1>
            <p className="text-xs text-slate-500">
              Simulated Customer Channels (Left) · Live Chef Operations (Right)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Polling every 2s
          </span>
        </div>
      </header>

      {/* Split Screen */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* LEFT: Simulated Customer Channels */}
        <section className="lg:col-span-5 flex flex-col border-r border-slate-200 bg-white min-h-[560px] lg:min-h-0">
          {/* Channel Switcher Tabs */}
          <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveChannel("whatsapp")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeChannel === "whatsapp"
                  ? "bg-[#075E54] text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
              {state?.conversations.whatsapp.flagged && (
                <span className="h-2 w-2 rounded-full bg-amber-400" title="Flagged" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveChannel("instagram")}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-semibold transition cursor-pointer ${
                activeChannel === "instagram"
                  ? "bg-gradient-to-r from-purple-600 via-pink-600 to-orange-500 text-white shadow-sm"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              <Camera className="h-4 w-4" />
              Instagram DM
              {state?.conversations.instagram.flagged && (
                <span className="h-2 w-2 rounded-full bg-amber-300" title="Flagged" />
              )}
            </button>
          </div>

          {/* Channel Header */}
          {activeChannel === "whatsapp" ? (
            <div className="bg-[#075E54] text-white px-4 py-2.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-emerald-200 text-[#075E54] font-bold flex items-center justify-center text-sm">
                  {activeMeta?.customerName.slice(0, 1) ?? "A"}
                </div>
                <div>
                  <div className="text-sm font-semibold">
                    {activeMeta?.customerName ?? "Ayesha"} (Customer)
                  </div>
                  <div className="text-[11px] text-emerald-100">
                    {activeMeta?.handle ?? "+92 300 1234567"} · chatting with ChefAgent
                  </div>
                </div>
              </div>
              {activeMeta?.flagged && (
                <span className="text-[11px] bg-amber-400 text-slate-900 font-semibold px-2 py-0.5 rounded-full">
                  Flagged for Chef
                </span>
              )}
            </div>
          ) : (
            <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-0.5 rounded-full bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600">
                  <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center text-xs font-bold text-slate-800">
                    {activeMeta?.customerName.slice(0, 1) ?? "Z"}
                  </div>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {activeMeta?.customerName ?? "Zainab"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {activeMeta?.handle ?? "@zainab.eats"} · Instagram DM
                  </div>
                </div>
              </div>
              {activeMeta?.flagged && (
                <span className="text-[11px] bg-amber-100 text-amber-800 border border-amber-300 font-semibold px-2 py-0.5 rounded-full">
                  Flagged for Chef
                </span>
              )}
            </div>
          )}

          {/* Chat Thread */}
          <div
            className={`flex-1 overflow-y-auto p-4 space-y-2.5 ${
              activeChannel === "whatsapp" ? "whatsapp-bg" : "bg-slate-50"
            }`}
          >
            {channelMessages.map((msg) => {
              const isCustomer = msg.sender === "customer";
              if (activeChannel === "whatsapp") {
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isCustomer ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-xl px-3.5 py-2 shadow-xs text-sm ${
                        isCustomer
                          ? "bg-[#D9FDD3] text-slate-900 rounded-tr-none"
                          : "bg-white text-slate-900 rounded-tl-none"
                      }`}
                    >
                      {!isCustomer && (
                        <div className="text-[10px] font-bold text-emerald-700 mb-0.5">
                          ChefAgent
                        </div>
                      )}
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500">
                        <span>{formatTime(msg.createdAt)}</span>
                        {isCustomer && <CheckCheck className="h-3.5 w-3.5 text-sky-500" />}
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`flex ${isCustomer ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm ${
                      isCustomer
                        ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white"
                        : "bg-white border border-slate-200 text-slate-900"
                    }`}
                  >
                    {!isCustomer && (
                      <div className="text-[10px] font-bold text-pink-600 mb-0.5">
                        ChefAgent
                      </div>
                    )}
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                    <div
                      className={`text-[10px] mt-1 text-right ${
                        isCustomer ? "text-pink-100" : "text-slate-400"
                      }`}
                    >
                      {formatTime(msg.createdAt)}
                    </div>
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-500 shadow-xs">
                  ChefAgent is checking kitchen & typing...
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Demo Chips + Error + Input */}
          <div className="border-t border-slate-200 bg-white p-3 space-y-2 shrink-0">
            {chatError && (
              <div className="text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">
                {chatError}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => handleSend(q)}
                  className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-full transition cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={`Type as ${activeMeta?.customerName ?? "Customer"} on ${
                  activeChannel === "whatsapp" ? "WhatsApp" : "Instagram"
                }...`}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                className={`px-4 py-2 rounded-lg text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  activeChannel === "whatsapp"
                    ? "bg-[#008069] hover:bg-[#066d59]"
                    : "bg-gradient-to-r from-purple-600 to-pink-600 hover:opacity-95"
                }`}
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT: Chef Dashboard */}
        <section className="lg:col-span-7 overflow-y-auto p-4 space-y-4 bg-slate-100">
          {actionError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-lg flex items-center justify-between">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Flagged Alert Banner */}
          {state &&
            (state.conversations.whatsapp.flagged ||
              state.conversations.instagram.flagged) && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-start gap-2.5 text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                <div className="text-xs space-y-0.5">
                  <div className="font-semibold">Conversation Flagged for Chef</div>
                  {state.conversations.whatsapp.flagged && (
                    <div>
                      WhatsApp ({state.conversations.whatsapp.customerName}):{" "}
                      {state.conversations.whatsapp.flagReason}
                    </div>
                  )}
                  {state.conversations.instagram.flagged && (
                    <div>
                      Instagram ({state.conversations.instagram.customerName}):{" "}
                      {state.conversations.instagram.flagReason}
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* Finance & Channel Split Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Revenue</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                PKR {(state?.revenue ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {state?.stats.acceptedOrders ?? 0} accepted orders
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Orders</span>
                <ShoppingBag className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {state?.stats.totalOrders ?? 0}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {state?.stats.pendingOrders ?? 0} pending approval
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
              <div className="text-xs text-slate-500 font-medium">
                WhatsApp vs Instagram
              </div>
              <div className="mt-1.5 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-emerald-700 font-semibold">WhatsApp</span>
                  <span className="font-mono text-slate-700">
                    {state?.stats.whatsappOrders ?? 0} ord · PKR{" "}
                    {(state?.stats.whatsappRevenue ?? 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-pink-600 font-semibold">Instagram</span>
                  <span className="font-mono text-slate-700">
                    {state?.stats.instagramOrders ?? 0} ord · PKR{" "}
                    {(state?.stats.instagramRevenue ?? 0).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Pending Orders */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900">
                Pending Orders ({pendingOrders.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Chef approval required before confirmation
              </span>
            </div>

            {pendingOrders.length === 0 ? (
              <div className="text-xs text-slate-500 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                No pending orders yet. Place an order in the chat on the left!
              </div>
            ) : (
              <div className="space-y-2.5">
                {pendingOrders.map((order) => (
                  <div
                    key={order.id}
                    className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {order.id}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            order.channel === "whatsapp"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-pink-100 text-pink-800"
                          }`}
                        >
                          {order.channel}
                        </span>
                        <span className="text-xs font-medium text-slate-700">
                          {order.customerName}
                        </span>
                      </div>
                      <span className="text-sm font-bold text-slate-900">
                        PKR {order.total.toLocaleString()}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600">
                      {order.items
                        .map((i) => `${i.qty}x ${i.name} (PKR ${i.price * i.qty})`)
                        .join(" · ")}
                    </div>

                    {rejectingOrderId === order.id ? (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Reason for rejection"
                          className="flex-1 min-w-[180px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleOrderAction(order.id, "reject", rejectReason)
                          }
                          className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Send Polite Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingOrderId(null)}
                          className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOrderAction(order.id, "accept")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingOrderId(order.id)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Recent Processed Orders */}
            {state && state.orders.some((o) => o.status !== "pending") && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500">
                  Recent Decisions
                </div>
                {state.orders
                  .filter((o) => o.status !== "pending")
                  .slice(0, 4)
                  .map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between text-xs text-slate-600"
                    >
                      <span>
                        <span className="font-mono font-semibold">{o.id}</span> ·{" "}
                        {o.customerName} ({o.channel})
                      </span>
                      <span
                        className={`font-semibold uppercase text-[10px] px-2 py-0.5 rounded-full ${
                          o.status === "accepted"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {o.status}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Stock Table + Agent Activity */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Stock Table */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
              <h2 className="text-sm font-bold text-slate-900 mb-3">
                Kitchen Stock (6 Dishes)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2 font-semibold">Dish</th>
                      <th className="pb-2 font-semibold">Price</th>
                      <th className="pb-2 font-semibold text-right">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state?.menu.map((item) => {
                      const isLow = item.stock <= item.lowStockThreshold;
                      return (
                        <tr
                          key={item.id}
                          className={isLow ? "bg-red-50/70" : ""}
                        >
                          <td className="py-2 font-medium text-slate-800">
                            {item.name}
                          </td>
                          <td className="py-2 text-slate-600">
                            PKR {item.price}
                          </td>
                          <td className="py-2 text-right">
                            <span
                              className={`inline-flex items-center gap-1 font-mono font-bold ${
                                isLow ? "text-red-600" : "text-slate-800"
                              }`}
                            >
                              {item.stock}
                              {isLow && (
                                <span className="text-[10px] font-sans bg-red-100 text-red-700 border border-red-200 px-1.5 py-0.5 rounded">
                                  LOW
                                </span>
                              )}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Agent Activity Feed */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  Agent Activity Feed
                </h2>
                <span className="text-[11px] text-slate-400">
                  Real Gemini tool calls
                </span>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {!state || state.activity.length === 0 ? (
                  <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-lg">
                    Tool calls like <code className="font-mono">check_stock(biryani, 2)</code>{" "}
                    will appear here.
                  </div>
                ) : (
                  state.activity.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <code className="font-mono font-semibold text-indigo-700 break-all">
                          {formatToolCall(act.tool, act.args)}
                        </code>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {act.channel} · {formatTime(act.createdAt)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1 truncate">
                        → {JSON.stringify(act.result)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Agent Replies (with Correct) + Chef Rules */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
              <h2 className="text-sm font-bold text-slate-900 mb-3">
                Agent Replies (Click Correct to Teach)
              </h2>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {agentReplies.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg border p-2.5 text-xs space-y-2 ${
                      msg.corrected
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          msg.channel === "whatsapp"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-pink-100 text-pink-800"
                        }`}
                      >
                        {msg.channel}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400">
                          {formatTime(msg.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectingMsgId(msg.id);
                            setCorrectReplyText(msg.correctionText ?? "");
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          {msg.corrected ? "Corrected" : "Correct"}
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{msg.text}</p>

                    {correctingMsgId === msg.id && (
                      <div className="space-y-1.5 pt-1 border-t border-slate-200">
                        <textarea
                          rows={2}
                          value={correctReplyText}
                          onChange={(e) => setCorrectReplyText(e.target.value)}
                          placeholder="Write the right reply / rule the agent should follow next time..."
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={savingRule || !correctReplyText.trim()}
                            onClick={() => handleSaveCorrection(msg.id)}
                            className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {savingRule ? "Saving rule..." : "Save as Chef Rule"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCorrectingMsgId(null)}
                            className="px-2.5 py-1 rounded bg-slate-200 text-slate-700 text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Rules Learned */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                  Chef Rules Learned ({state?.chefRules.length ?? 0})
                </h2>
                <span className="text-[11px] text-slate-400">
                  Injected into system prompt
                </span>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {!state || state.chefRules.length === 0 ? (
                  <div className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-lg">
                    No rules yet. Click &ldquo;Correct&rdquo; on any agent reply to teach ChefAgent.
                  </div>
                ) : (
                  state.chefRules.map((rule, idx) => (
                    <div
                      key={rule.id}
                      className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs space-y-1"
                    >
                      <div className="font-semibold text-emerald-900">
                        Rule #{state.chefRules.length - idx}: {rule.ruleText}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Chef reply: &ldquo;{rule.correctReply}&rdquo;
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
