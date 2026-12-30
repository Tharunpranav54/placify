/* Placify HR Monitoring Panel — KPIs, Student Performance Chart, Monitor Students, Manage Jobs CRUD, Applications & Reports */
window.HrPortal = (function () {
  const { esc, api, toast, openModal, closeModal, onRealtime, downloadCsv, statusBadge } = window.Placify;

  let activeTab = "dashboard";
  let unsubscribe = null;

  const NAV = [
    { key: "dashboard", icon: "⌂", label: "HR Dashboard" },
    { key: "students", icon: "👥", label: "Monitor Students" },
    { key: "jobs", icon: "💼", label: "Manage Jobs" },
    { key: "reports", icon: "📊", label: "Reports" },
  ];

  const TITLES = {
    dashboard: "HR Panel — Monitoring & Performance",
    students: "Monitor Student Performance",
    jobs: "Manage Jobs & Applicants",
    reports: "HR Placement Reports",
  };

  function mount(tab = "dashboard") {
    activeTab = tab;
    if (unsubscribe) unsubscribe();
    unsubscribe = onRealtime(() => render());
    render();
  }

  async function render() {
    window.PlacifyApp.renderDashShell({
      roleLabel: "HR",
      navItems: NAV,
      activeKey: activeTab,
      title: TITLES[activeTab] || "HR Panel",
      onNav: (k) => { activeTab = k; render(); },
      contentHtml: `<div class="empty-state">Loading HR analytics...</div>`,
    });
    const body = document.getElementById("dashBody");
    try {
      if (activeTab === "dashboard") await viewDashboard(body);
      else if (activeTab === "students") await viewStudents(body);
      else if (activeTab === "jobs") await viewJobs(body);
      else if (activeTab === "reports") viewReports(body);
    } catch (err) {
      body.innerHTML = `<div class="empty-state"><strong>Error loading HR panel</strong>${esc(err.message)}</div>`;
    }
  }

  async function viewDashboard(body) {
    const data = await api("/api/hr/dashboard");
    const k = data.kpis;
    const perf = data.performance_by_course || [];

    body.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card tint-red"><div class="kpi-label">Total Students</div><div class="kpi-val">${k.total_students}</div></div>
        <div class="kpi-card tint-blue"><div class="kpi-label">Active Courses</div><div class="kpi-val">${k.active_courses}</div></div>
        <div class="kpi-card tint-green"><div class="kpi-label">Overall Attendance</div><div class="kpi-val">${k.attendance_pct}%</div></div>
        <div class="kpi-card tint-amber"><div class="kpi-label">Open Jobs</div><div class="kpi-val">${k.open_jobs}</div><div class="kpi-sub">${k.shortlisted} shortlisted</div></div>
      </div>

      <div class="two-col">
        <div class="panel">
          <div class="panel-head">
            <h2>Student Performance by Course</h2>
            <button class="btn-sm primary" id="hrViewReportBtn">View Report →</button>
          </div>
          <div class="chart-bars">
            ${perf.map((c) => `
              <div class="chart-col">
                <div class="chart-pair">
                  <div>
                    <div class="chart-val">${c.avg_progress}%</div>
                    <div class="chart-bar prog" style="height:${Math.max(8, (c.avg_progress / 100) * 140)}px;"></div>
                  </div>
                  <div>
                    <div class="chart-val">${c.avg_attendance}%</div>
                    <div class="chart-bar att" style="height:${Math.max(8, (c.avg_attendance / 100) * 140)}px;"></div>
                  </div>
                </div>
                <div class="chart-label">${esc(c.title.split(" ")[0])}</div>
              </div>
            `).join("")}
          </div>
          <div class="chart-legend">
            <span><i class="legend-dot" style="background:#c91424;"></i>Avg Progress %</span>
            <span><i class="legend-dot" style="background:#15803d;"></i>Avg Attendance %</span>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>Top Performers</h3></div>
          ${(data.top_students || []).map((s, i) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border-soft);">
              <div><strong>#${i + 1} ${esc(s.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.college || s.department || "")}</div></div>
              <div style="text-align:right;font-size:11px;font-weight:700;">
                <span class="badge badge-green">${s.avg_progress}%</span>
                <div style="color:var(--muted);margin-top:2px;">Att: ${s.attendance_pct}%</div>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
    body.querySelector("#hrViewReportBtn").onclick = () => { activeTab = "reports"; render(); };
  }

  async function viewStudents(body, q = "") {
    const data = await api(`/api/hr/students?q=${encodeURIComponent(q)}`);
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Student Monitoring (${data.students.length})</h2></div>
        <div class="filter-bar">
          <input type="search" id="hrSearch" placeholder="Search student, email, college..." value="${esc(q)}" style="flex:1;min-width:220px;">
          <button class="btn-sm primary" id="hrSearchBtn">Filter</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Student</th><th>College / Dept</th><th>Courses</th><th>Progress</th><th>Attendance</th><th>Marks</th><th>Project</th><th>Placement</th></tr></thead>
            <tbody>
              ${data.students.map((s) => `
                <tr>
                  <td><strong>${esc(s.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.email)}</div></td>
                  <td>${esc(s.college || "-")} / ${esc(s.department || "-")}</td>
                  <td>${esc(s.courses_text || "-")}</td>
                  <td><strong>${s.avg_progress}%</strong></td>
                  <td><span class="badge ${s.attendance_pct >= 75 ? "badge-green" : "badge-red"}">${s.attendance_pct}%</span></td>
                  <td>${s.avg_marks ? `${s.avg_marks}%` : "-"}</td>
                  <td>${s.project_status ? statusBadge(s.project_status) : "-"}</td>
                  <td>${s.placement_ready ? `<span class="badge badge-green">Ready ✓</span>` : `<span class="badge badge-amber">Training</span>`}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelector("#hrSearchBtn").onclick = () => viewStudents(body, body.querySelector("#hrSearch").value);
  }

  async function viewJobs(body) {
    const { jobs } = await api("/api/hr/jobs");
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Job Postings (${jobs.length})</h2><button class="primary-btn" id="addJobBtn">+ Post New Job</button></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Role & Company</th><th>Location / Type</th><th>Package</th><th>Deadline</th><th>Applicants</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${jobs.map((j) => `
                <tr>
                  <td><strong>${esc(j.title)}</strong><div style="font-size:11px;color:var(--red);font-weight:700;">${esc(j.company)}</div></td>
                  <td>${esc(j.location)}<div style="font-size:11px;color:var(--muted);">${esc(j.job_type)}</div></td>
                  <td><strong>${esc(j.package_lpa)}</strong></td>
                  <td>${esc(j.deadline || "-")}</td>
                  <td><button class="btn-sm primary" data-view-apps="${j.id}" data-jtitle="${esc(j.title)}">View (${j.applicant_count})</button></td>
                  <td>${statusBadge(j.status)}</td>
                  <td>
                    <div class="btn-group">
                      <button class="btn-sm" data-edit-job="${j.id}">Edit</button>
                      <button class="btn-sm danger" data-del-job="${j.id}">Delete</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" style="text-align:center;color:var(--muted);">No jobs posted yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const openJobModal = (j = null) => {
      openModal(j ? "Edit Job Posting" : "Post New Job", `
        <form id="jobForm">
          <div class="form-row">
            <div class="form-field"><label>Job Title</label><input id="jTitle" required value="${esc(j?.title || "")}"></div>
            <div class="form-field"><label>Company</label><input id="jComp" required value="${esc(j?.company || "")}"></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>Location</label><input id="jLoc" value="${esc(j?.location || "Chennai / Hybrid")}"></div>
            <div class="form-field"><label>Job Type</label><select id="jType">${["Full Time", "Internship", "Contract"].map((t) => `<option ${j?.job_type === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
          </div>
          <div class="form-row">
            <div class="form-field"><label>Package / Stipend</label><input id="jPkg" value="${esc(j?.package_lpa || "4 - 6 LPA")}"></div>
            <div class="form-field"><label>Deadline</label><input type="date" id="jDead" value="${esc(j?.deadline || "")}"></div>
          </div>
          <div class="form-field"><label>Skills Required</label><input id="jSkills" value="${esc(j?.skills || "")}" placeholder="Java, SQL, Spring Boot"></div>
          <div class="form-field"><label>Description</label><textarea id="jDesc" rows="3">${esc(j?.description || "")}</textarea></div>
          <div class="form-field"><label>Status</label><select id="jSt"><option value="open" ${j?.status !== "closed" ? "selected" : ""}>open</option><option value="closed" ${j?.status === "closed" ? "selected" : ""}>closed</option></select></div>
          <div class="modal-actions"><button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button><button type="submit" class="primary-btn">Publish Job ✓</button></div>
        </form>
      `, {
        onOpen: (root) => {
          root.querySelector("#jobForm").onsubmit = async (e) => {
            e.preventDefault();
            const payload = {
              title: root.querySelector("#jTitle").value,
              company: root.querySelector("#jComp").value,
              location: root.querySelector("#jLoc").value,
              job_type: root.querySelector("#jType").value,
              package_lpa: root.querySelector("#jPkg").value,
              deadline: root.querySelector("#jDead").value,
              skills: root.querySelector("#jSkills").value,
              description: root.querySelector("#jDesc").value,
              status: root.querySelector("#jSt").value,
            };
            if (j) await api(`/api/hr/jobs/${j.id}`, { method: "PUT", body: payload });
            else await api("/api/hr/jobs", { method: "POST", body: payload });
            closeModal(); toast("Job saved live!", "success"); render();
          };
        },
      });
    };

    body.querySelector("#addJobBtn").onclick = () => openJobModal(null);
    body.querySelectorAll("[data-edit-job]").forEach((btn) => {
      btn.onclick = () => openJobModal(jobs.find((x) => x.id === Number(btn.dataset.editJob)));
    });
    body.querySelectorAll("[data-del-job]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this job posting?")) return;
        await api(`/api/hr/jobs/${btn.dataset.delJob}`, { method: "DELETE" });
        render();
      };
    });
    body.querySelectorAll("[data-view-apps]").forEach((btn) => {
      btn.onclick = async () => {
        const { applications } = await api(`/api/hr/jobs/${btn.dataset.viewApps}/applications`);
        openModal(`Applicants — ${btn.dataset.jtitle}`, `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Student</th><th>Progress</th><th>Attendance</th><th>Status</th><th>Update</th></tr></thead>
              <tbody>
                ${(applications || []).map((a) => `
                  <tr>
                    <td><strong>${esc(a.student_name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(a.student_email)} • ${esc(a.phone || "")}</div></td>
                    <td>${a.avg_progress}%</td>
                    <td>${a.attendance_pct}%</td>
                    <td>${statusBadge(a.status)}</td>
                    <td>
                      <select data-app-sel="${a.id}" style="padding:5px 8px;border-radius:6px;border:1px solid var(--border);">
                        ${["Applied", "Shortlisted", "Interview", "Selected", "Rejected"].map((s) => `<option ${a.status === s ? "selected" : ""}>${s}</option>`).join("")}
                      </select>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="5" style="text-align:center;color:var(--muted);">No applications yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        `, {
          wide: true,
          onOpen: (root) => {
            root.querySelectorAll("[data-app-sel]").forEach((sel) => {
              sel.onchange = async () => {
                await api(`/api/hr/applications/${sel.dataset.appSel}`, { method: "PUT", body: { status: sel.value } });
                toast(`Updated to ${sel.value}`, "success");
              };
            });
          },
        });
      };
    });
  }

  function viewReports(body) {
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>HR Placement Reports</h2></div>
        <button class="primary-btn" onclick="Placify.downloadCsv('/api/admin/reports/export?type=students','placify-hr-students.csv')">Export Student Performance CSV ↓</button>
      </div>
    `;
  }

  return { mount };
})();
