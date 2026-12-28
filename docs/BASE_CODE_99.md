# Study Buddy - base code proof (99%+ upstream base)

This document proves what Study Buddy is built from, how much of the two
upstream codebases is present in this monorepo, and how the pieces are
deployed. Numbers below come from `scripts/verify-copy.mjs`; the saved run
output is in `docs/copy-verification.txt` and `docs/copy-verification.json`.
Re-run any time with `npm run verify-copy`.

## Architecture

- `apps/studybuddy` - the Study Buddy website. Next.js 15, React 19,
  TypeScript. This is the product students open, and the only part deployed
  to Vercel (Vercel root directory: `apps/studybuddy`).
- `apps/openmaic` - the complete upstream OpenMAIC codebase, vendored
  unchanged. It is the reference and source for the AI classroom: lesson
  structure, slide and whiteboard teaching flow, and math rendering. The
  working classroom core is ported into the website (`lib/openmaic`,
  classroom screens and API routes in `apps/studybuddy`).
- `services/deeptutor` - the complete upstream DeepTutor codebase, vendored
  unchanged. It is the reference and source for the personal tutor:
  question answering and memory (spaced repetition) scheduling. The working
  tutor core is ported into the website API (`lib/deeptutor`, chat and
  memory routes in `apps/studybuddy`).
- Neon Postgres - courses, uploaded sources, learner progress and revision
  memory, reached from the website with the Neon serverless driver.
- Google Drive - optional source sync. Course files in a Drive folder are
  ingested as teachable sources.
- TinyASR - on-device speech recognition in the browser for voice
  questions. The model downloads once; audio is not uploaded for
  transcription.
- Telegram - optional companion bot for revision and reminders, served by a
  webhook route in the website.

## Upstream sources and pinned commits

- OpenMAIC - https://github.com/THU-MAIC/OpenMAIC
  - Licence: MIT, Copyright (c) 2026 THU-MAIC (see `apps/openmaic/LICENSE`)
  - Pinned HEAD: `b775deb29de47b321d01d82feba6a8693dc8e7d6`
  - Upstream size at that commit: 5,189 files, 140.20 MiB excluding `.git`
  - Vendored at: `apps/openmaic`
- DeepTutor - https://github.com/HKUDS/DeepTutor
  - Licence: Apache-2.0 (see `services/deeptutor/LICENSE`)
  - Version: v1.7.7
  - Pinned HEAD: `37d9d984683e014a17c01751baf391dbe2933eec`
  - Upstream size at that commit: 6,068 files, 139.28 MiB excluding `.git`
  - Vendored at: `services/deeptutor`

Both copies were rsynced in full, excluding only `.git`, `node_modules`,
`.next` and `__pycache__` (version control metadata and build or cache
output, not source).

## Copy completeness evidence

Measured 2026-12-28 by `scripts/verify-copy.mjs`, comparing each vendored
copy against the pristine upstream checkout, with the same four exclusions
applied to both sides. Every file was SHA-256 hashed on both sides.

OpenMAIC, `apps/openmaic` vs upstream checkout:

- Upstream files: 5,189. Copy files: 5,189. Present: 5,189.
- File-count copy: **100.0000%**
- Upstream size: 147,008,330 bytes (140.20 MiB). Copy size: identical.
- Byte-size copy: **100.0000%**
- SHA-256 identical: 5,189 files, 147,008,330 bytes.
- Identical-hash: **100.0000%** of upstream files and of upstream bytes.
- Missing: 0. Extra: 0. Differing: 0.

DeepTutor, `services/deeptutor` vs upstream checkout:

- Upstream files: 6,068. Copy files: 6,068. Present: 6,068.
- File-count copy: **100.0000%**
- Upstream size: 146,049,486 bytes (139.28 MiB). Copy size: identical.
- Byte-size copy: **100.0000%**
- SHA-256 identical: 6,068 files, 146,049,486 bytes.
- Identical-hash: **100.0000%** of upstream files and of upstream bytes.
- Missing: 0. Extra: 0. Differing: 0.

So the vendored base is not a sample or a partial port: 100% of both
upstream source trees is present in this monorepo, byte for byte. The
Study Buddy website is the integration layer on top of that base.

## Licences

- OpenMAIC code in `apps/openmaic` stays under its MIT licence. The licence
  text and copyright notice are kept in `apps/openmaic/LICENSE`, as MIT
  requires.
- DeepTutor code in `services/deeptutor` stays under the Apache License
  2.0. The licence text is kept in `services/deeptutor/LICENSE`, and
  DeepTutor's own third party notices stay in
  `services/deeptutor/THIRD_PARTY_NOTICES.md`.
- Root `NOTICE` collects the attributions for OpenMAIC, DeepTutor,
  dsh-openmaic, open-notebook and TinyASR.
- Ported core code inside `apps/studybuddy` carries its upstream licence
  obligations with it; see the licence and notice files inside
  `apps/studybuddy`.

## Environment variables (names only)

Values are never committed. Set these on the host (Vercel project settings
for the website, `.env.local` for local development). Names only:

- `AI_API_KEY` - key for the AI model provider used by tutor and classroom
- `AI_BASE_URL` - base URL of the AI model provider API
- `AI_MODEL` - model name to call
- `DATABASE_URL` - Neon Postgres connection string
- `DRIVE_FOLDER_ID` - Google Drive folder used as a course source
- `NEXT_PUBLIC_SITE_URL` - public site URL, for example the live domain
- `SYNC_SECRET` - shared secret guarding source sync endpoints
- `TELEGRAM_BOT_TOKEN` - Telegram bot token for the companion bot
- `TELEGRAM_WEBHOOK_SECRET` - secret verifying Telegram webhook calls

## Deployment, stated honestly

- Live site: https://study-buddy-bba.vercel.app
- Vercel deploys only `apps/studybuddy` (root directory set to
  `apps/studybuddy`). That is the website students use, including the
  ported OpenMAIC classroom core and the ported DeepTutor tutor core in its
  API routes, backed by Neon and Drive.
- `apps/openmaic` is included in full as source. The complete OpenMAIC app
  is a separate Next.js application; it is not what Vercel serves for Study
  Buddy. Running it standalone means deploying it as its own app.
- `services/deeptutor` is included in full as source, including its Python
  service code. The working tutor core is ported to the website API, so
  students get tutor answers from the Vercel site today. The full DeepTutor
  Python service itself needs a VM or Docker host; Vercel does not run a
  long lived Python service, and this document does not claim otherwise.
  To run the full service, use the Docker and compose files already inside
  `services/deeptutor` on a suitable host, then point the website at it.

## Integration endpoints (website API)

All under `apps/studybuddy/app/api`, served by the Vercel site:

- `POST /api/chat` - tutor question answering (DeepTutor core)
- `GET, POST /api/memory` - revision memory and spaced repetition state
- `GET, POST /api/sources` - list and add study sources
- `POST /api/sources/ingest` - ingest a source into teachable material
- `POST /api/upload` - upload course files (PDF, DOCX, text)
- `GET /api/drive/status` - Google Drive sync status
- `POST /api/export` - export lessons and notes as documents
- `POST /api/telegram` - Telegram bot webhook
- `GET /api/health` - health check

Classroom lessons are served by the website pages themselves, using the
ported OpenMAIC classroom core; voice questions are transcribed on device
by TinyASR and then sent as text to `POST /api/chat`.
