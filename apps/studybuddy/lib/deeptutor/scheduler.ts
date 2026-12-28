/**
 * Adapted from DeepTutor deeptutor/learning/scheduler.py
 * Copyright HKUDS / DeepTutor contributors. Apache License 2.0,
 * see licenses/DeepTutor-LICENSE.txt and NOTICE.
 * Modified for Study Buddy 2026-12-28: TypeScript port of the interval
 * sequences, type priority, difficulty and retention constants, plus a
 * small next-review helper for the browser memory screen. The full
 * Python scheduler remains the reference implementation upstream.
 */
export type KnowledgeType = "memory" | "concept" | "procedure" | "design";

export const INTERVAL_SEQUENCES: Record<KnowledgeType, number[]> = {
  memory: [0, 1, 3, 7, 14, 30, 60],
  concept: [3, 7, 14, 30],
  procedure: [3, 7, 14],
  design: [14, 28],
};

export const TYPE_PRIORITY: Record<KnowledgeType, number> = {
  memory: 2, concept: 3, procedure: 4, design: 5,
};

export const TYPE_DIFFICULTY: Record<KnowledgeType, number> = {
  memory: 0.3, concept: 0.4, procedure: 0.5, design: 0.6,
};

export const DEFAULT_DESIRED_RETENTION = 0.9;
export const MIN_DESIRED_RETENTION = 0.7;
export const MAX_DESIRED_RETENTION = 0.99;

/** Course kind to DeepTutor knowledge type. Math chapters are procedure. */
export function knowledgeTypeFor(kind: string): KnowledgeType {
  if (kind === "Math") return "procedure";
  if (kind === "Theory") return "memory";
  return "concept";
}

/** Next review date from mastery, using DeepTutor interval sequences. */
export function nextReviewDate(mastery: number, kind: string, from = new Date()): string {
  const seq = INTERVAL_SEQUENCES[knowledgeTypeFor(kind)];
  const idx = mastery >= 90 ? seq.length - 1
    : mastery >= 75 ? Math.min(3, seq.length - 1)
    : mastery >= 55 ? Math.min(2, seq.length - 1)
    : mastery >= 35 ? Math.min(1, seq.length - 1) : 0;
  const d = new Date(from);
  d.setDate(d.getDate() + Math.max(1, seq[idx]));
  return d.toISOString().slice(0, 10);
}
