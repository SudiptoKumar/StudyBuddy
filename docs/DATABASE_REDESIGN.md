# Study Buddy database redesign (upstream-based)

Date: 2026-12-28. Status: schema + migration written, **not applied to any
database** (by task order). Prisma validation NOT VERIFIED (prisma is not a
dependency of `apps/studybuddy` yet); SQL/Prisma consistency was checked by
script (42 tables both sides, no missing FK target, no duplicate Prisma
fields). A live Neon apply + `prisma validate` is the next verification step.

Deliverables:

- `apps/studybuddy/prisma/migrations/20261228_upstream_redesign/migration.sql`
  - additive only: 42 new `sb2_*` tables + 1 view. Legacy `sb_chats`,
    `sb_progress`, `sb_drive_files`, `sb_drive_chunks`, `sb_tokens` are not
    altered or dropped, so current StudyApp/API code keeps working.
- `apps/studybuddy/prisma/schema.prisma` - legacy models kept, `SbProgress` /
  `SbToken` added for the two unmodelled legacy tables, 42 `Sb2*` models
  mirroring the migration.

## Design rules taken from upstream

1. **Owner is the partition key.** OpenMAIC scopes almost every table by
   `owner_id`; the runtime contract partitions learner data by
   `(stageId, learnerKey)` and warns `learnerKey` must be derived from auth,
   never trusted from the client. Study Buddy today has no owner at all
   (`sb_progress` is keyed by chapter only). Every `sb2_*` table therefore
   carries `owner_id` (directly, or via its parent path/session/document),
   and `sb2_sessions.learner_key` is the runtime partition key.
2. **Aggregate JSONB + queryable projection.** Both upstreams keep a versioned
   JSON aggregate (`document_stages.data`, `mastery_paths.state_json`,
   `generation_runs.input/outline`) and project the fields they query into
   columns/tables. We keep that split: `sb2_classrooms.data`,
   `sb2_mastery_paths.state`, `sb2_scenes.data` hold the aggregate;
   modules / knowledge points / progress / scenes are real rows.
3. **Append-only logs with server-assigned seq.** Runtime records,
   agent-session events, generation-run events, turn events and mastery
   events are all `(parent, seq)` append-only. Replay order is `seq`, never
   timestamps. Copied: `sb2_session_events`, `sb2_generation_run_events`,
   `sb2_mastery_events`, `sb2_pbl_events`, `sb2_messages.seq`.
4. **Idempotent commands/submissions.** `generation_run_commands`
   `(run_id, command_id)`, DeepTutor `turn_submissions`
   `client_submission_id` + `request_digest`, one-active-turn and
   one-active-interaction partial unique indexes. Copied, plus
   `sb2_telegram_updates.update_id` for webhook dedupe.
5. **CAS sequences instead of blind overwrites.** `owner_profiles`
   profile/preferences each have a seq checked on update;
   `resource_revisions` is one monotonic seq per owner resource;
   document stage/scene revision counters. Copied:
   `sb2_owner_profiles`, `sb2_resource_revisions`, `sb2_classrooms.rev`,
   `sb2_scenes.rev`, `sb2_outlines.revision`, `sb2_mastery_paths.revision`.
6. **Soft delete + ownership record separate from content.** `stage_meta`
   (owner, is_public, published_at, generation_complete, deleted_at) is the
   only ownership record for a stage. Merged into `sb2_classrooms` columns;
   `deleted_at` on owners/classrooms/sessions/paths/notebooks/entries/
   memory documents/drive files/sources.
7. **Evidence is durable, derived state is recomputable.** DeepTutor keeps
   `mastery_learning_evidence` so retention can be recomputed, voided quiz
   attempts stay for audit but are excluded from mastery, and the review
   queue is derived from `RepetitionState`. Copied: `sb2_learning_evidence`,
   `sb2_quiz_attempts.voided`, and the review queue is the
   `sb2_due_reviews` **view**, not a table.
8. **Inventory is not retrieval.** DeepTutor `knowledge/manifest.py`:
   "how many files / did I upload X" cannot be answered by passage
   similarity, so document inventory is plain facts. `sb2_drive_files` +
   `sb2_sources` are that inventory; chunks are only for retrieval/citation.
9. **Secrets are per-owner ciphertext.** Successor of single-row `sb_tokens`:
   `sb2_owner_secrets (owner_id, provider, encrypted, scopes, expires_at)`.
   No plaintext token column anywhere.

## Upstream evidence

Paths are relative to this repo root. Line counts from the copied tree.

### OpenMAIC (`apps/openmaic`)

