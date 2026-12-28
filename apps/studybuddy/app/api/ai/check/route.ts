import {NextRequest,NextResponse} from "next/server";import {callAi,providerById} from "@/lib/ai-providers";
export async function POST(req:NextRequest){const b=await req.json().catch(()=>({}));const provider=String(b.provider??"cerebras");
 try{const text=await callAi({provider,key:String(b.key??""),baseUrl:String(b.baseUrl??""),model:String(b.model??"")},"Reply with exactly: OK","Ping",10);
 return NextResponse.json({ok:true,provider,label:providerById(provider)?.label??provider,model:String(b.model||providerById(provider)?.model||""),reply:text.slice(0,40)});}
 catch(e:any){return NextResponse.json({ok:false,error:String(e?.message??"Check failed").slice(0,160)},{status:400});}}
