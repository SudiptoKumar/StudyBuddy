import {NextRequest,NextResponse} from "next/server";
export async function POST(req:NextRequest){
 const b=await req.json().catch(()=>({}));
 const token=String(b.token??"").trim() || process.env.TELEGRAM_BOT_TOKEN || "";
 if(!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) return NextResponse.json({ok:false,error:"Telegram bot is not configured on the server."},{status:400});
 try{
  const me=await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json();
  if(!me.ok) return NextResponse.json({ok:false,error:"Telegram rejected the server bot token."},{status:400});
  const origin="https://studybuddybba.vercel.app";
  const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
  const wh=await (await fetch(`https://api.telegram.org/bot${token}/setWebhook`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:`${origin}/api/telegram`,...(secret?{secret_token:secret}:{})})})).json();
  return NextResponse.json({ok:true,bot:me.result?.username??"",webhook:Boolean(wh.ok),webhookUrl:`${origin}/api/telegram`,configured:true,note:"Bot connected. Send /start to your bot."});
 }catch{return NextResponse.json({ok:false,error:"Telegram check failed. Try again."},{status:400});}}
