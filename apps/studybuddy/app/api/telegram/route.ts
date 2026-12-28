import { NextRequest, NextResponse } from "next/server";
import { handleTelegramUpdate } from "@/lib/telegram";
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-telegram-bot-api-secret-token") !== secret) return NextResponse.json({ ok: false }, { status: 401 });
  const update = await req.json().catch(() => ({}));
  await handleTelegramUpdate(update);
  return NextResponse.json({ ok: true });
}
export async function GET() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  let bot = "";
  if (token) { try { const me = await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json(); bot = me.result?.username ?? ""; } catch {} }
  return NextResponse.json({ ok: true, bot: bot || "Study Buddy", username: bot, configured: Boolean(token) });
}
