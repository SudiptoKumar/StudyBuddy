#!/usr/bin/env node
// Verify that the vendored upstream copies in this monorepo are complete,
// byte-for-byte copies of the pristine upstream checkouts.
//
//   apps/openmaic       vs  ~/workspace/studybuddy-base/openmaic
//   services/deeptutor  vs  ~/workspace/studybuddy-base/deeptutor
//
// Excluded from BOTH sides (same exclusions used for the rsync copy):
//   .git, node_modules, .next, __pycache__
//
// For each pair it reports, against the upstream (base) tree:
//   - file-count copy %   (upstream files present in the copy / upstream files)
//   - byte-size copy %    (bytes of present files / upstream bytes)
//   - identical-hash %    (SHA-256 identical files / upstream files)
// plus missing, extra and differing file lists.
//
// Usage:  node scripts/verify-copy.mjs [--json]
// Output is also saved to docs/copy-verification.txt and
// docs/copy-verification.json. Exit code 0 only if every upstream file
// is present and hash-identical.

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = path.join(homedir(), "workspace", "studybuddy-base");
const EXCLUDED_DIRS = new Set([".git", "node_modules", ".next", "__pycache__"]);

const PAIRS = [
  {
    name: "OpenMAIC",
    upstream: "THU-MAIC/OpenMAIC",
    commit: "b775deb29de47b321d01d82feba6a8693dc8e7d6",
    license: "MIT",
    baseDir: path.join(BASE, "openmaic"),
    copyDir: path.join(ROOT, "apps", "openmaic"),
    copyLabel: "apps/openmaic",
  },
  {
    name: "DeepTutor",
    upstream: "HKUDS/DeepTutor",
    commit: "37d9d984683e014a17c01751baf391dbe2933eec",
    version: "v1.7.7",
    license: "Apache-2.0",
    baseDir: path.join(BASE, "deeptutor"),
    copyDir: path.join(ROOT, "services", "deeptutor"),
    copyLabel: "services/deeptutor",
  },
];

async function walk(dir, prefix = "", out = new Map()) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(abs, rel, out);
    } else if (entry.isFile() || entry.isSymbolicLink()) {
      const info = await stat(abs).catch(() => null);
      if (info?.isFile()) out.set(rel, { abs, size: info.size });
    }
  }
  return out;
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")))
      .on("error", reject);
  });
}

const pct = (part, whole) => (whole === 0 ? 100 : (part / whole) * 100);
const fmtPct = (value) => `${value.toFixed(4)}%`;
const fmtBytes = (bytes) =>
  `${bytes.toLocaleString("en-US")} bytes (${(bytes / 1024 / 1024).toFixed(2)} MiB)`;

async function verifyPair(pair) {
  const [base, copy] = await Promise.all([walk(pair.baseDir), walk(pair.copyDir)]);

  const missing = [];
  const differing = [];
  let identical = 0;
  let presentBytes = 0;
  let identicalBytes = 0;
  let baseBytes = 0;
  let copyBytes = 0;

  for (const file of base.values()) baseBytes += file.size;
  for (const file of copy.values()) copyBytes += file.size;

  for (const [rel, baseFile] of base) {
    const copyFile = copy.get(rel);
    if (!copyFile) {
      missing.push(rel);
      continue;
    }
    presentBytes += baseFile.size;
    if (copyFile.size !== baseFile.size) {
      differing.push(rel);
      continue;
    }
    const [baseHash, copyHash] = await Promise.all([
      sha256(baseFile.abs),
      sha256(copyFile.abs),
    ]);
    if (baseHash === copyHash) {
      identical += 1;
      identicalBytes += baseFile.size;
    } else {
      differing.push(rel);
    }
  }

  const extra = [...copy.keys()].filter((rel) => !base.has(rel));
  const present = base.size - missing.length;

  return {
    name: pair.name,
    upstream: pair.upstream,
    commit: pair.commit,
    ...(pair.version ? { version: pair.version } : {}),
    license: pair.license,
    baseDir: pair.baseDir,
    copyDir: pair.copyLabel,
    excludedDirs: [...EXCLUDED_DIRS],
    upstreamFiles: base.size,
    copyFiles: copy.size,
    presentFiles: present,
    identicalFiles: identical,
    missingFiles: missing,
    extraFiles: extra,
    differingFiles: differing,
    upstreamBytes: baseBytes,
    copyBytes,
    presentBytes,
    identicalBytes,
    fileCountCopyPercent: pct(present, base.size),
    byteSizeCopyPercent: pct(presentBytes, baseBytes),
    identicalHashPercent: pct(identical, base.size),
    identicalHashOfPresentPercent: pct(identical, present),
    identicalBytePercent: pct(identicalBytes, baseBytes),
  };
}

