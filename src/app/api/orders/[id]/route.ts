import { NextRequest, NextResponse } from "next/server";
import { findMenuItem, getStore, uid } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await req.json()) as { action?: "accept" | "reject"; reason?: string };
  const store = getStore();

  const order = store.orders.find((o) => o.id === id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (order.status !== "pending") {
    return NextResponse.json({ error: `Order already ${order.status}` }, { status: 400 });
  }

  if (body.action === "accept") {
    for (const item of order.items) {
      const menuItem = findMenuItem(item.itemId) ?? findMenuItem(item.name);
      if (!menuItem) {
        return NextResponse.json(
          { error: `Menu item "${item.name}" no longer exists` },
          { status: 400 }
        );
      }
      if (menuItem.stock < item.qty) {
        return NextResponse.json(
          { error: `Insufficient stock for ${menuItem.name} (left: ${menuItem.stock})` },
          { status: 400 }
        );
      }
    }

    for (const item of order.items) {
      const menuItem = (findMenuItem(item.itemId) ?? findMenuItem(item.name))!;
      menuItem.stock -= item.qty;
    }

    order.status = "accepted";
    store.revenue += order.total;

    const itemsSummary = order.items.map((i) => `${i.qty}x ${i.name}`).join(", ");
    store.messages.push({
      id: uid("msg"),
      channel: order.channel,
      sender: "agent",
      text: `Order confirmed! Aapka order ${order.id} (${itemsSummary} — PKR ${order.total.toLocaleString()}) chef ne accept kar liya hai aur abhi tayyar ho raha hai. Shukriya!`,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, order });
  }

  if (body.action === "reject") {
    const reason = body.reason?.trim() || "kitchen capacity is full right now";
    order.status = "rejected";
    order.rejectReason = reason;

    store.messages.push({
      id: uid("msg"),
      channel: order.channel,
      sender: "agent",
      text: `Maaf kijiye ${order.customerName}, chef aapka order ${order.id} is waqt accept nahi kar sake (${reason}). Agar koi aur dish try karni ho toh zaroor batayein!`,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, order });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
