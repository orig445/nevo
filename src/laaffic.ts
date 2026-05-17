import * as crypto from "crypto";

export interface SendSmsOptions {
  numbers: string | string[];
  content: string;
  senderId?: string;
  orderId?: string;
}

export interface SendSmsResponse {
  code: number;
  message: string;
  data?: unknown;
}

export interface BatchSmsMessage {
  numbers: string | string[];
  content: string;
  senderId?: string;
  orderId?: string;
}

function sign(apiKey: string, apiSecret: string, timestamp: number): string {
  return crypto
    .createHash("md5")
    .update(apiKey + apiSecret + timestamp)
    .digest("hex");
}

function buildHeaders(apiKey: string, apiSecret: string): Record<string, string> {
  const timestamp = Math.floor(Date.now() / 1000);
  return {
    "Content-Type": "application/json;charset=UTF-8",
    "Api-Key": apiKey,
    Sign: sign(apiKey, apiSecret, timestamp),
    Timestamp: String(timestamp),
  };
}

function normalizeNumbers(numbers: string | string[]): string {
  return Array.isArray(numbers) ? numbers.join(",") : numbers;
}

export class LaaffIcClient {
  private readonly baseUrl = "https://api.laaffic.com/v3";

  constructor(
    private readonly appId: string,
    private readonly apiKey: string,
    private readonly apiSecret: string
  ) {}

  async sendSms(options: SendSmsOptions): Promise<SendSmsResponse> {
    const body: Record<string, string> = {
      appId: this.appId,
      numbers: normalizeNumbers(options.numbers),
      content: options.content,
    };
    if (options.senderId) body.senderId = options.senderId;
    if (options.orderId) body.orderId = options.orderId;

    const response = await fetch(`${this.baseUrl}/sendSms`, {
      method: "POST",
      headers: buildHeaders(this.apiKey, this.apiSecret),
      body: JSON.stringify(body),
    });

    return response.json() as Promise<SendSmsResponse>;
  }

  async sendSmsBatch(messages: BatchSmsMessage[]): Promise<SendSmsResponse> {
    const body = {
      appId: this.appId,
      messages: messages.map((m) => ({
        ...m,
        numbers: normalizeNumbers(m.numbers),
      })),
    };

    const response = await fetch(`${this.baseUrl}/sendSms/batch`, {
      method: "POST",
      headers: buildHeaders(this.apiKey, this.apiSecret),
      body: JSON.stringify(body),
    });

    return response.json() as Promise<SendSmsResponse>;
  }
}
