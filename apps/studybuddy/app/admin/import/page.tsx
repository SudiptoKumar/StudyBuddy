"use client";
import { useState } from "react";
import { Upload, Lock, CheckCircle2, AlertCircle } from "lucide-react";

export default function AdminImport() {
  const [secret, setSecret] = useState("");
  const [fileName, setFileName] = useState("");
  const [data, setData] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setError(""); setResult(""); setDone(0);
    if (!f) return;
    setFileName(f.name);
    try {
      const parsed = JSON.parse(await f.text());
      if (!Array.isArray(parsed.files)) throw new Error("files[] missing");
      setData(parsed);
      setTotal(parsed.files.length);
    } catch {
      setData(null); setTotal(0);
      setError("Invalid JSON index");
    }
  }

  async function importAll() {
    if (!data || !secret || busy) return;
    setBusy(true); setError(""); setResult(""); setDone(0);
    let saved = 0;
    try {
      for (let i = 0; i < data.files.length; i += 8) {
        const batch = data.files.slice(i, i + 8);
        const r = await fetch("/api/sources/ingest", {
          method: "POST",
          headers: { "content-type": "application/json", "x-sync-secret": secret },
          body: JSON.stringify({ syncedAt: data.syncedAt || new Date().toISOString(), files: batch }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || `Import failed ${r.status}`);
        saved += j.saved ?? batch.length;
        setDone(Math.min(i + 8, data.files.length));
      }
      setResult(`Indexed ${saved} files`);
      setSecret("");
    } catch (e: any) {
      setError(e.message || "Import failed");
    } finally {
      setBusy(false);
    }
  }

  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: 16 }}>
      <div className="panel" style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img src="/logo.svg" alt="" width={40} height={40} />
          <h1 style={{ margin: 0, fontSize: 22 }}>Drive Import</h1>
        </div>

        <label style={{ display: "grid", gap: 8, fontWeight: 600 }}>
          Index JSON
          <input type="file" accept="application/json,.json" onChange={onFile}
            style={{ minHeight: 44, padding: 10, border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", color: "var(--text)" }} />
        </label>
        {fileName && <div className="chip">{fileName} · {total} files</div>}

        <label style={{ display: "grid", gap: 8, fontWeight: 600 }}>
          Sync secret
          <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)}
            autoComplete="off" placeholder="••••••••"
            style={{ minHeight: 44, padding: "0 12px", border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)", color: "var(--text)" }} />
        </label>

        {(busy || done > 0) && (
          <div>
            <div className="progress"><i style={{ width: `${pct}%` }} /></div>
            <div style={{ marginTop: 8, fontVariantNumeric: "tabular-nums" }}>{done} / {total} · {pct}%</div>
          </div>
        )}

        {result && <div style={{ color: "var(--success)", display: "flex", gap: 8, alignItems: "center", fontWeight: 700 }}><CheckCircle2 size={20} />{result}</div>}
        {error && <div style={{ color: "var(--error)", display: "flex", gap: 8, alignItems: "center", fontWeight: 700 }}><AlertCircle size={20} />{error}</div>}

        <button className="btn" onClick={importAll} disabled={!data || !secret || busy} style={{ opacity: !data || !secret || busy ? 0.55 : 1 }}>
          {busy ? <Lock size={18} /> : <Upload size={18} />}
          {busy ? "Importing" : "Import"}
        </button>
      </div>
    </main>
  );
}
