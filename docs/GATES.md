# Study Buddy Redo Gates (sequential, one by one)
1. Database connected health proof - PASS 2026-12-28 live /api/health database:connected
2. Drive ingest 47 files/768 chunks + citation - PENDING indexed:0, needs SYNC_SECRET set in Vercel + ingest run (browser/parent), then /api/sources indexed 47 and chat citation proof
3. OpenMAIC working classroom in website - PASS local build+API+screenshots, live after PR deploy
4. DeepTutor working tutor/memory in website - PASS local, Neon save code-complete, live proof after deploy
5. Existing features regression voice/logo03 teal/courses/LaTeX/notes - build PASS, screenshots looked, Karn phone pending
6. Build/test/screenshots - PASS apps/studybuddy build, copy verify 100%
7. PR/live candidate - PENDING push branch redo-99-copy, Vercel root apps/studybuddy preview, merge only after preview health
8. Karn phone - PENDING
Rollback: main/live untouched until PR merge; revert merge commit or Vercel redeploy previous production. Backup: upstream clones + drive index outside repo.
