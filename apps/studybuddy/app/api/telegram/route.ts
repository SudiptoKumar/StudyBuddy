import { NextRequest, NextResponse } from "next/server";
import { handleTelegramUpdate } from "@/lib/telegram";

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const update = await req.json().catch(() => ({}));
  await handleTelegramUpdate(update);
  return NextResponse.json({ ok: true });
}
export async function GET() {
  return NextResponse.json({ ok: true, bot: "Study Buddy", configured: Boolean(process.env.TELEGRAM_BOT_TOKEN) });
}
