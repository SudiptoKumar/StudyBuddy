"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Wallet, TrendingUp, Sigma, ShieldCheck, Globe2, Landmark, BookOpen, GraduationCap,
  Brain, FileText, Home, Moon, Sun, Download, Send, CheckCircle2, XCircle, RotateCcw,
  Sparkles, MessageCircleQuestion, ClipboardList, CalendarClock, ChevronRight, Upload, FileUp,
} from "lucide-react";
import { courses, allChapters, type Course, type Chapter } from "@/lib/courses";

const icons: Record<string, typeof Wallet> = { Wallet, TrendingUp, Sigma, ShieldCheck, Globe2, Landmark };
type View = "home" | "course" | "class" | "practice" | "memory" | "report" | "upload";
type Uploaded = { name: string; size: number; status: string; reason: string; preview?: string };
type Progress = Record<string, { mastery: number; due: string; weak: boolean; attempts: number }>;

const intervals = [1, 3, 7, 14, 30];
function nextDue(mastery: number) {
  const step = mastery >= 90 ? 4 : mastery >= 75 ? 3 : mastery >= 55 ? 2 : mastery >= 35 ? 1 : 0;
  const d = new Date(); d.setDate(d.getDate() + intervals[step]);
  return d.toISOString().slice(0, 10);
}

