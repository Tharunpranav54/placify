/* Placify Real-Time 3-Channel Chatbox (Support Helpdesk, Private 1-on-1, Student Peer Discussion) */
window.PlacifyChat = (function () {
  const { esc, api, toast, getUser, onRealtime } = window.Placify;

  let activeChannel = "community"; // community | support | private
  let selectedPeerId = null;
  let contactsCache = [];
  let supportThreadsCache = [];
  let messagesCache = [];
  let hostEl = null;
  let unsub = null;

  function roleTag(role) {
    const map = {
      owner: { cls: "badge-purple", txt: "Owner" },
      admin: { cls: "badge-red", txt: "Admin" },
      trainer: { cls: "badge-blue", txt: "Trainer" },
      student: { cls: "badge-green", txt: "Student" },
    };
    const r = map[role] || { cls: "badge-gray", txt: role };
    return `<span class="badge ${r.cls}" style="font-size:9px;padding:2px 7px;">${r.txt}</span>`;
  }

  function formatTime(ts) {
    if (!ts) return "";
    return ts.slice(11, 16) + " • " + ts.slice(5, 10);
  }

  async function mount(containerEl, initialChannel = null) {
    hostEl = containerEl;
    if (initialChannel) activeChannel = initialChannel;
    if (unsub) unsub();
    unsub = onRealtime((ev) => {
      if (["chat", "sync"].includes(ev.topic) && hostEl && document.body.contains(hostEl)) {
        refreshMessages(false);
      }
    });
    await loadContacts();
    renderShell();
    await refreshMessages(true);
  }

  async function loadContacts() {
    const res = await api("/api/chat/contacts");
    contactsCache = res.contacts || [];
    supportThreadsCache = res.support_threads || [];
    const me = getUser();
    if (!selectedPeerId) {
      if (activeChannel === "private" && contactsCache.length) {
        selectedPeerId = contactsCache[0].id;
      } else if (activeChannel === "support" && me?.role !== "student" && supportThreadsCache.length) {
        selectedPeerId = supportThreadsCache[0].id;
      }
    }
  }

  function getPeerList() {
    const me = getUser();
    if (activeChannel === "community") return [];
    if (activeChannel === "support") {
      return me?.role === "student" ? [] : supportThreadsCache;
    }
    return contactsCache;
  }

  function renderShell() {
    if (!hostEl) return;
    const me = getUser();
    const isStaff = me?.role !== "student";
    const peers = getPeerList();
    const showSidebar = peers.length > 0;
    const selectedPeer = peers.find((p) => p.id === selectedPeerId) || null;

    let channelHeading = "Student Doubt Discussion";
    let channelSub = "Students discuss & clear doubts together. Trainers & Admin can also join and answer.";
    if (activeChannel === "support") {
      channelHeading = isStaff
        ? (selectedPeer ? `Helpdesk — ${selectedPeer.name}` : "Admin & Trainer Helpdesk")
        : "Message Admin & Trainers";
      channelSub = isStaff
        ? "Reply to student questions directly from the Helpdesk."
        : "Send questions directly to Placify Admin & Trainers.";
    } else if (activeChannel === "private") {
      channelHeading = selectedPeer ? `Private Chat — ${selectedPeer.name}` : "Private 1-on-1 Chat";
      channelSub = "Strictly private conversation between you and the selected person.";
    }

    hostEl.innerHTML = `
      <div class="chat-wrapper">
        <div class="chat-tabs">
          <button class="chat-tab ${activeChannel === "community" ? "active" : ""}" data-ch="community">
            💬 Student Discussion <small>Group Doubts</small>
          </button>
          <button class="chat-tab ${activeChannel === "support" ? "active" : ""}" data-ch="support">
            🛟 Admin & Trainers <small>Helpdesk</small>
          </button>
          <button class="chat-tab ${activeChannel === "private" ? "active" : ""}" data-ch="private">
            🔒 Private Chat <small>1-on-1</small>
          </button>
        </div>

        <div class="chat-layout ${showSidebar ? "" : "no-sidebar"}">
          ${showSidebar ? `
            <aside class="chat-peers">
              <div class="chat-peers-head">
                ${activeChannel === "support" ? "Student Threads" : (isStaff ? "Students & Staff" : "Trainers & Admin")}
              </div>
              <div class="chat-peers-list">
                ${peers.map((p) => `
                  <button class="chat-peer-item ${p.id === selectedPeerId ? "active" : ""}" data-peer="${p.id}">
                    <span class="chat-peer-avatar">${esc((p.name || "?").slice(0, 1).toUpperCase())}</span>
                    <span class="chat-peer-meta">
                      <strong>${esc(p.name)}</strong>
                      <small>${esc(p.role.toUpperCase())}${p.msg_count ? ` • ${p.msg_count} msg` : ""}</small>
                    </span>
                  </button>
                `).join("")}
              </div>
            </aside>
          ` : ""}

          <section class="chat-pane">
            <div class="chat-pane-head">
              <div>
                <h3>${esc(channelHeading)}</h3>
                <p>${esc(channelSub)}</p>
              </div>
              <span class="live-pill">Live</span>
            </div>

            <div class="chat-feed" id="chatFeed">
              <div class="empty-state">Loading messages...</div>
            </div>

            <form class="chat-composer" id="chatForm">
              <input type="text" id="chatInput" maxlength="2000" autocomplete="off"
                placeholder="${activeChannel === "community" ? "Ask a doubt or help a fellow student..." : "Type your message..."}"
                ${((activeChannel === "private" || (activeChannel === "support" && isStaff)) && !selectedPeerId) ? "disabled" : ""}>
              <button type="submit" class="primary-btn"
                ${((activeChannel === "private" || (activeChannel === "support" && isStaff)) && !selectedPeerId) ? "disabled" : ""}>Send ↗</button>
            </form>
          </section>
        </div>
      </div>
    `;

    hostEl.querySelectorAll("[data-ch]").forEach((btn) => {
      btn.onclick = async () => {
        activeChannel = btn.dataset.ch;
        const peersNext = getPeerList();
        if (peersNext.length && !peersNext.some((p) => p.id === selectedPeerId)) {
          selectedPeerId = peersNext[0].id;
        } else if (!peersNext.length) {
          selectedPeerId = null;
        }
        renderShell();
        await refreshMessages(true);
      };
    });

    hostEl.querySelectorAll("[data-peer]").forEach((btn) => {
      btn.onclick = async () => {
        selectedPeerId = Number(btn.dataset.peer);
        renderShell();
        await refreshMessages(true);
      };
    });

    hostEl.querySelector("#chatForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = hostEl.querySelector("#chatInput");
      const text = inp.value.trim();
      if (!text) return;
      inp.disabled = true;
      try {
        await api("/api/chat/messages", {
          method: "POST",
          body: {
            channel: activeChannel,
            recipient_id: activeChannel === "community" ? null : selectedPeerId,
            body: text,
          },
        });
        inp.value = "";
        await refreshMessages(true);
      } catch (err) {
        toast(err.message, "error");
      } finally {
        inp.disabled = false;
        inp.focus();
      }
    });
  }

  async function refreshMessages(scrollBottom = false) {
    const feed = hostEl?.querySelector("#chatFeed");
    if (!feed) return;
    const me = getUser();
    const qs = new URLSearchParams({ channel: activeChannel });
    if (selectedPeerId) qs.set("peer_id", String(selectedPeerId));
    try {
      const res = await api(`/api/chat/messages?${qs.toString()}`);
      messagesCache = res.messages || [];
      if (!messagesCache.length) {
        feed.innerHTML = `<div class="empty-state" style="margin:auto;"><strong>No messages yet</strong>Start the conversation below!</div>`;
        return;
      }
      const canModerate = ["admin", "owner"].includes(me?.role);
      feed.innerHTML = messagesCache.map((m) => {
        const mine = m.sender_id === me?.id;
        return `
          <div class="chat-msg ${mine ? "mine" : ""}">
            <div class="chat-bubble">
              <div class="chat-msg-meta">
                <strong>${esc(mine ? "You" : m.sender_name)}</strong>
                ${roleTag(m.sender_role)}
                <span class="chat-time">${esc(formatTime(m.created_at))}</span>
                ${(mine || canModerate) ? `<button class="chat-del-btn" data-del-msg="${m.id}" title="Delete message">×</button>` : ""}
              </div>
              <div class="chat-msg-body">${esc(m.body)}</div>
            </div>
          </div>
        `;
      }).join("");
      feed.querySelectorAll("[data-del-msg]").forEach((btn) => {
        btn.onclick = async () => {
          if (!confirm("Delete this message?")) return;
          try {
            await api(`/api/chat/messages/${btn.dataset.delMsg}`, { method: "DELETE" });
            await refreshMessages(false);
          } catch (err) { toast(err.message, "error"); }
        };
      });
      if (scrollBottom) feed.scrollTop = feed.scrollHeight;
    } catch (err) {
      feed.innerHTML = `<div class="empty-state"><strong>Could not load messages</strong>${esc(err.message)}</div>`;
    }
  }

  return { mount };
})();
