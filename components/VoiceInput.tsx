"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, X, Download, Trash2, Languages } from "lucide-react";

/*
 * TinyASR voice input.
 * Engine and models: tinyasr by dkaraush, GPL-3.0-or-later,
 * https://github.com/dkaraush/tinyasr pinned commit below.
 * Worker glue adapted from upstream web/index.html (GPL-3.0-or-later).
 * Nothing downloads until the student taps Download. Audio stays on device.
 */
const PIN = "39021c5372df3d311c9968583c60331e03ab097b";
const BASE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${PIN}`;
const CACHE = "study-buddy-tinyasr-v1";

type Lang = "en" | "bn";
type FileSpec = { url: string; size: number; sha256: string; gz: boolean };
const ENGINE: Record<string, FileSpec> = {
  wasm: { url: `${BASE}/web/tinyasr.wasm`, size: 885977, sha256: "feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7", gz: false },
  wasmRelaxed: { url: `${BASE}/web/tinyasr-relaxed.wasm`, size: 881201, sha256: "02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d", gz: false },
  vad: { url: `${BASE}/models/silero_vad.onnx.gz`, size: 1936861, sha256: "4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13", gz: true },
  para: { url: `${BASE}/models/tinypar.tpar.gz`, size: 714848, sha256: "e8b35212b43fd673de7fd86ced813fe44a2b126132a52b1c394d227e04917f4c", gz: true },
};
const MODELS: Record<Lang, FileSpec & { label: string }> = {
  en: { label: "English", url: `${BASE}/models/en-ru-uk.tzf.gz`, size: 33400935, sha256: "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53", gz: true },
  bn: { label: "Bangla", url: `${BASE}/models/bn.tzf.gz`, size: 35834382, sha256: "acf676cdf33b97072f83224a5af7af105f1a4d86d7e448b6a4afc5d387cba791", gz: true },
};
const mb = (n: number) => (n / 1e6).toFixed(1);

const WORKER_SRC = `
let x=null,MEM=null,S=0,M=0,vad=null,para=null;const models={};
const mem=()=>new Uint8Array(MEM.buffer);
function str(p){if(!p)return null;const m=mem();let e=p;while(m[e])e++;return new TextDecoder().decode(m.slice(p,e));}
function put(b){const p=x.tinyasr_alloc(b.length);mem().set(b,p);return[p,b.length];}
function free(a){x.tinyasr_dealloc(a[0],a[1]);}
function withPcm(a,f){const p=x.tinyasr_alloc(a.length*4);new Float32Array(MEM.buffer,p,a.length).set(a);try{return f(p);}finally{x.tinyasr_dealloc(p,a.length*4);}}
function load(file,buf){if(models[file])return;const a=put(new Uint8Array(buf)),v=put(vad),err=x.tinyasr_alloc(256);
const m=x.tinyasr_load(a[0],a[1],v[0],v[1],err,256);free(a);free(v);const e=str(err);x.tinyasr_dealloc(err,256);
if(!m)throw new Error(e||"could not load model");
if(para){const pb=put(para),pe=x.tinyasr_alloc(256);x.tinyasr_set_para(m,pb[0],pb[1],pe,256);free(pb);x.tinyasr_dealloc(pe,256);}
models[file]=m;}
function create(make,lang){const l=put(new TextEncoder().encode(lang+"\\0")),err=x.tinyasr_alloc(512);mem()[err]=0;
const p=make(l[0],err,512),e=str(err);free(l);x.tinyasr_dealloc(err,512);if(!p)throw new Error(e||"could not start recognition");return p;}
onmessage=async ev=>{const m=ev.data;try{
if(m.type==="init"){vad=new Uint8Array(m.vad);para=m.para?new Uint8Array(m.para):null;
x=new WebAssembly.Instance(new WebAssembly.Module(m.wasm),{env:{now:()=>performance.now()/1000}}).exports;MEM=x.memory;
postMessage({type:"ready"});}
else if(m.type==="model"){load(m.file,m.buf);postMessage({type:"loaded",file:m.file});}
else if(m.type==="start"){if(S){x.tinyasr_session_free(S);S=0;}M=models[m.file];
S=create((l,err,n)=>x.tinyasr_session_new(M,l,x.tinyasr_clock(),1,0,err,n),m.lang);postMessage({type:"started"});}
else if(m.type==="audio"){if(S)postMessage({type:"events",ev:JSON.parse(str(withPcm(m.x,p=>x.tinyasr_session_push(S,p,m.x.length))))});}
else if(m.type==="stop"){if(S){postMessage({type:"events",ev:JSON.parse(str(x.tinyasr_session_finish(S)))});x.tinyasr_session_free(S);S=0;}postMessage({type:"stopped"});}
}catch(err){postMessage({type:"error",text:String(err&&err.message||err)});}};
`;

const WORKLET_SRC = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("sb-voice",P)`;

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function gunzip(buf: ArrayBuffer) {
  const b = new Uint8Array(buf, 0, 2);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

type Status = "closed" | "confirm" | "downloading" | "loading" | "listening" | "error";

export default function VoiceInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [status, setStatus] = useState<Status>("closed");
  const [lang, setLang] = useState<Lang>("en");
  const [progress, setProgress] = useState(0);
  const [downloaded, setDownloaded] = useState<Record<Lang, boolean>>({ en: false, bn: false });
  const [error, setError] = useState("");
  const [transcript, setTranscript] = useState("");
  const workerRef = useRef<Worker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const baseRef = useRef("");
  const wordsRef = useRef<{ committed: string; open: string }>({ committed: "", open: "" });
  const loadedRef = useRef<Set<string>>(new Set());
  const readyRef = useRef(false);
  const fallbackRef = useRef<any>(null);

  const engineSize = ENGINE.wasm.size + ENGINE.vad.size + ENGINE.para.size;

  async function refreshDownloaded() {
    try {
      const cache = await caches.open(CACHE);
      const en = !!(await cache.match(MODELS.en.url));
      const bn = !!(await cache.match(MODELS.bn.url));
      setDownloaded({ en, bn });
    } catch { /* cache unavailable */ }
  }
  useEffect(() => { return () => stopAll(false); }, []);

  function applyTranscript(committed: string, open: string) {
    const text = [committed, open].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    setTranscript(text);
    onChange(baseRef.current ? `${baseRef.current} ${text}`.trim() : text);
  }
  function handleEvents(ev: any[]) {
    for (const e of ev) {
      const words = (e.words || []).map((w: any) => w.text).join(" ");
      if (e.type === "commit") { wordsRef.current.committed = `${wordsRef.current.committed} ${words}`.trim(); wordsRef.current.open = ""; }
      else if (e.type === "replace") { wordsRef.current.committed = words; wordsRef.current.open = ""; }
      else if (e.type === "partial") {
        const tail = (e.tail || []).map((w: any) => w.text).join(" ");
        wordsRef.current.open = [wordsFrom(e.open), tail].filter(Boolean).join(" ");
      }
    }
    applyTranscript(wordsRef.current.committed, wordsRef.current.open);
  }
  const wordsFrom = (ws: any[] = []) => ws.map((w) => w.text).join(" ");

  async function fetchFile(spec: FileSpec, onBytes: (n: number) => void): Promise<ArrayBuffer> {
    try {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(spec.url);
      if (hit) { const buf = await hit.arrayBuffer(); onBytes(buf.byteLength); return buf; }
    } catch { /* no cache */ }
    const r = await fetch(spec.url);
    if (!r.ok || !r.body) throw new Error(`Download failed (${r.status})`);
    const reader = r.body.getReader(); const parts: Uint8Array[] = []; let got = 0;
    for (;;) { const { done, value: chunk } = await reader.read(); if (done) break; parts.push(chunk); got += chunk.length; onBytes(chunk.length); }
    const buf = await new Blob(parts as BlobPart[]).arrayBuffer();
    if ((await sha256(buf)) !== spec.sha256) throw new Error("Download check failed. Try again.");
    try { const cache = await caches.open(CACHE); await cache.put(spec.url, new Response(buf.slice(0))); } catch { /* cache full */ }
    return buf;
  }

  function ensureWorker(): Promise<Worker> {
    if (workerRef.current && readyRef.current) return Promise.resolve(workerRef.current);
    return new Promise(async (resolve, reject) => {
      try {
        let got = 0; const total = engineSize + MODELS[lang].size;
        const tick = (n: number) => { got += n; setProgress(Math.min(100, Math.round((got / total) * 100))); };
        const relaxed = await fetchFile(ENGINE.wasmRelaxed, () => {}).catch(() => null);
        const wasm = relaxed && WebAssembly.validate(relaxed) ? relaxed : await fetchFile(ENGINE.wasm, tick);
        if (relaxed && wasm === relaxed) tick(ENGINE.wasm.size);
        const [vadGz, paraGz] = await Promise.all([fetchFile(ENGINE.vad, tick), fetchFile(ENGINE.para, tick).catch(() => null)]);
        const vad = await gunzip(vadGz); const para = paraGz ? await gunzip(paraGz) : null;
        const w = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" })));
        workerRef.current = w;
        const onMsg = (ev: MessageEvent) => {
          if (ev.data.type === "ready") { readyRef.current = true; w.removeEventListener("message", onMsg); resolve(w); }
          else if (ev.data.type === "error") { w.removeEventListener("message", onMsg); reject(new Error(ev.data.text)); }
        };
        w.addEventListener("message", onMsg);
        w.addEventListener("message", (ev) => {
          if (ev.data.type === "events") handleEvents(ev.data.ev);
          else if (ev.data.type === "error" && readyRef.current) { setError(ev.data.text); setStatus("error"); stopMic(); }
        });
        w.postMessage({ type: "init", wasm, vad, para }, [wasm, vad, ...(para ? [para] : [])] as Transferable[]);
      } catch (e: any) { reject(e); }
    });
  }

  async function start() {
    setError(""); setProgress(0); setStatus("downloading");
    baseRef.current = value.trim(); wordsRef.current = { committed: "", open: "" }; setTranscript("");
    try {
      const worker = await ensureWorker();
      if (!loadedRef.current.has(lang)) {
        let got = engineSize; const total = engineSize + MODELS[lang].size;
        const modelGz = await fetchFile(MODELS[lang], (n) => { got += n; setProgress(Math.min(100, Math.round((got / total) * 100))); });
        setStatus("loading");
        const model = await gunzip(modelGz);
        await new Promise<void>((resolve, reject) => {
          const onMsg = (ev: MessageEvent) => {
            if (ev.data.type === "loaded") { worker.removeEventListener("message", onMsg); resolve(); }
            else if (ev.data.type === "error") { worker.removeEventListener("message", onMsg); reject(new Error(ev.data.text)); }
          };
          worker.addEventListener("message", onMsg);
          worker.postMessage({ type: "model", file: lang, buf: model }, [model]);
        });
        loadedRef.current.add(lang);
      }
      await refreshDownloaded();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      streamRef.current = stream;
      const ctx = new AudioContext(); ctxRef.current = ctx;
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET_SRC], { type: "text/javascript" })));
      const src = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, "sb-voice");
      node.port.onmessage = (ev) => worker.postMessage({ type: "audio", x: ev.data }, [ev.data.buffer]);
      src.connect(node);
      if (ctx.state === "suspended") await ctx.resume();
      worker.postMessage({ type: "start", file: lang, lang });
      setStatus("listening");
    } catch (e: any) {
      stopMic();
      setError(e?.name === "NotAllowedError" ? "Microphone permission denied." : (e?.message || "Voice failed."));
      setStatus("error");
    }
  }

  function stopMic() {
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    ctxRef.current?.close().catch(() => {}); ctxRef.current = null;
    try { fallbackRef.current?.stop(); } catch { /* already stopped */ }
  }
  function stopAll(close = true) {
    if (status === "listening") workerRef.current?.postMessage({ type: "stop" });
    stopMic();
    if (close) setStatus("closed");
  }

  function startFallback() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setError("Browser voice is not available in this browser."); return; }
    setError(""); baseRef.current = value.trim(); wordsRef.current = { committed: "", open: "" };
    const rec = new SR(); fallbackRef.current = rec;
    rec.lang = lang === "bn" ? "bn-BD" : "en-US"; rec.interimResults = true; rec.continuous = true;
    rec.onresult = (ev: any) => {
      let committed = "", open = "";
      for (const r of ev.results) { if (r.isFinal) committed += r[0].transcript; else open += r[0].transcript; }
      applyTranscript(committed.trim(), open.trim());
    };
    rec.onerror = (ev: any) => { setError(`Browser voice failed (${ev.error}).`); setStatus("error"); };
    rec.onend = () => { if (status === "listening") setStatus("confirm"); };
    rec.start(); setStatus("listening");
  }

  async function deleteDownloads() {
    try { await caches.delete(CACHE); } catch { /* ignore */ }
    loadedRef.current.clear(); readyRef.current = false;
    workerRef.current?.terminate(); workerRef.current = null;
    setDownloaded({ en: false, bn: false });
  }

  if (status === "closed") {
    return (
      <button className="composer-icon" aria-label="Voice" onClick={() => { setStatus("confirm"); refreshDownloaded(); }}>
        <Mic size={20} aria-hidden />
      </button>
    );
  }

  return (
    <div className="voice-wrap">
      <button className={`composer-icon ${status === "listening" ? "voice-live" : ""}`} aria-label="Voice"
        onClick={() => (status === "listening" ? stopAll() : setStatus("closed"))}>
        {status === "listening" ? <Square size={20} aria-hidden /> : <Mic size={20} aria-hidden />}
      </button>
      <div className="voice-panel" role="dialog" aria-label="Voice input">
        <div className="voice-head">
          <b>Voice</b>
          <span className="chip">TinyASR</span>
          <div className="spacer" />
          <button className="icon-btn voice-close" aria-label="Close voice" onClick={() => stopAll()}><X size={16} aria-hidden /></button>
        </div>
        <div className="segmented voice-lang" role="tablist" aria-label="Voice language">
          <button role="tab" aria-selected={lang === "en"} disabled={status === "listening" || status === "downloading"} onClick={() => setLang("en")}>English</button>
          <button role="tab" aria-selected={lang === "bn"} disabled={status === "listening" || status === "downloading"} onClick={() => setLang("bn")}>Bangla</button>
        </div>
        {status === "confirm" && (
          <>
            <p className="voice-note">
              {downloaded[lang]
                ? `${MODELS[lang].label} voice is downloaded. Audio stays on this device.`
                : `First use downloads ${mb(engineSize + MODELS[lang].size)} MB (${MODELS[lang].label} model ${mb(MODELS[lang].size)} MB). Audio stays on this device.`}
            </p>
            <button className="btn voice-main" onClick={start}>
              {downloaded[lang] ? <Mic size={16} aria-hidden /> : <Download size={16} aria-hidden />}
              {downloaded[lang] ? "Start speaking" : "Download and speak"}
            </button>
            <button className="btn secondary voice-main" onClick={startFallback}><Languages size={16} aria-hidden /> Browser voice</button>
            {(downloaded.en || downloaded.bn) && (
              <button className="btn secondary voice-main" onClick={deleteDownloads}><Trash2 size={16} aria-hidden /> Delete download</button>
            )}
          </>
        )}
        {(status === "downloading" || status === "loading") && (
          <>
            <p className="voice-note" role="status">{status === "loading" ? "Loading voice model" : `Downloading ${progress}%`}</p>
            <div className="progress" aria-hidden><i style={{ width: `${progress}%` }} /></div>
          </>
        )}
        {status === "listening" && (
          <>
            <p className="voice-note" role="status">Listening. {transcript || "Speak now."}</p>
            <button className="btn voice-main" onClick={() => stopAll()}><Square size={16} aria-hidden /> Stop</button>
          </>
        )}
        {status === "error" && (
          <>
            <p className="voice-note" role="alert">{error}</p>
            <button className="btn voice-main" onClick={start}>Try TinyASR again</button>
            <button className="btn secondary voice-main" onClick={startFallback}><Languages size={16} aria-hidden /> Browser voice</button>
          </>
        )}
      </div>
    </div>
  );
}
