import { NextRequest, NextResponse } from "next/server";
import { db, ensureSchema, dbStatus } from "@/lib/db";
export async function GET(){return NextResponse.json({database:await dbStatus(),mode:process.env.DATABASE_URL?"neon":"local"})}
export async function POST(req:NextRequest){
 const b=await req.json().catch(()=>({}));
 if(!process.env.DATABASE_URL)return NextResponse.json({stored:false,mode:"local"});
 try{await ensureSchema();const sql=db()!;
  if(b.type==="progress")await sql`INSERT INTO sb_progress(chapter_id,mastery,weak,due_at,attempts) VALUES(${b.chapterId},${b.mastery||0},${Boolean(b.weak)},${b.due||null},${b.attempts||0}) ON CONFLICT(chapter_id) DO UPDATE SET mastery=EXCLUDED.mastery,weak=EXCLUDED.weak,due_at=EXCLUDED.due_at,attempts=EXCLUDED.attempts,updated_at=now()`;
  else await sql`INSERT INTO sb_chats(id,chapter_id,question,answer) VALUES(${crypto.randomUUID()},${b.chapterId||null},${String(b.question||"").slice(0,1000)},${String(b.answer||"").slice(0,4000)})`;
  return NextResponse.json({stored:true,mode:"neon"});
 }catch{return NextResponse.json({stored:false,mode:"local",error:"database error"})}
}
