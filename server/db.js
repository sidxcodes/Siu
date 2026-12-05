// Siu's database: conversations, messages to Siddharth, questions Siu couldn't answer, and the notes he adds.
// Uses Node's built-in SQLite (node:sqlite), so there's nothing to install.
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS conversations (id INTEGER PRIMARY KEY, session TEXT UNIQUE, started TEXT DEFAULT (datetime('now')), last TEXT DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS turns (id INTEGER PRIMARY KEY, conversation INTEGER, role TEXT, text TEXT, kind TEXT, unknown INTEGER DEFAULT 0, created TEXT DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS inbox (id INTEGER PRIMARY KEY, name TEXT, email TEXT, body TEXT, session TEXT, read INTEGER DEFAULT 0, created TEXT DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS unanswered (id INTEGER PRIMARY KEY, question TEXT, key TEXT UNIQUE, times INTEGER DEFAULT 1, status TEXT DEFAULT 'open', last TEXT DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, question TEXT, answer TEXT, created TEXT DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS admin (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT, hash TEXT, secret TEXT);
  `);
  const q = (sql) => db.prepare(sql);
  return {
    raw: db,
    close: () => db.close(),
    // conversations
    conversation(session) {
      q("INSERT INTO conversations (session) VALUES (?) ON CONFLICT(session) DO UPDATE SET last = datetime('now')").run(session);
      return q("SELECT id FROM conversations WHERE session = ?").get(session).id;
    },
    addTurn: (conversation, role, text, kind = null, unknown = false) => q("INSERT INTO turns (conversation, role, text, kind, unknown) VALUES (?, ?, ?, ?, ?)").run(conversation, role, text, kind, unknown ? 1 : 0),
    conversations: () => q(`SELECT c.id, c.started, c.last, COUNT(t.id) AS turns,
      (SELECT text FROM turns WHERE conversation = c.id AND role = 'user' ORDER BY id LIMIT 1) AS first
      FROM conversations c LEFT JOIN turns t ON t.conversation = c.id GROUP BY c.id ORDER BY c.last DESC LIMIT 200`).all(),
    turns: (id) => q("SELECT role, text, kind, unknown, created FROM turns WHERE conversation = ? ORDER BY id").all(id),
    // inbox
    addMessage: (m) => q("INSERT INTO inbox (name, email, body, session) VALUES (?, ?, ?, ?)").run(m.name, m.email, m.body, m.session || null),
    messages: () => q("SELECT * FROM inbox ORDER BY id DESC").all(),
    markRead: (id) => q("UPDATE inbox SET read = 1 WHERE id = ?").run(id),
    deleteMessage: (id) => q("DELETE FROM inbox WHERE id = ?").run(id),
    // questions Siu couldn't answer
    addUnanswered: (question, key) => q("INSERT INTO unanswered (question, key) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET times = times + 1, last = datetime('now'), status = CASE WHEN status = 'answered' THEN status ELSE 'open' END").run(question, key),
    unanswered: () => q("SELECT * FROM unanswered WHERE status = 'open' ORDER BY times DESC, last DESC").all(),
    getUnanswered: (id) => q("SELECT * FROM unanswered WHERE id = ?").get(id),
    setUnanswered: (id, status) => q("UPDATE unanswered SET status = ? WHERE id = ?").run(status, id),
    // notes Siddharth writes himself
    notes: () => q("SELECT * FROM notes ORDER BY id DESC").all(),
    addNote: (question, answer) => q("INSERT INTO notes (question, answer) VALUES (?, ?)").run(question, answer),
    deleteNote: (id) => q("DELETE FROM notes WHERE id = ?").run(id),
    // admin
    admin: () => q("SELECT * FROM admin WHERE id = 1").get(),
    setAdmin: (salt, hash, secret) => q("INSERT INTO admin (id, salt, hash, secret) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET salt = excluded.salt, hash = excluded.hash").run(salt, hash, secret),
    stats() {
      const one = (sql) => Object.values(q(sql).get())[0];
      return {
        conversations: one("SELECT COUNT(*) FROM conversations"),
        questions: one("SELECT COUNT(*) FROM turns WHERE role = 'user'"),
        answered: one("SELECT COUNT(*) FROM turns WHERE role = 'assistant' AND unknown = 0"),
        unknown: one("SELECT COUNT(*) FROM unanswered WHERE status = 'open'"),
        unread: one("SELECT COUNT(*) FROM inbox WHERE read = 0"),
        notes: one("SELECT COUNT(*) FROM notes"),
        daily: q("SELECT date(created) AS day, COUNT(*) AS n FROM turns WHERE role = 'user' AND created >= date('now', '-13 days') GROUP BY day ORDER BY day").all(),
        kinds: q("SELECT kind, COUNT(*) AS n FROM turns WHERE role = 'assistant' GROUP BY kind ORDER BY n DESC").all(),
        top: q("SELECT text, COUNT(*) AS n FROM turns WHERE role = 'user' GROUP BY lower(text) ORDER BY n DESC LIMIT 8").all(),
      };
    },
  };
}
