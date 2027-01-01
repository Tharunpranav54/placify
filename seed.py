"""Seed initial Placify data matching the exact course flow (idempotent)."""
from datetime import datetime, timedelta, timezone

from auth import hash_password
from config import Config
from db import execute, query_one, recalc_enrollment_progress, scalar, utc_now


def _seed_official_courses(now: str, trainer1_id=None, trainer2_id=None):
    courses_data = [
        ("java-full-stack", "Java Full Stack", "PROGRAMMING",
         "Build strong programming skills with Java, OOPs, Spring Boot & MySQL.",
         "Master core Java through full stack application development with Spring Boot REST APIs, MySQL database design, and real-time deployment projects.",
         "3 Months", "English / Tamil", "Beginner - Advanced", "30 Dec 2026", 8999, "Jv", "#c91424", trainer1_id, 0,
         [
             ("Module 1 - Java Basics", "JDK setup, data types, loops, arrays, methods, and clean coding practices.", 6),
             ("Module 2 - OOPs Concepts", "Classes, objects, inheritance, polymorphism, encapsulation, and abstraction.", 8),
             ("Module 3 - Exception Handling", "Try-catch blocks, custom exceptions, error handling patterns, and debugging.", 5),
             ("Module 4 - Collections Framework", "List, Set, Map, Iterators, Comparators, and real-time data structures.", 8),
             ("Module 5 - Multithreading", "Threads, Runnable, synchronization, ExecutorService, and mini project.", 7),
         ]),
        ("python-full-stack", "Python Full Stack", "PROGRAMMING",
         "Code smart, think ahead with Python, Flask APIs, databases & projects.",
         "Start from Python fundamentals and grow into building scalable web APIs, automation scripts, and SQL-backed applications.",
         "3 Months", "English / Tamil", "Beginner - Advanced", "15 Jan 2027", 7999, "Py", "#28618b", trainer2_id, 1,
         [
             ("Module 1 - Python Fundamentals", "Variables, control flow, strings, lists, tuples, and dictionaries.", 6),
             ("Module 2 - Functions & Modules", "Reusable functions, lambdas, packages, and virtual environments.", 5),
             ("Module 3 - OOP in Python", "Classes, dunder methods, inheritance, and clean project structure.", 6),
             ("Module 4 - Web APIs with Flask", "Routing, REST JSON APIs, database connection, and authentication.", 9),
             ("Module 5 - Mini Project", "Deploy a live full-stack Python web app with database integration.", 8),
         ]),
        ("aptitude", "Aptitude", "CAREER SKILLS",
         "Sharpen your logical thinking, quantitative speed & placement test accuracy.",
         "Focused placement-ready training covering quantitative aptitude, logical reasoning, data interpretation, and timed mock assessments.",
         "2 Months", "English", "All Levels", "20 Feb 2027", 2999, "Ap", "#373b6d", trainer2_id, 0,
         [
             ("Module 1 - Percentages & Ratios", "Fast mental shortcuts for percentages, profit/loss, and ratios.", 4),
             ("Module 2 - Time, Speed & Work", "Pipes, cisterns, trains, boats, and relative speed problems.", 4),
             ("Module 3 - Logical Reasoning", "Seating arrangements, syllogisms, blood relations, and puzzles.", 5),
             ("Module 4 - Data Interpretation", "Tables, bar charts, pie charts, and placement mock tests.", 4),
         ]),
        ("communication", "Communicative English", "CAREER SKILLS",
         "Express your ideas clearly, speak with confidence and stand out in interviews.",
         "Interactive spoken English, group discussions, resume storytelling, presentation delivery, and 1-on-1 mock HR interviews.",
         "6 Weeks", "English", "All Levels", "10 Mar 2027", 2499, "En", "#853b8e", trainer2_id, 0,
         [
             ("Module 1 - Spoken English Fluency", "Everyday vocabulary, pronunciation, and confident sentence framing.", 4),
             ("Module 2 - Group Discussion", "Structuring points, active listening, and leading discussions politely.", 4),
             ("Module 3 - Presentation Skills", "Storytelling, slide clarity, body language, and Q&A handling.", 4),
             ("Module 4 - Mock HR Interviews", "Self-introduction, STAR method answers, and salary negotiation basics.", 5),
         ]),
        ("web-development", "Web Development", "PROGRAMMING",
         "Build modern responsive websites with HTML, CSS, JavaScript & React basics.",
         "Hands-on frontend and web deployment course covering semantic HTML5, modern CSS Grid/Flexbox, interactive JavaScript, API integration, and live portfolio projects.",
         "3 Months", "English / Tamil", "Beginner - Advanced", "25 Feb 2027", 6999, "Wd", "#0f766e", trainer1_id, 0,
         [
             ("Module 1 - HTML5 & Semantic Web", "Page structure, forms, accessibility, media, and SEO fundamentals.", 6),
             ("Module 2 - CSS3 & Responsive Design", "Flexbox, Grid, animations, mobile-first layouts, and Tailwind concepts.", 8),
             ("Module 3 - JavaScript Essentials", "DOM manipulation, events, async/await, Fetch API, and validation.", 9),
             ("Module 4 - Frontend Project & Hosting", "Build a responsive full portfolio site and publish live on GitHub/Cloud.", 7),
         ]),
        ("soft-skills", "Soft Skills", "CAREER SKILLS",
         "Master teamwork, leadership, email etiquette, time management & interview confidence.",
         "Practical workplace readiness program designed to help students succeed in group discussions, corporate communication, resume building, and HR interviews.",
         "4 Weeks", "English", "All Levels", "15 Mar 2027", 1999, "Ss", "#b45309", trainer2_id, 0,
         [
             ("Module 1 - Corporate Etiquette & Body Language", "First impressions, grooming, posture, and workplace professionalism.", 3),
             ("Module 2 - Resume & LinkedIn Building", "ATS-friendly resumes, project storytelling, and standout LinkedIn profiles.", 4),
             ("Module 3 - Teamwork & Time Management", "Prioritization, conflict resolution, leadership habits, and productivity.", 3),
             ("Module 4 - HR Interview Mastery", "Behavioral questions, confidence drills, and offer evaluation basics.", 4),
         ]),
    ]
    course_ids = []
    module_map = {}
    for slug, title, cat, short_d, desc, dur, lang, lvl, edate, fee, icon, accent, tid, feat, mods in courses_data:
        cid = execute(
            "INSERT INTO courses (slug,title,category,short_desc,description,duration,language,level,end_date,fee,icon_label,accent_color,trainer_id,is_featured,status,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (slug, title, cat, short_d, desc, dur, lang, lvl, edate, fee, icon, accent, tid, feat, "active", now, now),
        )
        course_ids.append(cid)
        module_map[cid] = []
        for idx, (m_title, m_desc, hrs) in enumerate(mods, start=1):
            mid = execute(
                "INSERT INTO course_modules (course_id,module_no,title,description,duration_hours,created_at) VALUES (?,?,?,?,?,?)",
                (cid, idx, m_title, m_desc, hrs, now),
            )
            module_map[cid].append(mid)
    return course_ids, module_map


