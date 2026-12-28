"use client";
import { useEffect, useRef } from "react";
import { Download } from "lucide-react";
import { cashBudget } from "@/lib/formulas";

export function CashBudgetTable() {
  function downloadCsv() {
    const csv = [cashBudget.head, ...cashBudget.rows].map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "cash-budget.csv"; a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="study-block">
      <h4>{cashBudget.title}</h4>
      <div className="table-wrap">
        <table className="study-table">
          <thead><tr>{cashBudget.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{cashBudget.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <button className="btn secondary small" onClick={downloadCsv}><Download size={16} aria-hidden /> Download table CSV for Excel</button>
    </div>
  );
}

export function RiskReturnChart() {
  const pts = [[40, 150, "T-bill"], [110, 110, "Bond fund"], [180, 78, "Balanced"], [255, 42, "Equity fund"]] as const;
  return (
    <div className="study-block">
      <h4>Risk and return chart</h4>
      <svg viewBox="0 0 320 200" role="img" aria-label="Chart showing higher risk assets with higher expected return" className="chart">
        <line x1="35" y1="170" x2="300" y2="170" stroke="currentColor" />
        <line x1="35" y1="170" x2="35" y2="20" stroke="currentColor" />
        <polyline points={pts.map((p) => `${p[0]},${p[1]}`).join(" ")} fill="none" stroke="#0f766e" strokeWidth="3" />
        {pts.map(([x, y, label]) => (
          <g key={label}><circle cx={x} cy={y} r="6" fill="#f59e0b" /><text x={x - 18} y={y - 12} fontSize="11" fill="currentColor">{label}</text></g>
        ))}
        <text x="190" y="192" fontSize="11" fill="currentColor">Risk (sigma)</text>
        <text x="2" y="18" fontSize="11" fill="currentColor">Return</text>
      </svg>
      <p className="meta">Higher expected return normally needs higher risk. CAPM prices only systematic risk, beta.</p>
    </div>
  );
}

export function MermaidDiagram({ code, title }: { code: string; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    import("mermaid").then(async (m) => {
      m.default.initialize({ startOnLoad: false, theme: "neutral", securityLevel: "strict" });
      try {
        const { svg } = await m.default.render(`mmd-${Math.random().toString(36).slice(2)}`, code);
        if (alive && ref.current) ref.current.innerHTML = svg;
      } catch { if (ref.current) ref.current.textContent = code; }
    });
    return () => { alive = false; };
  }, [code]);
  return <div className="study-block"><h4>{title}</h4><div ref={ref} className="mermaid-box" aria-label={title} /></div>;
}
