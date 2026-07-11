// FarmChat frontend — plain JS, no build step. Talks to the real backend
// over fetch() for data and socket.io for live message delivery.

const app = document.getElementById("app");
let currentUser = null;
let socket = null;
let activeContact = null;
let activeThreadId = null;

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function threadId(a, b) {
  return [a, b].sort().join("__");
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return Math.floor(s / 60) + "m";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  return Math.floor(s / 86400) + "d";
}

async function boot() {
  try {
    const { user } = await api("/auth/me");
    if (user) {
      currentUser = user;
      renderChat();
      return;
    }
  } catch {}
  renderAuth("login");
}

function renderAuth(mode) {
  const params = new URLSearchParams(window.location.search);
  const authError = params.get("authError") ? "Google sign-in failed. Try again." : "";

  app.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="brand">FarmChat</div>
        <div class="tagline">Talk directly with small farms near you.</div>
        <div class="tabs">
          <button id="tabLogin" class="${mode === "login" ? "active" : ""}">Log in</button>
          <button id="tabSignup" class="${mode === "signup" ? "active" : ""}">Create account</button>
        </div>
        <div id="errorSlot"></div>
        <form id="authForm">
          <div class="field">
            <label for="name">Name</label>
            <input id="name" name="name" required placeholder="e.g. Chidi Okafor or Green Valley Farm" />
          </div>
          <div class="field">
            <label for="password">Password</label>
            <input id="password" name="password" type="password" required placeholder="At least 6 characters" />
          </div>
          ${
            mode === "signup"
              ? `
            <div class="field">
              <label for="bio">Short bio (optional)</label>
              <input id="bio" name="bio" placeholder="What you grow or what you're looking for" />
            </div>
            <div class="checkbox-row">
              <input type="checkbox" id="isFarm" name="isFarm" />
              <label for="isFarm">I'm registering as a farm</label>
            </div>`
              : ""
          }
          <button type="submit" class="btn-primary">${mode === "login" ? "Log in" : "Create account"}</button>
        </form>
        <div class="divider">or</div>
        <a href="/auth/google"><button class="btn-google">Continue with Google</button></a>
        <div class="fine-print">
          Real accounts, a real database, and real sessions — this runs on an actual backend server, not browser storage.
        </div>
      </div>
    </div>
  `;
  if (authError) {
    document.getElementById("errorSlot").innerHTML = `<div class="error-text">${authError}</div>`;
  }

  document.getElementById("tabLogin").onclick = () => renderAuth("login");
  document.getElementById("tabSignup").onclick = () => renderAuth("signup");

  document.getElementById("authForm").onsubmit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const payload = {
      name: form.get("name"),
      password: form.get("password"),
      bio: form.get("bio") || "",
      isFarm: form.get("isFarm") === "on",
    };
    try {
      const { user } = await api(mode === "login" ? "/auth/login" : "/auth/signup", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      currentUser = user;
      renderChat();
    } catch (err) {
      document.getElementById("errorSlot").innerHTML = `<div class="error-text">${err.message}</div>`;
    }
  };
}

async function renderChat() {
  app.innerHTML = `
    <div class="chat-wrap">
      <div class="sidebar">
        <div class="sidebar-header">
          <div>
            <div class="brand" style="font-size:20px;">FarmChat</div>
            <div class="name">${currentUser.name}${currentUser.isFarm ? " · Farm" : ""}</div>
          </div>
          <button class="logout-btn" id="logoutBtn">Log out</button>
        </div>
        <div class="search-box">
          <input id="searchInput" placeholder="Search people and farms" />
          <div id="searchResults"></div>
        </div>
        <div class="contact-list" id="contactList"></div>
      </div>
      <div class="conversation" id="conversation">
        <div class="placeholder-center">Select or search for someone to start a conversation.</div>
      </div>
    </div>
  `;

  document.getElementById("logoutBtn").onclick = async () => {
    await api("/auth/logout", { method: "POST" });
    currentUser = null;
    if (socket) socket.disconnect();
    renderAuth("login");
  };

  let searchTimer = null;
  document.getElementById("searchInput").oninput = (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch(e.target.value), 250);
  };

  connectSocket();
  await loadContacts();
}

function connectSocket() {
  socket = io();
  socket.on("message", (msg) => {
    if (activeThreadId && msg.fromId !== currentUser.id) {
      const tid = threadId(currentUser.id, activeContact?.id || "");
      if (tid === activeThreadId) appendMessage(msg);
    }
    loadContacts();
  });
}

async function runSearch(q) {
  const resultsEl = document.getElementById("searchResults");
  if (!q.trim()) {
    resultsEl.innerHTML = "";
    return;
  }
  try {
    const { users } = await api(`/api/users/search?q=${encodeURIComponent(q)}`);
    if (users.length === 0) {
      resultsEl.innerHTML = `<div class="search-results"><div class="empty-hint">No matches.</div></div>`;
      return;
    }
    resultsEl.innerHTML = `<div class="search-results">${users
      .map(
        (u) => `
      <div class="result-row" data-id="${u.id}">
        <div>
          <div class="u-name">${u.name}${u.isFarm ? " 🌱" : ""}</div>
          ${u.bio ? `<div class="u-bio">${u.bio}</div>` : ""}
        </div>
        <button class="add-btn" data-add="${u.id}">Chat</button>
      </div>`
      )
      .join("")}</div>`;

    resultsEl.querySelectorAll("[data-add]").forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-add");
        const user = users.find((u) => u.id === id);
        await api("/api/users/contacts", { method: "POST", body: JSON.stringify({ contactId: id }) });
        document.getElementById("searchInput").value = "";
        resultsEl.innerHTML = "";
        await loadContacts();
        openConversation(user);
      };
    });
  } catch {
    resultsEl.innerHTML = "";
  }
}

async function loadContacts() {
  const { contacts } = await api("/api/users/contacts");
  const listEl = document.getElementById("contactList");
  if (contacts.length === 0) {
    listEl.innerHTML = `<div class="empty-hint">No conversations yet. Search above to find a farm or person.</div>`;
    return;
  }
  listEl.innerHTML = contacts
    .map(
      (c) => `
    <div class="contact-row ${activeContact?.id === c.id ? "active" : ""}" data-id="${c.id}">
      <div>
        <div class="u-name">${c.name}${c.isFarm ? " 🌱" : ""}</div>
        ${c.bio ? `<div class="u-bio">${c.bio}</div>` : ""}
      </div>
    </div>`
    )
    .join("");
  listEl.querySelectorAll(".contact-row").forEach((row) => {
    row.onclick = () => {
      const c = contacts.find((x) => x.id === row.getAttribute("data-id"));
      openConversation(c);
    };
  });
}

async function openConversation(user) {
  activeContact = user;
  activeThreadId = threadId(currentUser.id, user.id);
  socket.emit("join", activeThreadId);

  const convEl = document.getElementById("conversation");
  convEl.innerHTML = `
    <div class="conv-header">
      <div class="u-name">${user.name}${user.isFarm ? " 🌱" : ""}</div>
      ${user.bio ? `<div class="u-bio">${user.bio}</div>` : ""}
    </div>
    <div class="messages" id="messages"></div>
    <div class="composer">
      <input id="draftInput" placeholder="Write a message" />
      <button id="sendBtn">Send</button>
    </div>
  `;

  const { messages } = await api(`/api/messages/${user.id}`);
  const msgsEl = document.getElementById("messages");
  msgsEl.innerHTML = "";
  messages.forEach(appendMessage);

  document.getElementById("sendBtn").onclick = sendMessage;
  document.getElementById("draftInput").onkeydown = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  await loadContacts();
}

function appendMessage(msg) {
  const msgsEl = document.getElementById("messages");
  if (!msgsEl) return;
  const mine = msg.fromId === currentUser.id;
  const row = document.createElement("div");
  row.className = `msg-row ${mine ? "mine" : ""}`;
  row.innerHTML = `
    <div class="bubble ${mine ? "mine" : ""}">
      <div>${escapeHtml(msg.text)}</div>
      <div class="ts">${timeAgo(msg.ts)}</div>
    </div>`;
  msgsEl.appendChild(row);
  msgsEl.scrollTop = msgsEl.scrollHeight;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

async function sendMessage() {
  const input = document.getElementById("draftInput");
  const text = input.value.trim();
  if (!text || !activeContact) return;
  input.value = "";
  const { message } = await api(`/api/messages/${activeContact.id}`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
  appendMessage(message);
}

boot();
