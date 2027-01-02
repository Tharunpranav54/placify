/* Placify Student Portal — exact flow: Dashboard, My Courses (Learning Portal), Assignments, Attendance, Online Classes, Project, Certificate, Jobs, Profile */
window.StudentPortal = (function () {
  const { esc, formatINR, api, toast, openModal, closeModal, onRealtime, toEmbedUrl, statusBadge, updateUser, getUser } = window.Placify;

  let activeTab = "dashboard";
  let portalCourseId = null;
  let portalSubTab = "details"; // details | syllabus | resources
  let unsubscribe = null;
  let allCoursesCache = [];

  const NAV = [
    { key: "dashboard", icon: "⌂", label: "Dashboard" },
    { key: "courses", icon: "▤", label: "My Courses" },
    { key: "assignments", icon: "✎", label: "Assignments" },
    { key: "quizzes", icon: "✓", label: "Quizzes" },
    { key: "attendance", icon: "◷", label: "Attendance" },
    { key: "classes", icon: "▷", label: "Online Classes" },
    { key: "projects", icon: "◈", label: "Project" },
    { key: "resume", icon: "📄", label: "Resume Builder" },
    { key: "certificates", icon: "★", label: "Certificate" },
    { key: "jobs", icon: "💼", label: "Placement Jobs" },
    { key: "chat", icon: "💬", label: "Messages & Chat" },
    { key: "profile", icon: "◉", label: "Profile" },
  ];

  const TITLES = {
    dashboard: "Student Dashboard",
    courses: "My Courses & Learning Portal",
    portal: "Learning Portal",
    assignments: "Assignments & Submissions",
    quizzes: "MCQ Practice Quizzes",
    attendance: "Attendance Report",
    classes: "Online Classes (Google Meet)",
    projects: "My Project Details",
    resume: "Resume Builder (PDF)",
    certificates: "Certificates",
    jobs: "Placement Jobs Board",
    chat: "Messages & Doubt Discussion",
    profile: "My Profile & Receipts",
  };

  function mount(tab = "dashboard") {
    activeTab = tab;
    if (unsubscribe) unsubscribe();
    unsubscribe = onRealtime((ev) => {
      if (activeTab === "chat") return;
      if (["sync", "courses", "materials", "assignments", "submissions", "attendance", "classes", "projects", "certificates", "notices", "jobs", "progress"].includes(ev.topic)) {
        render();
      }
    });
    render();
  }

  async function render() {
    window.PlacifyApp.renderDashShell({
      roleLabel: "Student",
      navItems: NAV,
      activeKey: activeTab === "portal" ? "courses" : activeTab,
      title: TITLES[activeTab] || "Student Dashboard",
      onNav: (key) => { activeTab = key; portalCourseId = null; render(); },
      contentHtml: `<div class="empty-state">Loading your live data...</div>`,
    });
    const body = document.getElementById("dashBody");
    try {
      if (activeTab === "dashboard") await viewDashboard(body);
      else if (activeTab === "courses") await viewCourses(body);
      else if (activeTab === "portal" && portalCourseId) await viewLearningPortal(body, portalCourseId);
      else if (activeTab === "assignments") await viewAssignments(body);
      else if (activeTab === "quizzes") await window.PlacifyFeatures.mountStudentQuizzes(body);
      else if (activeTab === "attendance") await viewAttendance(body);
      else if (activeTab === "classes") await viewClasses(body);
      else if (activeTab === "projects") await viewProjects(body);
      else if (activeTab === "resume") await window.PlacifyFeatures.mountResumeBuilder(body);
      else if (activeTab === "certificates") await viewCertificates(body);
      else if (activeTab === "jobs") await viewJobs(body);
      else if (activeTab === "chat") await window.PlacifyChat.mount(body, "community");
      else if (activeTab === "profile") await viewProfile(body);
    } catch (err) {
      body.innerHTML = `<div class="empty-state"><strong>Could not load section</strong>${esc(err.message)}</div>`;
    }
  }

  async function viewDashboard(body) {
    const data = await api("/api/student/dashboard");
    const k = data.kpis;
    allCoursesCache = data.courses || [];
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card tint-red">
          <div class="kpi-label">Enrolled Courses</div>
          <div class="kpi-val">${k.enrolled_courses}</div>
          <div class="kpi-sub">Active learning paths</div>
        </div>
        <div class="kpi-card tint-green">
          <div class="kpi-label">Attendance</div>
          <div class="kpi-val">${k.attendance_pct}%</div>
          <div class="kpi-sub">${k.attendance_present} / ${k.attendance_total} sessions</div>
        </div>
        <div class="kpi-card tint-blue">
          <div class="kpi-label">Assignments</div>
          <div class="kpi-val">${k.assignments}</div>
          <div class="kpi-sub">${k.submitted_assignments} submitted</div>
        </div>
        <div class="kpi-card tint-amber">
          <div class="kpi-label">Certificates</div>
          <div class="kpi-val">${k.certificates}</div>
          <div class="kpi-sub">Approved & downloadable</div>
        </div>
      </div>

      <div class="two-col">
        <div class="panel">
          <div class="panel-head">
            <h2>My Courses</h2>
            <button class="btn-sm" id="viewAllCoursesBtn">View All →</button>
          </div>
          ${data.courses.length ? `
            <div class="my-courses-grid">
              ${data.courses.map((c) => `
                <div class="my-course-card">
                  <div class="mc-banner" style="background:linear-gradient(135deg,${esc(c.accent_color || "#c91424")},#211b1d);">
                    <strong>${esc(c.title)}</strong>
                    <span class="mc-tag">${esc(c.duration)}</span>
                  </div>
                  <div class="mc-body">
                    <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;">
                      <span>Progress: ${c.progress_pct}%</span>
                      <span style="color:var(--muted);">${c.done_modules || 0}/${c.total_modules || 0} Modules</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${c.progress_pct}%"></div></div>
                    <button class="primary-btn" style="padding:10px;font-size:12px;margin-top:6px;" data-open-portal="${c.id}">Continue Learning →</button>
                  </div>
                </div>
              `).join("")}
            </div>
          ` : `<div class="empty-state"><strong>No courses enrolled yet</strong>Explore our live catalog to start learning.</div>`}
        </div>

        <div>
          ${data.next_class ? `
            <div class="meet-hero" style="margin-bottom:18px;">
              <div class="meet-badge">${data.next_class.is_live ? "● LIVE NOW" : "UPCOMING CLASS"}</div>
              <div class="meet-icon">🎥</div>
              <strong style="font-family:'Playfair Display',serif;font-size:19px;display:block;">${esc(data.next_class.title)}</strong>
              <p style="font-size:12px;color:var(--muted);margin:6px 0 14px;">${esc(data.next_class.session_date)} • ${esc(data.next_class.session_time)}</p>
              <a href="${esc(data.next_class.meet_link)}" target="_blank" rel="noopener" class="primary-btn" style="width:100%;">Join Google Meet ↗</a>
            </div>
          ` : ""}
          <div class="panel">
            <div class="panel-head"><h3>Latest Notices</h3></div>
            ${(data.notices || []).map((n) => `
              <div style="padding:10px 0;border-bottom:1px solid var(--border-soft);">
                <div style="display:flex;justify-content:space-between;gap:8px;">
                  <strong style="font-size:13px;">${esc(n.title)}</strong>
                  ${n.priority === "high" ? `<span class="badge badge-red">Important</span>` : ""}
                </div>
                <p style="font-size:12px;color:var(--muted);margin-top:4px;">${esc(n.body)}</p>
              </div>
            `).join("") || `<p style="font-size:12px;color:var(--muted);">No notices right now.</p>`}
          </div>
        </div>
      </div>
    `;
    body.querySelector("#viewAllCoursesBtn")?.addEventListener("click", () => { activeTab = "courses"; render(); });
    body.querySelectorAll("[data-open-portal]").forEach((btn) => {
      btn.onclick = () => { portalCourseId = Number(btn.dataset.openPortal); portalSubTab = "details"; activeTab = "portal"; render(); };
    });
  }

  async function viewCourses(body) {
    const data = await api("/api/student/courses");
    allCoursesCache = data.enrolled || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>My Enrolled Courses (${data.enrolled.length})</h2></div>
        ${data.enrolled.length ? `
          <div class="my-courses-grid">
            ${data.enrolled.map((c) => `
              <div class="my-course-card">
                <div class="mc-banner" style="background:linear-gradient(135deg,${esc(c.accent_color || "#c91424")},#211b1d);">
                  <strong>${esc(c.title)}</strong>
                  <span class="mc-tag">${c.progress_pct}%</span>
                </div>
                <div class="mc-body">
                  <div style="font-size:12px;color:var(--muted);">Trainer: <strong>${esc(c.trainer_name || "Placify Mentor")}</strong></div>
                  <div style="font-size:12px;color:var(--muted);">Batch: ${esc(c.batch_name || "Evening Batch")} (${esc(c.batch_timing || "TBA")})</div>
                  <div class="progress-track"><div class="progress-fill" style="width:${c.progress_pct}%"></div></div>
                  <button class="primary-btn" style="padding:10px;font-size:12px;" data-open-portal="${c.id}">Open Learning Portal →</button>
                </div>
              </div>
            `).join("")}
          </div>
        ` : `<div class="empty-state"><strong>You haven't enrolled in any courses yet</strong>Choose a course below to get started.</div>`}
      </div>

      <div class="panel">
        <div class="panel-head"><h2>Explore Live Course Catalog</h2></div>
        <div class="my-courses-grid">
          ${data.catalog.map((c) => `
            <div class="my-course-card">
              <div class="mc-body">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge badge-red">${esc(c.category)}</span>
                  <strong style="color:var(--red);font-size:16px;">${formatINR(c.fee)}</strong>
                </div>
                <h3 style="font-family:'Playfair Display',serif;font-size:21px;">${esc(c.title)}</h3>
                <p style="font-size:12px;color:var(--muted);">${esc(c.short_desc)}</p>
                <div style="font-size:11px;color:var(--muted);">⏱ ${esc(c.duration)} • 📘 ${c.module_count} Modules • ${esc(c.level)}</div>
                ${c.is_enrolled
                  ? `<button class="outline-btn" data-open-portal="${c.id}">Continue Learning →</button>`
                  : `<button class="primary-btn" data-enroll-id="${c.id}" data-enroll-title="${esc(c.title)}" data-enroll-fee="${c.fee}">Enroll Now ↗</button>`}
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    body.querySelectorAll("[data-open-portal]").forEach((btn) => {
      btn.onclick = () => { portalCourseId = Number(btn.dataset.openPortal); portalSubTab = "details"; activeTab = "portal"; render(); };
    });
    body.querySelectorAll("[data-enroll-id]").forEach((btn) => {
      btn.onclick = () => {
        const cid = Number(btn.dataset.enrollId);
        const title = btn.dataset.enrollTitle;
        const fee = Number(btn.dataset.enrollFee);
        openModal(`Enroll in ${title}`, `
          <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">Confirm your enrollment & choose payment method. Online UPI/Card activates instantly; Cash is recorded as pending for Admin confirmation.</p>
          <div class="kpi-card tint-red" style="margin-bottom:14px;"><div class="kpi-label">Total Course Fee</div><div class="kpi-val">${formatINR(fee)}</div></div>
          <form id="enrollForm">
            <div class="form-field">
              <label>Payment Method</label>
              <select id="payMethod">
                <option value="UPI">UPI (Instant Access / Razorpay-ready)</option>
                <option value="Card">Debit / Credit Card</option>
                <option value="NetBanking">Net Banking</option>
                <option value="Cash">Cash at Institute (Pending Admin Verification)</option>
              </select>
            </div>
            <div class="form-field">
              <label>Transaction / Reference ID (optional)</label>
              <input id="payRef" placeholder="e.g., UPI12345678">
            </div>
            <div class="modal-actions">
              <button type="button" class="outline-btn" id="cancelEnroll">Cancel</button>
              <button type="submit" class="primary-btn">Confirm Enrollment ✓</button>
            </div>
          </form>
        `, {
          onOpen: (root) => {
            root.querySelector("#cancelEnroll").onclick = closeModal;
            root.querySelector("#enrollForm").onsubmit = async (e) => {
              e.preventDefault();
              try {
                const res = await api("/api/student/enroll", {
                  method: "POST",
                  body: {
                    course_id: cid,
                    payment_method: root.querySelector("#payMethod").value,
                    transaction_ref: root.querySelector("#payRef").value,
                  },
                });
                closeModal();
                toast(`${res.message} Receipt: ${res.receipt_no}`, "success");
                portalCourseId = cid;
                activeTab = "portal";
                render();
              } catch (err) {
                toast(err.message, "error");
              }
            };
          },
        });
      };
    });
  }

  async function viewLearningPortal(body, courseId) {
    const data = await api(`/api/student/courses/${courseId}/portal`);
    const c = data.course;
    const mods = data.modules || [];
    const pct = data.enrollment.progress_pct;

    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <button class="btn-sm" id="backCoursesBtn" style="margin-bottom:8px;">← Back to My Courses</button>
            <h2>${esc(c.title)} Course</h2>
          </div>
          <div style="min-width:190px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:4px;"><span>Completion</span><span>${pct}%</span></div>
            <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          </div>
        </div>

        <div class="portal-tabs">
          <button class="portal-tab ${portalSubTab === "details" ? "active" : ""}" data-ptab="details">Course Details</button>
          <button class="portal-tab ${portalSubTab === "syllabus" ? "active" : ""}" data-ptab="syllabus">Syllabus (${mods.length})</button>
          <button class="portal-tab ${portalSubTab === "resources" ? "active" : ""}" data-ptab="resources">Resources (${data.videos.length + data.notes.length})</button>
        </div>

        <div id="portalTabContent"></div>
      </div>
    `;
    body.querySelector("#backCoursesBtn").onclick = () => { activeTab = "courses"; render(); };
    body.querySelectorAll("[data-ptab]").forEach((btn) => {
      btn.onclick = () => { portalSubTab = btn.dataset.ptab; render(); };
    });

    const host = document.getElementById("portalTabContent");
    if (portalSubTab === "details") {
      host.innerHTML = `
        <div class="two-col">
          <div class="my-course-card" style="overflow:hidden;">
            <div class="mc-banner" style="min-height:180px;flex-direction:column;justify-content:center;text-align:center;background:linear-gradient(135deg,${esc(c.accent_color || "#c91424")},#211b1d);">
              <div style="font-size:46px;font-weight:800;margin-bottom:8px;">${esc(c.icon_label || "PL")}</div>
              <strong style="font-size:28px;">${esc(c.title)}</strong>
              <span class="mc-tag" style="margin-top:8px;">${esc(c.category)}</span>
            </div>
            <div class="mc-body"><p style="font-size:14px;color:var(--muted);line-height:1.7;">${esc(c.description || c.short_desc)}</p></div>
          </div>
          <div class="panel" style="margin:0;background:var(--warm-card);">
            <h3 style="font-family:'Playfair Display',serif;margin-bottom:14px;">Course Information</h3>
            <table class="data-table" style="background:transparent;">
              <tr><td><strong>Duration</strong></td><td>${esc(c.duration)}</td></tr>
              <tr><td><strong>Language</strong></td><td>${esc(c.language)}</td></tr>
              <tr><td><strong>Level</strong></td><td>${esc(c.level)}</td></tr>
              <tr><td><strong>End Date</strong></td><td>${esc(c.end_date)}</td></tr>
              <tr><td><strong>Trainer</strong></td><td>${esc(c.trainer_name || "Placify Mentor")}</td></tr>
              <tr><td><strong>Batch</strong></td><td>${esc(data.enrollment.batch_name || "Standard")}</td></tr>
            </table>
            <button class="primary-btn" style="width:100%;margin-top:16px;" id="jumpSyllabusBtn">View Syllabus →</button>
          </div>
        </div>
      `;
      host.querySelector("#jumpSyllabusBtn").onclick = () => { portalSubTab = "syllabus"; render(); };
    } else if (portalSubTab === "syllabus") {
      host.innerHTML = `
        <h3 style="font-family:'Playfair Display',serif;margin-bottom:14px;">Course Syllabus — Click to expand or mark complete</h3>
        <div class="syllabus-list">
          ${mods.map((m, i) => `
            <div class="syllabus-item ${m.completed ? "done" : ""} ${i === 0 ? "open" : ""}" data-mod-item="${m.id}">
              <div class="syllabus-head">
                <div class="syllabus-left">
                  <span class="syllabus-dot">${m.completed ? "✓" : m.module_no}</span>
                  <div>
                    <strong style="font-size:14px;">${esc(m.title)}</strong>
                    <div style="font-size:11px;color:var(--muted);">${m.duration_hours} hrs • ${m.completed ? "Completed" : "Pending"}</div>
                  </div>
                </div>
                <button class="btn-sm ${m.completed ? "success" : "primary"}" data-toggle-mod="${m.id}">${m.completed ? "Completed ✓" : "Mark Complete"}</button>
              </div>
              <div class="syllabus-body">${esc(m.description || "Structured module covering practical concepts and real-world exercises.")}</div>
            </div>
          `).join("") || `<div class="empty-state">No syllabus modules published yet.</div>`}
        </div>
      `;
      host.querySelectorAll(".syllabus-head").forEach((head) => {
        head.addEventListener("click", (e) => {
          if (e.target.closest("[data-toggle-mod]")) return;
          head.parentElement.classList.toggle("open");
        });
      });
      host.querySelectorAll("[data-toggle-mod]").forEach((btn) => {
        btn.onclick = async () => {
          try {
            const res = await api(`/api/student/modules/${btn.dataset.toggleMod}/toggle`, { method: "POST" });
            toast(res.completed ? `Module completed! Progress: ${res.progress_pct}%` : `Module marked pending. Progress: ${res.progress_pct}%`, "success");
            render();
          } catch (err) {
            toast(err.message, "error");
          }
        };
      });
    } else {
      host.innerHTML = `
        <h3 style="font-family:'Playfair Display',serif;margin-bottom:12px;">Video Lessons (${data.videos.length})</h3>
        <div class="my-courses-grid" style="margin-bottom:24px;">
          ${data.videos.map((v) => `
            <div class="my-course-card">
              <div class="mc-body">
                ${v.url.includes("youtube.com") || v.url.includes("youtu.be")
                  ? `<iframe class="video-frame" src="${esc(toEmbedUrl(v.url))}" allowfullscreen></iframe>`
                  : `<a href="${esc(v.url)}" target="_blank" rel="noopener" class="primary-btn">▶ Open Video ↗</a>`}
                <strong style="font-size:14px;">${esc(v.title)}</strong>
                <p style="font-size:12px;color:var(--muted);">${esc(v.description)}</p>
              </div>
            </div>
          `).join("") || `<div class="empty-state">No videos uploaded yet.</div>`}
        </div>

        <h3 style="font-family:'Playfair Display',serif;margin-bottom:12px;">Study Notes & PDFs (${data.notes.length})</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Title</th><th>Description</th><th>Uploaded By</th><th>Link</th></tr></thead>
            <tbody>
              ${data.notes.map((n) => `
                <tr>
                  <td><strong>${esc(n.title)}</strong></td>
                  <td>${esc(n.description)}</td>
                  <td>${esc(n.uploaded_by_name || "Trainer")}</td>
                  <td><a class="btn-sm primary" href="${esc(n.url)}" target="_blank" rel="noopener">Open Note ↗</a></td>
                </tr>
              `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);">No notes uploaded yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  async function viewAssignments(body) {
    const data = await api("/api/student/assignments");
    const list = data.assignments || [];
    const submitted = list.filter((a) => a.submission_id);

    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Active Assignments (${list.length})</h2></div>
        ${list.length ? list.map((a) => `
          <div class="panel" style="background:var(--warm-card);margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;">
              <div style="flex:1;min-width:240px;">
                <span class="badge badge-red">${esc(a.course_title)}</span>
                <h3 style="font-family:'Playfair Display',serif;font-size:20px;margin:8px 0 4px;">${esc(a.title)}</h3>
                <p style="font-size:13px;color:var(--muted);">${esc(a.description)}</p>
              </div>
              <div style="text-align:right;min-width:170px;">
                <div style="background:var(--blush);padding:8px 14px;border-radius:10px;border:1px solid #fecdd3;margin-bottom:10px;">
                  <div style="font-size:10px;font-weight:800;color:var(--red);">END DATE</div>
                  <div style="font-size:14px;font-weight:800;">${esc(a.due_date)}</div>
                </div>
                <button class="primary-btn" data-submit-asg="${a.id}" data-asg-title="${esc(a.title)}">${a.submission_id ? "Update Submission" : "Submit Assignment"}</button>
              </div>
            </div>
            ${a.submission_id ? `
              <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);font-size:12px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;">
                ${statusBadge(a.sub_status)}
                <span>Submitted: <strong>${esc(a.submitted_at)}</strong></span>
                ${a.marks !== null && a.marks !== undefined ? `<span>Marks: <strong>${a.marks} / ${a.max_marks}</strong></span>` : ""}
                ${a.feedback ? `<span>Feedback: <em>"${esc(a.feedback)}"</em></span>` : ""}
              </div>
            ` : ""}
          </div>
        `).join("") : `<div class="empty-state"><strong>No assignments yet</strong>Your trainer will post assignments here.</div>`}
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Your Submissions (${submitted.length})</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Assignment</th><th>Course</th><th>Submitted On</th><th>Status</th><th>Marks</th><th>File / Link</th></tr></thead>
            <tbody>
              ${submitted.map((s) => `
                <tr>
                  <td><strong>${esc(s.title)}</strong></td>
                  <td>${esc(s.course_title)}</td>
                  <td>${esc(s.submitted_at)}</td>
                  <td>${statusBadge(s.sub_status)}</td>
                  <td>${s.marks !== null && s.marks !== undefined ? `<strong>${s.marks}/${s.max_marks}</strong>` : "-"}</td>
                  <td>
                    ${s.submission_url ? `<a href="${esc(s.submission_url)}" target="_blank" rel="noopener" class="btn-sm">Link ↗</a>` : ""}
                    ${s.file_name ? `<a href="/api/uploads/${esc(s.file_name)}" target="_blank" rel="noopener" class="btn-sm">File ↓</a>` : ""}
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No submissions yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-submit-asg]").forEach((btn) => {
      btn.onclick = () => openModal(`Submit: ${btn.dataset.asgTitle}`, `
        <form id="subAsgForm">
          <div class="form-field"><label>Work / Answer Notes</label><textarea id="subNotes" rows="3" placeholder="Summarize what you built..."></textarea></div>
          <div class="form-field"><label>GitHub / Drive / Live URL (optional)</label><input id="subUrl" placeholder="https://github.com/..."></div>
          <div class="form-field"><label>Upload File (PDF, ZIP, PNG, DOCX - optional)</label><input type="file" id="subFile"></div>
          <div class="modal-actions">
            <button type="button" class="outline-btn" id="cancelSub">Cancel</button>
            <button type="submit" class="primary-btn">Submit Now ✓</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#cancelSub").onclick = closeModal;
          root.querySelector("#subAsgForm").onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData();
            fd.append("notes", root.querySelector("#subNotes").value);
            fd.append("submission_url", root.querySelector("#subUrl").value);
            const f = root.querySelector("#subFile").files[0];
            if (f) fd.append("file", f);
            try {
              const res = await api(`/api/student/assignments/${btn.dataset.submitAsg}/submit`, { method: "POST", body: fd });
              closeModal();
              toast(res.message, "success");
              render();
            } catch (err) {
              toast(err.message, "error");
            }
          };
        },
      });
    });
  }

  async function viewAttendance(body, month = "") {
    const data = await api(`/api/student/attendance${month ? `?month=${encodeURIComponent(month)}` : ""}`);
    const pct = data.overall_pct;
    const radius = 70;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (pct / 100) * circumference;

    body.innerHTML = `
      <div class="two-col">
        <div class="panel">
          <div class="panel-head">
            <h2>Attendance Report</h2>
            <select id="attMonthSel" style="height:36px;padding:0 10px;border-radius:8px;border:1px solid var(--border);">
              <option value="">All Months</option>
              ${(data.months || []).map((m) => `<option value="${esc(m)}" ${m === month ? "selected" : ""}>${esc(m)}</option>`).join("")}
            </select>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Date</th><th>Course</th><th>Status</th><th>Remarks</th></tr></thead>
              <tbody>
                ${data.records.map((r) => `
                  <tr>
                    <td><strong>${esc(r.session_date)}</strong></td>
                    <td>${esc(r.course_title)}</td>
                    <td>${statusBadge(r.status)}</td>
                    <td>${esc(r.remarks || "-")}</td>
                  </tr>
                `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);">No attendance records yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel" style="text-align:center;">
          <h3>Overall Attendance</h3>
          <div class="donut-wrap">
            <svg class="donut-svg" viewBox="0 0 180 180">
              <circle class="donut-track" cx="90" cy="90" r="${radius}"></circle>
              <circle class="donut-fill ${pct < 75 ? "warn" : ""}" cx="90" cy="90" r="${radius}"
                stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"></circle>
            </svg>
            <div class="donut-center"><strong>${pct}%</strong><span>Overall</span></div>
          </div>
          <p style="font-size:13px;font-weight:700;color:var(--muted);">${data.present} Present / Late out of ${data.total} classes</p>
          <div style="margin-top:12px;">
            ${data.eligible_75
              ? `<span class="badge badge-green">✓ Meets 75% Certificate Rule</span>`
              : `<span class="badge badge-red">⚠ Below 75% Attendance Rule</span>`}
          </div>
        </div>
      </div>
    `;
    body.querySelector("#attMonthSel").onchange = (e) => viewAttendance(body, e.target.value);
  }

  async function viewClasses(body) {
    const data = await api("/api/student/classes");
    const list = data.classes || [];
    const live = list.find((c) => c.is_live) || list[0];
    const upcoming = list.filter((c) => c !== live);

    body.innerHTML = `
      <div class="two-col">
        <div>
          ${live ? `
            <div class="meet-hero">
              <div class="meet-badge">${live.is_live ? "● LIVE SESSION NOW" : "NEXT SCHEDULED CLASS"}</div>
              <div class="meet-icon">📹</div>
              <h2 style="font-family:'Playfair Display',serif;font-size:28px;">Google Meet</h2>
              <p style="font-size:16px;font-weight:700;margin-top:8px;">${esc(live.title)}</p>
              <p style="font-size:13px;color:var(--muted);margin:6px 0 18px;">${esc(live.course_title)} • ${esc(live.session_date)} • ${esc(live.session_time)}</p>
              <a href="${esc(live.meet_link)}" target="_blank" rel="noopener" class="primary-btn" style="min-width:220px;">Join Meeting ↗</a>
            </div>
          ` : `<div class="empty-state"><strong>No live classes scheduled yet</strong>Enroll in a course or check back soon.</div>`}
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Upcoming Classes</h3></div>
          ${upcoming.map((c) => `
            <div style="padding:14px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;background:var(--warm-card);">
              <span class="badge badge-red">${esc(c.course_title)}</span>
              <strong style="display:block;margin-top:6px;font-size:14px;">${esc(c.title)}</strong>
              <p style="font-size:12px;color:var(--muted);margin:4px 0 10px;">📅 ${esc(c.session_date)} • ⏰ ${esc(c.session_time)}</p>
              <a href="${esc(c.meet_link)}" target="_blank" rel="noopener" class="btn-sm primary">Join Meet ↗</a>
            </div>
          `).join("") || `<p style="font-size:13px;color:var(--muted);">No additional upcoming sessions.</p>`}
        </div>
      </div>
    `;
  }

  async function viewProjects(body) {
    const [projRes, courseRes] = await Promise.all([api("/api/student/projects"), api("/api/student/courses")]);
    const projects = projRes.projects || [];
    const courses = courseRes.enrolled || [];

    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>My Project Details</h2>
          <button class="primary-btn" id="addProjBtn">+ Upload Project Update</button>
        </div>
        ${projects.length ? projects.map((p) => `
          <div class="project-showcase" style="margin-bottom:16px;">
            ${p.image_url ? `<img class="project-thumb" src="${esc(p.image_url)}" alt="${esc(p.title)}">` : `<div class="project-thumb">💻</div>`}
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <h3 style="font-family:'Playfair Display',serif;font-size:24px;">${esc(p.title)}</h3>
                ${statusBadge(p.status)}
              </div>
              <p style="font-size:12px;color:var(--muted);margin:4px 0 10px;">Course: <strong>${esc(p.course_title || "General")}</strong> • Last Updated: ${esc(p.updated_at)}</p>
              <p style="font-size:13px;color:var(--black);margin-bottom:10px;">${esc(p.description)}</p>
              ${p.trainer_feedback ? `<div style="padding:8px 12px;border-radius:8px;background:var(--blush);font-size:12px;margin-bottom:10px;"><strong>Trainer Feedback:</strong> ${esc(p.trainer_feedback)}</div>` : ""}
              <div class="btn-group">
                ${p.repo_url ? `<a href="${esc(p.repo_url)}" target="_blank" rel="noopener" class="btn-sm">GitHub ↗</a>` : ""}
                ${p.demo_url ? `<a href="${esc(p.demo_url)}" target="_blank" rel="noopener" class="btn-sm">Live Demo ↗</a>` : ""}
                <button class="btn-sm primary" data-edit-proj="${p.id}">Upload Update</button>
                <button class="btn-sm danger" data-del-proj="${p.id}">Delete</button>
              </div>
            </div>
          </div>
        `).join("") : `<div class="empty-state"><strong>No project added yet</strong>Click "Upload Project Update" to showcase your work.</div>`}
      </div>
    `;

    const openProjModal = (proj = null) => {
      openModal(proj ? "Update Project" : "Add New Project", `
        <form id="projForm">
          <div class="form-field"><label>Project Title</label><input id="pTitle" required value="${esc(proj?.title || "")}"></div>
          <div class="form-row">
            <div class="form-field"><label>Course</label><select id="pCourse"><option value="">General</option>${courses.map((c) => `<option value="${c.id}" ${proj?.course_id === c.id ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></div>
            <div class="form-field"><label>Status</label><select id="pStatus">${["Not Started", "In Progress", "Under Review", "Completed"].map((s) => `<option ${proj?.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>
          </div>
          <div class="form-field"><label>Description / Latest Update</label><textarea id="pDesc" rows="3">${esc(proj?.description || "")}</textarea></div>
          <div class="form-row">
            <div class="form-field"><label>GitHub Repo URL</label><input id="pRepo" value="${esc(proj?.repo_url || "")}" placeholder="https://github.com/..."></div>
            <div class="form-field"><label>Demo URL</label><input id="pDemo" value="${esc(proj?.demo_url || "")}" placeholder="https://..."></div>
          </div>
          <div class="form-field"><label>Screenshot Image (optional)</label><input type="file" id="pImg" accept="image/*"></div>
          <div class="modal-actions">
            <button type="button" class="outline-btn" id="cancelProj">Cancel</button>
            <button type="submit" class="primary-btn">Save Update ✓</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#cancelProj").onclick = closeModal;
          root.querySelector("#projForm").onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData();
            if (proj?.id) fd.append("id", proj.id);
            fd.append("title", root.querySelector("#pTitle").value);
            fd.append("course_id", root.querySelector("#pCourse").value);
            fd.append("status", root.querySelector("#pStatus").value);
            fd.append("description", root.querySelector("#pDesc").value);
            fd.append("repo_url", root.querySelector("#pRepo").value);
            fd.append("demo_url", root.querySelector("#pDemo").value);
            const f = root.querySelector("#pImg").files[0];
            if (f) fd.append("image", f);
            try {
              const res = await api("/api/student/projects", { method: "POST", body: fd });
              closeModal();
              toast(res.message, "success");
              render();
            } catch (err) {
              toast(err.message, "error");
            }
          };
        },
      });
    };

    body.querySelector("#addProjBtn").onclick = () => openProjModal(null);
    body.querySelectorAll("[data-edit-proj]").forEach((btn) => {
      btn.onclick = () => openProjModal(projects.find((p) => p.id === Number(btn.dataset.editProj)));
    });
    body.querySelectorAll("[data-del-proj]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this project?")) return;
        await api(`/api/student/projects/${btn.dataset.delProj}`, { method: "DELETE" });
        toast("Project deleted.", "info");
        render();
      };
    });
  }

  async function viewCertificates(body) {
    const data = await api("/api/student/certificates");
    const items = data.items || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>My Certificates</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Course</th><th>Progress</th><th>Attendance</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${items.map((r) => `
                <tr>
                  <td><strong>${esc(r.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(r.duration)}</div></td>
                  <td><span class="badge ${r.progress_pct >= 100 ? "badge-green" : "badge-amber"}">${r.progress_pct}%</span></td>
                  <td><span class="badge ${r.attendance_pct >= 75 ? "badge-green" : "badge-red"}">${r.attendance_pct}%</span></td>
                  <td>${r.cert_status ? statusBadge(r.cert_status) : (r.eligible ? `<span class="badge badge-blue">Eligible</span>` : `<span class="badge badge-gray">Complete 100% & 75% Att.</span>`)}</td>
                  <td>
                    ${r.cert_status === "approved"
                      ? `<button class="btn-sm primary" data-view-cert="${esc(r.cert_code)}" data-cert-title="${esc(r.title)}" data-cert-date="${esc(r.approved_at || "")}">Download / Print Certificate</button>`
                      : r.cert_status === "requested"
                        ? `<span style="font-size:12px;color:var(--muted);">Awaiting Admin Approval</span>`
                        : `<button class="btn-sm" data-req-cert="${r.course_id}">Request Certificate</button>`}
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">Enroll in a course to earn certificates.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-req-cert]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await api("/api/student/certificates/request", { method: "POST", body: { course_id: Number(btn.dataset.reqCert) } });
          toast(res.message, "success");
          render();
        } catch (err) { toast(err.message, "error"); }
      };
    });
    body.querySelectorAll("[data-view-cert]").forEach((btn) => {
      btn.onclick = () => openModal("Verified Certificate", `
        <div class="certificate-paper">
          <div style="font-weight:800;letter-spacing:2px;font-size:12px;color:var(--crimson);">PLACIFY INSTITUTE • SHAPING YOUR SKILLS FOR SUCCESS</div>
          <h2>Certificate of Completion</h2>
          <p style="font-size:14px;color:var(--muted);margin-top:14px;">This proudly certifies that</p>
          <h1>${esc(data.student_name)}</h1>
          <p style="font-size:15px;color:var(--black);max-width:460px;margin:10px auto;">has successfully completed the <strong>${esc(btn.dataset.certTitle)}</strong> program with practical assignments and verified attendance.</p>
          <div class="certificate-meta">
            <span>Certificate ID: ${esc(btn.dataset.viewCert)}</span>
            <span>Issued: ${esc((btn.dataset.certDate || "").slice(0, 10))}</span>
          </div>
        </div>
        <div class="modal-actions">
          <button class="outline-btn" onclick="Placify.closeModal()">Close</button>
          <button class="primary-btn" onclick="window.print()">Print / Save PDF ↗</button>
        </div>
      `, { wide: true });
    });
  }

  async function viewJobs(body) {
    const data = await api("/api/student/jobs");
    const jobs = data.jobs || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Open Placement Jobs (${jobs.length})</h2></div>
        <div class="my-courses-grid">
          ${jobs.map((j) => `
            <div class="my-course-card">
              <div class="mc-body">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge badge-blue">${esc(j.job_type)}</span>
                  <strong style="color:var(--green);font-size:13px;">${esc(j.package_lpa)}</strong>
                </div>
                <h3 style="font-family:'Playfair Display',serif;font-size:20px;">${esc(j.title)}</h3>
                <div style="font-size:13px;font-weight:700;color:var(--red);">${esc(j.company)} • ${esc(j.location)}</div>
                <p style="font-size:12px;color:var(--muted);">${esc(j.description)}</p>
                <div style="font-size:11px;color:var(--muted);">Skills: ${esc(j.skills)}</div>
                <div style="font-size:11px;color:var(--muted);">Deadline: ${esc(j.deadline || "Open")}</div>
                ${j.app_status
                  ? `<div>${statusBadge(j.app_status)}</div>`
                  : `<button class="primary-btn" data-apply-job="${j.id}">Apply Now ↗</button>`}
              </div>
            </div>
          `).join("") || `<div class="empty-state">No open jobs posted right now. Check back soon!</div>`}
        </div>
      </div>
    `;
    body.querySelectorAll("[data-apply-job]").forEach((btn) => {
      btn.onclick = async () => {
        try {
          const res = await api(`/api/student/jobs/${btn.dataset.applyJob}/apply`, { method: "POST" });
          toast(res.message, "success");
          render();
        } catch (err) { toast(err.message, "error"); }
      };
    });
  }

  async function viewProfile(body) {
    const user = getUser() || {};
    const payData = await api("/api/student/payments");
    body.innerHTML = `
      <div class="two-col">
        <div class="panel">
          <div class="panel-head"><h2>My Profile</h2></div>
          <form id="profForm">
            <div class="form-row">
              <div class="form-field"><label>Full Name</label><input id="pfName" value="${esc(user.name)}" required></div>
              <div class="form-field"><label>Phone</label><input id="pfPhone" value="${esc(user.phone || "")}"></div>
            </div>
            <div class="form-row">
              <div class="form-field"><label>College</label><input id="pfCollege" value="${esc(user.college || "")}"></div>
              <div class="form-field"><label>Department</label><input id="pfDept" value="${esc(user.department || "")}"></div>
            </div>
            <div class="form-row">
              <div class="form-field"><label>Degree</label><input id="pfDegree" value="${esc(user.degree || "")}"></div>
              <div class="form-field"><label>Year of Study</label><input id="pfYear" value="${esc(user.year_of_study || "")}"></div>
            </div>
            <div class="form-field"><label>Bio / Skills</label><textarea id="pfBio" rows="2">${esc(user.bio || "")}</textarea></div>
            <button type="submit" class="primary-btn">Save Profile Changes</button>
          </form>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Account Details</h3></div>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Email:</strong> ${esc(user.email)}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Roll No:</strong> ${esc(user.roll_no || "-")}</p>
          <p style="font-size:13px;margin-bottom:8px;"><strong>Role:</strong> ${esc(user.role)}</p>
          <p style="font-size:13px;"><strong>Status:</strong> ${statusBadge(user.status)}</p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Payments & Receipts</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Receipt No</th><th>Course</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th><th>PDF</th></tr></thead>
            <tbody>
              ${(payData.payments || []).map((p, idx) => `
                <tr>
                  <td><strong>${esc(p.receipt_no)}</strong></td>
                  <td>${esc(p.course_title)}</td>
                  <td><strong>${formatINR(p.amount)}</strong></td>
                  <td>${esc(p.method)}</td>
                  <td>${statusBadge(p.status)}</td>
                  <td>${esc((p.paid_at || "").slice(0, 10))}</td>
                  <td><button class="btn-sm primary" data-open-rcpt="${idx}">Receipt PDF</button></td>
                </tr>
              `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No payment records yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-open-rcpt]").forEach((btn) => {
      btn.onclick = () => window.PlacifyFeatures.openReceiptModal(payData.payments[Number(btn.dataset.openRcpt)]);
    });
    body.querySelector("#profForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/profile", {
          method: "PUT",
          body: {
            name: body.querySelector("#pfName").value,
            phone: body.querySelector("#pfPhone").value,
            college: body.querySelector("#pfCollege").value,
            department: body.querySelector("#pfDept").value,
            degree: body.querySelector("#pfDegree").value,
            year_of_study: body.querySelector("#pfYear").value,
            bio: body.querySelector("#pfBio").value,
          },
        });
        updateUser(res.user);
        toast(res.message, "success");
        render();
      } catch (err) { toast(err.message, "error"); }
    };
  }

  return { mount };
})();
