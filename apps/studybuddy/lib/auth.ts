import { createHash, randomBytes, scryptSync, timingSafeEqual, createCipheriv, createDecipheriv } from "crypto";
import { db } from "@/lib/db";
export const SESSION_COOKIE = "sb_session";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export async function ensureAuthSchema() {
  const sql = db(); if (!sql) return false;
  await sql`CREATE TABLE IF NOT EXISTS sb_users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, pass_hash TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS sb_sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ DEFAULT now())`;
  await sql`CREATE TABLE IF NOT EXISTS sb_ai_settings(user_id TEXT PRIMARY KEY, provider TEXT, base_url TEXT, model TEXT, key_encrypted TEXT, updated_at TIMESTAMPTZ DEFAULT now())`;
  return true;
}
export function hashPassword(pw: string) { const salt = randomBytes(16).toString("hex"); return salt + ":" + scryptSync(pw, salt, 64).toString("hex"); }
export function verifyPassword(pw: string, stored: string) { const [salt, hash] = String(stored).split(":"); if (!salt || !hash) return false; const got = scryptSync(pw, salt, 64); const want = Buffer.from(hash, "hex"); return got.length === want.length && timingSafeEqual(got, want); }
function encKey() { const secret = process.env.AUTH_SECRET || process.env.AI_SETTINGS_SECRET || process.env.DATABASE_URL || ""; if (!secret) throw new Error("Server secret not configured"); return createHash("sha256").update("sb-ai-settings-v1:" + secret).digest(); }
export function encryptSecret(plain: string) { if (!plain) return ""; const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", encKey(), iv); const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]); return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), enc.toString("base64url")].join("."); }
export function decryptSecret(stored: string) { if (!stored) return ""; const [, iv, tag, enc] = stored.split("."); const d = createDecipheriv("aes-256-gcm", encKey(), Buffer.from(iv, "base64url")); d.setAuthTag(Buffer.from(tag, "base64url")); return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8"); }
export async function createSession(userId: string) { const sql = db()!; const token = randomBytes(32).toString("base64url"); await sql`INSERT INTO sb_sessions(token_hash,user_id,expires_at) VALUES(${sha(token)},${userId},now()+interval '30 days')`; return token; }
export function sessionCookie(token: string) { return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 24 * 3600}`; }
export async function userFromRequest(req: Request) {
  const sql = db(); if (!sql) return null;
  const cookie = req.headers.get("cookie") || ""; const m = cookie.match(new RegExp(SESSION_COOKIE + "=([^;]+)")); if (!m) return null;
  await ensureAuthSchema();
  const rows: any = await sql`SELECT u.id,u.email,u.name FROM sb_sessions s JOIN sb_users u ON u.id=s.user_id WHERE s.token_hash=${sha(decodeURIComponent(m[1]))} AND s.expires_at>now() LIMIT 1`;
  return rows[0] ? { id: rows[0].id, email: rows[0].email, name: rows[0].name || "" } : null;
}
export async function savedAiForUser(userId: string) {
  const sql = db(); if (!sql) return null; await ensureAuthSchema();
  const rows: any = await sql`SELECT provider,base_url,model,key_encrypted FROM sb_ai_settings WHERE user_id=${userId} LIMIT 1`;
  if (!rows[0]) return null;
  let key = ""; try { key = decryptSecret(rows[0].key_encrypted || ""); } catch { key = ""; }
  return { provider: rows[0].provider || "", baseUrl: rows[0].base_url || "", model: rows[0].model || "", key, hasKey: !!key };
}
export async function deleteSession(req: Request) { const sql=db(); if(!sql) return; const m=(req.headers.get("cookie")||"").match(new RegExp(SESSION_COOKIE+"=([^;]+)")); if(m){ await ensureAuthSchema(); await sql`DELETE FROM sb_sessions WHERE token_hash=${sha(decodeURIComponent(m[1]))}`; } }
