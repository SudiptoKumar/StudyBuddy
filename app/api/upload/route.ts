import { NextRequest, NextResponse } from "next/server";
import { extractBuffer, SUPPORTED } from "@/lib/extract";
const MAX=10*1024*1024;
export async function POST(req:NextRequest){
 const form=await req.formData().catch(()=>null);const file=form?.get("file");
 if(!(file instanceof File))return NextResponse.json({status:"unsupported",reason:"No file received."},{status:400});
 const meta={name:file.name,size:file.size};
 if(file.size>MAX)return NextResponse.json({...meta,status:"unsupported",reason:"Larger than 10 MB."},{status:413});
 const out=await extractBuffer(file.name,Buffer.from(await file.arrayBuffer()));
 return NextResponse.json({...meta,status:out.status,reason:out.reason,preview:out.text.slice(0,1200),chunks:out.text?[out.text.slice(0,1200)]:[]});
}
export async function GET(){return NextResponse.json({ok:true,maxSizeMB:10,formats:SUPPORTED})}
