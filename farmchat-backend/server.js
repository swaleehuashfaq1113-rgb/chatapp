require("dotenv").config();
const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const crypto = require("crypto");

const db = require("./db");
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const messageRoutes = require("./routes/messages");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.set("io", io);

const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.use(
  session({
    secret: process.env.SESSION_SECRET || "change-this-secret-in-.env",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 * 30 }, // 30 days
  })
);

app.use(passport.initialize());
app.use(passport.session());

passport.serializeUser((user, done) => done(null, user.id));
passport.deserializeUser((id, done) => {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  done(null, user || false);
});

// --- Google OAuth: only enabled if credentials are provided ---
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || "/auth/google/callback",
      },
      (accessToken, refreshToken, profile, done) => {
        let user = db.prepare("SELECT * FROM users WHERE google_id = ?").get(profile.id);
        if (!user) {
          const id = crypto.randomUUID();
          const name = profile.displayName || "Google User";
          const email = profile.emails?.[0]?.value || null;
          const nameLower = (name + "-" + id.slice(0, 5)).toLowerCase();
          db.prepare(
            `INSERT INTO users (id, name, name_lower, email, google_id, is_farm, bio, created_at)
             VALUES (?, ?, ?, ?, ?, 0, '', ?)`
          ).run(id, name, nameLower, email, profile.id, Date.now());
          user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
        }
        done(null, user);
      }
    )
  );
  console.log("Google OAuth enabled.");
} else {
  console.log("Google OAuth NOT configured — set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env to enable it.");
}

app.use("/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/messages", messageRoutes);

// Serve the frontend for any other route (single-page app).
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// --- Real-time chat via Socket.io ---
io.on("connection", (socket) => {
  socket.on("join", (threadId) => {
    socket.join(threadId);
  });
});

server.listen(PORT, () => {
  console.log(`FarmChat server running on port ${PORT}`);
});
