import { Client, LocalAuth, Message, MessageMedia } from "whatsapp-web.js";
import qrcode from "qrcode-terminal";
import { EventEmitter } from "events";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface WhatsAppMessage {
  id: string;
  from: string;
  to: string;
  body: string;
  timestamp: number;
  isGroupMsg: boolean;
  hasMedia: boolean;
  type: string;
  author?: string; // sender inside a group
}

export interface SendMessageOptions {
  /** WhatsApp ID in the format  972501234567@c.us  or  group-id@g.us */
  to: string;
  body: string;
  /** Optional: local path or URL to an image/file to attach */
  mediaPath?: string;
}

export interface SendMessageResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// ─────────────────────────────────────────────
// Helper – normalize phone numbers
// ─────────────────────────────────────────────

/**
 * Convert a plain phone number like "0501234567" or "+972501234567"
 * into the WhatsApp ID format "972501234567@c.us".
 */
export function toWhatsAppId(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  // Israeli numbers starting with 0 → replace leading 0 with 972
  const normalized = digits.startsWith("0") ? "972" + digits.slice(1) : digits;
  return `${normalized}@c.us`;
}

// ─────────────────────────────────────────────
// WhatsAppClient
// ─────────────────────────────────────────────

export class WhatsAppClient extends EventEmitter {
  private client: Client;
  private ready = false;

  /**
   * @param sessionDir  Directory where the session/auth data is stored.
   *                    Defaults to ".wwebjs_auth" in the current working directory.
   */
  constructor(sessionDir = ".wwebjs_auth") {
    super();

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: sessionDir }),
      puppeteer: {
        // Run Chromium in headless mode (no visible window)
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-gpu",
        ],
      },
    });

    this._registerInternalEvents();
  }

  // ─────────────────────────────────────────
  // Internal event wiring
  // ─────────────────────────────────────────

  private _registerInternalEvents(): void {
    // Print QR code in the terminal on first login
    this.client.on("qr", (qr: string) => {
      console.log("\n📱 Scan this QR code with WhatsApp to log in:\n");
      qrcode.generate(qr, { small: true });
      this.emit("qr", qr);
    });

    this.client.on("authenticated", () => {
      console.log("✅ WhatsApp authenticated successfully");
      this.emit("authenticated");
    });

    this.client.on("ready", () => {
      this.ready = true;
      console.log("🟢 WhatsApp client is ready");
      this.emit("ready");
    });

    this.client.on("disconnected", (reason: string) => {
      this.ready = false;
      console.warn("🔴 WhatsApp disconnected:", reason);
      this.emit("disconnected", reason);
    });

    this.client.on("auth_failure", (message: string) => {
      console.error("❌ WhatsApp authentication failed:", message);
      this.emit("auth_failure", message);
    });

    // Forward incoming messages
    this.client.on("message", (msg: Message) => {
      const parsed = this._parseMessage(msg);
      this.emit("message", parsed);
    });

    // Forward messages sent by this account from another device
    this.client.on("message_create", (msg: Message) => {
      if (msg.fromMe) {
        const parsed = this._parseMessage(msg);
        this.emit("message_sent", parsed);
      }
    });
  }

  // ─────────────────────────────────────────
  // Public API
  // ─────────────────────────────────────────

  /** Start the client. Shows a QR code on first run. */
  async start(): Promise<void> {
    await this.client.initialize();
  }

  /** Gracefully shut down the client. */
  async stop(): Promise<void> {
    await this.client.destroy();
    this.ready = false;
  }

  /**
   * Send a text (or media) message.
   *
   * @example
   * await wa.send({ to: toWhatsAppId("0501234567"), body: "שלום!" });
   */
  async send(options: SendMessageOptions): Promise<SendMessageResult> {
    this._assertReady();

    try {
      let message;

      if (options.mediaPath) {
        const media = await MessageMedia.fromUrl(options.mediaPath);
        message = await this.client.sendMessage(options.to, media, {
          caption: options.body,
        });
      } else {
        message = await this.client.sendMessage(options.to, options.body);
      }

      return { success: true, messageId: message.id._serialized };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      return { success: false, error };
    }
  }

  /**
   * Get all chats (conversations).
   * Returns an array of objects with id, name and the last message timestamp.
   */
  async getChats(): Promise<{ id: string; name: string; lastMessageAt: number }[]> {
    this._assertReady();
    const chats = await this.client.getChats();
    return chats.map((c) => ({
      id: c.id._serialized,
      name: c.name,
      lastMessageAt: c.timestamp ?? 0,
    }));
  }

  /**
   * Fetch recent messages from a specific chat.
   *
   * @param chatId  WhatsApp ID (e.g. "972501234567@c.us")
   * @param limit   Maximum number of messages to return (default: 20)
   */
  async getMessages(chatId: string, limit = 20): Promise<WhatsAppMessage[]> {
    this._assertReady();
    const chat = await this.client.getChatById(chatId);
    const msgs = await chat.fetchMessages({ limit });
    return msgs.map((m) => this._parseMessage(m));
  }

  /** Get the phone number / ID of the logged-in account. */
  async getMyId(): Promise<string> {
    this._assertReady();
    const info = this.client.info;
    return info.wid._serialized;
  }

  /** True once the client has finished initializing and is logged in. */
  get isReady(): boolean {
    return this.ready;
  }

  // ─────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────

  private _assertReady(): void {
    if (!this.ready) {
      throw new Error("WhatsApp client is not ready yet. Wait for the 'ready' event.");
    }
  }

  private _parseMessage(msg: Message): WhatsAppMessage {
    return {
      id: msg.id._serialized,
      from: msg.from,
      to: msg.to,
      body: msg.body,
      timestamp: msg.timestamp,
      isGroupMsg: msg.from.endsWith("@g.us"),
      hasMedia: msg.hasMedia,
      type: msg.type,
      author: msg.author ?? undefined,
    };
  }
}