| Concept | Evidence file | What was taken |
|---|---|---|
| Stage ownership/visibility | `lib/persistence/stage-meta.ts` (301) | `stage_meta(stage_id PK FK, owner_id, is_public, published_at, generation_complete, deleted_at)`, public-live partial index, legacy-owner adoption pattern |
| Generation runs | `lib/persistence/generation-runs.ts` (173) | `generation_runs` state CHECK (`preparing..ended`), input/outline/agents JSONB, lease + takeovers, media_pending; steps/events/commands child tables |
| Owner profile/preferences | `lib/persistence/owner-profiles.ts` (125) | one row per owner, profile+preferences JSONB, per-part CAS seq, anonymous-to-account rekey (`rekeyOwnerProfile`) |
| Resource revisions | `lib/persistence/resource-revisions.ts` (66) | `(owner_id, resource_type, resource_id, seq)` PK |
| Schema store registry | `lib/persistence/schema-stores.ts` (69) | 25 migration sets in bootstrap order; lazy provisioning; new store must be registered - our equivalent is this doc + one migration folder per change |
| Session-material links | `lib/persistence/session-material-links.ts` (505) | `agent_session_material_links(session_id, material_id)` PK |
| Session turn attributes | `lib/persistence/session-turn-attributes.ts` (72) | per-session attributes JSONB keyed by message seq (folded into `sb2_messages.metadata` / session preferences; no separate table) |
| PBL projects/studies | `lib/persistence/pbl-projects.ts` (91), `lib/persistence/pbl-studies.ts` (180) | studies `(owner, stage, scene)` unique, state/evaluation JSONB, publication checksum in the unique key (v13), events `(study, sequence)`, publication history |
| Owner materials | `lib/persistence/owner-materials.ts` (947) | `owner_material` kind/mime/bytes/sha256/status/extraction JSONB/soft delete, material folders with normalized-name unique |
| Document store | `packages/@openmaic/storage/src/document/pg.ts` (1681) | `document_stages/scenes/outlines` data JSONB, scene_order double, stage/scene revision counters, folders |
| Runtime store + contract | `packages/@openmaic/storage/src/runtime/types.ts` (239), `src/runtime/pg.ts` (720), `docs/runtime-http-contract.md` (97) | `(stageId, learnerKey)` partition, store-stamped `runtimeDslVersion`, server-assigned record seq from 0, compare-and-append `expectedLastSeq`, mergeLearner rekey, kinds `chat`/`quizAttempt` |
| Agent sessions | `packages/@openmaic/storage/src/agent-session/pg.ts` (1997) | sessions (owner, prompt, title, stage, status queued..cancelled, attempt, lease, soft delete), events/entries `(session, seq)`, entry parent chain, owner event counters |
| Session materials | `packages/@openmaic/storage/src/material/pg.ts` (596) | material kinds (`source/extraction/transcript/audio-track/image/web`), extraction status/attempts/lease, derived_from |
| Assets | `packages/@openmaic/storage/src/asset/pg.ts` (1591) | blob/entry/ref split - **not copied**; Study Buddy bytes stay in Drive/object storage, DB keeps inventory + checksum only |

### DeepTutor (`services/deeptutor`)

