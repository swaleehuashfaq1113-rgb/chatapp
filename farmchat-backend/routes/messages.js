const express = require("express");
const db = require("../db");

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Not logged in." });
  next();
}

function threadId(a, b) {
  return [a, b].sort().join("__");
}

// GET /api/messages/:otherId
router.get("/:otherId", requireAuth, (req, res) => {
  const tid = threadId(req.user.id, req.params.otherId);
  const rows = db
    .prepare(
      `SELECT id, from_id as fromId, text, created_at as ts
       FROM messages WHERE thread_id = ? ORDER BY created_at ASC LIMIT 300`
    )
    .all(tid);
  res.json({ messages: rows });
});

// POST /api/messages/:otherId  { text }
router.post("/:otherId", requireAuth, (req, res) => {
  const { text } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: "Message cannot be empty." });

  const tid = threadId(req.user.id, req.params.otherId);
  const now = Date.now();
  const info = db
    .prepare(`INSERT INTO messages (thread_id, from_id, text, created_at) VALUES (?, ?, ?, ?)`)
    .run(tid, req.user.id, text.trim(), now);

  const message = { id: info.lastInsertRowid, fromId: req.user.id, text: text.trim(), ts: now };

  // Broadcast over socket.io so both sides see it live.
  req.app.get("io").to(tid).emit("message", message);

  res.json({ message });
});

module.exports = router;
