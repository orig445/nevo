/**
 * Example: connect to WhatsApp Web, listen for incoming messages,
 * and send a test message.
 *
 * Run:  npx ts-node src/whatsapp-example.ts
 */

import "dotenv/config";
import { WhatsAppClient, toWhatsAppId, WhatsAppMessage } from "./whatsapp";

const wa = new WhatsAppClient();

// ── Events ────────────────────────────────────────────

wa.on("qr", () => {
  // The QR code is already printed in the terminal by the module.
  // You can also open https://web.whatsapp.com and scan there.
});

wa.on("ready", async () => {
  const myId = await wa.getMyId();
  console.log("Logged in as:", myId);

  // ── Example 1: list chats ───────────────────────────
  const chats = await wa.getChats();
  console.log("\nFirst 5 chats:");
  chats.slice(0, 5).forEach((c) =>
    console.log(` • [${c.id}] ${c.name}`)
  );

  // ── Example 2: send a message ───────────────────────
  const TARGET_PHONE = process.env.WHATSAPP_TARGET_PHONE;
  if (TARGET_PHONE) {
    const result = await wa.send({
      to: toWhatsAppId(TARGET_PHONE), // e.g. "0501234567"
      body: "שלום! זוהי הודעת בדיקה מהמודול 🎉",
    });
    console.log("\nSend result:", result);
  } else {
    console.log(
      "\nTip: set WHATSAPP_TARGET_PHONE in .env to send a test message."
    );
  }

  // ── Example 3: read last messages from first chat ───
  if (chats.length > 0) {
    const msgs = await wa.getMessages(chats[0].id, 5);
    console.log(`\nLast 5 messages in "${chats[0].name}":`);
    msgs.forEach((m) =>
      console.log(
        ` [${new Date(m.timestamp * 1000).toLocaleString("he-IL")}] ${m.from}: ${m.body}`
      )
    );
  }
});

// ── Incoming message handler ───────────────────────────
wa.on("message", (msg: WhatsAppMessage) => {
  console.log(`\n📩 New message from ${msg.from}: ${msg.body}`);

  // Auto-reply example (optional – uncomment to enable):
  // await wa.send({ to: msg.from, body: "קיבלתי את הודעתך!" });
});

wa.on("disconnected", (reason: string) => {
  console.log("Disconnected:", reason);
  process.exit(1);
});

// ── Start ─────────────────────────────────────────────
console.log("Starting WhatsApp client…");
wa.start().catch(console.error);
