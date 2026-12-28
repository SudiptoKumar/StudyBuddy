import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const question = String(body.question ?? "").slice(0, 1000);
  const course = String(body.course ?? "BBA course");
  const chapter = String(body.chapter ?? "chapter");
  const context = String(body.context ?? "").slice(0, 3000);
  if (!question) return NextResponse.json({ answer: "Please write a question first.", mode: "demo" });

  const provider = String(body.provider ?? "server");
  if (provider === "demo" || provider === "codex") {
    return NextResponse.json({ mode: "demo", answer: provider === "codex"
      ? `ChatGPT Codex sign-in is not enabled on this server yet. It runs on a self-hosted Study Buddy with each student signing in with their own ChatGPT plan, DeepTutor Codex OAuth route. Demo answer from chapter: ${context}`
      : `Demo mode answer from your chapter material. ${context}` });
  }
  const own = provider === "own";
  const key = own ? String(body.ownKey ?? "") : process.env.AI_API_KEY;
  const base = (own ? String(body.ownBase ?? "https://api.openai.com/v1") : process.env.AI_BASE_URL ?? "https://api.cerebras.ai/v1").replace(/\/$/, "");
  const model = own ? String(body.ownModel ?? "gpt-4o-mini") : process.env.AI_MODEL ?? "llama-3.3-70b";
  if (!key) {
    return NextResponse.json({
      mode: "demo",
      answer: `Demo mode answer from your chapter material. Course: ${course}. Chapter: ${chapter}. ${context} For your question "${question}", first write the definition, then the formula or list, then one Bangladesh example. Add AI_API_KEY in Vercel, or use AI Settings with your own key, to turn live AI teacher on.`,
    });
  }
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model, temperature: 0.4, max_tokens: 700,
        messages: [
          { role: "system", content: "You are Study Buddy, a kind BBA and MBA teacher for Bangladesh students. Teach in simple English, step by step, with one Bangladesh example. Answer from the chapter context first. Never use em dash. Keep under 220 words." },
          { role: "user", content: `Course: ${course}\nChapter: ${chapter}\nChapter context: ${context}\nStudent question: ${question}` },
        ],
      }),
    });
    if (!res.ok) throw new Error("ai provider error");
    const data = await res.json();
    const answer = data.choices?.[0]?.message?.content ?? "No answer returned. Please try again.";
    return NextResponse.json({ mode: "ai", answer });
  } catch {
    return NextResponse.json({ mode: "demo", answer: `Live AI is configured but the provider did not answer. Chapter reminder: ${context}` });
  }
}
