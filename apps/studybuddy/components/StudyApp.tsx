"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Wallet, TrendingUp, Sigma, ShieldCheck, Globe2, Landmark, BookOpen, GraduationCap,
  Brain, FileText, Home, Moon, Sun, Download, Send, CheckCircle2, XCircle, RotateCcw,
  Sparkles, MessageCircleQuestion, ClipboardList, CalendarClock, ChevronRight, FileUp, HardDrive, RefreshCw, Database, Menu, SquarePen, Search, Plus, Copy, Settings, Play, NotebookPen, X, Presentation, ChevronLeft,
} from "lucide-react";
import { courses, allChapters, type Course, type Chapter } from "@/lib/courses";
import { FormulaBox, MathText } from "@/components/MathText";
import { CashBudgetTable, RiskReturnChart, MermaidDiagram } from "@/components/StudyExtras";
import { latexFormulas } from "@/lib/formulas";
import VoiceInput from "@/components/VoiceInput";
import { nextReviewDate } from "@/lib/deeptutor/scheduler";

const icons: Record<string, typeof Wallet> = { Wallet, TrendingUp, Sigma, ShieldCheck, Globe2, Landmark };
type View = "home" | "course" | "class" | "classroom" | "tutor" | "practice" | "memory" | "report" | "sources" | "settings" | "notebook";
type Citation = { fileName: string; excerpt: string; source: string };
type Classroom = { id: string; chapterId: string; chapterTitle: string; teacherScript: string; script: { speaker: string; text: string }[]; slides: { id: string; title: string; bullets: string[]; speakerNotes: string; citations: string[] }[]; classmateQuestions: { question: string; teacherAnswer: string }[]; quiz: { index: number; q: string; options: string[] }[]; citations: Citation[] };
type TutorReply = { answer: string; followUp: string; citations: Citation[]; mode: string; stored: boolean };
type RevisionItem = { chapterId: string; chapterTitle: string; courseId: string | null; mastery: number; weak: boolean; due: string };
type DriveFile = { id:string; name:string; folder?:string; size:number; status:string; reason:string; chunks?:string[] };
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
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<"class" | "socratic">("class");
  const [drive, setDrive] = useState<{configured:boolean;connected:boolean;folderName:string;indexed:number;database:string}>({configured:false,connected:false,folderName:"7th Semester",indexed:0,database:"not_connected"});
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [classroomBusy, setClassroomBusy] = useState(false);
  const [classroomMeta, setClassroomMeta] = useState("");
  const [slideIndex, setSlideIndex] = useState(0);
  const [classQuiz, setClassQuiz] = useState<Record<number, { picked: number; correct: boolean; why: string; mastery: number; due: string }>>({});
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorReply, setTutorReply] = useState<TutorReply | null>(null);
  const [tutorBusy, setTutorBusy] = useState(false);
  const [revision, setRevision] = useState<RevisionItem[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("study-buddy-progress");
      if (saved) setProgress(JSON.parse(saved));
      if (localStorage.getItem("study-buddy-theme") === "dark") setDark(true);
    } catch { /* first visit */ }
    fetch("/api/drive/status").then(r=>r.json()).then(setDrive).catch(()=>{}); fetch("/api/sources").then(r=>r.json()).then(d=>setDriveFiles((d.files||[]).map((f:any)=>({id:f.id,name:f.name,folder:f.folder,size:Number(f.size||0),status:f.status,reason:""})))).catch(()=>{});
    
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
  function score(f:DriveFile,q:string){const t=((f.chunks||[]).join(" ")+" "+f.name).toLowerCase();return q.toLowerCase().split(/\W+/).filter(w=>w.length>3&&t.includes(w)).length}
  async function syncDrive(){setSyncing(true);try{const r=await fetch("/api/sources");const d=await r.json();setDriveFiles((d.files||[]).map((f:any)=>({id:f.id,name:f.name,folder:f.folder,size:Number(f.size||0),status:f.status,reason:""})));setDrive(v=>({...v,connected:d.indexed>0,indexed:d.indexed,database:d.database}));setNotice(d.indexed?`${d.indexed} files indexed`:"Waiting for sync")}catch{setNotice("Sync failed")}setSyncing(false)}
  async function neonSources(q:string){const local=driveFiles.filter(f=>sourceOn[f.id]!==false && f.chunks?.length).sort((a,b)=>score(b,q)-score(a,q)).slice(0,3).map(f=>({name:f.name,text:(f.chunks||[]).join(" ")}));if(local.length)return local;try{const r=await fetch("/api/sources",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({q})});const d=await r.json();return d.results||[]}catch{return[]}}
  async function saveMemory(type:string,data:object){fetch("/api/memory",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type,...data})}).catch(()=>{})}
    const correct = i === quiz.answer;
    setProgress((prev) => {
      const old = prev[chapter.id] ?? { mastery: 20, due: "", weak: false, attempts: 0 };
      const mastery = Math.max(5, Math.min(100, old.mastery + (correct ? 18 : -12)));
      const due=nextReviewDate(mastery, course.kind); saveMemory("progress",{chapterId:chapter.id,mastery,weak:mastery<55,due,attempts:old.attempts+1});
      return { ...prev, [chapter.id]: { mastery, due, weak: mastery < 55, attempts: old.attempts + 1 } };
    });
  }
  async function ask() {
    const q = question.trim(); if (!q || busy) return;
    setBusy(true); setChat((c) => [...c, { role: "You", text: q }]); setQuestion("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, course: course.title, chapter: chapter.title, context: chapter.summary, provider, ownKey: provider === "own" ? ownKey : undefined, ownBase, ownModel,
          sources: await neonSources(q) }),
      });
      const data = await res.json();
      setChat((c) => [...c, { role: data.mode === "ai" ? "Teacher" : "Demo", text: data.answer }]);
    } catch {
      setChat((c) => [...c, { role: "Teacher", text: "Failed. Try again." }]);
    } finally { setBusy(false); }
  }
  async function exportNotes(format: "md" | "pdf" | "docx") {
    setNotice("...");
    const res = await fetch("/api/export", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ format, courseId: course.id, chapterId: chapter.id }),
    });
    if (!res.ok) { setNotice("Failed. Try again."); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${chapter.id}-notes.${format}`; a.click();
    URL.revokeObjectURL(url);
    setNotice(`${format.toUpperCase()} downloaded.`);
  }
  async function handleFiles(files: FileList | null) {
    if (!files) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      const form = new FormData(); form.append("file", file);
      try {
        const res = await fetch("/api/upload", { method: "POST", body: form });
        const data = await res.json();
        setUploads((u) => [{ name: data.name ?? file.name, size: data.size ?? file.size, status: data.status ?? "unsupported", reason: data.reason ?? "", preview: data.preview }, ...u]);
      } catch {
        setUploads((u) => [{ name: file.name, size: file.size, status: "unsupported", reason: "Failed. Try again." }, ...u]);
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

  async function generateClassroom(c: Course = course, chp: Chapter = chapter) {
    setClassroomBusy(true); setClassroomMeta("");
    try {
      const res = await fetch("/api/classroom", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: c.id, chapterId: chp.id }) });
      const data = await res.json();
      if (!res.ok || !data.classroom) throw new Error(data.error || "failed");
      setClassroom(data.classroom); setSlideIndex(0); setClassQuiz({});
      setClassroomMeta(`${data.mode === "ai" ? "AI" : "Demo"} · ${data.driveCitations} Drive citations · ${data.stored ? "Saved to Neon" : "Not saved"}`);
    } catch { setClassroomMeta("Failed. Try again."); }
    finally { setClassroomBusy(false); }
  }
  async function askTutor(qText?: string) {
    const q = (qText ?? tutorQuestion).trim(); if (!q || tutorBusy) return;
    setTutorBusy(true); setTutorQuestion(q);
    try {
      const res = await fetch("/api/tutor", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ask", courseId: course.id, chapterId: chapter.id, question: q }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      setTutorReply({ answer: data.answer, followUp: data.followUp, citations: data.citations || [], mode: data.mode, stored: Boolean(data.stored) });
    } catch { setTutorReply({ answer: "Failed. Try again.", followUp: "", citations: [], mode: "demo", stored: false }); }
    finally { setTutorBusy(false); }
  }
  async function judgeClassQuiz(qIndex: number, pickedOpt: number) {
    if (classQuiz[qIndex]) return;
    try {
      const res = await fetch("/api/tutor", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "quiz-judge", courseId: course.id, chapterId: chapter.id, quizIndex: qIndex, selectedIndex: pickedOpt,
          currentMastery: progress[chapter.id]?.mastery, attempts: progress[chapter.id]?.attempts }) });
      const data = await res.json();
      if (!res.ok) return;
      setClassQuiz((prev) => ({ ...prev, [qIndex]: { picked: pickedOpt, correct: data.correct, why: data.why, mastery: data.mastery, due: data.due } }));
      setProgress((prev) => ({ ...prev, [chapter.id]: { mastery: data.mastery, due: data.due, weak: data.weak, attempts: data.attempts } }));
    } catch { /* judge retry stays available */ }
  }
  async function loadRevision() {
    try {
      const res = await fetch("/api/tutor", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revision-due", progress }) });
      const data = await res.json();
      setRevision(data.due || []);
    } catch { setRevision([]); }
  }
  function openClassroom() { setView("classroom"); setDrawer(false); if (!classroom || classroom.chapterId !== chapter.id) generateClassroom(); }
  function openTutor() { setView("tutor"); setDrawer(false); loadRevision(); }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get("view");
    if (v === "classroom") { setView("classroom"); generateClassroom(); }
    if (v === "tutor") { setView("tutor"); loadRevision(); askTutor(`Explain ${chapter.title} simply with one example`); }
    // Deep link runs once on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quiz = chapter.quiz[quizIndex];
  function score(f:DriveFile,q:string){const t=((f.chunks||[]).join(" ")+" "+f.name).toLowerCase();return q.toLowerCase().split(/\W+/).filter(w=>w.length>3&&t.includes(w)).length}
  async function syncDrive(){setSyncing(true);try{const r=await fetch("/api/sources");const d=await r.json();setDriveFiles((d.files||[]).map((f:any)=>({id:f.id,name:f.name,folder:f.folder,size:Number(f.size||0),status:f.status,reason:""})));setDrive(v=>({...v,connected:d.indexed>0,indexed:d.indexed,database:d.database}));setNotice(d.indexed?`${d.indexed} files indexed`:"Waiting for sync")}catch{setNotice("Sync failed")}setSyncing(false)}
  async function neonSources(q:string){const local=driveFiles.filter(f=>sourceOn[f.id]!==false && f.chunks?.length).sort((a,b)=>score(b,q)-score(a,q)).slice(0,3).map(f=>({name:f.name,text:(f.chunks||[]).join(" ")}));if(local.length)return local;try{const r=await fetch("/api/sources",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({q})});const d=await r.json();return d.results||[]}catch{return[]}}
  async function saveMemory(type:string,data:object){fetch("/api/memory",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type,...data})}).catch(()=>{})}

  const history = allChapters.filter(({ chapter: chp, course: c }) =>
    (chp.title + c.title).toLowerCase().includes(search.toLowerCase()));
  function go(v: View) { setView(v); setDrawer(false); }
  function newChat() { setChat([]); setSocraticStep(0); setMode("class"); go("class"); }

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      {drawer && <button className="scrim" aria-label="Close menu" onClick={() => setDrawer(false)} />}
      <aside className={`sidebar ${drawer ? "open" : ""}`} aria-label="Sidebar">
        <div className="side-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" src="/logo.svg" alt="" width={32} height={32} />
          <span className="brand-name">Study Buddy</span>
          <div className="spacer" />
          <button className="icon-btn side-close" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={20} aria-hidden /></button>
        </div>
        <button className="side-new" onClick={newChat}><SquarePen size={20} aria-hidden /> New chat</button>
        <div className="side-search">
          <Search size={16} aria-hidden />
          <input type="text" value={search} placeholder="Search" aria-label="Search chapters" onChange={(e) => setSearch(e.target.value)} />
        </div>
        <nav className="side-nav" aria-label="App">
          {([["home", Home, "Home"], ["classroom", Presentation, "Classroom"], ["tutor", MessageCircleQuestion, "Tutor"], ["practice", ClipboardList, "Practice"], ["memory", Brain, "Memory"], ["report", FileText, "Report"], ["sources", HardDrive, "Drive"], ["notebook", NotebookPen, "Notebook"]] as const).map(([v, Icon, label]) => (
            <button key={v} aria-current={view === v ? "page" : undefined} onClick={() => v === "classroom" ? openClassroom() : v === "tutor" ? openTutor() : go(v)}><Icon size={20} aria-hidden />{label}</button>
          ))}
        </nav>
        <div className="side-list">
          {history.map(({ course: c, chapter: chp }) => (
            <button key={chp.id} className={chp.id === chapter.id && view === "class" ? "active" : ""} onClick={() => { openChapter(c, chp, "class"); setDrawer(false); }}>
              {chp.title}
            </button>
          ))}
        </div>
        <button className="side-foot" onClick={() => go("settings")}><Settings size={20} aria-hidden /> AI</button>
      </aside>
      <div className="main-col">
      <header className="top">
        <div className="top-inner">
          <button className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={20} aria-hidden /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo top-logo" src="/logo.svg" alt="Study Buddy" width={32} height={32} />
          <span className="brand-name top-brand">Study Buddy</span>
          <div className="segmented" role="tablist" aria-label="Mode">
            <button role="tab" aria-selected={view === "class" && mode === "class"} onClick={() => { setMode("class"); setView("class"); }}>Class</button>
            <button role="tab" aria-selected={view === "practice"} onClick={() => setView("practice")}>Practice</button>
            <button role="tab" aria-selected={view === "class" && mode === "socratic"} onClick={() => { setMode("socratic"); setView("class"); }}>Socratic</button>
          </div>
          <div className="spacer" />
          <button className="icon-btn" aria-label="New chat" onClick={newChat}><SquarePen size={20} aria-hidden /></button>
          <button className="icon-btn" aria-label={dark ? "Use light mode" : "Use dark mode"} onClick={() => setDark(!dark)}>
            {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
          </button>
        </div>
      </header>

      <main id="main">
        {view === "home" && (
          <>
            <section aria-label="Home">
              <h1 className="sr-only">Study Buddy</h1>
              <button className="continue" onClick={() => openChapter(course, chapter, "class")}>
                <span className="course-icon" style={{ background: course.color }}><Play size={24} aria-hidden /></span>
                <span className="continue-text"><b>{chapter.title}</b><span>{course.short} · {masteryOf(chapter.id)}%</span></span>
                <ChevronRight size={20} aria-hidden />
              </button>
              <div className="quick">
                {([["class", GraduationCap, "Class"], ["practice", ClipboardList, "Practice"], ["sources", HardDrive, "Drive"], ["notebook", NotebookPen, "Notes"]] as const).map(([v, Icon, label]) => (
                  <button key={v} onClick={() => setView(v)}><Icon size={24} aria-hidden />{label}</button>
                ))}
              </div>
              <div className="quick-actions">
                <button className="btn" onClick={openClassroom}><Presentation size={20} aria-hidden /> Generate classroom</button>
                <button className="btn secondary" onClick={openTutor}><MessageCircleQuestion size={20} aria-hidden /> Ask tutor</button>
              </div>
              <div className="stats">
                <div className="stat"><b>{courses.length}</b><span>Courses</span></div>
                <div className="stat"><b>{allChapters.length}</b><span>Chapters</span></div>
                <div className="stat"><b>{dueToday.length}</b><span>Due</span></div>
                <div className="stat"><b>{weakList.length}</b><span>Weak</span></div>
              </div>
              <h2 className="section">Courses</h2>
              <div className="list">
                {courses.map((c) => {
                  const Icon = icons[c.icon];
                  return (
                    <button key={c.id} className="list-row" onClick={() => openCourse(c)}>
                      <span className="course-icon" style={{ background: c.color }}><Icon size={24} aria-hidden /></span>
                      <span className="list-text"><b>{c.title}</b><span>{c.code} · {c.chapters.length} chapters</span></span>
                      <span className="pct">{courseMastery(c)}%</span>
                      <ChevronRight size={20} aria-hidden />
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {view !== "home" && view !== "class" && (
          <>
            <div className="row">
              <button className="btn secondary" onClick={() => setView("home")}><Home size={16} aria-hidden /> Courses</button>
              <span className="chip">{course.code}</span>
            </div>
            <h2 className="section">{course.title}</h2>
            <div className="tabs" role="tablist" aria-label="Study modes">
              {([["course", BookOpen, "Chapters"], ["class", GraduationCap, "Class"], ["classroom", Presentation, "Classroom"], ["tutor", MessageCircleQuestion, "Tutor"], ["practice", ClipboardList, "Practice"], ["memory", Brain, "Memory"], ["report", FileText, "Report"], ["sources", HardDrive, "Drive"], ["settings", Sparkles, "AI"], ["notebook", BookOpen, "Notebook"]] as const).map(([v, Icon, label]) => (
                <button key={v} role="tab" aria-selected={view === v} className="tab" onClick={() => v === "classroom" ? openClassroom() : v === "tutor" ? openTutor() : setView(v)}>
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
                  <span style={{ flex: 1 }}><b>{chp.title}</b><br /><span className="meta">{m}%{progress[chp.id] ? ` · ${progress[chp.id].due}` : ""}</span></span>
                  <ChevronRight size={20} aria-hidden />
                </button>
              );
            })}
          </section>
        )}

        {view === "class" && (
          <section className="chat" aria-label="Classroom">
            {mode === "class" && (<>
            <div className="msg-assistant">{chapter.summary}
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
            <div className="msg-actions">
              <button aria-label="Copy" onClick={() => navigator.clipboard?.writeText(chapter.summary)}><Copy size={16} aria-hidden /></button>
              <button aria-label="Regenerate" onClick={() => setChat([])}><RotateCcw size={16} aria-hidden /></button>
            </div>
            <div className="msg-assistant">{chapter.example}</div>
            </>)}
            {chat.map((m, i) => m.role === "You" ? (
              <div className="msg-user" key={i}>{m.text}</div>
            ) : (
              <div key={i}>
                <div className="msg-assistant">{m.text}</div>
                <div className="msg-actions">
                  <button aria-label="Copy" onClick={() => navigator.clipboard?.writeText(m.text)}><Copy size={16} aria-hidden /></button>
                  <button aria-label="Regenerate" onClick={ask}><RotateCcw size={16} aria-hidden /></button>
                </div>
              </div>
            ))}
            {busy && <div className="msg-assistant typing" aria-label="Typing"><i /><i /><i /></div>}

            {mode === "socratic" && (
            <div className="study-block">
              <h4>Socratic</h4>
              <p>{[
                `First, in your own words: what problem does ${chapter.title} solve?`,
                `Good. Now which formula or list from this chapter would you use first, and why?`,
                `Now test it: ${chapter.example} What changes if the key number rises?`,
                `Final check: explain ${chapter.title} to a friend in two sentences, with one Bangladesh example.`,
              ][socraticStep]}</p>
              <div className="row">
                <button className="btn secondary small" disabled={socraticStep === 0} onClick={() => setSocraticStep(socraticStep - 1)}>Back</button>
                {socraticStep < 3
                  ? <button className="btn small" onClick={() => setSocraticStep(socraticStep + 1)}>Next</button>
                  : <button className="btn small" onClick={() => openChapter(course, chapter, "practice")}>Practice</button>}
                <span className="chip">{socraticStep + 1}/4</span>
              </div>
            </div>
            )}
            {chapter.id === "inv-capm" && (
              <div className="study-block">
                <h4>CAPM beta</h4>
                <label htmlFor="beta">Beta: {beta.toFixed(1)}</label>
                <input id="beta" type="range" min="0" max="2" step="0.1" value={beta} onChange={(e) => setBeta(Number(e.target.value))} style={{ width: "100%" }} />
                <p><b>{(8 + beta * 6).toFixed(1)}%</b></p>
              </div>
            )}
            <div className="composer">
              <button className="composer-icon" aria-label="Attach" onClick={() => setView("sources")}><Plus size={20} aria-hidden /></button>
              <input id="ask" type="text" value={question} placeholder="Ask anything" aria-label="Ask"
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") ask(); }} />
              <VoiceInput value={question} onChange={setQuestion} />
              <button className="send-btn" aria-label="Send" onClick={ask} disabled={busy || !question.trim()}><Send size={20} aria-hidden /></button>
            </div>
            <div className="row">
              <button className="btn" onClick={() => openChapter(course, chapter, "practice")}><ClipboardList size={16} aria-hidden /> Practice</button>
              <button className="btn secondary" onClick={() => exportNotes("md")}><Download size={16} aria-hidden /> MD</button>
              <button className="btn secondary" onClick={() => exportNotes("pdf")}><Download size={16} aria-hidden /> PDF</button>
              <button className="btn secondary" onClick={() => exportNotes("docx")}><Download size={16} aria-hidden /> Word</button>
            </div>
            {notice && <p role="status">{notice}</p>}
          </section>
        )}

        {view === "classroom" && (
          <section className="panel" aria-label="Classroom">
            <h3><Presentation size={20} aria-hidden /> Classroom</h3>
            <div className="row">
              <span className="chip">{course.code}</span>
              <span className="chip">{chapter.title}</span>
              <button className="btn" onClick={() => generateClassroom()} disabled={classroomBusy}>
                <Sparkles size={16} aria-hidden /> {classroomBusy ? "Generating" : "Generate classroom"}
              </button>
            </div>
            {classroomMeta && <p className="meta" role="status">{classroomMeta}</p>}
            {classroomBusy && !classroom && <div className="msg-assistant typing" aria-label="Generating"><i /><i /><i /></div>}
            {classroom && classroom.chapterId === chapter.id && (() => {
              const slide = classroom.slides[Math.min(slideIndex, classroom.slides.length - 1)];
              return (<>
                <div className="slide-stage">
                  <span className="chip">{slideIndex + 1}/{classroom.slides.length}</span>
                  <h4>{slide.title}</h4>
                  <ul className="clean">{slide.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
                  <p className="speaker-notes">{slide.speakerNotes}</p>
                </div>
                <div className="row slide-nav">
                  <button className="btn secondary small" disabled={slideIndex === 0} onClick={() => setSlideIndex(slideIndex - 1)}><ChevronLeft size={16} aria-hidden /> Back</button>
                  <button className="btn small" disabled={slideIndex + 1 >= classroom.slides.length} onClick={() => setSlideIndex(slideIndex + 1)}>Next <ChevronRight size={16} aria-hidden /></button>
                  <span className="slide-dots" aria-hidden>{classroom.slides.map((sl, i) => <i key={sl.id} className={i === slideIndex ? "on" : ""} />)}</span>
                </div>
                <h4>Teacher</h4>
                <div className="script-list">
                  {classroom.script.map((line, i) => (
                    <p key={i}><b>{line.speaker}</b><span>{line.text}</span></p>
                  ))}
                </div>
                <h4>Classmate</h4>
                {classroom.classmateQuestions.map((q) => (
                  <div className="study-block slide-card" key={q.question}>
                    <p><b>{q.question}</b></p>
                    <p>{q.teacherAnswer}</p>
                  </div>
                ))}
                <h4>Quiz</h4>
                {classroom.quiz.map((q) => {
                  const judged = classQuiz[q.index];
                  return (
                    <div className="study-block" key={q.index}>
                      <p><b>{q.q}</b></p>
                      {q.options.map((opt, i) => (
                        <button key={opt} className={`option ${judged && judged.picked === i ? (judged.correct ? "correct" : "wrong") : ""}`}
                          disabled={Boolean(judged)} onClick={() => judgeClassQuiz(q.index, i)}>{opt}</button>
                      ))}
                      {judged && (
                        <div className={`feedback ${judged.correct ? "good" : "bad"}`} role="status">
                          {judged.correct ? <CheckCircle2 size={16} aria-hidden /> : <XCircle size={16} aria-hidden />}
                          {" "}{judged.why} Mastery {judged.mastery}% · Revision {judged.due}
                        </div>
                      )}
                    </div>
                  );
                })}
                <h4>Sources</h4>
                {classroom.citations.map((c) => (
                  <p className="citation" key={`${c.source}-${c.fileName}`}><b>{c.fileName}</b><span>{c.excerpt}</span></p>
                ))}
              </>);
            })()}
          </section>
        )}

        {view === "tutor" && (
          <section className="panel" aria-label="Tutor">
            <h3><MessageCircleQuestion size={20} aria-hidden /> Tutor</h3>
            <div className="row">
              <span className="chip">{course.code}</span>
              <span className="chip">{chapter.title}</span>
            </div>
            <div className="row tutor-presets">
              {([["Explain simply", `Explain ${chapter.title} simply`], ["Exam format", "Exam answer format"], ["Example", "Give a Bangladesh example"]] as const).map(([label, q]) => (
                <button key={label} className="btn secondary small" onClick={() => askTutor(q)} disabled={tutorBusy}>{label}</button>
              ))}
            </div>
            <div className="composer tutor-composer">
              <input type="text" value={tutorQuestion} placeholder="Ask tutor" aria-label="Ask tutor"
                onChange={(e) => setTutorQuestion(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") askTutor(); }} />
              <VoiceInput value={tutorQuestion} onChange={setTutorQuestion} />
              <button className="send-btn" aria-label="Ask tutor" onClick={() => askTutor()} disabled={tutorBusy || !tutorQuestion.trim()}><Send size={20} aria-hidden /></button>
            </div>
            <button className="btn" onClick={() => askTutor()} disabled={tutorBusy || !tutorQuestion.trim()}>
              <MessageCircleQuestion size={16} aria-hidden /> {tutorBusy ? "Thinking" : "Ask tutor"}
            </button>
            {tutorBusy && <div className="msg-assistant typing" aria-label="Thinking"><i /><i /><i /></div>}
            {tutorReply && (
              <div className="study-block">
                <p className="meta">{tutorReply.mode === "ai" ? "AI" : "Demo"} · {tutorReply.stored ? "Saved to Neon" : "Not saved"}</p>
                <div className="tutor-answer">{tutorReply.answer}</div>
                {tutorReply.citations.length > 0 && (<>
                  <h4>Sources</h4>
                  {tutorReply.citations.map((c) => (
                    <p className="citation" key={`${c.source}-${c.fileName}`}><b>{c.fileName}</b><span>{c.excerpt}</span></p>
                  ))}
                </>)}
              </div>
            )}
            <h4><CalendarClock size={16} aria-hidden /> Revision due</h4>
            {revision.length === 0 && <p>No revision due.</p>}
            {revision.map((r) => {
              const hit = allChapters.find(({ chapter: chp }) => chp.id === r.chapterId);
              return (
                <button key={r.chapterId} className="chapter-row" disabled={!hit}
                  onClick={() => hit && openChapter(hit.course, hit.chapter, "practice")}>
                  <span className="dot" style={{ background: r.weak ? "#b91c1c" : "#15803d" }} aria-hidden />
                  <span style={{ flex: 1 }}><b>{r.chapterTitle}</b><br /><span className="meta">{r.mastery}% · {r.due}</span></span>
                  <ChevronRight size={20} aria-hidden />
                </button>
              );
            })}
            <button className="btn secondary small" onClick={loadRevision}><RefreshCw size={16} aria-hidden /> Refresh</button>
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
                    ? <><CheckCircle2 size={16} aria-hidden /> Correct. {quiz.why}</>
                    : <><XCircle size={16} aria-hidden /> {quiz.options[quiz.answer]}. {quiz.why}</>}
                </div>
                <div className="row">
                  {quizIndex + 1 < chapter.quiz.length
                    ? <button className="btn" onClick={() => { setQuizIndex(quizIndex + 1); setPicked(null); }}>Next</button>
                    : <button className="btn" onClick={() => setView("memory")}><Brain size={16} aria-hidden /> Memory</button>}
                  <button className="btn secondary" onClick={() => { setQuizIndex(0); setPicked(null); }}><RotateCcw size={16} aria-hidden /> Retry</button>
                </div>
              </>
            )}
            <p className="meta">{masteryOf(chapter.id)}%{progress[chapter.id] ? ` · ${progress[chapter.id].due}` : ""}</p>
          </section>
        )}

        {view === "memory" && (
          <section className="panel" aria-label="Memory revision">
            <h3><CalendarClock size={20} aria-hidden /> Memory</h3>
            {dueToday.length === 0 && weakList.length === 0 && (
              <p>No revision due.</p>
            )}
            {allChapters.filter(({ chapter: chp }) => progress[chp.id]).map(({ course: c, chapter: chp }) => (
              <button key={chp.id} className="chapter-row" onClick={() => openChapter(c, chp, "practice")}>
                <span className="dot" style={{ background: progress[chp.id].weak ? "#b91c1c" : "#15803d" }} aria-hidden />
                <span style={{ flex: 1 }}><b>{chp.title}</b><br /><span className="meta">{c.short} · {progress[chp.id].mastery}% · {progress[chp.id].due}</span></span>
                <ChevronRight size={20} aria-hidden />
              </button>
            ))}
          </section>
        )}

        {view === "report" && (
          <section className="panel" aria-label="Report help">
            <h3>Report</h3>
            <div className="field">
              <label htmlFor="topic">Topic</label>
              <input id="topic" type="text" value={reportTopic} placeholder="Topic"
                onChange={(e) => setReportTopic(e.target.value)} />
            </div>
            <button className="btn" onClick={makeReport}><FileText size={16} aria-hidden /> Outline</button>
            {report.length > 0 && <ol>{report.map((r) => <li key={r} style={{ marginBottom: 8 }}>{r}</li>)}</ol>}
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn secondary" onClick={() => exportNotes("md")}><Download size={16} aria-hidden /> MD</button>
              <button className="btn secondary" onClick={() => exportNotes("pdf")}><Download size={16} aria-hidden /> PDF</button>
              <button className="btn secondary" onClick={() => exportNotes("docx")}><Download size={16} aria-hidden /> Word</button>
            </div>
            {notice && <p role="status">{notice}</p>}
          </section>
        )}
        {view === "sources" && (
          <section className="panel" aria-label="Drive sources">
            <h3><HardDrive size={20} aria-hidden /> Drive</h3>
            <div className="chapter-row" style={{cursor:"default"}}>
              <span className="dot" style={{background:drive.connected?"#15803d":"#b45309"}} aria-hidden />
              <span style={{flex:1}}><b>{drive.folderName}</b><br/><span className="meta">{drive.connected?`${drive.indexed} indexed`:"Waiting for sync"} · Neon {drive.database==="connected"?"connected":"not connected"}</span></span>
              <button className="btn small" onClick={syncDrive} disabled={syncing}><RefreshCw size={16} aria-hidden /> {syncing?"Loading":"Refresh"}</button>
            </div>
            {notice && <p role="status">{notice}</p>}
            {driveFiles.map(f=>{const on=sourceOn[f.id]!==false;return(
              <div key={f.id} className="chapter-row" style={{cursor:"default"}}>
                <span className="dot" style={{background:f.status==="ready"?"#15803d":"#b45309"}} aria-hidden />
                <span style={{flex:1}}><b>{f.name}</b> <span className="chip">{f.status}</span><br/><span className="meta">{f.folder}</span></span>
                <button className="btn secondary small" aria-pressed={on} onClick={()=>setSourceOn({...sourceOn,[f.id]:!on})}>{on?"On":"Off"}</button>
              </div>)})}
            <h4><FileUp size={16} aria-hidden /> Add file</h4>
            <div className="field">
              <label htmlFor="files">Files · 10 MB</label>
              <input id="files" type="file" multiple
                accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md,.xlsx,.xls,.csv,.odt,.odp,.ods,.epub,.zip,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.json,.html,.rtf"
                onChange={(e) => handleFiles(e.target.files)}
                onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
                onDragOver={(e) => e.preventDefault()}
                style={{ padding: 24, border: "2px dashed var(--brand)", borderRadius: 16, width: "100%", background: "var(--surface-2)" }} />
            </div>
            {uploading && <p role="status">...</p>}
            {uploads.map((u, i) => (
              <div key={i} className="chapter-row" style={{ cursor: "default" }}>
                <span className="dot" style={{ background: u.status === "ready" ? "#15803d" : u.status === "unsupported" ? "#b91c1c" : "#b45309" }} aria-hidden />
                <span style={{ flex: 1 }}>
                  <b>{u.name}</b> <span className="chip">{u.status}</span>
                  <br /><span className="meta">{Math.max(1, Math.round(u.size / 1024))} KB. {u.reason}</span>
                  {u.preview && <><br /><span className="meta">{u.preview.slice(0, 240)}...</span></>}
                </span>
              </div>
            ))}
          </section>
        )}

        {view === "settings" && (
          <section className="panel" aria-label="AI provider settings">
            <h3>AI</h3>
            <div className="chapter-row" style={{cursor:"default"}}><HardDrive size={20} aria-hidden /><span style={{flex:1}}><b>Drive</b></span><span className="chip">{drive.connected?"Synced":"Waiting"}</span></div>
            <div className="chapter-row" style={{cursor:"default"}}><Database size={20} aria-hidden /><span style={{flex:1}}><b>Neon memory</b></span><span className="chip">{drive.database==="connected"?"Connected":"Local"}</span></div>
            <div className="field"><label htmlFor="provider">Provider</label>
              <select id="provider" value={provider} onChange={(e) => setProvider(e.target.value)}>
                <option value="server">Server</option>
                <option value="own">My key</option>
                <option value="codex">ChatGPT</option>
                <option value="demo">Demo</option>
              </select></div>
            {provider === "own" && (<>
              <div className="field"><label htmlFor="ownkey">Key</label>
                <input id="ownkey" type="password" value={ownKey} onChange={(e) => setOwnKey(e.target.value)} placeholder="Key" /></div>
              <div className="field"><label htmlFor="ownbase">Base URL</label>
                <input id="ownbase" type="text" value={ownBase} onChange={(e) => setOwnBase(e.target.value)} /></div>
              <div className="field"><label htmlFor="ownmodel">Model</label>
                <input id="ownmodel" type="text" value={ownModel} onChange={(e) => setOwnModel(e.target.value)} /></div>
            </>)}
          </section>
        )}

        {view === "notebook" && (
          <section className="panel" aria-label="Course notebook sources">
            <h3>{course.short}</h3>
            {course.chapters.map((chp) => {
              const on = sourceOn[chp.id] !== false;
              return (
                <div key={chp.id} className="chapter-row" style={{ cursor: "default" }}>
                  <span className="dot" style={{ background: on ? "#15803d" : "#94a3b8" }} aria-hidden />
                  <span style={{ flex: 1 }}><b>{chp.title}</b><br /><span className="meta">{chp.source}</span></span>
                  <button className="btn secondary small" aria-pressed={on} onClick={() => setSourceOn({ ...sourceOn, [chp.id]: !on })}>{on ? "On" : "Off"}</button>
                </div>
              );
            })}
            {driveFiles.length > 0 && <><h4>Drive</h4>{driveFiles.slice(0,20).map(f=><p key={f.id} className="meta">{f.name} · {f.status}</p>)}</>}{uploads.length > 0 && <><h4>Files</h4>{uploads.map((u, i) => <p key={i} className="meta">{u.name} · {u.status}</p>)}</>}
            <div className="row">
              {["Summary", "Exam questions", "Formula sheet", "Simple explain", "Audio lesson script"].map((t) => (
                <button key={t} className="btn secondary small" onClick={() => setTransform(t)}>{t}</button>
              ))}
            </div>
            {transform && (
              <div className="study-block slide-card">
                <h4>{transform}</h4>
                {transform === "Summary" && <p>{chapter.summary}</p>}
                {transform === "Exam questions" && <ol>{chapter.quiz.map((q) => <li key={q.q}>{q.q}</li>)}<li>Write short note on {chapter.title} with Bangladesh example.</li></ol>}
                {transform === "Formula sheet" && (latexFormulas[chapter.id]?.length
                  ? latexFormulas[chapter.id].map((f) => <FormulaBox key={f.label} latex={f.latex} label={f.label} />)
                  : <p>No formula in this chapter. Key list: {chapter.points.join("; ")}</p>)}
                {transform === "Simple explain" && <p>Simple words: {chapter.summary} Example: {chapter.example}</p>}
                {transform === "Audio lesson script" && <p>Host: Welcome to Study Buddy. Today {chapter.title}. {chapter.summary} Remember: {chapter.points[0]}. Example: {chapter.example} Now pause and say it in your own words. Export notes MD below for TTS or podcast use.</p>}
                <p className="meta">{chapter.source}</p>
                <div className="row">
                  <button className="btn secondary small" onClick={() => exportNotes("md")}><Download size={16} aria-hidden /> MD</button>
                  <button className="btn secondary small" onClick={() => exportNotes("pdf")}><Download size={16} aria-hidden /> PDF</button>
                  <button className="btn secondary small" onClick={() => exportNotes("docx")}><Download size={16} aria-hidden /> Word</button>
                </div>
                {notice && <p role="status">{notice}</p>}
              </div>
            )}
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main">
        <button aria-current={view === "home" ? "page" : undefined} onClick={() => setView("home")}><Home size={20} aria-hidden />Home</button>
        <button aria-current={view === "classroom" ? "page" : undefined} onClick={openClassroom}><Presentation size={20} aria-hidden />Classroom</button>
        <button aria-current={view === "tutor" ? "page" : undefined} onClick={openTutor}><MessageCircleQuestion size={20} aria-hidden />Tutor</button>
        <button aria-current={view === "practice" ? "page" : undefined} onClick={() => setView("practice")}><ClipboardList size={20} aria-hidden />Practice</button>
        <button onClick={() => setDrawer(true)}><Menu size={20} aria-hidden />More</button>
      </nav>
      </div>
    </div>
  );
}
