CREATE TABLE IF NOT EXISTS sb_chats(id TEXT PRIMARY KEY, chapter_id TEXT, question TEXT, answer TEXT, created_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS sb_progress(chapter_id TEXT PRIMARY KEY, mastery INT DEFAULT 0, weak BOOLEAN DEFAULT false, due_at DATE, attempts INT DEFAULT 0, updated_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS sb_drive_files(id TEXT PRIMARY KEY, name TEXT, mime TEXT, size BIGINT, status TEXT, folder TEXT, modified_at TEXT, synced_at TIMESTAMPTZ DEFAULT now());
CREATE TABLE IF NOT EXISTS sb_drive_chunks(id TEXT PRIMARY KEY, file_id TEXT, file_name TEXT, chunk_index INT, content TEXT);
CREATE TABLE IF NOT EXISTS sb_tokens(id TEXT PRIMARY KEY, encrypted TEXT, updated_at TIMESTAMPTZ DEFAULT now());