export default function StudyApp() {
  const [view, setView] = useState<View>("home");
  const [course, setCourse] = useState<Course>(courses[0]);
  const [chapter, setChapter] = useState<Chapter>(courses[0].chapters[1]);
  const [dark, setDark] = useState(false);
  const [progress, setProgress] = useState<Progress>({});
  const [quizIndex, setQuizIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<{ role: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [reportTopic, setReportTopic] = useState("");
  const [report, setReport] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [uploads, setUploads] = useState<Uploaded[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("study-buddy-progress");
      if (saved) setProgress(JSON.parse(saved));
      if (localStorage.getItem("study-buddy-theme") === "dark") setDark(true);
    } catch { /* first visit */ }
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try { localStorage.setItem("study-buddy-theme", dark ? "dark" : "light"); } catch { /* private mode */ }
  }, [dark]);
  useEffect(() => {
    try { localStorage.setItem("study-buddy-progress", JSON.stringify(progress)); } catch { /* private mode */ }
  }, [progress]);

  const masteryOf = (id: string) => progress[id]?.mastery ?? 0;
  const courseMastery = (c: Course) =>
    Math.round(c.chapters.reduce((s, chp) => s + masteryOf(chp.id), 0) / c.chapters.length);
  const dueToday = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return allChapters.filter(({ chapter: chp }) => {
      const p = progress[chp.id];
      return p && (p.weak || p.due <= today);
    });
  }, [progress]);
  const weakList = allChapters.filter(({ chapter: chp }) => progress[chp.id]?.weak);

  function openCourse(c: Course) { setCourse(c); setChapter(c.chapters[0]); setView("course"); }
  function openChapter(c: Course, chp: Chapter, v: View) {
    setCourse(c); setChapter(chp); setQuizIndex(0); setPicked(null); setChat([]); setView(v);
  }
  function answer(i: number) {
    if (picked !== null) return;
    setPicked(i);
    const quiz = chapter.quiz[quizIndex];
    const correct = i === quiz.answer;
    setProgress((prev) => {
      const old = prev[chapter.id] ?? { mastery: 20, due: "", weak: false, attempts: 0 };
      const mastery = Math.max(5, Math.min(100, old.mastery + (correct ? 18 : -12)));
      return { ...prev, [chapter.id]: { mastery, due: nextDue(mastery), weak: mastery < 55, attempts: old.attempts + 1 } };
    });
  }
  async function ask() {
    const q = question.trim(); if (!q || busy) return;
    setBusy(true); setChat((c) => [...c, { role: "You", text: q }]); setQuestion("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, course: course.title, chapter: chapter.title, context: chapter.summary }),
      });
      const data = await res.json();
      setChat((c) => [...c, { role: data.mode === "ai" ? "Teacher AI" : "Teacher (demo mode)", text: data.answer }]);
    } catch {
      setChat((c) => [...c, { role: "Teacher", text: "Connection problem. Please try again. Your chapter summary above still works offline in this page." }]);
    } finally { setBusy(false); }
  }
  async function exportNotes(format: "md" | "pdf" | "docx") {
    setNotice("Preparing your file...");
    const res = await fetch("/api/export", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ format, courseId: course.id, chapterId: chapter.id }),
    });
    if (!res.ok) { setNotice("Export failed. Please try again."); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${chapter.id}-notes.${format}`; a.click();
    URL.revokeObjectURL(url);
    setNotice(`Downloaded ${chapter.title} notes as ${format.toUpperCase()}.`);
  }
  async function handleFiles(files: FileList | null) {
    if (!files) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      const form = new FormData(); form.append("file", file);
      try {
        const res = await fetch("/api/upload", { method: "POST", body: form });
        const data = await res.json();
        setUploads((u) => [{ name: data.name ?? file.name, size: data.size ?? file.size, status: data.status ?? "unsupported", reason: data.reason ?? "Unknown result", preview: data.preview }, ...u]);
      } catch {
        setUploads((u) => [{ name: file.name, size: file.size, status: "unsupported", reason: "Upload failed. Check internet and try again." }, ...u]);
      }
    }
    setUploading(false);
  }
  function makeReport() {
    const topic = reportTopic.trim() || `${course.short} report`;
    setReport([
      `Title page: ${topic}, course ${course.code}, your name, ID, teacher name`,
      "Introduction: why this topic matters in Bangladesh banking and finance",
      "Objectives: 3 clear objectives, each one sentence",
      "Literature and theory: use your chapter material, cite book and slide source",
      "Data and method: company data, ratio or regression method, source of data",
      "Analysis: table first, then your own explanation below each table",
      "Findings: numbered list, most important first",
      "Recommendation: practical, linked to findings",
      "Conclusion and references: book, journal, Bangladesh Bank and company annual report",
      "Viva preparation: 10 questions teacher may ask from your own report",
    ]);
  }

  const quiz = chapter.quiz[quizIndex];

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <div className="top-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" src="/logo.svg" alt="Study Buddy logo" width={40} height={40} />
          <div>
            <div className="brand-name">Study Buddy</div>
            <div className="brand-tag">BBA and MBA classmate, tutor and memory</div>
          </div>
          <div className="spacer" />
          <button className="icon-btn" aria-label={dark ? "Use light mode" : "Use dark mode"} onClick={() => setDark(!dark)}>
            {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
          </button>
        </div>
      </header>

      <main id="main">
        {view === "home" && (
          <>
            <section className="hero">
              <h1>Your course. Your class. Your memory.</h1>
              <p>Study Buddy teaches your real BBA and MBA chapters like a classroom, checks your practice like a tutor, and brings weak topics back before you forget.</p>
              <div className="stats">
                <div className="stat"><b>{courses.length}</b><span>Courses</span></div>
                <div className="stat"><b>{allChapters.length}</b><span>Chapters</span></div>
                <div className="stat"><b>{dueToday.length}</b><span>Revision due</span></div>
                <div className="stat"><b>{weakList.length}</b><span>Weak topics</span></div>
              </div>
            </section>
            <h2 className="section">Your 7th semester courses</h2>
            <div className="grid">
              {courses.map((c) => {
                const Icon = icons[c.icon];
                return (
                  <button key={c.id} className="card" onClick={() => openCourse(c)}>
                    <span className="course-icon" style={{ background: c.color }}><Icon size={24} aria-hidden /></span>
                    <h3>{c.title}</h3>
                    <span className="meta"><span className="chip">{c.code}</span><span className="chip">{c.kind}</span><span className="chip">{c.chapters.length} chapters</span></span>
                    <span className="progress" aria-hidden><i style={{ width: `${courseMastery(c)}%` }} /></span>
                    <span className="meta">Mastery {courseMastery(c)} percent <ChevronRight size={16} aria-hidden /></span>
                  </button>
                );
              })}
            </div>
            <h2 className="section">How it works</h2>
            <div className="grid">
              <div className="card"><span className="course-icon" style={{ background: "#0f766e" }}><GraduationCap size={24} aria-hidden /></span><h3>1. Class</h3><p>Teacher agent explains the chapter. Classmate agent asks smart questions.</p></div>
              <div className="card"><span className="course-icon" style={{ background: "#1d4ed8" }}><ClipboardList size={24} aria-hidden /></span><h3>2. Practice</h3><p>Quiz agent asks from your chapter. Tutor agent explains your mistake step.</p></div>
              <div className="card"><span className="course-icon" style={{ background: "#b45309" }}><Brain size={24} aria-hidden /></span><h3>3. Memory</h3><p>Weak topics return after 1, 3, 7, 14 and 30 days, before forgetting.</p></div>
            </div>
          </>
        )}

        {view !== "home" && (
          <>
            <div className="row">
              <button className="btn secondary" onClick={() => setView("home")}><Home size={16} aria-hidden /> All courses</button>
              <span className="chip">{course.code}</span><span className="chip">{course.kind}</span>
            </div>
            <h2 className="section">{course.title}</h2>
            <div className="tabs" role="tablist" aria-label="Study modes">
              {([["course", BookOpen, "Chapters"], ["class", GraduationCap, "Class"], ["practice", ClipboardList, "Practice"], ["memory", Brain, "Memory"], ["report", FileText, "Report Help"], ["upload", Upload, "Upload"]] as const).map(([v, Icon, label]) => (
                <button key={v} role="tab" aria-selected={view === v} className="tab" onClick={() => setView(v)}>
                  <Icon size={16} aria-hidden /> {label}
                </button>
              ))}
            </div>
          </>
        )}

        {view === "course" && (
          <section className="panel" aria-label="Chapter list">
            {course.chapters.map((chp) => {
              const m = masteryOf(chp.id);
              return (
                <button key={chp.id} className="chapter-row" onClick={() => openChapter(course, chp, "class")}>
                  <span className="dot" style={{ background: m >= 75 ? "#15803d" : m >= 40 ? "#b45309" : m > 0 ? "#b91c1c" : "#94a3b8" }} aria-hidden />
                  <span style={{ flex: 1 }}><b>{chp.title}</b><br /><span className="meta">Mastery {m} percent{progress[chp.id] ? `, next revision ${progress[chp.id].due}` : ", not started"}</span></span>
                  <ChevronRight size={20} aria-hidden />
                </button>
              );
            })}
          </section>
        )}

        {view === "class" && (
          <section className="panel" aria-label="Classroom">
            <h3>{chapter.title}</h3>
            <div className="msg">
              <span className="avatar"><GraduationCap size={20} aria-hidden /></span>
              <div className="bubble"><b className="name">Teacher</b>{chapter.summary}
                {chapter.formula && <div className="formula">{chapter.formula}</div>}
                <ul className="clean">{chapter.points.map((p) => <li key={p}>{p}</li>)}</ul>
                <div className="source">Source: {chapter.source}</div>
              </div>
            </div>
            <div className="msg">
              <span className="avatar classmate"><MessageCircleQuestion size={20} aria-hidden /></span>
              <div className="bubble"><b className="name">Classmate</b>{chapter.example}<br />Can you explain this example in your own words before practice?</div>
            </div>
            {chat.map((m, i) => (
              <div className="msg" key={i}>
                <span className="avatar tutor"><Sparkles size={20} aria-hidden /></span>
                <div className="bubble"><b className="name">{m.role}</b>{m.text}</div>
              </div>
            ))}
            <div className="field">
              <label htmlFor="ask">Ask teacher anything from this chapter</label>
              <div className="row">
                <input id="ask" type="text" value={question} placeholder="Example: explain factoring cost step by step"
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") ask(); }} style={{ flex: 1, minWidth: 220 }} />
                <button className="btn" onClick={ask} disabled={busy}><Send size={16} aria-hidden /> {busy ? "Thinking..." : "Ask"}</button>
              </div>
            </div>
            <div className="row">
              <button className="btn" onClick={() => openChapter(course, chapter, "practice")}><ClipboardList size={16} aria-hidden /> Start practice</button>
              <button className="btn secondary" onClick={() => exportNotes("md")}><Download size={16} aria-hidden /> Notes MD</button>
              <button className="btn secondary" onClick={() => exportNotes("pdf")}><Download size={16} aria-hidden /> Notes PDF</button>
              <button className="btn secondary" onClick={() => exportNotes("docx")}><Download size={16} aria-hidden /> Notes Word</button>
            </div>
            {notice && <p role="status">{notice}</p>}
          </section>
        )}

        {view === "practice" && quiz && (
          <section className="panel" aria-label="Practice">
            <span className="chip">{chapter.title}</span>
            <h3>{quiz.q}</h3>
            {quiz.options.map((opt, i) => (
              <button key={opt} className={`option ${picked !== null && i === quiz.answer ? "correct" : picked === i ? "wrong" : ""}`}
                onClick={() => answer(i)} disabled={picked !== null}>
                {opt}
              </button>
            ))}
            {picked !== null && (
              <>
                <div className={`feedback ${picked === quiz.answer ? "good" : "bad"}`} role="status">
                  {picked === quiz.answer
                    ? <><CheckCircle2 size={16} aria-hidden /> Correct. Tutor note: {quiz.why}</>
                    : <><XCircle size={16} aria-hidden /> Not yet. Correct answer: {quiz.options[quiz.answer]}. Tutor note: {quiz.why} This topic is saved as weak and will return in Memory.</>}
                </div>
                <div className="row">
                  {quizIndex + 1 < chapter.quiz.length
                    ? <button className="btn" onClick={() => { setQuizIndex(quizIndex + 1); setPicked(null); }}>Next question</button>
                    : <button className="btn" onClick={() => setView("memory")}><Brain size={16} aria-hidden /> See memory plan</button>}
                  <button className="btn secondary" onClick={() => { setQuizIndex(0); setPicked(null); }}><RotateCcw size={16} aria-hidden /> Retry chapter</button>
                </div>
              </>
            )}
            <p className="meta">Mastery now {masteryOf(chapter.id)} percent. Next revision {progress[chapter.id]?.due ?? "after first answer"}.</p>
          </section>
        )}

        {view === "memory" && (
          <section className="panel" aria-label="Memory revision">
            <h3><CalendarClock size={20} aria-hidden /> Revision plan</h3>
            {dueToday.length === 0 && weakList.length === 0 && (
              <p>No weak topic yet. Finish one Practice chapter and your revision dates will appear here: after 1, 3, 7, 14 and 30 days.</p>
            )}
            {allChapters.filter(({ chapter: chp }) => progress[chp.id]).map(({ course: c, chapter: chp }) => (
              <button key={chp.id} className="chapter-row" onClick={() => openChapter(c, chp, "practice")}>
                <span className="dot" style={{ background: progress[chp.id].weak ? "#b91c1c" : "#15803d" }} aria-hidden />
                <span style={{ flex: 1 }}><b>{chp.title}</b><br /><span className="meta">{c.short}, mastery {progress[chp.id].mastery} percent, next revision {progress[chp.id].due}</span></span>
                <ChevronRight size={20} aria-hidden />
              </button>
            ))}
            <p className="meta">Memory is saved in this browser today. Connect DATABASE_URL for account memory across phone and laptop. Schema is ready in the repository.</p>
          </section>
        )}

        {view === "report" && (
          <section className="panel" aria-label="Report help">
            <h3>Report and presentation help</h3>
            <p>Study Buddy gives structure, data plan and viva questions. You write in your own words, so learning stays yours.</p>
            <div className="field">
              <label htmlFor="topic">Report topic</label>
              <input id="topic" type="text" value={reportTopic} placeholder="Example: Working capital management of Square Textile"
                onChange={(e) => setReportTopic(e.target.value)} />
            </div>
            <button className="btn" onClick={makeReport}><FileText size={16} aria-hidden /> Make report outline</button>
            {report.length > 0 && <ol>{report.map((r) => <li key={r} style={{ marginBottom: 8 }}>{r}</li>)}</ol>}
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn secondary" onClick={() => exportNotes("md")}><Download size={16} aria-hidden /> Chapter notes MD</button>
              <button className="btn secondary" onClick={() => exportNotes("pdf")}><Download size={16} aria-hidden /> Chapter notes PDF</button>
              <button className="btn secondary" onClick={() => exportNotes("docx")}><Download size={16} aria-hidden /> Chapter notes Word</button>
            </div>
            {notice && <p role="status">{notice}</p>}
          </section>
        )}
        {view === "upload" && (
          <section className="panel" aria-label="Upload study files">
            <h3><FileUp size={20} aria-hidden /> Upload any study file</h3>
            <p>PDF, PPTX, PPT, DOCX, DOC, TXT, MD, XLSX, XLS, CSV, ODT, ODP, ODS, EPUB and images JPG, PNG, WebP for handwritten notes. Maximum 10 MB per file.</p>
            <div className="field">
              <label htmlFor="files">Choose files or drag and drop here</label>
              <input id="files" type="file" multiple
                accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md,.xlsx,.xls,.csv,.odt,.odp,.ods,.epub,.zip,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.json,.html,.rtf"
                onChange={(e) => handleFiles(e.target.files)}
                onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
                onDragOver={(e) => e.preventDefault()}
                style={{ padding: 24, border: "2px dashed var(--brand)", borderRadius: 16, width: "100%", background: "var(--surface-2)" }} />
            </div>
            {uploading && <p role="status">Reading your files...</p>}
            {uploads.length === 0 && !uploading && <p className="meta">No file uploaded yet in this session. Uploaded file status will show here: ready, needs OCR, needs convert, or unsupported with reason. Nothing fails silently.</p>}
            {uploads.map((u, i) => (
              <div key={i} className="chapter-row" style={{ cursor: "default" }}>
                <span className="dot" style={{ background: u.status === "ready" ? "#15803d" : u.status === "unsupported" ? "#b91c1c" : "#b45309" }} aria-hidden />
                <span style={{ flex: 1 }}>
                  <b>{u.name}</b> <span className="chip">{u.status}</span>
                  <br /><span className="meta">{Math.max(1, Math.round(u.size / 1024))} KB. {u.reason}</span>
                  {u.preview && <><br /><span className="meta">Preview: {u.preview.slice(0, 240)}...</span></>}
                </span>
              </div>
            ))}
          </section>
        )}
      </main>

      <footer>
        <div className="footer-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={28} height={28} />
          <span><b>Study Buddy</b> by Sudipto Kumar. Built for BBA and MBA students in Bangladesh.</span>
          <span>Classroom idea inspired by OpenMAIC (MIT). Tutor memory idea inspired by DeepTutor (Apache-2.0). Own code, own brand.</span>
        </div>
      </footer>

      <nav className="bottom-nav" aria-label="Main">
        <button aria-current={view === "home" ? "page" : undefined} onClick={() => setView("home")}><Home size={20} aria-hidden />Home</button>
        <button aria-current={view === "class" ? "page" : undefined} onClick={() => setView("class")}><GraduationCap size={20} aria-hidden />Class</button>
        <button aria-current={view === "practice" ? "page" : undefined} onClick={() => setView("practice")}><ClipboardList size={20} aria-hidden />Practice</button>
        <button aria-current={view === "memory" ? "page" : undefined} onClick={() => setView("memory")}><Brain size={20} aria-hidden />Memory</button>
        <button aria-current={view === "report" ? "page" : undefined} onClick={() => setView("report")}><FileText size={20} aria-hidden />Report</button>
      </nav>
    </>
  );
}
