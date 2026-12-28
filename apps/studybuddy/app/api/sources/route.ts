import { NextRequest, NextResponse } from "next/server";
import { db, dbStatus } from "@/lib/db";
export async function GET(){
 const sql=db();if(!sql)return NextResponse.json({database:"not_connected",files:[],indexed:0,lastSync:null});
 try{
  const files=await sql`SELECT id,name,folder,size,status,synced_at FROM sb_drive_files ORDER BY folder,name LIMIT 200`;
  const meta=await sql`SELECT count(*) FILTER (WHERE status='ready')::int AS c, max(synced_at) AS last FROM sb_drive_files`;
  return NextResponse.json({database:"connected",files,indexed:meta[0]?.c??0,lastSync:meta[0]?.last??null});
 }catch{return NextResponse.json({database:"error",files:[],indexed:0,lastSync:null})}
}
export async function POST(req:NextRequest){
 const b=await req.json().catch(()=>({}));const q=String(b.q??"").slice(0,200);
 const sql=db();if(!sql)return NextResponse.json({database:await dbStatus(),results:[]});
 const words=q.toLowerCase().split(/\W+/).filter(w=>w.length>3).slice(0,5);
 if(!words.length)return NextResponse.json({database:"connected",results:[]});
 try{
  const rows=await sql`SELECT file_id,file_name,content FROM sb_drive_chunks WHERE lower(content) LIKE ${"%"+words[0]+"%"} LIMIT 20`;
  const scored=rows.map((r:any)=>({...r,score:words.filter(w=>r.content.toLowerCase().includes(w)).length})).sort((a:any,b:any)=>b.score-a.score).slice(0,3);
  return NextResponse.json({database:"connected",results:scored.map((r:any)=>({name:r.file_name,text:r.content}))});
 }catch{return NextResponse.json({database:"error",results:[]})}
}
