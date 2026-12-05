import { NextRequest, NextResponse } from "next/server";
import { summarizeCorrectionRule } from "@/lib/agent";
import { getStore, uid } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { messageId?: string; correctReply?: string };
  const messageId = body.messageId?.trim();
  const correctReply = body.correctReply?.trim();

  if (!messageId || !correctReply) {
    return NextResponse.json(
      { error: "messageId and correctReply are required" },
      { status: 400 }
    );
  }

  const store = getStore();
  const target = store.messages.find((m) => m.id === messageId && m.sender === "agent");
  if (!target) {
    return NextResponse.json({ error: "Agent message not found" }, { status: 404 });
  }

  const ruleText = await summarizeCorrectionRule(target.text, correctReply);
  target.corrected = true;
  target.correctionText = correctReply;

  const rule = {
    id: uid("rule"),
    ruleText,
    wrongReply: target.text,
    correctReply,
    sourceMessageId: target.id,
    createdAt: new Date().toISOString(),
  };
  store.chefRules.unshift(rule);

  return NextResponse.json({ ok: true, rule });
}
