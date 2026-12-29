import { jsonOk } from "@/lib/api-utils";
import { getMockCards } from "@/lib/mock-content";

export const dynamic = "force-dynamic";

export async function GET() {
  const cards = getMockCards();
  return jsonOk({
    demo: true,
    status: "success",
    cards,
    warnings: [
      "当前为演示数据，不调用扣子工作流，也不会产生 MiniMax 费用。",
    ],
    parseOk: cards.length > 0,
  });
}

export async function POST() {
  return GET();
}
