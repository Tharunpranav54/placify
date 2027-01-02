/* Placify Modular Feature Pack: Theme, Cert Verify, Privacy/Terms, Quizzes, Resume Builder, PDF Receipts, Admin Reminders & Google GIS */
window.PlacifyFeatures = (function () {
  const { esc, formatINR, api, toast, openModal, closeModal, getUser, statusBadge } = window.Placify;

  // ---------- DARK MODE ----------
  function initTheme() {
    try {
      if (localStorage.getItem("placify_theme") === "dark") document.body.classList.add("dark");
    } catch {}
  }
  function isDark() { return document.body.classList.contains("dark"); }
  function toggleTheme() {
    document.body.classList.toggle("dark");
    try { localStorage.setItem("placify_theme", isDark() ? "dark" : "light"); } catch {}
    document.querySelectorAll(".theme-toggle-btn").forEach((b) => { b.textContent = isDark() ? "☀" : "☾"; });
  }
  function themeBtnHtml() {
    return `<button type="button" class="theme-toggle-btn" title="Toggle Dark / Light Mode" aria-label="Toggle theme">${isDark() ? "☀" : "☾"}</button>`;
  }

  // ---------- PUBLIC CERTIFICATE VERIFICATION ----------
  function verifyCertModal() {
    openModal("Verify Placify Certificate", `
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">Enter a Certificate ID (e.g., <code>PLF-CERT-2026-0101</code>) to verify authenticity in real time.</p>
      <form id="verifyCertForm" style="display:flex;gap:10px;">
        <input id="vcCode" required placeholder="PLF-CERT-2026-XXXX" style="flex:1;padding:11px 13px;border:1px solid var(--border);border-radius:8px;font-size:14px;text-transform:uppercase;">
        <button type="submit" class="primary-btn">Verify ✓</button>
      </form>
      <div id="vcResult" style="margin-top:16px;"></div>
    `, {
      onOpen: (root) => {
        root.querySelector("#verifyCertForm").onsubmit = async (e) => {
          e.preventDefault();
          const code = root.querySelector("#vcCode").value.trim();
          const resEl = root.querySelector("#vcResult");
          resEl.innerHTML = `<p style="font-size:13px;color:var(--muted);">Checking database...</p>`;
          try {
            const res = await api(`/api/public/verify-certificate/${encodeURIComponent(code)}`);
            const ct = res.certificate;
            resEl.innerHTML = `
              <div style="background:var(--green-bg);border:1.5px solid #86efac;border-radius:12px;padding:18px;color:#14532d;">
                <strong style="font-size:16px;">✓ Authentic Verified Certificate</strong>
                <div style="margin-top:10px;font-size:13px;line-height:1.8;">
                  <div><strong>Certificate ID:</strong> ${esc(ct.cert_code)}</div>
                  <div><strong>Student Name:</strong> ${esc(ct.student_name)}</div>
                  <div><strong>Course:</strong> ${esc(ct.course_title)} (${esc(ct.duration)})</div>
                  <div><strong>Issued Date:</strong> ${esc((ct.approved_at || "").slice(0, 10))}</div>
                </div>
              </div>
            `;
          } catch (err) {
            resEl.innerHTML = `<div style="background:#fee2e2;border:1.5px solid #fca5a5;border-radius:12px;padding:14px;color:#991b1b;font-size:13px;font-weight:700;">✕ ${esc(err.message)}</div>`;
          }
        };
      },
    });
  }

  // ---------- PRIVACY & TERMS ----------
  function privacyModal() {
    openModal("Privacy Policy — Placify Institute", `
      <div style="font-size:13px;color:var(--muted);line-height:1.75;display:flex;flex-direction:column;gap:10px;">
        <p><strong style="color:var(--black);">1. Data We Collect:</strong> Name, email, phone number, college/department details, enrollment records, attendance, assignments, project submissions, and chat messages strictly for educational delivery and placement support.</p>
        <p><strong style="color:var(--black);">2. Security:</strong> Passwords are hashed using PBKDF2-SHA256. Sessions use signed tokens with role-based access control on every endpoint. We never sell student data to third parties.</p>
        <p><strong style="color:var(--black);">3. Communications:</strong> OTP codes, live class schedules, and placement notices are sent only for enrolled courses and requested enquiries.</p>
        <p><strong style="color:var(--black);">4. Data Control:</strong> Students may update profile info anytime or request account removal via <strong>placify1028@gmail.com</strong>.</p>
      </div>
      <div class="modal-actions"><button type="button" class="primary-btn" id="privClose">Close</button></div>
    `, { onOpen: (r) => { r.querySelector("#privClose").onclick = closeModal; } });
  }

  function termsModal() {
    openModal("Terms of Service — Placify Institute", `
      <div style="font-size:13px;color:var(--muted);line-height:1.75;display:flex;flex-direction:column;gap:10px;">
        <p><strong style="color:var(--black);">1. Account Responsibility:</strong> Each student, trainer, admin, and HR member must maintain a separate account and keep passwords & invite codes confidential.</p>
        <p><strong style="color:var(--black);">2. Course Completion & Certificates:</strong> Verified certificates require completing syllabus modules, assignments/quizzes, minimum 75% attendance, and admin approval.</p>
        <p><strong style="color:var(--black);">3. Code of Conduct:</strong> Keep community discussions respectful and learning-focused. Admins may remove inappropriate chat messages or deactivate accounts violating institute rules.</p>
        <p><strong style="color:var(--black);">4. Fees & Support:</strong> All payments recorded in Placify generate official receipt IDs. For billing or support contact <strong>placify1028@gmail.com</strong> (Bengaluru, Karnataka, India).</p>
      </div>
      <div class="modal-actions"><button type="button" class="primary-btn" id="termsClose">Close</button></div>
    `, { onOpen: (r) => { r.querySelector("#termsClose").onclick = closeModal; } });
  }

  // ---------- PRINTABLE PDF FEE RECEIPT ----------
  function openReceiptModal(p) {
    openModal("Official Fee Receipt", `
      <div class="receipt-paper">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #c91424;padding-bottom:14px;margin-bottom:16px;">
          <div>
            <h2 style="font-family:'Playfair Display',serif;color:#c91424;margin:0;">Placify Institute</h2>
            <small style="color:#555;">Shaping your skills for success • Bengaluru, Karnataka</small><br>
            <small style="color:#555;">placify1028@gmail.com</small>
          </div>
          <div style="text-align:right;">
            <strong style="font-size:14px;color:#191719;">RECEIPT</strong><br>
            <span style="font-size:12px;color:#555;">${esc(p.receipt_no)}</span>
          </div>
        </div>
        <table class="data-table" style="margin-bottom:16px;">
          <tr><td><strong>Student Name</strong></td><td>${esc(p.student_name || getUser()?.name || "-")}</td></tr>
          <tr><td><strong>Course</strong></td><td>${esc(p.course_title)}</td></tr>
          <tr><td><strong>Payment Method</strong></td><td>${esc(p.method)}</td></tr>
          <tr><td><strong>Transaction Ref</strong></td><td>${esc(p.transaction_ref || "-")}</td></tr>
          <tr><td><strong>Status</strong></td><td>${statusBadge(p.status)}</td></tr>
          <tr><td><strong>Date</strong></td><td>${esc((p.paid_at || "").slice(0, 10))}</td></tr>
          <tr><td><strong>Total Amount Paid</strong></td><td><strong style="font-size:18px;color:#c91424;">${formatINR(p.amount)}</strong></td></tr>
        </table>
        <p style="font-size:11px;color:#666;text-align:center;">This is a computer-generated receipt from Placify Institute.</p>
      </div>
      <div class="modal-actions">
        <button type="button" class="outline-btn" id="closeRcpt">Close</button>
        <button type="button" class="primary-btn" onclick="window.print()">Print / Save PDF ↗</button>
      </div>
    `, { onOpen: (r) => { r.querySelector("#closeRcpt").onclick = closeModal; } });
  }

  // ---------- STUDENT MCQ QUIZZES ----------
  async function mountStudentQuizzes(body) {
    const res = await api("/api/quizzes");
    const list = res.quizzes || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head"><h2>Practice Quizzes (${list.length})</h2></div>
        ${list.length ? `<div class="my-courses-grid">
          ${list.map((q) => `
            <div class="my-course-card">
              <div class="mc-body">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge badge-red">${esc(q.course_title)}</span>
                  ${q.best_pct !== null && q.best_pct !== undefined
                    ? `<span class="badge ${q.best_pct >= q.pass_pct ? "badge-green" : "badge-amber"}">Best: ${q.best_pct}%</span>`
                    : `<span class="badge badge-blue">Not Attempted</span>`}
                </div>
                <h3 style="font-family:'Playfair Display',serif;font-size:20px;">${esc(q.title)}</h3>
                <p style="font-size:12px;color:var(--muted);">${esc(q.description)}</p>
                <div style="font-size:11px;color:var(--muted);">${q.question_count} Questions • Pass: ${q.pass_pct}%</div>
                <button class="primary-btn" data-take-quiz="${q.id}">${q.attempt_count ? "Retake Quiz →" : "Start Quiz →"}</button>
              </div>
            </div>
          `).join("")}
        </div>` : `<div class="empty-state"><strong>No quizzes published yet</strong>Your trainers will add MCQ quizzes here.</div>`}
      </div>
    `;
    body.querySelectorAll("[data-take-quiz]").forEach((btn) => {
      const q = list.find((x) => x.id === Number(btn.dataset.takeQuiz));
      btn.onclick = () => openModal(`Quiz: ${q.title}`, `
        <form id="quizRunForm" style="display:flex;flex-direction:column;gap:14px;">
          ${(q.questions || []).map((item, idx) => `
            <div style="padding:14px;border:1px solid var(--border);border-radius:10px;background:var(--warm-card);">
              <strong style="display:block;font-size:14px;margin-bottom:8px;">Q${idx + 1}. ${esc(item.q)}</strong>
              <div style="display:flex;flex-direction:column;gap:6px;">
                ${(item.options || []).map((opt, oi) => `
                  <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                    <input type="radio" name="q_${idx}" value="${oi}" required> ${esc(opt)}
                  </label>
                `).join("")}
              </div>
            </div>
          `).join("")}
          <div class="modal-actions">
            <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
            <button type="submit" class="primary-btn">Submit Quiz ✓</button>
          </div>
        </form>
        <div id="quizScoreBox" style="margin-top:14px;"></div>
      `, {
        wide: true,
        onOpen: (root) => {
          root.querySelector("#quizRunForm").onsubmit = async (e) => {
            e.preventDefault();
            const answers = (q.questions || []).map((_, idx) => {
              const sel = root.querySelector(`input[name="q_${idx}"]:checked`);
              return sel ? Number(sel.value) : -1;
            });
            try {
              const r = await api(`/api/quizzes/${q.id}/attempt`, { method: "POST", body: { answers } });
              root.querySelector("#quizScoreBox").innerHTML = `
                <div style="padding:16px;border-radius:12px;text-align:center;background:${r.passed ? "var(--green-bg)" : "#fee2e2"};color:${r.passed ? "#14532d" : "#991b1b"};">
                  <strong style="font-size:20px;">${r.passed ? "🎉 Passed!" : "Keep Practicing!"} — ${r.score} / ${r.total} (${r.pct}%)</strong>
                  <p style="font-size:12px;margin-top:4px;">Required to pass: ${r.pass_pct}%</p>
                </div>
              `;
              toast(`Score: ${r.score}/${r.total} (${r.pct}%)`, r.passed ? "success" : "info");
              mountStudentQuizzes(body);
            } catch (err) { toast(err.message, "error"); }
          };
        },
      });
    });
  }

  // ---------- TRAINER / ADMIN QUIZ BUILDER ----------
  async function mountManageQuizzes(body, courses) {
    const res = await api("/api/quizzes");
    const list = res.quizzes || [];
    body.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <h2>Manage MCQ Quizzes (${list.length})</h2>
          <button class="primary-btn" id="addQuizBtn">+ Create Quiz</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Quiz Title</th><th>Course</th><th>Questions</th><th>Pass %</th><th>Attempts</th><th>Action</th></tr></thead>
            <tbody>
              ${list.map((q) => `
                <tr>
                  <td><strong>${esc(q.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(q.description)}</div></td>
                  <td><span class="badge badge-red">${esc(q.course_title)}</span></td>
                  <td>${q.question_count}</td>
                  <td>${q.pass_pct}%</td>
                  <td>${q.attempt_count}</td>
                  <td><button class="btn-sm danger" data-del-quiz="${q.id}">Delete</button></td>
                </tr>
              `).join("") || `<tr><td colspan="6" style="text-align:center;color:var(--muted);">No quizzes yet. Click "+ Create Quiz".</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;
    body.querySelector("#addQuizBtn").onclick = () => openModal("Create Auto-Graded MCQ Quiz", `
      <form id="newQuizForm">
        <div class="form-row">
          <div class="form-field"><label>Course</label><select id="qzCourse">${courses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("")}</select></div>
          <div class="form-field"><label>Pass %</label><input type="number" id="qzPass" value="60" min="1" max="100"></div>
        </div>
        <div class="form-field"><label>Quiz Title</label><input id="qzTitle" required placeholder="e.g., Java OOPs Quick Check"></div>
        <div class="form-field"><label>Short Description</label><input id="qzDesc" placeholder="5-minute concept test"></div>
        <div class="form-field"><label>Question 1</label><input id="q1t" required placeholder="Which keyword creates an object in Java?"></div>
        <div class="form-row">
          <input id="q1o0" required placeholder="Option A (index 0)" style="padding:10px;border:1px solid var(--border);border-radius:8px;">
          <input id="q1o1" required placeholder="Option B (index 1)" style="padding:10px;border:1px solid var(--border);border-radius:8px;">
        </div>
        <div class="form-row" style="margin-top:8px;">
          <input id="q1o2" required placeholder="Option C (index 2)" style="padding:10px;border:1px solid var(--border);border-radius:8px;">
          <select id="q1ans" style="padding:10px;border:1px solid var(--border);border-radius:8px;">
            <option value="0">Correct: Option A</option>
            <option value="1">Correct: Option B</option>
            <option value="2">Correct: Option C</option>
          </select>
        </div>
        <div class="modal-actions">
          <button type="button" class="outline-btn" onclick="Placify.closeModal()">Cancel</button>
          <button type="submit" class="primary-btn">Publish Quiz Live ✓</button>
        </div>
      </form>
    `, {
      wide: true,
      onOpen: (root) => {
        root.querySelector("#newQuizForm").onsubmit = async (e) => {
          e.preventDefault();
          const questions = [{
            q: root.querySelector("#q1t").value.trim(),
            options: [root.querySelector("#q1o0").value.trim(), root.querySelector("#q1o1").value.trim(), root.querySelector("#q1o2").value.trim()],
            answer: Number(root.querySelector("#q1ans").value),
          }];
          try {
            await api("/api/quizzes", {
              method: "POST",
              body: {
                course_id: Number(root.querySelector("#qzCourse").value),
                title: root.querySelector("#qzTitle").value,
                description: root.querySelector("#qzDesc").value,
                pass_pct: Number(root.querySelector("#qzPass").value),
                questions,
              },
            });
            closeModal(); toast("Quiz published live!", "success"); mountManageQuizzes(body, courses);
          } catch (err) { toast(err.message, "error"); }
        };
      },
    });
    body.querySelectorAll("[data-del-quiz]").forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm("Delete this quiz?")) return;
        await api(`/api/quizzes/${btn.dataset.delQuiz}`, { method: "DELETE" });
        toast("Quiz deleted.", "info"); mountManageQuizzes(body, courses);
      };
    });
  }

  // ---------- STUDENT BUILT-IN RESUME BUILDER ----------
  async function mountResumeBuilder(body) {
    const user = getUser() || {};
    const cData = await api("/api/student/courses");
    const enrolledNames = (cData.enrolled || []).map((c) => `${c.title} (${c.progress_pct}% completed)`).join(", ");
    body.innerHTML = `
      <div class="equal-col">
        <div class="panel">
          <div class="panel-head"><h2>Resume Builder</h2></div>
          <div class="form-field"><label>Professional Summary</label><textarea id="rbSum" rows="3" placeholder="Driven Computer Science student building full-stack projects...">Motivated ${esc(user.degree || "graduate")} student trained at Placify Institute in industry-ready skills and real-time projects.</textarea></div>
          <div class="form-field"><label>Technical & Soft Skills (comma-separated)</label><input id="rbSkills" value="Java, Python, HTML, CSS, JavaScript, SQL, Problem Solving, Communication"></div>
          <div class="form-field"><label>Key Projects</label><textarea id="rbProj" rows="3" placeholder="Smart Diet Planner — Full-stack web app...">Smart Diet Planner — Personalized nutrition & meal planning web application.</textarea></div>
          <div class="form-field"><label>Achievements / Certifications</label><input id="rbCert" value="${esc(enrolledNames || "Placify Certified Learner")}"></div>
          <div class="btn-group">
            <button type="button" class="outline-btn" id="rbUpdateBtn">Update Preview</button>
            <button type="button" class="primary-btn" onclick="window.print()">Print / Save PDF ↗</button>
          </div>
        </div>
        <div class="resume-paper" id="rbPreview"></div>
      </div>
    `;
    const renderPreview = () => {
      const skills = body.querySelector("#rbSkills").value.split(",").map((s) => s.trim()).filter(Boolean);
      body.querySelector("#rbPreview").innerHTML = `
        <h1>${esc(user.name)}</h1>
        <p style="font-weight:600;color:#555;">${esc(user.email)} ${user.phone ? `• ${esc(user.phone)}` : ""} • Bengaluru / Open to Relocate</p>
        <h3>Career Summary</h3>
        <p>${esc(body.querySelector("#rbSum").value)}</p>
        <h3>Education</h3>
        <p><strong>${esc(user.college || "College Name")}</strong> — ${esc(user.degree || "")} ${esc(user.department || "")} ${user.year_of_study ? `(${esc(user.year_of_study)})` : ""}</p>
        <h3>Skills</h3>
        <p>${skills.map((s) => `<span style="display:inline-block;background:#fff1f2;color:#c91424;padding:3px 9px;border-radius:6px;font-weight:700;font-size:11px;margin:2px 4px 2px 0;">${esc(s)}</span>`).join("")}</p>
        <h3>Projects</h3>
        <p style="white-space:pre-line;">${esc(body.querySelector("#rbProj").value)}</p>
        <h3>Placify Training & Certifications</h3>
        <p>${esc(body.querySelector("#rbCert").value)}</p>
      `;
    };
    body.querySelector("#rbUpdateBtn").onclick = renderPreview;
    ["#rbSum", "#rbSkills", "#rbProj", "#rbCert"].forEach((sel) => body.querySelector(sel).addEventListener("input", renderPreview));
    renderPreview();
  }

  // ---------- ADMIN REMINDERS (WHATSAPP + EMAIL 1-CLICK) ----------
  async function mountAdminReminders(body) {
    const res = await api("/api/admin/reminders");
    const fees = res.pending_fees || [];
    const att = res.low_attendance || [];
    const waLink = (phone, text) => `https://wa.me/${String(phone || "").replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
    body.innerHTML = `
      <div class="equal-col">
        <div class="panel">
          <div class="panel-head"><h3>Pending Fee Reminders (${fees.length})</h3></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Student</th><th>Course / Amount</th><th>Remind</th></tr></thead>
              <tbody>
                ${fees.map((f) => `
                  <tr>
                    <td><strong>${esc(f.student_name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(f.phone || f.email)}</div></td>
                    <td>${esc(f.course_title)} — <strong>${formatINR(f.amount)}</strong></td>
                    <td>
                      <div class="btn-group">
                        ${f.phone ? `<a class="btn-sm success" href="${waLink(f.phone, `Hi ${f.student_name}, gentle reminder from Placify Institute regarding your pending fee of ${formatINR(f.amount)} for ${f.course_title}.`)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
                        <a class="btn-sm" href="mailto:${esc(f.email)}?subject=Placify Fee Reminder&body=Hi ${encodeURIComponent(f.student_name)}, your fee of ${formatINR(f.amount)} for ${encodeURIComponent(f.course_title)} is pending.">Email</a>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">No pending fees! 🎉</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head"><h3>Low Attendance &lt; 75% (${att.length})</h3></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Student</th><th>Attendance</th><th>Remind</th></tr></thead>
              <tbody>
                ${att.map((s) => `
                  <tr>
                    <td><strong>${esc(s.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.phone || s.email)}</div></td>
                    <td><span class="badge badge-red">${s.attendance_pct}%</span></td>
                    <td>
                      <div class="btn-group">
                        ${s.phone ? `<a class="btn-sm success" href="${waLink(s.phone, `Hi ${s.name}, your Placify attendance is ${s.attendance_pct}%. Please attend upcoming live sessions to meet the 75% certificate rule!`)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
                        <a class="btn-sm" href="mailto:${esc(s.email)}?subject=Placify Attendance Alert&body=Hi ${encodeURIComponent(s.name)}, your attendance is currently ${s.attendance_pct}%.">Email</a>
                      </div>
                    </td>
                  </tr>
                `).join("") || `<tr><td colspan="3" style="text-align:center;color:var(--muted);">All students above 75%! 🎉</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // ---------- LIVE GOOGLE IDENTITY SERVICES ----------
  function loadGoogleGsi(clientId, callback) {
    if (!clientId) return;
    const renderBtn = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback });
    };
    if (window.google?.accounts?.id) return renderBtn();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = renderBtn;
    document.head.appendChild(s);
  }

  return {
    initTheme, toggleTheme, themeBtnHtml,
    verifyCertModal, privacyModal, termsModal, openReceiptModal,
    mountStudentQuizzes, mountManageQuizzes, mountResumeBuilder, mountAdminReminders,
    loadGoogleGsi,
  };
})();
