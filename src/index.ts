import "dotenv/config";
import { LaaffIcClient } from "./laaffic";

const client = new LaaffIcClient(
  process.env.LAAFFIC_APP_ID!,
  process.env.LAAFFIC_API_KEY!,
  process.env.LAAFFIC_API_SECRET!
);

async function main() {
  const result = await client.sendSms({
    numbers: "+972501234567",
    content: "Hello from Laaffic!",
  });

  console.log("Response:", JSON.stringify(result, null, 2));
}

main().catch(console.error);
