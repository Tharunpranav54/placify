/* Placify API client, Auth token manager, SSE real-time listener, Toasts & Modal helpers */
window.Placify = (function () {
  const API_BASE = (window.PLACIFY_API_BASE || "").replace(/\/+$/, ""); // Same origin by default; set window.PLACIFY_API_BASE for separate backend
  const TOKEN_KEY = "placify_token";
  const USER_KEY = "placify_user";

  let sseSource = null;
  let pollTimer = null;
  let lastKnownVersion = null;
  let sseListeners = new Set();

  function esc(val) {
    return String(val ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function formatINR(amount) {
    const num = Number(amount || 0);
    return "₹" + num.toLocaleString("en-IN");
  }

  // Use sessionStorage so multiple tabs/roles (Admin, Trainer, Student, Owner) stay isolated with ZERO clash!
  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
  }

  function getUser() {
    try {
      const raw = sessionStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function setSession(token, user) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function updateUser(user) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    // Clean up any legacy shared localStorage session keys
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    stopRealtime();
  }

  async function api(path, options = {}) {
    const token = getToken();
    const isForm = options.body instanceof FormData;
    const headers = Object.assign({}, options.headers || {});
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (!isForm && options.body && typeof options.body === "object") {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(options.body);
    }

    const res = await fetch(API_BASE + path, Object.assign({}, options, { headers }));
    const contentType = res.headers.get("content-type") || "";
    let data = {};
    if (contentType.includes("application/json")) {
      data = await res.json();
    } else if (res.ok) {
      data = await res.text();
    } else {
      data = { error: `Request failed (${res.status})` };
    }
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function toast(message, type = "success") {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 0.25s";
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function openModal(title, bodyHtml, { wide = false, onOpen = null } = {}) {
    const root = document.getElementById("modalRoot");
    if (!root) return;
    root.innerHTML = `
      <div class="modal-box ${wide ? "wide" : ""}">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          <button class="modal-close" type="button" id="modalCloseBtn" aria-label="Close">×</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
      </div>
    `;
    root.classList.remove("hidden");
    root.querySelector("#modalCloseBtn").addEventListener("click", closeModal);
    root.onclick = (e) => { if (e.target === root) closeModal(); };
    if (onOpen) onOpen(root);
  }

  function closeModal() {
    const root = document.getElementById("modalRoot");
    if (!root) return;
    root.classList.add("hidden");
    root.innerHTML = "";
  }

  function onRealtime(fn) {
    sseListeners.add(fn);
    return () => sseListeners.delete(fn);
  }

  function clearPortalListeners() {
    // Keep only root app listener registered via window._placifyKeepListener
    sseListeners.forEach((fn) => {
      if (!fn._keepOnRoute) sseListeners.delete(fn);
    });
  }

  function startRealtime() {
    if (sseSource) return;
    try {
      sseSource = new EventSource(API_BASE + "/api/stream");
      sseSource.addEventListener("update", (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          if (payload.version !== undefined) lastKnownVersion = payload.version;
          sseListeners.forEach((fn) => fn(payload));
        } catch { /* ignore malformed event */ }
      });
      sseSource.onerror = () => {
        // Browser auto-reconnects SSE; lightweight version fallback runs below
      };
    } catch { /* fallback if EventSource unavailable */ }

    if (!pollTimer) {
      pollTimer = setInterval(async () => {
        try {
          const res = await fetch(API_BASE + "/api/version");
          if (!res.ok) return;
          const data = await res.json();
          if (lastKnownVersion !== null && data.version !== lastKnownVersion) {
            lastKnownVersion = data.version;
            sseListeners.forEach((fn) => fn({ topic: "sync", version: data.version }));
          } else {
            lastKnownVersion = data.version;
          }
        } catch { /* silent retry */ }
      }, 15000);
    }
  }

  function stopRealtime() {
    if (sseSource) {
      sseSource.close();
      sseSource = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function downloadCsv(path, filename) {
    const token = getToken();
    fetch(API_BASE + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((res) => res.blob())
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast("Report exported!", "success");
      })
      .catch(() => toast("Could not export report", "error"));
  }

  function toEmbedUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    if (raw.includes("youtube.com/watch?v=")) {
      const id = raw.split("v=")[1].split("&")[0];
      return `https://www.youtube.com/embed/${id}`;
    }
    if (raw.includes("youtu.be/")) {
      const id = raw.split("youtu.be/")[1].split("?")[0];
      return `https://www.youtube.com/embed/${id}`;
    }
    return raw;
  }

  function statusBadge(status) {
    const s = String(status || "").toLowerCase();
    if (["present", "paid", "approved", "completed", "active", "open", "selected", "graded"].includes(s)) {
      return `<span class="badge badge-green">${esc(status)}</span>`;
    }
    if (["absent", "rejected", "refunded", "closed", "inactive"].includes(s)) {
      return `<span class="badge badge-red">${esc(status)}</span>`;
    }
    if (["pending", "late", "requested", "in progress", "under review", "shortlisted", "interview", "new"].includes(s)) {
      return `<span class="badge badge-amber">${esc(status)}</span>`;
    }
    if (["submitted", "applied", "contacted"].includes(s)) {
      return `<span class="badge badge-blue">${esc(status)}</span>`;
    }
    return `<span class="badge badge-gray">${esc(status || "-")}</span>`;
  }

  return {
    esc, formatINR, getToken, getUser, setSession, updateUser, clearSession,
    api, toast, openModal, closeModal, onRealtime, clearPortalListeners, startRealtime, stopRealtime,
    downloadCsv, toEmbedUrl, statusBadge,
  };
})();
