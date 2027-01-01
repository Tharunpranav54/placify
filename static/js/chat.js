/* Placify Real-Time 3-Channel Chatbox with "Sending to:" picker & photo doubt uploads */
window.PlacifyChat = (function () {
  const { esc, api, toast, openModal, closeModal, getUser, onRealtime } = window.Placify;

  let activeChannel = "community"; // community | support | private
  let selectedPeerId = null;
  let pendingImageFile = null;
  let pendingImagePreview = "";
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

  function clearPendingImage() {
    if (pendingImagePreview) URL.revokeObjectURL(pendingImagePreview);
    pendingImageFile = null;
    pendingImagePreview = "";
  }

  function getSelectedTargetValue() {
    if (activeChannel === "community") return "community:0";
    if (activeChannel === "support") return `support:${selectedPeerId || 0}`;
    return `private:${selectedPeerId || 0}`;
  }

  function describeTarget() {
    const me = getUser();
    if (activeChannel === "community") {
      return { cls: "target-group", label: "👥 Student Group (All Students & Staff)" };
    }
    if (activeChannel === "support") {
      if (me?.role === "student") {
        return { cls: "target-admin", label: "🛡 Admin & Trainers Helpdesk" };
      }
      const p = supportThreadsCache.find((x) => x.id === selectedPeerId);
      return { cls: "target-admin", label: p ? `🛟 Helpdesk Reply → ${p.name} (Student)` : "🛟 Select a Student Thread" };
    }
    const p = contactsCache.find((x) => x.id === selectedPeerId);
    if (!p) return { cls: "target-private", label: "🔒 Select a Person (Private 1-on-1)" };
    const icon = p.role === "trainer" ? "👨‍🏫" : (p.role === "student" ? "🎓" : "🛡");
    return { cls: "target-private", label: `🔒 ${icon} ${p.name} (${p.role.toUpperCase()} — Private)` };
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
    if (activeChannel === "support") return me?.role === "student" ? [] : supportThreadsCache;
    return contactsCache;
  }

  function buildTargetOptions() {
    const me = getUser();
    const cur = getSelectedTargetValue();
    const opts = [];
    opts.push(`<option value="community:0" ${cur === "community:0" ? "selected" : ""}>👥 Student Group (All Doubts)</option>`);
    if (me?.role === "student") {
      opts.push(`<option value="support:0" ${cur === "support:0" ? "selected" : ""}>🛡 Admin & Trainers (Helpdesk)</option>`);
      const trainers = contactsCache.filter((c) => c.role === "trainer");
      const admins = contactsCache.filter((c) => c.role === "admin" || c.role === "owner");
      if (trainers.length) {
        opts.push(`<optgroup label="👨‍🏫 Private — Trainers">${trainers.map((t) => `<option value="private:${t.id}" ${cur === `private:${t.id}` ? "selected" : ""}>🔒 Trainer: ${esc(t.name)}</option>`).join("")}</optgroup>`);
      }
      if (admins.length) {
        opts.push(`<optgroup label="🛡 Private — Admin / Owner">${admins.map((a) => `<option value="private:${a.id}" ${cur === `private:${a.id}` ? "selected" : ""}>🔒 ${esc(a.role.toUpperCase())}: ${esc(a.name)}</option>`).join("")}</optgroup>`);
      }
    } else {
      if (supportThreadsCache.length) {
        opts.push(`<optgroup label="🛟 Helpdesk — Student Threads">${supportThreadsCache.map((s) => `<option value="support:${s.id}" ${cur === `support:${s.id}` ? "selected" : ""}>🛟 Helpdesk: ${esc(s.name)}</option>`).join("")}</optgroup>`);
      }
      if (contactsCache.length) {
        opts.push(`<optgroup label="🔒 Private 1-on-1">${contactsCache.map((p) => `<option value="private:${p.id}" ${cur === `private:${p.id}` ? "selected" : ""}>🔒 ${esc(p.role.toUpperCase())}: ${esc(p.name)}</option>`).join("")}</optgroup>`);
      }
    }
    return opts.join("");
  }

  function renderPreviewChip() {
    const bar = hostEl?.querySelector("#chatImgPreviewBar");
    if (!bar) return;
    if (!pendingImageFile) {
      bar.classList.add("hidden");
      bar.innerHTML = "";
      return;
    }
    bar.classList.remove("hidden");
    bar.innerHTML = `
      <div class="chat-preview-chip">
        <img src="${esc(pendingImagePreview)}" alt="Selected photo">
        <span>${esc(pendingImageFile.name)}</span>
        <button type="button" id="chatRemoveImgBtn" title="Remove photo">×</button>
      </div>
    `;
    bar.querySelector("#chatRemoveImgBtn").onclick = () => {
      clearPendingImage();
      const fileInput = hostEl.querySelector("#chatImgInput");
      if (fileInput) fileInput.value = "";
      renderPreviewChip();
    };
  }

  function renderShell() {
    if (!hostEl) return;
    const me = getUser();
    const isStaff = me?.role !== "student";
    const peers = getPeerList();
    const showSidebar = peers.length > 0;
    const target = describeTarget();
    const canSend = !(
      (activeChannel === "private" && !selectedPeerId) ||
      (activeChannel === "support" && isStaff && !selectedPeerId)
    );

    let channelHeading = "Student Doubt Discussion";
    let channelSub = "Students discuss & clear doubts together (photos supported). Trainers & Admin can reply.";
    if (activeChannel === "support") {
      const sp = supportThreadsCache.find((x) => x.id === selectedPeerId);
      channelHeading = isStaff
        ? (sp ? `Helpdesk — ${sp.name}` : "Admin & Trainer Helpdesk")
        : "Message Admin & Trainers";
      channelSub = isStaff
        ? "Reply to student questions directly from the Helpdesk."
        : "Send questions or doubt screenshots directly to Placify Admin & Trainers.";
    } else if (activeChannel === "private") {
      const cp = contactsCache.find((x) => x.id === selectedPeerId);
      channelHeading = cp ? `Private Chat — ${cp.name}` : "Private 1-on-1 Chat";
      channelSub = "Strictly private conversation between you and the selected person.";
    }

    hostEl.innerHTML = `
      <div class="chat-wrapper">
        <div class="chat-tabs">
          <button class="chat-tab ${activeChannel === "community" ? "active" : ""}" data-ch="community">
            👥 Group Discussion <small>All Students & Doubts</small>
          </button>
          <button class="chat-tab ${activeChannel === "support" ? "active" : ""}" data-ch="support">
            🛡 Admin Helpdesk <small>Message Admin & Team</small>
          </button>
          <button class="chat-tab ${activeChannel === "private" ? "active" : ""}" data-ch="private">
            🔒 Private Chat <small>Trainer / Admin 1-on-1</small>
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

            <div class="chat-target-bar">
              <span class="chat-target-label">Sending to:</span>
              <span class="chat-target-badge ${target.cls}">${esc(target.label)}</span>
              <select id="chatTargetSelect" class="chat-target-select" aria-label="Choose recipient">
                ${buildTargetOptions()}
              </select>
            </div>

            <div id="chatImgPreviewBar" class="chat-preview-bar hidden"></div>

            <form class="chat-composer" id="chatForm">
              <input type="file" id="chatImgInput" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
              <button type="button" class="chat-attach-btn" id="chatAttachBtn" title="Attach doubt screenshot" ${canSend ? "" : "disabled"}>📎 Photo</button>
              <input type="text" id="chatInput" maxlength="2000" autocomplete="off"
                placeholder="${activeChannel === "community" ? "Type doubt or attach a screenshot..." : "Type your message or attach a photo..."}"
                ${canSend ? "" : "disabled"}>
              <button type="submit" class="primary-btn" ${canSend ? "" : "disabled"}>Send ↗</button>
            </form>
          </section>
        </div>
      </div>
    `;

    renderPreviewChip();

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

    hostEl.querySelector("#chatTargetSelect")?.addEventListener("change", async (e) => {
      const [ch, idStr] = e.target.value.split(":");
      activeChannel = ch;
      selectedPeerId = Number(idStr) || null;
      renderShell();
      await refreshMessages(true);
    });

    const imgInput = hostEl.querySelector("#chatImgInput");
    hostEl.querySelector("#chatAttachBtn")?.addEventListener("click", () => imgInput?.click());
    imgInput?.addEventListener("change", () => {
      const file = imgInput.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast("Image must be smaller than 10 MB.", "error");
        imgInput.value = "";
        return;
      }
      clearPendingImage();
      pendingImageFile = file;
      pendingImagePreview = URL.createObjectURL(file);
      renderPreviewChip();
    });

    hostEl.querySelector("#chatForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = hostEl.querySelector("#chatInput");
      const text = inp.value.trim();
      if (!text && !pendingImageFile) return;
      const sendBtn = e.target.querySelector("button[type=submit]");
      inp.disabled = true;
      sendBtn.disabled = true;
      try {
        if (pendingImageFile) {
          const fd = new FormData();
          fd.append("channel", activeChannel);
          if (activeChannel !== "community" && selectedPeerId) fd.append("recipient_id", String(selectedPeerId));
          fd.append("body", text);
          fd.append("image", pendingImageFile);
          await api("/api/chat/messages", { method: "POST", body: fd });
          clearPendingImage();
          if (imgInput) imgInput.value = "";
          renderPreviewChip();
        } else {
          await api("/api/chat/messages", {
            method: "POST",
            body: {
              channel: activeChannel,
              recipient_id: activeChannel === "community" ? null : selectedPeerId,
              body: text,
            },
          });
        }
        inp.value = "";
        await refreshMessages(true);
      } catch (err) {
        toast(err.message, "error");
      } finally {
        inp.disabled = false;
        sendBtn.disabled = false;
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
        feed.innerHTML = `<div class="empty-state" style="margin:auto;"><strong>No messages yet</strong>Ask a doubt or upload a screenshot below!</div>`;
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
              ${m.image_url ? `<img src="${esc(m.image_url)}" alt="Shared photo" class="chat-msg-img" data-zoom-img="${esc(m.image_url)}">` : ""}
              ${m.body ? `<div class="chat-msg-body">${esc(m.body)}</div>` : ""}
            </div>
          </div>
        `;
      }).join("");
      feed.querySelectorAll("[data-zoom-img]").forEach((img) => {
        img.onclick = () => openModal("Shared Photo", `
          <div style="text-align:center;">
            <img src="${esc(img.dataset.zoomImg)}" alt="Doubt screenshot" style="max-width:100%;max-height:70vh;border-radius:10px;margin:0 auto;">
          </div>
          <div class="modal-actions">
            <a href="${esc(img.dataset.zoomImg)}" target="_blank" rel="noopener" class="outline-btn">Open Full Size ↗</a>
            <button type="button" class="primary-btn" id="closeZoomBtn">Close</button>
          </div>
        `, { wide: true, onOpen: (root) => { root.querySelector("#closeZoomBtn").onclick = closeModal; } });
      });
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
