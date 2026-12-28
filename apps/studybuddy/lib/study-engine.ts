import { allChapters, courses, type Chapter, type Course } from "@/lib/courses";
import { db, ensureSchema } from "@/lib/db";
import { knowledgeTypeFor, nextReviewDate } from "@/lib/deeptutor/scheduler";

/**
 * Working OpenMAIC-style classroom generation + DeepTutor-style tutor core
 * for Study Buddy. Deterministic from lib/courses so it works with no AI
 * key and no database (demo mode); when DATABASE_URL is set, Drive chunks
 * from Neon sb_drive_chunks are keyword-searched for citations and
 * sessions/progress are saved to sb_chats / sb_progress. When an
 * OpenAI-compatible AI key is configured it only enriches the teacher /
 * tutor wording; the structured result never depends on it.
 */

export type Citation = { fileName: string; excerpt: string; source: "drive" | "course" };
export type DbState = "connected" | "not-configured" | "error";

const STOP = new Set("the a an and or of to in is are for with from that this what why how when which does do can you your chapter course explain tell give me about into over under between".split(" "));

export function keywords(text: string, limit = 8): string[] {
  const seen = new Set<string>();
  for (const w of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (w.length > 3 && !STOP.has(w)) seen.add(w);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

export function resolveChapter(courseId?: unknown, chapterId?: unknown):
  | { course: Course; chapter: Chapter }
  | { error: string } {
  const cid = typeof courseId === "string" && courseId ? courseId : undefined;
  const chid = typeof chapterId === "string" && chapterId ? chapterId : undefined;
  if (chid) {
    const hit = allChapters.find(({ chapter }) => chapter.id === chid && (!cid || chapter.id === chid));
    const scoped = cid ? allChapters.find(({ course, chapter }) => course.id === cid && chapter.id === chid) : hit;
    if (!scoped) return { error: `Unknown chapter: ${chid}` };
    return scoped;
  }
  if (cid) {
    const course = courses.find((c) => c.id === cid);
    if (!course) return { error: `Unknown course: ${cid}` };
    return { course, chapter: course.chapters[0] };
  }
  return { course: courses[0], chapter: courses[0].chapters[0] };
}

export function courseCitation(chapter: Chapter): Citation {
  return { fileName: chapter.source, excerpt: chapter.summary.slice(0, 320), source: "course" };
}

function excerptAround(content: string, words: string[]): string {
  const lower = content.toLowerCase();
  let at = -1;
  for (const w of words) { const i = lower.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, (at < 0 ? 0 : at) - 90);
  return content.slice(start, start + 340).replace(/\s+/g, " ").trim();
}

/** Keyword search over Neon sb_drive_chunks. Never throws. */
export async function searchDriveChunks(query: string, limit = 3): Promise<{ citations: Citation[]; database: DbState }> {
  const sql = db();
  if (!sql) return { citations: [], database: "not-configured" };
  const words = keywords(query, 5);
  if (!words.length) return { citations: [], database: "connected" };
  try {
    await ensureSchema();
    const where = words.map((_, i) => `lower(content) LIKE $${i + 1}`).join(" OR ");
    const rows: any[] = await (sql as any).query(
      `SELECT file_name, content FROM sb_drive_chunks WHERE ${where} LIMIT 40`,
      words.map((w) => `%${w}%`),
    );
    const scored = rows
      .map((r) => ({
        fileName: String(r.file_name || "Drive file"),
        excerpt: excerptAround(String(r.content || ""), words),
        source: "drive" as const,
        score: words.filter((w) => String(r.content || "").toLowerCase().includes(w)).length,
      }))
      .filter((r) => r.excerpt)
      .sort((a, b) => b.score - a.score);
    const seen = new Set<string>();
    const citations: Citation[] = [];
    for (const r of scored) {
      const key = `${r.fileName}|${r.excerpt.slice(0, 80)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push({ fileName: r.fileName, excerpt: r.excerpt, source: "drive" });
      if (citations.length >= limit) break;
    }
    return { citations, database: "connected" };
  } catch {
    return { citations: [], database: "error" };
  }
}

/** Citations for a chapter/question: Drive chunks first, course source always. */
export async function citationsFor(chapter: Chapter, query: string) {
  const drive = await searchDriveChunks(`${chapter.title} ${query} ${chapter.points.join(" ")}`);
  return {
    citations: [...drive.citations, courseCitation(chapter)],
    driveCitations: drive.citations.length,
    database: drive.database,
  };
}

export async function saveChat(chapterId: string, question: string, answer: string):
  Promise<{ stored: boolean; database: DbState }> {
  const sql = db();
  if (!sql) return { stored: false, database: "not-configured" };
  try {
    await ensureSchema();
    await sql`INSERT INTO sb_chats(id,chapter_id,question,answer) VALUES(${crypto.randomUUID()},${chapterId},${question.slice(0, 1000)},${answer.slice(0, 8000)})`;
    return { stored: true, database: "connected" };
  } catch {
    return { stored: false, database: "error" };
  }
}

export const aiConfigured = () => Boolean(process.env.AI_API_KEY);

/** Optional AI enrichment. Returns null on any failure; callers keep demo text. */
export async function maybeAi(system: string, user: string): Promise<string | null> {
  const key = process.env.AI_API_KEY;
  if (!key) return null;
  const base = (process.env.AI_BASE_URL ?? "https://api.cerebras.ai/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL ?? "llama-3.3-70b";
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model, temperature: 0.4, max_tokens: 500,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = String(data.choices?.[0]?.message?.content ?? "").trim();
    return text || null;
  } catch {
    return null;
  }
}

export type Slide = { id: string; title: string; bullets: string[]; speakerNotes: string; citations: string[] };

export function buildClassroom(course: Course, chapter: Chapter, citations: Citation[]) {
  const citeNames = citations.map((c) => c.fileName);
  const drive = citations.filter((c) => c.source === "drive");
  const slides: Slide[] = [
    {
      id: "welcome", title: chapter.title,
      bullets: [course.title, chapter.summary],
      speakerNotes: `Welcome. Today we learn ${chapter.title} from ${course.code}. By the end you can define it, calculate or list it, and give one Bangladesh example.`,
      citations: citeNames,
    },
    {
      id: "core", title: "Core ideas",
      bullets: chapter.points,
      speakerNotes: `Remember these ${chapter.points.length} points in order. Exam answers score when definition comes first, then the list.`,
      citations: citeNames,
    },
    {
      id: "formula", title: chapter.formula ? "Formula" : "Key list",
      bullets: chapter.formula ? [chapter.formula, chapter.points[0]] : chapter.points.slice(0, 3),
      speakerNotes: chapter.formula
        ? "Write the formula, name every symbol, then put numbers. Never start with numbers alone."
        : "Learn this list as a set. Viva questions usually ask the full list.",
      citations: citeNames,
    },
    {
      id: "example", title: "Bangladesh example",
      bullets: [chapter.example],
      speakerNotes: "Connect the theory to this example. One local example makes an answer feel real to the examiner.",
      citations: citeNames,
    },
    {
      id: "sources", title: "From your material",
      bullets: drive.length
        ? drive.map((c) => `${c.fileName}: ${c.excerpt}`)
        : [`${chapter.source}: ${chapter.summary}`],
      speakerNotes: drive.length
        ? "These lines come from your Drive files indexed in Neon. Cite the file name in your answer."
        : "Drive chunks are not indexed yet, so this slide uses the chapter course source. Sync Drive to add file citations.",
      citations: citeNames,
    },
    {
      id: "recap", title: "Recap and quiz",
      bullets: [chapter.points[0], chapter.example, "Now answer the quiz below."],
      speakerNotes: "Say the chapter in two sentences in your own words, then take the quiz. Wrong answers go to Memory revision.",
      citations: citeNames,
    },
  ];
  const classmateQuestions = [
    {
      speaker: "Classmate",
      question: `Teacher, why does "${chapter.points[0]}" matter in the exam?`,
      teacherAnswer: `Because it is the first line of a full answer on ${chapter.title}. Write it, then explain with the example: ${chapter.example}`,
    },
    {
      speaker: "Classmate",
      question: chapter.formula
        ? "What is the most common mistake with this formula?"
        : "How do I remember this list in the viva?",
      teacherAnswer: chapter.formula
        ? `Using ${chapter.formula} without naming the symbols or units. Name first, calculate second, interpret last.`
        : `Group the points: ${chapter.points.join("; ")}. Say them in the same order every time.`,
    },
  ];
  const script = [
    { speaker: "Teacher", text: slides[0].speakerNotes },
    { speaker: "Teacher", text: chapter.summary },
    { speaker: "Teacher", text: `Core ideas: ${chapter.points.join(". ")}.` },
    ...(chapter.formula ? [{ speaker: "Teacher", text: `Formula: ${chapter.formula}` }] : []),
    { speaker: "Teacher", text: `Example: ${chapter.example}` },
    ...classmateQuestions.flatMap((q) => [
      { speaker: q.speaker, text: q.question },
      { speaker: "Teacher", text: q.teacherAnswer },
    ]),
    { speaker: "Teacher", text: slides[5].speakerNotes },
  ];
  return {
    id: crypto.randomUUID(),
    courseId: course.id, chapterId: chapter.id,
    courseTitle: course.title, courseCode: course.code, chapterTitle: chapter.title,
    teacherScript: script.filter((s) => s.speaker === "Teacher").map((s) => s.text).join("\n\n"),
    script, slides, classmateQuestions,
    quiz: chapter.quiz.map((q, i) => ({ index: i, q: q.q, options: q.options })),
    citations,
    generatedAt: new Date().toISOString(),
  };
}

export function tutorAnswer(course: Course, chapter: Chapter, question: string, citations: Citation[]) {
  const words = keywords(question, 8);
  const ranked = [...chapter.points]
    .map((p) => ({ p, score: words.filter((w) => p.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.score - a.score);
  const focus = ranked[0]?.score > 0 ? ranked[0].p : chapter.points[0];
  const drive = citations.filter((c) => c.source === "drive");
  const steps = [
    `Start here: ${focus}.`,
    chapter.summary,
    ...(chapter.formula ? [`Formula: ${chapter.formula}`] : []),
    `Example: ${chapter.example}`,
    ...(drive.length ? [`From your Drive: ${drive[0].excerpt} (${drive[0].fileName})`] : []),
  ];
  const followUp = `Now you try: in your own words, why does "${focus}" matter for ${chapter.title}?`;
  const answer = [
    `Good question on ${chapter.title} (${course.code}).`,
    ...steps,
    `Socratic check: ${followUp}`,
    `Source: ${citations.map((c) => c.fileName).join(", ")}`,
  ].join("\n\n");
  return { answer, steps, followUp };
}

export type ProgressRow = { chapterId: string; mastery: number; weak: boolean; due: string; attempts: number };

export async function judgeQuiz(course: Course, chapter: Chapter, body: any) {
  const index = Number.isInteger(body?.quizIndex) ? body.quizIndex : 0;
  const quiz = chapter.quiz[index];
  if (!quiz) return { error: `Unknown quizIndex: ${index}` as const };
  let selected: number | null = Number.isInteger(body?.selectedIndex) ? body.selectedIndex : null;
  if (selected === null && typeof body?.answer === "string") {
    const at = quiz.options.findIndex((o) => o.toLowerCase() === body.answer.trim().toLowerCase());
    selected = at >= 0 ? at : null;
  }
  if (selected === null || selected < 0 || selected >= quiz.options.length) {
    return { error: "Send selectedIndex or answer matching one option." as const };
  }
  const correct = selected === quiz.answer;

  // Existing mastery: Neon row wins, then client local progress, then base 20.
  let base = Number.isFinite(body?.currentMastery) ? Number(body.currentMastery) : 20;
  let attempts = Number.isFinite(body?.attempts) ? Number(body.attempts) : 0;
  let database: DbState = db() ? "connected" : "not-configured";
  const sql = db();
  if (sql) {
    try {
      await ensureSchema();
      const rows: any[] = await sql`SELECT mastery, attempts FROM sb_progress WHERE chapter_id=${chapter.id}`;
      if (rows[0]) { base = Number(rows[0].mastery ?? base); attempts = Number(rows[0].attempts ?? attempts); }
    } catch { database = "error"; }
  }
  const mastery = Math.max(5, Math.min(100, base + (correct ? 18 : -12)));
  const due = nextReviewDate(mastery, course.kind);
  const weak = mastery < 55;
  attempts += 1;
  let stored = false;
  if (sql && database === "connected") {
    try {
      await sql`INSERT INTO sb_progress(chapter_id,mastery,weak,due_at,attempts) VALUES(${chapter.id},${mastery},${weak},${due},${attempts}) ON CONFLICT(chapter_id) DO UPDATE SET mastery=EXCLUDED.mastery,weak=EXCLUDED.weak,due_at=EXCLUDED.due_at,attempts=EXCLUDED.attempts,updated_at=now()`;
      stored = true;
    } catch { database = "error"; }
  }
  const intervalDays = Math.max(0, Math.round((Date.parse(due) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000));
  return {
    correct, selectedIndex: selected, answerIndex: quiz.answer,
    correctAnswer: quiz.options[quiz.answer], why: quiz.why,
    chapterId: chapter.id, courseId: course.id,
    mastery, weak, due, attempts, intervalDays,
    knowledgeType: knowledgeTypeFor(course.kind),
    stored, database,
  };
}

export async function revisionDue(localProgress?: any) {
  const today = new Date().toISOString().slice(0, 10);
  const byChapter = new Map<string, ProgressRow>();
  if (localProgress && typeof localProgress === "object") {
    for (const [chapterId, v] of Object.entries<any>(localProgress)) {
      if (v && typeof v === "object") {
        byChapter.set(chapterId, {
          chapterId, mastery: Number(v.mastery ?? 0), weak: Boolean(v.weak),
          due: String(v.due ?? ""), attempts: Number(v.attempts ?? 0),
        });
      }
    }
  }
  let database: DbState = db() ? "connected" : "not-configured";
  const sql = db();
  if (sql) {
    try {
      await ensureSchema();
      const rows: any[] = await sql`SELECT chapter_id, mastery, weak, due_at::text AS due, attempts FROM sb_progress ORDER BY due_at NULLS LAST`;
      for (const r of rows) {
        byChapter.set(String(r.chapter_id), {
          chapterId: String(r.chapter_id), mastery: Number(r.mastery ?? 0),
          weak: Boolean(r.weak), due: String(r.due ?? ""), attempts: Number(r.attempts ?? 0),
        });
      }
    } catch { database = "error"; }
  }
  const due = [...byChapter.values()]
    .filter((p) => p.weak || (p.due && p.due <= today))
    .sort((a, b) => (a.due || today).localeCompare(b.due || today))
    .map((p) => {
      const hit = allChapters.find(({ chapter }) => chapter.id === p.chapterId);
      return {
        ...p,
        chapterTitle: hit?.chapter.title ?? p.chapterId,
        courseId: hit?.course.id ?? null,
        courseTitle: hit?.course.title ?? null,
      };
    });
  return { due, database, today };
}
