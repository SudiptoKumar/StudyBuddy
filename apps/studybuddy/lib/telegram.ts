import { courses } from "./courses";
import { notesMarkdown } from "./notes";

const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";
async function call(method: string, payload: Record<string, unknown>) {
  if (!token()) return null;
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  return res.json().catch(() => null);
}
export const sendMessage = (chatId: number, text: string) =>
  call("sendMessage", { chat_id: chatId, text, parse_mode: "Markdown" });

export async function sendNotesFile(chatId: number, courseId: string, chapterId: string, format: string) {
  const course = courses.find((c) => c.id === courseId) ?? courses[0];
  const chapter = course.chapters.find((c) => c.id === chapterId) ?? course.chapters[0];
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (format === "md" || !site) {
    const md = notesMarkdown(course, chapter);
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", `${chapter.title} notes from Study Buddy`);
    form.append("document", new Blob([md], { type: "text/markdown" }), `${chapter.id}-notes.md`);
    if (!token()) return null;
    const res = await fetch(`https://api.telegram.org/bot${token()}/sendDocument`, { method: "POST", body: form });
    return res.json().catch(() => null);
  }
  await sendMessage(chatId, `Open Study Buddy, go to ${course.short}, chapter ${chapter.title}, tap Notes ${format.toUpperCase()} to download. Website: ${site}`);
}

export async function handleTelegramUpdate(update: Record<string, any>) {
  const msg = update.message;
  if (!msg?.chat?.id) return;
  const chatId: number = msg.chat.id;
  if (msg.document) {
    const doc = msg.document;
    const ext = String(doc.file_name ?? "").split(".").pop()?.toLowerCase() ?? "";
    const ok = ["pdf","pptx","ppt","docx","doc","txt","md","xlsx","xls","csv","odt","odp","ods","epub","jpg","jpeg","png","webp"].includes(ext);
    await sendMessage(chatId, ok
      ? `Received *${doc.file_name}* (${Math.round((doc.file_size ?? 0) / 1024)} KB). Format .${ext} is accepted by Study Buddy. Open website Upload tab for full text reading, class and notes. Status: ${["jpg","jpeg","png","webp"].includes(ext) ? "needs OCR with live AI vision" : "ready to parse"}.`
      : `Received ${doc.file_name}. Format .${ext} is not readable yet. Please send PDF, PPTX, DOCX, TXT, MD, XLSX, CSV or image.`);
    return;
  }
  if (msg.photo) {
    await sendMessage(chatId, "Handwritten note photo received. Status: needs OCR. Add live AI vision key, then Study Buddy will read handwriting into notes.");
    return;
  }
  const text: string = String(msg.text ?? "").trim();
  const [cmd, arg1, arg2] = text.split(/\s+/);
  if (cmd === "/start") {
    await sendMessage(chatId, "*Study Buddy* - your BBA and MBA classmate, tutor and memory.\n\nCommands:\n/courses - see 6 courses\n/notes working-capital wc-cash md - get notes file\n/quiz - practice question\n/revision - memory plan help\n/report - report outline help\nSend any PDF, PPTX, DOCX, TXT, MD, XLSX, CSV or photo directly here");
  } else if (cmd === "/courses") {
    await sendMessage(chatId, courses.map((c, i) => `${i + 1}. *${c.title}* (${c.code})\nChapters: ${c.chapters.map((ch) => ch.id).join(", ")}`).join("\n\n"));
  } else if (cmd === "/notes") {
    await sendNotesFile(chatId, arg1 ?? "working-capital", arg2 ?? "wc-cash", "md");
  } else if (cmd === "/quiz") {
    const course = courses[Math.floor(Math.random() * courses.length)];
    const chapter = course.chapters[Math.floor(Math.random() * course.chapters.length)];
    const q = chapter.quiz[0];
    await sendMessage(chatId, `*${course.short} - ${chapter.title}*\n\n${q.q}\n\n${q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join("\n")}\n\nAnswer in Study Buddy Practice to save mastery and revision date.`);
  } else if (cmd === "/revision") {
    await sendMessage(chatId, "Memory rule: weak topic returns after 1, 3, 7, 14 and 30 days. Open Study Buddy Memory tab to see your due list.");
  } else if (cmd === "/report") {
    await sendMessage(chatId, "Report help: title, objectives, theory, data and method, analysis table, findings, recommendation, references, viva questions. Open Study Buddy Report Help for full outline.");
  } else {
    await sendMessage(chatId, "Use /start to see Study Buddy commands.");
  }
}