def seed_if_empty() -> None:
    if int(scalar("SELECT COUNT(*) AS c FROM users", (), 0)) > 0:
        return

    now = utc_now()

    # Clean Production Mode: ONLY real Owner account + 6 official courses (ZERO demo rows!)
    if not Config.SEED_DEMO_DATA:
        execute(
            "INSERT INTO users (name,email,password_hash,role,phone,department,status,email_verified,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?)",
            (Config.OWNER_NAME, Config.OWNER_EMAIL.strip().lower(), hash_password(Config.OWNER_PASSWORD),
             "owner", Config.INSTITUTE_PHONE, "Leadership", "active", 1, now, now),
        )
        _seed_official_courses(now)
        return

    demo_pw = hash_password("Placify@123")

    # 1. Core Users (zero personal external names; clean @placify.edu demo accounts)
    owner_id = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,department,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        ("Tharun", "owner@placify.edu", demo_pw, "owner", "+91 90000 00001", "Leadership", "active", 1, now, now),
    )
    admin_id = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,department,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        ("Placify Admin", "admin@placify.edu", demo_pw, "admin", "+91 90000 00002", "Operations", "active", 1, now, now),
    )
    hr_id = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,department,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?)",
        ("Meenakshi R", "hr@placify.edu", demo_pw, "hr", "+91 90000 00003", "Placements & HR", "active", 1, now, now),
    )
    trainer1_id = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,department,bio,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        ("Karthik S", "trainer@placify.edu", demo_pw, "trainer", "+91 90000 00004", "Java & Full Stack",
         "Senior Full Stack Mentor with 8+ years in Java, Spring Boot & MySQL.", "active", 1, now, now),
    )
    trainer2_id = execute(
        "INSERT INTO users (name,email,password_hash,role,phone,department,bio,status,email_verified,created_at,updated_at) "
        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        ("Anitha V", "anitha.trainer@placify.edu", demo_pw, "trainer", "+91 90000 00005", "Python & Placement Skills",
         "Python & Career Readiness Trainer guiding 500+ students to placement.", "active", 1, now, now),
    )

    students = [
        ("Tharun Pranav", "student@placify.edu", "+91 98765 11001", "PSG College of Technology", "CSE", "B.E", "3rd Year", "PLF-2026-001"),
        ("Priya Dharshini", "priya@placify.edu", "+91 98765 11002", "Anna University", "IT", "B.Tech", "4th Year", "PLF-2026-002"),
        ("Arun Kumar", "arun@placify.edu", "+91 98765 11003", "SRM Institute", "ECE", "B.E", "4th Year", "PLF-2026-003"),
        ("Divya Sri", "divya@placify.edu", "+91 98765 11004", "VIT Chennai", "CSE", "B.Tech", "3rd Year", "PLF-2026-004"),
        ("Sanjay M", "sanjay@placify.edu", "+91 98765 11005", "Loyola College", "CS", "B.Sc", "3rd Year", "PLF-2026-005"),
    ]
    student_ids = []
    for name, email, phone, college, dept, deg, yr, roll in students:
        sid = execute(
            "INSERT INTO users (name,email,password_hash,role,phone,college,department,degree,year_of_study,roll_no,status,email_verified,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (name, email, demo_pw, "student", phone, college, dept, deg, yr, roll, "active", 1, now, now),
        )
        student_ids.append(sid)

    # 2. Courses (Matching Placify Poster, PDF & Flow Diagram)
    courses_data = [
        ("java-full-stack", "Java Full Stack", "PROGRAMMING",
         "Build strong programming skills with Java, OOPs, Spring Boot & MySQL.",
         "Master core Java through full stack application development with Spring Boot REST APIs, MySQL database design, and real-time deployment projects.",
         "3 Months", "English / Tamil", "Beginner - Advanced", "30 Dec 2026", 8999, "Jv", "#c91424", trainer1_id, 0,
         [
             ("Module 1 - Java Basics", "JDK setup, data types, loops, arrays, methods, and clean coding practices.", 6),
             ("Module 2 - OOPs Concepts", "Classes, objects, inheritance, polymorphism, encapsulation, and abstraction.", 8),
             ("Module 3 - Exception Handling", "Try-catch blocks, custom exceptions, error handling patterns, and debugging.", 5),
             ("Module 4 - Collections Framework", "List, Set, Map, Iterators, Comparators, and real-time data structures.", 8),
             ("Module 5 - Multithreading", "Threads, Runnable, synchronization, ExecutorService, and mini project.", 7),
         ]),
        ("python-full-stack", "Python Full Stack", "PROGRAMMING",
         "Code smart, think ahead with Python, Flask APIs, databases & projects.",
         "Start from Python fundamentals and grow into building scalable web APIs, automation scripts, and SQL-backed applications.",
         "3 Months", "English / Tamil", "Beginner - Advanced", "15 Jan 2027", 7999, "Py", "#28618b", trainer2_id, 1,
         [
             ("Module 1 - Python Fundamentals", "Variables, control flow, strings, lists, tuples, and dictionaries.", 6),
             ("Module 2 - Functions & Modules", "Reusable functions, lambdas, packages, and virtual environments.", 5),
             ("Module 3 - OOP in Python", "Classes, dunder methods, inheritance, and clean project structure.", 6),
             ("Module 4 - Web APIs with Flask", "Routing, REST JSON APIs, database connection, and authentication.", 9),
             ("Module 5 - Mini Project", "Deploy a live full-stack Python web app with database integration.", 8),
         ]),
        ("aptitude", "Aptitude", "CAREER SKILLS",
         "Sharpen your logical thinking, quantitative speed & placement test accuracy.",
         "Focused placement-ready training covering quantitative aptitude, logical reasoning, data interpretation, and timed mock assessments.",
         "2 Months", "English", "All Levels", "20 Feb 2027", 2999, "Ap", "#373b6d", trainer2_id, 0,
         [
             ("Module 1 - Percentages & Ratios", "Fast mental shortcuts for percentages, profit/loss, and ratios.", 4),
             ("Module 2 - Time, Speed & Work", "Pipes, cisterns, trains, boats, and relative speed problems.", 4),
             ("Module 3 - Logical Reasoning", "Seating arrangements, syllogisms, blood relations, and puzzles.", 5),
             ("Module 4 - Data Interpretation", "Tables, bar charts, pie charts, and placement mock tests.", 4),
         ]),
        ("communication", "Communicative English", "CAREER SKILLS",
         "Express your ideas clearly, speak with confidence and stand out in interviews.",
         "Interactive spoken English, group discussions, resume storytelling, presentation delivery, and 1-on-1 mock HR interviews.",
         "6 Weeks", "English", "All Levels", "10 Mar 2027", 2499, "En", "#853b8e", trainer2_id, 0,
         [
             ("Module 1 - Spoken English Fluency", "Everyday vocabulary, pronunciation, and confident sentence framing.", 4),
             ("Module 2 - Group Discussion", "Structuring points, active listening, and leading discussions politely.", 4),
             ("Module 3 - Presentation Skills", "Storytelling, slide clarity, body language, and Q&A handling.", 4),
             ("Module 4 - Mock HR Interviews", "Self-introduction, STAR method answers, and salary negotiation basics.", 5),
         ]),
        ("web-development", "Web Development", "PROGRAMMING",
         "Build modern responsive websites with HTML, CSS, JavaScript & React basics.",
         "Hands-on frontend and web deployment course covering semantic HTML5, modern CSS Grid/Flexbox, interactive JavaScript, API integration, and live portfolio projects.",
         "3 Months", "English / Tamil", "Beginner - Advanced", "25 Feb 2027", 6999, "Wd", "#0f766e", trainer1_id, 0,
         [
             ("Module 1 - HTML5 & Semantic Web", "Page structure, forms, accessibility, media, and SEO fundamentals.", 6),
             ("Module 2 - CSS3 & Responsive Design", "Flexbox, Grid, animations, mobile-first layouts, and Tailwind concepts.", 8),
             ("Module 3 - JavaScript Essentials", "DOM manipulation, events, async/await, Fetch API, and validation.", 9),
             ("Module 4 - Frontend Project & Hosting", "Build a responsive full portfolio site and publish live on GitHub/Cloud.", 7),
         ]),
        ("soft-skills", "Soft Skills", "CAREER SKILLS",
         "Master teamwork, leadership, email etiquette, time management & interview confidence.",
         "Practical workplace readiness program designed to help students succeed in group discussions, corporate communication, resume building, and HR interviews.",
         "4 Weeks", "English", "All Levels", "15 Mar 2027", 1999, "Ss", "#b45309", trainer2_id, 0,
         [
             ("Module 1 - Corporate Etiquette & Body Language", "First impressions, grooming, posture, and workplace professionalism.", 3),
             ("Module 2 - Resume & LinkedIn Building", "ATS-friendly resumes, project storytelling, and standout LinkedIn profiles.", 4),
             ("Module 3 - Teamwork & Time Management", "Prioritization, conflict resolution, leadership habits, and productivity.", 3),
             ("Module 4 - HR Interview Mastery", "Behavioral questions, confidence drills, and offer evaluation basics.", 4),
         ]),
    ]

    course_ids = []
    module_map = {}
    for slug, title, cat, short_d, desc, dur, lang, lvl, edate, fee, icon, accent, tid, feat, mods in courses_data:
        cid = execute(
            "INSERT INTO courses (slug,title,category,short_desc,description,duration,language,level,end_date,fee,icon_label,accent_color,trainer_id,is_featured,status,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (slug, title, cat, short_d, desc, dur, lang, lvl, edate, fee, icon, accent, tid, feat, "active", now, now),
        )
        course_ids.append(cid)
        module_map[cid] = []
        for idx, (m_title, m_desc, hrs) in enumerate(mods, start=1):
            mid = execute(
                "INSERT INTO course_modules (course_id,module_no,title,description,duration_hours,created_at) VALUES (?,?,?,?,?,?)",
                (cid, idx, m_title, m_desc, hrs, now),
            )
            module_map[cid].append(mid)

    java_id, py_id, apt_id, comm_id = course_ids[:4]

    # 3. Batches
    b_java = execute(
        "INSERT INTO batches (name,course_id,trainer_id,timing,start_date,end_date,capacity,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        ("Java Batch A - Evening", java_id, trainer1_id, "7:00 PM - 8:00 PM", "2026-10-01", "2026-12-30", 120, "active", now),
    )
    b_py = execute(
        "INSERT INTO batches (name,course_id,trainer_id,timing,start_date,end_date,capacity,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        ("Python Batch A - Evening", py_id, trainer2_id, "7:00 PM - 8:30 PM", "2026-10-15", "2027-01-15", 120, "active", now),
    )
    b_apt = execute(
        "INSERT INTO batches (name,course_id,trainer_id,timing,start_date,end_date,capacity,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        ("Aptitude Weekend Batch", apt_id, trainer2_id, "10:00 AM - 12:00 PM", "2026-11-01", "2027-02-20", 200, "active", now),
    )
    b_comm = execute(
        "INSERT INTO batches (name,course_id,trainer_id,timing,start_date,end_date,capacity,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        ("Communication Pro Batch", comm_id, trainer2_id, "6:00 PM - 7:00 PM", "2026-11-10", "2027-03-10", 150, "active", now),
    )

    # 4. Enrollments (First student matches diagram: 2 enrolled courses, 60% progress on Java)
    enroll_pairs = [
        (student_ids[0], java_id, b_java, [0, 1, 2]),
        (student_ids[0], py_id, b_py, [0, 1]),
        (student_ids[1], java_id, b_java, [0, 1, 2, 3, 4]),
        (student_ids[1], apt_id, b_apt, [0, 1, 2]),
        (student_ids[2], py_id, b_py, [0, 1, 2, 3]),
        (student_ids[2], comm_id, b_comm, [0, 1]),
        (student_ids[3], java_id, b_java, [0, 1, 2, 3]),
        (student_ids[3], comm_id, b_comm, [0, 1, 2, 3]),
        (student_ids[4], apt_id, b_apt, [0, 1]),
        (student_ids[4], py_id, b_py, [0]),
    ]
    for sid, cid, bid, completed_indices in enroll_pairs:
        execute(
            "INSERT INTO enrollments (student_id,course_id,batch_id,status,progress_pct,enrolled_at) VALUES (?,?,?,?,?,?)",
            (sid, cid, bid, "active", 0, now),
        )
        for m_idx in completed_indices:
            if m_idx < len(module_map[cid]):
                execute(
                    "INSERT INTO module_progress (student_id,course_id,module_id,completed_at) VALUES (?,?,?,?)",
                    (sid, cid, module_map[cid][m_idx], now),
                )
        recalc_enrollment_progress(sid, cid)

    # 5. Materials (Videos & Notes)
    materials = [
        (java_id, module_map[java_id][0], "video", "Java Basics & Environment Setup", "Complete walkthrough of JDK, IDE, variables and loops.", "https://www.youtube.com/embed/eIrMbAQSU34", trainer1_id),
        (java_id, module_map[java_id][1], "video", "OOPs Concepts Deep Dive", "Real-world examples of classes, inheritance & polymorphism.", "https://www.youtube.com/embed/pTB0EiLXUC8", trainer1_id),
        (java_id, module_map[java_id][0], "note", "Java Basics Quick Reference PDF", "Syntax cheat sheet, operators & coding exercises.", "https://docs.oracle.com/javase/tutorial/", trainer1_id),
        (java_id, module_map[java_id][3], "note", "Collections Framework Handbook", "ArrayList vs LinkedList, HashMap internals & interview Q&A.", "https://docs.oracle.com/javase/8/docs/technotes/guides/collections/overview.html", trainer1_id),
        (py_id, module_map[py_id][0], "video", "Python Fundamentals Crash Course", "Write clean Python code from day one.", "https://www.youtube.com/embed/_uQrJ0TkZlc", trainer2_id),
        (py_id, module_map[py_id][3], "note", "Flask REST API Starter Guide", "Routing, JSON responses, status codes & deployment tips.", "https://flask.palletsprojects.com/", trainer2_id),
    ]
    for cid, mid, kind, title, desc, url, uid in materials:
        execute(
            "INSERT INTO materials (course_id,module_id,kind,title,description,url,uploaded_by,created_at) VALUES (?,?,?,?,?,?,?,?)",
            (cid, mid, kind, title, desc, url, uid, now),
        )

    # 6. Assignments & Submissions
    asg1 = execute(
        "INSERT INTO assignments (course_id,batch_id,title,description,due_date,max_marks,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)",
        (java_id, b_java, "Task: Build a Login Page",
         "Create a responsive login page using HTML, CSS and JS with email validation and clean Placify styling.",
         "2026-12-30", 100, trainer1_id, now),
    )
    asg2 = execute(
        "INSERT INTO assignments (course_id,batch_id,title,description,due_date,max_marks,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)",
        (java_id, b_java, "OOPs Banking Console App",
         "Implement Account, SavingsAccount, and CurrentAccount classes demonstrating inheritance & polymorphism.",
         "2027-01-05", 100, trainer1_id, now),
    )
    asg3 = execute(
        "INSERT INTO assignments (course_id,batch_id,title,description,due_date,max_marks,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)",
        (py_id, b_py, "Python Student Grade Tracker",
         "Build a CLI/Flask script that calculates GPA and exports summary reports to CSV.",
         "2027-01-12", 100, trainer2_id, now),
    )
    execute(
        "INSERT INTO submissions (assignment_id,student_id,notes,submission_url,marks,feedback,status,submitted_at,graded_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (asg1, student_ids[0], "Completed responsive login UI with validation.", "https://github.com/placify-edu/login-demo", 92, "Great visual polish and clean code!", "graded", "2026-12-25 18:10:00", now),
    )
    execute(
        "INSERT INTO submissions (assignment_id,student_id,notes,submission_url,marks,feedback,status,submitted_at,graded_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (asg1, student_ids[1], "Submitted with dark mode & validation.", "https://github.com/placify-edu/login-priya", 96, "Excellent work!", "graded", "2026-12-26 11:20:00", now),
    )
    execute(
        "INSERT INTO submissions (assignment_id,student_id,notes,submission_url,marks,feedback,status,submitted_at,graded_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (asg2, student_ids[1], "Added unit tests and Javadoc comments.", "https://github.com/placify-edu/banking-oop", 94, "Strong OOP design.", "graded", "2026-12-27 14:40:00", now),
    )

    # 7. Attendance (12 recent sessions; Tharun = ~92% Present!)
    today = datetime.now(timezone.utc).date()
    for i in range(12):
        s_date = (today - timedelta(days=i * 2)).strftime("%Y-%m-%d")
        for idx, sid in enumerate(student_ids):
            status = "present"
            if idx == 0 and i == 5:
                status = "absent"
            elif idx == 2 and i in (2, 7):
                status = "absent"
            elif idx == 4 and i in (1, 4, 8):
                status = "absent"
            elif idx == 3 and i == 3:
                status = "late"
            cid = java_id if idx in (0, 1, 3) else py_id
            bid = b_java if cid == java_id else b_py
            execute(
                "INSERT INTO attendance (student_id,course_id,batch_id,session_date,status,remarks,marked_by,updated_at) VALUES (?,?,?,?,?,?,?,?)",
                (sid, cid, bid, s_date, status, "", trainer1_id if cid == java_id else trainer2_id, now),
            )

    # 8. Online Classes (Google Meet)
    execute(
        "INSERT INTO live_classes (course_id,batch_id,title,meet_link,session_date,session_time,is_live,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (java_id, b_java, "Java Full Stack - Live Session", "https://meet.google.com/new", today.strftime("%Y-%m-%d"), "7:00 PM - 8:00 PM", 1, trainer1_id, now),
    )
    execute(
        "INSERT INTO live_classes (course_id,batch_id,title,meet_link,session_date,session_time,is_live,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (py_id, b_py, "Python Full Stack - REST APIs Lab", "https://meet.google.com/new", (today + timedelta(days=1)).strftime("%Y-%m-%d"), "7:00 PM - 8:30 PM", 0, trainer2_id, now),
    )
    execute(
        "INSERT INTO live_classes (course_id,batch_id,title,meet_link,session_date,session_time,is_live,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        (apt_id, b_apt, "Aptitude Mock Test & Walkthrough", "https://meet.google.com/new", (today + timedelta(days=3)).strftime("%Y-%m-%d"), "10:00 AM - 12:00 PM", 0, trainer2_id, now),
    )

    # 9. Projects
    execute(
        "INSERT INTO projects (student_id,course_id,title,description,status,repo_url,demo_url,image_url,trainer_feedback,updated_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (student_ids[0], java_id, "Smart Diet Planner",
         "Web app that generates personalized meal plans based on calorie goals and nutritional preferences.",
         "In Progress", "https://github.com/placify-edu/smart-diet-planner", "https://example.com/diet-demo",
         "", "Good progress on backend API! Add weekly nutrition chart next.", "2026-12-25 17:00:00", now),
    )
    execute(
        "INSERT INTO projects (student_id,course_id,title,description,status,repo_url,demo_url,image_url,trainer_feedback,updated_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (student_ids[1], java_id, "Campus Placement Portal",
         "Full-stack Spring Boot & MySQL job board for final-year engineering students.",
         "Completed", "https://github.com/placify-edu/campus-portal", "https://example.com/campus-demo",
         "", "Approved for capstone showcase!", now, now),
    )

    # 10. Payments
    payments_seed = [
        ("PLF-RCPT-1001", student_ids[0], java_id, 8999, "UPI", "paid", "UPI20261201A"),
        ("PLF-RCPT-1002", student_ids[0], py_id, 7999, "UPI", "paid", "UPI20261208B"),
        ("PLF-RCPT-1003", student_ids[1], java_id, 8999, "Card", "paid", "CRD20261005C"),
        ("PLF-RCPT-1004", student_ids[2], py_id, 7999, "Cash", "paid", "CASH-OFF-12"),
        ("PLF-RCPT-1005", student_ids[3], java_id, 8999, "UPI", "pending", "UPI-WAIT-99"),
    ]
    for rcpt, sid, cid, amt, meth, st, ref in payments_seed:
        execute(
            "INSERT INTO payments (receipt_no,student_id,course_id,amount,method,status,transaction_ref,paid_at,recorded_by) VALUES (?,?,?,?,?,?,?,?,?)",
            (rcpt, sid, cid, amt, meth, st, ref, now, admin_id),
        )

    # 11. Certificates
    execute(
        "INSERT INTO certificates (cert_code,student_id,course_id,status,requested_at,approved_at,approved_by,remarks) VALUES (?,?,?,?,?,?,?,?)",
        ("PLF-CERT-2026-0101", student_ids[1], java_id, "approved", "2026-12-20 10:00:00", now, admin_id, "Completed with 100% modules & distinction."),
    )
    execute(
        "INSERT INTO certificates (cert_code,student_id,course_id,status,requested_at,remarks) VALUES (?,?,?,?,?,?)",
        ("PLF-CERT-2026-0102", student_ids[3], comm_id, "requested", now, "Awaiting admin verification."),
    )

    # 12. Notices
    execute(
        "INSERT INTO notices (title,body,audience,priority,created_by,created_at) VALUES (?,?,?,?,?,?)",
        ("Welcome to Placify Real-Time Learning Portal!",
         "All live Google Meet links, study materials, assignments, and attendance updates sync in real time on your dashboard.",
         "all", "high", admin_id, now),
    )
    execute(
        "INSERT INTO notices (title,body,audience,priority,created_by,created_at) VALUES (?,?,?,?,?,?)",
        ("Mock HR Drive - January 2027",
         "Students with >= 75% attendance and active project updates are eligible for the upcoming campus placement drive.",
         "students", "normal", hr_id, now),
    )

    # 13. Jobs & Applications
    j1 = execute(
        "INSERT INTO jobs (title,company,location,job_type,package_lpa,skills,description,deadline,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        ("Junior Java Developer", "Zoho Partner Labs", "Chennai", "Full Time", "4.5 - 6.5 LPA",
         "Java, OOPs, SQL, Spring Boot, REST APIs",
         "Looking for freshers strong in core Java, database design, and problem solving.",
         "2027-01-31", "open", hr_id, now),
    )
    j2 = execute(
        "INSERT INTO jobs (title,company,location,job_type,package_lpa,skills,description,deadline,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        ("Python Backend Intern", "CloudScale Systems", "Bengaluru / Remote", "Internship", "₹20,000 / month",
         "Python, Flask, SQL, Git",
         "6-month paid internship with PPO opportunity based on project performance.",
         "2027-02-15", "open", hr_id, now),
    )
    execute(
        "INSERT INTO job_applications (job_id,student_id,status,notes,applied_at,updated_at) VALUES (?,?,?,?,?,?)",
        (j1, student_ids[1], "Shortlisted", "Strong capstone project and 100% course completion.", now, now),
    )
    execute(
        "INSERT INTO job_applications (job_id,student_id,status,notes,applied_at,updated_at) VALUES (?,?,?,?,?,?)",
        (j2, student_ids[2], "Applied", "Completed Python Flask module.", now, now),
    )

    # 14. Sample Enquiry
    execute(
        "INSERT INTO enquiries (name,email,phone,course,message,status,admin_notes,created_at) VALUES (?,?,?,?,?,?,?,?)",
        ("Vignesh K", "vignesh.k@example.com", "+91 98400 12345", "Java Full Stack",
         "Interested in the upcoming evening batch and fee structure.", "new", "", now),
    )

    # 15. Starter Chat Messages (Community, Support Helpdesk, Private 1-on-1)
    execute(
        "INSERT INTO chat_messages (channel,sender_id,recipient_id,body,created_at) VALUES (?,?,?,?,?)",
        ("community", trainer1_id, None, "Welcome everyone! Use this Student Discussion room to share coding doubts and help each other grow.", now),
    )
    execute(
        "INSERT INTO chat_messages (channel,sender_id,recipient_id,body,created_at) VALUES (?,?,?,?,?)",
        ("community", student_ids[0], None, "Hi team! Anyone finished the OOPs Banking Console App assignment? Happy to discuss logic!", now),
    )
    execute(
        "INSERT INTO chat_messages (channel,sender_id,recipient_id,body,created_at) VALUES (?,?,?,?,?)",
        ("support", student_ids[0], None, "Hello Admin/Trainer, when does the next Java Full Stack live class start?", now),
    )
    execute(
        "INSERT INTO chat_messages (channel,sender_id,recipient_id,body,created_at) VALUES (?,?,?,?,?)",
        ("support", admin_id, student_ids[0], "Hi Tharun! Today at 7:00 PM on Google Meet. Check your Online Classes tab for the live link.", now),
    )
    execute(
        "INSERT INTO chat_messages (channel,sender_id,recipient_id,body,created_at) VALUES (?,?,?,?,?)",
        ("private", trainer1_id, student_ids[0], "Hi Tharun, great progress on Smart Diet Planner! Message me here privately anytime you have doubts.", now),
    )

    # 16. Dedicated per-course Admin & Trainer accounts (zero overlap, separate login per course)
    ensure_course_staff()

    _ = query_one("SELECT id FROM users WHERE id = ?", (owner_id,))


