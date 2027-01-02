/* Placify Public Home Page, Auth Flow (Email Check + Register + OTP + Forgot Password) & Router */
window.PlacifyApp = (function () {
  const { esc, formatINR, api, toast, openModal, closeModal, getUser, setSession, clearSession, onRealtime, startRealtime } = window.Placify;

  let publicCourses = [];
  let publicTrainers = [];
  let publicInfo = {};
  let currentRoute = "home";
  let authMode = "login"; // login | register | otp | forgot
  let pendingEmail = "";
  let pendingDevOtp = "";
  let courseSearchQuery = "";
  let courseCatFilter = "ALL";
  let unreadChatCount = 0;

  function brandHtml() {
    return `
      <a href="#home" class="brand" data-nav="home">
        <span class="brand-mark">P</span>
        <span class="brand-text">
          <strong>Placify</strong>
          <small>Shaping your skills for success</small>
        </span>
      </a>
    `;
  }

  function renderHome() {
    const app = document.getElementById("app");
    const user = getUser();
    const filtered = publicCourses.filter((c) => {
      const catOk = courseCatFilter === "ALL" || String(c.category || "").toUpperCase().includes(courseCatFilter);
      if (!catOk) return false;
      if (!courseSearchQuery) return true;
      const hay = `${c.title} ${c.category} ${c.short_desc}`.toLowerCase();
      return hay.includes(courseSearchQuery.toLowerCase());
    });
    const stats = publicInfo.stats || { students: 500, courses: 6, trainers: 6, jobs: 2 };
    const waNum = String(publicInfo.whatsapp_number || "919876543210").replace(/\D/g, "");

    app.innerHTML = `
      <div class="announcement">
        <span class="dot"></span>
        Real-Time EdTech Platform • Live Google Meet Classes & Instant Course Updates
        <a href="#courses">Explore courses ↗</a>
      </div>

      <header class="header">
        ${brandHtml()}
        <button class="menu-toggle" id="menuToggle" aria-label="Toggle menu">☰</button>
        <nav id="navLinks">
          <a href="#home">Home</a>
          <a href="#about">About Us</a>
          <a href="#courses">Courses</a>
          <a href="#benefits">Why Placify</a>
          <a href="#contact">Contact</a>
          <button class="nav-link" id="navVerifyCertBtn">Verify Cert</button>
          ${window.PlacifyFeatures.themeBtnHtml()}
          ${user
            ? `<button class="nav-button" id="goDashBtn">${esc(user.role.toUpperCase())} Dashboard ↗</button>`
            : `<button class="nav-login" id="goLoginBtn">Login</button>
               <button class="nav-button" id="goRegisterBtn">Register</button>`
          }
        </nav>
      </header>

      <main>
        <!-- HERO -->
        <section class="hero section-wrap" id="home">
          <div class="hero-content">
            <div class="eyebrow"><span></span> Training • Learning • Growth</div>
            <h1>Become Industry<br>Ready With <span>Placify.</span></h1>
            <p>Learn from experts, build real projects, attend live Google Meet classes, and grow your career with real-time progress tracking and placement support.</p>
            <div class="hero-buttons">
              <a href="#courses" class="primary-btn">Explore Courses →</a>
              <button class="secondary-btn" id="heroAuthBtn" style="background:none;border-top:none;border-left:none;border-right:none;">
                ${user ? "Open My Dashboard ↗" : "Student Login / Register ↗"}
              </button>
            </div>
            <div class="hero-stats">
              <div class="hero-stat"><strong>${Math.max(stats.students, 5)}+</strong><small>Active Learners</small></div>
              <div class="hero-stat"><strong>${stats.courses}</strong><small>Live Courses</small></div>
              <div class="hero-stat"><strong>${Math.max(stats.trainers, 2)}+</strong><small>Expert Trainers</small></div>
              <div class="hero-stat"><strong>1000+</strong><small>Concurrent Capacity</small></div>
            </div>
          </div>
          <div class="hero-visual">
            <div class="hero-poster-showcase">
              <div class="hero-poster-backdrop" aria-hidden="true"></div>
              <div class="hero-image hero-poster-frame">
                <img src="assets/hero-poster.jpg?v=hd" alt="Placify Institute — Your Campus Placement Partner">
              </div>
            </div>
          </div>
        </section>

        <!-- TICKER -->
        <section class="ticker" aria-hidden="true">
          <div class="ticker-content">
            <span>LEARN WITH PURPOSE ✳</span>
            <span>PRACTICE WITH CONFIDENCE ✳</span>
            <span>BUILD REAL PROJECTS ✳</span>
            <span>GET PLACED ✳</span>
            <span>LIVE GOOGLE MEET CLASSES ✳</span>
            <span>LEARN WITH PURPOSE ✳</span>
            <span>PRACTICE WITH CONFIDENCE ✳</span>
            <span>BUILD REAL PROJECTS ✳</span>
            <span>GET PLACED ✳</span>
          </div>
        </section>

        <!-- ABOUT -->
        <section class="about section-wrap" id="about">
          <div>
            <div class="eyebrow"><span></span> A Little About Us</div>
            <h2>Big goals begin<br>with <span>small steps.</span></h2>
          </div>
          <div class="about-content">
            <h3>Welcome to Placify Institute!</h3>
            <p>Placify Institute is a modern EdTech learning space focused on helping students build strong programming foundations, career aptitude, and confident communication skills.</p>
            <p>Every update from trainers, admins, and HR syncs instantly to your dashboard — live syllabus modules, Google Meet links, attendance rings, assignments, projects, and job openings.</p>
            <a href="#contact" class="text-link">Start a conversation ↗</a>
          </div>
          <div class="values">
            <div class="value-card"><small>01</small><div class="value-icon">✳</div><h3>Learn</h3><p>Structured syllabus modules with videos, notes, and live mentorship.</p></div>
            <div class="value-card red-card"><small>02</small><div class="value-icon">↗</div><h3>Practice</h3><p>Hands-on assignments, real-world projects, and instant trainer feedback.</p></div>
            <div class="value-card"><small>03</small><div class="value-icon">✦</div><h3>Grow</h3><p>Attendance tracking, verified certificates, and HR placement drives.</p></div>
          </div>
        </section>

        <!-- COURSES (Live from DB) -->
        <section class="courses" id="courses">
          <div class="section-wrap">
            <div class="courses-heading">
              <div>
                <div class="eyebrow"><span></span> Find Your Learning Path</div>
                <h2>Skills for the<br><span>next version of you.</span></h2>
              </div>
              <p>All courses below are loaded live from our database. Admin updates, new courses, fees, and syllabus changes appear here in real time.</p>
            </div>
            <div class="course-search-bar">
              <input type="search" id="publicCourseSearch" placeholder="Search Java, Python, Web Development, Aptitude..." value="${esc(courseSearchQuery)}">
              <div class="cat-pills">
                ${["ALL", "PROGRAMMING", "CAREER SKILLS"].map((cat) => `<button type="button" class="cat-pill ${courseCatFilter === cat ? "active" : ""}" data-cat-pill="${cat}">${cat === "ALL" ? "All Courses" : (cat === "PROGRAMMING" ? "Programming" : "Career Skills")}</button>`).join("")}
              </div>
              <span class="live-pill">Live Catalog</span>
            </div>
            <div class="course-grid" id="publicCourseGrid">
              ${renderCourseCards(filtered)}
            </div>
          </div>
        </section>

        <!-- BENEFITS -->
        <section class="benefits section-wrap" id="benefits">
          <div class="benefits-heading">
            <div class="eyebrow"><span></span> The Placify Promise</div>
            <h2>Learning that<br>moves <span>you forward.</span></h2>
            <p>Built for speed, reliability, and 1,000+ simultaneous learners with zero crashes and full real-time sync.</p>
            <a href="#contact" class="dark-btn">Talk to Our Team ↗</a>
          </div>
          <div class="benefit-list">
            <div class="benefit-item"><div class="benefit-icon">♙</div><div><h3>Expert Trainers</h3><p>Guidance, video lessons, notes & assignment grading from mentors.</p></div><span>↗</span></div>
            <div class="benefit-item"><div class="benefit-icon">▷</div><div><h3>Online Classes (Google Meet)</h3><p>One-click Join Meeting cards with live session status.</p></div><span>↗</span></div>
            <div class="benefit-item"><div class="benefit-icon">✹</div><div><h3>Verified Certificate</h3><p>Downloadable, printable certificate after admin approval.</p></div><span>↗</span></div>
            <div class="benefit-item"><div class="benefit-icon">₹</div><div><h3>Affordable Fee & HR Support</h3><p>Transparent fee receipts plus direct HR job board access.</p></div><span>↗</span></div>
          </div>
        </section>

        <!-- QUOTE -->
        <section class="quote-section">
          <div class="section-wrap">
            <div class="quote-mark">“</div>
            <h2>Be skilled.<br><span>Be confident.</span></h2>
            <small>SHAPING YOUR SKILLS FOR SUCCESS</small>
          </div>
        </section>

        <!-- EXPERT TRAINERS -->
        ${publicTrainers.length ? `
        <section class="team-section section-wrap" id="trainers">
          <div class="eyebrow"><span></span> Learn From The Best</div>
          <h2 style="font-family:'Playfair Display',serif;font-size:clamp(30px,4vw,48px);margin-top:14px;">Meet Our <span style="color:var(--red);font-style:italic;">Expert Trainers.</span></h2>
          <div class="team-grid">
            ${publicTrainers.slice(0, 6).map((t) => `
              <div class="team-card">
                <div class="team-avatar" style="background:${esc(t.accent_color || "#c91424")};">${esc((t.name || "T").slice(0, 1).toUpperCase())}</div>
                <h3>${esc(t.name)}</h3>
                <div class="team-role">${esc(t.course_title || t.department || "Placify Mentor")}</div>
                <p>${esc(t.bio || "Dedicated mentor guiding students through hands-on projects and placement readiness.")}</p>
              </div>
            `).join("")}
          </div>
        </section>` : ""}

        <!-- PLACED STUDENTS / TESTIMONIALS -->
        <section class="placed-section" id="placements">
          <div class="section-wrap">
            <div class="eyebrow"><span></span> Placement Stories</div>
            <h2 style="font-family:'Playfair Display',serif;font-size:clamp(30px,4vw,48px);margin-top:14px;">Learners Who <span style="color:var(--red);font-style:italic;">Got Placed.</span></h2>
            <div class="testimonial-grid">
              <div class="testi-card">
                <p>“The Java Full Stack live classes and project reviews gave me the confidence to crack technical rounds easily!”</p>
                <div class="testi-meta"><div><strong>Priya Dharshini</strong><small>Software Developer • Bengaluru</small></div><span class="testi-pkg">Placed ✓</span></div>
              </div>
              <div class="testi-card">
                <p>“Python + Aptitude + Mock HR interviews together made campus placement preparation super structured and stress-free.”</p>
                <div class="testi-meta"><div><strong>Arun Kumar</strong><small>Backend Engineer • Chennai</small></div><span class="testi-pkg">Placed ✓</span></div>
              </div>
              <div class="testi-card">
                <p>“Communicative English and Soft Skills sessions completely transformed how I speak in group discussions and HR panels.”</p>
                <div class="testi-meta"><div><strong>Divya Sri</strong><small>Graduate Trainee • Hyderabad</small></div><span class="testi-pkg">Placed ✓</span></div>
              </div>
            </div>
          </div>
        </section>

        <!-- FAQ -->
        <section class="faq-section section-wrap" id="faq">
          <div style="text-align:center;">
            <div class="eyebrow" style="justify-content:center;"><span></span> Got Questions?</div>
            <h2 style="font-family:'Playfair Display',serif;font-size:clamp(30px,4vw,46px);margin-top:12px;">Frequently Asked <span style="color:var(--red);font-style:italic;">Questions.</span></h2>
          </div>
          <div class="faq-list">
            ${[
              ["Are classes live or recorded?", "Both! Live interactive Google Meet sessions happen daily, and trainers upload recorded video lessons and notes inside the Learning Portal."],
              ["Will I get a verified certificate?", "Yes. After completing your syllabus modules, quizzes/assignments, and maintaining >= 75% attendance, Admin approves your printable certificate with a public verification ID."],
              ["Do you provide placement assistance?", "Yes! Our HR team monitors student progress, conducts mock interviews, and posts open jobs directly inside your Student Placement Jobs board."],
              ["Can I ask doubts anytime?", "Yes! Inside your dashboard, use our 3-channel Chatbox (Group Discussion, Admin Helpdesk, or Private 1-on-1 Chat with your Trainer) with screenshot uploads."],
              ["How do course fees & receipts work?", "Course fees are transparent and affordable. Every enrollment generates an official printable PDF Fee Receipt stored in your Profile."],
            ].map(([q, a], i) => `
              <div class="faq-item ${i === 0 ? "open" : ""}">
                <button type="button" class="faq-q"><span>${esc(q)}</span><span>+</span></button>
                <div class="faq-a">${esc(a)}</div>
              </div>
            `).join("")}
          </div>
        </section>

        <!-- CONTACT -->
        <section class="contact section-wrap" id="contact">
          <div class="contact-content">
            <div class="eyebrow"><span></span> Your Journey Starts Here</div>
            <h2>Have a goal?<br><span>Let's talk.</span></h2>
            <p>Submit your enquiry directly to the Placify Admin Dashboard in real time. Our team will reach out with batch timings and next steps.</p>
            <div class="contact-links">
              <a class="contact-info-pill" href="${esc(publicInfo.map_url || "https://maps.google.com/?q=Bengaluru,Karnataka,India")}" target="_blank" rel="noopener">📍 ${esc(publicInfo.address || "Bengaluru, Karnataka, India")} — View Map ↗</a>
              <a class="contact-info-pill" href="mailto:${esc(publicInfo.email || "placify1028@gmail.com")}">✉ ${esc(publicInfo.email || "placify1028@gmail.com")}</a>
              <a class="contact-info-pill" href="${esc(publicInfo.instagram_url || "https://www.instagram.com/placify.institute?utm_source=qr&hvrq=ZzJ4ZDNkMTZkMTZ1")}" target="_blank" rel="noopener">◎ Follow @placify.institute ↗</a>
            </div>
          </div>

          <form class="enquiry-form" id="enquiryForm">
            <h3>Send an Enquiry</h3>
            <p>Saved directly to the Admin Enquiries panel in real time.</p>
            <div class="form-field">
              <label for="enqName">Your Name</label>
              <input id="enqName" name="name" required placeholder="Enter your full name">
            </div>
            <div class="form-row">
              <div class="form-field">
                <label for="enqEmail">Email Address</label>
                <input id="enqEmail" type="email" name="email" required placeholder="you@example.com">
              </div>
              <div class="form-field">
                <label for="enqPhone">Phone Number</label>
                <input id="enqPhone" type="tel" name="phone" required placeholder="+91 ...">
              </div>
            </div>
            <div class="form-field">
              <label for="enqCourse">Interested Course</label>
              <select id="enqCourse" name="course" required>
                <option value="">Select a course</option>
                ${publicCourses.map((c) => `<option value="${esc(c.title)}">${esc(c.title)}</option>`).join("")}
                <option value="General Enquiry">General Enquiry</option>
              </select>
            </div>
            <div class="form-field">
              <label for="enqMsg">Message (Optional)</label>
              <textarea id="enqMsg" name="message" rows="2" placeholder="Preferred batch timing or question..."></textarea>
            </div>
            <button type="submit" class="primary-btn" style="width:100%;">Send Enquiry to Admin ↗</button>
            <p class="form-status" id="enqStatus"></p>
          </form>
        </section>
      </main>

      <footer class="footer">
        <div class="section-wrap footer-content">
          <div class="footer-brand">
            <div class="brand">
              <span class="brand-mark">P</span>
              <span class="brand-text"><strong style="color:#fff;">Placify</strong><small style="color:#d3c4c3;">Institute</small></span>
            </div>
            <p>Shaping your skills for success.</p>
            <div class="footer-badges">
              <span class="footer-badge">Build Skills</span>
              <span class="footer-badge">Grow Your Career</span>
              <span class="footer-badge">Get Placed</span>
            </div>
          </div>
          <div class="footer-column">
            <h4>Explore</h4>
            <a href="#about">About Placify</a>
            <a href="#courses">Our Courses</a>
            <a href="#trainers">Trainers</a>
            <a href="#faq">FAQ</a>
            <button id="footVerifyCertBtn">Verify Certificate</button>
          </div>
          <div class="footer-column">
            <h4>Portals & Legal</h4>
            <button data-auth-jump="login">Student Login</button>
            <button data-auth-jump="register">Register</button>
            <button id="footPrivacyBtn">Privacy Policy</button>
            <button id="footTermsBtn">Terms of Service</button>
          </div>
          <div class="footer-slogan">Your Future<br><span>Starts Here...</span></div>
        </div>
        <div class="section-wrap footer-bottom">
          <p>© ${new Date().getFullYear()} Placify Institute by Tharun. All rights reserved.</p>
          <p>Real-Time EdTech Platform • Bengaluru, India</p>
        </div>
      </footer>

      <a class="whatsapp-fab" href="https://wa.me/${waNum}?text=${encodeURIComponent("Hi Placify Institute! I would like to know more about your courses and upcoming batches.")}" target="_blank" rel="noopener" title="Chat on WhatsApp" aria-label="Chat on WhatsApp">💬</a>
    `;

    // Bind events
    const toggle = document.getElementById("menuToggle");
    const nav = document.getElementById("navLinks");
    toggle?.addEventListener("click", () => nav.classList.toggle("open"));
    nav?.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => nav.classList.remove("open")));

    document.getElementById("goLoginBtn")?.addEventListener("click", () => openAuth("login"));
    document.getElementById("goRegisterBtn")?.addEventListener("click", () => openAuth("register"));
    document.getElementById("goDashBtn")?.addEventListener("click", () => routeToRoleDashboard(user.role));
    document.getElementById("heroAuthBtn")?.addEventListener("click", () => user ? routeToRoleDashboard(user.role) : openAuth("login"));
    document.getElementById("navVerifyCertBtn")?.addEventListener("click", () => window.PlacifyFeatures.verifyCertModal());
    document.getElementById("footVerifyCertBtn")?.addEventListener("click", () => window.PlacifyFeatures.verifyCertModal());
    document.getElementById("footPrivacyBtn")?.addEventListener("click", () => window.PlacifyFeatures.privacyModal());
    document.getElementById("footTermsBtn")?.addEventListener("click", () => window.PlacifyFeatures.termsModal());
    app.querySelectorAll(".theme-toggle-btn").forEach((b) => b.addEventListener("click", () => window.PlacifyFeatures.toggleTheme()));
    app.querySelectorAll(".faq-q").forEach((b) => b.addEventListener("click", () => b.parentElement.classList.toggle("open")));
    app.querySelectorAll("[data-auth-jump]").forEach((btn) => btn.addEventListener("click", () => openAuth(btn.dataset.authJump)));

    const applyCourseFilters = () => {
      const list = publicCourses.filter((c) => {
        const catOk = courseCatFilter === "ALL" || String(c.category || "").toUpperCase().includes(courseCatFilter);
        return catOk && (!courseSearchQuery || `${c.title} ${c.category} ${c.short_desc}`.toLowerCase().includes(courseSearchQuery.toLowerCase()));
      });
      document.getElementById("publicCourseGrid").innerHTML = renderCourseCards(list);
      bindCourseCardButtons();
    };
    document.getElementById("publicCourseSearch")?.addEventListener("input", (e) => {
      courseSearchQuery = e.target.value;
      applyCourseFilters();
    });
    app.querySelectorAll("[data-cat-pill]").forEach((pill) => {
      pill.onclick = () => {
        courseCatFilter = pill.dataset.catPill;
        app.querySelectorAll("[data-cat-pill]").forEach((x) => x.classList.toggle("active", x === pill));
        applyCourseFilters();
      };
    });

    bindCourseCardButtons();

    document.getElementById("enquiryForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      const btn = form.querySelector("button[type=submit]");
      const statusEl = document.getElementById("enqStatus");
      btn.disabled = true;
      try {
        const res = await api("/api/enquiries", {
          method: "POST",
          body: {
            name: form.name.value,
            email: form.email.value,
            phone: form.phone.value,
            course: form.course.value,
            message: form.message.value,
          },
        });
        statusEl.style.color = "var(--green)";
        statusEl.textContent = "✓ " + res.message;
        form.reset();
        toast("Enquiry sent to Admin live!", "success");
      } catch (err) {
        statusEl.style.color = "var(--red)";
        statusEl.textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderCourseCards(list) {
    if (!list.length) {
      return `<div class="empty-state" style="grid-column:1/-1;"><strong>No matching courses found</strong>Try searching for Java, Python, Aptitude, or Communication.</div>`;
    }
    return list.map((c, idx) => `
      <div class="course-card ${c.is_featured ? "dark-course" : ""}">
        <div class="course-top">
          <div class="course-icon" style="background:${esc(c.accent_color || "#c91424")};">${esc(c.icon_label || c.title.slice(0, 2))}</div>
          <small>0${idx + 1} / ${esc(c.category)}</small>
        </div>
        <h3>${esc(c.title)}</h3>
        <p>${esc(c.short_desc)}</p>
        <div class="course-meta">
          <span class="course-chip">${esc(c.duration)}</span>
          <span class="course-chip">${esc(c.module_count || 0)} Modules</span>
        </div>
        <div class="course-price">${formatINR(c.fee)}</div>
        <div class="course-actions">
          <button class="outline-btn" data-view-course="${c.id}">Syllabus</button>
          <button class="primary-btn" data-enquire-course="${esc(c.title)}">Enroll ↗</button>
        </div>
      </div>
    `).join("");
  }

  function bindCourseCardButtons() {
    document.querySelectorAll("[data-view-course]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const { course } = await api(`/api/public/courses/${btn.dataset.viewCourse}`);
          openModal(`${course.title} — Course Overview`, `
            <p style="color:var(--muted);font-size:14px;margin-bottom:14px;">${esc(course.description || course.short_desc)}</p>
            <div class="kpi-grid cols-3" style="margin-bottom:16px;">
              <div class="kpi-card tint-red"><div class="kpi-label">Duration</div><div style="font-weight:800;margin-top:4px;">${esc(course.duration)}</div></div>
              <div class="kpi-card tint-blue"><div class="kpi-label">Level</div><div style="font-weight:800;margin-top:4px;">${esc(course.level)}</div></div>
              <div class="kpi-card tint-green"><div class="kpi-label">Course Fee</div><div style="font-weight:800;margin-top:4px;">${formatINR(course.fee)}</div></div>
            </div>
            <h4 style="margin-bottom:10px;font-family:'Playfair Display',serif;">Course Syllabus (${(course.modules || []).length} Modules)</h4>
            <div class="syllabus-list">
              ${(course.modules || []).map((m) => `
                <div class="syllabus-item">
                  <div class="syllabus-head" style="cursor:default;">
                    <div class="syllabus-left"><span class="syllabus-dot">${m.module_no}</span><div><strong style="font-size:13px;">${esc(m.title)}</strong><div style="font-size:11px;color:var(--muted);">${esc(m.description)}</div></div></div>
                    <span class="badge badge-gray">${m.duration_hours} hrs</span>
                  </div>
                </div>
              `).join("") || "<p style='color:var(--muted);font-size:13px;'>Modules will be published soon.</p>"}
            </div>
            <div class="modal-actions">
              <button class="outline-btn" id="closeCourseModalBtn">Close</button>
              <button class="primary-btn" id="enrollFromModalBtn">Enroll / Login ↗</button>
            </div>
          `, {
            wide: true,
            onOpen: (root) => {
              root.querySelector("#closeCourseModalBtn").onclick = closeModal;
              root.querySelector("#enrollFromModalBtn").onclick = () => {
                closeModal();
                const user = getUser();
                if (user && user.role === "student") {
                  routeToRoleDashboard("student", "courses");
                } else {
                  openAuth("register");
                }
              };
            }
          });
        } catch (err) {
          toast(err.message, "error");
        }
      });
    });

    document.querySelectorAll("[data-enquire-course]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const user = getUser();
        if (user && user.role === "student") {
          routeToRoleDashboard("student", "courses");
        } else {
          const sel = document.getElementById("enqCourse");
          if (sel) sel.value = btn.dataset.enquireCourse;
          document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
        }
      });
    });
  }

  function openAuth(mode = "login") {
    authMode = mode;
    currentRoute = "auth";
    renderAuth();
  }

  function renderAuth() {
    const app = document.getElementById("app");
    app.innerHTML = `
      <div class="auth-shell">
        <div class="auth-topbar">
          ${brandHtml()}
          <button class="outline-btn" id="backHomeBtn">← Back to Home</button>
        </div>
        <div class="auth-main">
          <div class="auth-side">
            <div class="eyebrow"><span></span> Unified Role Portal</div>
            <h1>Learn today.<br><span>Lead tomorrow.</span></h1>
            <p>One secure login portal for Students, Trainers, Admin, HR, and Owner. The server verifies your role and opens your exact real-time dashboard.</p>
            <div class="auth-features">
              <div class="auth-feat"><strong>Students</strong><small>Courses, Syllabus, Meet, Assignments, Cert</small></div>
              <div class="auth-feat"><strong>Trainers</strong><small>Videos, Notes, Attendance & Grading</small></div>
              <div class="auth-feat"><strong>Admin & Owner</strong><small>Full CRUD, CSV Import, Fees & Reports</small></div>
              <div class="auth-feat"><strong>HR Panel</strong><small>Performance Charts & Job Postings</small></div>
            </div>
          </div>

          <div class="auth-card">
            <div class="auth-tabs">
              <button class="auth-tab ${authMode === "login" || authMode === "forgot" ? "active" : ""}" id="tabLogin">Login</button>
              <button class="auth-tab ${authMode === "register" || authMode === "otp" ? "active" : ""}" id="tabRegister">Register</button>
            </div>
            <div id="authFormHost"></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById("backHomeBtn").onclick = () => { currentRoute = "home"; renderHome(); };
    document.querySelector("[data-nav=home]")?.addEventListener("click", (e) => { e.preventDefault(); currentRoute = "home"; renderHome(); });
    document.getElementById("tabLogin").onclick = () => { authMode = "login"; renderAuth(); };
    document.getElementById("tabRegister").onclick = () => { authMode = "register"; renderAuth(); };

    const host = document.getElementById("authFormHost");
    if (authMode === "login") renderLoginForm(host);
    else if (authMode === "register") renderRegisterForm(host);
    else if (authMode === "otp") renderOtpForm(host);
    else renderForgotForm(host);
  }

  const EYE_OPEN_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
  const GOOGLE_SVG = `<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

  function pwFieldHtml(id, placeholder, extraAttrs = "") {
    return `
      <div class="pw-wrap">
        <input type="password" id="${id}" placeholder="${esc(placeholder)}" ${extraAttrs}>
        <button type="button" class="pw-eye-btn" data-toggle-pw="${id}" aria-label="Show or hide password">${EYE_OPEN_SVG}</button>
      </div>
    `;
  }

  function bindPwToggles(scope) {
    scope.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
      btn.onclick = () => {
        const inp = scope.querySelector("#" + btn.dataset.togglePw);
        if (!inp) return;
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        btn.innerHTML = show ? EYE_OFF_SVG : EYE_OPEN_SVG;
      };
    });
  }

  function bindGoogleBtn(btn) {
    btn?.addEventListener("click", () => {
      openModal("Continue with Google", `
        <p style="font-size:13px;color:var(--muted);line-height:1.7;margin-bottom:14px;">
          Live Google OAuth Sign-In activates automatically once your Google Cloud <code>GOOGLE_CLIENT_ID</code> is added in production environment settings.
        </p>
        <p style="font-size:13px;color:var(--black);margin-bottom:16px;">
          Right now, please use your <strong>Gmail address & password</strong> to Login or Register in seconds!
        </p>
        <div class="modal-actions">
          <button type="button" class="primary-btn" id="googleModalOk">Got it</button>
        </div>
      `, { onOpen: (root) => { root.querySelector("#googleModalOk").onclick = closeModal; } });
    });
  }

  function renderLoginForm(host) {
    const showDemos = publicInfo.show_demo_logins !== false;
    host.innerHTML = `
      <h2>Welcome Back</h2>
      <p class="sub">Enter your email & password to open your dashboard.</p>
      <form id="loginForm">
        <div class="form-field">
          <label>Email Address</label>
          <input type="email" id="loginEmail" required placeholder="you@gmail.com">
        </div>
        <div class="form-field">
          <label>Password</label>
          ${pwFieldHtml("loginPassword", "Enter password", "required")}
        </div>
        <div style="display:flex;justify-content:flex-end;margin-bottom:14px;">
          <button type="button" id="forgotLink" style="background:none;border:none;color:var(--red);font-size:12px;font-weight:700;">Forgot password?</button>
        </div>
        <button type="submit" class="primary-btn" style="width:100%;">Login to Dashboard ↗</button>
      </form>
      <div class="auth-divider">or</div>
      <button type="button" class="google-btn" id="googleLoginBtn">${GOOGLE_SVG}<span>Continue with Google</span></button>
      ${showDemos ? `
      <div class="demo-box">
        <div class="demo-box-title">Quick Demo Logins (Password: Placify@123)</div>
        <div class="demo-grid">
          <button type="button" class="demo-chip" data-demo="student@placify.edu">Student</button>
          <button type="button" class="demo-chip" data-demo="trainer@placify.edu">Trainer</button>
          <button type="button" class="demo-chip" data-demo="admin@placify.edu">Admin</button>
          <button type="button" class="demo-chip" data-demo="hr@placify.edu">HR</button>
          <button type="button" class="demo-chip" data-demo="owner@placify.edu">Owner</button>
        </div>
      </div>` : ""}
    `;
    bindPwToggles(host);
    bindGoogleBtn(host.querySelector("#googleLoginBtn"));
    host.querySelector("#forgotLink").onclick = () => { authMode = "forgot"; renderAuth(); };
    host.querySelectorAll("[data-demo]").forEach((btn) => {
      btn.onclick = () => {
        host.querySelector("#loginEmail").value = btn.dataset.demo;
        host.querySelector("#loginPassword").value = "Placify@123";
      };
    });
    host.querySelector("#loginForm").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        const res = await api("/api/auth/login", {
          method: "POST",
          body: {
            email: host.querySelector("#loginEmail").value,
            password: host.querySelector("#loginPassword").value,
          },
        });
        setSession(res.token, res.user);
        startRealtime();
        toast(`Welcome, ${res.user.name}!`, "success");
        routeToRoleDashboard(res.user.role);
      } catch (err) {
        toast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    };
  }

  function renderRegisterForm(host) {
    host.innerHTML = `
      <h2>Create Account</h2>
      <p class="sub">Students register freely. Course Admins, Trainers & HR enter your team Invite Code.</p>
      <form id="registerForm">
        <div class="form-field">
          <label>Register As</label>
          <select id="regRole">
            <option value="student">Student</option>
            <option value="trainer">Course Trainer</option>
            <option value="admin">Course Admin</option>
            <option value="hr">HR Team</option>
          </select>
        </div>

        <div class="form-field hidden" id="inviteCodeWrap">
          <label>Team Invite Code <small style="color:var(--red);">(Required for Admin / Trainer / HR)</small></label>
          <input id="regInviteCode" placeholder="Enter your Placify team invite code">
        </div>

        <div class="form-field" id="courseFieldWrap">
          <label id="regCourseLabel">Interested Course</label>
          <select id="regCourse">
            <option value="">Select a course</option>
            ${publicCourses.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join("")}
          </select>
        </div>

        <div class="form-field hidden" id="importanceFieldWrap">
          <label id="importanceLabel">Important Role Focus / Priority</label>
          <select id="regImportance">
            <option value="Placements & Drives">Placements & Drives</option>
            <option value="Student Monitoring">Student Monitoring</option>
            <option value="Interview Scheduling">Interview Scheduling</option>
            <option value="Campus Coordination">Campus Coordination</option>
            <option value="Course Operations & Quality">Course Operations & Quality</option>
            <option value="Live Training & Doubt Solving">Live Training & Doubt Solving</option>
          </select>
        </div>

        <div class="form-field">
          <label>Full Name</label>
          <input id="regName" required placeholder="Your full name">
        </div>
        <div class="form-row">
          <div class="form-field">
            <label>Email</label>
            <input type="email" id="regEmail" required placeholder="you@gmail.com">
          </div>
          <div class="form-field">
            <label>Phone Number</label>
            <input type="tel" id="regPhone" required placeholder="+91 ...">
          </div>
        </div>

        <div id="studentExtraWrap">
          <div class="form-row">
            <div class="form-field">
              <label>College Name</label>
              <input id="regCollege" placeholder="Enter college name">
            </div>
            <div class="form-field">
              <label>Department</label>
              <input id="regDept" placeholder="CSE / IT / ECE">
            </div>
          </div>
          <div class="form-row">
            <div class="form-field">
              <label>Degree</label>
              <select id="regDegree">
                <option value="">Select degree</option>
                <option>B.E</option><option>B.Tech</option><option>B.Sc</option>
                <option>BCA</option><option>MCA</option><option>M.Sc</option><option>Other</option>
              </select>
            </div>
            <div class="form-field">
              <label>Year of Study</label>
              <select id="regYear">
                <option value="">Select year</option>
                <option>1st Year</option><option>2nd Year</option><option>3rd Year</option>
                <option>4th Year</option><option>Graduate</option>
              </select>
            </div>
          </div>
        </div>

        <div class="form-field hidden" id="staffDeptWrap">
          <label>Department / Specialization</label>
          <input id="regStaffDept" placeholder="e.g., Full Stack / Placements / HR">
        </div>

        <div class="form-field">
          <label>Password (6+ characters)</label>
          ${pwFieldHtml("regPassword", "Create password", 'minlength="6" required')}
        </div>
        <button type="submit" class="primary-btn" style="width:100%;">Continue & Verify Email →</button>
      </form>
      <div class="auth-divider">or</div>
      <button type="button" class="google-btn" id="googleRegBtn">${GOOGLE_SVG}<span>Continue with Google</span></button>
    `;
    bindPwToggles(host);
    bindGoogleBtn(host.querySelector("#googleRegBtn"));

    const roleSel = host.querySelector("#regRole");
    const inviteWrap = host.querySelector("#inviteCodeWrap");
    const inviteInp = host.querySelector("#regInviteCode");
    const courseWrap = host.querySelector("#courseFieldWrap");
    const courseLabel = host.querySelector("#regCourseLabel");
    const courseSel = host.querySelector("#regCourse");
    const impWrap = host.querySelector("#importanceFieldWrap");
    const impLabel = host.querySelector("#importanceLabel");
    const studentExtra = host.querySelector("#studentExtraWrap");
    const staffDeptWrap = host.querySelector("#staffDeptWrap");

    roleSel.onchange = () => {
      const r = roleSel.value;
      const isStudent = r === "student";
      const isHr = r === "hr";
      inviteWrap.classList.toggle("hidden", isStudent);
      inviteInp.required = !isStudent;
      studentExtra.classList.toggle("hidden", !isStudent);
      staffDeptWrap.classList.toggle("hidden", isStudent);

      // HR does NOT get Interested Course; instead gets Important Role Focus / Priority
      courseWrap.classList.toggle("hidden", isHr);
      courseSel.required = (r === "admin" || r === "trainer");
      courseLabel.textContent = (r === "admin" || r === "trainer") ? "Assigned Course (Required)" : "Interested Course";

      impWrap.classList.toggle("hidden", isStudent);
      impLabel.textContent = isHr ? "Important Focus Area (HR Priority)" : "Important Focus / Priority";
    };

    host.querySelector("#registerForm").onsubmit = async (e) => {
      e.preventDefault();
      const r = roleSel.value;
      const isStudent = r === "student";
      const btn = e.target.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        const res = await api("/api/auth/register", {
          method: "POST",
          body: {
            role: r,
            invite_code: inviteInp.value.trim(),
            name: host.querySelector("#regName").value,
            email: host.querySelector("#regEmail").value,
            phone: host.querySelector("#regPhone").value,
            college: isStudent ? host.querySelector("#regCollege").value : "",
            department: isStudent ? host.querySelector("#regDept").value : host.querySelector("#regStaffDept").value,
            degree: isStudent ? host.querySelector("#regDegree").value : "",
            year_of_study: isStudent ? host.querySelector("#regYear").value : "",
            course_id: r === "hr" ? null : (courseSel.value || null),
            bio: isStudent ? "" : `Priority: ${host.querySelector("#regImportance").value}`,
            password: host.querySelector("#regPassword").value,
          },
        });
        pendingEmail = res.email;
        pendingDevOtp = res.dev_otp || "";
        authMode = "otp";
        toast(res.message, "success");
        renderAuth();
      } catch (err) {
        toast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    };
  }

  function renderOtpForm(host) {
    host.innerHTML = `
      <h2>Verify Your Email</h2>
      <p class="sub">Enter the 6-digit OTP code sent to <strong>${esc(pendingEmail)}</strong>.</p>
      ${pendingDevOtp ? `<div class="otp-banner">Verification Code (Preview Mode): <strong>${esc(pendingDevOtp)}</strong></div>` : ""}
      <form id="otpForm">
        <div class="form-field">
          <label>6-Digit Verification Code</label>
          <input id="otpCode" maxlength="6" required placeholder="123456" value="${esc(pendingDevOtp)}" style="letter-spacing:4px;font-weight:800;text-align:center;font-size:18px;">
        </div>
        <button type="submit" class="primary-btn" style="width:100%;">Verify & Open Dashboard ✓</button>
      </form>
    `;
    host.querySelector("#otpForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/verify-otp", {
          method: "POST",
          body: { email: pendingEmail, code: host.querySelector("#otpCode").value.trim() },
        });
        setSession(res.token, res.user);
        startRealtime();
        toast(res.message, "success");
        routeToRoleDashboard(res.user.role);
      } catch (err) {
        toast(err.message, "error");
      }
    };
  }

  function renderForgotForm(host) {
    host.innerHTML = `
      <h2>Reset Password</h2>
      <p class="sub">Get a reset code to set a new password securely.</p>
      <form id="forgotReqForm">
        <div class="form-field">
          <label>Account Email</label>
          <input type="email" id="fpEmail" required placeholder="you@placify.edu">
        </div>
        <button type="submit" class="outline-btn" style="width:100%;margin-bottom:16px;">Send Reset Code</button>
      </form>
      <div id="fpResetWrap" class="hidden">
        <div id="fpOtpBanner" class="otp-banner hidden"></div>
        <form id="fpResetForm">
          <div class="form-field"><label>6-Digit Code</label><input id="fpCode" required></div>
          <div class="form-field"><label>New Password</label>${pwFieldHtml("fpNewPw", "Enter new password", 'minlength="6" required')}</div>
          <button type="submit" class="primary-btn" style="width:100%;">Update Password</button>
        </form>
      </div>
    `;
    bindPwToggles(host);
    host.querySelector("#forgotReqForm").onsubmit = async (e) => {
      e.preventDefault();
      const email = host.querySelector("#fpEmail").value;
      try {
        const res = await api("/api/auth/forgot-password", { method: "POST", body: { email } });
        toast(res.message, "info");
        host.querySelector("#fpResetWrap").classList.remove("hidden");
        if (res.dev_otp) {
          const b = host.querySelector("#fpOtpBanner");
          b.classList.remove("hidden");
          b.innerHTML = `Reset Code (Preview Mode): <strong>${esc(res.dev_otp)}</strong>`;
          host.querySelector("#fpCode").value = res.dev_otp;
        }
      } catch (err) {
        toast(err.message, "error");
      }
    };
    host.querySelector("#fpResetForm").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await api("/api/auth/reset-password", {
          method: "POST",
          body: {
            email: host.querySelector("#fpEmail").value,
            code: host.querySelector("#fpCode").value,
            new_password: host.querySelector("#fpNewPw").value,
          },
        });
        toast(res.message, "success");
        authMode = "login";
        renderAuth();
      } catch (err) {
        toast(err.message, "error");
      }
    };
  }

  function routeToRoleDashboard(role, tab = null) {
    window.Placify.clearPortalListeners();
    currentRoute = "dashboard";
    if (role === "student") window.StudentPortal.mount(tab || "dashboard");
    else if (role === "trainer") window.TrainerPortal.mount(tab || "overview");
    else if (role === "hr") window.HrPortal.mount(tab || "dashboard");
    else if (role === "admin" || role === "owner") window.AdminPortal.mount(tab || "dashboard");
    else { currentRoute = "home"; renderHome(); }
  }

  function logout() {
    window.Placify.clearPortalListeners();
    clearSession();
    toast("Logged out successfully.", "info");
    currentRoute = "home";
    renderHome();
  }

  async function loadPublicData() {
    try {
      const [infoRes, courseRes, trRes] = await Promise.all([
        api("/api/public/info"),
        api("/api/public/courses"),
        api("/api/public/trainers"),
      ]);
      publicInfo = infoRes;
      publicCourses = courseRes.courses || [];
      publicTrainers = trRes.trainers || [];
    } catch { /* silent fallback */ }
  }

  async function refreshUnreadBadge() {
    const user = getUser();
    if (!user || !window.Placify.getToken() || user.role === "hr") return;
    try {
      const key = `placify_last_chat_${user.id}`;
      const after = Number(localStorage.getItem(key) || 0);
      const r = await api(`/api/chat/unread?after_id=${after}`);
      unreadChatCount = r.unread || 0;
      document.querySelectorAll("[data-dnav='chat'] .nav-unread-pill").forEach((el) => {
        el.textContent = unreadChatCount > 0 ? String(unreadChatCount) : "";
        el.classList.toggle("hidden", unreadChatCount <= 0);
      });
    } catch {}
  }

  async function init() {
    window.PlacifyFeatures.initTheme();
    await loadPublicData();
    startRealtime();
    const homeListener = async (ev) => {
      if (ev.topic === "chat") {
        refreshUnreadBadge();
      }
      if (["sync", "courses", "students", "jobs"].includes(ev.topic) && currentRoute === "home") {
        await loadPublicData();
        const grid = document.getElementById("publicCourseGrid");
        if (grid) {
          const filtered = publicCourses.filter((c) => !courseSearchQuery || `${c.title} ${c.category} ${c.short_desc}`.toLowerCase().includes(courseSearchQuery.toLowerCase()));
          grid.innerHTML = renderCourseCards(filtered);
          bindCourseCardButtons();
        }
      }
    };
    homeListener._keepOnRoute = true;
    onRealtime(homeListener);

    const user = getUser();
    if (user && window.Placify.getToken()) {
      try {
        const res = await api("/api/auth/me");
        window.Placify.updateUser(res.user);
        routeToRoleDashboard(res.user.role);
        return;
      } catch {
        clearSession();
      }
    }
    renderHome();
  }

  // Shared sidebar shell builder used by Student, Trainer, Admin, HR & Owner portals
  function renderDashShell({ roleLabel, navItems, activeKey, title, onNav, contentHtml }) {
    const user = getUser() || { name: "User", role: roleLabel };
    const fullRoleBadge = user.assigned_course_title ? `${roleLabel} • ${user.assigned_course_title}` : roleLabel;
    const initials = (user.name || "P").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const app = document.getElementById("app");
    app.innerHTML = `
      <div class="dash-shell">
        <aside class="dash-sidebar" id="dashSidebar">
          <div class="dash-brand">
            <span class="brand-mark" style="width:36px;height:36px;font-size:19px;">P</span>
            <span class="brand-text"><strong style="font-size:19px;">Placify</strong><small>Portal</small></span>
          </div>
          <div class="dash-user-card">
            <div class="dash-avatar">${esc(initials)}</div>
            <div class="dash-user-info">
              <strong>${esc(user.name)}</strong>
              <span>${esc(fullRoleBadge)}</span>
            </div>
          </div>
          <nav class="dash-nav">
            ${navItems.map((it) => `
              <button class="dash-nav-btn ${it.key === activeKey ? "active" : ""}" data-dnav="${esc(it.key)}">
                <span class="ni">${it.icon}</span><span>${esc(it.label)}</span>
                ${it.key === "chat" ? `<span class="nav-unread-pill ${unreadChatCount > 0 ? "" : "hidden"}">${unreadChatCount || ""}</span>` : ""}
              </button>
            `).join("")}
          </nav>
          <button class="dash-logout" id="dashLogoutBtn">↩ Logout</button>
        </aside>

        <div class="dash-main">
          <header class="dash-topbar">
            <div class="dash-topbar-left">
              <button class="dash-mobile-btn" id="dashMobileBtn" aria-label="Menu">☰</button>
              <h1>${esc(title)}</h1>
            </div>
            <div class="dash-topbar-right">
              <span class="live-pill">Real-Time Sync</span>
              ${window.PlacifyFeatures.themeBtnHtml()}
              <button class="btn-sm" id="dashHomeBtn">🌐 Home</button>
            </div>
          </header>
          <main class="dash-content" id="dashBody">${contentHtml || '<div class="empty-state">Loading...</div>'}</main>
        </div>
      </div>
    `;

    const sidebar = document.getElementById("dashSidebar");
    document.getElementById("dashMobileBtn")?.addEventListener("click", () => sidebar.classList.toggle("open"));
    document.getElementById("dashLogoutBtn")?.addEventListener("click", logout);
    document.getElementById("dashHomeBtn")?.addEventListener("click", () => { currentRoute = "home"; loadPublicData().then(renderHome); });
    app.querySelectorAll(".theme-toggle-btn").forEach((b) => b.addEventListener("click", () => window.PlacifyFeatures.toggleTheme()));
    app.querySelectorAll("[data-dnav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sidebar.classList.remove("open");
        onNav(btn.dataset.dnav);
      });
    });
    if (activeKey === "chat" && user.id) {
      api(`/api/chat/unread?after_id=0`).then((r) => {
        if (r.max_id) localStorage.setItem(`placify_last_chat_${user.id}`, String(r.max_id));
        unreadChatCount = 0;
        refreshUnreadBadge();
      }).catch(() => {});
    } else {
      refreshUnreadBadge();
    }
  }

  return { init, renderHome, openAuth, logout, renderDashShell, routeToRoleDashboard, getPublicCourses: () => publicCourses };
})();

document.addEventListener("DOMContentLoaded", () => window.PlacifyApp.init());
