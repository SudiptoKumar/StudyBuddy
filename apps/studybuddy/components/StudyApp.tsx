"use client";
import { useRef, useEffect, useMemo, useState } from "react";
import {
  History,
  Mic,
  PanelLeft,
  Pencil,
  Trash2,
  ArrowUp,
  Square,
  Wallet,
  TrendingUp,
  Sigma,
  ShieldCheck,
  Globe2,
  Landmark,
  BookOpen,
  GraduationCap,
  Brain,
  FileText,
  Home,
  Moon,
  Sun,
  Download,
  Send,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Sparkles,
  MessageCircleQuestion,
  ClipboardList,
  CalendarClock,
  ChevronRight,
  FileUp,
  HardDrive,
  RefreshCw,
  Database,
  Menu,
  SquarePen,
  Search,
  Plus,
  Copy,
  Settings,
  Play,
  NotebookPen,
  X,
  Presentation,
  ChevronLeft,
  ChevronDown,
  Check,
  MessageCircle,
  SquareCheck,
} from "lucide-react";
import { courses, allChapters, type Course, type Chapter } from "@/lib/courses";
import { FormulaBox, MathText } from "@/components/MathText";
import {
  CashBudgetTable,
  RiskReturnChart,
  MermaidDiagram,
} from "@/components/StudyExtras";
import { latexFormulas } from "@/lib/formulas";
import VoiceInput from "@/components/VoiceInput";
import { nextReviewDate } from "@/lib/deeptutor/scheduler";

const icons: Record<string, typeof Wallet> = {
  Wallet,
  TrendingUp,
  Sigma,
  ShieldCheck,
  Globe2,
  Landmark,
};
type View =
  | "courses"
  | "search"
  | "history"
  | "voice"
  | "drive"
  | "home"
  | "course"
  | "class"
  | "classroom"
  | "tutor"
  | "practice"
  | "memory"
  | "report"
  | "sources"
  | "settings"
  | "notebook";
type Citation = { fileName: string; excerpt: string; source: string };
type Classroom = {
  id: string;
  chapterId: string;
  chapterTitle: string;
  teacherScript: string;
  script: { speaker: string; text: string }[];
  slides: {
    id: string;
    title: string;
    bullets: string[];
    speakerNotes: string;
    citations: string[];
  }[];
  classmateQuestions: { question: string; teacherAnswer: string }[];
  quiz: { index: number; q: string; options: string[] }[];
  citations: Citation[];
};
type TutorReply = {
  answer: string;
  followUp: string;
  citations: Citation[];
  mode: string;
  stored: boolean;
};
type RevisionItem = {
  chapterId: string;
  chapterTitle: string;
  courseId: string | null;
  mastery: number;
  weak: boolean;
  due: string;
};
type DriveFile = {
  id: string;
  name: string;
  folder?: string;
  size: number;
  status: string;
  reason: string;
  chunks?: string[];
};

function statusText(status: string) {
  if (status === "ready") return "Ready";
  if (status === "needs-ocr") return "Needs OCR";
  if (status === "unsupported") return "Unsupported";
  return status;
}
function FileList({ files, sourceOn, onToggle }: { files: DriveFile[]; sourceOn?: Record<string, boolean>; onToggle?: (id: string, on: boolean) => void }) {
  const groups = new Map<string, DriveFile[]>();
  for (const f of files) { const g = f.folder || "7th Semester"; groups.set(g, [...(groups.get(g) || []), f]); }
  return (<div className="file-list">{[...groups.entries()].map(([group, items]) => (
    <div key={group} className="file-group">
      <p className="group-label">{group}<span>{items.length}</span></p>
      {items.map((f) => { const on = sourceOn?.[f.id] !== false; return (
        <div key={f.id} id={"drive-" + f.id} className="file-row">
          <span className="file-icon"><FileText size={18} aria-hidden /></span>
          <span className="file-main"><b>{f.name}</b><small>{f.size ? Math.max(1, Math.round(f.size / 1024)) + " KB" : "Drive"}</small></span>
          <span className={"chip status-" + f.status}>{statusText(f.status)}</span>
          {onToggle && <button className="btn secondary small" aria-pressed={on} onClick={() => onToggle(f.id, !on)}>{on ? "On" : "Off"}</button>}
        </div>); })}
    </div>))}</div>);
}
type Uploaded = {
  name: string;
  size: number;
  status: string;
  reason: string;
  preview?: string;
};
type Progress = Record<
  string,
  { mastery: number; due: string; weak: boolean; attempts: number }
>;

