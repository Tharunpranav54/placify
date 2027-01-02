/* Placify Trainer Portal — Videos, Notes, Assignments + Grading, Attendance, Google Meet Classes, Projects Review, Students */
window.TrainerPortal = (function () {
  const { esc, api, toast, openModal, closeModal, onRealtime, statusBadge } = window.Placify;

  let activeTab = "overview";
  let overviewCache = { courses: [], batches: [], modules: [] };
  let unsubscribe = null;

  const NAV = [
    { key: "overview", icon: "⌂", label: "Dashboard" },
    { key: "videos", icon: "▶", label: "Upload Videos" },
    { key: "notes", icon: "📄", label: "Upload Notes" },
    { key: "assignments", icon: "✎", label: "Assignments" },
    { key: "quizzes", icon: "❓", label: "Quizzes" },
    { key: "attendance", icon: "✓", label: "Mark Attendance" },
    { key: "classes", icon: "📹", label: "Online Classes" },
    { key: "projects", icon: "◈", label: "Review Projects" },
    { key: "chat", icon: "💬", label: "Messages & Chat" },
    { key: "students", icon: "👥", label: "View Students" },
  ];

  const TITLES = {
    overview: "Trainer Dashboard",
    videos: "Manage Video Lessons",
    notes: "Manage Study Notes",
    assignments: "Assignments & Grading",
    quizzes: "Manage MCQ Quizzes",
    attendance: "Mark Student Attendance",
    classes: "Google Meet Live Classes",
    projects: "Student Project Reviews",
    chat: "Messages & Doubt Discussion",
    students: "Enrolled Students",
  };

  function mount(tab = "overview") {
    activeTab = tab;
    if (unsubscribe) unsubscribe();
    unsubscribe = onRealtime((ev) => {
      if (activeTab === "chat") return;
      if (["sync", "materials", "assignments", "submissions", "attendance", "classes", "projects", "students", "courses"].includes(ev.topic)) {
        render();
      }
    });
    render();
  }

  async function ensureOverview() {
    const data = await api("/api/trainer/overview");
    overviewCache = data;
    return data;
  }

  async function render() {
    window.PlacifyApp.renderDashShell({
      roleLabel: "Trainer",
      navItems: NAV,
      activeKey: activeTab,
      title: TITLES[activeTab] || "Trainer Dashboard",
      onNav: (k) => { activeTab = k; render(); },
      contentHtml: `<div class="empty-state">Loading trainer workspace...</div>`,
    });
    const body = document.getElementById("dashBody");
    try {
      await ensureOverview();
      if (activeTab === "overview") viewOverview(body);
      else if (activeTab === "videos") await viewMaterials(body, "video");
      else if (activeTab === "notes") await viewMaterials(body, "note");
      else if (activeTab === "assignments") await viewAssignments(body);
      else if (activeTab === "quizzes") await window.PlacifyFeatures.mountManageQuizzes(body, overviewCache.courses || []);
      else if (activeTab === "attendance") await viewAttendance(body);
      else if (activeTab === "classes") await viewClasses(body);
      else if (activeTab === "projects") await viewProjects(body);
      else if (activeTab === "chat") await window.PlacifyChat.mount(body, "support");
      else if (activeTab === "students") await viewStudents(body);
    } catch (err) {
      body.innerHTML = `<div class="empty-state"><strong>Error loading view</strong>${esc(err.message)}</div>`;
    }
  }

  function viewOverview(body) {
    const k = overviewCache.kpis;
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card tint-red"><div class="kpi-label">Active Courses</div><div class="kpi-val">${k.courses}</div></div>
        <div class="kpi-card tint-blue"><div class="kpi-label">Total Students</div><div class="kpi-val">${k.students}</div></div>
        <div class="kpi-card tint-green"><div class="kpi-label">Videos & Notes</div><div class="kpi-val">${k.materials}</div></div>
        <div class="kpi-card tint-amber"><div class="kpi-label">Pending Grades</div><div class="kpi-val">${k.pending_grades}</div></div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2>Quick Trainer Actions</h2></div>
        <div class="btn-group">
          <button class="primary-btn" data-tjump="videos">+ Upload Video</button>
          <button class="outline-btn" data-tjump="notes">+ Upload Note</button>
          <button class="outline-btn" data-tjump="assignments">+ Create Assignment</button>
          <button class="outline-btn" data-tjump="attendance">✓ Mark Attendance</button>
          <button class="outline-btn" data-tjump="classes">📹 Schedule Meet Class</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Batches Overview</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Batch Name</th><th>Course</th><th>Timing</th><th>Capacity</th><th>Status</th></tr></thead>
            <tbody>
              ${overviewCache.batches.map((b) => `
                <tr>
                  <td><strong>${esc(b.name)}</strong></td>
                  <td>${esc(b.course_title)}</td>
                  <td>${esc(b.timing)}</td>
                  <td>${b.capacity}</td>
                  <td>${statusBadge(b.status)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-tjump]").forEach((btn) => {
      btn.onclick = () => { activeTab = btn.dataset.tjump; render(); };
    });
  }

  async function viewMaterials(body, kind) {
    const data = await api(`/api/trainer/materials?kind=${kind}`);
    const list = data.materials || [];
    const label = kind === "video" ? "Video Lesson" : "Study Note";

    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>${label}s (${list.length})</h2>
          <button class="primary-btn" id="addMatBtn">+ Add ${label}</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Title</th><th>Course</th><th>Module</th><th>Link / File</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map((m) => `
                <tr>
                  <td><strong>${esc(m.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(m.description)}</div></td>
                  <td><span class="badge badge-red">${esc(m.course_title)}</span></td>
                  <td>${esc(m.module_title || "-")}</td>
                  <td><a href="${esc(m.url)}" target="_blank" rel="noopener" class="btn-sm">Open ↗</a></td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-edit-mat="${m.id}">Edit</button>
                      <button class="btn-sm danger" data-del-mat="${m.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No ${kind}s uploaded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const openMatModal = (item = null) => {
      openModal(item ? `Edit ${label}` : `Upload ${label}`, `
        <form id="matForm">
          <div class="form-row">
            <div class="form-field"><label>Course</label><select id="mCourse">${overviewCache.courses.map((c) => `<option value="${c.id}" ${item?.course_id === c.id ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></div>
            <div class="form-field"><label>Module (optional)</label><select id="mMod"><option value="">General</option>${overviewCache.modules.map((mod) => `<option value="${mod.id}" ${item?.module_id === mod.id ? "selected" : ""}>${esc(mod.title)}</option>`).join("")}</select></div>
          </div>
          <div class="form-field"><label>Title</label><input id="mTitle" required value="${esc(item?.title || "")}"></div>
          <div class="form-field"><label>Description</label><textarea id="mDesc" rows="2">${esc(item?.description || "")}</textarea></div>
          <div class="form-field"><label>${kind === "video" ? "YouTube / Video URL" : "Note / PDF / Docs URL"}</label><input id="mUrl" value="${esc(item?.url || "")}" placeholder="https://..."></div>
          ${!item ? `<div class="form-field"><label>Or Upload File directly (max 25 MB)</label><input type="file" id="mFile"></div>` : ""}
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">${item ? "Save Changes" : "Publish Live ✓"}</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#matForm").onsubmit = async (e) => {
            e.preventDefault();
            try {
              if (item) {
                await api(`/api/trainer/materials/${item.id}`, {
                  method: "PUT",
                  body: {
                    course_id: Number(root.querySelector("#mCourse").value),
                    module_id: root.querySelector("#mMod").value || null,
                    title: root.querySelector("#mTitle").value,
                    description: root.querySelector("#mDesc").value,
                    url: root.querySelector("#mUrl").value,
                  },
                });
                toast("Updated live!", "success");
              } else {
                const fd = new FormData();
                fd.append("kind", kind);
                fd.append("course_id", root.querySelector("#mCourse").value);
                fd.append("module_id", root.querySelector("#mMod").value);
                fd.append("title", root.querySelector("#mTitle").value);
                fd.append("description", root.querySelector("#mDesc").value);
                fd.append("url", root.querySelector("#mUrl").value);
                const f = root.querySelector("#mFile").files[0];
                if (f) fd.append("file", f);
                await api("/api/trainer/materials", { method: "POST", body: fd });
                toast(`${label} published live to students!`, "success");
              }
              closeModal();
              render();
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    };

    body.querySelector("#addMatBtn").onclick = () => openMatModal(null);
    body.querySelectorAll("[data-edit-mat]").forEach((btn) => {
      btn.onclick = () => openMatModal(list.find((x) => x.id === Number(btn.dataset.editMat)));
    });
    body.querySelectorAll("[data-del-mat]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this item?")) return;
        await api(`/api/trainer/materials/${btn.dataset.delMat}`, { method: "DELETE" });
        toast("Deleted.", "info");
        render();
      };
    });
  }

  async function viewAssignments(body) {
    const data = await api("/api/trainer/assignments");
    const list = data.assignments || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>Assignments (${list.length})</h2>
          <button class="primary-btn" id="addAsgBtn">+ Create Assignment</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Title</th><th>Course</th><th>Due Date</th><th>Max Marks</th><th>Submissions</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map((a) => `
                <tr>
                  <td><strong>${esc(a.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(a.description)}</div></td>
                  <td><span class="badge badge-red">${esc(a.course_title)}</span></td>
                  <td>${esc(a.due_date)}</td>
                  <td>${a.max_marks}</td>
                  <td><button class="btn-sm primary" data-view-subs="${a.id}" data-sub-title="${esc(a.title)}" data-max="${a.max_marks}">View (${a.submission_count})</button></td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-edit-asg="${a.id}">Edit</button>
                      <button class="btn-sm danger" data-del-asg="${a.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No assignments yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const openAsgModal = (item = null) => {
      openModal(item ? "Edit Assignment" : "Create Assignment", `
        <form id="asgForm">
          <div class="form-field"><label>Course</label><select id="aCourse">${overviewCache.courses.map((c) => `<option value="${c.id}" ${item?.course_id === c.id ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></div>
          <div class="form-field"><label>Title</label><input id="aTitle" required value="${esc(item?.title || "")}"></div>
          <div class="form-field"><label>Instructions</label><textarea id="aDesc" rows="3" required>${esc(item?.description || "")}</textarea></div>
          <div class="form-row">
            <div class="form-field"><label>Due Date</label><input type="date" id="aDue" required value="${esc(item?.due_date || "2027-01-15")}"></div>
            <div class="form-field"><label>Max Marks</label><input type="number" id="aMarks" value="${item?.max_marks || 100}" required></div>
          </div>
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">Save Assignment ✓</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#asgForm").onsubmit = async (e) => {
            e.preventDefault();
            const payload = {
              course_id: Number(root.querySelector("#aCourse").value),
              title: root.querySelector("#aTitle").value,
              description: root.querySelector("#aDesc").value,
              due_date: root.querySelector("#aDue").value,
              max_marks: Number(root.querySelector("#aMarks").value),
            };
            try {
              if (item) await api(`/api/trainer/assignments/${item.id}`, { method: "PUT", body: payload });
              else await api("/api/trainer/assignments", { method: "POST", body: payload });
              closeModal();
              toast("Assignment saved & synced live!", "success");
              render();
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    };

    body.querySelector("#addAsgBtn").onclick = () => openAsgModal(null);
    body.querySelectorAll("[data-edit-asg]").forEach((btn) => {
      btn.onclick = () => openAsgModal(list.find((x) => x.id === Number(btn.dataset.editAsg)));
    });
    body.querySelectorAll("[data-del-asg]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this assignment and its submissions?")) return;
        await api(`/api/trainer/assignments/${btn.dataset.delAsg}`, { method: "DELETE" });
        toast("Assignment deleted.", "info");
        render();
      };
    });
    body.querySelectorAll("[data-view-subs]").forEach((btn) => {
      btn.onclick = async () => {
        const { submissions } = await api(`/api/trainer/assignments/${btn.dataset.viewSubs}/submissions`);
        openModal(`Submissions — ${btn.dataset.subTitle}`, `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Student</th><th>Work / Link</th><th>Status</th><th>Grade</th></tr></thead>
              <tbody>
                ${(submissions || []).map((s) => `
                  <tr>
                    <td><strong>${esc(s.student_name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.submitted_at)}</div></td>
                    <td>
                      <div style="font-size:12px;">${esc(s.notes)}</div>
                      ${s.submission_url ? `<a href="${esc(s.submission_url)}" target="_blank" rel="noopener" class="btn-sm">Link ↗</a>` : ""}
                      ${s.file_name ? `<a href="/api/uploads/${esc(s.file_name)}" target="_blank" rel="noopener" class="btn-sm">File ↓</a>` : ""}
                    </td>
                    <td>${statusBadge(s.status)}</td>
                    <td>
                      <div style="display:flex;flex-direction:column;gap:5px;min-width:160px;">
                        <input type="number" id="gm_${s.id}" placeholder="Marks / ${btn.dataset.max}" value="${s.marks ?? ""}" style="padding:5px 8px;border:1px solid var(--border);border-radius:6px;">
                        <input type="text" id="gf_${s.id}" placeholder="Feedback" value="${esc(s.feedback || "")}" style="padding:5px 8px;border:1px solid var(--border);border-radius:6px;">
                        <button class="btn-sm primary" data-grade-btn="${s.id}">Save Grade</button>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);">No submissions yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        `, {
          wide: true,
          onOpen: (root) => {
            root.querySelectorAll("[data-grade-btn]").forEach((gb) => {
              gb.onclick = async () => {
                const sid = gb.dataset.gradeBtn;
                try {
                  await api(`/api/trainer/submissions/${sid}/grade`, {
                    method: "PUT",
                    body: {
                      marks: root.querySelector(`#gm_${sid}`).value,
                      feedback: root.querySelector(`#gf_${sid}`).value,
                    },
                  });
                  toast("Grade saved live!", "success");
                } catch (err) { toast(err.message, "error"); }
              };
            });
          },
        });
      };
    });
  }

  async function viewAttendance(body) {
    const courses = overviewCache.courses;
    const today = new Date().toISOString().slice(0, 10);
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Mark Attendance</h2></div>
        <div class="filter-bar">
          <select id="attCourse">${courses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select>
          <input type="date" id="attDate" value="${today}">
          <button class="outline-btn" id="loadRosterBtn">Load Students</button>
          <button class="btn-sm success" id="markAllPresentBtn">Mark All Present</button>
          <button class="primary-btn" id="saveAttBtn">Save Attendance ✓</button>
        </div>
        <div id="rosterHost"><div class="empty-state">Click Load Students to mark attendance.</div></div>
      </div>
    `;

    let roster = [];
    async function loadRoster() {
      const cid = body.querySelector("#attCourse").value;
      const date = body.querySelector("#attDate").value;
      const res = await api(`/api/trainer/attendance?course_id=${cid}&date=${encodeURIComponent(date)}`);
      roster = res.roster || [];
      body.querySelector("#rosterHost").innerHTML = roster.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Student</th><th>Roll No</th><th>Status</th><th>Remarks</th></tr></thead>
            <tbody>
              ${roster.map((r) => `
                <tr>
                  <td><strong>${esc(r.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(r.email)}</div></td>
                  <td>${esc(r.roll_no || "-")}</td>
                  <td>
                    <select class="att-status-sel" data-sid="${r.student_id}" style="padding:6px 10px;border-radius:6px;border:1px solid var(--border);">
                      <option value="present" ${(r.status || "present") === "present" ? "selected" : ""}>Present</option>
                      <option value="absent" ${r.status === "absent" ? "selected" : ""}>Absent</option>
                      <option value="late" ${r.status === "late" ? "selected" : ""}>Late</option>
                    </select>
                  </td>
                  <td><input class="att-rem-inp" data-sid="${r.student_id}" value="${esc(r.remarks || "")}" placeholder="Optional note" style="padding:6px 10px;border-radius:6px;border:1px solid var(--border);width:100%;"></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : `<div class="empty-state">No students enrolled in this course yet.</div>`;
    }

    body.querySelector("#loadRosterBtn").onclick = loadRoster;
    body.querySelector("#markAllPresentBtn").onclick = () => {
      body.querySelectorAll(".att-status-sel").forEach((s) => { s.value = "present"; });
      toast("Marked all as Present — click Save Attendance.", "info");
    };
    body.querySelector("#saveAttBtn").onclick = async () => {
      const entries = roster.map((r) => ({
        student_id: r.student_id,
        batch_id: r.batch_id,
        status: body.querySelector(`.att-status-sel[data-sid="${r.student_id}"]`)?.value || "present",
        remarks: body.querySelector(`.att-rem-inp[data-sid="${r.student_id}"]`)?.value || "",
      }));
      if (!entries.length) return toast("Load a roster first.", "error");
      try {
        const res = await api("/api/trainer/attendance", {
          method: "POST",
          body: {
            course_id: Number(body.querySelector("#attCourse").value),
            date: body.querySelector("#attDate").value,
            entries,
          },
        });
        toast(res.message, "success");
      } catch (err) { toast(err.message, "error"); }
    };
    if (courses.length) await loadRoster();
  }

  async function viewClasses(body) {
    const data = await api("/api/trainer/classes");
    const list = data.classes || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>Google Meet Live Classes (${list.length})</h2>
          <button class="primary-btn" id="addClassBtn">+ Schedule Meet Class</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Session</th><th>Course</th><th>Date & Time</th><th>Status</th><th>Meet Link</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map((c) => `
                <tr>
                  <td><strong>${esc(c.title)}</strong></td>
                  <td><span class="badge badge-red">${esc(c.course_title)}</span></td>
                  <td>${esc(c.session_date)} • ${esc(c.session_time)}</td>
                  <td>${c.is_live ? `<span class="badge badge-green">● LIVE</span>` : `<span class="badge badge-blue">Scheduled</span>`}</td>
                  <td><a href="${esc(c.meet_link)}" target="_blank" rel="noopener" class="btn-sm primary">Join ↗</a></td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-edit-cls="${c.id}">Edit</button>
                      <button class="btn-sm danger" data-del-cls="${c.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No classes scheduled.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const openClassModal = (item = null) => {
      openModal(item ? "Edit Meet Class" : "Schedule Google Meet Class", `
        <form id="clsForm">
          <div class="form-field"><label>Course</label><select id="cCourse">${overviewCache.courses.map((c) => `<option value="${c.id}" ${item?.course_id === c.id ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></div>
          <div class="form-field"><label>Session Title</label><input id="cTitle" required value="${esc(item?.title || "")}"></div>
          <div class="form-field"><label>Google Meet URL</label><input id="cLink" required value="${esc(item?.meet_link || "https://meet.google.com/")}" placeholder="https://meet.google.com/xxx-xxxx-xxx"></div>
          <div class="form-row">
            <div class="form-field"><label>Date</label><input type="date" id="cDate" required value="${esc(item?.session_date || new Date().toISOString().slice(0, 10))}"></div>
            <div class="form-field"><label>Time</label><input id="cTime" required value="${esc(item?.session_time || "7:00 PM - 8:00 PM")}"></div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;">
            <input type="checkbox" id="cLive" ${item?.is_live ? "checked" : ""}> Mark as LIVE NOW on student dashboards
          </label>
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">Save Class ✓</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#clsForm").onsubmit = async (e) => {
            e.preventDefault();
            const payload = {
              course_id: Number(root.querySelector("#cCourse").value),
              title: root.querySelector("#cTitle").value,
              meet_link: root.querySelector("#cLink").value,
              session_date: root.querySelector("#cDate").value,
              session_time: root.querySelector("#cTime").value,
              is_live: root.querySelector("#cLive").checked,
            };
            try {
              if (item) await api(`/api/trainer/classes/${item.id}`, { method: "PUT", body: payload });
              else await api("/api/trainer/classes", { method: "POST", body: payload });
              closeModal();
              toast("Meet class synced live!", "success");
              render();
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    };

    body.querySelector("#addClassBtn").onclick = () => openClassModal(null);
    body.querySelectorAll("[data-edit-cls]").forEach((btn) => {
      btn.onclick = () => openClassModal(list.find((x) => x.id === Number(btn.dataset.editCls)));
    });
    body.querySelectorAll("[data-del-cls]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this class?")) return;
        await api(`/api/trainer/classes/${btn.dataset.delCls}`, { method: "DELETE" });
        toast("Deleted.", "info");
        render();
      };
    });
  }

  async function viewProjects(body) {
    const data = await api("/api/trainer/projects");
    const list = data.projects || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Student Projects (${list.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Student</th><th>Project</th><th>Course</th><th>Status</th><th>Links</th><th>Review</th></tr></thead>
            <tbody>
              ${list.map((p) => `
                <tr>
                  <td><strong>${esc(p.student_name)}</strong></td>
                  <td><strong>${esc(p.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(p.description)}</div></td>
                  <td>${esc(p.course_title || "-")}</td>
                  <td>${statusBadge(p.status)}</td>
                  <td>
                    <div class="btn-group">
                      ${p.repo_url ? `<a href="${esc(p.repo_url)}" target="_blank" rel="noopener" class="btn-sm">Repo</a>` : ""}
                      ${p.demo_url ? `<a href="${esc(p.demo_url)}" target="_blank" rel="noopener" class="btn-sm">Demo</a>` : ""}
                    </div>
                  </td>
                  <td><button class="btn-sm primary" data-rev-proj="${p.id}">Review</button></td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No student projects submitted yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-rev-proj]").forEach((btn) => {
      const p = list.find((x) => x.id === Number(btn.dataset.revProj));
      btn.onclick = () => openModal(`Review: ${p.title}`, `
        <form id="revForm">
          <div class="form-field"><label>Status</label><select id="rStatus">${["In Progress", "Under Review", "Completed"].map((s) => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
          <div class="form-field"><label>Trainer Feedback</label><textarea id="rFb" rows="3">${esc(p.trainer_feedback || "")}</textarea></div>
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">Save Review ✓</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#revForm").onsubmit = async (e) => {
            e.preventDefault();
            await api(`/api/trainer/projects/${p.id}/review`, {
              method: "PUT",
              body: { status: root.querySelector("#rStatus").value, trainer_feedback: root.querySelector("#rFb").value },
            });
            closeModal();
            toast("Review saved live!", "success");
            render();
          };
        },
      });
    });
  }

  async function viewStudents(body) {
    const data = await api("/api/trainer/students?limit=100");
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Students (${data.total})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Student</th><th>Roll No</th><th>Courses</th><th>Avg Progress</th><th>Attendance</th></tr></thead>
            <tbody>
              ${(data.students || []).map((s) => `
                <tr>
                  <td><strong>${esc(s.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.email)}</div></td>
                  <td>${esc(s.roll_no || "-")}</td>
                  <td>${esc(s.courses_text || "None")}</td>
                  <td><strong>${s.avg_progress || 0}%</strong></td>
                  <td>${s.attendance_pct !== null ? `<span class="badge ${s.attendance_pct >= 75 ? "badge-green" : "badge-red"}">${s.attendance_pct}%</span>` : "-"}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return { mount };
})();
