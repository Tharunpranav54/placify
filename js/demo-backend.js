/* Placify Static Live Adapter for GitHub Pages (localStorage DB + full CRUD + 3-channel Chat w/ photos + Invite-Code Staff Reg) */
(function () {
  const DB_KEY = "placify_gh_db_v2";
  const REAL_FETCH = window.fetch.bind(window);
  const INVITE_CODES = {
    admin: "PLACIFY-ADMIN-2027",
    trainer: "PLACIFY-TRAINER-2027",
    hr: "PLACIFY-HR-2027",
  };

  let dbVersion = Date.now();
  const listeners = new Set();
  function notify(topic) {
    dbVersion = Date.now();
    const ev = { data: JSON.stringify({ topic, version: dbVersion, ts: Math.floor(dbVersion / 1000) }) };
    listeners.forEach((fn) => { try { fn(ev); } catch {} });
  }
  window.EventSource = function () {
    this.addEventListener = (name, fn) => { if (name === "update") listeners.add(fn); };
    this.removeEventListener = (name, fn) => { listeners.delete(fn); };
    this.close = () => { listeners.clear(); };
  };

  function todayISO(offsetDays = 0) {
    return new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
  }
  function nowStr() {
    return new Date().toISOString().slice(0, 19).replace("T", " ");
  }
  function fileToDataUrl(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  }

  function makeSeed() {
    const now = nowStr();
    const users = [
      { id: 1, name: "Tharun", email: "owner@placify.edu", pw: "Placify@123", role: "owner", phone: "+91 98765 43210", department: "Leadership", assigned_course_id: null, status: "active", email_verified: 1, created_at: now },
      { id: 2, name: "Placify Admin", email: "admin@placify.edu", pw: "Placify@123", role: "admin", phone: "+91 90000 00002", department: "Operations", assigned_course_id: null, status: "active", email_verified: 1, created_at: now },
      { id: 3, name: "Meenakshi R", email: "hr@placify.edu", pw: "Placify@123", role: "hr", phone: "+91 90000 00003", department: "Placements & HR", assigned_course_id: null, status: "active", email_verified: 1, created_at: now },
      { id: 4, name: "Java Admin", email: "java.admin@placify.edu", pw: "Placify@123", role: "admin", department: "Java Operations", assigned_course_id: 1, status: "active", email_verified: 1, created_at: now },
      { id: 5, name: "Karthik S (Java Trainer)", email: "java.trainer@placify.edu", pw: "Placify@123", role: "trainer", department: "Java & Full Stack", assigned_course_id: 1, status: "active", email_verified: 1, created_at: now },
      { id: 6, name: "Python Admin", email: "python.admin@placify.edu", pw: "Placify@123", role: "admin", department: "Python Operations", assigned_course_id: 2, status: "active", email_verified: 1, created_at: now },
      { id: 7, name: "Anitha V (Python Trainer)", email: "python.trainer@placify.edu", pw: "Placify@123", role: "trainer", department: "Python & Backend", assigned_course_id: 2, status: "active", email_verified: 1, created_at: now },
      { id: 8, name: "Web Dev Admin", email: "web.admin@placify.edu", pw: "Placify@123", role: "admin", department: "Web Dev Operations", assigned_course_id: 5, status: "active", email_verified: 1, created_at: now },
      { id: 9, name: "Suresh K (Web Trainer)", email: "web.trainer@placify.edu", pw: "Placify@123", role: "trainer", department: "Web Development", assigned_course_id: 5, status: "active", email_verified: 1, created_at: now },
      { id: 10, name: "Aptitude Admin", email: "aptitude.admin@placify.edu", pw: "Placify@123", role: "admin", department: "Aptitude Operations", assigned_course_id: 3, status: "active", email_verified: 1, created_at: now },
      { id: 11, name: "Lakshmi N (Aptitude Trainer)", email: "aptitude.trainer@placify.edu", pw: "Placify@123", role: "trainer", department: "Aptitude", assigned_course_id: 3, status: "active", email_verified: 1, created_at: now },
      { id: 12, name: "English Admin", email: "english.admin@placify.edu", pw: "Placify@123", role: "admin", department: "Communicative English", assigned_course_id: 4, status: "active", email_verified: 1, created_at: now },
      { id: 13, name: "Deepa M (English Trainer)", email: "english.trainer@placify.edu", pw: "Placify@123", role: "trainer", department: "Communicative English", assigned_course_id: 4, status: "active", email_verified: 1, created_at: now },
      { id: 14, name: "Soft Skills Admin", email: "softskills.admin@placify.edu", pw: "Placify@123", role: "admin", department: "Soft Skills", assigned_course_id: 6, status: "active", email_verified: 1, created_at: now },
      { id: 15, name: "Aravind P (Soft Skills Trainer)", email: "softskills.trainer@placify.edu", pw: "Placify@123", role: "trainer", department: "Soft Skills", assigned_course_id: 6, status: "active", email_verified: 1, created_at: now },
      { id: 16, name: "Tharun Pranav", email: "student@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11001", college: "PSG College of Technology", department: "CSE", degree: "B.E", year_of_study: "3rd Year", roll_no: "PLF-2026-001", status: "active", email_verified: 1, created_at: now },
      { id: 17, name: "Priya Dharshini", email: "priya@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11002", college: "Anna University", department: "IT", degree: "B.Tech", year_of_study: "4th Year", roll_no: "PLF-2026-002", status: "active", email_verified: 1, created_at: now },
    ];
    const courses = [
      { id: 1, slug: "java-full-stack", title: "Java Full Stack", category: "PROGRAMMING", short_desc: "Build strong programming skills with Java, OOPs, Spring Boot & MySQL.", description: "Master core Java through full stack application development with Spring Boot REST APIs, MySQL database design, and real-time deployment projects.", duration: "3 Months", language: "English / Tamil", level: "Beginner - Advanced", end_date: "30 Dec 2026", fee: 8999, icon_label: "Jv", accent_color: "#c91424", trainer_id: 5, is_featured: 0, status: "active" },
      { id: 2, slug: "python-full-stack", title: "Python Full Stack", category: "PROGRAMMING", short_desc: "Code smart, think ahead with Python, Flask APIs, databases & projects.", description: "Start from Python fundamentals and grow into building scalable web APIs, automation scripts, and SQL-backed applications.", duration: "3 Months", language: "English / Tamil", level: "Beginner - Advanced", end_date: "15 Jan 2027", fee: 7999, icon_label: "Py", accent_color: "#28618b", trainer_id: 7, is_featured: 1, status: "active" },
      { id: 3, slug: "aptitude", title: "Aptitude", category: "CAREER SKILLS", short_desc: "Sharpen your logical thinking, quantitative speed & placement test accuracy.", description: "Focused placement-ready training covering quantitative aptitude, logical reasoning, data interpretation, and timed mock assessments.", duration: "2 Months", language: "English", level: "All Levels", end_date: "20 Feb 2027", fee: 2999, icon_label: "Ap", accent_color: "#373b6d", trainer_id: 11, is_featured: 0, status: "active" },
      { id: 4, slug: "communication", title: "Communicative English", category: "CAREER SKILLS", short_desc: "Express your ideas clearly, speak with confidence and stand out in interviews.", description: "Interactive spoken English, group discussions, resume storytelling, presentation delivery, and 1-on-1 mock HR interviews.", duration: "6 Weeks", language: "English", level: "All Levels", end_date: "10 Mar 2027", fee: 2499, icon_label: "En", accent_color: "#853b8e", trainer_id: 13, is_featured: 0, status: "active" },
      { id: 5, slug: "web-development", title: "Web Development", category: "PROGRAMMING", short_desc: "Build modern responsive websites with HTML, CSS, JavaScript & React basics.", description: "Hands-on frontend and web deployment course covering semantic HTML5, modern CSS Grid/Flexbox, interactive JavaScript, API integration, and live portfolio projects.", duration: "3 Months", language: "English / Tamil", level: "Beginner - Advanced", end_date: "25 Feb 2027", fee: 6999, icon_label: "Wd", accent_color: "#0f766e", trainer_id: 9, is_featured: 0, status: "active" },
      { id: 6, slug: "soft-skills", title: "Soft Skills", category: "CAREER SKILLS", short_desc: "Master teamwork, leadership, email etiquette, time management & interview confidence.", description: "Practical workplace readiness program designed to help students succeed in group discussions, corporate communication, resume building, and HR interviews.", duration: "4 Weeks", language: "English", level: "All Levels", end_date: "15 Mar 2027", fee: 1999, icon_label: "Ss", accent_color: "#b45309", trainer_id: 15, is_featured: 0, status: "active" },
    ];
    const modules = [
      { id: 1, course_id: 1, module_no: 1, title: "Module 1 - Java Basics", description: "JDK setup, data types, loops, arrays & methods.", duration_hours: 6 },
      { id: 2, course_id: 1, module_no: 2, title: "Module 2 - OOPs Concepts", description: "Classes, inheritance, polymorphism & abstraction.", duration_hours: 8 },
      { id: 3, course_id: 1, module_no: 3, title: "Module 3 - Exception Handling", description: "Try-catch, custom exceptions & debugging.", duration_hours: 5 },
      { id: 4, course_id: 1, module_no: 4, title: "Module 4 - Collections Framework", description: "List, Set, Map, Iterators & interview problems.", duration_hours: 8 },
      { id: 5, course_id: 1, module_no: 5, title: "Module 5 - Multithreading", description: "Threads, Runnable, ExecutorService & mini project.", duration_hours: 7 },
      { id: 6, course_id: 2, module_no: 1, title: "Module 1 - Python Fundamentals", description: "Variables, control flow, lists, tuples & dicts.", duration_hours: 6 },
      { id: 7, course_id: 2, module_no: 2, title: "Module 2 - Functions & Modules", description: "Lambdas, packages & virtual environments.", duration_hours: 5 },
      { id: 8, course_id: 2, module_no: 3, title: "Module 3 - Web APIs with Flask", description: "REST APIs, databases & authentication.", duration_hours: 9 },
      { id: 9, course_id: 3, module_no: 1, title: "Module 1 - Percentages & Ratios", description: "Shortcuts for percentages, profit/loss & ratios.", duration_hours: 4 },
      { id: 10, course_id: 3, module_no: 2, title: "Module 2 - Logical Reasoning", description: "Seating, syllogisms, blood relations & puzzles.", duration_hours: 5 },
      { id: 11, course_id: 4, module_no: 1, title: "Module 1 - Spoken English Fluency", description: "Vocabulary, pronunciation & confident speaking.", duration_hours: 4 },
      { id: 12, course_id: 4, module_no: 2, title: "Module 2 - Mock HR Interviews", description: "STAR method answers & self-introduction.", duration_hours: 5 },
      { id: 13, course_id: 5, module_no: 1, title: "Module 1 - HTML5 & CSS3", description: "Semantic web, Flexbox, Grid & responsive design.", duration_hours: 8 },
      { id: 14, course_id: 5, module_no: 2, title: "Module 2 - JavaScript & Hosting", description: "DOM, Fetch API & live portfolio deployment.", duration_hours: 9 },
      { id: 15, course_id: 6, module_no: 1, title: "Module 1 - Corporate Etiquette", description: "First impressions, body language & teamwork.", duration_hours: 3 },
      { id: 16, course_id: 6, module_no: 2, title: "Module 2 - Resume & LinkedIn", description: "ATS resumes & project storytelling.", duration_hours: 4 },
    ];
    const batches = [
      { id: 1, name: "Java Batch A - Evening", course_id: 1, trainer_id: 5, timing: "7:00 PM - 8:00 PM", capacity: 120, status: "active" },
      { id: 2, name: "Python Batch A - Evening", course_id: 2, trainer_id: 7, timing: "7:00 PM - 8:30 PM", capacity: 120, status: "active" },
      { id: 3, name: "Aptitude Weekend Batch", course_id: 3, trainer_id: 11, timing: "10:00 AM - 12:00 PM", capacity: 200, status: "active" },
      { id: 4, name: "English Pro Batch", course_id: 4, trainer_id: 13, timing: "6:00 PM - 7:00 PM", capacity: 150, status: "active" },
      { id: 5, name: "Web Dev Evening Batch", course_id: 5, trainer_id: 9, timing: "6:30 PM - 8:00 PM", capacity: 120, status: "active" },
      { id: 6, name: "Soft Skills Weekend Batch", course_id: 6, trainer_id: 15, timing: "2:00 PM - 4:00 PM", capacity: 120, status: "active" },
    ];
    const enrollments = [
      { id: 1, student_id: 16, course_id: 1, batch_id: 1, status: "active", progress_pct: 60, enrolled_at: now },
      { id: 2, student_id: 16, course_id: 2, batch_id: 2, status: "active", progress_pct: 33, enrolled_at: now },
      { id: 3, student_id: 17, course_id: 1, batch_id: 1, status: "active", progress_pct: 100, enrolled_at: now },
    ];
    const module_progress = [
      { student_id: 16, course_id: 1, module_id: 1 }, { student_id: 16, course_id: 1, module_id: 2 }, { student_id: 16, course_id: 1, module_id: 3 },
      { student_id: 16, course_id: 2, module_id: 6 },
    ];
    const materials = [
      { id: 1, course_id: 1, module_id: 1, kind: "video", title: "Java Basics & Environment Setup", description: "JDK, IDE, variables and loops walkthrough.", url: "https://www.youtube.com/embed/eIrMbAQSU34", uploaded_by: 5, created_at: now },
      { id: 2, course_id: 1, module_id: 1, kind: "note", title: "Java Quick Reference PDF", description: "Syntax cheat sheet & coding exercises.", url: "https://docs.oracle.com/javase/tutorial/", uploaded_by: 5, created_at: now },
    ];
    const assignments = [
      { id: 1, course_id: 1, title: "Task: Build a Login Page", description: "Responsive login UI using HTML, CSS & JS.", due_date: "2027-01-15", max_marks: 100, created_by: 5, created_at: now },
    ];
    const submissions = [
      { id: 1, assignment_id: 1, student_id: 16, notes: "Completed with validation!", submission_url: "https://github.com/Tharunpranav54/placify", marks: 92, feedback: "Great work!", status: "graded", submitted_at: now },
    ];
    const attendance = [];
    for (let i = 0; i < 12; i++) {
      attendance.push({ id: i + 1, student_id: 16, course_id: 1, session_date: todayISO(-i * 2), status: i === 5 ? "absent" : "present", remarks: "" });
      attendance.push({ id: 20 + i, student_id: 17, course_id: 1, session_date: todayISO(-i * 2), status: "present", remarks: "" });
    }
    const live_classes = [
      { id: 1, course_id: 1, title: "Java Full Stack - Live Session", meet_link: "https://meet.google.com/new", session_date: todayISO(0), session_time: "7:00 PM - 8:00 PM", is_live: 1, created_by: 5 },
      { id: 2, course_id: 2, title: "Python Full Stack - REST APIs Lab", meet_link: "https://meet.google.com/new", session_date: todayISO(1), session_time: "7:00 PM - 8:30 PM", is_live: 0, created_by: 7 },
    ];
    const projects = [
      { id: 1, student_id: 16, course_id: 1, title: "Smart Diet Planner", description: "Personalized meal plans based on calorie goals.", status: "In Progress", repo_url: "https://github.com/Tharunpranav54/placify", demo_url: "", image_url: "", trainer_feedback: "Keep it up!", updated_at: now },
    ];
    const payments = [
      { id: 1, receipt_no: "PLF-RCPT-1001", student_id: 16, course_id: 1, amount: 8999, method: "UPI", status: "paid", transaction_ref: "UPI12345", paid_at: now },
    ];
    const certificates = [
      { id: 1, cert_code: "PLF-CERT-2026-0101", student_id: 17, course_id: 1, status: "approved", requested_at: now, approved_at: now },
    ];
    const notices = [
      { id: 1, title: "Welcome to Placify Institute!", body: "All courses, live Google Meet links, and real-time chat channels are now live.", audience: "all", priority: "high", created_at: now },
    ];
    const jobs = [
      { id: 1, title: "Junior Java Developer", company: "Tech Solutions Bengaluru", location: "Bengaluru", job_type: "Full Time", package_lpa: "4.5 - 6.5 LPA", skills: "Java, OOPs, SQL, Spring Boot", description: "Freshers strong in Java & SQL.", deadline: "2027-02-15", status: "open" },
    ];
    const job_applications = [];
    const enquiries = [];
    const quizzes = [
      { id: 1, course_id: 1, title: "Java Basics & OOPs Quiz", description: "Quick auto-graded concept check", pass_pct: 60, questions: [{ q: "Which keyword creates an object in Java?", options: ["new", "make", "create"], answer: 0 }, { q: "Which concept allows one interface, multiple forms?", options: ["Encapsulation", "Polymorphism", "Compilation"], answer: 1 }], attempts: [] },
      { id: 2, course_id: 2, title: "Python Fundamentals Quiz", description: "Core Python syntax & data types", pass_pct: 60, questions: [{ q: "Which keyword defines a function in Python?", options: ["func", "def", "function"], answer: 1 }, { q: "Which type is immutable in Python?", options: ["List", "Dictionary", "Tuple"], answer: 2 }], attempts: [] },
    ];
    const chat_messages = [
      { id: 1, channel: "community", sender_id: 5, recipient_id: null, body: "Welcome everyone! Share coding doubts or screenshots here.", image_url: "", created_at: now },
      { id: 2, channel: "support", sender_id: 2, recipient_id: 16, body: "Hi! Message our Admin & Trainers team anytime here.", image_url: "", created_at: now },
      { id: 3, channel: "private", sender_id: 5, recipient_id: 16, body: "Hi Tharun, ask your Java doubts privately here anytime!", image_url: "", created_at: now },
    ];
    return { users, courses, modules, batches, enrollments, module_progress, materials, assignments, submissions, attendance, live_classes, projects, payments, certificates, notices, jobs, job_applications, enquiries, quizzes, chat_messages, otp: {} };
  }

  function loadDB() {
    try { const raw = localStorage.getItem(DB_KEY); if (raw) return JSON.parse(raw); } catch {}
    const s = makeSeed(); saveDB(s); return s;
  }
  function saveDB(db) { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch {} }
  function nextId(arr) { return arr.length ? Math.max(...arr.map((x) => Number(x.id || 0))) + 1 : 1; }
  function getCourseTitle(db, cid) { return db.courses.find((c) => c.id === Number(cid))?.title || ""; }
  function getUserName(db, uid) { return db.users.find((u) => u.id === Number(uid))?.name || ""; }
  function cleanUser(db, u) {
    const c = { ...u, assigned_course_title: u.assigned_course_id ? getCourseTitle(db, u.assigned_course_id) : "" };
    delete c.pw; return c;
  }
  function jsonResp(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  }
  function calcAtt(db, sid, month = "") {
    const rows = db.attendance.filter((a) => a.student_id === Number(sid) && (!month || a.session_date.startsWith(month)))
      .map((a) => ({ ...a, course_title: getCourseTitle(db, a.course_id) }));
    const present = rows.filter((r) => r.status === "present" || r.status === "late").length;
    return { rows, pct: rows.length ? Math.round((present / rows.length) * 100) : 0, total: rows.length, present };
  }
  function currentUser(db, opts) {
    const auth = (opts?.headers && (opts.headers.Authorization || opts.headers.authorization)) || "";
    const tok = auth.replace(/^Bearer\s+/i, "").trim();
    const m = tok.match(/^gh-tok-(\d+)$/);
    return m ? db.users.find((u) => u.id === Number(m[1])) || null : null;
  }
  async function parseBody(opts) {
    if (!opts || !opts.body) return { data: {}, imageFile: null };
    if (opts.body instanceof FormData) {
      const data = {}; let imageFile = null;
      opts.body.forEach((v, k) => { if (v instanceof File) { if (k === "image") imageFile = v; } else data[k] = v; });
      return { data, imageFile };
    }
    if (typeof opts.body === "string") { try { return { data: JSON.parse(opts.body), imageFile: null }; } catch { return { data: {}, imageFile: null }; } }
    return { data: opts.body, imageFile: null };
  }

  window.fetch = async function (input, opts = {}) {
    const urlStr = typeof input === "string" ? input : input.url;
    if (!urlStr.startsWith("/api/")) return REAL_FETCH(input, opts);

    const url = new URL(urlStr, window.location.origin);
    const p = url.pathname;
    const method = (opts.method || "GET").toUpperCase();
    const db = loadDB();
    const me = currentUser(db, opts);
    const { data: body, imageFile } = await parseBody(opts);
    let m;

    // PUBLIC
    if (p === "/api/health") return jsonResp({ status: "ok", backend: "github-pages-live", users: db.users.length });
    if (p === "/api/version") return jsonResp({ version: dbVersion });
    if (p === "/api/public/info") {
      return jsonResp({
        name: "Placify Institute",
        tagline: "Shaping your skills for success",
        email: "placify1028@gmail.com",
        phone: "+91 98765 43210",
        address: "Bengaluru, Karnataka, India",
        map_url: "https://maps.google.com/?q=Bengaluru,Karnataka,India",
        instagram_url: "https://www.instagram.com/placify.institute?utm_source=qr&hvrq=ZzJ4ZDNkMTZkMTZ1",
        whatsapp_number: "919876543210",
        google_client_id: "",
        razorpay_key_id: "",
        show_demo_logins: true,
        stats: { students: db.users.filter((u) => u.role === "student").length, courses: db.courses.length, trainers: db.users.filter((u) => u.role === "trainer").length, jobs: db.jobs.filter((j) => j.status === "open").length },
      });
    }
    if (p === "/api/public/trainers") {
      return jsonResp({ trainers: db.users.filter((u) => u.role === "trainer").slice(0, 6).map((u) => ({ ...cleanUser(db, u), course_title: getCourseTitle(db, u.assigned_course_id), accent_color: db.courses.find((c) => c.id === u.assigned_course_id)?.accent_color || "#c91424" })) });
    }
    if ((m = p.match(/^\/api\/public\/verify-certificate\/(.+)$/))) {
      const code = decodeURIComponent(m[1]).toUpperCase();
      const ct = db.certificates.find((x) => x.cert_code.toUpperCase() === code && x.status === "approved");
      if (!ct) return jsonResp({ verified: false, error: "No approved certificate found for this ID." }, 404);
      return jsonResp({ verified: true, certificate: { cert_code: ct.cert_code, student_name: getUserName(db, ct.student_id), course_title: getCourseTitle(db, ct.course_id), duration: "3 Months", approved_at: ct.approved_at } });
    }
    if (p === "/api/public/courses" && method === "GET") {
      return jsonResp({ courses: db.courses.map((c) => ({ ...c, trainer_name: getUserName(db, c.trainer_id), module_count: db.modules.filter((md) => md.course_id === c.id).length })) });
    }
    if ((m = p.match(/^\/api\/public\/courses\/(\d+)$/))) {
      const c = db.courses.find((x) => x.id === Number(m[1]));
      return c ? jsonResp({ course: { ...c, trainer_name: getUserName(db, c.trainer_id), modules: db.modules.filter((md) => md.course_id === c.id) } }) : jsonResp({ error: "Not found" }, 404);
    }
    if (p === "/api/enquiries" && method === "POST") {
      const id = nextId(db.enquiries);
      db.enquiries.unshift({ id, ...body, status: "new", created_at: nowStr() }); saveDB(db); notify("enquiries");
      return jsonResp({ id, message: "Enquiry submitted successfully!" }, 201);
    }

    // AUTH
    if (p === "/api/auth/login" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const u = db.users.find((x) => x.email.toLowerCase() === email && x.pw === body.password);
      if (!u) return jsonResp({ error: "Invalid email or password." }, 401);
      return jsonResp({ token: `gh-tok-${u.id}`, user: cleanUser(db, u) });
    }
    if (p === "/api/auth/register" && method === "POST") {
      const role = String(body.role || "student").toLowerCase();
      const email = String(body.email || "").trim().toLowerCase();
      if (INVITE_CODES[role] && body.invite_code !== INVITE_CODES[role]) {
        return jsonResp({ error: `Invalid ${role.toUpperCase()} Invite Code.` }, 403);
      }
      if (db.users.some((x) => x.email.toLowerCase() === email)) return jsonResp({ error: "Email already exists." }, 409);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      db.otp[email] = { code, data: { ...body, role, email } }; saveDB(db);
      return jsonResp({ message: "Verification code ready!", email, requires_otp: true, dev_otp: code }, 201);
    }
    if (p === "/api/auth/verify-otp" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const rec = db.otp[email];
      if (!rec || rec.code !== String(body.code || "").trim()) return jsonResp({ error: "Invalid code." }, 400);
      const d = rec.data; const id = nextId(db.users);
      const assigned = (d.role === "admin" || d.role === "trainer") && d.course_id ? Number(d.course_id) : null;
      const u = { id, name: d.name, email, pw: d.password, role: d.role || "student", phone: d.phone || "", college: d.college || "", department: d.department || "", assigned_course_id: assigned, status: "active", email_verified: 1, created_at: nowStr() };
      db.users.push(u);
      if (u.role === "student" && d.course_id) db.enrollments.push({ id: nextId(db.enrollments), student_id: id, course_id: Number(d.course_id), batch_id: null, status: "active", progress_pct: 0, enrolled_at: nowStr() });
      delete db.otp[email]; saveDB(db); notify("staff");
      return jsonResp({ token: `gh-tok-${u.id}`, user: cleanUser(db, u), message: `${u.role.toUpperCase()} account verified!` });
    }
    if (p === "/api/auth/forgot-password" && method === "POST") {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      return jsonResp({ message: "Reset code generated.", dev_otp: code });
    }
    if (p === "/api/auth/reset-password" && method === "POST") {
      const u = db.users.find((x) => x.email.toLowerCase() === String(body.email || "").toLowerCase());
      if (u) { u.pw = body.new_password; saveDB(db); }
      return jsonResp({ message: "Password updated!" });
    }
    if (p === "/api/auth/me") return me ? jsonResp({ user: cleanUser(db, me) }) : jsonResp({ error: "Authentication required" }, 401);
    if (p === "/api/auth/profile" && method === "PUT") {
      if (!me) return jsonResp({ error: "Authentication required" }, 401);
      ["name", "phone", "college", "department", "degree", "year_of_study", "bio"].forEach((k) => { if (body[k] !== undefined) me[k] = body[k]; });
      saveDB(db); return jsonResp({ user: cleanUser(db, me), message: "Profile updated!" });
    }

    if (!me) return jsonResp({ error: "Authentication required" }, 401);

    // CHAT UNREAD, QUIZZES & REMINDERS
    if (p === "/api/chat/unread") {
      const after = Number(url.searchParams.get("after_id") || 0);
      const msgs = db.chat_messages.filter((x) => x.id > after && x.sender_id !== me.id);
      return jsonResp({ unread: msgs.length, max_id: db.chat_messages.reduce((mx, x) => Math.max(mx, x.id), 0) });
    }
    if (p === "/api/quizzes" && method === "GET") {
      const list = (db.quizzes || []).map((q) => ({ ...q, course_title: getCourseTitle(db, q.course_id), question_count: q.questions.length, attempt_count: (q.attempts || []).length, best_pct: (q.attempts || []).length ? Math.max(...q.attempts.map((a) => a.pct)) : null }));
      return jsonResp({ quizzes: list });
    }
    if (p === "/api/quizzes" && method === "POST") {
      if (!db.quizzes) db.quizzes = [];
      db.quizzes.unshift({ id: nextId(db.quizzes), ...body, attempts: [] }); saveDB(db); notify("quizzes");
      return jsonResp({ message: "Quiz published!" }, 201);
    }
    if ((m = p.match(/^\/api\/quizzes\/(\d+)\/attempt$/)) && method === "POST") {
      const q = (db.quizzes || []).find((x) => x.id === Number(m[1]));
      const ans = body.answers || [];
      let score = 0; q.questions.forEach((it, i) => { if (String(ans[i]) === String(it.answer)) score++; });
      const pct = Math.round((score / Math.max(1, q.questions.length)) * 100);
      q.attempts = q.attempts || []; q.attempts.push({ pct, score }); saveDB(db);
      return jsonResp({ score, total: q.questions.length, pct, passed: pct >= q.pass_pct, pass_pct: q.pass_pct });
    }
    if (p === "/api/admin/reminders") {
      return jsonResp({
        pending_fees: db.payments.filter((pm) => pm.status === "pending").map((pm) => ({ ...pm, student_name: getUserName(db, pm.student_id), course_title: getCourseTitle(db, pm.course_id), phone: "", email: "student@placify.edu" })),
        low_attendance: [],
      });
    }

    // CHAT (3-channel + photos)
    if (p === "/api/chat/contacts") {
      if (me.role === "student") {
        return jsonResp({ contacts: db.users.filter((u) => ["trainer", "admin", "owner"].includes(u.role)).map((u) => cleanUser(db, u)), support_threads: [] });
      }
      const students = db.users.filter((u) => u.role === "student");
      return jsonResp({
        contacts: db.users.filter((u) => u.id !== me.id).map((u) => cleanUser(db, u)),
        support_threads: students.map((s) => ({ ...cleanUser(db, s), msg_count: db.chat_messages.filter((x) => x.channel === "support" && (x.sender_id === s.id || x.recipient_id === s.id)).length })),
      });
    }
    if (p === "/api/chat/messages" && method === "GET") {
      const ch = url.searchParams.get("channel") || "community";
      const pid = Number(url.searchParams.get("peer_id") || 0);
      let rows = [];
      if (ch === "community") rows = db.chat_messages.filter((x) => x.channel === "community");
      else if (ch === "support") {
        const target = me.role === "student" ? me.id : pid;
        rows = db.chat_messages.filter((x) => x.channel === "support" && (!target || x.sender_id === target || x.recipient_id === target));
      } else {
        rows = pid ? db.chat_messages.filter((x) => x.channel === "private" && ((x.sender_id === me.id && x.recipient_id === pid) || (x.sender_id === pid && x.recipient_id === me.id))) : [];
      }
      return jsonResp({ messages: rows.map((r) => { const s = db.users.find((u) => u.id === r.sender_id); return { ...r, sender_name: s?.name || "User", sender_role: s?.role || "student" }; }) });
    }
    if (p === "/api/chat/messages" && method === "POST") {
      const image_url = imageFile ? await fileToDataUrl(imageFile) : "";
      const id = nextId(db.chat_messages);
      const item = { id, channel: body.channel || "community", sender_id: me.id, recipient_id: body.recipient_id ? Number(body.recipient_id) : null, body: body.body || "", image_url, created_at: nowStr() };
      db.chat_messages.push(item); saveDB(db); notify("chat");
      return jsonResp({ id, message: "Sent", item: { ...item, sender_name: me.name, sender_role: me.role } }, 201);
    }
    if ((m = p.match(/^\/api\/chat\/messages\/(\d+)$/)) && method === "DELETE") {
      db.chat_messages = db.chat_messages.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("chat");
      return jsonResp({ message: "Deleted." });
    }

    // STUDENT
    if (p === "/api/student/dashboard") {
      const enrs = db.enrollments.filter((e) => e.student_id === me.id).map((e) => {
        const c = db.courses.find((x) => x.id === e.course_id);
        return { ...c, progress_pct: e.progress_pct, total_modules: db.modules.filter((md) => md.course_id === e.course_id).length, done_modules: db.module_progress.filter((mp) => mp.student_id === me.id && mp.course_id === e.course_id).length };
      });
      const att = calcAtt(db, me.id);
      return jsonResp({ kpis: { enrolled_courses: enrs.length, attendance_pct: att.pct, attendance_present: att.present, attendance_total: att.total, assignments: db.assignments.length, submitted_assignments: db.submissions.filter((s) => s.student_id === me.id).length, certificates: db.certificates.filter((ct) => ct.student_id === me.id && ct.status === "approved").length }, courses: enrs, next_class: db.live_classes[0] || null, notices: db.notices });
    }
    if (p === "/api/student/courses") {
      const eids = db.enrollments.filter((e) => e.student_id === me.id).map((e) => e.course_id);
      return jsonResp({ enrolled: db.enrollments.filter((e) => e.student_id === me.id).map((e) => ({ ...db.courses.find((x) => x.id === e.course_id), progress_pct: e.progress_pct })), catalog: db.courses.map((c) => ({ ...c, module_count: db.modules.filter((md) => md.course_id === c.id).length, is_enrolled: eids.includes(c.id) })) });
    }
    if (p === "/api/student/enroll" && method === "POST") {
      const cid = Number(body.course_id);
      if (!db.enrollments.some((e) => e.student_id === me.id && e.course_id === cid)) db.enrollments.push({ id: nextId(db.enrollments), student_id: me.id, course_id: cid, status: "active", progress_pct: 0, enrolled_at: nowStr() });
      saveDB(db); notify("courses"); return jsonResp({ message: "Enrolled!", receipt_no: `PLF-${Date.now()}` }, 201);
    }
    if ((m = p.match(/^\/api\/student\/courses\/(\d+)\/portal$/))) {
      const cid = Number(m[1]); const done = db.module_progress.filter((mp) => mp.student_id === me.id && mp.course_id === cid).map((mp) => mp.module_id);
      const mats = db.materials.filter((mt) => mt.course_id === cid);
      return jsonResp({ course: db.courses.find((x) => x.id === cid), enrollment: db.enrollments.find((e) => e.student_id === me.id && e.course_id === cid) || { progress_pct: 0 }, modules: db.modules.filter((md) => md.course_id === cid).map((md) => ({ ...md, completed: done.includes(md.id) })), videos: mats.filter((x) => x.kind === "video"), notes: mats.filter((x) => x.kind === "note") });
    }
    if ((m = p.match(/^\/api\/student\/modules\/(\d+)\/toggle$/)) && method === "POST") {
      const mid = Number(m[1]); const mod = db.modules.find((x) => x.id === mid);
      const idx = db.module_progress.findIndex((mp) => mp.student_id === me.id && mp.module_id === mid);
      if (idx >= 0) db.module_progress.splice(idx, 1); else db.module_progress.push({ student_id: me.id, course_id: mod.course_id, module_id: mid });
      const mods = db.modules.filter((md) => md.course_id === mod.course_id).length;
      const done = db.module_progress.filter((mp) => mp.student_id === me.id && mp.course_id === mod.course_id).length;
      const pct = mods ? Math.round((done / mods) * 100) : 0;
      const enr = db.enrollments.find((e) => e.student_id === me.id && e.course_id === mod.course_id); if (enr) enr.progress_pct = pct;
      saveDB(db); notify("progress"); return jsonResp({ completed: idx < 0, progress_pct: pct });
    }
    if (p === "/api/student/assignments") return jsonResp({ assignments: db.assignments.map((a) => ({ ...a, course_title: getCourseTitle(db, a.course_id), ...(db.submissions.find((s) => s.assignment_id === a.id && s.student_id === me.id) ? { submission_id: 1, sub_status: "graded", marks: 92 } : {}) })) });
    if (p === "/api/student/attendance") { const att = calcAtt(db, me.id); return jsonResp({ records: att.rows, overall_pct: att.pct, total: att.total, present: att.present, eligible_75: att.pct >= 75, months: [] }); }
    if (p === "/api/student/classes") return jsonResp({ classes: db.live_classes.map((lc) => ({ ...lc, course_title: getCourseTitle(db, lc.course_id) })) });
    if (p === "/api/student/projects") return jsonResp({ projects: db.projects.filter((pr) => pr.student_id === me.id).map((pr) => ({ ...pr, course_title: getCourseTitle(db, pr.course_id) })) });
    if (p === "/api/student/certificates") return jsonResp({ items: db.enrollments.filter((e) => e.student_id === me.id).map((e) => ({ course_id: e.course_id, title: getCourseTitle(db, e.course_id), duration: "3 Months", progress_pct: e.progress_pct, attendance_pct: 92, eligible: e.progress_pct >= 100 })), student_name: me.name });
    if (p === "/api/student/payments") return jsonResp({ payments: db.payments.filter((pm) => pm.student_id === me.id).map((pm) => ({ ...pm, course_title: getCourseTitle(db, pm.course_id) })) });
    if (p === "/api/student/jobs") return jsonResp({ jobs: db.jobs });

    // TRAINER (course-scoped)
    if (p === "/api/trainer/overview") {
      const scid = me.role === "owner" ? null : me.assigned_course_id;
      const courses = scid ? db.courses.filter((c) => c.id === scid) : db.courses;
      return jsonResp({ kpis: { courses: courses.length, students: db.users.filter((u) => u.role === "student").length, materials: db.materials.length, assignments: db.assignments.length, pending_grades: 0, live_classes: db.live_classes.length }, courses, batches: db.batches.map((b) => ({ ...b, course_title: getCourseTitle(db, b.course_id) })), modules: db.modules });
    }
    if (p === "/api/trainer/materials") return jsonResp({ materials: db.materials.filter((mt) => !url.searchParams.get("kind") || mt.kind === url.searchParams.get("kind")).map((mt) => ({ ...mt, course_title: getCourseTitle(db, mt.course_id) })) });
    if (p === "/api/trainer/assignments") return jsonResp({ assignments: db.assignments.map((a) => ({ ...a, course_title: getCourseTitle(db, a.course_id), submission_count: 1 })) });
    if (p === "/api/trainer/classes") return jsonResp({ classes: db.live_classes.map((c) => ({ ...c, course_title: getCourseTitle(db, c.course_id) })) });
    if (p === "/api/trainer/projects") return jsonResp({ projects: db.projects.map((pr) => ({ ...pr, student_name: getUserName(db, pr.student_id), course_title: getCourseTitle(db, pr.course_id) })) });
    if (p === "/api/trainer/students") return jsonResp({ students: db.users.filter((u) => u.role === "student").map((u) => ({ ...cleanUser(db, u), avg_progress: 60, attendance_pct: 92 })), total: 2 });

    // ADMIN / OWNER (course-scoped for Course Admins)
    if (p === "/api/admin/dashboard") return jsonResp({ kpis: { students: db.users.filter((u) => u.role === "student").length, courses: db.courses.length, trainers: db.users.filter((u) => u.role === "trainer").length, enrollments: db.enrollments.length, total_revenue: 8999, pending_fees: 0, new_enquiries: db.enquiries.length, pending_certs: 0, attendance_pct: 92 }, course_breakdown: db.courses.map((c) => ({ ...c, enrolled: 1, revenue: c.fee })), recent_enquiries: db.enquiries });
    if (p === "/api/admin/courses" && method === "GET") {
      const scid = me.role === "owner" ? null : me.assigned_course_id;
      const list = scid ? db.courses.filter((c) => c.id === scid) : db.courses;
      return jsonResp({ courses: list.map((c) => ({ ...c, trainer_name: getUserName(db, c.trainer_id), enrolled_count: db.enrollments.filter((e) => e.course_id === c.id).length, modules: db.modules.filter((md) => md.course_id === c.id) })) });
    }
    if (p === "/api/admin/staff") return jsonResp({ staff: db.users.filter((u) => u.role !== "student").map((u) => cleanUser(db, u)) });
    if (p === "/api/admin/students") return jsonResp({ students: db.users.filter((u) => u.role === "student").map((u) => cleanUser(db, u)), total: 2 });
    if (p === "/api/admin/batches") return jsonResp({ batches: db.batches.map((b) => ({ ...b, course_title: getCourseTitle(db, b.course_id), trainer_name: getUserName(db, b.trainer_id), student_count: 1 })) });
    if (p === "/api/admin/payments") return jsonResp({ payments: db.payments.map((pm) => ({ ...pm, student_name: getUserName(db, pm.student_id), course_title: getCourseTitle(db, pm.course_id) })), totals: { paid: 8999, pending: 0, refunded: 0 } });
    if (p === "/api/admin/certificates") return jsonResp({ certificates: db.certificates.map((ct) => ({ ...ct, student_name: getUserName(db, ct.student_id), course_title: getCourseTitle(db, ct.course_id), progress_pct: 100, attendance_pct: 95 })) });
    if (p === "/api/admin/enquiries") return jsonResp({ enquiries: db.enquiries });
    if (p === "/api/admin/notices") return jsonResp({ notices: db.notices });

    // HR
    if (p === "/api/hr/dashboard") return jsonResp({ kpis: { total_students: 2, active_courses: db.courses.length, attendance_pct: 92, open_jobs: db.jobs.length, shortlisted: 0, placement_ready: 1 }, performance_by_course: db.courses.map((c) => ({ id: c.id, title: c.title, students: 1, avg_progress: 70, avg_attendance: 92 })), top_students: [] });
    if (p === "/api/hr/students") return jsonResp({ students: db.users.filter((u) => u.role === "student").map((u) => ({ ...cleanUser(db, u), avg_progress: 65, attendance_pct: 92, placement_ready: true })) });
    if (p === "/api/hr/jobs") return jsonResp({ jobs: db.jobs });

    return jsonResp({ message: "Saved locally (GitHub Pages mode)" });
  };
})();
