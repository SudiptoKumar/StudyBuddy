import { NextResponse } from "next/server";
import { folderId } from "@/lib/drive";
import { db, dbStatus } from "@/lib/db";
export async function GET(){
 let indexed=0,lastSync=null;const sql=db();
 if(sql){try{const r=await sql`SELECT count(*)::int AS c, max(synced_at) AS last FROM sb_drive_files WHERE status='ready'`;indexed=r[0]?.c??0;lastSync=r[0]?.last??null}catch{}}
 const database=await dbStatus();
 return NextResponse.json({configured:database==="connected",connected:indexed>0,folderId:folderId(),folderName:"7th Semester",indexed,lastSync,database,source:"neon-index"});
}
