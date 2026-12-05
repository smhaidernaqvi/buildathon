import { FunctionDeclaration, GoogleGenAI, Type, type Content, type Part } from "@google/genai";
import { Channel, findMenuItem, getStore, OrderItem, uid } from "./store";

const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.8-flash";

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: "get_menu",
    description:
      "Get the full home-chef menu with dish names, prices in PKR, and current stock counts.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "check_stock",
    description:
      "Check if a specific dish has enough stock available for the requested quantity.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        item: {
          type: Type.STRING,
          description: "Dish name or item id (e.g. 'Chicken Biryani' or 'biryani').",
        },
        qty: {
          type: Type.INTEGER,
          description: "Quantity requested by the customer.",
        },
      },
      required: ["item", "qty"],
    },
  },
  {
    name: "create_pending_order",
    description:
      "Create a PENDING order for the chef to approve or reject. Never confirm an order yourself.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        items: {
          type: Type.ARRAY,
          description: "List of items and quantities to order.",
          items: {
            type: Type.OBJECT,
            properties: {
              item: {
                type: Type.STRING,
                description: "Dish name or id from the menu.",
              },
              qty: {
                type: Type.INTEGER,
                description: "Quantity of this dish (must be >= 1).",
              },
            },
            required: ["item", "qty"],
          },
        },
        customer_name: {
          type: Type.STRING,
          description: "Customer name.",
        },
      },
      required: ["items", "customer_name"],
    },
  },
  {
    name: "flag_for_chef",
    description:
      "Escalate and flag the conversation for the chef when unsure (complaints, refunds, allergies, or custom requests).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reason: {
          type: Type.STRING,
          description: "Short reason why the chef needs to review this conversation.",
        },
      },
      required: ["reason"],
    },
  },
];

function executeTool(
  channel: Channel,
  name: string,
  args: Record<string, unknown>
): Record<string, unknown> {
  const store = getStore();
  let result: Record<string, unknown>;

  if (name === "get_menu") {
    result = {
      currency: "PKR",
      items: store.menu.map((m) => ({
        id: m.id,
        name: m.name,
        price_pkr: m.price,
        stock: m.stock,
        in_stock: m.stock > 0,
      })),
    };
  } else if (name === "check_stock") {
    const itemQuery = String(args.item ?? "");
    const qty = Math.max(1, Number(args.qty ?? 1));
    const found = findMenuItem(itemQuery);
    if (!found) {
      result = { found: false, item: itemQuery, requested_qty: qty, available: false };
    } else {
      result = {
        found: true,
        id: found.id,
        name: found.name,
        price_pkr: found.price,
        stock: found.stock,
        requested_qty: qty,
        available: found.stock >= qty,
      };
    }
  } else if (name === "create_pending_order") {
    const rawItems = Array.isArray(args.items) ? args.items : [];
    const customerName =
      String(args.customer_name ?? "").trim() || store.conversations[channel].customerName;

    const orderItems: OrderItem[] = [];
    const errors: string[] = [];

    for (const raw of rawItems) {
      const entry = raw as { item?: string; name?: string; qty?: number };
      const itemQuery = String(entry.item ?? entry.name ?? "");
      const qty = Math.max(1, Math.floor(Number(entry.qty ?? 1)));
      const menuItem = findMenuItem(itemQuery);
      if (!menuItem) {
        errors.push(`Item not found on menu: ${itemQuery}`);
      } else if (menuItem.stock < qty) {
        errors.push(`Insufficient stock for ${menuItem.name} (only ${menuItem.stock} left)`);
      } else {
        orderItems.push({
          itemId: menuItem.id,
          name: menuItem.name,
          qty,
          price: menuItem.price,
        });
      }
    }

    if (errors.length > 0 || orderItems.length === 0) {
      result = {
        created: false,
        errors: errors.length > 0 ? errors : ["No valid menu items provided"],
      };
    } else {
      store.orderSeq += 1;
      const total = orderItems.reduce((sum, i) => sum + i.price * i.qty, 0);
      const order = {
        id: `ORD-${store.orderSeq}`,
        channel,
        customerName,
        items: orderItems,
        total,
        status: "pending" as const,
        createdAt: new Date().toISOString(),
      };
      store.orders.unshift(order);
      result = {
        created: true,
        order_id: order.id,
        status: order.status,
        total_pkr: order.total,
        items: order.items,
        note: "Order is PENDING chef approval. Do NOT say it is confirmed yet.",
      };
    }
  } else if (name === "flag_for_chef") {
    const reason = String(args.reason ?? "Needs chef attention");
    store.conversations[channel].flagged = true;
    store.conversations[channel].flagReason = reason;
    result = { flagged: true, channel, reason };
  } else {
    result = { error: `Unknown tool: ${name}` };
  }

  store.activity.unshift({
    id: uid("act"),
    channel,
    tool: name,
    args,
    result,
    createdAt: new Date().toISOString(),
  });

  return result;
}

