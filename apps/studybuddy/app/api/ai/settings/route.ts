import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureAuthSchema, encryptSecret, userFromRequest, savedAiForUser } from "@/lib/auth";
export async function GET(req: NextRequest) { const user = await userFromRequest(req); if (!user) return NextResponse.json({ ok: false, error: "Log in first" }, { status: 401 }); const s = await savedAiForUser(user.id); return NextResponse.json({ ok: true, ai: s ? { provider: s.provider, baseUrl: s.baseUrl, model: s.model, hasKey: s.hasKey } : null }); }
export async function PUT(req: NextRequest) {
  const user = await userFromRequest(req); if (!user) return NextResponse.json({ ok: false, error: "Log in first" }, { status: 401 });
  const sql = db(); if (!sql) return NextResponse.json({ ok: false, error: "Database not connected" }, { status: 503 });
  await ensureAuthSchema(); const b = await req.json().catch(() => ({}));
  const provider = String(b.provider ?? "").slice(0, 40); const baseUrl = String(b.baseUrl ?? "").slice(0, 300); const model = String(b.model ?? "").slice(0, 120); const key = String(b.key ?? "");
  const existing = await savedAiForUser(user.id);
  const encrypted = key ? encryptSecret(key) : (existing?.key ? encryptSecret(existing.key) : "");
  await sql`INSERT INTO sb_ai_settings(user_id,provider,base_url,model,key_encrypted,updated_at) VALUES(${user.id},${provider},${baseUrl},${model},${encrypted},now()) ON CONFLICT(user_id) DO UPDATE SET provider=EXCLUDED.provider,base_url=EXCLUDED.base_url,model=EXCLUDED.model,key_encrypted=EXCLUDED.key_encrypted,updated_at=now()`;
  return NextResponse.json({ ok: true, saved: "account", hasKey: !!(key || existing?.hasKey) });
}
