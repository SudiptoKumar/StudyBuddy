import { neon } from "@neondatabase/serverless";
export function db(){const url=process.env.DATABASE_URL;return url?neon(url):null}
export async function ensureSchema(){
 const sql=db();if(!sql)return false;
 await sql`CREATE TABLE IF NOT EXISTS sb_chats(id TEXT PRIMARY KEY, chapter_id TEXT, question TEXT, answer TEXT, created_at TIMESTAMPTZ DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS sb_progress(chapter_id TEXT PRIMARY KEY, mastery INT DEFAULT 0, weak BOOLEAN DEFAULT false, due_at DATE, attempts INT DEFAULT 0, updated_at TIMESTAMPTZ DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS sb_drive_files(id TEXT PRIMARY KEY, name TEXT, mime TEXT, size BIGINT, status TEXT, folder TEXT, modified_at TEXT, synced_at TIMESTAMPTZ DEFAULT now())`;
 await sql`CREATE TABLE IF NOT EXISTS sb_drive_chunks(id TEXT PRIMARY KEY, file_id TEXT, file_name TEXT, chunk_index INT, content TEXT)`;
 await sql`CREATE TABLE IF NOT EXISTS sb_tokens(id TEXT PRIMARY KEY, encrypted TEXT, updated_at TIMESTAMPTZ DEFAULT now())`;
 return true;
}
export async function dbStatus(){if(!process.env.DATABASE_URL)return"not_connected";try{await ensureSchema();return"connected"}catch(e:any){return"error:"+String(e?.message||e).replace(/postgres[^ ]*/g,"[url]").slice(0,160)}}
