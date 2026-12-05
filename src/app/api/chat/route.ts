import { NextRequest, NextResponse } from "next/server";
import { runChefAgent } from "@/lib/agent";
import { Channel, getStore, uid } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { channel?: Channel; text?: string };
    const channel: Channel = body.channel === "instagram" ? "instagram" : "whatsapp";
    const text = body.text?.trim();

    if (!text) {
      return NextResponse.json({ error: "Message text is required" }, { status: 400 });
    }

    const store = getStore();
    const customerMsg = {
      id: uid("msg"),
      channel,
      sender: "customer" as const,
      text,
      createdAt: new Date().toISOString(),
    };
    store.messages.push(customerMsg);

    const replyText = await runChefAgent(channel);
    const agentMsg = {
      id: uid("msg"),
      channel,
      sender: "agent" as const,
      text: replyText,
      createdAt: new Date().toISOString(),
      flagged: store.conversations[channel].flagged,
    };
    store.messages.push(agentMsg);

    return NextResponse.json({
      customerMessage: customerMsg,
      agentMessage: agentMsg,
      flagged: store.conversations[channel].flagged,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Agent error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
