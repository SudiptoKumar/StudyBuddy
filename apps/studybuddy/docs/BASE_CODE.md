# Base code proof

Study Buddy is modified from real OpenMAIC and DeepTutor base code, with
licence credit kept. Karn confirmed twice on 2026-12-28 to go ahead
anyway after the execution-risk warning.

## OpenMAIC, MIT, Copyright 2026 THU-MAIC

- Upstream: https://github.com/THU-MAIC/OpenMAIC
- Adapted: `lib/quiz/math-text.ts` to `lib/openmaic/math-text.ts`
- Change: local KaTeX safe options replace `@openmaic/dsl` import.
  Delimiter parsing, standalone math detection and KaTeX rendering logic
  are OpenMAIC code.
- Used in: `components/MathText.tsx`, formula boxes in Class mode.
- Licence: `licenses/OpenMAIC-LICENSE.txt`

## DeepTutor, Apache-2.0, HKUDS

- Upstream: https://github.com/HKUDS/DeepTutor
- Adapted: `deeptutor/learning/scheduler.py` interval sequences,
  type priority, difficulty and retention constants, ported to
  `lib/deeptutor/scheduler.ts` with a browser next-review helper.
- Memory intervals: memory 0/1/3/7/14/30/60 days, concept 3/7/14/30,
  procedure 3/7/14, design 14/28.
- ChatGPT sign-in design follows DeepTutor experimental Codex OAuth:
  each user signs in with their own ChatGPT plan, token private,
  never in this repository. Self-host bridge ports are documented in
  DeepTutor `compose.codex-oauth.yaml` upstream.
- Licence: `licenses/DeepTutor-LICENSE.txt`, third party notices in
  `licenses/DeepTutor-THIRD_PARTY_NOTICES.md`, summary in `NOTICE`.

## Honest scope

Primary app shell, courses, upload, export and Telegram code are Study
Buddy code built for Karn BBA courses. The two adapted modules above are
real upstream base code, not only ideas. Merging both full upstream
codebases into one deploy was not done: OpenMAIC is a full Next.js
classroom platform and DeepTutor is a Python tutor platform, so adapted
modules plus provider design is the maintainable base for Vercel.
