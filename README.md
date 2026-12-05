# ChefAgent

A split-screen demo of an agentic AI assistant for a home chef's WhatsApp and Instagram operations, built with Next.js (App Router), TypeScript, Tailwind CSS, and the Google Gemini API (`@google/genai`).

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set your Gemini API key in `.env.local`:
   ```env
   GEMINI_API_KEY=your_api_key_here
   ```
   Optional: override the model via `GEMINI_MODEL` (defaults to `gemini-4-hydrogen`, with automatic fallback to `gemini-3.8-flash` if unavailable).
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).

## Features
- **Left Panel (Simulated Channels)**: WhatsApp (green bubbles, double ticks) and Instagram DM tabs. Customers can chat in Roman Urdu or English.
- **Right Panel (Chef Dashboard, polls every 2s)**:
  - Pending orders with **Accept** (decrements stock, adds revenue, sends confirmation in chat) and **Reject** (sends polite reason in chat)
  - Live stock table for 6 seeded dishes (PKR) with red low-stock warnings
  - Revenue, order count, and WhatsApp vs Instagram split
  - Agent activity feed showing every Gemini function call (`get_menu`, `check_stock`, `create_pending_order`, `flag_for_chef`)
  - Agent replies list with **Correct** button to save a `chef_rule` that is injected into the system prompt on every subsequent message.
