import { NextResponse } from "next/server";
import { dbStatus } from "@/lib/db";
import { folderId } from "@/lib/drive";
export async function GET(){return NextResponse.json({ok:true,database:await dbStatus(),folderId:folderId()})}
