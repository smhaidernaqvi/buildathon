export type Channel = "whatsapp" | "instagram";

export interface MenuItem {
  id: string;
  name: string;
  price: number; // PKR
  stock: number;
  lowStockThreshold: number;
}

export interface ChatMessage {
  id: string;
  channel: Channel;
  sender: "customer" | "agent" | "chef";
  text: string;
  createdAt: string;
  flagged?: boolean;
  corrected?: boolean;
  correctionText?: string;
}

export interface OrderItem {
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

export interface Order {
  id: string;
  channel: Channel;
  customerName: string;
  items: OrderItem[];
  total: number;
  status: "pending" | "accepted" | "rejected";
  rejectReason?: string;
  createdAt: string;
}

export interface AgentActivity {
  id: string;
  channel: Channel;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  createdAt: string;
}

export interface ChefRule {
  id: string;
  ruleText: string;
  wrongReply: string;
  correctReply: string;
  sourceMessageId: string;
  createdAt: string;
}

export interface ConversationMeta {
  channel: Channel;
  customerName: string;
  handle: string;
  flagged: boolean;
  flagReason?: string;
}

export interface StoreState {
  menu: MenuItem[];
  conversations: Record<Channel, ConversationMeta>;
  messages: ChatMessage[];
  orders: Order[];
  revenue: number;
  activity: AgentActivity[];
  chefRules: ChefRule[];
  orderSeq: number;
}

const createInitialState = (): StoreState => ({
  menu: [
    { id: "biryani", name: "Chicken Biryani", price: 650, stock: 10, lowStockThreshold: 3 },
    { id: "nihari", name: "Beef Nihari", price: 950, stock: 6, lowStockThreshold: 2 },
    { id: "karahi", name: "Chicken Karahi (Half)", price: 1200, stock: 5, lowStockThreshold: 2 },
    { id: "seekh", name: "Seekh Kabab (4 pcs)", price: 550, stock: 12, lowStockThreshold: 4 },
    { id: "shami", name: "Shami Kabab (4 pcs)", price: 450, stock: 2, lowStockThreshold: 3 },
    { id: "kheer", name: "Kheer (Bowl)", price: 300, stock: 8, lowStockThreshold: 3 },
  ],
  conversations: {
    whatsapp: {
      channel: "whatsapp",
      customerName: "Ayesha",
      handle: "+92 300 1234567",
      flagged: false,
    },
    instagram: {
      channel: "instagram",
      customerName: "Zainab",
      handle: "@zainab.eats",
      flagged: false,
    },
  },
  messages: [
    {
      id: "msg-seed-1",
      channel: "whatsapp",
      sender: "agent",
      text: "Assalam-o-Alaikum Ayesha! Chef's Home Kitchen mein khush amdeed. Aaj kya khana pasand karengi? Menu poochna ho ya order karna ho toh batayein!",
      createdAt: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
    },
    {
      id: "msg-seed-2",
      channel: "instagram",
      sender: "agent",
      text: "Hey Zainab! Welcome to Chef's Home Kitchen. Ask me for today's menu, prices in PKR, or place an order anytime!",
      createdAt: new Date(Date.now() - 1000 * 60 * 4).toISOString(),
    },
  ],
  orders: [],
  revenue: 0,
  activity: [],
  chefRules: [],
  orderSeq: 100,
});

declare global {
  var __chefAgentStore: StoreState | undefined;
}

export function getStore(): StoreState {
  if (!globalThis.__chefAgentStore) {
    globalThis.__chefAgentStore = createInitialState();
  }
  return globalThis.__chefAgentStore;
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function findMenuItem(query: string): MenuItem | undefined {
  const store = getStore();
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return (
    store.menu.find((m) => m.id === q || m.name.toLowerCase() === q) ??
    store.menu.find(
      (m) => m.name.toLowerCase().includes(q) || q.includes(m.id) || q.includes(m.name.toLowerCase())
    )
  );
}
