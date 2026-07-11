# FarmChat — Real Backend

This is a complete, real chat application: a server, a database, and a
web page, all working together. No "vibe coding" shortcuts — this is how
a small production app is actually built.

## What each piece does (read this first)

Think of the app as three layers:

1. **The database (`farmchat.db`)** — a file that stores every user,
   contact, and message permanently. It's created automatically the
   first time you run the server. This is SQLite: a real database that
   doesn't need a separate server to manage, which makes it the easiest
   real database for a beginner to run.

2. **The backend (`server.js` and the `routes/` folder)** — a Node.js
   program that:
   - Accepts requests from the browser ("log me in", "send this message")
   - Checks passwords, manages login sessions, and talks to the database
   - Pushes new messages to the right people instantly using Socket.io
   
   This is the part a browser-only app (like the version you saw earlier
   in Claude) *cannot* do safely — passwords and Google login must be
   checked on a server you control, not in the user's browser.

3. **The frontend (`public/` folder)** — the actual page people see and
   click on. It's plain HTML/CSS/JavaScript (no build tools like Vite or
   webpack needed), and it talks to the backend using `fetch()` requests.

## Running it on your own computer first

You don't have to deploy anything to try this out.

1. Install [Node.js](https://nodejs.org) (the LTS version) if you don't
   have it — this lets your computer run JavaScript outside a browser.
2. Open a terminal in this folder and run:
   ```
   npm install
   ```
   This downloads the libraries the server depends on (Express, SQLite,
   etc.) into a `node_modules` folder.
3. Copy `.env.example` to a new file named `.env`:
   ```
   cp .env.example .env
   ```
   Open `.env` and set `SESSION_SECRET` to any long random string (mash
   your keyboard). Leave the Google fields blank for now — email/password
   login will work without them.
4. Start the server:
   ```
   npm start
   ```
5. Open `http://localhost:3000` in your browser. Create an account, open
   a second private/incognito browser window, create a second account,
   and chat between them.

That's a fully working chat app running on your own machine, backed by a
real file-based database.

## Setting up "Continue with Google" (optional)

Google login requires you to register your app with Google so it knows
who's asking. This takes about 10 minutes:

1. Go to <https://console.cloud.google.com/> and sign in.
2. Create a new project (top-left project dropdown → "New Project").
   Name it "FarmChat" or anything you like.
3. In the search bar, search for **"OAuth consent screen"** and open it.
   - Choose **External**, fill in an app name, your email, and save.
   - You can leave scopes and test users as default for now.
4. In the search bar, search for **"Credentials"** and open it.
   - Click **Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Under **Authorized redirect URIs**, add:
     - `http://localhost:3000/auth/google/callback` (for local testing)
     - and later, your live URL once deployed, e.g.
       `https://your-app-name.onrender.com/auth/google/callback`
   - Click Create. Google will show you a **Client ID** and **Client
     Secret** — copy both.
5. Paste them into your `.env` file:
   ```
   GOOGLE_CLIENT_ID=your-client-id-here
   GOOGLE_CLIENT_SECRET=your-client-secret-here
   ```
6. Restart the server (`npm start`). The terminal should now say
   "Google OAuth enabled." and the "Continue with Google" button on the
   login page will work.

## Deploying so it's live on the internet (Render.com)

Render is a hosting service with a generous free tier and no command
line required after the initial setup.

1. Put this project on GitHub:
   - Create a free account at <https://github.com> if you don't have one.
   - Create a new repository, then upload this whole folder to it (GitHub's
     web uploader works fine — drag and drop the files).
2. Go to <https://render.com> and sign up (you can sign up with GitHub
   directly, which makes step 3 easier).
3. Click **New → Web Service**, and connect the GitHub repository you
   just created.
4. Render will ask for some settings — use these:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. Under **Environment Variables**, add the same variables from your
   `.env` file: `SESSION_SECRET`, and `GOOGLE_CLIENT_ID` /
   `GOOGLE_CLIENT_SECRET` if you set up Google login.
6. Click **Create Web Service**. Render will build and start your app,
   and give you a live URL like `https://farmchat-xxxx.onrender.com`.
7. If you're using Google login, go back to Google Cloud Console →
   Credentials → your OAuth client, and add
   `https://farmchat-xxxx.onrender.com/auth/google/callback` to the
   Authorized redirect URIs.

Your app is now live, with a real database, real accounts, and real-time
chat — reachable by anyone with the link.

## A note on the free tier

Render's free web services "sleep" after periods of no traffic and take
a few seconds to wake back up on the next visit. That's fine for testing
and showing people the app. If you outgrow it later, upgrading to a paid
instance removes the sleep behavior — no code changes needed.

## Project structure

```
farmchat-backend/
  server.js          — starts the server, wires up sessions/Google login/sockets
  db.js               — creates and connects to the SQLite database
  routes/
    auth.js          — signup, login, logout, Google OAuth
    users.js         — search for users, manage contacts
    messages.js      — send/read messages
  public/
    index.html        — the page shell
    style.css          — all styling (no animation libraries)
    app.js              — frontend logic, talks to the backend
  .env.example        — template for your secret configuration
  package.json         — lists the libraries the server needs
```
