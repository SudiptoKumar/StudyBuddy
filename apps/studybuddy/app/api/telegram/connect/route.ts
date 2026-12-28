import {NextRequest,NextResponse} from "next/server";
export async function POST(req:NextRequest){const b=await req.json().catch(()=>({}));const token=String(b.token??"").trim();
 if(!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) return NextResponse.json({ok:false,error:"Bot token format not valid. Get it from @BotFather."},{status:400});
 try{const me=await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json();
  if(!me.ok) return NextResponse.json({ok:false,error:"Telegram rejected this bot token."},{status:400});
  const origin=new URL(req.url).origin; const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
  const wh=await (await fetch(`https://api.telegram.org/bot${token}/setWebhook`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:`${origin}/api/telegram`,...(secret?{secret_token:secret}:{})})})).json();
  const serverToken=Boolean(process.env.TELEGRAM_BOT_TOKEN);
  return NextResponse.json({ok:true,bot:me.result?.username??"",webhook:Boolean(wh.ok),webhookUrl:`${origin}/api/telegram`,serverToken,note:serverToken?"Bot connected. Send /start to your bot.":"Bot checked and webhook set. For replies, save this same token as TELEGRAM_BOT_TOKEN in Vercel, then redeploy. Token is not stored by this check."});}
 catch{return NextResponse.json({ok:false,error:"Telegram check failed. Try again."},{status:400});}}
