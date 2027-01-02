/* Placify Admin & Owner Portal — Full CRUD for Students (+CSV Import), Courses (+Syllabus Modules), Staff/Admins, Batches, Payments, Certs, Enquiries, Notices, Reports */
window.AdminPortal = (function () {
  const { esc, formatINR, api, toast, openModal, closeModal, onRealtime, downloadCsv, statusBadge, getUser } = window.Placify;

  let activeTab = "dashboard";
  let unsubscribe = null;

  function navItems() {
    return [
      { key: "dashboard", icon: "⌂", label: "Dashboard" },
      { key: "students", icon: "👥", label: "Students" },
      { key: "courses", icon: "▤", label: "Courses & Syllabus" },
      { key: "staff", icon: "🎓", label: getUser()?.role === "owner" ? "Trainers, HR & Admins" : "Trainers & HR" },
      { key: "batches", icon: "◷", label: "Batches" },
      { key: "payments", icon: "₹", label: "Payments" },
      { key: "reminders", icon: "🔔", label: "Reminders" },
      { key: "quizzes", icon: "❓", label: "Quizzes" },
      { key: "certificates", icon: "★", label: "Certificates" },
      { key: "enquiries", icon: "✉", label: "Enquiries" },
      { key: "notices", icon: "📣", label: "Notices" },
      { key: "chat", icon: "💬", label: "Messages & Chat" },
      { key: "reports", icon: "📊", label: "Reports" },
    ];
  }

  const TITLES = {
    dashboard: "Admin Overview",
    students: "Manage Students",
    courses: "Manage Courses & Syllabus",
    staff: "Manage Staff Accounts",
    batches: "Manage Batches",
    payments: "Payments & Receipts",
    reminders: "Fee & Attendance Reminders",
    quizzes: "Manage MCQ Quizzes",
    certificates: "Certificate Approvals",
    enquiries: "Website Enquiries",
    notices: "Notices & Announcements",
    chat: "Messages & Doubt Discussion",
    reports: "Reports & CSV Exports",
  };

  function mount(tab = "dashboard") {
    activeTab = tab;
    if (unsubscribe) unsubscribe();
    unsubscribe = onRealtime((ev) => {
      if (activeTab === "chat") return;
      if (ev.topic === "chat") return;
      render();
    });
    render();
  }

  async function render() {
    const role = getUser()?.role === "owner" ? "Owner" : "Admin";
    window.PlacifyApp.renderDashShell({
      roleLabel: role,
      navItems: navItems(),
      activeKey: activeTab,
      title: activeTab === "dashboard" ? `${role} Dashboard` : (TITLES[activeTab] || "Admin"),
      onNav: (k) => { activeTab = k; render(); },
      contentHtml: `<div class="empty-state">Loading live console...</div>`,
    });
    const body = document.getElementById("dashBody");
    try {
      if (activeTab === "dashboard") await viewDashboard(body);
      else if (activeTab === "students") await viewStudents(body);
      else if (activeTab === "courses") await viewCourses(body);
      else if (activeTab === "staff") await viewStaff(body);
      else if (activeTab === "batches") await viewBatches(body);
      else if (activeTab === "payments") await viewPayments(body);
      else if (activeTab === "reminders") await window.PlacifyFeatures.mountAdminReminders(body);
      else if (activeTab === "quizzes") { const cr = await api("/api/admin/courses"); await window.PlacifyFeatures.mountManageQuizzes(body, cr.courses || []); }
      else if (activeTab === "certificates") await viewCertificates(body);
      else if (activeTab === "enquiries") await viewEnquiries(body);
      else if (activeTab === "notices") await viewNotices(body);
      else if (activeTab === "chat") await window.PlacifyChat.mount(body, "support");
      else if (activeTab === "reports") viewReports(body);
    } catch (err) {
      body.innerHTML = `<div class="empty-state"><strong>Error loading view</strong>${esc(err.message)}</div>`;
    }
  }

  async function viewDashboard(body) {
    const data = await api("/api/admin/dashboard");
    const k = data.kpis;
    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card tint-red"><div class="kpi-label">Total Students</div><div class="kpi-val">${k.students}</div><div class="kpi-sub">${k.enrollments} enrollments</div></div>
        <div class="kpi-card tint-green"><div class="kpi-label">Revenue Collected</div><div class="kpi-val">${formatINR(k.total_revenue)}</div><div class="kpi-sub">Pending: ${formatINR(k.pending_fees)}</div></div>
        <div class="kpi-card tint-blue"><div class="kpi-label">Active Courses</div><div class="kpi-val">${k.courses}</div><div class="kpi-sub">${k.trainers} trainers</div></div>
        <div class="kpi-card tint-amber"><div class="kpi-label">Action Needed</div><div class="kpi-val">${k.new_enquiries + k.pending_certs}</div><div class="kpi-sub">${k.new_enquiries} enquiries • ${k.pending_certs} certs</div></div>
      </div>

      <div class="equal-col">
        <div class="panel">
          <div class="panel-head"><h3>Course Enrollments & Revenue</h3></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Course</th><th>Enrolled</th><th>Fee</th><th>Revenue</th></tr></thead>
              <tbody>
                ${(data.course_breakdown || []).map((c) => `
                  <tr><td><strong>${esc(c.title)}</strong></td><td>${c.enrolled}</td><td>${formatINR(c.fee)}</td><td><strong>${formatINR(c.revenue)}</strong></td></tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>Recent Website Enquiries</h3><button class="btn-sm" id="jumpEnqBtn">View All →</button></div>
          ${(data.recent_enquiries || []).map((e) => `
            <div style="padding:10px 0;border-bottom:1px solid var(--border-soft);display:flex;justify-content:space-between;gap:10px;">
              <div><strong style="font-size:13px;">${esc(e.name)}</strong> — <span style="font-size:12px;color:var(--red);">${esc(e.course)}</span><div style="font-size:11px;color:var(--muted);">${esc(e.phone)} • ${esc(e.email)}</div></div>
              ${statusBadge(e.status)}
            </div>
          `).join("") || `<p style="font-size:13px;color:var(--muted);">No enquiries yet.</p>`}
        </div>
      </div>
    `;
    body.querySelector("#jumpEnqBtn")?.addEventListener("click", () => { activeTab = "enquiries"; render(); });
  }

  async function viewStudents(body, q = "") {
    const [res, courseRes] = await Promise.all([
      api(`/api/admin/students?limit=100&q=${encodeURIComponent(q)}`),
      api("/api/admin/courses"),
    ]);
    const list = res.students || [];
    const courses = courseRes.courses || [];

    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>Students (${res.total})</h2>
          <div class="btn-group">
            <button class="outline-btn" id="importCsvBtn">⇪ Import CSV</button>
            <button class="primary-btn" id="addStuBtn">+ Add Student</button>
          </div>
        </div>
        <div class="filter-bar">
          <input type="search" id="stuSearch" placeholder="Search name, email, phone, roll no..." value="${esc(q)}" style="flex:1;min-width:220px;">
          <button class="btn-sm" id="stuSearchBtn">Search</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Student</th><th>Roll No</th><th>Phone</th><th>Courses</th><th>Attendance</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map((s) => `
                <tr>
                  <td><strong>${esc(s.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.email)}</div></td>
                  <td>${esc(s.roll_no || "-")}</td>
                  <td>${esc(s.phone || "-")}</td>
                  <td>${esc(s.courses_text || "None")}</td>
                  <td>${s.attendance_pct !== null ? `<span class="badge ${s.attendance_pct >= 75 ? "badge-green" : "badge-red"}">${s.attendance_pct}%</span>` : "-"}</td>
                  <td>${statusBadge(s.status)}</td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-edit-stu="${s.id}">Edit</button>
                      <button class="btn-sm danger" data-del-stu="${s.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No students found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    body.querySelector("#stuSearchBtn").onclick = () => viewStudents(body, body.querySelector("#stuSearch").value);
    const openStuModal = (stu = null) => {
      openModal(stu ? "Edit Student" : "Add New Student", `
        <form id="stuForm">
          <div class="form-row">
            <div class="form-field"><label>Full Name</label><input id="sName" required value="${esc(stu?.name || "")}"></div>
            <div class="form-field"><label>Email</label><input type="email" id="sEmail" required value="${esc(stu?.email || "")}"></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>Phone</label><input id="sPhone" value="${esc(stu?.phone || "")}"></div>
            <div class="form-field"><label>Roll No</label><input id="sRoll" value="${esc(stu?.roll_no || "")}"></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>College</label><input id="sCollege" value="${esc(stu?.college || "")}"></div>
            <div class="form-field"><label>Department</label><input id="sDept" value="${esc(stu?.department || "")}"></div>
          </div>
          ${stu
            ? `<div class="form-field"><label>Status</label><select id="sStatus"><option value="active" ${stu.status === "active" ? "selected" : ""}>active</option><option value="inactive" ${stu.status === "inactive" ? "selected" : ""}>inactive</option></select></div>`
            : `<div class="form-row">
                 <div class="form-field"><label>Enroll Course</label><select id="sCourse"><option value="">None</option>${courses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></div>
                 <div class="form-field"><label>Initial Password</label><input type="password" id="sPw" value="Placify@123"></div>
               </div>`}
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">Save Student ✓</button>
          </div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#stuForm").onsubmit = async (e) => {
            e.preventDefault();
            const payload = {
              name: root.querySelector("#sName").value,
              email: root.querySelector("#sEmail").value,
              phone: root.querySelector("#sPhone").value,
              roll_no: root.querySelector("#sRoll").value,
              college: root.querySelector("#sCollege").value,
              department: root.querySelector("#sDept").value,
            };
            if (stu) {
              payload.status = root.querySelector("#sStatus").value;
              await api(`/api/admin/students/${stu.id}`, { method: "PUT", body: payload });
              toast("Student updated!", "success");
            } else {
              payload.course_id = root.querySelector("#sCourse").value || null;
              payload.password = root.querySelector("#sPw").value;
              await api("/api/admin/students", { method: "POST", body: payload });
              toast("Student added!", "success");
            }
            closeModal();
            render();
          };
        },
      });
    };

    body.querySelector("#addStuBtn").onclick = () => openStuModal(null);
    body.querySelector("#importCsvBtn").onclick = () => openModal("Bulk Import Students (CSV)", `
      <p style="font-size:12px;color:var(--muted);margin-bottom:12px;">Format header: <code>name,email,phone,course,college,department</code>. Duplicate emails and invalid rows are safely skipped and reported.</p>
      <form id="csvForm">
        <div class="form-field"><label>Upload CSV File</label><input type="file" id="csvFile" accept=".csv,text/csv"></div>
        <div class="form-field"><label>Or Paste CSV Rows</label><textarea id="csvText" rows="5" placeholder="name,email,phone,course&#10;Ravi Kumar,ravi@example.com,9876543210,Java Full Stack"></textarea></div>
        <div class="modal-actions">
          <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
          <button type="submit" class="primary-btn">Validate & Import ✓</button>
        </div>
      </form>
    `, {
      onOpen: (root) => {
        root.querySelector("#csvForm").onsubmit = async (e) => {
          e.preventDefault();
          try {
            const f = root.querySelector("#csvFile").files[0];
            let r;
            if (f) {
              const fd = new FormData(); fd.append("file", f);
              r = await api("/api/admin/students/import-csv", { method: "POST", body: fd });
            } else {
              r = await api("/api/admin/students/import-csv", { method: "POST", body: { csv_text: root.querySelector("#csvText").value } });
            }
            toast(r.message, "success");
            if (r.errors?.length) alert("Skipped rows:\n" + r.errors.join("\n"));
            closeModal();
            render();
          } catch (err) { toast(err.message, "error"); }
        };
      },
    });
    body.querySelectorAll("[data-edit-stu]").forEach((btn) => {
      btn.onclick = () => openStuModal(list.find((x) => x.id === Number(btn.dataset.editStu)));
    });
    body.querySelectorAll("[data-del-stu]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Permanently remove this student?")) return;
        await api(`/api/admin/students/${btn.dataset.delStu}`, { method: "DELETE" });
        toast("Student deleted.", "info");
        render();
      };
    });
  }

  async function viewCourses(body) {
    const [courseRes, staffRes] = await Promise.all([api("/api/admin/courses"), api("/api/admin/staff?role=trainer")]);
    const list = courseRes.courses || [];
    const trainers = staffRes.staff || [];

    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>Courses & Syllabus (${list.length})</h2>
          <button class="primary-btn" id="addCourseBtn">+ Add New Course</button>
        </div>
        ${list.map((c) => `
          <div class="panel" style="background:var(--warm-card);margin-bottom:16px;">
            <div class="panel-head">
              <div>
                <span class="badge badge-red">${esc(c.category)}</span>
                <h3 style="margin-top:4px;">${esc(c.title)} — ${formatINR(c.fee)}</h3>
                <div style="font-size:12px;color:var(--muted);">${esc(c.duration)} • ${esc(c.level)} • Trainer: ${esc(c.trainer_name || "-")} • ${c.enrolled_count} enrolled</div>
              </div>
              <div class="btn-group">
                <button class="btn-sm primary" data-add-mod="${c.id}">+ Add Module</button>
                <button class="btn-sm" data-edit-course="${c.id}">Edit Course</button>
                <button class="btn-sm danger" data-del-course="${c.id}">Delete</button>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>#</th><th>Module Title</th><th>Hours</th><th>Actions</th></tr></thead>
                <tbody>
                  ${(c.modules || []).map((m) => `
                    <tr>
                      <td>${m.module_no}</td>
                      <td><strong>${esc(m.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(m.description)}</div></td>
                      <td>${m.duration_hours} hrs</td>
                      <td><button class="btn-sm danger" data-del-mod="${m.id}">Delete</button></td>
                    </tr>
                  `).join("") || `<tr><td colspan="4" style="text-align:center;color:var(--muted);">No modules yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        `).join("")}
      </div>
    `;

    const openCourseModal = (c = null) => {
      openModal(c ? "Edit Course" : "Add Course (Publishes Live!)", `
        <form id="courseForm">
          <div class="form-row">
            <div class="form-field"><label>Title</label><input id="cTitle" required value="${esc(c?.title || "")}"></div>
            <div class="form-field"><label>Category</label><input id="cCat" value="${esc(c?.category || "PROGRAMMING")}"></div>
          </div>
          <div class="form-field"><label>Short Description</label><input id="cShort" value="${esc(c?.short_desc || "")}"></div>
          <div class="form-field"><label>Full Description</label><textarea id="cDesc" rows="2">${esc(c?.description || "")}</textarea></div>
          <div class="form-row">
            <div class="form-field"><label>Duration</label><input id="cDur" value="${esc(c?.duration || "3 Months")}"></div>
            <div class="form-field"><label>Fee (INR)</label><input type="number" id="cFee" value="${c?.fee ?? 4999}"></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>Level</label><input id="cLvl" value="${esc(c?.level || "Beginner - Advanced")}"></div>
            <div class="form-field"><label>Language</label><input id="cLang" value="${esc(c?.language || "English / Tamil")}"></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>End Date</label><input id="cEnd" value="${esc(c?.end_date || "30 Mar 2027")}"></div>
            <div class="form-field"><label>Trainer</label><select id="cTr"><option value="">Unassigned</option>${trainers.map((t) => `<option value="${t.id}" ${c?.trainer_id === t.id ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>Badge Text (2 chars)</label><input id="cIcon" value="${esc(c?.icon_label || "CR")}"></div>
            <div class="form-field"><label>Color</label><input type="color" id="cCol" value="${esc(c?.accent_color || "#c91424")}"></div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;"><input type="checkbox" id="cFeat" ${c?.is_featured ? "checked" : ""}> Highlight Dark Card on Home Page</label>
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">Save & Publish Live ✓</button>
          </div>
        </form>
      `, {
        wide: true,
        onOpen: (root) => {
          root.querySelector("#courseForm").onsubmit = async (e) => {
            e.preventDefault();
            const payload = {
              title: root.querySelector("#cTitle").value,
              category: root.querySelector("#cCat").value,
              short_desc: root.querySelector("#cShort").value,
              description: root.querySelector("#cDesc").value,
              duration: root.querySelector("#cDur").value,
              fee: Number(root.querySelector("#cFee").value),
              level: root.querySelector("#cLvl").value,
              language: root.querySelector("#cLang").value,
              end_date: root.querySelector("#cEnd").value,
              trainer_id: root.querySelector("#cTr").value || null,
              icon_label: root.querySelector("#cIcon").value,
              accent_color: root.querySelector("#cCol").value,
              is_featured: root.querySelector("#cFeat").checked,
            };
            if (c) await api(`/api/admin/courses/${c.id}`, { method: "PUT", body: payload });
            else await api("/api/admin/courses", { method: "POST", body: payload });
            closeModal();
            toast("Course saved & updated live across all users!", "success");
            render();
          };
        },
      });
    };

    body.querySelector("#addCourseBtn").onclick = () => openCourseModal(null);
    body.querySelectorAll("[data-edit-course]").forEach((btn) => {
      btn.onclick = () => openCourseModal(list.find((x) => x.id === Number(btn.dataset.editCourse)));
    });
    body.querySelectorAll("[data-del-course]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this course and its syllabus?")) return;
        await api(`/api/admin/courses/${btn.dataset.delCourse}`, { method: "DELETE" });
        toast("Course deleted.", "info");
        render();
      };
    });
    body.querySelectorAll("[data-add-mod]").forEach((btn) => {
      btn.onclick = () => openModal("Add Syllabus Module", `
        <form id="modForm">
          <div class="form-field"><label>Module Title</label><input id="mTitle" required placeholder="Module 6 - Spring Boot Intro"></div>
          <div class="form-field"><label>Description</label><textarea id="mDesc" rows="2"></textarea></div>
          <div class="form-field"><label>Duration (hours)</label><input type="number" step="0.5" id="mHrs" value="4"></div>
          <div class="modal-actions"><button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button><button type="submit" class="primary-btn">Add Module ✓</button></div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#modForm").onsubmit = async (e) => {
            e.preventDefault();
            await api(`/api/admin/courses/${btn.dataset.addMod}/modules`, {
              method: "POST",
              body: { title: root.querySelector("#mTitle").value, description: root.querySelector("#mDesc").value, duration_hours: Number(root.querySelector("#mHrs").value) },
            });
            closeModal();
            toast("Module added live!", "success");
            render();
          };
        },
      });
    });
    body.querySelectorAll("[data-del-mod]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this module?")) return;
        await api(`/api/admin/modules/${btn.dataset.delMod}`, { method: "DELETE" });
        toast("Module removed.", "info");
        render();
      };
    });
  }

  async function viewStaff(body) {
    const isOwner = getUser()?.role === "owner";
    const [staffRes, courseRes] = await Promise.all([api("/api/admin/staff"), api("/api/public/courses")]);
    const staff = staffRes.staff || [];
    const courses = courseRes.courses || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>Dedicated Course Admins, Trainers & HR (${staff.length})</h2>
          <button class="primary-btn" id="addStaffBtn">+ Add Staff Account</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Name</th><th>Email (Login ID)</th><th>Role</th><th>Assigned Course</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${staff.map((u) => `
                <tr>
                  <td><strong>${esc(u.name)}</strong></td>
                  <td>${esc(u.email)}</td>
                  <td><span class="badge badge-purple">${esc(u.role.toUpperCase())}</span></td>
                  <td>${u.assigned_course_title ? `<span class="badge badge-red">${esc(u.assigned_course_title)}</span>` : `<span class="badge badge-gray">All Courses</span>`}</td>
                  <td>${statusBadge(u.status)}</td>
                  <td>
                    <div class="btn-group">
                      ${(isOwner || !["admin", "owner"].includes(u.role))
                        ? `<button class="btn-sm" data-edit-staff="${u.id}">Edit</button>` : ""}
                      ${u.role !== "owner" && (isOwner || u.role !== "admin")
                        ? `<button class="btn-sm danger" data-del-staff="${u.id}">Remove</button>`
                        : `<span style="font-size:11px;color:var(--muted);">Protected</span>`}
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const openStaffModal = (u = null) => {
      openModal(u ? "Edit Staff Account" : "Create Staff Account", `
        <form id="staffForm">
          <div class="form-row">
            <div class="form-field"><label>Full Name</label><input id="stName" required value="${esc(u?.name || "")}"></div>
            ${u ? `<div class="form-field"><label>Role</label><input value="${esc(u.role.toUpperCase())}" disabled></div>` : `<div class="form-field"><label>Role</label><select id="stRole"><option value="trainer">Trainer</option><option value="hr">HR</option>${isOwner ? `<option value="admin">Admin</option>` : ""}</select></div>`}
          </div>
          <div class="form-row">
            <div class="form-field"><label>Email (Login ID)</label><input type="email" id="stEmail" required value="${esc(u?.email || "")}"></div>
            <div class="form-field"><label>Assigned Course</label><select id="stCourse"><option value="">All Courses (Global)</option>${courses.map((c) => `<option value="${c.id}" ${u?.assigned_course_id === c.id ? "selected" : ""}>${esc(c.title)}</option>`).join("")}</select></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>Department</label><input id="stDept" value="${esc(u?.department || "")}"></div>
            <div class="form-field"><label>${u ? "New Password (leave blank to keep)" : "Password"}</label><input type="password" id="stPw" ${u ? "" : 'value="Placify@123" required'}></div>
          </div>
          <div class="modal-actions"><button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button><button type="submit" class="primary-btn">${u ? "Save Changes ✓" : "Create Account ✓"}</button></div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#staffForm").onsubmit = async (e) => {
            e.preventDefault();
            try {
              const payload = {
                name: root.querySelector("#stName").value,
                email: root.querySelector("#stEmail").value,
                department: root.querySelector("#stDept").value,
                assigned_course_id: root.querySelector("#stCourse").value || null,
              };
              const pw = root.querySelector("#stPw").value;
              if (pw) payload.password = pw;
              if (u) {
                await api(`/api/admin/staff/${u.id}`, { method: "PUT", body: payload });
                toast("Staff account updated!", "success");
              } else {
                payload.role = root.querySelector("#stRole").value;
                await api("/api/admin/staff", { method: "POST", body: payload });
                toast("Staff account created!", "success");
              }
              closeModal();
              render();
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    };

    body.querySelector("#addStaffBtn").onclick = () => openStaffModal(null);
    body.querySelectorAll("[data-edit-staff]").forEach((btn) => {
      btn.onclick = () => openStaffModal(staff.find((x) => x.id === Number(btn.dataset.editStaff)));
    });
    body.querySelectorAll("[data-del-staff]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Remove this account?")) return;
        await api(`/api/admin/staff/${btn.dataset.delStaff}`, { method: "DELETE" });
        toast("Account removed.", "info");
        render();
      };
    });
  }

  async function viewBatches(body) {
    const [bRes, cRes, tRes] = await Promise.all([api("/api/admin/batches"), api("/api/admin/courses"), api("/api/admin/staff?role=trainer")]);
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Batches (${bRes.batches.length})</h2><button class="primary-btn" id="addBatchBtn">+ Add Batch</button></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Batch</th><th>Course</th><th>Trainer</th><th>Timing</th><th>Students</th><th>Action</th></tr></thead>
            <tbody>
              ${bRes.batches.map((b) => `
                <tr><td><strong>${esc(b.name)}</strong></td><td>${esc(b.course_title)}</td><td>${esc(b.trainer_name || "-")}</td><td>${esc(b.timing)}</td><td>${b.student_count}/${b.capacity}</td><td><button class="btn-sm danger" data-del-batch="${b.id}">Delete</button></td></tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelector("#addBatchBtn").onclick = () => openModal("Create Batch", `
      <form id="bForm">
        <div class="form-field"><label>Batch Name</label><input id="bName" required placeholder="Java Morning Batch B"></div>
        <div class="form-row">
          <div class="form-field"><label>Course</label><select id="bCourse">${cRes.courses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></div>
          <div class="form-field"><label>Trainer</label><select id="bTr"><option value="">Unassigned</option>${tRes.staff.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></div>
        </div>
        <div class="form-row">
          <div class="form-field"><label>Timing</label><input id="bTime" value="7:00 PM - 8:00 PM"></div>
          <div class="form-field"><label>Capacity</label><input type="number" id="bCap" value="100"></div>
        </div>
        <div class="modal-actions"><button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button><button type="submit" class="primary-btn">Save Batch ✓</button></div>
      </form>
    `, {
      onOpen: (root) => {
        root.querySelector("#bForm").onsubmit = async (e) => {
          e.preventDefault();
          await api("/api/admin/batches", {
            method: "POST",
            body: { name: root.querySelector("#bName").value, course_id: Number(root.querySelector("#bCourse").value), trainer_id: root.querySelector("#bTr").value || null, timing: root.querySelector("#bTime").value, capacity: Number(root.querySelector("#bCap").value) },
          });
          closeModal(); toast("Batch created!", "success"); render();
        };
      },
    });
    body.querySelectorAll("[data-del-batch]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete batch?")) return;
        await api(`/api/admin/batches/${btn.dataset.delBatch}`, { method: "DELETE" });
        render();
      };
    });
  }

  async function viewPayments(body) {
    const [pRes, sRes, cRes] = await Promise.all([api("/api/admin/payments"), api("/api/admin/students?limit=100"), api("/api/admin/courses")]);
    body.innerHTML = `
      <div class="kpi-grid cols-3">
        <div class="kpi-card tint-green"><div class="kpi-label">Total Paid</div><div class="kpi-val">${formatINR(pRes.totals.paid)}</div></div>
        <div class="kpi-card tint-amber"><div class="kpi-label">Pending</div><div class="kpi-val">${formatINR(pRes.totals.pending)}</div></div>
        <div class="kpi-card tint-red"><div class="kpi-label">Refunded</div><div class="kpi-val">${formatINR(pRes.totals.refunded)}</div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Payments Log</h2><button class="primary-btn" id="addPayBtn">+ Record Payment</button></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Receipt</th><th>Student</th><th>Course</th><th>Amount</th><th>Method</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${pRes.payments.map((p) => `
                <tr>
                  <td><strong>${esc(p.receipt_no)}</strong></td>
                  <td>${esc(p.student_name)}</td>
                  <td>${esc(p.course_title)}</td>
                  <td><strong>${formatINR(p.amount)}</strong></td>
                  <td>${esc(p.method)}</td>
                  <td>${statusBadge(p.status)}</td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-adm-rcpt="${p.id}">PDF</button>
                      ${p.status !== "paid" ? `<button class="btn-sm success" data-pay-st="${p.id}" data-st="paid">Mark Paid</button>` : ""}
                      <button class="btn-sm danger" data-del-pay="${p.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelector("#addPayBtn").onclick = () => openModal("Record Fee Payment", `
      <form id="payForm">
        <div class="form-field"><label>Student</label><select id="pStu">${sRes.students.map((s) => `<option value="${s.id}">${esc(s.name)} (${esc(s.email)})</option>`).join("")}</select></div>
        <div class="form-field"><label>Course</label><select id="pCourse">${cRes.courses.map((c) => `<option value="${c.id}">${esc(c.title)} (${formatINR(c.fee)})</option>`).join("")}</select></div>
        <div class="form-row">
          <div class="form-field"><label>Amount (INR)</label><input type="number" id="pAmt" required value="8999"></div>
          <div class="form-field"><label>Method</label><select id="pMeth"><option>Cash</option><option>UPI</option><option>Card</option></select></div>
        </div>
        <div class="modal-actions"><button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button><button type="submit" class="primary-btn">Save Payment ✓</button></div>
      </form>
    `, {
      onOpen: (root) => {
        root.querySelector("#payForm").onsubmit = async (e) => {
          e.preventDefault();
          await api("/api/admin/payments", {
            method: "POST",
            body: { student_id: Number(root.querySelector("#pStu").value), course_id: Number(root.querySelector("#pCourse").value), amount: Number(root.querySelector("#pAmt").value), method: root.querySelector("#pMeth").value, status: "paid" },
          });
          closeModal(); toast("Payment recorded & student enrolled!", "success"); render();
        };
      },
    });
    body.querySelectorAll("[data-adm-rcpt]").forEach((btn) => {
      btn.onclick = () => window.PlacifyFeatures.openReceiptModal(pRes.payments.find((x) => x.id === Number(btn.dataset.admRcpt)));
    });
    body.querySelectorAll("[data-pay-st]").forEach((btn) => {
      btn.onclick = async () => {
        await api(`/api/admin/payments/${btn.dataset.paySt}`, { method: "PUT", body: { status: btn.dataset.st } });
        toast("Payment updated!", "success"); render();
      };
    });
    body.querySelectorAll("[data-del-pay]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete payment record?")) return;
        await api(`/api/admin/payments/${btn.dataset.delPay}`, { method: "DELETE" });
        render();
      };
    });
  }

  async function viewCertificates(body) {
    const { certificates } = await api("/api/admin/certificates");
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Certificate Approvals (${certificates.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Cert ID</th><th>Student</th><th>Course</th><th>Progress</th><th>Attendance</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${certificates.map((c) => `
                <tr>
                  <td><strong>${esc(c.cert_code)}</strong></td>
                  <td>${esc(c.student_name)}</td>
                  <td>${esc(c.course_title)}</td>
                  <td>${c.progress_pct}%</td>
                  <td>${c.attendance_pct ?? 0}%</td>
                  <td>${statusBadge(c.status)}</td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm success" data-cert-act="${c.id}" data-st="approved">Approve</button>
                      <button class="btn-sm danger" data-cert-act="${c.id}" data-st="rejected">Reject</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No certificate requests yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-cert-act]").forEach((btn) => {
      btn.onclick = async () => {
        await api(`/api/admin/certificates/${btn.dataset.certAct}`, { method: "PUT", body: { status: btn.dataset.st } });
        toast(`Certificate ${btn.dataset.st}!`, "success"); render();
      };
    });
  }

  async function viewEnquiries(body) {
    const { enquiries } = await api("/api/admin/enquiries");
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Website Enquiries (${enquiries.length})</h2></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Student</th><th>Phone / Email</th><th>Course</th><th>Message</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${enquiries.map((e) => `
                <tr>
                  <td><strong>${esc(e.name)}</strong><div style="font-size:10px;color:var(--muted);">${esc(e.created_at)}</div></td>
                  <td>${esc(e.phone)}<div style="font-size:11px;color:var(--muted);">${esc(e.email)}</div></td>
                  <td><span class="badge badge-red">${esc(e.course)}</span></td>
                  <td style="font-size:12px;">${esc(e.message || "-")}</td>
                  <td>${statusBadge(e.status)}</td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-enq-st="${e.id}" data-st="contacted">Contacted</button>
                      <button class="btn-sm success" data-enq-st="${e.id}" data-st="enrolled">Enrolled</button>
                      <button class="btn-sm danger" data-del-enq="${e.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No enquiries submitted yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelectorAll("[data-enq-st]").forEach((btn) => {
      btn.onclick = async () => {
        await api(`/api/admin/enquiries/${btn.dataset.enqSt}`, { method: "PUT", body: { status: btn.dataset.st } });
        toast("Enquiry status updated.", "success"); render();
      };
    });
    body.querySelectorAll("[data-del-enq]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete enquiry?")) return;
        await api(`/api/admin/enquiries/${btn.dataset.delEnq}`, { method: "DELETE" });
        render();
      };
    });
  }

  async function viewNotices(body) {
    const { notices } = await api("/api/admin/notices");
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Notices & Announcements</h2><button class="primary-btn" id="addNoticeBtn">+ Post Notice</button></div>
        ${notices.map((n) => `
          <div class="panel" style="background:var(--warm-card);margin-bottom:12px;display:flex;justify-content:space-between;gap:14px;align-items:flex-start;">
            <div>
              <strong>${esc(n.title)}</strong> <span class="badge ${n.priority === "high" ? "badge-red" : "badge-blue"}">${esc(n.audience)}</span>
              <p style="font-size:13px;color:var(--muted);margin-top:4px;">${esc(n.body)}</p>
              <small style="color:var(--muted);">${esc(n.created_at)}</small>
            </div>
            <button class="btn-sm danger" data-del-notice="${n.id}">Delete</button>
          </div>
        `).join("")}
      </div>
    `;
    body.querySelector("#addNoticeBtn").onclick = () => openModal("Post Live Notice", `
      <form id="nForm">
        <div class="form-field"><label>Title</label><input id="nTitle" required></div>
        <div class="form-field"><label>Message</label><textarea id="nBody" rows="3" required></textarea></div>
        <div class="form-row">
          <div class="form-field"><label>Audience</label><select id="nAud"><option value="all">All Users</option><option value="students">Students</option><option value="trainers">Trainers</option></select></div>
          <div class="form-field"><label>Priority</label><select id="nPri"><option value="normal">Normal</option><option value="high">High / Urgent</option></select></div>
        </div>
        <div class="modal-actions"><button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button><button type="submit" class="primary-btn">Broadcast Live ✓</button></div>
      </form>
    `, {
      onOpen: (root) => {
        root.querySelector("#nForm").onsubmit = async (e) => {
          e.preventDefault();
          await api("/api/admin/notices", { method: "POST", body: { title: root.querySelector("#nTitle").value, body: root.querySelector("#nBody").value, audience: root.querySelector("#nAud").value, priority: root.querySelector("#nPri").value } });
          closeModal(); toast("Notice broadcast live!", "success"); render();
        };
      },
    });
    body.querySelectorAll("[data-del-notice]").forEach((btn) => {
      btn.onclick = async () => { await api(`/api/admin/notices/${btn.dataset.delNotice}`, { method: "DELETE" }); render(); };
    });
  }

  function viewReports(body) {
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Exportable Reports (CSV)</h2></div>
        <div class="kpi-grid cols-3">
          <div class="kpi-card"><h3>Students Report</h3><p class="kpi-sub" style="margin:8px 0 14px;">All students, courses, progress & attendance %.</p><button class="primary-btn" onclick="Placify.downloadCsv('/api/admin/reports/export?type=students','placify-students.csv')">Download CSV ↓</button></div>
          <div class="kpi-card"><h3>Payments Report</h3><p class="kpi-sub" style="margin:8px 0 14px;">Receipts, methods, status & revenue totals.</p><button class="primary-btn" onclick="Placify.downloadCsv('/api/admin/reports/export?type=payments','placify-payments.csv')">Download CSV ↓</button></div>
          <div class="kpi-card"><h3>Enquiries Report</h3><p class="kpi-sub" style="margin:8px 0 14px;">Website leads, phone numbers & follow-up status.</p><button class="primary-btn" onclick="Placify.downloadCsv('/api/admin/reports/export?type=enquiries','placify-enquiries.csv')">Download CSV ↓</button></div>
        </div>
      </div>
    `;
  }

  return { mount };
})();
