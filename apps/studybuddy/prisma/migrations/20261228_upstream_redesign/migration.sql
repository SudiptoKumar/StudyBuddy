-- Study Buddy upstream redesign (2026-12-28). Additive only.
-- New tables use the sb2_ prefix. Legacy sb_chats / sb_progress /
-- sb_drive_files / sb_drive_chunks / sb_tokens are NOT altered or dropped,
-- so the current StudyApp/API code keeps working unchanged.
-- Design + evidence: docs/DATABASE_REDESIGN.md (repo root).
-- Rollback: drop the sb2_* tables/view in reverse order (see that doc).
-- No extension is required. pgvector embeddings are a later optional step.

-- ---------------------------------------------------------------- owners
CREATE TABLE IF NOT EXISTS sb2_owners (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'anonymous'
    CHECK (kind IN ('anonymous','account','legacy','service')),
  email TEXT,
  display_name TEXT,
  claimed_from_id TEXT REFERENCES sb2_owners(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS sb2_owners_email_lower_key
  ON sb2_owners (lower(email)) WHERE email IS NOT NULL AND deleted_at IS NULL;

-- OpenMAIC owner_profiles: profile/preferences JSONB, each with its own
-- CAS sequence (expectedSeq compare-and-swap on update).
CREATE TABLE IF NOT EXISTS sb2_owner_profiles (
  owner_id TEXT PRIMARY KEY REFERENCES sb2_owners(id) ON DELETE CASCADE,
  profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  profile_seq BIGINT NOT NULL DEFAULT 0 CHECK (profile_seq >= 0),
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  preferences_seq BIGINT NOT NULL DEFAULT 0 CHECK (preferences_seq >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Per-owner encrypted secrets (successor of the single-row sb_tokens).
-- Ciphertext only; never store a plaintext token here.
CREATE TABLE IF NOT EXISTS sb2_owner_secrets (
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  encrypted TEXT NOT NULL,
  scopes JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, provider)
);

-- OpenMAIC resource_revisions: one monotonic seq per owner resource.
CREATE TABLE IF NOT EXISTS sb2_resource_revisions (
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  seq BIGINT NOT NULL CHECK (seq >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, resource_type, resource_id)
);

-- ------------------------------------------------- drive files and chunks
-- OpenMAIC owner_material + DeepTutor KbDocument inventory, Drive-shaped.
CREATE TABLE IF NOT EXISTS sb2_drive_files (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  drive_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT,
  size BIGINT CHECK (size IS NULL OR size >= 0),
  folder TEXT,
  folder_id TEXT,
  modified_at TIMESTAMPTZ,
  sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','ready','extracting','failed','deleted')),
  extraction_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (extraction_status IN ('pending','running','done','failed','skipped')),
  extraction JSONB NOT NULL DEFAULT '{}'::jsonb,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (owner_id, drive_id)
);
CREATE INDEX IF NOT EXISTS sb2_drive_files_owner_status_idx
  ON sb2_drive_files (owner_id, status, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_drive_files_owner_folder_idx
  ON sb2_drive_files (owner_id, folder);

CREATE TABLE IF NOT EXISTS sb2_drive_chunks (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL REFERENCES sb2_drive_files(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  content TEXT NOT NULL,
  char_start INTEGER CHECK (char_start IS NULL OR char_start >= 0),
  char_end INTEGER CHECK (char_end IS NULL OR char_end >= 0),
  page INTEGER CHECK (page IS NULL OR page >= 1),
  locator TEXT,
  token_count INTEGER CHECK (token_count IS NULL OR token_count >= 0),
  content_tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (file_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS sb2_drive_chunks_owner_idx ON sb2_drive_chunks (owner_id);
CREATE INDEX IF NOT EXISTS sb2_drive_chunks_tsv_idx
  ON sb2_drive_chunks USING GIN (content_tsv);

-- Unified source pointer: DeepTutor TopicSource kinds + OpenMAIC materials
-- + DeepTutor connected-KB kinds (kb_types.py). Content stays at the source;
-- this row is the inventory/provenance record retrieval cannot answer.
CREATE TABLE IF NOT EXISTS sb2_sources (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (
    'goal','book','notebook','knowledge_base','file','drive_file','chat',
    'question_bank','cowriter','partner_group','upload','web')),
  external_id TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  available BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'ready',
  drive_file_id TEXT REFERENCES sb2_drive_files(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS sb2_sources_owner_kind_external_key
  ON sb2_sources (owner_id, kind, external_id)
  WHERE external_id <> '' AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_sources_owner_kind_idx
  ON sb2_sources (owner_id, kind, position) WHERE deleted_at IS NULL;

-- ------------------------------------------- classroom / stage (OpenMAIC)
-- document_stages + stage_meta merged: document aggregate in data JSONB,
-- ownership/visibility as real columns (stage_meta is the ownership record).
CREATE TABLE IF NOT EXISTS sb2_classrooms (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  course_id TEXT,
  chapter_id TEXT,
  kind TEXT NOT NULL DEFAULT 'classroom'
    CHECK (kind IN ('classroom','course','chapter','pbl')),
  name TEXT NOT NULL,
  description TEXT,
  folder_id TEXT,
  is_public BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  generation_complete BOOLEAN NOT NULL DEFAULT false,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  rev BIGINT NOT NULL DEFAULT 0 CHECK (rev >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_classrooms_owner_idx
  ON sb2_classrooms (owner_id, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_classrooms_course_chapter_idx
  ON sb2_classrooms (course_id, chapter_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_classrooms_public_live_idx
  ON sb2_classrooms (id) WHERE is_public AND deleted_at IS NULL;

-- document_scenes + document_scene_revision.
CREATE TABLE IF NOT EXISTS sb2_scenes (
  classroom_id TEXT NOT NULL REFERENCES sb2_classrooms(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  scene_order DOUBLE PRECISION NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'slide',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  rev BIGINT NOT NULL DEFAULT 0 CHECK (rev >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (classroom_id, id)
);
CREATE INDEX IF NOT EXISTS sb2_scenes_order_idx
  ON sb2_scenes (classroom_id, scene_order);

-- document_outlines.
CREATE TABLE IF NOT EXISTS sb2_outlines (
  classroom_id TEXT PRIMARY KEY REFERENCES sb2_classrooms(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------ generation runs (OpenMAIC)
CREATE TABLE IF NOT EXISTS sb2_generation_runs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  classroom_id TEXT REFERENCES sb2_classrooms(id) ON DELETE SET NULL,
  course_id TEXT,
  chapter_id TEXT,
  input JSONB NOT NULL DEFAULT '{}'::jsonb,
  state TEXT NOT NULL DEFAULT 'preparing' CHECK (state IN (
    'preparing','outlining','awaiting_outline_confirmation','generating',
    'paused','completed','ended')),
  step TEXT,
  outline JSONB,
  outline_revision INTEGER NOT NULL DEFAULT 0 CHECK (outline_revision >= 0),
  agents JSONB,
  scenes_total INTEGER NOT NULL DEFAULT 0 CHECK (scenes_total >= 0),
  scenes_completed INTEGER NOT NULL DEFAULT 0 CHECK (scenes_completed >= 0),
  error JSONB,
  seq BIGINT NOT NULL DEFAULT 0 CHECK (seq >= 0),
  media_pending BOOLEAN NOT NULL DEFAULT false,
  media_summary JSONB,
  narration_unvoiced INTEGER NOT NULL DEFAULT 0 CHECK (narration_unvoiced >= 0),
  lease_worker_id TEXT,
  lease_heartbeat_at BIGINT,
  lease_generation INTEGER NOT NULL DEFAULT 0 CHECK (lease_generation >= 0),
  takeovers INTEGER NOT NULL DEFAULT 0 CHECK (takeovers >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sb2_generation_runs_owner_active_idx
  ON sb2_generation_runs (owner_id, created_at)
  WHERE state NOT IN ('completed','ended');
CREATE INDEX IF NOT EXISTS sb2_generation_runs_classroom_idx
  ON sb2_generation_runs (classroom_id)
  WHERE state NOT IN ('completed','ended') OR media_pending;

CREATE TABLE IF NOT EXISTS sb2_generation_run_steps (
  run_id TEXT NOT NULL REFERENCES sb2_generation_runs(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  output JSONB NOT NULL DEFAULT '{}'::jsonb,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, step_id)
);

CREATE TABLE IF NOT EXISTS sb2_generation_run_events (
  run_id TEXT NOT NULL REFERENCES sb2_generation_runs(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL CHECK (seq >= 0),
  ts BIGINT NOT NULL,
  type TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (run_id, seq)
);

-- Idempotent commands: replaying command_id returns the stored result.
CREATE TABLE IF NOT EXISTS sb2_generation_run_commands (
  run_id TEXT NOT NULL REFERENCES sb2_generation_runs(id) ON DELETE CASCADE,
  command_id TEXT NOT NULL,
  type TEXT NOT NULL,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, command_id)
);

-- ------------------------------ sessions / turns / messages (both upstream)
-- OpenMAIC agent_sessions + runtime_sessions (stage, learnerKey partition,
-- store-stamped runtimeDslVersion) merged with DeepTutor sessions
-- (compressed_summary, summary_up_to_msg_id, preferences_json, soft delete).
CREATE TABLE IF NOT EXISTS sb2_sessions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  learner_key TEXT NOT NULL,
  classroom_id TEXT REFERENCES sb2_classrooms(id) ON DELETE SET NULL,
  course_id TEXT,
  chapter_id TEXT,
  kind TEXT NOT NULL DEFAULT 'chat' CHECK (kind IN (
    'chat','classroom','tutor','mastery','pbl','telegram','reading')),
  capability TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT 'New conversation',
  prompt TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN (
    'queued','running','active','paused','succeeded','failed','cancelled')),
  attempt INTEGER NOT NULL DEFAULT 0 CHECK (attempt >= 0),
  error TEXT,
  compressed_summary TEXT NOT NULL DEFAULT '',
  summary_up_to_seq INTEGER NOT NULL DEFAULT 0 CHECK (summary_up_to_seq >= 0),
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  runtime_dsl_version TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_sessions_owner_updated_idx
  ON sb2_sessions (owner_id, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_sessions_partition_idx
  ON sb2_sessions (classroom_id, learner_key, created_at);
CREATE INDEX IF NOT EXISTS sb2_sessions_chapter_idx
  ON sb2_sessions (owner_id, chapter_id, updated_at DESC) WHERE deleted_at IS NULL;

-- DeepTutor turns + turn_submissions (idempotent client submission,
-- fencing token, one active turn per session).
CREATE TABLE IF NOT EXISTS sb2_turns (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sb2_sessions(id) ON DELETE CASCADE,
  capability TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN (
    'running','completed','failed','cancelled','interrupted')),
  error TEXT NOT NULL DEFAULT '',
  failure_code TEXT NOT NULL DEFAULT '',
  retryable BOOLEAN NOT NULL DEFAULT false,
  lease_owner_id TEXT NOT NULL DEFAULT '',
  fencing_token BIGINT NOT NULL DEFAULT 0 CHECK (fencing_token >= 0),
  state_version INTEGER NOT NULL DEFAULT 1 CHECK (state_version >= 1),
  assistant_message_id TEXT,
  client_submission_id TEXT UNIQUE,
  request_digest TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_turns_session_updated_idx
  ON sb2_turns (session_id, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS sb2_turns_one_active_session_idx
  ON sb2_turns (session_id) WHERE status = 'running';

-- DeepTutor messages + OpenMAIC agent_session_entries (parent chain).
-- seq is server-assigned per session (runtime contract), replay order key.
CREATE TABLE IF NOT EXISTS sb2_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sb2_sessions(id) ON DELETE CASCADE,
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  seq INTEGER NOT NULL CHECK (seq >= 0),
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system','tool')),
  content TEXT NOT NULL DEFAULT '',
  capability TEXT NOT NULL DEFAULT '',
  scene_id TEXT,
  parent_message_id TEXT REFERENCES sb2_messages(id) ON DELETE SET NULL,
  events JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, seq)
);
CREATE INDEX IF NOT EXISTS sb2_messages_session_created_idx
  ON sb2_messages (session_id, created_at);
CREATE INDEX IF NOT EXISTS sb2_messages_turn_idx ON sb2_messages (turn_id);

-- Close the turn -> assistant message FK now that messages exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'sb2_turns_assistant_message_fk') THEN
    ALTER TABLE sb2_turns
      ADD CONSTRAINT sb2_turns_assistant_message_fk
      FOREIGN KEY (assistant_message_id) REFERENCES sb2_messages(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Append-only event/record log: OpenMAIC runtime_records +
-- agent_session_events, DeepTutor turn_events. seq is the replay key.
CREATE TABLE IF NOT EXISTS sb2_session_events (
  session_id TEXT NOT NULL REFERENCES sb2_sessions(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL CHECK (seq >= 0),
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  type TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT '',
  scene_id TEXT,
  content TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, seq)
);
CREATE INDEX IF NOT EXISTS sb2_session_events_turn_idx
  ON sb2_session_events (turn_id, seq);

-- OpenMAIC agent_session_material_links.
CREATE TABLE IF NOT EXISTS sb2_session_sources (
  session_id TEXT NOT NULL REFERENCES sb2_sessions(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sb2_sources(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, source_id)
);
CREATE INDEX IF NOT EXISTS sb2_session_sources_source_idx
  ON sb2_session_sources (source_id);

-- --------------------------------------- tutor mastery (DeepTutor learning)
-- mastery_paths (state_json aggregate + revision) + mastery_topic_meta +
-- LearningProgress header fields. state keeps the full aggregate snapshot;
-- modules / knowledge points / progress below are its queryable projection.
CREATE TABLE IF NOT EXISTS sb2_mastery_paths (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  classroom_id TEXT REFERENCES sb2_classrooms(id) ON DELETE SET NULL,
  course_id TEXT,
  chapter_id TEXT,
  name TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','archived','completed')),
  current_stage TEXT NOT NULL DEFAULT 'diagnostic' CHECK (current_stage IN (
    'diagnostic','explain','feynman_check','practice','error_diagnosis',
    'review','completed')),
  current_module_id TEXT NOT NULL DEFAULT '',
  current_kp_index INTEGER NOT NULL DEFAULT 0 CHECK (current_kp_index >= 0),
  learner_profile JSONB,
  desired_retention DOUBLE PRECISION NOT NULL DEFAULT 0.9
    CHECK (desired_retention >= 0.7 AND desired_retention <= 0.99),
  review_strategy JSONB,
  source_grounded BOOLEAN NOT NULL DEFAULT false,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_mastery_paths_owner_idx
  ON sb2_mastery_paths (owner_id, status, updated_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_mastery_paths_chapter_idx
  ON sb2_mastery_paths (owner_id, course_id, chapter_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS sb2_learning_modules (
  path_id TEXT NOT NULL REFERENCES sb2_mastery_paths(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  ord INTEGER NOT NULL DEFAULT 0,
  pass_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.7
    CHECK (pass_threshold >= 0 AND pass_threshold <= 1),
  objective TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (path_id, id)
);

CREATE TABLE IF NOT EXISTS sb2_knowledge_points (
  path_id TEXT NOT NULL REFERENCES sb2_mastery_paths(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  module_id TEXT,
  name TEXT NOT NULL,
  knowledge_type TEXT NOT NULL DEFAULT 'concept'
    CHECK (knowledge_type IN ('memory','concept','procedure','design')),
  prerequisite_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  topic_source_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_visual_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
  ord INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (path_id, id),
  FOREIGN KEY (path_id, module_id)
    REFERENCES sb2_learning_modules(path_id, id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS sb2_knowledge_points_module_idx
  ON sb2_knowledge_points (path_id, module_id, ord);

-- Per-objective progress: mastery_levels + RepetitionState (scheduler.py)
-- + learner override / deferred objective. Successor of sb_progress
-- (mastery stored 0..1 here; legacy sb_progress is 0..100 int).
CREATE TABLE IF NOT EXISTS sb2_mastery_progress (
  path_id TEXT NOT NULL,
  knowledge_point_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  course_id TEXT,
  chapter_id TEXT,
  mastery DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (mastery >= 0 AND mastery <= 1),
  qualitative_mastery BOOLEAN NOT NULL DEFAULT false,
  weak BOOLEAN NOT NULL DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  interval_index INTEGER NOT NULL DEFAULT 0 CHECK (interval_index >= 0),
  consecutive_correct INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_correct >= 0),
  consecutive_wrong INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_wrong >= 0),
  difficulty DOUBLE PRECISION NOT NULL DEFAULT 0.3
    CHECK (difficulty >= 0 AND difficulty <= 1),
  stability DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (stability >= 0),
  retrievability DOUBLE PRECISION NOT NULL DEFAULT 1
    CHECK (retrievability >= 0 AND retrievability <= 1),
  desired_retention DOUBLE PRECISION NOT NULL DEFAULT 0.9
    CHECK (desired_retention >= 0.7 AND desired_retention <= 0.99),
  review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
  lapse_count INTEGER NOT NULL DEFAULT 0 CHECK (lapse_count >= 0),
  scheduled_round INTEGER,
  next_review_at TIMESTAMPTZ,
  last_review_at TIMESTAMPTZ,
  last_scheduled_at TIMESTAMPTZ,
  scheduled_after_failure BOOLEAN NOT NULL DEFAULT false,
  override_note TEXT,
  override_at TIMESTAMPTZ,
  deferred_note TEXT,
  deferred_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (path_id, knowledge_point_id),
  FOREIGN KEY (path_id, knowledge_point_id)
    REFERENCES sb2_knowledge_points(path_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS sb2_mastery_progress_due_idx
  ON sb2_mastery_progress (owner_id, next_review_at)
  WHERE next_review_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS sb2_mastery_progress_weak_idx
  ON sb2_mastery_progress (owner_id, chapter_id) WHERE weak;

-- mastery_interactions: one active pending question per path; the expected
-- answer lives server-side inside question JSONB and is never projected.
CREATE TABLE IF NOT EXISTS sb2_mastery_interactions (
  id TEXT PRIMARY KEY,
  path_id TEXT NOT NULL REFERENCES sb2_mastery_paths(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN (
    'registered','awaiting_input','answered','graded','abandoned')),
  question JSONB NOT NULL DEFAULT '{}'::jsonb,
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  user_answer TEXT NOT NULL DEFAULT '',
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS sb2_mastery_interactions_one_active_idx
  ON sb2_mastery_interactions (path_id)
  WHERE status IN ('registered','awaiting_input');
CREATE INDEX IF NOT EXISTS sb2_mastery_interactions_path_idx
  ON sb2_mastery_interactions (path_id, created_at DESC);

-- QuizAttempt + assessment_attempts. Voided attempts stay for audit and
-- are excluded from mastery / spaced repetition by the reader.
CREATE TABLE IF NOT EXISTS sb2_quiz_attempts (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  path_id TEXT REFERENCES sb2_mastery_paths(id) ON DELETE SET NULL,
  knowledge_point_id TEXT NOT NULL DEFAULT '',
  module_id TEXT NOT NULL DEFAULT '',
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  question_id TEXT NOT NULL,
  question_prompt TEXT NOT NULL DEFAULT '',
  question_type TEXT NOT NULL DEFAULT '',
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  correct_answer TEXT NOT NULL DEFAULT '',
  explanation TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT '',
  user_answer TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL DEFAULT 'incorrect'
    CHECK (result IN ('correct','partial','incorrect')),
  is_correct BOOLEAN NOT NULL DEFAULT false,
  error_type TEXT CHECK (error_type IS NULL OR error_type IN (
    'structural','deviation','application','metacognitive')),
  self_attribution TEXT NOT NULL DEFAULT '',
  mastery_estimate DOUBLE PRECISION NOT NULL DEFAULT 0
    CHECK (mastery_estimate >= 0 AND mastery_estimate <= 1),
  quality DOUBLE PRECISION CHECK (quality IS NULL OR (quality >= 0 AND quality <= 1)),
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK (hints_used >= 0),
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  confidence DOUBLE PRECISION
    CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  response_time DOUBLE PRECISION,
  source TEXT NOT NULL DEFAULT 'mastery_path',
  assessment_type TEXT NOT NULL DEFAULT 'quiz'
    CHECK (assessment_type IN ('quiz','qualitative','review','diagnostic')),
  voided BOOLEAN NOT NULL DEFAULT false,
  void_reason TEXT NOT NULL DEFAULT '',
  independent BOOLEAN NOT NULL DEFAULT true,
  assistance_used BOOLEAN NOT NULL DEFAULT false,
  completes_question_id TEXT NOT NULL DEFAULT '',
  visual_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sb2_quiz_attempts_owner_time_idx
  ON sb2_quiz_attempts (owner_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS sb2_quiz_attempts_path_kp_idx
  ON sb2_quiz_attempts (path_id, knowledge_point_id, occurred_at DESC)
  WHERE NOT voided;
CREATE INDEX IF NOT EXISTS sb2_quiz_attempts_session_idx
  ON sb2_quiz_attempts (session_id, occurred_at DESC);

-- mastery_learning_evidence: durable events retention is recomputed from.
CREATE TABLE IF NOT EXISTS sb2_learning_evidence (
  path_id TEXT NOT NULL REFERENCES sb2_mastery_paths(id) ON DELETE CASCADE,
  ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
  evidence_id TEXT NOT NULL DEFAULT '',
  question_id TEXT NOT NULL DEFAULT '',
  knowledge_point_id TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'mastery_path',
  assessment_type TEXT NOT NULL DEFAULT 'quiz'
    CHECK (assessment_type IN ('quiz','qualitative','review')),
  result TEXT NOT NULL DEFAULT 'incorrect'
    CHECK (result IN ('correct','partial','incorrect')),
  quality DOUBLE PRECISION CHECK (quality IS NULL OR (quality >= 0 AND quality <= 1)),
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK (hints_used >= 0),
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  confidence DOUBLE PRECISION
    CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  learner_answer TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  reference_answer TEXT NOT NULL DEFAULT '',
  missing TEXT NOT NULL DEFAULT '',
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (path_id, ordinal)
);
CREATE INDEX IF NOT EXISTS sb2_learning_evidence_kp_time_idx
  ON sb2_learning_evidence (knowledge_point_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS sb2_mastery_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  path_id TEXT NOT NULL REFERENCES sb2_mastery_paths(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision >= 0),
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sb2_mastery_events_path_revision_idx
  ON sb2_mastery_events (path_id, revision);

-- DeepTutor reading_progress, owner-scoped.
CREATE TABLE IF NOT EXISTS sb2_reading_progress (
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES sb2_sources(id) ON DELETE CASCADE,
  latest_locator INTEGER NOT NULL CHECK (latest_locator >= 1),
  latest_percentage DOUBLE PRECISION NOT NULL
    CHECK (latest_percentage >= 0 AND latest_percentage <= 1),
  furthest_locator INTEGER NOT NULL CHECK (furthest_locator >= 1),
  furthest_percentage DOUBLE PRECISION NOT NULL
    CHECK (furthest_percentage >= 0 AND furthest_percentage <= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, source_id)
);

-- ------------------------------------------- memory (DeepTutor L1/L2/L3)
-- L2 = per-surface doc, L3 = slot doc (paths.py / store.py). The markdown
-- body is kept verbatim (round-trip format of document.py); entries are
-- its parsed projection; revisions make every consolidation undoable
-- (consolidator/runs.py UndoCheckpoint).
CREATE TABLE IF NOT EXISTS sb2_memory_documents (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  layer TEXT NOT NULL CHECK (layer IN ('L2','L3')),
  doc_key TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body_md TEXT NOT NULL DEFAULT '',
  revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (owner_id, layer, doc_key)
);

CREATE TABLE IF NOT EXISTS sb2_memory_entries (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES sb2_memory_documents(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  section TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  refs JSONB NOT NULL DEFAULT '[]'::jsonb,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_memory_entries_document_idx
  ON sb2_memory_entries (document_id, position) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_memory_entries_owner_section_idx
  ON sb2_memory_entries (owner_id, section) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS sb2_memory_revisions (
  document_id TEXT NOT NULL REFERENCES sb2_memory_documents(id) ON DELETE CASCADE,
  revision BIGINT NOT NULL CHECK (revision >= 0),
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  body_md TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'manual' CHECK (mode IN (
    'manual','update','audit','dedup','merge','undo','import')),
  summary TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, revision)
);

-- L1 trace events waiting for / consumed by consolidation.
CREATE TABLE IF NOT EXISTS sb2_memory_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  surface TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sb2_memory_events_backlog_idx
  ON sb2_memory_events (owner_id, surface, created_at)
  WHERE processed_at IS NULL;

-- --------------------------------- notebook / question bank (DeepTutor)
CREATE TABLE IF NOT EXISTS sb2_notebooks (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#3B82F6',
  icon TEXT NOT NULL DEFAULT 'book',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_notebooks_owner_idx
  ON sb2_notebooks (owner_id, updated_at DESC) WHERE deleted_at IS NULL;

-- NotebookRecord (services/notebook) merged with notebook_entries
-- question-bank fields (sqlite_store.py): one saved thing, whatever its
-- origin, with review state (bookmarked / resolved / score_trend).
CREATE TABLE IF NOT EXISTS sb2_notebook_entries (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  notebook_id TEXT REFERENCES sb2_notebooks(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  turn_id TEXT REFERENCES sb2_turns(id) ON DELETE SET NULL,
  record_type TEXT NOT NULL DEFAULT 'chat' CHECK (record_type IN (
    'solve','question','research','chat','co_writer','tutorbot','reading',
    'video_learning','classroom','notes')),
  origin_type TEXT NOT NULL DEFAULT 'conversation',
  origin_ref TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  user_query TEXT NOT NULL DEFAULT '',
  output TEXT NOT NULL DEFAULT '',
  question_id TEXT NOT NULL DEFAULT '',
  question TEXT NOT NULL DEFAULT '',
  question_type TEXT NOT NULL DEFAULT '',
  options JSONB NOT NULL DEFAULT '{}'::jsonb,
  correct_answer TEXT NOT NULL DEFAULT '',
  explanation TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT '',
  user_answer TEXT NOT NULL DEFAULT '',
  is_correct BOOLEAN,
  result TEXT NOT NULL DEFAULT '',
  score_trend TEXT NOT NULL DEFAULT 'new',
  attempt_count INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  hints_used INTEGER NOT NULL DEFAULT 0 CHECK (hints_used >= 0),
  confidence DOUBLE PRECISION,
  bookmarked BOOLEAN NOT NULL DEFAULT false,
  resolved BOOLEAN NOT NULL DEFAULT false,
  followup_session_id TEXT NOT NULL DEFAULT '',
  kb_name TEXT,
  material_id TEXT NOT NULL DEFAULT '',
  material_title TEXT NOT NULL DEFAULT '',
  section_id TEXT NOT NULL DEFAULT '',
  section_title TEXT NOT NULL DEFAULT '',
  mastery_path_id TEXT REFERENCES sb2_mastery_paths(id) ON DELETE SET NULL,
  knowledge_point_id TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_notebook_entries_owner_idx
  ON sb2_notebook_entries (owner_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_notebook_entries_notebook_idx
  ON sb2_notebook_entries (notebook_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_notebook_entries_review_idx
  ON sb2_notebook_entries (owner_id, bookmarked, resolved)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_notebook_entries_origin_idx
  ON sb2_notebook_entries (origin_type, origin_ref);

CREATE TABLE IF NOT EXISTS sb2_notebook_categories (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_id, normalized_name)
);

CREATE TABLE IF NOT EXISTS sb2_notebook_entry_categories (
  entry_id TEXT NOT NULL REFERENCES sb2_notebook_entries(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES sb2_notebook_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (entry_id, category_id)
);
CREATE INDEX IF NOT EXISTS sb2_notebook_entry_categories_category_idx
  ON sb2_notebook_entry_categories (category_id);

-- ------------------------------------------------------------- citations
-- Every answer/attempt citation is a row: chunk/source FK when known,
-- plus a file_name + excerpt snapshot so history survives re-sync.
-- (Study Buddy Citation type in lib/study-engine.ts; DeepTutor memory
-- footnote refs are the same idea for memory entries.)
CREATE TABLE IF NOT EXISTS sb2_citations (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES sb2_sessions(id) ON DELETE SET NULL,
  message_id TEXT REFERENCES sb2_messages(id) ON DELETE SET NULL,
  attempt_id TEXT REFERENCES sb2_quiz_attempts(id) ON DELETE SET NULL,
  chunk_id TEXT REFERENCES sb2_drive_chunks(id) ON DELETE SET NULL,
  source_id TEXT REFERENCES sb2_sources(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  locator TEXT,
  score DOUBLE PRECISION,
  rank INTEGER CHECK (rank IS NULL OR rank >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (chunk_id IS NOT NULL OR source_id IS NOT NULL OR file_name <> '')
);
CREATE INDEX IF NOT EXISTS sb2_citations_message_idx ON sb2_citations (message_id, rank);
CREATE INDEX IF NOT EXISTS sb2_citations_session_idx ON sb2_citations (session_id, rank);
CREATE INDEX IF NOT EXISTS sb2_citations_chunk_idx ON sb2_citations (chunk_id);

-- ---------------------------------------------------------- notes export
-- lib/notes.ts + telegram sendNotesFile today; DeepTutor notes/anki_export
-- adds the anki format (stable card GUIDs live in the export file).
CREATE TABLE IF NOT EXISTS sb2_notes_exports (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  classroom_id TEXT REFERENCES sb2_classrooms(id) ON DELETE SET NULL,
  notebook_id TEXT REFERENCES sb2_notebooks(id) ON DELETE SET NULL,
  course_id TEXT,
  chapter_id TEXT,
  title TEXT NOT NULL DEFAULT '',
  format TEXT NOT NULL CHECK (format IN (
    'md','pdf','docx','pptx','txt','anki','html')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued','running','ready','failed','expired')),
  file_name TEXT,
  byte_size BIGINT CHECK (byte_size IS NULL OR byte_size >= 0),
  checksum_sha256 TEXT,
  storage_key TEXT,
  download_url TEXT,
  requested_via TEXT NOT NULL DEFAULT 'web'
    CHECK (requested_via IN ('web','telegram','api')),
  telegram_chat_id BIGINT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sb2_notes_exports_owner_idx
  ON sb2_notes_exports (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sb2_notes_exports_chapter_idx
  ON sb2_notes_exports (owner_id, chapter_id, format, created_at DESC);

-- ------------------------------------------------------------- telegram
CREATE TABLE IF NOT EXISTS sb2_telegram_links (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  telegram_user_id BIGINT NOT NULL,
  chat_id BIGINT NOT NULL,
  username TEXT,
  first_name TEXT,
  language_code TEXT,
  link_code_hash TEXT,
  link_expires_at TIMESTAMPTZ,
  linked_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS sb2_telegram_links_user_active_key
  ON sb2_telegram_links (telegram_user_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sb2_telegram_links_owner_active_key
  ON sb2_telegram_links (owner_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS sb2_telegram_links_chat_idx
  ON sb2_telegram_links (chat_id) WHERE revoked_at IS NULL;

-- Webhook idempotency: one row per Telegram update_id, processed once.
CREATE TABLE IF NOT EXISTS sb2_telegram_updates (
  update_id BIGINT PRIMARY KEY,
  chat_id BIGINT,
  telegram_user_id BIGINT,
  owner_id TEXT REFERENCES sb2_owners(id) ON DELETE SET NULL,
  update_type TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sb2_telegram_updates_unprocessed_idx
  ON sb2_telegram_updates (created_at) WHERE processed_at IS NULL;

-- ---------------------------------------------------- PBL (OpenMAIC v3)
-- pbl_v3_studies + pbl_v3_events. Roles/commands/evidence/reports are
-- deferred until the PBL feature lands (see DATABASE_REDESIGN.md).
CREATE TABLE IF NOT EXISTS sb2_pbl_studies (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES sb2_owners(id) ON DELETE CASCADE,
  classroom_id TEXT NOT NULL REFERENCES sb2_classrooms(id) ON DELETE CASCADE,
  scene_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  project_version TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation JSONB,
  environment_id TEXT,
  publication_checksum TEXT NOT NULL DEFAULT '',
  workspace_reference JSONB,
  is_reset BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (owner_id, classroom_id, scene_id, publication_checksum)
);
CREATE INDEX IF NOT EXISTS sb2_pbl_studies_owner_idx
  ON sb2_pbl_studies (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS sb2_pbl_events (
  study_id TEXT NOT NULL REFERENCES sb2_pbl_studies(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL CHECK (sequence >= 0),
  event JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (study_id, sequence)
);

-- Due-review queue is a view, not a table: ReviewTask is derived from
-- RepetitionState (scheduler.py), never stored twice.
CREATE OR REPLACE VIEW sb2_due_reviews AS
SELECT
  p.owner_id,
  p.path_id,
  p.knowledge_point_id,
  kp.name AS knowledge_point_name,
  kp.knowledge_type,
  p.course_id,
  p.chapter_id,
  p.mastery,
  p.weak,
  p.next_review_at,
  p.retrievability,
  p.difficulty,
  p.stability,
  (p.next_review_at <= now()) AS is_due
FROM sb2_mastery_progress p
JOIN sb2_knowledge_points kp
  ON kp.path_id = p.path_id AND kp.id = p.knowledge_point_id
WHERE p.next_review_at IS NOT NULL AND p.deferred_at IS NULL;

-- ------------------------------------------------- legacy backfill (safe)
-- Idempotent, guarded: only runs where the legacy tables exist. Drive
-- files/chunks copy 1:1 under a legacy owner. sb_chats / sb_progress /
-- sb_tokens backfill is a later code-led phase (see DATABASE_REDESIGN.md)
-- because mastery scale and session grouping need an app decision.
DO $$
BEGIN
  IF to_regclass('public.sb_drive_files') IS NOT NULL THEN
    INSERT INTO sb2_owners (id, kind, display_name)
    VALUES ('legacy:studybuddy', 'legacy', 'Legacy Study Buddy data')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO sb2_drive_files
      (id, owner_id, drive_id, name, mime, size, folder, status, synced_at)
    SELECT id, 'legacy:studybuddy', id, COALESCE(name, id), mime, size,
           folder, COALESCE(status, 'ready'), COALESCE(synced_at, now())
    FROM sb_drive_files
    ON CONFLICT (id) DO NOTHING;
  END IF;

  IF to_regclass('public.sb_drive_chunks') IS NOT NULL
     AND to_regclass('public.sb_drive_files') IS NOT NULL THEN
    INSERT INTO sb2_drive_chunks
      (id, file_id, owner_id, chunk_index, content)
    SELECT c.id, c.file_id, 'legacy:studybuddy',
           COALESCE(c.chunk_index, 0), COALESCE(c.content, '')
    FROM sb_drive_chunks c
    JOIN sb2_drive_files f ON f.id = c.file_id
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
