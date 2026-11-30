-- Chroma staging schema. Safe to apply repeatedly; does not delete records.
CREATE TABLE IF NOT EXISTS accounts (
 id TEXT PRIMARY KEY,
 username TEXT NOT NULL COLLATE NOCASE UNIQUE,
 record TEXT NOT NULL CHECK(json_valid(record)),
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS sessions (
 hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS artwork (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS privacy_selection (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 image_id TEXT REFERENCES artwork(id) ON DELETE SET NULL
);
INSERT OR IGNORE INTO privacy_selection(singleton,image_id) VALUES(1,NULL);
CREATE TRIGGER IF NOT EXISTS artwork_limit BEFORE INSERT ON artwork
 WHEN (SELECT COUNT(*) FROM artwork)>=6
 BEGIN SELECT RAISE(ABORT,'Maximum six images'); END;
CREATE TABLE IF NOT EXISTS rate_limits (
 key TEXT PRIMARY KEY,
 bucket INTEGER NOT NULL,
 count INTEGER NOT NULL
);


CREATE TABLE IF NOT EXISTS chroma_chat (id TEXT PRIMARY KEY,user_id TEXT NOT NULL,channel TEXT NOT NULL,text TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS chroma_chat_channel ON chroma_chat(channel,created_at);


CREATE TABLE IF NOT EXISTS chroma_mentions (message_id TEXT NOT NULL REFERENCES chroma_chat(id) ON DELETE CASCADE,user_id TEXT NOT NULL,PRIMARY KEY(message_id,user_id));
CREATE INDEX IF NOT EXISTS chroma_mentions_user ON chroma_mentions(user_id,message_id);
CREATE TABLE IF NOT EXISTS chroma_inbox_read (user_id TEXT NOT NULL,message_id TEXT NOT NULL REFERENCES chroma_chat(id) ON DELETE CASCADE,PRIMARY KEY(user_id,message_id));

CREATE TABLE IF NOT EXISTS browser_tickets (hash TEXT PRIMARY KEY, session_hash TEXT NOT NULL, expires INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS chroma_provider_keys (provider TEXT PRIMARY KEY,sealed TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chroma_admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS chroma_account_state (user_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,slot TEXT NOT NULL,value TEXT NOT NULL CHECK(json_valid(value)),revision INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,slot));

CREATE TABLE IF NOT EXISTS chroma_embed_origins (origin TEXT PRIMARY KEY);
