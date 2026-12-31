CREATE TABLE IF NOT EXISTS pgym_branch (
 code text PRIMARY KEY, name text NOT NULL, active boolean NOT NULL DEFAULT true,
 revision bigint NOT NULL DEFAULT 1, epoch bigint NOT NULL DEFAULT 1
);
ALTER TABLE pgym_branch ADD COLUMN IF NOT EXISTS barrier bigint NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS pgym_record (
 branch text REFERENCES pgym_branch, id bigint NOT NULL, kind text NOT NULL, data text NOT NULL,
 PRIMARY KEY(branch,id)
);
CREATE INDEX IF NOT EXISTS pgym_kind ON pgym_record(branch,kind);
CREATE TABLE IF NOT EXISTS pgym_media (
 branch text REFERENCES pgym_branch, member bigint NOT NULL, kind text NOT NULL, body text NOT NULL,
 PRIMARY KEY(branch,member,kind)
);
CREATE TABLE IF NOT EXISTS pgym_failure (
 branch text REFERENCES pgym_branch, account bigint NOT NULL, stamp bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS pgym_history (
 branch text REFERENCES pgym_branch, created timestamptz DEFAULT now(), action text NOT NULL, label text NOT NULL
);
