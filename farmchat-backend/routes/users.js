const express = require("express");
const db = require("../db");

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Not logged in." });
  next();
}

function publicUser(u) {
  return { id: u.id, name: u.name, isFarm: !!u.is_farm, bio: u.bio };
}

// GET /api/users/search?q=...
router.get("/search", requireAuth, (req, res) => {
  const q = (req.query.q || "").trim().toLowerCase();
  if (!q) return res.json({ users: [] });
  const rows = db
    .prepare(
      `SELECT * FROM users WHERE name_lower LIKE ? AND id != ? LIMIT 15`
    )
    .all(`%${q}%`, req.user.id);
  res.json({ users: rows.map(publicUser) });
});

// GET /api/users/contacts
router.get("/contacts", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.* FROM contacts c JOIN users u ON u.id = c.contact_id
       WHERE c.user_id = ? ORDER BY c.created_at DESC`
    )
    .all(req.user.id);
  res.json({ contacts: rows.map(publicUser) });
});

// POST /api/users/contacts  { contactId }
router.post("/contacts", requireAuth, (req, res) => {
  const { contactId } = req.body;
  const target = db.prepare("SELECT * FROM users WHERE id = ?").get(contactId);
  if (!target) return res.status(404).json({ error: "User not found." });

  const now = Date.now();
  db.prepare(
    `INSERT OR IGNORE INTO contacts (user_id, contact_id, created_at) VALUES (?, ?, ?)`
  ).run(req.user.id, contactId, now);
  db.prepare(
    `INSERT OR IGNORE INTO contacts (user_id, contact_id, created_at) VALUES (?, ?, ?)`
  ).run(contactId, req.user.id, now);

  res.json({ contact: publicUser(target) });
});

module.exports = router;
