-- Parent, teacher and student logins, class lists, family links and parent invites.
-- Run once against the live database before deploying the new code:
--   wrangler d1 execute senseable-members --remote --file db/migrations/003-roles-students.sql
--
-- After this migration:
--   members.role      'parent' | 'teacher' | 'student' | 'admin'  (old 'member' rows become 'parent')
--   members.username  login name for students (students need no email address)
--   members.program   'basic' | 'mid' | 'advanced'  (the program a student follows)
--   members.added_by  the adult who made the student account

ALTER TABLE members ADD COLUMN username TEXT;
ALTER TABLE members ADD COLUMN program TEXT NOT NULL DEFAULT 'basic';
ALTER TABLE members ADD COLUMN added_by INTEGER REFERENCES members(id) ON DELETE SET NULL;

UPDATE members SET role = 'parent' WHERE role = 'member';

CREATE UNIQUE INDEX IF NOT EXISTS idx_members_username ON members(username COLLATE NOCASE) WHERE username IS NOT NULL;

CREATE TABLE IF NOT EXISTS classroom_students (
  teacher_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (teacher_id, student_id)
);

CREATE TABLE IF NOT EXISTS family_links (
  parent_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (parent_id, student_id)
);

CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  invited_by INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_classroom_students_student ON classroom_students(student_id);
CREATE INDEX IF NOT EXISTS idx_family_links_student ON family_links(student_id);
CREATE INDEX IF NOT EXISTS idx_invites_student ON invites(student_id);

-- Failed sign-in counter so short student codes and passwords cannot be guessed quickly.
CREATE TABLE IF NOT EXISTS login_attempts (
  login_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  first_at TEXT NOT NULL,
  locked_until TEXT
);
