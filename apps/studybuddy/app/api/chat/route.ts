import { callAi } from "@/lib/ai-providers";
import { NextRequest, NextResponse } from "next/server";
import { userFromRequest, savedAiForUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const question = String(body.question ?? "").slice(0, 1000);
  const course = String(body.course ?? "BBA course");
  const chapter = String(body.chapter ?? "chapter");
  const context = String(body.context ?? "").slice(0, 3000);
  const sources = Array.isArray(body.sources) ? body.sources.slice(0,3).map((x:any)=>({name:String(x.name??"Drive file"),text:String(x.text??"").slice(0,1200)})) : [];
  const cite = sources.length ? `\nSource: ${sources.map((x:any)=>x.name).join(", ")}` : "";
  if (!question) return NextResponse.json({ answer: "Please write a question first.", mode: "demo" });

  const provider = String(body.provider ?? "server");
  if (provider === "demo" || provider === "codex") {
    return NextResponse.json({ mode: "demo", answer: provider === "codex"
      ? `ChatGPT Codex sign-in is not enabled on this server yet. It runs on a self-hosted Study Buddy with each student signing in with their own ChatGPT plan, DeepTutor Codex OAuth route. Demo answer from chapter: ${context}`
      : `Demo mode answer from your chapter material. ${context}${cite}` });
  }
  let cfg = provider === "server"
    ? { provider: process.env.AI_PROVIDER ?? "cerebras", key: process.env.AI_API_KEY ?? "", baseUrl: process.env.AI_BASE_URL, model: process.env.AI_MODEL }
    : { provider, key: String(body.ownKey ?? ""), baseUrl: String(body.ownBase ?? ""), model: String(body.ownModel ?? "") };
  if (!cfg.key) { const u = await userFromRequest(req).catch(() => null); if (u) { const saved = await savedAiForUser(u.id).catch(() => null); if (saved?.key) cfg = { provider: saved.provider || cfg.provider, key: saved.key, baseUrl: saved.baseUrl, model: saved.model }; } }
  if (!cfg.key && !["ollama","lmstudio","custom"].includes(cfg.provider)) {
    return NextResponse.json({ mode: "demo", answer: `From your Drive material: ${sources.map((x:any)=>x.text).join(" ").slice(0,900) || context} For your question "${question}", first write the definition, then the formula or list, then one Bangladesh example.${cite}` });
  }
  try {
    const answer = await callAi(cfg, "You are Study Buddy, a kind BBA and MBA teacher. Simple English, step by step, one Bangladesh example, under 220 words, no em dash.", ["Course: "+course,"Chapter: "+chapter,"Context: "+context,"Drive: "+sources.map((x:any)=>"["+x.name+"] "+x.text).join(" | "),"Question: "+question,"End with Source: file name."].join("\n"));





    return NextResponse.json({ mode: "ai", answer });
  } catch {
    return NextResponse.json({ mode: "demo", answer: `Live AI is configured but the provider did not answer. Chapter reminder: ${context}` });
  }
}