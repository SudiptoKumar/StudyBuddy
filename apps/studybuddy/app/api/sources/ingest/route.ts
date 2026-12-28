import { NextRequest, NextResponse } from "next/server";
import { db, ensureSchema } from "@/lib/db";
// Muse sync job posts extracted Drive index here. Protected by SYNC_SECRET in Vercel only.
export async function POST(req:NextRequest){
 const secret=process.env.SYNC_SECRET;
 if(!secret||req.headers.get("x-sync-secret")!==secret)return NextResponse.json({error:"unauthorized"},{status:401});
 if(!(await ensureSchema().catch(()=>false)))return NextResponse.json({error:"database not connected"},{status:503});
 const b=await req.json().catch(()=>({}));const files=Array.isArray(b.files)?b.files.slice(0,200):[];
 const sql=db()!;let saved=0;
 for(const f of files){
  await sql`INSERT INTO sb_drive_files(id,name,mime,size,status,folder,modified_at) VALUES(${f.id},${f.name},${f.mime||null},${f.size||0},${f.status||"ready"},${f.folder||null},${f.modifiedAt||null}) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,status=EXCLUDED.status,folder=EXCLUDED.folder,synced_at=now()`;
  await sql`DELETE FROM sb_drive_chunks WHERE file_id=${f.id}`;
  const chunks=Array.isArray(f.chunks)?f.chunks.slice(0,40):[];
  for(let i=0;i<chunks.length;i++)await sql`INSERT INTO sb_drive_chunks(id,file_id,file_name,chunk_index,content) VALUES(${f.id+"-"+i},${f.id},${f.name},${i},${String(chunks[i]).slice(0,2000)})`;
  saved++;
 }
 return NextResponse.json({ok:true,saved});
}
