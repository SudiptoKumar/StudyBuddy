"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Wallet, TrendingUp, Sigma, ShieldCheck, Globe2, Landmark, BookOpen, GraduationCap,
  Brain, FileText, Home, Moon, Sun, Download, Send, CheckCircle2, XCircle, RotateCcw,
  Sparkles, MessageCircleQuestion, ClipboardList, CalendarClock, ChevronRight, Upload, FileUp,
} from "lucide-react";
import { courses, allChapters, type Course, type Chapter } from "@/lib/courses";
import { FormulaBox, MathText } from "@/components/MathText";
import { CashBudgetTable, RiskReturnChart, MermaidDiagram } from "@/components/StudyExtras";
import { latexFormulas } from "@/lib/formulas";
import { nextReviewDate } from "@/lib/deeptutor/scheduler";

const icons: Record<string, typeof Wallet> = { Wallet, TrendingUp, Sigma, ShieldCheck, Globe2, Landmark };
type View = "home" | "course" | "class" | "practice" | "memory" | "report" | "upload" | "settings" | "notebook";
type Uploaded = { name: string; size: number; status: string; reason: string; preview?: string };
type Progress = Record<string, { mastery: number; due: string; weak: boolean; attempts: number }>;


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
  const [provider, setProvider] = useState("server");
  const [ownKey, setOwnKey] = useState("");
  const [ownBase, setOwnBase] = useState("https://api.openai.com/v1");
  const [ownModel, setOwnModel] = useState("gpt-4o-mini");
  const [socraticStep, setSocraticStep] = useState(0);
  const [beta, setBeta] = useState(1.2);
  const [sourceOn, setSourceOn] = useState<Record<string, boolean>>({});
  const [transform, setTransform] = useState("");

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
    setCourse(c); setChapter(chp); setQuizIndex(0); setPicked(null); setChat([]); setSocraticStep(0); setView(v);
  }
  function answer(i: number) {
    if (picked !== null) return;
    setPicked(i);
    const quiz = chapter.quiz[quizIndex];
    const correct = i === quiz.answer;
    setProgress((prev) => {
      const old = prev[chapter.id] ?? { mastery: 20, due: "", weak: false, attempts: 0 };
      const mastery = Math.max(5, Math.min(100, old.mastery + (correct ? 18 : -12)));
      return { ...prev, [chapter.id]: { mastery, due: nextReviewDate(mastery, course.kind), weak: mastery < 55, attempts: old.attempts + 1 } };
    });
  }
  async function ask() {
    const q = question.trim(); if (!q || busy) return;
    setBusy(true); setChat((c) => [...c, { role: "You", text: q }]); setQuestion("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, course: course.title, chapter: chapter.title, context: chapter.summary, provider, ownKey: provider === "own" ? ownKey : undefined, ownBase, ownModel }),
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
              {([["course", BookOpen, "Chapters"], ["class", GraduationCap, "Class"], ["practice", ClipboardList, "Practice"], ["memory", Brain, "Memory"], ["report", FileText, "Report Help"], ["upload", Upload, "Upload"], ["settings", Sparkles, "AI Settings"], ["notebook", BookOpen, "Notebook"]] as const).map(([v, Icon, label]) => (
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
                {(latexFormulas[chapter.id] ?? []).map((f) => (
                  <div key={f.label}>
                    <FormulaBox latex={f.latex} label={f.label} />
                    <ol className="clean">{f.steps.map((st) => <li key={st}><MathText text={st} /></li>)}</ol>
                  </div>
                ))}
                {chapter.id === "wc-cash" && <CashBudgetTable />}
                {(chapter.id === "inv-capm" || chapter.id === "inv-portfolio") && <RiskReturnChart />}
                {chapter.id === "cr-7cs" && <MermaidDiagram title="Loan approval flow" code={"flowchart TD\n A[Loan application] --> B{7Cs check}\n B -->|Pass| C[Credit committee]\n B -->|Fail| D[Reject with reason]\n C --> E[Sanction and documentation]\n E --> F[Disburse and supervise]"} />}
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

            <div className="study-block slide-card">
              <h4>Slide lesson: {chapter.title}</h4>
              <ul className="clean">{chapter.points.slice(0, 3).map((pt) => <li key={pt}>{pt}</li>)}</ul>
              <p className="meta">Concept card: {chapter.example}</p>
            </div>
            <div className="study-block">
              <h4>Socratic teach mode</h4>
              <p>{[
                `First, in your own words: what problem does ${chapter.title} solve?`,
                `Good. Now which formula or list from this chapter would you use first, and why?`,
                `Now test it: ${chapter.example} What changes if the key number rises?`,
                `Final check: explain ${chapter.title} to a friend in two sentences, with one Bangladesh example.`,
              ][socraticStep]}</p>
              <div className="row">
                <button className="btn secondary small" disabled={socraticStep === 0} onClick={() => setSocraticStep(socraticStep - 1)}>Back</button>
                {socraticStep < 3
                  ? <button className="btn small" onClick={() => setSocraticStep(socraticStep + 1)}>I answered, next question</button>
                  : <button className="btn small" onClick={() => openChapter(course, chapter, "practice")}>Finish, start practice</button>}
                <span className="chip">Step {socraticStep + 1} of 4</span>
              </div>
            </div>
            {chapter.id === "inv-capm" && (
              <div className="study-block">
                <h4>Interactive widget: CAPM beta simulator</h4>
                <label htmlFor="beta">Beta: {beta.toFixed(1)}</label>
                <input id="beta" type="range" min="0" max="2" step="0.1" value={beta} onChange={(e) => setBeta(Number(e.target.value))} style={{ width: "100%" }} />
                <p>Risk-free 8 percent, market 14 percent. Required return = 8 + {beta.toFixed(1)} x 6 = <b>{(8 + beta * 6).toFixed(1)} percent</b>. {beta > 1 ? "More volatile than market." : beta < 1 ? "Calmer than market." : "Same risk as market."}</p>
              </div>
            )}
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

        {view === "settings" && (
          <section className="panel" aria-label="AI provider settings">
            <h3>AI provider</h3>
            <p>Choose how the Teacher AI runs. Your key stays in this browser session only, never saved in database or repository, and is sent only to the Study Buddy server for your question. Saved-key design for accounts: encrypt with server secret before database storage, show only last 4 characters. Never share your key in chat.</p>
            <div className="field"><label htmlFor="provider">Provider</label>
              <select id="provider" value={provider} onChange={(e) => setProvider(e.target.value)}>
                <option value="server">Server API key, set by owner in Vercel</option>
                <option value="own">My own API key, OpenAI, Claude, Gemini compatible</option>
                <option value="codex">ChatGPT sign-in, Codex personal mode</option>
                <option value="demo">Demo mode, chapter material only</option>
              </select></div>
            {provider === "own" && (<>
              <div className="field"><label htmlFor="ownkey">Your API key</label>
                <input id="ownkey" type="password" value={ownKey} onChange={(e) => setOwnKey(e.target.value)} placeholder="Paste key here, browser session only" /></div>
              <div className="field"><label htmlFor="ownbase">API base URL</label>
                <input id="ownbase" type="text" value={ownBase} onChange={(e) => setOwnBase(e.target.value)} /></div>
              <div className="field"><label htmlFor="ownmodel">Model name</label>
                <input id="ownmodel" type="text" value={ownModel} onChange={(e) => setOwnModel(e.target.value)} /></div>
              <p className="meta">Claude works by Anthropic API key through an OpenAI-compatible gateway. Claude.ai login inside third-party apps is not permitted by Anthropic, so Study Buddy does not offer it.</p>
            </>)}
            {provider === "codex" && <p className="meta">ChatGPT sign-in uses the DeepTutor experimental Codex OAuth route: each student signs in with their own ChatGPT plan on a self-hosted Study Buddy server, no API key needed. On this public website it needs the owner to enable the Codex bridge first. See docs/SETUP.md. Until then, questions answer in demo mode and say so honestly.</p>}
            {provider === "server" && <p className="meta">Owner adds AI_API_KEY, AI_BASE_URL and AI_MODEL in Vercel. Students need no key.</p>}
            {provider === "demo" && <p className="meta">No AI call. Teacher answers from chapter material and labels demo mode.</p>}
          </section>
        )}

        {view === "notebook" && (
          <section className="panel" aria-label="Course notebook sources">
            <h3>{course.short} notebook</h3>
            <p>Your sources for this course. Turn a source off and Teacher will not use it as context. Citations show source name with every chapter answer.</p>
            {course.chapters.map((chp) => {
              const on = sourceOn[chp.id] !== false;
              return (
                <div key={chp.id} className="chapter-row" style={{ cursor: "default" }}>
                  <span className="dot" style={{ background: on ? "#15803d" : "#94a3b8" }} aria-hidden />
                  <span style={{ flex: 1 }}><b>{chp.title}</b><br /><span className="meta">Citation: {chp.source}</span></span>
                  <button className="btn secondary small" aria-pressed={on} onClick={() => setSourceOn({ ...sourceOn, [chp.id]: !on })}>{on ? "Source on" : "Source off"}</button>
                </div>
              );
            })}
            {uploads.length > 0 && <><h4>Your uploaded sources</h4>{uploads.map((u, i) => <p key={i} className="meta">{u.name}, status {u.status}. {u.reason}</p>)}</>}
            <h4>Transformations</h4>
            <div className="row">
              {["Summary", "Exam questions", "Formula sheet", "Simple explain", "Audio lesson script"].map((t) => (
                <button key={t} className="btn secondary small" onClick={() => setTransform(t)}>{t}</button>
              ))}
            </div>
            {transform && (
              <div className="study-block slide-card">
                <h4>{transform}: {chapter.title}</h4>
                {transform === "Summary" && <p>{chapter.summary}</p>}
                {transform === "Exam questions" && <ol>{chapter.quiz.map((q) => <li key={q.q}>{q.q}</li>)}<li>Write short note on {chapter.title} with Bangladesh example.</li></ol>}
                {transform === "Formula sheet" && (latexFormulas[chapter.id]?.length
                  ? latexFormulas[chapter.id].map((f) => <FormulaBox key={f.label} latex={f.latex} label={f.label} />)
                  : <p>No formula in this chapter. Key list: {chapter.points.join("; ")}</p>)}
                {transform === "Simple explain" && <p>Simple words: {chapter.summary} Example: {chapter.example}</p>}
                {transform === "Audio lesson script" && <p>Host: Welcome to Study Buddy. Today {chapter.title}. {chapter.summary} Remember: {chapter.points[0]}. Example: {chapter.example} Now pause and say it in your own words. Export notes MD below for TTS or podcast use.</p>}
                <p className="meta">Citation: {chapter.source}</p>
                <div className="row">
                  <button className="btn secondary small" onClick={() => exportNotes("md")}><Download size={16} aria-hidden /> Export MD</button>
                  <button className="btn secondary small" onClick={() => exportNotes("pdf")}><Download size={16} aria-hidden /> Export PDF</button>
                  <button className="btn secondary small" onClick={() => exportNotes("docx")}><Download size={16} aria-hidden /> Export Word</button>
                </div>
                {notice && <p role="status">{notice}</p>}
              </div>
            )}
          </section>
        )}
      </main>

      <footer>
        <div className="footer-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={28} height={28} />
          <span><b>Study Buddy</b> by Sudipto Kumar. Built for BBA and MBA students in Bangladesh.</span>
          <span>Built on OpenMAIC base code (MIT, THU-MAIC) and DeepTutor base code (Apache-2.0, HKUDS), modified for BBA and MBA. See NOTICE.</span>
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