def ensure_course_staff() -> None:
    """Ensure every one of the 6 courses has its own dedicated Admin & Trainer account."""
    now = utc_now()
    demo_pw = hash_password("Placify@123")
    staff_specs = [
        ("java-full-stack", "Java Admin", "java.admin@placify.edu", "admin", "Java Operations",
         "Karthik S (Java Trainer)", "java.trainer@placify.edu", "Java & Full Stack"),
        ("python-full-stack", "Python Admin", "python.admin@placify.edu", "admin", "Python Operations",
         "Anitha V (Python Trainer)", "python.trainer@placify.edu", "Python & Backend"),
        ("web-development", "Web Dev Admin", "web.admin@placify.edu", "admin", "Web Dev Operations",
         "Suresh K (Web Trainer)", "web.trainer@placify.edu", "Web Development"),
        ("aptitude", "Aptitude Admin", "aptitude.admin@placify.edu", "admin", "Aptitude Operations",
         "Lakshmi N (Aptitude Trainer)", "aptitude.trainer@placify.edu", "Aptitude & Reasoning"),
        ("communication", "English Admin", "english.admin@placify.edu", "admin", "Communicative English",
         "Deepa M (English Trainer)", "english.trainer@placify.edu", "Communicative English"),
        ("soft-skills", "Soft Skills Admin", "softskills.admin@placify.edu", "admin", "Soft Skills Operations",
         "Aravind P (Soft Skills Trainer)", "softskills.trainer@placify.edu", "Soft Skills"),
    ]
    for slug, a_name, a_email, a_role, a_dept, t_name, t_email, t_dept in staff_specs:
        c = query_one("SELECT id FROM courses WHERE slug = ?", (slug,))
        if not c:
            continue
        cid = c["id"]
        if not query_one("SELECT id FROM users WHERE email = ?", (a_email,)):
            execute(
                "INSERT INTO users (name,email,password_hash,role,department,status,email_verified,assigned_course_id,created_at,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (a_name, a_email, demo_pw, a_role, a_dept, "active", 1, cid, now, now),
            )
        t_row = query_one("SELECT id FROM users WHERE email = ?", (t_email,))
        if not t_row:
            tid = execute(
                "INSERT INTO users (name,email,password_hash,role,department,status,email_verified,assigned_course_id,created_at,updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?)",
                (t_name, t_email, demo_pw, "trainer", t_dept, "active", 1, cid, now, now),
            )
        else:
            tid = t_row["id"]
        execute("UPDATE courses SET trainer_id = ? WHERE id = ?", (tid, cid))
