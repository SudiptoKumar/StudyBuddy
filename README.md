<div align="center">

<img src="logo.svg" width="128" alt="Study Buddy logo" />

# Study Buddy

**Your course. Your class. Your memory.**

An AI classroom, personal tutor and memory revision companion for BBA and MBA
students, built from real 7th semester Finance and Banking course material.
Study Buddy teaches your chapters like a class, checks your practice like a
tutor, and brings weak topics back before you forget them.

[![Live site](https://img.shields.io/badge/Live-study--buddy--bba.vercel.app-0F766E)](https://study-buddy-bba.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6)](https://www.typescriptlang.org)
[![OpenMAIC](https://img.shields.io/badge/Classroom-OpenMAIC-7FC8BC)](https://github.com/THU-MAIC/OpenMAIC)
[![DeepTutor](https://img.shields.io/badge/Tutor-DeepTutor-0F766E)](https://github.com/HKUDS/DeepTutor)
[![Neon](https://img.shields.io/badge/Database-Neon_Postgres-00E599)](https://neon.tech)

**Live:** https://study-buddy-bba.vercel.app

</div>

## Screenshots

| Phone home | Phone class | Phone tutor |
|---|---|---|
| <img src="apps/studybuddy/public/screenshots/redo-phone-home.png" width="220" alt="Study Buddy phone home" /> | <img src="apps/studybuddy/public/screenshots/redo-phone-classroom.png" width="220" alt="Study Buddy phone class" /> | <img src="apps/studybuddy/public/screenshots/redo-phone-tutor.png" width="220" alt="Study Buddy phone practice" /> |

<img src="apps/studybuddy/public/screenshots/redo-laptop-classroom.png" alt="Study Buddy laptop classroom" />

## Features

- **AI classroom** - chapter by chapter lessons with slides, narration style
  teaching, worked examples and in-class questions, powered by the OpenMAIC
  classroom model vendored in `apps/openmaic`.
- **Personal tutor** - ask anything about your course and get step by step
  answers with formulas rendered properly, powered by the DeepTutor tutor
  model vendored in `services/deeptutor`.
- **Memory revision** - weak topics are scheduled back for review before you
  forget them, using spaced repetition.
- **Real course material** - starts with 6 real 7th semester courses: Working
  Capital Management, Investment Analysis and Portfolio Management,
  Econometrics, Credit and Risk Management in Banking, International Trade
  and Finance, and Management of Banking and Non-Banking Financial Institution.
- **Your own sources** - upload PDF, DOCX and text notes, or sync a Google
  Drive folder, and Study Buddy teaches from your material.
- **Voice input** - speak your question with TinyASR speech recognition that
  runs on your device after a one time model download.
- **Formula library** - course formulas with clean math rendering, ready for
  exam revision.
- **Export** - save lessons and notes as documents for offline reading.
- **Telegram companion** - revise and get reminders from Telegram.
- **Phone first design** - calm teal and cream interface that works on a
  phone and on desktop, in light and dark mode.

## How it works

- **Website (`apps/studybuddy`)** - the Next.js app students actually open.
  It holds the course catalog, the classroom and tutor screens, uploads,
  exports and the API routes. This is the part deployed on Vercel.
- **OpenMAIC classroom (`apps/openmaic`)** - the complete upstream OpenMAIC
  codebase, vendored in full. Study Buddy ports its classroom core (lesson
  structure, slide and whiteboard teaching flow, math rendering) into the
  website so a chapter plays like a real class.
- **DeepTutor tutor (`services/deeptutor`)** - the complete upstream DeepTutor
  codebase, vendored in full. Its working tutor core (question answering,
  memory scheduling) is ported into the website API; the full Python service
  can also run on its own host. See `docs/BASE_CODE_99.md` for the honest
  deployment picture.
- **Neon Postgres** - stores courses, sources, progress and revision memory.
- **Google Drive** - optional sync source for course files, so new notes in
  Drive become teachable material.
- **TinyASR** - on-device speech recognition for voice questions. Audio is
  processed in the browser, not uploaded for transcription.

## Privacy and safety

- Your uploads and progress belong to you. They are stored to teach you, not
  sold or used for advertising.
- Voice recognition runs on your device with TinyASR after the model
  downloads. Your voice audio is not sent to a transcription server.
- Secrets live only in environment variables on the host. No keys are
  committed to this repository.
- AI answers can be wrong. Always check important formulas and exam answers
  against your course book and teacher.

## Tech stack

- Next.js 15 and React 19 with TypeScript for the website
- OpenMAIC (MIT) for the AI classroom model
- DeepTutor (Apache-2.0) for the personal tutor model
- Neon serverless Postgres for data
- Google Drive for optional source sync
- TinyASR for on-device voice input
- KaTeX for math, Mermaid for diagrams, Lucide for icons
- Vercel for hosting the website

## Setup

Requirements: Node.js 20 or newer, and a Neon Postgres database for full
features.

```bash
git clone <this repository>
cd studybuddy
npm install --prefix apps/studybuddy
cp apps/studybuddy/.env.example apps/studybuddy/.env.local
npm run dev
```

Then open the local address printed in the terminal. Fill in the environment
variables named in `docs/BASE_CODE_99.md` (names only there, values stay
private). Without a database and AI keys the site still loads its built in
course material, but tutor answers, uploads and memory need them configured.

Useful root commands:

- `npm run dev` - run the website locally
- `npm run build` - production build of the website
- `npm run start` - serve the production build
- `npm run verify-copy` - prove the vendored OpenMAIC and DeepTutor copies
  are complete and byte identical to upstream

## Project structure

- `apps/studybuddy` - the Study Buddy website (deployed on Vercel)
- `apps/openmaic` - full upstream OpenMAIC source, vendored unchanged
- `services/deeptutor` - full upstream DeepTutor source, vendored unchanged
- `scripts/verify-copy.mjs` - copy completeness and hash proof
- `docs/BASE_CODE_99.md` - architecture, upstream commits, copy evidence,
  licences, environment names and deployment notes
- `docs/copy-verification.txt` - saved output of the copy proof
- `logo.svg` - Study Buddy logo (teal and cream arched lamp)
- `NOTICE` - third party attributions

## Data and credits

Study Buddy is built on generous open source work. Full licence texts stay
with each vendored copy, and attributions are collected in `NOTICE`.

- **OpenMAIC** by THU-MAIC - AI classroom engine, MIT licence.
  https://github.com/THU-MAIC/OpenMAIC
- **DeepTutor** by HKUDS - personal tutor engine, Apache-2.0 licence.
  https://github.com/HKUDS/DeepTutor
- **dsh-openmaic** - OpenMAIC integration reference and ideas.
- **open-notebook** - source notebook and study material ideas.
- **TinyASR** - on-device speech recognition for voice input.

Course structure follows real 7th semester BBA Finance and Banking material
from PSTU. Built in course notes are study aids, not official university
publications.

## Author

Made by **Sudipto Kumar** - BBA Finance and Banking student at PSTU, building
tools that help students learn their real courses.
