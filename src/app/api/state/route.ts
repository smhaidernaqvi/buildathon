import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = getStore();
  const whatsappOrders = store.orders.filter((o) => o.channel === "whatsapp").length;
  const instagramOrders = store.orders.filter((o) => o.channel === "instagram").length;
  const whatsappRevenue = store.orders
    .filter((o) => o.channel === "whatsapp" && o.status === "accepted")
    .reduce((sum, o) => sum + o.total, 0);
  const instagramRevenue = store.orders
    .filter((o) => o.channel === "instagram" && o.status === "accepted")
    .reduce((sum, o) => sum + o.total, 0);

  return NextResponse.json({
    menu: store.menu,
    conversations: store.conversations,
    messages: store.messages,
    orders: store.orders,
    revenue: store.revenue,
    stats: {
      totalOrders: store.orders.length,
      acceptedOrders: store.orders.filter((o) => o.status === "accepted").length,
      pendingOrders: store.orders.filter((o) => o.status === "pending").length,
      whatsappOrders,
      instagramOrders,
      whatsappRevenue,
      instagramRevenue,
    },
    activity: store.activity,
    chefRules: store.chefRules,
  });
}