| Concept | Evidence file | What was taken |
|---|---|---|
| Session store | `deeptutor/services/session/sqlite_store.py` (5039) | `sessions` (compressed_summary, summary_up_to_msg_id, preferences_json), `messages` (role, capability, events/attachments/metadata JSON, parent_message_id), `turns` (fencing_token, state_version, failure_code, retryable, assistant_message_id), `turn_submissions`, `turn_events (turn, seq)` unique, one-active-turn index |
| Session protocol | `deeptutor/services/session/protocol.py` (299) | store-agnostic Session/Turn/Message repositories, `ActiveTurnConflict`, soft/hard delete, submission replay fields |
| Notebook / question bank | `sqlite_store.py` notebook tables; `deeptutor/services/notebook/service.py` (781) | `Notebook`/`NotebookRecord` (type solve/question/research/chat/co_writer/tutorbot/reading/video_learning, summary, user_query, output, kb_name); `notebook_entries` question fields, bookmarked/resolved/score_trend, categories + entry-category link |
| Assessment attempts | `sqlite_store.py` `assessment_attempts` | origin_type/ref, source, assessment_type, result, mastery_path + knowledge_point linkage, `linked_applied` idea (attempt rows link path/KP/session/turn) |
| Mastery storage | `deeptutor/learning/storage.py` (2352) | `mastery_paths(state_json, revision)`, path-sessions, interactions (one active), events by revision, learning evidence `(path, ordinal)`, topic meta, topic sources, reading progress, review strategies |
| Mastery models | `deeptutor/learning/models.py` (853) | KnowledgeType/ErrorType/LearningStage enums, KnowledgePoint (prerequisites, topic_source_ids), LearningModule (pass_threshold, objective), QuizAttempt (voided, independent, assistance_used, completes_question_id), LearningEvidence (quality 0..1), RepetitionState (difficulty/stability/retrievability/desired_retention/lapses), PendingQuestion (server-side expected answer), LearnerProfile, override vs deferred objective, LearningProgress aggregate |
| Scheduler | `deeptutor/learning/scheduler.py` (683); already ported in `apps/studybuddy/lib/deeptutor/scheduler.ts` | interval sequences per knowledge type, desired retention 0.7-0.99 (CHECK constraints), retention recomputed from evidence |
| Knowledge bases | `deeptutor/knowledge/manifest.py` (518), `kb_types.py` (180), `manager.py` (2658) | inventory vs retrieval split, connected-KB pointer kinds (obsidian/linked/subagent/lightrag/ima/weknora/kiwix/marginnote) - generalized into `sb2_sources.kind`; deletion never touches the external resource |
| Memory | `deeptutor/services/memory/store.py` (453), `document.py` (274), `paths.py`, `consolidator/runs.py` (405), `ops.py` | L1 trace events, L2 per-surface + L3 slot markdown docs, entry id anchor `m_...`, footnote refs per entry, consolidation modes update/audit/dedup/merge with undo checkpoints |
| Notes export | `deeptutor/notes/anki_export.py` (184), `blocks.py`, `threads.py` | Anki TSV export with stable card GUIDs; format list extended with `anki` |

### Current Study Buddy (what exists today)

