<div align="center">

<img src="public/logo.svg" width="120" alt="Study Buddy logo" />

# Study Buddy

**Your course. Your class. Your memory.**

AI classroom, personal tutor and memory revision for BBA and MBA students, built from real 7th semester Finance and Banking course material.

[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://www.typescriptlang.org)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-black)](https://vercel.com)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FSudiptoKumar%2FStudyBuddy&project-name=study-buddy-bba&repository-name=StudyBuddy)

[Report Issue](https://github.com/SudiptoKumar/StudyBuddy/issues)

</div>

## Screenshots

| Phone Home | Phone Class | Phone Practice |
|---|---|---|
| <img src="public/screenshots/phone-home.png" width="220" alt="Study Buddy phone home" /> | <img src="public/screenshots/phone-class.png" width="220" alt="Study Buddy phone class" /> | <img src="public/screenshots/phone-practice.png" width="220" alt="Study Buddy phone practice" /> |

<img src="public/screenshots/desktop-home.png" alt="Study Buddy desktop home" />

| Phone Classroom | Phone Tutor |
|---|---|
| <img src="public/screenshots/redo-phone-classroom.png" width="220" alt="Study Buddy phone classroom" /> | <img src="public/screenshots/redo-phone-tutor.png" width="220" alt="Study Buddy phone tutor" /> |

<img src="public/screenshots/redo-laptop-classroom.png" alt="Study Buddy laptop classroom" />

<img src="public/screenshots/redo-laptop-tutor.png" alt="Study Buddy laptop tutor" />

<img src="public/screenshots/desktop-upload.png" alt="Study Buddy upload screen" />

<img src="public/screenshots/desktop-formula.png" alt="Study Buddy CAPM LaTeX formula screen" />

<img src="public/screenshots/phone-voice.png" width="220" alt="Study Buddy TinyASR voice download panel on phone" />

<img src="public/screenshots/desktop-voice.png" alt="Study Buddy TinyASR voice panel on desktop" />

## Introduction

Study Buddy teaches your real chapters like a classroom, checks your practice like a tutor, and brings weak topics back before you forget. It starts with 6 real 7th semester courses: Working Capital Management, Investment Analysis and Portfolio Management, Econometrics, Credit and Risk Management in Banking, International Trade and Finance, and Management of Banking and Non-Banking Financial Institution.

## Features

- 6 real courses, 25 chapters, source labelled from course outlines, slides and books
- Class mode: Teacher agent explains, Classmate agent asks discussion questions
- Classroom: Generate classroom builds a full OpenMAIC-style lesson per chapter - teacher script, 6 slides with speaker notes, classmate questions with teacher answers, and quiz - from course material plus Drive chunks indexed in Neon, with file-name citations. Works in demo mode with no AI key; sessions save to Neon `sb_chats` when `DATABASE_URL` is set. API: `POST /api/classroom` with `courseId` and `chapterId`
- Tutor: DeepTutor-style tutor core - ask a Socratic question with citations, quiz answers judged on the server with mastery and DeepTutor scheduler revision dates saved to Neon `sb_progress`, and a revision-due list. API: `POST /api/tutor` with action `ask`, `quiz-judge` or `revision-due`
- Logo: logo03 Teal Cream (`public/logo.svg`, `public/favicon.svg`, `public/logo-dark.svg`), shown in sidebar, header and drawer
- Practice mode: quiz from your chapter, Tutor agent explains the mistake step
- Memory mode: weak topics return after 1, 3, 7, 14 and 30 days
- Report Help: report outline, data plan, presentation structure, viva preparation
- Google Drive default source: Muse syncs 7th Semester folder into Neon index, no extra upload, no Google Cloud Console needed. PDF, PPTX, DOCX, XLSX, TXT, MD, images and more indexed with citations
- Honest upload status per file: ready, needs OCR, needs convert, unsupported with reason
- Notes export: Markdown, PDF and Word DOCX download
- Telegram bot: courses, notes file, quiz, revision and report commands, document upload accepted
- Dark mode, phone friendly, Lucide icons, no emojis in UI
- LaTeX formulas with KaTeX, copy LaTeX button, formula sheet and step-by-step math per chapter
- Tables with CSV download for Excel, risk-return chart, Mermaid flow diagrams, print-friendly notes
- AI provider choice: server API key, student own API key, ChatGPT Codex sign-in personal mode, demo mode
- Built on real base code: OpenMAIC math rendering adapted, DeepTutor memory scheduler ported, credit in NOTICE
- Notebook per course: sources panel with source on/off context control, citations, transformations for summary, exam questions, formula sheet, simple explain and audio lesson script export, idea credit open-notebook by lfnovo (MIT), implemented in Study Buddy stack with no Docker or SurrealDB dependency
- Socratic teach mode, slide lesson card, concept card and interactive CAPM beta widget, idea credit dsh-openmaic (THU-MAIC, MIT), implemented in Study Buddy stack with no DeepSeek Harness or external service dependency
- Demo mode works without any key. Live AI turns on with one server secret
- Voice input: optional TinyASR on-device speech to text, English and Bangla. Nothing downloads on first open; mic tap shows size first (about 37 MB English, 39 MB Bangla including engine), then download is SHA-256 checked and cached in browser. Audio stays on device. Browser voice fallback if TinyASR fails

## How It Works

- Student opens a course and chapter
- Teacher explains summary, formula, key points and Bangladesh example
- Generate classroom turns the chapter into slides, teacher script, classmate questions and quiz
- Student practices quiz questions from that chapter only, or asks the tutor and gets a Socratic answer with citations
- Wrong answer saves the topic as weak with a revision date
- Memory screen brings weak topics back before forgetting
- Drive files are parsed server-side, chunks stored in Neon memory, answers cite file name. Optional add-file attach stays in Sources

## Privacy and Safety

- AI keys and bot token stay on the server, never in browser code or repository
- Student progress is saved in the browser by default
- Voice audio is processed on device by TinyASR and is not uploaded. Browser voice fallback follows the browser provider rules
- Database schema is ready for account memory across devices
- Report Help gives structure and questions, not copy-paste reports
- Every chapter shows its source material label

## Tech Stack

- Next.js 15 and React 19
- TypeScript strict
- Lucide icons
- PostgreSQL Neon ready, Prisma schema included
- OpenAI-compatible AI API, server-side only
- Telegram Bot API webhook
- Vercel hosting

## Setup

- Clone the repository
- Run `npm install`
- Copy `.env.example` names into Vercel Environment Variables or `.env.local`
- Run `npm run dev` for local development
- Run `npm run build` before deploy

Environment variables, names only:

- `AI_API_KEY` turns live AI teacher on
- `AI_BASE_URL` OpenAI-compatible provider base URL
- `AI_MODEL` model name
- `DATABASE_URL` Neon PostgreSQL connection for memory, chats, progress, Drive index
- `DRIVE_FOLDER_ID` default 7th Semester folder
- `SYNC_SECRET` protects Muse Drive index ingest, Vercel only. No Google Cloud Console, no card: Muse syncs Drive through its connected Drive, app reads Neon index
- `TELEGRAM_BOT_TOKEN` from BotFather
- `TELEGRAM_WEBHOOK_SECRET` random secret for webhook check
- `NEXT_PUBLIC_SITE_URL` live website URL

Telegram bot connection:

- Open Telegram, message BotFather, create a bot named Study Buddy
- Add the token as `TELEGRAM_BOT_TOKEN` in Vercel, never in chat or code
- Set webhook to `https://YOUR-DOMAIN/api/telegram` with the secret token header

## Project Structure

- `app/` pages and API routes: chat, classroom, tutor, health, sources, memory, export, upload, telegram, drive status
- `components/StudyApp.tsx` main study interface
- `lib/courses.ts` real course and chapter brain
- `lib/study-engine.ts` classroom generation, tutor answers, Drive citation search, quiz judging and revision due
- `lib/notes.ts` notes generation
- `lib/telegram.ts` Telegram bot logic
- `prisma/schema.prisma` student memory database schema
- `public/` logo variants and screenshots

## Credits

- Classroom agent idea inspired by OpenMAIC by THU-MAIC, MIT License
- Personal tutor and memory idea inspired by DeepTutor by HKUDS, Apache-2.0 License
- Study Buddy code, name, logo and course content structure are original
- Course topics from the author 7th semester Finance and Banking material

## Author

Built by [Sudipto Kumar](https://github.com/SudiptoKumar), BBA Finance and Banking student at PSTU.

## License

MIT. See [LICENSE](LICENSE).

## Base Code and Credits

- OpenMAIC by THU-MAIC, Tsinghua University, MIT License. Adapted file: `lib/openmaic/math-text.ts` from OpenMAIC `lib/quiz/math-text.ts`, local KaTeX safe options. License: `licenses/OpenMAIC-LICENSE.txt`
- DeepTutor by HKUDS, University of Hong Kong, Apache License 2.0. Adapted file: `lib/deeptutor/scheduler.ts`, TypeScript port of DeepTutor `deeptutor/learning/scheduler.py` interval sequences. License: `licenses/DeepTutor-LICENSE.txt`, notices in `NOTICE`
- ChatGPT sign-in route follows DeepTutor experimental Codex OAuth design. Each user signs in with their own ChatGPT plan. Claude.ai login in third-party apps is not permitted by Anthropic, so Claude uses API key only
- Full proof list: `docs/BASE_CODE.md`
- tinyasr by dkaraush, GNU GPL v3.0 or later. Optional voice engine and English/Bengali models load in browser from pinned upstream commit `39021c5372df3d311c9968583c60331e03ab097b` after student tap, SHA-256 checked, no model committed here. Worker glue adapted from upstream `web/index.html`. License: `licenses/TinyASR-GPL-3.0.txt`, source: https://github.com/dkaraush/tinyasr

## Drive sync, no console
Muse has Drive connected. Muse runs `node scripts/sync-drive-to-neon.mjs` to index the 7th Semester folder into Neon. Study Buddy reads the Neon index by default, answers cite file name, no extra upload, no Google Cloud Console, no card. Neon free project `StudyBuddy` in Karn's existing Neon account, Singapore region, `DATABASE_URL` and `SYNC_SECRET` in Vercel only.

Neon project StudyBuddy, Singapore, database studybuddy. DATABASE_URL in Vercel Production.
