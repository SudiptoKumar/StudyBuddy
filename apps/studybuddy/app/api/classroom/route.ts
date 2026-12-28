import { NextRequest, NextResponse } from "next/server";
import { allChapters, courses } from "@/lib/courses";
import {
  aiConfigured, buildClassroom, citationsFor, maybeAi, resolveChapter, saveChat,
} from "@/lib/study-engine";

/** OpenMAIC-style classroom generation. Works in demo mode with no AI key. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "classroom",
    status: "ready",
    mode: aiConfigured() ? "ai-configured" : "demo",
    database: process.env.DATABASE_URL ? "configured" : "not-configured",
    capabilities: ["teacher-script", "slides", "classmate-questions", "quiz", "drive-citations", "neon-session-save"],
    courses: courses.length,
    chapters: allChapters.length,
    usage: "POST { courseId, chapterId }",
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const resolved = resolveChapter(body.courseId, body.chapterId);
  if ("error" in resolved) return NextResponse.json({ ok: false, error: resolved.error }, { status: 404 });
  const { course, chapter } = resolved;

  const { citations, driveCitations, database } = await citationsFor(chapter, chapter.title);
  const classroom = buildClassroom(course, chapter, citations);

  // Optional AI enrichment of the opening teacher line only.
  let mode: "demo" | "ai" = "demo";
  const aiIntro = await maybeAi(
    "You are a kind BBA teacher in Bangladesh. Write a warm 2-sentence classroom opening in simple English. Never use em dash.",
    `Course: ${course.title}\nChapter: ${chapter.title}\nSummary: ${chapter.summary}`,
  );
  if (aiIntro) {
    mode = "ai";
    classroom.teacherScript = `${aiIntro}\n\n${classroom.teacherScript}`;
    classroom.script = [{ speaker: "Teacher", text: aiIntro }, ...classroom.script];
  }

  const saved = await saveChat(
    chapter.id,
    `Classroom: ${chapter.title}`,
    JSON.stringify({ classroomId: classroom.id, slides: classroom.slides.map((s) => s.title), citations: citations.map((c) => c.fileName) }),
  );

  return NextResponse.json({
    ok: true,
    mode,
    database: saved.database === "connected" ? "connected" : database,
    stored: saved.stored,
    driveCitations,
    classroom,
  });
}