const MODELS: Record<string,string[]> = {"cerebras": ["qwen-3.8-27b", "gpt-oss-120b", "inkling-2-small"], "openai": ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol", "gpt-6.3-astra"], "anthropic": ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6", "claude-fable-5-2"], "gemini": ["gemini-helium", "gemini-3.5-flash-lite", "gemini-4-hydrogen", "gemini-4-carbon", "gemini-4-neon"], "groq": ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"], "openrouter": ["openai/gpt-4o-mini", "google/gemini-2.5-flash", "anthropic/claude-3.5-haiku", "meta-llama/llama-3.3-70b-instruct", "deepseek/deepseek-chat"], "together": ["Qwen/Qwen3.5-9B", "deepseek-ai/DeepSeek-V4.1-Flash-1017", "moonshotai/Kimi-K3.1-Pro", "zai-org/GLM-5.3", "zai-org/GLM-5.3-Flash"], "mistral": ["mistral-small-latest", "mistral-large-latest"], "deepseek": ["deepseek-flash", "deepseek-v4-pro"], "xai": ["grok-4.7"], "nvidia": ["nvidia/llama-3.1-70b-instruct", "meta/llama-3.1-8b-instruct", "meta/llama-3.3-70b-instruct", "openai/gpt-oss-20b", "deepseek-ai/deepseek-v4-flash"], "ollama": ["llama3.1", "llama3.2", "qwen2.5", "mistral", "gemma3"], "lmstudio": ["local-model"], "custom": []};
export default function StudyApp() {
  const [ready, setReady] = useState(false);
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
  const [provider, setProvider] = useState("cerebras");
  const [aiStatus, setAiStatus] = useState("");
  const [tg, setTg] = useState<{configured:boolean;bot?:string}>({configured:false});
  const [menu, setMenu] = useState<""|"chapter"|"provider"|"model">("");
  const [attachOpen, setAttachOpen] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [tgStatus, setTgStatus] = useState("");
  const [ownKey, setOwnKey] = useState("");
  const [ownBase, setOwnBase] = useState("https://api.cerebras.ai/v1");
  const [ownModel, setOwnModel] = useState("qwen-3.8-27b");
  const [socraticStep, setSocraticStep] = useState(0);
  const [beta, setBeta] = useState(1.2);
  const [sourceOn, setSourceOn] = useState<Record<string, boolean>>({});
  const [transform, setTransform] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<"class" | "socratic">("class");
  const [drive, setDrive] = useState<{
    configured: boolean;
    connected: boolean;
    folderName: string;
    indexed: number;
    database: string;
  }>({
    configured: false,
    connected: false,
    folderName: "7th Semester",
    indexed: 0,
    database: "not_connected",
  });
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [classroomBusy, setClassroomBusy] = useState(false);
  const [classroomMeta, setClassroomMeta] = useState("");
  const [slideIndex, setSlideIndex] = useState(0);
  const [classQuiz, setClassQuiz] = useState<
    Record<
      number,
      {
        picked: number;
        correct: boolean;
        why: string;
        mastery: number;
        due: string;
      }
    >
  >({});
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorReply, setTutorReply] = useState<TutorReply | null>(null);
  const [tutorBusy, setTutorBusy] = useState(false);
  const [revision, setRevision] = useState<RevisionItem[]>([]);
  const [account, setAccount] = useState<{email:string;name:string}|null>(null);
  const [authMode, setAuthMode] = useState<"login"|"signup">("login");
  const [authName, setAuthName] = useState(""); const [authEmail, setAuthEmail] = useState(""); const [authPass, setAuthPass] = useState(""); const [authStatus, setAuthStatus] = useState("");
  const [accountHasKey, setAccountHasKey] = useState(false);
  function applyAccount(d:any){ if(d?.user){ setAccount({email:d.user.email,name:d.user.name||""}); if(d.ai){ if(d.ai.provider) setProvider(d.ai.provider); if(d.ai.baseUrl) setOwnBase(d.ai.baseUrl); if(d.ai.model) setOwnModel(d.ai.model); setAccountHasKey(!!d.ai.hasKey); if(d.ai.hasKey) setAiStatus("Saved in your account"); } } }
  async function authSubmit(){ setAuthStatus("Please wait..."); try{ const r=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:authMode,name:authName,email:authEmail,password:authPass})}); const d=await r.json(); if(d.ok){ applyAccount(d); setAuthPass(""); setAuthStatus(authMode==="signup"?"Account created":"Welcome back"); } else setAuthStatus(d.error||"Failed"); }catch{ setAuthStatus("Failed. Try again."); } }
  async function authLogout(){ await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logout"})}).catch(()=>{}); setAccount(null); setAccountHasKey(false); setAuthStatus("Logged out"); }

  useEffect(() => { try{const saved=JSON.parse(localStorage.getItem("sb-ai")||"null"); if(saved){setProvider(saved.provider||"cerebras");setOwnKey(saved.key||"");setOwnBase(saved.provider==="cerebras"&&(!saved.baseUrl||saved.baseUrl.includes("openai.com"))?"https://api.cerebras.ai/v1":(saved.baseUrl||"").replace("api.together.xyz","api.together.ai").replace("https://api.deepseek.com/v1","https://api.deepseek.com"));const retired:Record<string,string>={"llama-3.3-70b":"qwen-3.8-27b","llama3.1-8b":"qwen-3.8-27b","qwen-3-32b":"qwen-3.8-27b","gpt-4o-mini":"gpt-6-luna","claude-3-5-haiku-latest":"claude-haiku-5-5","gemini-2.5-flash":"gemini-helium","llama-3.3-70b-versatile":"openai/gpt-oss-20b","meta-llama/Llama-3.3-70B-Instruct-Turbo":"Qwen/Qwen3.5-9B","deepseek-chat":"deepseek-flash","deepseek-reasoner":"deepseek-v4-pro","grok-2-latest":"grok-4.7","grok-3":"grok-4.7","grok-3-mini":"grok-4.7"};setOwnModel(retired[saved.model]||saved.model||""); if(saved.provider) setAiStatus("Saved on this device");}}catch{} },[]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("study-buddy-progress");
      if (saved) setProgress(JSON.parse(saved));
      if (localStorage.getItem("study-buddy-theme") === "dark") setDark(true);
    } catch {
      /* first visit */
    }
    fetch("/api/auth").then((r)=>r.json()).then(applyAccount).catch(()=>{});
    fetch("/api/telegram").then((r)=>r.json()).then(setTg).catch(()=>{});
    fetch("/api/drive/status")
      .then((r) => r.json())
      .then(setDrive)
      .catch(() => {});
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) =>
        setDriveFiles(
          (d.files || []).map((f: any) => ({
            id: f.id,
            name: f.name,
            folder: f.folder,
            size: Number(f.size || 0),
            status: f.status,
            reason: "",
          })),
        ),
      )
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("study-buddy-theme", dark ? "dark" : "light");
    } catch {
      /* private mode */
    }
  }, [dark, ready]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("study-buddy-progress", JSON.stringify(progress));
    } catch {
      /* private mode */
    }
  }, [progress, ready]);

  const masteryOf = (id: string) => progress[id]?.mastery ?? 0;
  const courseMastery = (c: Course) =>
    Math.round(
      c.chapters.reduce((s, chp) => s + masteryOf(chp.id), 0) /
        c.chapters.length,
    );
  const dueToday = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return allChapters.filter(({ chapter: chp }) => {
      const p = progress[chp.id];
      return p && (p.weak || p.due <= today);
    });
  }, [progress, ready]);
  const weakList = allChapters.filter(
    ({ chapter: chp }) => progress[chp.id]?.weak,
  );

  function openCourse(c: Course) {
    openChapter(c, c.chapters[0], "course");
  }
  function openChapter(c: Course, chp: Chapter, v: View) {
    if (locked) return;
    reset();
    setTutorReply(null);
    setTutorQuestion("");
    setReport([]);
    setCourse(c);
    setChapter(chp);
    setQuizIndex(0);
    setPicked(null);
    setChat([]);
    setSocraticStep(0);
    setView(v);
  }
  function answer(i: number) {
    if (picked !== null) return;
    setPicked(i);

    const correct = i === quiz.answer;
    {
      const prev = progress;
      const old = prev[chapter.id] ?? {
        mastery: 20,
        due: "",
        weak: false,
        attempts: 0,
      };
      const mastery = Math.max(
        5,
        Math.min(100, old.mastery + (correct ? 18 : -12)),
      );
      const due = nextReviewDate(mastery, course.kind);
      saveMemory("progress", {
        chapterId: chapter.id,
        mastery,
        weak: mastery < 55,
        due,
        attempts: old.attempts + 1,
      });
      setProgress({
        ...prev,
        [chapter.id]: {
          mastery,
          due,
          weak: mastery < 55,
          attempts: old.attempts + 1,
        },
      });
    }
  }

  async function ask(text = question) {
    const q = text.trim();
    if (!q || busy || uploading) return;
    const id = current || crypto.randomUUID();
    setCurrent(id);
    setBusy(true);
    setQuestion("");
    go("home");
    const first = [...chat, { role: "You", text: q }];
    setChat(first);
    const control = new AbortController();
    request.current = control;
    try {
      const res = await fetch("/api/chat", {
        signal: control.signal,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          course: course.title,
          chapter: chapter.title,
          context: sourceOn[chapter.id] === false ? "" : chapter.summary,
          provider,
          ownKey,
          ownBase,
          ownModel,
          sources: [
            ...uploads
              .filter((u) => u.preview && sourceOn["file:" + u.name] === true)
              .map((u) => ({ name: u.name, text: u.preview })),
            ...(await neonSources(q)),
          ].slice(0, 3),
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.answer) throw Error();
      const messages = [
        ...first,
        {
          role: data.mode === "ai" ? "Teacher" : "Demo",
          text: String(data.answer),
        },
      ];
      setChat(messages);
      setThreads((prev) => [
        {
          id,
          chapter: chapter.id,
          title: prev.find((t) => t.id === id)?.title || messages[0].text,
          messages,
        },
        ...prev.filter((t) => t.id !== id),
      ]);
    } catch {
      setChat(first.slice(0, -1));
      setQuestion(q);
      setNotice(
        control.signal.aborted ? "Stopped" : "Could not send. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function exportNotes(format: "md" | "pdf" | "docx", content?: string) {
    try {
      setNotice("Exporting…");
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          content,
          courseId: course.id,
          chapterId: chapter.id,
        }),
      });
      if (!res.ok) {
        setNotice("Failed. Try again.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${chapter.id}-${view === "report" ? "report" : "notes"}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice(`${format.toUpperCase()} downloaded.`);
    } catch {
      setNotice("Export failed");
    }
  }
  async function handleFiles(files: FileList | null) {
    if (!files) return;
    setUploading(true);
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append("file", file);
      try {
        const res = await fetch("/api/upload", { method: "POST", body: form });
        const data = await res.json();
        setUploads((u) => [
          {
            name: data.name ?? file.name,
            size: data.size ?? file.size,
            status: data.status ?? "unsupported",
            reason: data.reason ?? "",
            preview: data.preview,
          },
          ...u,
        ]);
      } catch {
        setUploads((u) => [
          {
            name: file.name,
            size: file.size,
            status: "unsupported",
            reason: "Failed. Try again.",
          },
          ...u,
        ]);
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
    setClassroomBusy(true);
    setClassroomMeta("");
    try {
      const res = await fetch("/api/classroom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId: c.id, chapterId: chp.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.classroom) throw new Error(data.error || "failed");
      setClassroom(data.classroom);
      setSlideIndex(0);
      setClassQuiz({});
      setClassroomMeta(
        `${data.mode === "ai" ? "AI" : "Demo"} · ${data.driveCitations} Drive citations · ${data.stored ? "Saved to Neon" : "Not saved"}`,
      );
    } catch {
      setClassroomMeta("Failed. Try again.");
    } finally {
      setClassroomBusy(false);
    }
  }
  async function askTutor(qText?: string) {
    const q = (qText ?? tutorQuestion).trim();
    if (!q || tutorBusy) return;
    setTutorBusy(true);
    setTutorQuestion(q);
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ask",
          courseId: course.id,
          chapterId: chapter.id,
          question: q,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "failed");
      setTutorReply({
        answer: data.answer,
        followUp: data.followUp,
        citations: data.citations || [],
        mode: data.mode,
        stored: Boolean(data.stored),
      });
    } catch {
      setTutorReply({
        answer: "Failed. Try again.",
        followUp: "",
        citations: [],
        mode: "demo",
        stored: false,
      });
    } finally {
      setTutorBusy(false);
    }
  }
  async function judgeClassQuiz(qIndex: number, pickedOpt: number) {
    if (classQuiz[qIndex]) return;
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "quiz-judge",
          courseId: course.id,
          chapterId: chapter.id,
          quizIndex: qIndex,
          selectedIndex: pickedOpt,
          currentMastery: progress[chapter.id]?.mastery,
          attempts: progress[chapter.id]?.attempts,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error();
      setClassQuiz((prev) => ({
        ...prev,
        [qIndex]: {
          picked: pickedOpt,
          correct: data.correct,
          why: data.why,
          mastery: data.mastery,
          due: data.due,
        },
      }));
      setProgress((prev) => ({
        ...prev,
        [chapter.id]: {
          mastery: data.mastery,
          due: data.due,
          weak: data.weak,
          attempts: data.attempts,
        },
      }));
    } catch {
      setNotice("Could not check answer. Try again.");
    }
  }
  async function loadRevision() {
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revision-due", progress }),
      });
      const data = await res.json();
      setRevision(data.due || []);
    } catch {
      setRevision([]);
    }
  }
  function openClassroom() {
    setView("classroom");
    setDrawer(false);
    if (!classroom || classroom.chapterId !== chapter.id) generateClassroom();
  }
  function openTutor() {
    setView("tutor");
    setDrawer(false);
    loadRevision();
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get("view");
    if (v === "classroom") {
      setView("classroom");
      generateClassroom();
    }
    if (v === "tutor") {
      setView("tutor");
      loadRevision();
      askTutor(`Explain ${chapter.title} simply with one example`);
    }
    // Deep link runs once on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quiz = chapter.quiz[quizIndex];
  function score(f: DriveFile, q: string) {
    const t = ((f.chunks || []).join(" ") + " " + f.name).toLowerCase();
    return q
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3 && t.includes(w)).length;
  }
  async function syncDrive() {
    setSyncing(true);
    try {
      const r = await fetch("/api/sources");
      const d = await r.json();
      if (!r.ok || d.database === "error") throw Error();
      setDriveFiles(
        (d.files || []).map((f: any) => ({
          id: f.id,
          name: f.name,
          folder: f.folder,
          size: Number(f.size || 0),
          status: f.status,
          reason: "",
        })),
      );
      setDrive((v) => ({
        ...v,
        connected: d.indexed > 0,
        indexed: d.indexed,
        database: d.database,
      }));
      if (d.indexed) setNotice(`${d.indexed} files indexed`);
    } catch {
      setNotice("Sync failed");
    }
    setSyncing(false);
  }
  async function neonSources(q: string) {
    const local = driveFiles
      .filter((f) => sourceOn[f.id] !== false && f.chunks?.length)
      .sort((a, b) => score(b, q) - score(a, q))
      .slice(0, 3)
      .map((f) => ({ name: f.name, text: (f.chunks || []).join(" ") }));
    if (local.length) return local;
    try {
      const r = await fetch("/api/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q }),
      });
      const d = await r.json();
      return (d.results || []).filter(
        (r: { name: string }) =>
          !driveFiles.some(
            (f) => f.name === r.name && sourceOn[f.id] === false,
          ),
      );
    } catch {
      return [];
    }
  }
  async function saveMemory(type: string, data: object) {
    fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...data }),
    }).catch(() => {});
  }

  type Thread = {
    id: string;
    title: string;
    chapter: string;
    messages: typeof chat;
  };
  const [threads, setThreads] = useState<Thread[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState("");
  const [compact, setCompact] = useState(false);

  const [offline, setOffline] = useState(false);
  const request = useRef<AbortController | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const startX = useRef(0);
  const [profile, setProfile] = useState("");
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem("sb-work-v2") || "{}");
      setNotes(data.notes || {});
      setThreads(data.threads || []);
      setProfile(data.profile || "");
      setCompact(!!data.compact);
      setSourceOn(
        Object.fromEntries(
          Object.entries<boolean>(data.sourceOn || {}).filter(
            ([k]) => !k.startsWith("file:"),
          ),
        ),
      );
    } catch {
      setNotice("Could not restore local data");
    }
    setReady(true);
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(
          "sb-work-v2",
          JSON.stringify({ threads, notes, profile, compact, sourceOn }),
        );
      } catch {
        setNotice("Browser storage full. Changes are not saved.");
      }
  }, [threads, notes, profile, compact, ready, sourceOn]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    const d = sheet.current!;
    if (drawer) d.showModal();
    else d.close();
    return () => d.close();
  }, [drawer]);
  useEffect(() => {
    window.scrollTo(0, 0);
    if (!drawer)
      document.getElementById("main")?.focus({ preventScroll: true });
  }, [view]);
  useEffect(() => {
    if (view === "home" && chat.length)
      document.getElementById("compose")?.scrollIntoView({ block: "end" });
  }, [view, chat]);
  const locked = busy || classroomBusy || tutorBusy;
  function go(v: View) {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    setNotice("");
    setDrawer(false);
    setView(v);
    if (v === "search") setSearch("");
    if (v === "tutor" || v === "memory") loadRevision();
  }
  function reset() {
    setChat([]);
    setCurrent("");
    setQuestion("");
    setMode("class");
    setSocraticStep(0);
  }
  function fresh() {
    if (!busy) {
      reset();
      go("home");
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        go("search");
      }
      if (e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        fresh();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy]);
  function restore(t: Thread) {
    const hit = allChapters.find((x) => x.chapter.id === t.chapter);
    if (!hit || locked) return;
    openChapter(hit.course, hit.chapter, "home");
    setCurrent(t.id);
    setChat(t.messages);
    setDrawer(false);
  }
  const links: [View, string, typeof Wallet][] = [
    ["search", "Search", Search],
    ["history", "History", History],
    ["classroom", "Classroom", Presentation],
    ["tutor", "Tutor", GraduationCap],
    ["courses", "Courses", BookOpen],
    ["practice", "Practice", ClipboardList],
    ["memory", "Memory", Brain],
    ["report", "Report", FileText],
    ["drive", "Drive", HardDrive],
    ["sources", "Sources", Database],
    ["notebook", "Notes", NotebookPen],
    ["settings", "Settings", Settings],
  ];
  const theme = (
    <button
      className="round"
      aria-label="Dark mode"
      aria-pressed={dark}
      onClick={() => setDark(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
  const nav = (mobile: boolean) => (
    <nav aria-label="Study Buddy">
      <div className="railTop">
        <span className="brandMark"><img src="/logo.svg" width="32" height="32" alt="" /><strong>Study Buddy</strong></span>
        <button
          className="round"
          aria-label={
            mobile
              ? "Close navigation"
              : compact
                ? "Expand sidebar"
                : "Collapse sidebar"
          }
          onClick={() => (mobile ? setDrawer(false) : setCompact(!compact))}
        >
          {mobile ? <X /> : <PanelLeft />}
        </button>
      </div>
      <div className="railScroll">
        <button
          disabled={busy}
          aria-label="New chat"
          title="New chat"
          onClick={fresh}
        >
          <SquarePen />
          <span>New chat</span>
        </button>
        {links.slice(0, -1).map(([v, name, I]) => (
          <button
            key={v}
            aria-label={name}
            title={name}
            aria-current={view === v ? "page" : undefined}
            onClick={() => go(v)}
          >
            <I />
            <span>{name}</span>
          </button>
        ))}
        {!!threads.length && (
          <div className="recents">
            <h4>Recent</h4>
            {threads.slice(0, 10).map((t) => (
              <button key={t.id} disabled={locked} onClick={() => restore(t)}>
                {t.title}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        aria-label="Settings"
        title="Settings"
        onClick={() => go("settings")}
      >
        <Settings />
        <span>Settings</span>
      </button>
    </nav>
  );
  const match = (value: string) =>
    value
      .toLowerCase()
      .includes(view === "history" ? "" : search.toLowerCase().trim());
  const hits = threads.filter((t) =>
    match(t.title + " " + t.messages.map((m) => m.text).join(" ")),
  );
  const chapters = allChapters.filter((x) =>
    match(
      [
        x.course.code,
        x.course.title,
        x.chapter.title,
        notes[x.chapter.id],
      ].join(" "),
    ),
  );
  const found = driveFiles.filter((f) => match(f.name));
  const composer = (
    <div className="write pill" id="compose">
      {uploads.length > 0 && (
        <div className="attach-chips">
          {uploads.map((u, i) => (
            <span key={i} className="attach-chip">
              <FileText size={14} aria-hidden />
              <span>{u.name}</span>
              <button aria-label={"Remove " + u.name} onClick={() => setUploads(uploads.filter((_, x) => x !== i))}><X size={14} aria-hidden /></button>
            </span>
          ))}
          {uploading && <span className="attach-chip">Uploading…</span>}
        </div>
      )}
      <div className="pill-row">
        <button className="round" aria-label="Attach" aria-expanded={attachOpen} onClick={() => setAttachOpen(!attachOpen)}>
          <Plus />
        </button>
        <textarea
          rows={1}
          maxLength={1000}
          value={question}
          disabled={busy}
          aria-label="Ask anything"
          placeholder="Ask anything"
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask();
            }
          }}
        />
        <VoiceInput value={question} onChange={setQuestion} />
        {busy ? (
          <button className="round" aria-label="Stop" onClick={() => request.current?.abort()}><Square /></button>
        ) : question.trim() ? (
          <button className="round send" aria-label="Send" disabled={uploading || offline} onClick={() => ask()}><ArrowUp /></button>
        ) : null}
      </div>
      {attachOpen && (
        <>
          <button className="pickerScrim" aria-label="Close attach menu" onClick={() => setAttachOpen(false)} />
          <div className="attach-sheet" role="menu" aria-label="Attach">
            <button role="menuitem" onClick={() => { setAttachOpen(false); photoRef.current?.click(); }}><span className="file-icon"><FileUp size={18} aria-hidden /></span>Photos</button>
            <button role="menuitem" onClick={() => { setAttachOpen(false); fileRef.current?.click(); }}><span className="file-icon"><FileText size={18} aria-hidden /></span>Files</button>
            <button role="menuitem" onClick={() => { setAttachOpen(false); cameraRef.current?.click(); }}><span className="file-icon"><Sparkles size={18} aria-hidden /></span>Camera</button>
            <button role="menuitem" onClick={() => { setAttachOpen(false); go("sources"); }}><span className="file-icon"><HardDrive size={18} aria-hidden /></span>Drive sources</button>
          </div>
        </>
      )}
      <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
      <input ref={fileRef} type="file" multiple hidden accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md,.xlsx,.xls,.csv,.odt,.odp,.ods,.epub,.zip,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.json,.html,.rtf" onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
    </div>
  );
  return (
    <div className={compact ? "work compact" : "work"}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside>{nav(false)}</aside>
      <dialog
        ref={sheet}
        aria-label="Navigation"
        onCancel={() => setDrawer(false)}
        onClick={(e) => {
          if (e.target === sheet.current) setDrawer(false);
        }}
        onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (startX.current - e.changedTouches[0].clientX > 72)
            setDrawer(false);
        }}
      >
        {drawer && nav(true)}
      </dialog>
      <div className="desk">
        <header className="bar">
          <button
            className="round mobile"
            aria-label="Open navigation"
            onClick={() => setDrawer(true)}
          >
            <Menu />
          </button>
          <img
            className="mobile"
            src="/logo.svg"
            alt=""
            width="28"
            height="28"
          />
          <button
            className="backHome"
            aria-label="Return to chat"
            onClick={() => go("home")}
          >
            {view === "home"
              ? "Study Buddy"
              : view === "class"
                ? chapter.title
                : view === "course"
                  ? course.short
                  : view === "settings"
                    ? "Settings"
                    : links.find((l) => l[0] === view)?.[1]}
          </button>
          {offline && <small role="status">Offline</small>}
          {theme}
          <button
            className="round mobile"
            disabled={busy}
            onClick={fresh}
            aria-label="New chat"
          >
            <SquarePen />
          </button>
        </header>
        <main id="main" tabIndex={-1} key={view}>
          {notice && (
            <div className="toast" role="status">
              {notice}
            </div>
          )}
          {!(
            ["settings", "history", "search", "courses", "drive"] as View[]
          ).includes(view) && (
            <div className="pickerWrap">
              <button type="button" className="context pickerBtn" disabled={locked} aria-haspopup="listbox" aria-expanded={menu==="chapter"} onClick={()=>setMenu(menu==="chapter"?"":"chapter")}>
                <span>{course.code} · {chapter.title}</span><ChevronDown size={16} aria-hidden />
              </button>
              {menu==="chapter"&&(<>
                <button type="button" className="pickerScrim" aria-label="Close chapter menu" onClick={()=>setMenu("")} />
                <div className="pickerMenu" role="listbox" aria-label="Course and chapter">
                  {courses.map((c)=>(<div key={c.id}><p className="pickerGroup">{c.code} · {c.title}</p>
                    {c.chapters.map((ch)=>(<button type="button" key={ch.id} role="option" aria-selected={ch.id===chapter.id} className="pickerRow" onClick={()=>{openChapter(c,ch,view);setMenu("");}}><span>{ch.title}</span>{ch.id===chapter.id&&<Check size={16} aria-hidden />}</button>))}
                  </div>))}
                </div></>)}
            </div>
          )}
          {view === "home" && (
            <section className={chat.length ? "thread" : "start"}>
              {!chat.length && <h1>What are we studying today?</h1>}
              {chat.map((m, i) => (
                <article
                  key={i}
                  className={m.role === "You" ? "mine" : "reply"}
                >
                  {m.role === "Demo" && <small>Demo</small>}
                  <MathText text={m.text} />
                  <div className="actions">
                    <button
                      aria-label="Copy"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(m.text);
                          setNotice("Copied");
                        } catch {
                          setNotice("Could not copy");
                        }
                      }}
                    >
                      <Copy />
                    </button>
                    {m.role === "You" ? (
                      <button
                        aria-label="Edit as new message"
                        disabled={busy}
                        onClick={() => {
                          setQuestion(m.text);
                          document
                            .querySelector<HTMLTextAreaElement>(
                              "#compose textarea",
                            )
                            ?.focus();
                        }}
                      >
                        <Pencil />
                      </button>
                    ) : (
                      <>
                        <button
                          disabled={busy}
                          aria-label="Ask again"
                          onClick={() => ask(chat[i - 1].text)}
                        >
                          <RotateCcw />
                        </button>
                        <button
                          aria-label="Save to notes"
                          onClick={() => {
                            setNotes((n) => ({
                              ...n,
                              [chapter.id]: [n[chapter.id], m.text]
                                .filter(Boolean)
                                .join("\n\n"),
                            }));
                            go("notebook");
                          }}
                        >
                          <NotebookPen />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
              {busy && <p role="status">Thinking…</p>}
              {composer}
            </section>
          )}
          {view === "voice" && composer}
          {view === "courses" &&
            courses.map((c) => (
              <button
                key={c.id}
                className="chapter-row"
                disabled={locked}
                onClick={() => openCourse(c)}
              >
                <BookOpen />
                <span>
                  {c.title}
                  <small>
                    {c.code} · {c.chapters.length} chapters · {courseMastery(c)}
                    %
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
          {(view === "search" || view === "history") && (
            <>
              {view === "search" && (
                <input
                  autoFocus
                  type="search"
                  aria-label="Search"
                  placeholder="Search chats, chapters, notes and files"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              )}
              {hits.map((t) => (
                <div className="line" key={t.id}>
                  <button disabled={locked} onClick={() => restore(t)}>
                    {t.title}
                  </button>
                  <button
                    aria-label="Rename chat"
                    onClick={() => {
                      const title = prompt("Chat name", t.title)?.trim();
                      if (title)
                        setThreads(
                          threads.map((x) =>
                            x.id === t.id ? { ...x, title } : x,
                          ),
                        );
                    }}
                  >
                    <Pencil />
                  </button>
                  <button
                    aria-label="Delete chat"
                    disabled={busy}
                    onClick={() => {
                      if (confirm("Delete chat?")) {
                        setThreads(threads.filter((x) => x.id !== t.id));
                        if (t.id === current) reset();
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              {view === "history" && !hits.length && <p>No chats yet</p>}
              {view === "search" && (
                <>
                  {chapters.map(({ chapter: h, course: c }) => (
                    <div className="line" key={h.id}>
                      <button
                        disabled={locked}
                        onClick={() => openChapter(c, h, "class")}
                      >
                        {c.code} · {h.title}
                      </button>
                      {notes[h.id] && (
                        <button
                          disabled={locked}
                          onClick={() => openChapter(c, h, "notebook")}
                        >
                          Notes
                        </button>
                      )}
                    </div>
                  ))}
                  {found.map((f) => (
                    <button
                      key={f.id}
                      className="chapter-row"
                      onClick={() => {
                        setSearch(f.name);
                        go("drive");
                        setTimeout(() => {
                          const node = document.getElementById(
                            "drive-" + f.id,
                          ) as HTMLDetailsElement | null;
                          if (node) {
                            node.open = true;
                            node.scrollIntoView();
                          }
                        }, 100);
                      }}
                    >
                      {f.name}
                    </button>
                  ))}
                  {!hits.length && !chapters.length && !found.length && (
                    <p>No results</p>
                  )}
                </>
              )}
            </>
          )}
          {view === "drive" && (
            <section>
              <button className="btn" disabled={syncing} onClick={syncDrive}>
                {syncing ? "Refreshing…" : "Refresh"}
              </button>
              <p>
                {drive.folderName} · {drive.indexed} indexed
              </p>
              {!driveFiles.length && (
                <p>
                  {drive.configured
                    ? "No indexed files"
                    : "Drive not connected"}
                </p>
              )}
              <FileList files={driveFiles} />
            </section>
          )}
          {view === "course" && (
            <section className="panel" aria-label="Chapter list">
              {course.chapters.map((chp) => {
                const m = masteryOf(chp.id);
                return (
                  <button
                    key={chp.id}
                    className="chapter-row"
                    onClick={() => openChapter(course, chp, "class")}
                  >
                    <span>
                      <b>{chp.title}</b>
                      <br />
                      <span className="meta">
                        {m}%
                        {progress[chp.id] ? ` · ${progress[chp.id].due}` : ""}
                      </span>
                    </span>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                );
              })}
              {composer}
            </section>
          )}

          {view === "class" && (
            <section className="chat" aria-label="Classroom">
              {mode === "class" && (
                <>
                  <div className="msg-assistant">
                    {chapter.summary}
                    {chapter.formula && (
                      <div className="formula">{chapter.formula}</div>
                    )}
                    <ul className="clean">
                      {chapter.points.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                    <div className="source">Source: {chapter.source}</div>
                    {(latexFormulas[chapter.id] ?? []).map((f) => (
                      <div key={f.label}>
                        <FormulaBox latex={f.latex} label={f.label} />
                        <ol className="clean">
                          {f.steps.map((st) => (
                            <li key={st}>
                              <MathText text={st} />
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                    {chapter.id === "wc-cash" && <CashBudgetTable />}
                    {(chapter.id === "inv-capm" ||
                      chapter.id === "inv-portfolio") && <RiskReturnChart />}
                    {chapter.id === "cr-7cs" && (
                      <MermaidDiagram
                        title="Loan approval flow"
                        code={
                          "flowchart TD\n A[Loan application] --> B{7Cs check}\n B -->|Pass| C[Credit committee]\n B -->|Fail| D[Reject with reason]\n C --> E[Sanction and documentation]\n E --> F[Disburse and supervise]"
                        }
                      />
                    )}
                  </div>
                  <div className="msg-actions">
                    <button
                      aria-label="Copy"
                      onClick={() =>
                        navigator.clipboard?.writeText(chapter.summary)
                      }
                    >
                      <Copy size={16} aria-hidden />
                    </button>
                    <button
                      aria-label="Explain in chat"
                      onClick={() => {
                        go("home");
                        ask("Explain " + chapter.title);
                      }}
                    >
                      <RotateCcw size={16} aria-hidden />
                    </button>
                  </div>
                  <div className="msg-assistant">{chapter.example}</div>
                </>
              )}
              <div className="row">
                <button
                  className="btn"
                  onClick={() =>
                    setMode(mode === "class" ? "socratic" : "class")
                  }
                >
                  {mode === "class" ? "Socratic" : "Lesson"}
                </button>
                <button className="btn secondary" onClick={openClassroom}>
                  Classroom
                </button>
                <button className="btn secondary" onClick={openTutor}>
                  Tutor
                </button>
              </div>
              {mode === "socratic" && (
                <div className="study-block">
                  <h4>Socratic</h4>
                  <p>
                    {
                      [
                        `First, in your own words: what problem does ${chapter.title} solve?`,
                        `Good. Now which formula or list from this chapter would you use first, and why?`,
                        `Now test it: ${chapter.example} What changes if the key number rises?`,
                        `Final check: explain ${chapter.title} to a friend in two sentences, with one Bangladesh example.`,
                      ][socraticStep]
                    }
                  </p>
                  <div className="row">
                    <button
                      className="btn secondary small"
                      disabled={socraticStep === 0}
                      onClick={() => setSocraticStep(socraticStep - 1)}
                    >
                      Back
                    </button>
                    {socraticStep < 3 ? (
                      <button
                        className="btn small"
                        onClick={() => setSocraticStep(socraticStep + 1)}
                      >
                        Next
                      </button>
                    ) : (
                      <button
                        className="btn small"
                        onClick={() => openChapter(course, chapter, "practice")}
                      >
                        Practice
                      </button>
                    )}
                    <span className="chip">{socraticStep + 1}/4</span>
                  </div>
                </div>
              )}
              {chapter.id === "inv-capm" && (
                <div className="study-block">
                  <h4>CAPM beta</h4>
                  <label htmlFor="beta">Beta: {beta.toFixed(1)}</label>
                  <input
                    id="beta"
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                    value={beta}
                    onChange={(e) => setBeta(Number(e.target.value))}
                  />
                  <p>
                    <b>{(8 + beta * 6).toFixed(1)}%</b>
                  </p>
                </div>
              )}
              {composer}{" "}
              <div className="row">
                <button
                  className="btn"
                  onClick={() => openChapter(course, chapter, "practice")}
                >
                  <ClipboardList size={16} aria-hidden /> Practice
                </button>
                <button
                  className="btn secondary"
                  onClick={() => exportNotes("md")}
                >
                  <Download size={16} aria-hidden /> MD
                </button>
                <button
                  className="btn secondary"
                  onClick={() => exportNotes("pdf")}
                >
                  <Download size={16} aria-hidden /> PDF
                </button>
                <button
                  className="btn secondary"
                  onClick={() => exportNotes("docx")}
                >
                  <Download size={16} aria-hidden /> DOCX
                </button>
              </div>
            </section>
          )}

          {view === "classroom" && (
            <section className="panel" aria-label="Classroom">
              <h3>
                <Presentation size={20} aria-hidden /> Classroom
              </h3>
              <div className="row">
                <span className="chip">{course.code}</span>
                <span className="chip">{chapter.title}</span>
                <button
                  className="btn"
                  onClick={() => generateClassroom()}
                  disabled={classroomBusy}
                >
                  <Sparkles size={16} aria-hidden />{" "}
                  {classroomBusy ? "Generating" : "Generate classroom"}
                </button>
              </div>
              {classroomMeta && (
                <p className="meta" role="status">
                  {classroomMeta}
                </p>
              )}
              {classroomBusy && !classroom && (
                <div className="msg-assistant typing" aria-label="Generating">
                  <i />
                  <i />
                  <i />
                </div>
              )}
              {classroom &&
                classroom.chapterId === chapter.id &&
                (() => {
                  const slide =
                    classroom.slides[
                      Math.min(slideIndex, classroom.slides.length - 1)
                    ];
                  return (
                    <>
                      <div className="slide-stage">
                        <span className="chip">
                          {slideIndex + 1}/{classroom.slides.length}
                        </span>
                        <h4>{slide.title}</h4>
                        <ul className="clean">
                          {slide.bullets.map((b) => (
                            <li key={b}>{b}</li>
                          ))}
                        </ul>
                        <p className="speaker-notes">{slide.speakerNotes}</p>
                      </div>
                      <div className="row slide-nav">
                        <button
                          className="btn secondary small"
                          disabled={slideIndex === 0}
                          onClick={() => setSlideIndex(slideIndex - 1)}
                        >
                          <ChevronLeft size={16} aria-hidden /> Back
                        </button>
                        <button
                          className="btn small"
                          disabled={slideIndex + 1 >= classroom.slides.length}
                          onClick={() => setSlideIndex(slideIndex + 1)}
                        >
                          Next <ChevronRight size={16} aria-hidden />
                        </button>
                        <span className="slide-dots" aria-hidden>
                          {classroom.slides.map((sl, i) => (
                            <i
                              key={sl.id}
                              className={i === slideIndex ? "on" : ""}
                            />
                          ))}
                        </span>
                      </div>
                      <h4>Teacher</h4>
                      <div className="script-list">
                        {classroom.script.map((line, i) => (
                          <p key={i}>
                            <b>{line.speaker}</b>
                            <span>{line.text}</span>
                          </p>
                        ))}
                      </div>
                      <h4>Classmate</h4>
                      {classroom.classmateQuestions.map((q) => (
                        <div
                          className="study-block slide-card"
                          key={q.question}
                        >
                          <p>
                            <b>{q.question}</b>
                          </p>
                          <p>{q.teacherAnswer}</p>
                        </div>
                      ))}
                      <h4>Quiz</h4>
                      {classroom.quiz.map((q) => {
                        const judged = classQuiz[q.index];
                        return (
                          <div className="study-block" key={q.index}>
                            <p>
                              <b>{q.q}</b>
                            </p>
                            {q.options.map((opt, i) => (
                              <button
                                key={opt}
                                className={`option ${judged && judged.picked === i ? (judged.correct ? "correct" : "wrong") : ""}`}
                                disabled={Boolean(judged)}
                                onClick={() => judgeClassQuiz(q.index, i)}
                              >
                                {opt}
                              </button>
                            ))}
                            {judged && (
                              <div
                                className={`feedback ${judged.correct ? "good" : "bad"}`}
                                role="status"
                              >
                                {judged.correct ? (
                                  <CheckCircle2 size={16} aria-hidden />
                                ) : (
                                  <XCircle size={16} aria-hidden />
                                )}{" "}
                                {judged.why} Mastery {judged.mastery}% ·
                                Revision {judged.due}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      <h4>Sources</h4>
                      {classroom.citations.map((c) => (
                        <p
                          className="citation"
                          key={`${c.source}-${c.fileName}`}
                        >
                          <b>{c.fileName}</b>
                          <span>{c.excerpt}</span>
                        </p>
                      ))}
                    </>
                  );
                })()}
              {composer}
            </section>
          )}

          {view === "tutor" && (
            <section className="panel" aria-label="Tutor">
              <h3>
                <MessageCircleQuestion size={20} aria-hidden /> Tutor
              </h3>
              <div className="row">
                <span className="chip">{course.code}</span>
                <span className="chip">{chapter.title}</span>
              </div>
              <div className="row tutor-presets">
                {(
                  [
                    ["Explain simply", `Explain ${chapter.title} simply`],
                    ["Exam format", "Exam answer format"],
                    ["Example", "Give a Bangladesh example"],
                  ] as const
                ).map(([label, q]) => (
                  <button
                    key={label}
                    className="btn secondary small"
                    onClick={() => askTutor(q)}
                    disabled={tutorBusy}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="write pill tutor-composer"><div className="pill-row">
                <input
                  type="text"
                  value={tutorQuestion}
                  placeholder="Ask tutor"
                  aria-label="Ask tutor"
                  onChange={(e) => setTutorQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing)
                      askTutor();
                  }}
                />
                <VoiceInput value={tutorQuestion} onChange={setTutorQuestion} />
                <button
                  className="send-btn"
                  aria-label="Ask tutor"
                  onClick={() => askTutor()}
                  disabled={tutorBusy || !tutorQuestion.trim()}
                >
                  <Send size={20} aria-hidden />
                </button>
              </div></div>
              {tutorBusy && (
                <div className="msg-assistant typing" aria-label="Thinking">
                  <i />
                  <i />
                  <i />
                </div>
              )}
              {tutorReply && (
                <div className="study-block">
                  <p className="meta">
                    {tutorReply.mode === "ai" ? "AI" : "Demo"} ·{" "}
                    {tutorReply.stored ? "Saved to Neon" : "Not saved"}
                  </p>
                  <div className="tutor-answer">{tutorReply.answer}</div>
                  {tutorReply.citations.length > 0 && (
                    <>
                      <h4>Sources</h4>
                      {tutorReply.citations.map((c) => (
                        <p
                          className="citation"
                          key={`${c.source}-${c.fileName}`}
                        >
                          <b>{c.fileName}</b>
                          <span>{c.excerpt}</span>
                        </p>
                      ))}
                    </>
                  )}
                </div>
              )}
              <h4>
                <CalendarClock size={16} aria-hidden /> Revision due
              </h4>
              {revision.length === 0 && <p>No revision due.</p>}
              {revision.map((r) => {
                const hit = allChapters.find(
                  ({ chapter: chp }) => chp.id === r.chapterId,
                );
                return (
                  <button
                    key={r.chapterId}
                    className="chapter-row"
                    disabled={!hit}
                    onClick={() =>
                      hit && openChapter(hit.course, hit.chapter, "practice")
                    }
                  >
                    <span>
                      <b>{r.chapterTitle}</b>
                      <br />
                      <span className="meta">
                        {r.mastery}% · {r.due}
                      </span>
                    </span>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                );
              })}
              <button className="btn secondary small" onClick={loadRevision}>
                <RefreshCw size={16} aria-hidden /> Refresh
              </button>
            </section>
          )}

          {view === "practice" && quiz && (
            <section className="panel" aria-label="Practice">
              <span className="chip">{chapter.title}</span>
              <h3>{quiz.q}</h3>
              {quiz.options.map((opt, i) => (
                <button
                  key={opt}
                  className={`option ${picked !== null && i === quiz.answer ? "correct" : picked === i ? "wrong" : ""}`}
                  onClick={() => answer(i)}
                  disabled={picked !== null}
                >
                  {opt}
                </button>
              ))}
              {picked !== null && (
                <>
                  <div
                    className={`feedback ${picked === quiz.answer ? "good" : "bad"}`}
                    role="status"
                  >
                    {picked === quiz.answer ? (
                      <>
                        <CheckCircle2 size={16} aria-hidden /> Correct.{" "}
                        {quiz.why}
                      </>
                    ) : (
                      <>
                        <XCircle size={16} aria-hidden />{" "}
                        {quiz.options[quiz.answer]}. {quiz.why}
                      </>
                    )}
                  </div>
                  <div className="row">
                    {quizIndex + 1 < chapter.quiz.length ? (
                      <button
                        className="btn"
                        onClick={() => {
                          setQuizIndex(quizIndex + 1);
                          setPicked(null);
                        }}
                      >
                        Next
                      </button>
                    ) : (
                      <button className="btn" onClick={() => setView("memory")}>
                        <Brain size={16} aria-hidden /> Memory
                      </button>
                    )}
                    <button
                      className="btn secondary"
                      onClick={() => {
                        setQuizIndex(0);
                        setPicked(null);
                      }}
                    >
                      <RotateCcw size={16} aria-hidden /> Retry
                    </button>
                  </div>
                </>
              )}
              <p className="meta">
                {masteryOf(chapter.id)}%
                {progress[chapter.id] ? ` · ${progress[chapter.id].due}` : ""}
              </p>
              {composer}
            </section>
          )}

          {view === "memory" && (
            <section className="panel" aria-label="Memory revision">
              <h3>
                <CalendarClock size={20} aria-hidden /> Memory
              </h3>
              {dueToday.length === 0 && weakList.length === 0 && (
                <p>No revision due.</p>
              )}
              {allChapters
                .filter(({ chapter: chp }) => progress[chp.id])
                .map(({ course: c, chapter: chp }) => (
                  <button
                    key={chp.id}
                    className="chapter-row"
                    onClick={() => openChapter(c, chp, "practice")}
                  >
                    <span>
                      <b>{chp.title}</b>
                      <br />
                      <span className="meta">
                        {c.short} · {progress[chp.id].mastery}% ·{" "}
                        {progress[chp.id].due}
                      </span>
                    </span>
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
                <input
                  id="topic"
                  type="text"
                  value={reportTopic}
                  placeholder="Topic"
                  onChange={(e) => {
                    setReportTopic(e.target.value);
                    setReport([]);
                  }}
                />
              </div>
              <button className="btn" onClick={makeReport}>
                <FileText size={16} aria-hidden /> Outline
              </button>
              {report.length > 0 && (
                <ol>
                  {report.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ol>
              )}
              <div className="row">
                <button
                  className="btn secondary"
                  onClick={() => exportNotes("md", report.join("\n\n"))}
                  disabled={!report.length}
                >
                  <Download size={16} aria-hidden /> MD
                </button>
                <button
                  className="btn secondary"
                  onClick={() => exportNotes("pdf", report.join("\n\n"))}
                  disabled={!report.length}
                >
                  <Download size={16} aria-hidden /> PDF
                </button>
                <button
                  className="btn secondary"
                  onClick={() => exportNotes("docx", report.join("\n\n"))}
                  disabled={!report.length}
                >
                  <Download size={16} aria-hidden /> DOCX
                </button>
              </div>
            </section>
          )}
          {view === "sources" && (
            <section className="panel" aria-label="Drive sources">
              <h3>
                <HardDrive size={20} aria-hidden /> Drive
              </h3>
              <div className="chapter-row">
                <span>
                  <b>{drive.folderName}</b>
                  <br />
                  <span className="meta">
                    {drive.connected
                      ? `${drive.indexed} indexed`
                      : "Waiting for sync"}{" "}
                    · Neon{" "}
                    {drive.database === "connected"
                      ? "connected"
                      : "not connected"}
                  </span>
                </span>
                <button
                  className="btn small"
                  onClick={syncDrive}
                  disabled={syncing}
                >
                  <RefreshCw size={16} aria-hidden />{" "}
                  {syncing ? "Loading" : "Refresh"}
                </button>
              </div>

              <FileList files={driveFiles} sourceOn={sourceOn} onToggle={(id,on)=>setSourceOn({...sourceOn,[id]:on})} />
              <h4>
                <FileUp size={16} aria-hidden /> Add file
              </h4>
              <div className="field">
                <label htmlFor="files">Files · 10 MB</label>
                <input
                  id="files"
                  type="file"
                  multiple
                  accept=".pdf,.pptx,.ppt,.docx,.doc,.txt,.md,.xlsx,.xls,.csv,.odt,.odp,.ods,.epub,.zip,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.json,.html,.rtf"
                  onChange={(e) => handleFiles(e.target.files)}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFiles(e.dataTransfer.files);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                />
              </div>
              {uploading && <p role="status">Uploading…</p>}
              {uploads.map((u, i) => (
                <div key={i} className="chapter-row">
                  <span>
                    <b>{u.name}</b>
                    {u.preview && (
                      <label>
                        <input
                          type="checkbox"
                          checked={!!sourceOn["file:" + u.name]}
                          onChange={(e) =>
                            setSourceOn({
                              ...sourceOn,
                              ["file:" + u.name]: e.target.checked,
                            })
                          }
                        />{" "}
                        Use preview in chat
                      </label>
                    )}{" "}
                    <span className="chip">{u.status}</span>
                    <br />
                    <span className="meta">
                      {Math.max(1, Math.round(u.size / 1024))} KB. {u.reason}
                    </span>
                    {u.preview && (
                      <>
                        <br />
                        <span className="meta">
                          {u.preview.slice(0, 240)}...
                        </span>
                      </>
                    )}
                  </span>
                </div>
              ))}
            </section>
          )}

          {view === "settings" && (
            <>
              
              <section className="panel account-card" aria-label="Account"><h3>Account</h3>
                {account?(<><div className="account-row"><span className="account-avatar">{(account.name||account.email).slice(0,1).toUpperCase()}</span><span><b>{account.name||"Study Buddy"}</b><br/><span className="meta">{account.email}</span></span><span className="chip">Logged in</span></div><div className="row"><button className="btn secondary" onClick={authLogout}>Log out</button></div></>):(<>
                {authMode==="signup"&&<div className="field"><label htmlFor="authname">Name</label><input id="authname" autoComplete="name" value={authName} onChange={(e)=>setAuthName(e.target.value)} placeholder="Your name" /></div>}
                <div className="field"><label htmlFor="authemail">Email</label><input id="authemail" type="email" autoComplete="email" value={authEmail} onChange={(e)=>setAuthEmail(e.target.value)} placeholder="you@example.com" /></div>
                <div className="field"><label htmlFor="authpass">Password</label><input id="authpass" type="password" autoComplete={authMode==="signup"?"new-password":"current-password"} value={authPass} onChange={(e)=>setAuthPass(e.target.value)} placeholder="Minimum 8 characters" onKeyDown={(e)=>{if(e.key==="Enter")authSubmit();}} /></div>
                <div className="row"><button className="btn" onClick={authSubmit}>{authMode==="signup"?"Create account":"Log in"}</button><button className="btn secondary" onClick={()=>{setAuthMode(authMode==="login"?"signup":"login");setAuthStatus("");}}>{authMode==="login"?"Create account":"Log in"}</button></div>
                <p className="meta">API settings save in account. Clear data, new phone, login restores.</p></>)}
                {authStatus&&<p className="meta" role="status">{authStatus}</p>}
              </section>
              <section className="panel" aria-label="AI provider settings">
                <h3>AI</h3>
                <div className="chapter-row">
                  <HardDrive size={20} aria-hidden />
                  <span>
                    <b>Drive</b>
                  </span>
                  <span className="chip">
                    {drive.connected ? "Synced" : "Waiting"}
                  </span>
                </div>
                <div className="chapter-row">
                  <Database size={20} aria-hidden />
                  <span>
                    <b>Neon memory</b>
                  </span>
                  <span className="chip">
                    {drive.database === "connected" ? "Connected" : "Local"}
                  </span>
                </div>
                <div className="field"><label id="provider-label">AI Provider</label>
                  <div className="pickerWrap">
                  <button type="button" className="pickerBtn fieldBtn" aria-labelledby="provider-label" aria-haspopup="listbox" aria-expanded={menu==="provider"} onClick={()=>setMenu(menu==="provider"?"":"provider")}><span>{{server:"Server key (Cerebras)",cerebras:"Cerebras",openai:"OpenAI",anthropic:"Anthropic Claude (API key only)",gemini:"Google Gemini",groq:"Groq",openrouter:"OpenRouter",together:"Together AI",mistral:"Mistral",deepseek:"DeepSeek",xai:"xAI Grok",nvidia:"NVIDIA NIM",ollama:"Ollama (local open source)",lmstudio:"LM Studio (local open source)",custom:"Custom OpenAI-compatible",demo:"Demo"}[provider]||provider}</span><ChevronDown size={16} aria-hidden /></button>
                  {menu==="provider"&&(<><button type="button" className="pickerScrim" aria-label="Close provider menu" onClick={()=>setMenu("")} />
                  <div className="pickerMenu" role="listbox" aria-label="AI Provider">
                  {[["server","Server key (Cerebras)"],["cerebras","Cerebras"],["openai","OpenAI"],["anthropic","Anthropic Claude (API key only)"],["gemini","Google Gemini"],["groq","Groq"],["openrouter","OpenRouter"],["together","Together AI"],["mistral","Mistral"],["deepseek","DeepSeek"],["xai","xAI Grok"],["nvidia","NVIDIA NIM"],["ollama","Ollama (local open source)"],["lmstudio","LM Studio (local open source)"],["custom","Custom OpenAI-compatible"],["demo","Demo"]].map(([v,label])=>(<button type="button" key={v} role="option" aria-selected={provider===v} className="pickerRow" onClick={()=>{setProvider(v);const presets:Record<string,[string,string]>={cerebras:["https://api.cerebras.ai/v1","qwen-3.8-27b"],openai:["https://api.openai.com/v1","gpt-6-luna"],anthropic:["https://api.anthropic.com","claude-haiku-5-5"],gemini:["https://generativelanguage.googleapis.com/v1beta","gemini-helium"],groq:["https://api.groq.com/openai/v1","openai/gpt-oss-20b"],openrouter:["https://openrouter.ai/api/v1","openai/gpt-4o-mini"],together:["https://api.together.ai/v1","Qwen/Qwen3.5-9B"],mistral:["https://api.mistral.ai/v1","mistral-small-latest"],deepseek:["https://api.deepseek.com","deepseek-flash"],xai:["https://api.x.ai/v1","grok-4.7"],nvidia:["https://integrate.api.nvidia.com/v1","nvidia/llama-3.1-70b-instruct"],ollama:["http://localhost:11434/v1","llama3.1"],lmstudio:["http://localhost:1234/v1","local-model"],custom:["",""],server:["",""],demo:["",""]};const pr=presets[v];if(pr){setOwnBase(pr[0]);setOwnModel(pr[1]);}setAiStatus("");setMenu("");}}><span>{label}</span>{provider===v&&<Check size={16} aria-hidden />}</button>))}
                  </div></>)}
                  </div></div>
                {provider!=="server"&&provider!=="demo"&&(<>
                  <div className="field"><label htmlFor="ownkey">API Key</label><input id="ownkey" type="password" autoComplete="off" value={ownKey} onChange={(e)=>setOwnKey(e.target.value)} placeholder={account&&accountHasKey?"Saved in account. Paste to change":"Paste API key"} /></div>
                  <div className="field"><label htmlFor="ownbase">Base URL</label><input id="ownbase" value={ownBase} onChange={(e)=>setOwnBase(e.target.value)} /></div>
                  <div className="field"><label id="model-label">Model</label>
                  <div className="pickerWrap">
                  <button type="button" className="pickerBtn fieldBtn" aria-labelledby="model-label" aria-haspopup="listbox" aria-expanded={menu==="model"} onClick={()=>setMenu(menu==="model"?"":"model")}><span>{ownModel||"Choose model"}</span><ChevronDown size={16} aria-hidden /></button>
                  {menu==="model"&&(<><button type="button" className="pickerScrim" aria-label="Close model menu" onClick={()=>setMenu("")} />
                  <div className="pickerMenu" role="listbox" aria-label="Model">
                  {((MODELS[provider]||[]) as string[]).map((m)=>(<button type="button" key={m} role="option" aria-selected={ownModel===m} className="pickerRow" onClick={()=>{setOwnModel(m);setAiStatus("");setMenu("");}}><span>{m}</span>{ownModel===m&&<Check size={16} aria-hidden />}</button>))}
                  <div className="pickerCustom"><input aria-label="Custom model name" placeholder="Custom model name" value={ownModel} onChange={(e)=>setOwnModel(e.target.value)} /></div>
                  </div></>)}
                  </div></div>
                  <button className="btn" onClick={async()=>{setAiStatus("Checking...");try{ if(account&&!ownKey&&accountHasKey){ const r=await fetch("/api/ai/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider,baseUrl:ownBase,model:ownModel})}); const d=await r.json(); setAiStatus(d.ok?"Connected and saved in your account":"Save failed"); return; } const r=await fetch("/api/ai/check",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider,key:ownKey,baseUrl:ownBase,model:ownModel})});const d=await r.json();if(d.ok){ if(account){ const sr=await fetch("/api/ai/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider,key:ownKey,baseUrl:ownBase,model:ownModel})}); const sd=await sr.json(); if(sd.ok){ setAccountHasKey(true); setAiStatus("Connected and saved in your account"); } else setAiStatus("Connected. Account save failed."); } else { localStorage.setItem("sb-ai",JSON.stringify({provider,key:ownKey,baseUrl:ownBase,model:ownModel})); setAiStatus("Connected and saved on this device. Log in to keep it after clear data."); } }else setAiStatus(d.error||"Check failed");}catch{setAiStatus("Check failed. Local providers need your computer running.");}}}>Check, Connect and Save</button>
                </>)}
                {aiStatus&&<p className="meta" role="status">{aiStatus}</p>}
                <p className="meta">{account?"Key encrypted in your account. Clear data safe. Login restores it.":"Log in and key saves encrypted in account. Clear data safe."}</p>
              </section>
              <section className="panel" aria-label="Telegram settings"><h3>Telegram</h3>
                <div className="chapter-row"><Send size={20} aria-hidden /><span><b>{tg.bot?`@${tg.bot}`:"Study Buddy bot"}</b></span><span className="chip">{tg.configured?"Connected":"Not connected"}</span></div>
                <p className="meta">Notes MD, PDF, Word with /notes.</p>
              </section>
            </>
          )}

          {view === "notebook" && (
            <>
              <section>
                <label>
                  My notes
                  <textarea
                    rows={7}
                    value={notes[chapter.id] || ""}
                    onChange={(e) =>
                      setNotes({ ...notes, [chapter.id]: e.target.value })
                    }
                  />
                </label>
                <div className="row">
                  {(["md", "pdf", "docx"] as const).map((f) => (
                    <button
                      className="btn secondary"
                      disabled={!notes[chapter.id]?.trim()}
                      key={f}
                      onClick={() => exportNotes(f, notes[chapter.id])}
                    >
                      {f.toUpperCase()}
                    </button>
                  ))}
                </div>
              </section>{" "}
              <section className="panel" aria-label="Course notebook sources">
                <h3>{course.short}</h3>
                {course.chapters.map((chp) => {
                  const on = sourceOn[chp.id] !== false;
                  return (
                    <div key={chp.id} className="chapter-row">
                      <span>
                        <b>{chp.title}</b>
                        <br />
                        <span className="meta">{chp.source}</span>
                      </span>
                      <button
                        className="btn secondary small"
                        aria-pressed={on}
                        onClick={() =>
                          setSourceOn({ ...sourceOn, [chp.id]: !on })
                        }
                      >
                        {on ? "On" : "Off"}
                      </button>
                    </div>
                  );
                })}
                {driveFiles.length > 0 && (
                  <>
                    <h4>Drive</h4>
                    <FileList files={driveFiles} />
                  </>
                )}
                {uploads.length > 0 && (
                  <>
                    <h4>Files</h4>
                    {uploads.map((u,i)=>(<div key={i} className="file-row"><span className="file-icon"><FileText size={18} aria-hidden /></span><span className="file-main"><b>{u.name}</b><small>{Math.max(1,Math.round(u.size/1024))} KB</small></span><span className={"chip status-"+u.status}>{statusText(u.status)}</span></div>))}
                  </>
                )}
                <div className="row">
                  {[
                    "Summary",
                    "Exam questions",
                    "Formula sheet",
                    "Simple explain",
                    "Audio lesson script",
                  ].map((t) => (
                    <button
                      key={t}
                      className="btn secondary small"
                      onClick={() => setTransform(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {transform && (
                  <div className="study-block slide-card">
                    <h4>{transform}</h4>
                    {transform === "Summary" && <p>{chapter.summary}</p>}
                    {transform === "Exam questions" && (
                      <ol>
                        {chapter.quiz.map((q) => (
                          <li key={q.q}>{q.q}</li>
                        ))}
                        <li>
                          Write short note on {chapter.title} with Bangladesh
                          example.
                        </li>
                      </ol>
                    )}
                    {transform === "Formula sheet" &&
                      (latexFormulas[chapter.id]?.length ? (
                        latexFormulas[chapter.id].map((f) => (
                          <FormulaBox
                            key={f.label}
                            latex={f.latex}
                            label={f.label}
                          />
                        ))
                      ) : (
                        <p>
                          No formula in this chapter. Key list:{" "}
                          {chapter.points.join("; ")}
                        </p>
                      ))}
                    {transform === "Simple explain" && (
                      <p>
                        Simple words: {chapter.summary} Example:{" "}
                        {chapter.example}
                      </p>
                    )}
                    {transform === "Audio lesson script" && (
                      <p>
                        Host: Welcome to Study Buddy. Today {chapter.title}.{" "}
                        {chapter.summary} Remember: {chapter.points[0]}.
                        Example: {chapter.example} Now pause and say it in your
                        own words. Export notes MD below for TTS or podcast use.
                      </p>
                    )}
                    <p className="meta">{chapter.source}</p>
                    <div className="row">
                      <button
                        className="btn secondary small"
                        onClick={() => exportNotes("md")}
                      >
                        <Download size={16} aria-hidden /> MD
                      </button>
                      <button
                        className="btn secondary small"
                        onClick={() => exportNotes("pdf")}
                      >
                        <Download size={16} aria-hidden /> PDF
                      </button>
                      <button
                        className="btn secondary small"
                        onClick={() => exportNotes("docx")}
                      >
                        <Download size={16} aria-hidden /> DOCX
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </main>
        <nav className="bottom-nav" aria-label="Main">
          {([["home","Home",Home],["courses","Courses",BookOpen],["classroom","Classroom",Presentation],["practice","Practice",SquareCheck],["memory","Memory",Brain]] as [View,string,typeof Wallet][]).map(([v,name,I])=>(
            <button key={v} aria-label={name} title={name} aria-current={view===v?"page":undefined} onClick={(e)=>{e.currentTarget.blur();go(v);}}><I size={24} strokeWidth={view===v?2.2:1.9} fill={view===v?"currentColor":"none"} aria-hidden /></button>
          ))}
        </nav>
      </div>
    </div>
  );
}