function buildSystemInstruction(channel: Channel): string {
  const store = getStore();
  const meta = store.conversations[channel];

  const base = [
    "You are ChefAgent, a warm, helpful home-chef assistant for 'Chef's Home Kitchen' operating over WhatsApp and Instagram.",
    `Current channel: ${channel.toUpperCase()} | Customer name: ${meta.customerName} (${meta.handle}).`,
    "Language rule: Reply in the customer's language (Roman Urdu or English, matching whatever language/style they write in).",
    "Strict accuracy: NEVER invent menu items, prices, or stock. Always call get_menu() or check_stock(item, qty) before answering about dishes, prices (in PKR), or availability.",
    "Order rule: NEVER confirm an order yourself. To place an order, first check stock, then call create_pending_order(items, customer_name), and tell the customer their order is PENDING and the chef will confirm shortly.",
    "Escalation rule: If you are unsure, or the customer has a complaint, refund request, allergy concern, or custom cooking request, call flag_for_chef(reason) and let them know the chef will review it.",
    "Keep replies concise, friendly, and natural for chat.",
  ];

  if (store.chefRules.length > 0) {
    base.push("");
    base.push("Rules from the chef you MUST follow:");
    store.chefRules.forEach((rule, idx) => {
      base.push(`${idx + 1}. ${rule.ruleText}`);
    });
  }

  return base.join("\n");
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set. Add GEMINI_API_KEY to .env.local or your environment and restart the dev server."
    );
  }
  return new GoogleGenAI({ apiKey });
}

async function callModel(
  ai: GoogleGenAI,
  contents: Content[],
  systemInstruction: string
) {
  const params = {
    contents,
    config: {
      systemInstruction,
      tools: [{ functionDeclarations: toolDeclarations }],
    },
  };

  try {
    return await ai.models.generateContent({
      model: PRIMARY_MODEL,
      ...params,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      PRIMARY_MODEL !== FALLBACK_MODEL &&
      (message.includes("404") || message.toLowerCase().includes("not found"))
    ) {
      return await ai.models.generateContent({
        model: FALLBACK_MODEL,
        ...params,
      });
    }
    throw err;
  }
}

export async function runChefAgent(channel: Channel): Promise<string> {
  const store = getStore();
  const ai = getClient();
  const systemInstruction = buildSystemInstruction(channel);

  const history = store.messages
    .filter((m) => m.channel === channel)
    .slice(-16)
    .map<Content>((m) => ({
      role: m.sender === "customer" ? "user" : "model",
      parts: [{ text: m.text }],
    }));

  const contents: Content[] = [...history];
  let response = await callModel(ai, contents, systemInstruction);

  let steps = 0;
  while (response.functionCalls && response.functionCalls.length > 0 && steps < 8) {
    steps += 1;
    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent);
    }

    const responseParts: Part[] = response.functionCalls.map((fc) => {
      const toolName = fc.name ?? "";
      const toolArgs = (fc.args ?? {}) as Record<string, unknown>;
      const output = executeTool(channel, toolName, toolArgs);
      return {
        functionResponse: {
          id: fc.id,
          name: toolName,
          response: { output },
        },
      };
    });

    contents.push({ role: "user", parts: responseParts });
    response = await callModel(ai, contents, systemInstruction);
  }

  return (
    response.text?.trim() ||
    "Maaf kijiye, abhi jawab dene mein thori mushkil aa rahi hai. Chef ko notify kar diya gaya hai."
  );
}

export async function summarizeCorrectionRule(
  wrongReply: string,
  correctReply: string
): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    return `Follow chef's correction: "${correctReply}" (instead of: "${wrongReply}")`;
  }

  try {
    const ai = getClient();
    const prompt = [
      "The chef corrected a reply made by the kitchen assistant.",
      `Wrong assistant reply: "${wrongReply}"`,
      `Chef's desired reply: "${correctReply}"`,
      "Write ONE concise, general rule (1 sentence) for the assistant to follow on all future customer messages.",
    ].join("\n");

    const res = await ai.models.generateContent({
      model: PRIMARY_MODEL,
      contents: prompt,
    }).catch(async () =>
      ai.models.generateContent({
        model: FALLBACK_MODEL,
        contents: prompt,
      })
    );

    const summarized = res.text?.trim();
    if (summarized) {
      return `${summarized} (Chef example: "${correctReply}")`;
    }
  } catch {
    // Fall back to direct rule text if summarization call fails
  }

  return `Follow chef's instruction: "${correctReply}" (do not reply like: "${wrongReply}")`;
}
