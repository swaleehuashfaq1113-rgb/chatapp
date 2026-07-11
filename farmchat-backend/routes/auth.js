const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const passport = require("passport");
const db = require("../db");

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, isFarm: !!u.is_farm, bio: u.bio };
}

// --- Email + password signup ---
router.post("/signup", async (req, res) => {
  const { name, password, bio, isFarm } = req.body;
  if (!name || !password || password.length < 6) {
    return res.status(400).json({ error: "Name and a password of at least 6 characters are required." });
  }
  const nameLower = name.trim().toLowerCase();
  const existing = db.prepare("SELECT id FROM users WHERE name_lower = ?").get(nameLower);
  if (existing) return res.status(409).json({ error: "That name is already taken." });

  const id = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(password, 10);
  db.prepare(
    `INSERT INTO users (id, name, name_lower, password_hash, is_farm, bio, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, name.trim(), nameLower, passwordHash, isFarm ? 1 : 0, bio || "", Date.now());

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  req.login(user, (err) => {
    if (err) return res.status(500).json({ error: "Could not start session." });
    res.json({ user: publicUser(user) });
  });
});

// --- Email + password login ---
router.post("/login", async (req, res) => {
  const { name, password } = req.body;
  const nameLower = (name || "").trim().toLowerCase();
  const user = db.prepare("SELECT * FROM users WHERE name_lower = ?").get(nameLower);
  if (!user || !user.password_hash) {
    return res.status(401).json({ error: "No account found with that name." });
  }
  const ok = await bcrypt.compare(password || "", user.password_hash);
  if (!ok) return res.status(401).json({ error: "Wrong password." });

  req.login(user, (err) => {
    if (err) return res.status(500).json({ error: "Could not start session." });
    res.json({ user: publicUser(user) });
  });
});

router.post("/logout", (req, res) => {
  req.logout(() => res.json({ ok: true }));
});

router.get("/me", (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// --- Google OAuth ---
// Only mounted if GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set (see server.js).
router.get("/google", passport.authenticate("google", { scope: ["profile", "email"] }));

router.get(
  "/google/callback",
  passport.authenticate("google", { failureRedirect: "/?authError=1" }),
  (req, res) => res.redirect("/")
);

module.exports = router;
