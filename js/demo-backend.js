/* Placify Static Live Adapter for GitHub Pages (localStorage-backed full CRUD for all 5 roles)
   Automatically runs on static hosting so every flow works with zero server setup.
   The real Flask + MySQL backend stays untouched on the 'main' branch. */
(function () {
  const DB_KEY = "placify_gh_db_v1";
  const REAL_FETCH = window.fetch.bind(window);

  // Prevent EventSource 404 errors on static GitHub Pages
  const listeners = new Set();
  function notify(topic) {
    const ev = { data: JSON.stringify({ topic, version: Date.now(), ts: Math.floor(Date.now() / 1000) }) };
    listeners.forEach((fn) => { try { fn(ev); } catch {} });
  }
  window.EventSource = function () {
    this.addEventListener = (name, fn) => { if (name === "update") listeners.add(fn); };
    this.removeEventListener = (name, fn) => { listeners.delete(fn); };
    this.close = () => { listeners.clear(); };
  };

  function todayISO(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return d.toISOString().slice(0, 10);
  }
  function nowStr() {
    return new Date().toISOString().slice(0, 19).replace("T", " ");
  }

  function makeSeed() {
    const now = nowStr();
    const users = [
      { id: 1, name: "Tharun", email: "owner@placify.edu", pw: "Placify@123", role: "owner", phone: "+91 90000 00001", college: "", department: "Leadership", degree: "", year_of_study: "", roll_no: "", bio: "", status: "active", email_verified: 1, created_at: now },
      { id: 2, name: "Placify Admin", email: "admin@placify.edu", pw: "Placify@123", role: "admin", phone: "+91 90000 00002", college: "", department: "Operations", degree: "", year_of_study: "", roll_no: "", bio: "", status: "active", email_verified: 1, created_at: now },
      { id: 3, name: "Meenakshi R", email: "hr@placify.edu", pw: "Placify@123", role: "hr", phone: "+91 90000 00003", college: "", department: "Placements & HR", degree: "", year_of_study: "", roll_no: "", bio: "", status: "active", email_verified: 1, created_at: now },
      { id: 4, name: "Karthik S", email: "trainer@placify.edu", pw: "Placify@123", role: "trainer", phone: "+91 90000 00004", college: "", department: "Java & Full Stack", degree: "", year_of_study: "", roll_no: "", bio: "Senior Full Stack Mentor with 8+ years in Java, Spring Boot & MySQL.", status: "active", email_verified: 1, created_at: now },
      { id: 5, name: "Anitha V", email: "anitha.trainer@placify.edu", pw: "Placify@123", role: "trainer", phone: "+91 90000 00005", college: "", department: "Python & Placement Skills", degree: "", year_of_study: "", roll_no: "", bio: "Python & Career Readiness Trainer.", status: "active", email_verified: 1, created_at: now },
      { id: 6, name: "Tharun Pranav", email: "student@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11001", college: "PSG College of Technology", department: "CSE", degree: "B.E", year_of_study: "3rd Year", roll_no: "PLF-2026-001", bio: "Aspiring Full Stack Developer", status: "active", email_verified: 1, created_at: now },
      { id: 7, name: "Priya Dharshini", email: "priya@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11002", college: "Anna University", department: "IT", degree: "B.Tech", year_of_study: "4th Year", roll_no: "PLF-2026-002", bio: "", status: "active", email_verified: 1, created_at: now },
      { id: 8, name: "Arun Kumar", email: "arun@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11003", college: "SRM Institute", department: "ECE", degree: "B.E", year_of_study: "4th Year", roll_no: "PLF-2026-003", bio: "", status: "active", email_verified: 1, created_at: now },
      { id: 9, name: "Divya Sri", email: "divya@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11004", college: "VIT Chennai", department: "CSE", degree: "B.Tech", year_of_study: "3rd Year", roll_no: "PLF-2026-004", bio: "", status: "active", email_verified: 1, created_at: now },
      { id: 10, name: "Sanjay M", email: "sanjay@placify.edu", pw: "Placify@123", role: "student", phone: "+91 98765 11005", college: "Loyola College", department: "CS", degree: "B.Sc", year_of_study: "3rd Year", roll_no: "PLF-2026-005", bio: "", status: "active", email_verified: 1, created_at: now },
    ];
    const courses = [
      { id: 1, slug: "java-full-stack", title: "Java Full Stack", category: "PROGRAMMING", short_desc: "Build strong programming skills with Java, OOPs, Spring Boot & MySQL.", description: "Master core Java through full stack application development with Spring Boot REST APIs, MySQL database design, and real-time deployment projects.", duration: "3 Months", language: "English / Tamil", level: "Beginner - Advanced", end_date: "30 Dec 2026", fee: 8999, icon_label: "Jv", accent_color: "#c91424", trainer_id: 4, is_featured: 0, status: "active" },
      { id: 2, slug: "python-full-stack", title: "Python Full Stack", category: "PROGRAMMING", short_desc: "Code smart, think ahead with Python, Flask APIs, databases & projects.", description: "Start from Python fundamentals and grow into building scalable web APIs, automation scripts, and SQL-backed applications.", duration: "3 Months", language: "English / Tamil", level: "Beginner - Advanced", end_date: "15 Jan 2027", fee: 7999, icon_label: "Py", accent_color: "#28618b", trainer_id: 5, is_featured: 1, status: "active" },
      { id: 3, slug: "aptitude", title: "Aptitude", category: "CAREER SKILLS", short_desc: "Sharpen your logical thinking, quantitative speed & placement test accuracy.", description: "Focused placement-ready training covering quantitative aptitude, logical reasoning, data interpretation, and timed mock assessments.", duration: "2 Months", language: "English", level: "All Levels", end_date: "20 Feb 2027", fee: 2999, icon_label: "Ap", accent_color: "#373b6d", trainer_id: 5, is_featured: 0, status: "active" },
      { id: 4, slug: "communication", title: "Communication", category: "CAREER SKILLS", short_desc: "Express your ideas clearly, speak with confidence and stand out in interviews.", description: "Interactive spoken English, group discussions, resume storytelling, presentation delivery, and 1-on-1 mock HR interviews.", duration: "6 Weeks", language: "English", level: "All Levels", end_date: "10 Mar 2027", fee: 2499, icon_label: "Cm", accent_color: "#853b8e", trainer_id: 5, is_featured: 0, status: "active" },
    ];
    const modules = [
      { id: 1, course_id: 1, module_no: 1, title: "Module 1 - Java Basics", description: "JDK setup, data types, loops, arrays, methods, and clean coding practices.", duration_hours: 6 },
      { id: 2, course_id: 1, module_no: 2, title: "Module 2 - OOPs Concepts", description: "Classes, objects, inheritance, polymorphism, encapsulation, and abstraction.", duration_hours: 8 },
      { id: 3, course_id: 1, module_no: 3, title: "Module 3 - Exception Handling", description: "Try-catch blocks, custom exceptions, error handling patterns, and debugging.", duration_hours: 5 },
      { id: 4, course_id: 1, module_no: 4, title: "Module 4 - Collections Framework", description: "List, Set, Map, Iterators, Comparators, and real-time data structures.", duration_hours: 8 },
      { id: 5, course_id: 1, module_no: 5, title: "Module 5 - Multithreading", description: "Threads, Runnable, synchronization, ExecutorService, and mini project.", duration_hours: 7 },
      { id: 6, course_id: 2, module_no: 1, title: "Module 1 - Python Fundamentals", description: "Variables, control flow, strings, lists, tuples, and dictionaries.", duration_hours: 6 },
      { id: 7, course_id: 2, module_no: 2, title: "Module 2 - Functions & Modules", description: "Reusable functions, lambdas, packages, and virtual environments.", duration_hours: 5 },
      { id: 8, course_id: 2, module_no: 3, title: "Module 3 - OOP in Python", description: "Classes, dunder methods, inheritance, and clean project structure.", duration_hours: 6 },
      { id: 9, course_id: 2, module_no: 4, title: "Module 4 - Web APIs with Flask", description: "Routing, REST JSON APIs, database connection, and authentication.", duration_hours: 9 },
      { id: 10, course_id: 2, module_no: 5, title: "Module 5 - Mini Project", description: "Deploy a live full-stack Python web app with database integration.", duration_hours: 8 },
      { id: 11, course_id: 3, module_no: 1, title: "Module 1 - Percentages & Ratios", description: "Fast mental shortcuts for percentages, profit/loss, and ratios.", duration_hours: 4 },
      { id: 12, course_id: 3, module_no: 2, title: "Module 2 - Time, Speed & Work", description: "Pipes, cisterns, trains, boats, and relative speed problems.", duration_hours: 4 },
      { id: 13, course_id: 3, module_no: 3, title: "Module 3 - Logical Reasoning", description: "Seating arrangements, syllogisms, blood relations, and puzzles.", duration_hours: 5 },
      { id: 14, course_id: 3, module_no: 4, title: "Module 4 - Data Interpretation", description: "Tables, bar charts, pie charts, and placement mock tests.", duration_hours: 4 },
      { id: 15, course_id: 4, module_no: 1, title: "Module 1 - Spoken English Fluency", description: "Everyday vocabulary, pronunciation, and confident sentence framing.", duration_hours: 4 },
      { id: 16, course_id: 4, module_no: 2, title: "Module 2 - Group Discussion", description: "Structuring points, active listening, and leading discussions politely.", duration_hours: 4 },
      { id: 17, course_id: 4, module_no: 3, title: "Module 3 - Presentation Skills", description: "Storytelling, slide clarity, body language, and Q&A handling.", duration_hours: 4 },
      { id: 18, course_id: 4, module_no: 4, title: "Module 4 - Mock HR Interviews", description: "Self-introduction, STAR method answers, and interview readiness.", duration_hours: 5 },
    ];
    const batches = [
      { id: 1, name: "Java Batch A - Evening", course_id: 1, trainer_id: 4, timing: "7:00 PM - 8:00 PM", capacity: 120, status: "active" },
      { id: 2, name: "Python Batch A - Evening", course_id: 2, trainer_id: 5, timing: "7:00 PM - 8:30 PM", capacity: 120, status: "active" },
      { id: 3, name: "Aptitude Weekend Batch", course_id: 3, trainer_id: 5, timing: "10:00 AM - 12:00 PM", capacity: 200, status: "active" },
      { id: 4, name: "Communication Pro Batch", course_id: 4, trainer_id: 5, timing: "6:00 PM - 7:00 PM", capacity: 150, status: "active" },
    ];
    const enrollments = [
      { id: 1, student_id: 6, course_id: 1, batch_id: 1, status: "active", progress_pct: 60, enrolled_at: now },
      { id: 2, student_id: 6, course_id: 2, batch_id: 2, status: "active", progress_pct: 40, enrolled_at: now },
      { id: 3, student_id: 7, course_id: 1, batch_id: 1, status: "active", progress_pct: 100, enrolled_at: now },
      { id: 4, student_id: 7, course_id: 3, batch_id: 3, status: "active", progress_pct: 75, enrolled_at: now },
      { id: 5, student_id: 8, course_id: 2, batch_id: 2, status: "active", progress_pct: 80, enrolled_at: now },
      { id: 6, student_id: 8, course_id: 4, batch_id: 4, status: "active", progress_pct: 50, enrolled_at: now },
      { id: 7, student_id: 9, course_id: 1, batch_id: 1, status: "active", progress_pct: 80, enrolled_at: now },
      { id: 8, student_id: 9, course_id: 4, batch_id: 4, status: "active", progress_pct: 100, enrolled_at: now },
      { id: 9, student_id: 10, course_id: 3, batch_id: 3, status: "active", progress_pct: 50, enrolled_at: now },
      { id: 10, student_id: 10, course_id: 2, batch_id: 2, status: "active", progress_pct: 20, enrolled_at: now },
    ];
    const module_progress = [
      { student_id: 6, course_id: 1, module_id: 1 }, { student_id: 6, course_id: 1, module_id: 2 }, { student_id: 6, course_id: 1, module_id: 3 },
      { student_id: 6, course_id: 2, module_id: 6 }, { student_id: 6, course_id: 2, module_id: 7 },
      { student_id: 7, course_id: 1, module_id: 1 }, { student_id: 7, course_id: 1, module_id: 2 }, { student_id: 7, course_id: 1, module_id: 3 }, { student_id: 7, course_id: 1, module_id: 4 }, { student_id: 7, course_id: 1, module_id: 5 },
    ];
    const materials = [
      { id: 1, course_id: 1, module_id: 1, kind: "video", title: "Java Basics & Environment Setup", description: "Complete walkthrough of JDK, IDE, variables and loops.", url: "https://www.youtube.com/embed/eIrMbAQSU34", uploaded_by: 4, created_at: now },
      { id: 2, course_id: 1, module_id: 2, kind: "video", title: "OOPs Concepts Deep Dive", description: "Real-world examples of classes, inheritance & polymorphism.", url: "https://www.youtube.com/embed/pTB0EiLXUC8", uploaded_by: 4, created_at: now },
      { id: 3, course_id: 1, module_id: 1, kind: "note", title: "Java Basics Quick Reference PDF", description: "Syntax cheat sheet, operators & coding exercises.", url: "https://docs.oracle.com/javase/tutorial/", uploaded_by: 4, created_at: now },
      { id: 4, course_id: 1, module_id: 4, kind: "note", title: "Collections Framework Handbook", description: "ArrayList vs LinkedList, HashMap internals & interview Q&A.", url: "https://docs.oracle.com/javase/8/docs/technotes/guides/collections/overview.html", uploaded_by: 4, created_at: now },
      { id: 5, course_id: 2, module_id: 6, kind: "video", title: "Python Fundamentals Crash Course", description: "Write clean Python code from day one.", url: "https://www.youtube.com/embed/_uQrJ0TkZlc", uploaded_by: 5, created_at: now },
      { id: 6, course_id: 2, module_id: 9, kind: "note", title: "Flask REST API Starter Guide", description: "Routing, JSON responses, status codes & deployment tips.", url: "https://flask.palletsprojects.com/", uploaded_by: 5, created_at: now },
    ];
    const assignments = [
      { id: 1, course_id: 1, batch_id: 1, title: "Task: Build a Login Page", description: "Create a responsive login page using HTML, CSS and JS with email validation.", due_date: "2026-12-30", max_marks: 100, created_by: 4, created_at: now },
      { id: 2, course_id: 1, batch_id: 1, title: "OOPs Banking Console App", description: "Implement Account, SavingsAccount, and CurrentAccount classes demonstrating polymorphism.", due_date: "2027-01-05", max_marks: 100, created_by: 4, created_at: now },
      { id: 3, course_id: 2, batch_id: 2, title: "Python Student Grade Tracker", description: "Build a script that calculates GPA and exports summary reports to CSV.", due_date: "2027-01-12", max_marks: 100, created_by: 5, created_at: now },
    ];
    const submissions = [
      { id: 1, assignment_id: 1, student_id: 6, notes: "Completed responsive login UI with validation.", submission_url: "https://github.com/Tharunpranav54/placify", file_name: "", marks: 92, feedback: "Great visual polish and clean code!", status: "graded", submitted_at: "2026-12-25 18:10:00", graded_at: now },
      { id: 2, assignment_id: 1, student_id: 7, notes: "Submitted with validation.", submission_url: "https://github.com/Tharunpranav54/placify", file_name: "", marks: 96, feedback: "Excellent work!", status: "graded", submitted_at: "2026-12-26 11:20:00", graded_at: now },
      { id: 3, assignment_id: 2, student_id: 7, notes: "Added unit tests.", submission_url: "", file_name: "", marks: 94, feedback: "Strong OOP design.", status: "graded", submitted_at: "2026-12-27 14:40:00", graded_at: now },
    ];
    const attendance = [];
    let aid = 1;
    for (let i = 0; i < 12; i++) {
      const sdate = todayISO(-i * 2);
      [6, 7, 8, 9, 10].forEach((sid, idx) => {
        let st = "present";
        if (sid === 6 && i === 5) st = "absent";
        else if (sid === 8 && (i === 2 || i === 7)) st = "absent";
        else if (sid === 10 && (i === 1 || i === 4 || i === 8)) st = "absent";
        else if (sid === 9 && i === 3) st = "late";
        attendance.push({ id: aid++, student_id: sid, course_id: idx < 3 ? 1 : 2, batch_id: idx < 3 ? 1 : 2, session_date: sdate, status: st, remarks: "", updated_at: now });
      });
    }
    const live_classes = [
      { id: 1, course_id: 1, title: "Java Full Stack - Live Session", meet_link: "https://meet.google.com/new", session_date: todayISO(0), session_time: "7:00 PM - 8:00 PM", is_live: 1, created_by: 4 },
      { id: 2, course_id: 2, title: "Python Full Stack - REST APIs Lab", meet_link: "https://meet.google.com/new", session_date: todayISO(1), session_time: "7:00 PM - 8:30 PM", is_live: 0, created_by: 5 },
      { id: 3, course_id: 3, title: "Aptitude Mock Test & Walkthrough", meet_link: "https://meet.google.com/new", session_date: todayISO(3), session_time: "10:00 AM - 12:00 PM", is_live: 0, created_by: 5 },
    ];
    const projects = [
      { id: 1, student_id: 6, course_id: 1, title: "Smart Diet Planner", description: "Web app that generates personalized meal plans based on calorie goals.", status: "In Progress", repo_url: "https://github.com/Tharunpranav54/placify", demo_url: "https://tharunpranav54.github.io/placify/", image_url: "", trainer_feedback: "Good progress on backend API! Add weekly nutrition chart next.", updated_at: "2026-12-25 17:00:00" },
      { id: 2, student_id: 7, course_id: 1, title: "Campus Placement Portal", description: "Full-stack Spring Boot & MySQL job board for engineering students.", status: "Completed", repo_url: "https://github.com/Tharunpranav54/placify", demo_url: "", image_url: "", trainer_feedback: "Approved for capstone showcase!", updated_at: now },
    ];
    const payments = [
      { id: 1, receipt_no: "PLF-RCPT-1001", student_id: 6, course_id: 1, amount: 8999, method: "UPI", status: "paid", transaction_ref: "UPI20261201A", paid_at: now },
      { id: 2, receipt_no: "PLF-RCPT-1002", student_id: 6, course_id: 2, amount: 7999, method: "UPI", status: "paid", transaction_ref: "UPI20261208B", paid_at: now },
      { id: 3, receipt_no: "PLF-RCPT-1003", student_id: 7, course_id: 1, amount: 8999, method: "Card", status: "paid", transaction_ref: "CRD20261005C", paid_at: now },
      { id: 4, receipt_no: "PLF-RCPT-1004", student_id: 8, course_id: 2, amount: 7999, method: "Cash", status: "paid", transaction_ref: "CASH-OFF-12", paid_at: now },
      { id: 5, receipt_no: "PLF-RCPT-1005", student_id: 9, course_id: 1, amount: 8999, method: "UPI", status: "pending", transaction_ref: "UPI-WAIT-99", paid_at: now },
    ];
    const certificates = [
      { id: 1, cert_code: "PLF-CERT-2026-0101", student_id: 7, course_id: 1, status: "approved", requested_at: "2026-12-20 10:00:00", approved_at: now, remarks: "Completed with distinction." },
      { id: 2, cert_code: "PLF-CERT-2026-0102", student_id: 9, course_id: 4, status: "requested", requested_at: now, approved_at: null, remarks: "Awaiting admin verification." },
    ];
    const notices = [
      { id: 1, title: "Welcome to Placify Real-Time Learning Portal!", body: "All live Google Meet links, study materials, assignments, and attendance updates sync in real time on your dashboard.", audience: "all", priority: "high", created_at: now },
      { id: 2, title: "Mock HR Drive - January 2027", body: "Students with >= 75% attendance and active project updates are eligible for the upcoming placement drive.", audience: "students", priority: "normal", created_at: now },
    ];
    const jobs = [
      { id: 1, title: "Junior Java Developer", company: "Zoho Partner Labs", location: "Chennai", job_type: "Full Time", package_lpa: "4.5 - 6.5 LPA", skills: "Java, OOPs, SQL, Spring Boot", description: "Freshers strong in core Java, database design, and problem solving.", deadline: "2027-01-31", status: "open" },
      { id: 2, title: "Python Backend Intern", company: "CloudScale Systems", location: "Bengaluru / Remote", job_type: "Internship", package_lpa: "₹20,000 / month", skills: "Python, Flask, SQL, Git", description: "6-month paid internship with PPO opportunity.", deadline: "2027-02-15", status: "open" },
    ];
    const job_applications = [
      { id: 1, job_id: 1, student_id: 7, status: "Shortlisted", notes: "Strong capstone project.", applied_at: now },
      { id: 2, job_id: 2, student_id: 8, status: "Applied", notes: "", applied_at: now },
    ];
    const enquiries = [
      { id: 1, name: "Vignesh K", email: "vignesh.k@example.com", phone: "+91 98400 12345", course: "Java Full Stack", message: "Interested in the upcoming evening batch.", status: "new", created_at: now },
    ];
    return { users, courses, modules, batches, enrollments, module_progress, materials, assignments, submissions, attendance, live_classes, projects, payments, certificates, notices, jobs, job_applications, enquiries, otp: {} };
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    const seeded = makeSeed();
    saveDB(seeded);
    return seeded;
  }
  function saveDB(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch {}
  }
  function nextId(arr) { return arr.length ? Math.max(...arr.map((x) => Number(x.id || 0))) + 1 : 1; }
  function cleanUser(u) { const c = { ...u }; delete c.pw; return c; }
  function jsonResp(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  }
  function getCourseTitle(db, cid) { return db.courses.find((c) => c.id === Number(cid))?.title || ""; }
  function getUserName(db, uid) { return db.users.find((u) => u.id === Number(uid))?.name || ""; }
  function calcAtt(db, sid, month = "") {
    const rows = db.attendance.filter((a) => a.student_id === Number(sid) && (!month || a.session_date.startsWith(month)))
      .sort((a, b) => b.session_date.localeCompare(a.session_date))
      .map((a) => ({ ...a, course_title: getCourseTitle(db, a.course_id) }));
    const present = rows.filter((r) => r.status === "present" || r.status === "late").length;
    const pct = rows.length ? Math.round((present / rows.length) * 100) : 0;
    return { rows, pct, total: rows.length, present };
  }
  function recalcProg(db, sid, cid) {
    const mods = db.modules.filter((m) => m.course_id === Number(cid));
    const done = db.module_progress.filter((p) => p.student_id === Number(sid) && p.course_id === Number(cid)).length;
    const pct = mods.length ? Math.min(100, Math.round((done / mods.length) * 100)) : 0;
    const enr = db.enrollments.find((e) => e.student_id === Number(sid) && e.course_id === Number(cid));
    if (enr) enr.progress_pct = pct;
    return pct;
  }

  function currentUser(db, opts) {
    const auth = (opts?.headers && (opts.headers.Authorization || opts.headers.authorization)) || "";
    const tok = auth.replace(/^Bearer\s+/i, "").trim();
    if (!tok) return null;
    const m = tok.match(/^gh-tok-(\d+)$/);
    if (!m) return null;
    return db.users.find((u) => u.id === Number(m[1])) || null;
  }
  async function parseBody(opts) {
    if (!opts || !opts.body) return {};
    if (opts.body instanceof FormData) {
      const obj = {};
      opts.body.forEach((v, k) => { if (!(v instanceof File)) obj[k] = v; });
      return obj;
    }
    if (typeof opts.body === "string") { try { return JSON.parse(opts.body); } catch { return {}; } }
    return opts.body;
  }

  function csvDownload(rows) {
    const txt = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    return new Response(txt, { status: 200, headers: { "Content-Type": "text/csv" } });
  }

  window.fetch = async function (input, opts = {}) {
    const urlStr = typeof input === "string" ? input : input.url;
    if (!urlStr.startsWith("/api/")) return REAL_FETCH(input, opts);

    const url = new URL(urlStr, window.location.origin);
    const p = url.pathname;
    const method = (opts.method || "GET").toUpperCase();
    const db = loadDB();
    const me = currentUser(db, opts);
    const body = await parseBody(opts);

    // PUBLIC
    if (p === "/api/health") return jsonResp({ status: "ok", backend: "github-pages-live", users: db.users.length });
    if (p === "/api/public/info") {
      return jsonResp({
        name: "Placify Institute", tagline: "Learn • Upskill • Get Placed",
        email: "admissions@placify.edu", phone: "+91 98765 43210",
        address: "Chennai, Tamil Nadu, India",
        map_url: "https://maps.google.com/?q=Chennai,Tamil+Nadu,India",
        instagram_url: "https://www.instagram.com/placify.institute/",
        stats: { students: db.users.filter((u) => u.role === "student").length, courses: db.courses.length, trainers: db.users.filter((u) => u.role === "trainer").length, jobs: db.jobs.filter((j) => j.status === "open").length },
      });
    }
    if (p === "/api/public/courses" && method === "GET") {
      const list = db.courses.filter((c) => c.status === "active").map((c) => ({
        ...c, trainer_name: getUserName(db, c.trainer_id),
        module_count: db.modules.filter((m) => m.course_id === c.id).length,
        enrolled_count: db.enrollments.filter((e) => e.course_id === c.id).length,
      }));
      return jsonResp({ courses: list });
    }
    let m;
    if ((m = p.match(/^\/api\/public\/courses\/(\d+)$/)) && method === "GET") {
      const c = db.courses.find((x) => x.id === Number(m[1]));
      if (!c) return jsonResp({ error: "Course not found" }, 404);
      return jsonResp({ course: { ...c, trainer_name: getUserName(db, c.trainer_id), modules: db.modules.filter((md) => md.course_id === c.id) } });
    }
    if (p === "/api/enquiries" && method === "POST") {
      const id = nextId(db.enquiries);
      db.enquiries.unshift({ id, name: body.name, email: body.email, phone: body.phone, course: body.course, message: body.message || "", status: "new", created_at: nowStr() });
      saveDB(db); notify("enquiries");
      return jsonResp({ id, message: "Enquiry submitted successfully! Visible in Admin Enquiries." }, 201);
    }

    // AUTH
    if (p === "/api/auth/login" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const u = db.users.find((x) => x.email.toLowerCase() === email && x.pw === body.password);
      if (!u) return jsonResp({ error: "Invalid email or password. Use demo password: Placify@123" }, 401);
      return jsonResp({ token: `gh-tok-${u.id}`, user: cleanUser(u) });
    }
    if (p === "/api/auth/register" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      if (db.users.some((x) => x.email.toLowerCase() === email)) return jsonResp({ error: "Email already exists. Please login." }, 409);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      db.otp[email] = { code, data: { ...body, email } };
      saveDB(db);
      return jsonResp({ message: "Verification code ready!", email, requires_otp: true, dev_otp: code }, 201);
    }
    if (p === "/api/auth/verify-otp" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const rec = db.otp[email];
      if (!rec || rec.code !== String(body.code || "").trim()) return jsonResp({ error: "Invalid verification code." }, 400);
      const id = nextId(db.users);
      const d = rec.data;
      const u = { id, name: d.name, email, pw: d.password, role: "student", phone: d.phone || "", college: d.college || "", department: d.department || "", degree: "", year_of_study: "", roll_no: `PLF-2026-${id}`, bio: "", status: "active", email_verified: 1, created_at: nowStr() };
      db.users.push(u);
      if (d.course_id) db.enrollments.push({ id: nextId(db.enrollments), student_id: id, course_id: Number(d.course_id), batch_id: null, status: "active", progress_pct: 0, enrolled_at: nowStr() });
      delete db.otp[email]; saveDB(db); notify("students");
      return jsonResp({ token: `gh-tok-${u.id}`, user: cleanUser(u), message: "Account verified successfully!" });
    }
    if (p === "/api/auth/forgot-password" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const code = String(Math.floor(100000 + Math.random() * 900000));
      db.otp["reset:" + email] = { code }; saveDB(db);
      return jsonResp({ message: "Reset code generated.", dev_otp: code });
    }
    if (p === "/api/auth/reset-password" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const u = db.users.find((x) => x.email.toLowerCase() === email);
      if (u) { u.pw = body.new_password; saveDB(db); }
      return jsonResp({ message: "Password updated successfully!" });
    }
    if (p === "/api/auth/me" && method === "GET") {
      if (!me) return jsonResp({ error: "Unauthorized" }, 401);
      return jsonResp({ user: cleanUser(me) });
    }
    if (p === "/api/auth/profile" && method === "PUT") {
      if (!me) return jsonResp({ error: "Unauthorized" }, 401);
      ["name", "phone", "college", "department", "degree", "year_of_study", "bio"].forEach((k) => { if (body[k] !== undefined) me[k] = body[k]; });
      saveDB(db);
      return jsonResp({ user: cleanUser(me), message: "Profile updated!" });
    }

    if (!me) return jsonResp({ error: "Authentication required" }, 401);

    // STUDENT
    if (p === "/api/student/dashboard") {
      const enrs = db.enrollments.filter((e) => e.student_id === me.id).map((e) => {
        const c = db.courses.find((x) => x.id === e.course_id);
        const tMods = db.modules.filter((md) => md.course_id === e.course_id).length;
        const dMods = db.module_progress.filter((mp) => mp.student_id === me.id && mp.course_id === e.course_id).length;
        return { ...c, progress_pct: e.progress_pct, enrolled_at: e.enrolled_at, total_modules: tMods, done_modules: dMods, trainer_name: getUserName(db, c?.trainer_id) };
      });
      const att = calcAtt(db, me.id);
      const myCourseIds = enrs.map((e) => e.id);
      const asgCount = db.assignments.filter((a) => myCourseIds.includes(a.course_id)).length;
      const subCount = db.submissions.filter((s) => s.student_id === me.id).length;
      const certCount = db.certificates.filter((ct) => ct.student_id === me.id && ct.status === "approved").length;
      const next_class = db.live_classes.find((lc) => myCourseIds.includes(lc.course_id) && lc.is_live) || db.live_classes.find((lc) => myCourseIds.includes(lc.course_id)) || null;
      return jsonResp({ kpis: { enrolled_courses: enrs.length, attendance_pct: att.pct, attendance_present: att.present, attendance_total: att.total, assignments: asgCount, submitted_assignments: subCount, certificates: certCount }, courses: enrs, next_class: next_class ? { ...next_class, course_title: getCourseTitle(db, next_class.course_id) } : null, notices: db.notices.filter((n) => ["all", "students"].includes(n.audience)).slice(0, 5) });
    }
    if (p === "/api/student/courses") {
      const enrolledIds = db.enrollments.filter((e) => e.student_id === me.id).map((e) => e.course_id);
      const enrolled = db.enrollments.filter((e) => e.student_id === me.id).map((e) => {
        const c = db.courses.find((x) => x.id === e.course_id);
        const b = db.batches.find((x) => x.id === e.batch_id);
        return { ...c, progress_pct: e.progress_pct, batch_name: b?.name || "Batch A", batch_timing: b?.timing || "7:00 PM", trainer_name: getUserName(db, c?.trainer_id) };
      });
      const catalog = db.courses.map((c) => ({ ...c, module_count: db.modules.filter((md) => md.course_id === c.id).length, is_enrolled: enrolledIds.includes(c.id), trainer_name: getUserName(db, c.trainer_id) }));
      return jsonResp({ enrolled, catalog });
    }
    if (p === "/api/student/enroll" && method === "POST") {
      const cid = Number(body.course_id);
      if (!db.enrollments.some((e) => e.student_id === me.id && e.course_id === cid)) {
        db.enrollments.push({ id: nextId(db.enrollments), student_id: me.id, course_id: cid, batch_id: null, status: "active", progress_pct: 0, enrolled_at: nowStr() });
      }
      const rcpt = `PLF-RCPT-${Math.floor(Date.now() / 1000)}`;
      const c = db.courses.find((x) => x.id === cid);
      db.payments.unshift({ id: nextId(db.payments), receipt_no: rcpt, student_id: me.id, course_id: cid, amount: c?.fee || 0, method: body.payment_method || "UPI", status: body.payment_method === "Cash" ? "pending" : "paid", transaction_ref: body.transaction_ref || "DEMO", paid_at: nowStr() });
      saveDB(db); notify("courses");
      return jsonResp({ message: `Enrolled in ${c?.title}!`, receipt_no: rcpt }, 201);
    }
    if ((m = p.match(/^\/api\/student\/courses\/(\d+)\/portal$/))) {
      const cid = Number(m[1]);
      const c = db.courses.find((x) => x.id === cid);
      const enr = db.enrollments.find((e) => e.student_id === me.id && e.course_id === cid);
      const doneIds = db.module_progress.filter((mp) => mp.student_id === me.id && mp.course_id === cid).map((mp) => mp.module_id);
      const mods = db.modules.filter((md) => md.course_id === cid).map((md) => ({ ...md, completed: doneIds.includes(md.id) }));
      const mats = db.materials.filter((mt) => mt.course_id === cid).map((mt) => ({ ...mt, uploaded_by_name: getUserName(db, mt.uploaded_by) }));
      return jsonResp({ course: { ...c, trainer_name: getUserName(db, c?.trainer_id) }, enrollment: enr || { progress_pct: 0 }, modules: mods, videos: mats.filter((x) => x.kind === "video"), notes: mats.filter((x) => x.kind === "note") });
    }
    if ((m = p.match(/^\/api\/student\/modules\/(\d+)\/toggle$/)) && method === "POST") {
      const mid = Number(m[1]);
      const mod = db.modules.find((x) => x.id === mid);
      const idx = db.module_progress.findIndex((mp) => mp.student_id === me.id && mp.module_id === mid);
      let completed = false;
      if (idx >= 0) db.module_progress.splice(idx, 1);
      else { db.module_progress.push({ student_id: me.id, course_id: mod.course_id, module_id: mid }); completed = true; }
      const pct = recalcProg(db, me.id, mod.course_id);
      saveDB(db); notify("progress");
      return jsonResp({ completed, progress_pct: pct });
    }
    if (p === "/api/student/assignments") {
      const cids = db.enrollments.filter((e) => e.student_id === me.id).map((e) => e.course_id);
      const rows = db.assignments.filter((a) => cids.includes(a.course_id)).map((a) => {
        const s = db.submissions.find((x) => x.assignment_id === a.id && x.student_id === me.id);
        return { ...a, course_title: getCourseTitle(db, a.course_id), submission_id: s?.id || null, sub_notes: s?.notes || "", submission_url: s?.submission_url || "", marks: s?.marks ?? null, feedback: s?.feedback || "", sub_status: s?.status || null, submitted_at: s?.submitted_at || "" };
      });
      return jsonResp({ assignments: rows });
    }
    if ((m = p.match(/^\/api\/student\/assignments\/(\d+)\/submit$/)) && method === "POST") {
      const aid = Number(m[1]);
      const ex = db.submissions.find((s) => s.assignment_id === aid && s.student_id === me.id);
      if (ex) { ex.notes = body.notes || ""; ex.submission_url = body.submission_url || ""; ex.status = "submitted"; ex.submitted_at = nowStr(); }
      else db.submissions.push({ id: nextId(db.submissions), assignment_id: aid, student_id: me.id, notes: body.notes || "", submission_url: body.submission_url || "", file_name: "", marks: null, feedback: "", status: "submitted", submitted_at: nowStr() });
      saveDB(db); notify("submissions");
      return jsonResp({ message: "Assignment submitted!" });
    }
    if (p === "/api/student/attendance") {
      const month = url.searchParams.get("month") || "";
      const att = calcAtt(db, me.id, month);
      const months = [...new Set(db.attendance.filter((a) => a.student_id === me.id).map((a) => a.session_date.slice(0, 7)))].sort().reverse();
      return jsonResp({ records: att.rows, overall_pct: att.pct, total: att.total, present: att.present, eligible_75: att.pct >= 75, months });
    }
    if (p === "/api/student/classes") {
      const cids = db.enrollments.filter((e) => e.student_id === me.id).map((e) => e.course_id);
      const rows = db.live_classes.filter((lc) => cids.includes(lc.course_id)).map((lc) => ({ ...lc, course_title: getCourseTitle(db, lc.course_id) })).sort((a, b) => b.is_live - a.is_live);
      return jsonResp({ classes: rows });
    }
    if (p === "/api/student/projects" && method === "GET") {
      return jsonResp({ projects: db.projects.filter((pr) => pr.student_id === me.id).map((pr) => ({ ...pr, course_title: getCourseTitle(db, pr.course_id) })) });
    }
    if (p === "/api/student/projects" && method === "POST") {
      if (body.id) {
        const pr = db.projects.find((x) => x.id === Number(body.id) && x.student_id === me.id);
        if (pr) Object.assign(pr, { title: body.title, course_id: Number(body.course_id) || null, status: body.status, description: body.description, repo_url: body.repo_url, demo_url: body.demo_url, updated_at: nowStr() });
      } else {
        db.projects.unshift({ id: nextId(db.projects), student_id: me.id, course_id: Number(body.course_id) || null, title: body.title, description: body.description || "", status: body.status || "In Progress", repo_url: body.repo_url || "", demo_url: body.demo_url || "", image_url: "", trainer_feedback: "", updated_at: nowStr() });
      }
      saveDB(db); notify("projects");
      return jsonResp({ message: "Project saved!" });
    }
    if ((m = p.match(/^\/api\/student\/projects\/(\d+)$/)) && method === "DELETE") {
      db.projects = db.projects.filter((x) => !(x.id === Number(m[1]) && x.student_id === me.id));
      saveDB(db); notify("projects");
      return jsonResp({ message: "Deleted." });
    }
    if (p === "/api/student/certificates") {
      const att = calcAtt(db, me.id);
      const items = db.enrollments.filter((e) => e.student_id === me.id).map((e) => {
        const c = db.courses.find((x) => x.id === e.course_id);
        const ct = db.certificates.find((x) => x.student_id === me.id && x.course_id === e.course_id);
        return { course_id: e.course_id, title: c?.title, duration: c?.duration, progress_pct: e.progress_pct, attendance_pct: att.pct, eligible: e.progress_pct >= 100 && att.pct >= 75, cert_id: ct?.id, cert_code: ct?.cert_code, cert_status: ct?.status, approved_at: ct?.approved_at };
      });
      return jsonResp({ items, student_name: me.name });
    }
    if (p === "/api/student/certificates/request" && method === "POST") {
      const cid = Number(body.course_id);
      if (!db.certificates.some((x) => x.student_id === me.id && x.course_id === cid)) {
        db.certificates.push({ id: nextId(db.certificates), cert_code: `PLF-CERT-2026-${Math.floor(1000 + Math.random() * 8999)}`, student_id: me.id, course_id: cid, status: "requested", requested_at: nowStr(), approved_at: null });
        saveDB(db); notify("certificates");
      }
      return jsonResp({ message: "Certificate request submitted!" }, 201);
    }
    if (p === "/api/student/payments") {
      return jsonResp({ payments: db.payments.filter((x) => x.student_id === me.id).map((x) => ({ ...x, course_title: getCourseTitle(db, x.course_id) })) });
    }
    if (p === "/api/student/jobs") {
      return jsonResp({ jobs: db.jobs.filter((j) => j.status === "open").map((j) => { const app = db.job_applications.find((a) => a.job_id === j.id && a.student_id === me.id); return { ...j, app_status: app?.status || null }; }) });
    }
    if ((m = p.match(/^\/api\/student\/jobs\/(\d+)\/apply$/)) && method === "POST") {
      const jid = Number(m[1]);
      if (!db.job_applications.some((a) => a.job_id === jid && a.student_id === me.id)) {
        db.job_applications.push({ id: nextId(db.job_applications), job_id: jid, student_id: me.id, status: "Applied", notes: "", applied_at: nowStr() });
        saveDB(db); notify("jobs");
      }
      return jsonResp({ message: "Applied successfully!" }, 201);
    }

    // TRAINER
    if (p === "/api/trainer/overview") {
      return jsonResp({ kpis: { courses: db.courses.length, students: db.users.filter((u) => u.role === "student").length, materials: db.materials.length, assignments: db.assignments.length, pending_grades: db.submissions.filter((s) => s.status === "submitted").length, live_classes: db.live_classes.length }, courses: db.courses, batches: db.batches.map((b) => ({ ...b, course_title: getCourseTitle(db, b.course_id) })), modules: db.modules });
    }
    if (p === "/api/trainer/students") {
      const rows = db.users.filter((u) => u.role === "student").map((u) => ({ ...cleanUser(u), courses_text: db.enrollments.filter((e) => e.student_id === u.id).map((e) => getCourseTitle(db, e.course_id)).join(", "), avg_progress: Math.round(db.enrollments.filter((e) => e.student_id === u.id).reduce((s, e) => s + e.progress_pct, 0) / Math.max(1, db.enrollments.filter((e) => e.student_id === u.id).length)), attendance_pct: calcAtt(db, u.id).pct }));
      return jsonResp({ students: rows, total: rows.length });
    }
    if (p === "/api/trainer/materials" && method === "GET") {
      const kind = url.searchParams.get("kind");
      const rows = db.materials.filter((mt) => !kind || mt.kind === kind).map((mt) => ({ ...mt, course_title: getCourseTitle(db, mt.course_id), module_title: db.modules.find((md) => md.id === mt.module_id)?.title || "" }));
      return jsonResp({ materials: rows });
    }
    if (p === "/api/trainer/materials" && method === "POST") {
      db.materials.unshift({ id: nextId(db.materials), course_id: Number(body.course_id), module_id: Number(body.module_id) || null, kind: body.kind, title: body.title, description: body.description || "", url: body.url || "#", uploaded_by: me.id, created_at: nowStr() });
      saveDB(db); notify("materials");
      return jsonResp({ message: "Published live!" }, 201);
    }
    if ((m = p.match(/^\/api\/trainer\/materials\/(\d+)$/)) && method === "PUT") {
      const mt = db.materials.find((x) => x.id === Number(m[1]));
      if (mt) Object.assign(mt, { course_id: Number(body.course_id) || mt.course_id, title: body.title || mt.title, description: body.description ?? mt.description, url: body.url || mt.url });
      saveDB(db); notify("materials");
      return jsonResp({ message: "Updated." });
    }
    if ((m = p.match(/^\/api\/trainer\/materials\/(\d+)$/)) && method === "DELETE") {
      db.materials = db.materials.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("materials");
      return jsonResp({ message: "Deleted." });
    }
    if (p === "/api/trainer/assignments" && method === "GET") {
      return jsonResp({ assignments: db.assignments.map((a) => ({ ...a, course_title: getCourseTitle(db, a.course_id), submission_count: db.submissions.filter((s) => s.assignment_id === a.id).length })) });
    }
    if (p === "/api/trainer/assignments" && method === "POST") {
      db.assignments.unshift({ id: nextId(db.assignments), course_id: Number(body.course_id), title: body.title, description: body.description, due_date: body.due_date, max_marks: Number(body.max_marks || 100), created_by: me.id, created_at: nowStr() });
      saveDB(db); notify("assignments"); return jsonResp({ message: "Assignment created!" }, 201);
    }
    if ((m = p.match(/^\/api\/trainer\/assignments\/(\d+)$/)) && method === "PUT") {
      const a = db.assignments.find((x) => x.id === Number(m[1])); if (a) Object.assign(a, body, { course_id: Number(body.course_id) || a.course_id });
      saveDB(db); notify("assignments"); return jsonResp({ message: "Updated." });
    }
    if ((m = p.match(/^\/api\/trainer\/assignments\/(\d+)$/)) && method === "DELETE") {
      db.assignments = db.assignments.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("assignments"); return jsonResp({ message: "Deleted." });
    }
    if ((m = p.match(/^\/api\/trainer\/assignments\/(\d+)\/submissions$/))) {
      const aid = Number(m[1]);
      return jsonResp({ submissions: db.submissions.filter((s) => s.assignment_id === aid).map((s) => ({ ...s, student_name: getUserName(db, s.student_id) })) });
    }
    if ((m = p.match(/^\/api\/trainer\/submissions\/(\d+)\/grade$/)) && method === "PUT") {
      const s = db.submissions.find((x) => x.id === Number(m[1]));
      if (s) Object.assign(s, { marks: Number(body.marks), feedback: body.feedback || "", status: "graded", graded_at: nowStr() });
      saveDB(db); notify("submissions"); return jsonResp({ message: "Graded!" });
    }
    if (p === "/api/trainer/attendance" && method === "GET") {
      const cid = Number(url.searchParams.get("course_id"));
      const date = url.searchParams.get("date");
      const roster = db.enrollments.filter((e) => e.course_id === cid).map((e) => {
        const u = db.users.find((x) => x.id === e.student_id);
        const rec = db.attendance.find((a) => a.student_id === e.student_id && a.course_id === cid && a.session_date === date);
        return { student_id: u.id, name: u.name, email: u.email, roll_no: u.roll_no, batch_id: e.batch_id, status: rec?.status || "present", remarks: rec?.remarks || "" };
      });
      return jsonResp({ roster });
    }
    if (p === "/api/trainer/attendance" && method === "POST") {
      (body.entries || []).forEach((en) => {
        const ex = db.attendance.find((a) => a.student_id === Number(en.student_id) && a.course_id === Number(body.course_id) && a.session_date === body.date);
        if (ex) { ex.status = en.status; ex.remarks = en.remarks || ""; }
        else db.attendance.push({ id: nextId(db.attendance), student_id: Number(en.student_id), course_id: Number(body.course_id), batch_id: en.batch_id, session_date: body.date, status: en.status, remarks: en.remarks || "", updated_at: nowStr() });
      });
      saveDB(db); notify("attendance");
      return jsonResp({ message: `Saved attendance for ${(body.entries || []).length} students.` });
    }
    if (p === "/api/trainer/classes" && method === "GET") return jsonResp({ classes: db.live_classes.map((c) => ({ ...c, course_title: getCourseTitle(db, c.course_id) })) });
    if (p === "/api/trainer/classes" && method === "POST") {
      db.live_classes.unshift({ id: nextId(db.live_classes), course_id: Number(body.course_id), title: body.title, meet_link: body.meet_link, session_date: body.session_date, session_time: body.session_time, is_live: body.is_live ? 1 : 0, created_by: me.id });
      saveDB(db); notify("classes"); return jsonResp({ message: "Scheduled!" }, 201);
    }
    if ((m = p.match(/^\/api\/trainer\/classes\/(\d+)$/)) && method === "PUT") {
      const c = db.live_classes.find((x) => x.id === Number(m[1])); if (c) Object.assign(c, { ...body, is_live: body.is_live ? 1 : 0 });
      saveDB(db); notify("classes"); return jsonResp({ message: "Updated." });
    }
    if ((m = p.match(/^\/api\/trainer\/classes\/(\d+)$/)) && method === "DELETE") {
      db.live_classes = db.live_classes.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("classes"); return jsonResp({ message: "Deleted." });
    }
    if (p === "/api/trainer/projects") return jsonResp({ projects: db.projects.map((pr) => ({ ...pr, student_name: getUserName(db, pr.student_id), course_title: getCourseTitle(db, pr.course_id) })) });
    if ((m = p.match(/^\/api\/trainer\/projects\/(\d+)\/review$/)) && method === "PUT") {
      const pr = db.projects.find((x) => x.id === Number(m[1])); if (pr) { pr.status = body.status; pr.trainer_feedback = body.trainer_feedback; }
      saveDB(db); notify("projects"); return jsonResp({ message: "Review saved!" });
    }

    // ADMIN / OWNER
    if (p === "/api/admin/dashboard") {
      const paid = db.payments.filter((x) => x.status === "paid").reduce((s, x) => s + x.amount, 0);
      const pending = db.payments.filter((x) => x.status === "pending").reduce((s, x) => s + x.amount, 0);
      return jsonResp({
        kpis: { students: db.users.filter((u) => u.role === "student").length, courses: db.courses.length, trainers: db.users.filter((u) => u.role === "trainer").length, enrollments: db.enrollments.length, total_revenue: paid, pending_fees: pending, new_enquiries: db.enquiries.filter((e) => e.status === "new").length, pending_certs: db.certificates.filter((c) => c.status === "requested").length, attendance_pct: 90 },
        course_breakdown: db.courses.map((c) => ({ id: c.id, title: c.title, fee: c.fee, enrolled: db.enrollments.filter((e) => e.course_id === c.id).length, revenue: db.payments.filter((pm) => pm.course_id === c.id && pm.status === "paid").reduce((s, pm) => s + pm.amount, 0) })),
        recent_enquiries: db.enquiries.slice(0, 5),
      });
    }
    if (p === "/api/admin/students" && method === "GET") {
      const q = (url.searchParams.get("q") || "").toLowerCase();
      const rows = db.users.filter((u) => u.role === "student" && (!q || `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(q))).map((u) => ({ ...cleanUser(u), courses_text: db.enrollments.filter((e) => e.student_id === u.id).map((e) => getCourseTitle(db, e.course_id)).join(", "), attendance_pct: calcAtt(db, u.id).pct }));
      return jsonResp({ students: rows, total: rows.length });
    }
    if (p === "/api/admin/students" && method === "POST") {
      const id = nextId(db.users);
      db.users.push({ id, name: body.name, email: body.email, pw: body.password || "Placify@123", role: "student", phone: body.phone || "", college: body.college || "", department: body.department || "", roll_no: body.roll_no || `PLF-2026-${id}`, status: "active", email_verified: 1, created_at: nowStr() });
      if (body.course_id) db.enrollments.push({ id: nextId(db.enrollments), student_id: id, course_id: Number(body.course_id), batch_id: null, status: "active", progress_pct: 0, enrolled_at: nowStr() });
      saveDB(db); notify("students"); return jsonResp({ id, message: "Student added!" }, 201);
    }
    if ((m = p.match(/^\/api\/admin\/students\/(\d+)$/)) && method === "PUT") {
      const u = db.users.find((x) => x.id === Number(m[1])); if (u) Object.assign(u, body);
      saveDB(db); notify("students"); return jsonResp({ message: "Updated!" });
    }
    if ((m = p.match(/^\/api\/admin\/students\/(\d+)$/)) && method === "DELETE") {
      db.users = db.users.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("students"); return jsonResp({ message: "Deleted." });
    }
    if (p === "/api/admin/courses" && method === "GET") {
      return jsonResp({ courses: db.courses.map((c) => ({ ...c, trainer_name: getUserName(db, c.trainer_id), enrolled_count: db.enrollments.filter((e) => e.course_id === c.id).length, modules: db.modules.filter((md) => md.course_id === c.id) })) });
    }
    if (p === "/api/admin/courses" && method === "POST") {
      const id = nextId(db.courses);
      db.courses.push({ id, slug: String(body.title).toLowerCase().replace(/\W+/g, "-"), title: body.title, category: body.category || "PROGRAMMING", short_desc: body.short_desc || "", description: body.description || "", duration: body.duration || "3 Months", language: body.language || "English", level: body.level || "Beginner - Advanced", end_date: body.end_date || "30 Mar 2027", fee: Number(body.fee || 0), icon_label: body.icon_label || "CR", accent_color: body.accent_color || "#c91424", trainer_id: Number(body.trainer_id) || null, is_featured: body.is_featured ? 1 : 0, status: "active" });
      saveDB(db); notify("courses"); return jsonResp({ id, message: "Course created!" }, 201);
    }
    if ((m = p.match(/^\/api\/admin\/courses\/(\d+)$/)) && method === "PUT") {
      const c = db.courses.find((x) => x.id === Number(m[1])); if (c) Object.assign(c, { ...body, fee: Number(body.fee ?? c.fee), is_featured: body.is_featured ? 1 : 0 });
      saveDB(db); notify("courses"); return jsonResp({ message: "Course updated!" });
    }
    if ((m = p.match(/^\/api\/admin\/courses\/(\d+)$/)) && method === "DELETE") {
      db.courses = db.courses.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("courses"); return jsonResp({ message: "Deleted." });
    }
    if ((m = p.match(/^\/api\/admin\/courses\/(\d+)\/modules$/)) && method === "POST") {
      const cid = Number(m[1]);
      const no = db.modules.filter((x) => x.course_id === cid).length + 1;
      db.modules.push({ id: nextId(db.modules), course_id: cid, module_no: no, title: body.title, description: body.description || "", duration_hours: Number(body.duration_hours || 4) });
      saveDB(db); notify("courses"); return jsonResp({ message: "Module added!" }, 201);
    }
    if ((m = p.match(/^\/api\/admin\/modules\/(\d+)$/)) && method === "DELETE") {
      db.modules = db.modules.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("courses"); return jsonResp({ message: "Deleted." });
    }
    if (p === "/api/admin/staff" && method === "GET") {
      const role = url.searchParams.get("role");
      return jsonResp({ staff: db.users.filter((u) => u.role !== "student" && (!role || u.role === role)).map(cleanUser) });
    }
    if (p === "/api/admin/staff" && method === "POST") {
      db.users.push({ id: nextId(db.users), name: body.name, email: body.email, pw: body.password || "Placify@123", role: body.role || "trainer", phone: body.phone || "", department: body.department || "", status: "active", email_verified: 1, created_at: nowStr() });
      saveDB(db); notify("staff"); return jsonResp({ message: "Staff created!" }, 201);
    }
    if ((m = p.match(/^\/api\/admin\/staff\/(\d+)$/)) && method === "DELETE") {
      db.users = db.users.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("staff"); return jsonResp({ message: "Removed." });
    }
    if (p === "/api/admin/batches" && method === "GET") return jsonResp({ batches: db.batches.map((b) => ({ ...b, course_title: getCourseTitle(db, b.course_id), trainer_name: getUserName(db, b.trainer_id), student_count: db.enrollments.filter((e) => e.batch_id === b.id).length })) });
    if (p === "/api/admin/batches" && method === "POST") {
      db.batches.push({ id: nextId(db.batches), name: body.name, course_id: Number(body.course_id), trainer_id: Number(body.trainer_id) || null, timing: body.timing, capacity: Number(body.capacity || 100), status: "active" });
      saveDB(db); notify("batches"); return jsonResp({ message: "Batch created!" }, 201);
    }
    if ((m = p.match(/^\/api\/admin\/batches\/(\d+)$/)) && method === "DELETE") { db.batches = db.batches.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("batches"); return jsonResp({ message: "Deleted." }); }
    if (p === "/api/admin/payments" && method === "GET") {
      return jsonResp({
        payments: db.payments.map((pm) => ({ ...pm, student_name: getUserName(db, pm.student_id), course_title: getCourseTitle(db, pm.course_id) })),
        totals: { paid: db.payments.filter((x) => x.status === "paid").reduce((s, x) => s + x.amount, 0), pending: db.payments.filter((x) => x.status === "pending").reduce((s, x) => s + x.amount, 0), refunded: db.payments.filter((x) => x.status === "refunded").reduce((s, x) => s + x.amount, 0) },
      });
    }
    if (p === "/api/admin/payments" && method === "POST") {
      db.payments.unshift({ id: nextId(db.payments), receipt_no: `PLF-RCPT-${Math.floor(Date.now() / 1000)}`, student_id: Number(body.student_id), course_id: Number(body.course_id), amount: Number(body.amount), method: body.method || "Cash", status: "paid", transaction_ref: "ADMIN-ENTRY", paid_at: nowStr() });
      saveDB(db); notify("payments"); return jsonResp({ message: "Recorded!" }, 201);
    }
    if ((m = p.match(/^\/api\/admin\/payments\/(\d+)$/)) && method === "PUT") { const pm = db.payments.find((x) => x.id === Number(m[1])); if (pm) pm.status = body.status; saveDB(db); notify("payments"); return jsonResp({ message: "Updated." }); }
    if ((m = p.match(/^\/api\/admin\/payments\/(\d+)$/)) && method === "DELETE") { db.payments = db.payments.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("payments"); return jsonResp({ message: "Deleted." }); }
    if (p === "/api/admin/certificates") return jsonResp({ certificates: db.certificates.map((ct) => ({ ...ct, student_name: getUserName(db, ct.student_id), course_title: getCourseTitle(db, ct.course_id), progress_pct: db.enrollments.find((e) => e.student_id === ct.student_id && e.course_id === ct.course_id)?.progress_pct || 0, attendance_pct: calcAtt(db, ct.student_id).pct })) });
    if ((m = p.match(/^\/api\/admin\/certificates\/(\d+)$/)) && method === "PUT") {
      const ct = db.certificates.find((x) => x.id === Number(m[1])); if (ct) { ct.status = body.status; ct.approved_at = body.status === "approved" ? nowStr() : null; }
      saveDB(db); notify("certificates"); return jsonResp({ message: "Updated!" });
    }
    if (p === "/api/admin/enquiries" && method === "GET") return jsonResp({ enquiries: db.enquiries });
    if ((m = p.match(/^\/api\/admin\/enquiries\/(\d+)$/)) && method === "PUT") { const e = db.enquiries.find((x) => x.id === Number(m[1])); if (e) e.status = body.status; saveDB(db); notify("enquiries"); return jsonResp({ message: "Updated." }); }
    if ((m = p.match(/^\/api\/admin\/enquiries\/(\d+)$/)) && method === "DELETE") { db.enquiries = db.enquiries.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("enquiries"); return jsonResp({ message: "Deleted." }); }
    if (p === "/api/admin/notices" && method === "GET") return jsonResp({ notices: db.notices });
    if (p === "/api/admin/notices" && method === "POST") { db.notices.unshift({ id: nextId(db.notices), ...body, created_at: nowStr() }); saveDB(db); notify("notices"); return jsonResp({ message: "Notice posted!" }, 201); }
    if ((m = p.match(/^\/api\/admin\/notices\/(\d+)$/)) && method === "DELETE") { db.notices = db.notices.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("notices"); return jsonResp({ message: "Deleted." }); }
    if (p === "/api/admin/reports/export") {
      return csvDownload([["Name", "Email", "Role"], ...db.users.filter((u) => u.role === "student").map((u) => [u.name, u.email, u.role])]);
    }

    // HR
    if (p === "/api/hr/dashboard") {
      const students = db.users.filter((u) => u.role === "student");
      const perf = db.courses.map((c) => {
        const es = db.enrollments.filter((e) => e.course_id === c.id);
        return { id: c.id, title: c.title, students: es.length, avg_progress: es.length ? Math.round(es.reduce((s, e) => s + e.progress_pct, 0) / es.length) : 0, avg_attendance: 90 };
      });
      const tops = students.map((u) => {
        const es = db.enrollments.filter((e) => e.student_id === u.id);
        return { ...cleanUser(u), avg_progress: es.length ? Math.round(es.reduce((s, e) => s + e.progress_pct, 0) / es.length) : 0, attendance_pct: calcAtt(db, u.id).pct };
      }).sort((a, b) => b.avg_progress - a.avg_progress);
      return jsonResp({ kpis: { total_students: students.length, active_courses: db.courses.length, attendance_pct: 90, open_jobs: db.jobs.filter((j) => j.status === "open").length, shortlisted: db.job_applications.filter((a) => a.status === "Shortlisted").length, placement_ready: tops.filter((t) => t.avg_progress >= 60).length }, performance_by_course: perf, top_students: tops });
    }
    if (p === "/api/hr/students") {
      const q = (url.searchParams.get("q") || "").toLowerCase();
      const rows = db.users.filter((u) => u.role === "student" && (!q || `${u.name} ${u.email} ${u.college}`.toLowerCase().includes(q))).map((u) => {
        const es = db.enrollments.filter((e) => e.student_id === u.id);
        const avg_progress = es.length ? Math.round(es.reduce((s, e) => s + e.progress_pct, 0) / es.length) : 0;
        const attendance_pct = calcAtt(db, u.id).pct;
        return { ...cleanUser(u), courses_text: es.map((e) => getCourseTitle(db, e.course_id)).join(", "), avg_progress, attendance_pct, avg_marks: 92, project_status: db.projects.find((pr) => pr.student_id === u.id)?.status || "", placement_ready: avg_progress >= 60 && attendance_pct >= 75 };
      });
      return jsonResp({ students: rows });
    }
    if (p === "/api/hr/jobs" && method === "GET") return jsonResp({ jobs: db.jobs.map((j) => ({ ...j, applicant_count: db.job_applications.filter((a) => a.job_id === j.id).length })) });
    if (p === "/api/hr/jobs" && method === "POST") { db.jobs.unshift({ id: nextId(db.jobs), ...body }); saveDB(db); notify("jobs"); return jsonResp({ message: "Job posted!" }, 201); }
    if ((m = p.match(/^\/api\/hr\/jobs\/(\d+)$/)) && method === "PUT") { const j = db.jobs.find((x) => x.id === Number(m[1])); if (j) Object.assign(j, body); saveDB(db); notify("jobs"); return jsonResp({ message: "Updated." }); }
    if ((m = p.match(/^\/api\/hr\/jobs\/(\d+)$/)) && method === "DELETE") { db.jobs = db.jobs.filter((x) => x.id !== Number(m[1])); saveDB(db); notify("jobs"); return jsonResp({ message: "Deleted." }); }
    if ((m = p.match(/^\/api\/hr\/jobs\/(\d+)\/applications$/))) {
      const jid = Number(m[1]);
      return jsonResp({ applications: db.job_applications.filter((a) => a.job_id === jid).map((a) => { const u = db.users.find((x) => x.id === a.student_id); return { ...a, student_name: u?.name, student_email: u?.email, phone: u?.phone, avg_progress: 65, attendance_pct: calcAtt(db, a.student_id).pct }; }) });
    }
    if ((m = p.match(/^\/api\/hr\/applications\/(\d+)$/)) && method === "PUT") {
      const a = db.job_applications.find((x) => x.id === Number(m[1])); if (a) a.status = body.status; saveDB(db); notify("jobs"); return jsonResp({ message: "Updated!" });
    }

    return jsonResp({ error: "Endpoint not available in static mode." }, 404);
  };
})();
