import { NextResponse } from "next/server";
import { db, dbStatus } from "@/lib/db";
import { folderId } from "@/lib/drive";
import { aiConfigured } from "@/lib/study-engine";

export async function GET() {
  const database = await dbStatus();
  let indexed = 0;
  let lastSync: string | null = null;
  const sql = db();
  if (sql && database === "connected") {
    try {
      const r: any[] = await sql`SELECT count(*)::int AS c, max(synced_at) AS last FROM sb_drive_files WHERE status='ready'`;
      indexed = r[0]?.c ?? 0;
      lastSync = r[0]?.last ?? null;
    } catch { /* indexed stays 0, drive status below stays honest */ }
  }
  const mode = aiConfigured() ? "ai-configured" : "demo";
  const persistence = database === "connected" ? "neon" : database === "not_connected" ? "not-configured" : "error";
  return NextResponse.json({
    ok: true,
    database,
    folderId: folderId(),
    drive: {
      status: indexed > 0 ? "indexed" : database === "connected" ? "waiting-for-sync" : "not-configured",
      folderId: folderId(),
      folderName: "7th Semester",
      indexed,
      lastSync,
    },
    classroom: { status: "ready", mode, endpoint: "/api/classroom", persistence },
    tutor: { status: "ready", mode, endpoint: "/api/tutor", persistence },
  });
}