`apps/studybuddy/lib/db.ts` `ensureSchema()` + migration
`20261228_drive_neon_memory`: `sb_chats(id, chapter_id, question, answer)`,
`sb_progress(chapter_id PK, mastery INT 0..100, weak, due_at DATE, attempts)`,
`sb_drive_files`, `sb_drive_chunks(file_id, file_name, chunk_index, content)`
(keyword-searched with ILIKE in `lib/study-engine.ts`, `sb_tokens(id,
encrypted)`. Courses/chapters/quizzes are code constants in `lib/courses.ts`
(6 courses, chapter ids like `wc-cash`), notes export is generated on the fly
(`lib/notes.ts`, `lib/telegram.ts` sendNotesFile), Telegram has no link table
(chat id is used raw). The redesign keeps course/chapter as slug columns
(`course_id`, `chapter_id`) instead of forcing a courses table, because the
catalogue is code-owned today; `sb2_classrooms` is where a generated
classroom for a chapter lives when that feature lands.

## Mapping: upstream concept -> sb2 table(s)

| Concept | Table(s) | Notes |
|---|---|---|
| Owner / profile | `sb2_owners`, `sb2_owner_profiles`, `sb2_owner_secrets`, `sb2_resource_revisions` | kind anonymous/account/legacy/service; claim = `claimed_from_id` + rekey, per owner-profiles/mergeLearner |
| Classroom / stage | `sb2_classrooms`, `sb2_scenes`, `sb2_outlines` | document aggregate + stage_meta columns merged |
| Generation run | `sb2_generation_runs`, `_steps`, `_events`, `_commands` | near 1:1 with OpenMAIC |
| Session / turn / message | `sb2_sessions`, `sb2_turns`, `sb2_messages`, `sb2_session_events`, `sb2_session_sources` | OpenMAIC agent+runtime sessions merged with DeepTutor session/turn/message; event log unifies runtime_records + turn_events |
| Tutor mastery / progress | `sb2_mastery_paths`, `sb2_learning_modules`, `sb2_knowledge_points`, `sb2_mastery_progress`, `sb2_mastery_interactions`, `sb2_mastery_events`, `sb2_reading_progress`, view `sb2_due_reviews` | mastery 0..1 float (legacy 0..100 int stays in `sb_progress`) |
| Quiz attempt / evidence | `sb2_quiz_attempts`, `sb2_learning_evidence` | voided/independent/assistance semantics preserved |
| Memory revision | `sb2_memory_documents`, `sb2_memory_entries`, `sb2_memory_revisions`, `sb2_memory_events` | L1 events, L2/L3 docs, parsed entries with refs, undoable revisions |
| Notebook / source | `sb2_notebooks`, `sb2_notebook_entries`, `sb2_notebook_categories`, `sb2_notebook_entry_categories`, `sb2_sources` | NotebookRecord + question-bank entry merged; sources = TopicSource + connected-KB pointer |
| Drive file / chunk + citation | `sb2_drive_files`, `sb2_drive_chunks`, `sb2_citations` | chunk FTS `content_tsv` GIN replaces ILIKE scan; citation keeps FK + name/excerpt snapshot |
| Notes export | `sb2_notes_exports` | md/pdf/docx/pptx/txt/anki/html, web/telegram/api origin, checksum + expiry |
| Telegram link | `sb2_telegram_links`, `sb2_telegram_updates` | one active link per owner and per telegram user (partial uniques); update dedupe |
| PBL | `sb2_pbl_studies`, `sb2_pbl_events` | roles/commands/evidence/reports/publication-history deferred (below) |

## ER list (parent -> children, delete rule)

- `sb2_owners` -> profiles/secrets/revisions/drive_files/drive_chunks/
  sources/classrooms/generation_runs/sessions/mastery_paths/
  mastery_progress/quiz_attempts/reading_progress/memory_*/notebooks/
  notebook_entries/categories/citations/notes_exports/telegram_links/
  pbl_studies: CASCADE. -> telegram_updates: SET NULL.
  `sb2_owners.claimed_from_id` -> owners: SET NULL.
- `sb2_drive_files` -> drive_chunks CASCADE; -> sources.drive_file_id SET NULL.
- `sb2_drive_chunks` -> citations.chunk_id SET NULL (snapshot survives).
- `sb2_sources` -> session_sources/reading_progress CASCADE;
  citations.source_id SET NULL.
- `sb2_classrooms` -> scenes/outlines/pbl_studies CASCADE;
  generation_runs/sessions/mastery_paths/notes_exports SET NULL.
- `sb2_generation_runs` -> steps/events/commands CASCADE.
- `sb2_sessions` -> turns/messages/session_events/session_sources CASCADE;
  interactions/attempts/evidence/memory_events/notebook_entries SET NULL.
- `sb2_turns` -> messages/attempts/evidence/interactions/notebook_entries
  SET NULL; session_events.turn_id SET NULL;
  `sb2_turns.assistant_message_id` -> messages SET NULL.
- `sb2_messages` -> parent_message_id SET NULL; citations.message_id SET NULL.
- `sb2_mastery_paths` -> modules/knowledge_points/interactions/evidence/
  events CASCADE; attempts/notebook_entries.mastery_path_id SET NULL.
- `sb2_learning_modules (path_id,id)` <- knowledge_points `(path_id,module_id)`
  SET NULL. `sb2_knowledge_points (path_id,id)` <- mastery_progress
  `(path_id,knowledge_point_id)` CASCADE.
- `sb2_quiz_attempts` -> citations.attempt_id SET NULL.
- `sb2_memory_documents` -> entries/revisions CASCADE.
- `sb2_notebooks` -> notebook_entries/notes_exports SET NULL.
- `sb2_notebook_entries`/`sb2_notebook_categories` ->
  notebook_entry_categories CASCADE both sides.
- `sb2_pbl_studies` -> pbl_events CASCADE.

Key indexes: owner+updated list indexes (partial `deleted_at IS NULL`),
due-review `(owner_id, next_review_at)`, weak `(owner_id, chapter_id)`,
one-active-turn, one-active-interaction, public-live classroom,
generation owner-active, chunk FTS GIN, citation by message/session/chunk,
telegram active-link partial uniques, unprocessed telegram updates,
memory backlog `(owner_id, surface, created_at) WHERE processed_at IS NULL`.
53 indexes, 91 CHECK constraints in the migration.

## Migration plan

Phase 0 (this change): schema + migration files only. Nothing runs against
Neon, no app code changes.

Phase 1 (apply, additive): run the migration on Neon (Prisma migrate or
psql). It is idempotent (`IF NOT EXISTS`, guarded backfill) and safe to
re-run. The guarded backfill copies `sb_drive_files`/`sb_drive_chunks` 1:1
under owner `legacy:studybuddy` when the legacy tables exist. Verify:
42 `sb2_*` tables + `sb2_due_reviews` view present, legacy row counts
unchanged, backfilled counts equal legacy counts.

Phase 2 (dual-write in app code, separate worker): new writes go to sb2
(session/turn/message per tutor chat, attempt+evidence+progress per quiz,
citation rows per answer, telegram link on `/start`), legacy tables keep
being written/read as today. Backfill `sb_chats` -> one legacy session per
chapter with user/assistant message pairs, and `sb_progress` -> one mastery
path per chapter with a single knowledge point, mastery/100, due date ->
`next_review_at`. This backfill is deliberately **not** in the SQL: session
grouping and mastery scale are app decisions, and a wrong guess in SQL is
hard to undo. `sb_tokens` -> `sb2_owner_secrets` only after the encryption
key/owner for the existing ciphertext is confirmed; never decrypt in SQL.

Phase 3 (read switch): reads move to sb2 behind a flag; compare counts and
due-review output against `sb_progress` for one revision cycle.

Phase 4 (retire): stop legacy writes, keep `sb_*` read-only for one release,
then drop in a separate migration. Not part of this change.

Optional later: pgvector `embedding vector(1536)` on `sb2_drive_chunks`
(Neon supports the extension; not created here so the migration needs no
extension privilege), asset/blob tables if Study Buddy starts storing bytes,
PBL roles/commands/evidence/reports/publication-history tables when PBL
lands, `agent_owner_session_events` counter table if a live owner event
feed is needed.

## Rollback

Phase 1 rollback is dropping only what this migration added; legacy tables
were never touched:

```sql
DROP VIEW IF EXISTS sb2_due_reviews;
-- drop children before parents, or simply:
DROP TABLE IF EXISTS
  sb2_pbl_events, sb2_pbl_studies, sb2_telegram_updates, sb2_telegram_links,
  sb2_notes_exports, sb2_citations, sb2_notebook_entry_categories,
  sb2_notebook_categories, sb2_notebook_entries, sb2_notebooks,
  sb2_memory_events, sb2_memory_revisions, sb2_memory_entries,
  sb2_memory_documents, sb2_reading_progress, sb2_mastery_events,
  sb2_learning_evidence, sb2_quiz_attempts, sb2_mastery_interactions,
  sb2_mastery_progress, sb2_knowledge_points, sb2_learning_modules,
  sb2_mastery_paths, sb2_session_sources, sb2_session_events, sb2_messages,
  sb2_turns, sb2_sessions, sb2_generation_run_commands,
  sb2_generation_run_events, sb2_generation_run_steps, sb2_generation_runs,
  sb2_outlines, sb2_scenes, sb2_classrooms, sb2_sources, sb2_drive_chunks,
  sb2_drive_files, sb2_resource_revisions, sb2_owner_secrets,
  sb2_owner_profiles, sb2_owners CASCADE;
```

After Phase 2 dual-write starts, rollback = stop writing sb2 and keep
reading legacy; sb2 data written since is exportable but not needed by the
legacy path. After Phase 4 legacy drop, rollback needs the Phase 4 backup;
that is why the drop is its own later migration.

## Future upstream sync

- Upstream schemas evolve as numbered migration sets per store
  (`SchemaMigrationSet` in OpenMAIC, `mastery_schema_migrations` in
  DeepTutor). Mirror that: one dated folder per sync under
  `prisma/migrations/`, never edit `20261228_upstream_redesign` after it is
  applied; record the upstream commit/date synced from in that folder's
  migration header and in this doc.
- On each upstream copy refresh, diff these files first:
  `apps/openmaic/lib/persistence/*.ts`,
  `apps/openmaic/packages/@openmaic/storage/src/**/pg.ts` + `runtime/types.ts`,
  `services/deeptutor/deeptutor/services/session/sqlite_store.py`,
  `deeptutor/learning/{models,storage,scheduler}.py`,
  `deeptutor/services/memory/{store,document,paths}.py`,
  `deeptutor/knowledge/{manifest,kb_types}.py`.
  New upstream tables/columns land as additive sb2 columns/tables; renamed
  upstream concepts get a mapping row here before any rename in sb2.
- Enum values are CHECK constraints copied from upstream (generation state,
  learning stage, knowledge/error type, interaction status, source kind).
  When upstream adds a value, widen the CHECK in a new migration; never
  silently accept unknown values in app code.
- JSONB aggregates (`data`, `state`, `question`, `profile`) carry upstream
  version stamps where upstream has them (`runtime_dsl_version`,
  `revision`/`seq` counters). Readers must fail loud on a future stamp,
  per the runtime contract, instead of downgrading.
- Deferred upstream pieces, add only with the feature: OpenMAIC asset
  blobs/refs, sandbox environments, render jobs, workspace model config,
  plan sign-ins, PBL roles/commands/evidence/reports; DeepTutor reading
  quiz pending/help/rewards, mastery path leases (use
  `sb2_mastery_interactions` + turn fencing first), review strategy
  templates table (binding JSONB on the path is enough until custom
  templates are editable).