function renderText(results, generatedAt) {
  const lines = [
    "Study Buddy monorepo - upstream copy verification",
    `Generated: ${generatedAt}`,
    `Excluded from both sides: ${[...EXCLUDED_DIRS].join(", ")}`,
    "",
  ];
  for (const r of results) {
    lines.push(
      `== ${r.name} (${r.upstream}${r.version ? ` ${r.version}` : ""}, ${r.license}) ==`,
      `Upstream commit : ${r.commit}`,
      `Base (upstream) : ${r.baseDir}`,
      `Copy (monorepo) : ${r.copyDir}`,
      `Upstream files  : ${r.upstreamFiles.toLocaleString("en-US")}`,
      `Copy files      : ${r.copyFiles.toLocaleString("en-US")}`,
      `Present files   : ${r.presentFiles.toLocaleString("en-US")}  -> file-count copy ${fmtPct(r.fileCountCopyPercent)}`,
      `Upstream size   : ${fmtBytes(r.upstreamBytes)}`,
      `Copy size       : ${fmtBytes(r.copyBytes)}`,
      `Present size    : ${fmtBytes(r.presentBytes)}  -> byte-size copy ${fmtPct(r.byteSizeCopyPercent)}`,
      `Identical SHA-256: ${r.identicalFiles.toLocaleString("en-US")} files (${fmtBytes(r.identicalBytes)})`,
      `  -> identical-hash ${fmtPct(r.identicalHashPercent)} of upstream files, ` +
        `${fmtPct(r.identicalHashOfPresentPercent)} of present files, ` +
        `${fmtPct(r.identicalBytePercent)} of upstream bytes`,
      `Missing files   : ${r.missingFiles.length}`,
      `Extra files     : ${r.extraFiles.length}`,
      `Differing files : ${r.differingFiles.length}`,
    );
    for (const [label, list] of [
      ["missing", r.missingFiles],
      ["extra", r.extraFiles],
      ["differing", r.differingFiles],
    ]) {
      for (const file of list.slice(0, 50)) lines.push(`  ${label}: ${file}`);
      if (list.length > 50) lines.push(`  ${label}: ... and ${list.length - 50} more`);
    }
    lines.push("");
  }
  const allIdentical = results.every(
    (r) => r.missingFiles.length === 0 && r.differingFiles.length === 0,
  );
  lines.push(
    allIdentical
      ? "RESULT: PASS - every upstream file is present and SHA-256 identical in the monorepo copy."
      : "RESULT: FAIL - see missing/differing lists above.",
  );
  return lines.join("\n") + "\n";
}

const results = [];
for (const pair of PAIRS) results.push(await verifyPair(pair));

const generatedAt = new Date().toISOString();
const text = renderText(results, generatedAt);
const docsDir = path.join(ROOT, "docs");
await mkdir(docsDir, { recursive: true });
await writeFile(path.join(docsDir, "copy-verification.txt"), text);
await writeFile(
  path.join(docsDir, "copy-verification.json"),
  JSON.stringify({ generatedAt, results }, null, 2) + "\n",
);

process.stdout.write(
  process.argv.includes("--json")
    ? JSON.stringify({ generatedAt, results }, null, 2) + "\n"
    : text,
);

const ok = results.every(
  (r) => r.missingFiles.length === 0 && r.differingFiles.length === 0,
);
process.exit(ok ? 0 : 1);
