"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { renderQuizMathText, renderLatexToHtml } from "@/lib/openmaic/math-text";

/** Renders text with $inline$ and $$block$$ LaTeX via adapted OpenMAIC math-text (MIT, THU-MAIC). */
export function MathText({ text }: { text: string }) {
  const segments = renderQuizMathText(text);
  return (
    <span>
      {segments.map((s, i) =>
        s.type === "math" ? (
          <span key={i} className={s.displayMode ? "math-block" : "math-inline"}
            dangerouslySetInnerHTML={{ __html: s.html }} />
        ) : (
          <span key={i}>{s.value}</span>
        ),
      )}
    </span>
  );
}

export function FormulaBox({ latex, label }: { latex: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const html = renderLatexToHtml(latex, true);
  return (
    <div className="formula-box">
      {label && <div className="formula-label">{label}</div>}
      {html ? <div className="math-block" dangerouslySetInnerHTML={{ __html: html }} />
            : <code>{latex}</code>}
      <button className="btn secondary small" aria-label="Copy formula LaTeX"
        onClick={async () => { try { await navigator.clipboard.writeText(latex); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard blocked */ } }}>
        {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? "Copied" : "Copy LaTeX"}
      </button>
    </div>
  );
}
