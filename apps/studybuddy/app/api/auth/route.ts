import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { db } from "@/lib/db";
import { ensureAuthSchema, hashPassword, verifyPassword, createSession, sessionCookie, userFromRequest, SESSION_COOKIE, savedAiForUser, deleteSession } from "@/lib/auth";
const clean = (s: unknown, n = 200) => String(s ?? "").trim().slice(0, n);
async function withSettings(user: any, extra: any = {}) { const s = await savedAiForUser(user.id); return { ok: true, user, ai: s ? { provider: s.provider, baseUrl: s.baseUrl, model: s.model, hasKey: s.hasKey } : null, ...extra }; }
export async function GET(req: NextRequest) { const user = await userFromRequest(req); if (!user) return NextResponse.json({ ok: false, user: null }); return NextResponse.json(await withSettings(user)); }
export async function POST(req: NextRequest) {
  const sql = db(); if (!sql) return NextResponse.json({ ok: false, error: "Database not connected" }, { status: 503 });
  await ensureAuthSchema();
  const b = await req.json().catch(() => ({})); const action = clean(b.action, 20);
  if (action === "logout") { await deleteSession(req); const res = NextResponse.json({ ok: true }); res.headers.set("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`); return res; }
  const email = clean(b.email).toLowerCase(); const password = String(b.password ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ ok: false, error: "Enter a valid email" }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ ok: false, error: "Password minimum 8 characters" }, { status: 400 });
  let user: any;
  if (action === "signup") {
    const name = clean(b.name, 80) || email.split("@")[0];
    const rows: any = await sql`INSERT INTO sb_users(id,email,name,pass_hash) VALUES(${randomUUID()},${email},${name},${hashPassword(password)}) ON CONFLICT(email) DO NOTHING RETURNING id,email,name`;
    if (!rows[0]) return NextResponse.json({ ok: false, error: "Account already exists. Log in." }, { status: 409 });
    user = rows[0];
  } else if (action === "login") {
    const rows: any = await sql`SELECT id,email,name,pass_hash FROM sb_users WHERE email=${email} LIMIT 1`;
    if (!rows[0] || !verifyPassword(password, rows[0].pass_hash)) return NextResponse.json({ ok: false, error: "Email or password wrong" }, { status: 401 });
    user = { id: rows[0].id, email: rows[0].email, name: rows[0].name || "" };
  } else return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  const res = NextResponse.json(await withSettings(user)); res.headers.set("Set-Cookie", sessionCookie(await createSession(user.id))); return res;
}
