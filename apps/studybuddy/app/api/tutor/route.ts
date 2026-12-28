import { NextRequest, NextResponse } from "next/server";
import {
  aiConfigured, citationsFor, judgeQuiz, maybeAi, resolveChapter, revisionDue, saveChat, tutorAnswer,
} from "@/lib/study-engine";

/** DeepTutor-style tutor core: ask, quiz-judge, revision-due. Demo-safe. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "tutor",
    status: "ready",
    mode: aiConfigured() ? "ai-configured" : "demo",
    database: process.env.DATABASE_URL ? "configured" : "not-configured",
    capabilities: ["ask", "quiz-judge", "revision-due", "drive-citations", "mastery-scheduler"],
    usage: "POST { action: 'ask' | 'quiz-judge' | 'revision-due', courseId, chapterId, question?, quizIndex?, selectedIndex? }",
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "ask");

  if (action === "revision-due") {
    const result = await revisionDue(body.progress);
    return NextResponse.json({ ok: true, action, ...result });
  }

  const resolved = resolveChapter(body.courseId, body.chapterId);
  if ("error" in resolved) return NextResponse.json({ ok: false, error: resolved.error }, { status: 404 });
  const { course, chapter } = resolved;

  if (action === "quiz-judge") {
    const result = await judgeQuiz(course, chapter, body);
    if ("error" in result) return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, action, ...result });
  }

  if (action === "ask") {
    const question = String(body.question ?? "").trim().slice(0, 1000);
    if (!question) return NextResponse.json({ ok: false, error: "Write a question first." }, { status: 400 });
    const { citations, driveCitations, database } = await citationsFor(chapter, question);
    const demo = tutorAnswer(course, chapter, question, citations);
    let mode: "demo" | "ai" = "demo";
    let answer = demo.answer;
    const ai = await maybeAi(
      "You are Study Buddy, a Socratic BBA tutor for Bangladesh students. Answer in simple English, step by step, one Bangladesh example, end with one Socratic check question. Never use em dash. Keep under 220 words.",
      `Course: ${course.title}\nChapter: ${chapter.title}\nContext: ${chapter.summary}\nKey points: ${chapter.points.join("; ")}\nDrive sources: ${citations.map((c) => `[${c.fileName}] ${c.excerpt}`).join("\n")}\nStudent question: ${question}`,
    );
    if (ai) {
      mode = "ai";
      answer = `${ai}\n\nSource: ${citations.map((c) => c.fileName).join(", ")}`;
    }
    const saved = await saveChat(chapter.id, question, answer);
    return NextResponse.json({
      ok: true, action, mode,
      database: saved.database === "connected" ? "connected" : database,
      stored: saved.stored,
      courseId: course.id, chapterId: chapter.id, chapterTitle: chapter.title,
      question, answer, steps: demo.steps, followUp: demo.followUp,
      citations, driveCitations,
    });
  }

  return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
}
