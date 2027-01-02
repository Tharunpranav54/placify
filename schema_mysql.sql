-- Placify Production MySQL 8+ Schema
-- Import this file into your MySQL database before switching DB_BACKEND=mysql in .env

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(191) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student','trainer','admin','hr','owner') NOT NULL DEFAULT 'student',
    phone VARCHAR(40) DEFAULT '',
    college VARCHAR(200) DEFAULT '',
    department VARCHAR(150) DEFAULT '',
    degree VARCHAR(80) DEFAULT '',
    year_of_study VARCHAR(40) DEFAULT '',
    roll_no VARCHAR(80) DEFAULT '',
    bio TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    email_verified TINYINT(1) NOT NULL DEFAULT 1,
    assigned_course_id INT NULL,
    created_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    INDEX idx_users_role (role),
    INDEX idx_users_status (status),
    INDEX idx_users_course (assigned_course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(191) NOT NULL,
    purpose VARCHAR(40) NOT NULL,
    code VARCHAR(16) NOT NULL,
    payload_json TEXT,
    expires_at VARCHAR(30) NOT NULL,
    used TINYINT(1) NOT NULL DEFAULT 0,
    created_at VARCHAR(30) NOT NULL,
    INDEX idx_otp_email_purpose (email, purpose)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(150) NOT NULL UNIQUE,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'Programming',
    short_desc TEXT NOT NULL,
    description TEXT NOT NULL,
    duration VARCHAR(80) NOT NULL DEFAULT '3 Months',
    language VARCHAR(80) NOT NULL DEFAULT 'English',
    level VARCHAR(80) NOT NULL DEFAULT 'Beginner - Advanced',
    end_date VARCHAR(40) DEFAULT '30 Dec 2026',
    fee INT NOT NULL DEFAULT 0,
    icon_label VARCHAR(16) DEFAULT 'JS',
    accent_color VARCHAR(20) DEFAULT '#c91424',
    trainer_id INT NULL,
    is_featured TINYINT(1) NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_courses_trainer FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_courses_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS course_modules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    module_no INT NOT NULL DEFAULT 1,
    title VARCHAR(220) NOT NULL,
    description TEXT,
    duration_hours DECIMAL(5,1) DEFAULT 4.0,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    INDEX idx_modules_course (course_id, module_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS batches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    course_id INT NOT NULL,
    trainer_id INT NULL,
    timing VARCHAR(120) DEFAULT '7:00 PM - 8:00 PM',
    start_date VARCHAR(40) DEFAULT '',
    end_date VARCHAR(40) DEFAULT '',
    capacity INT NOT NULL DEFAULT 100,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_batches_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_batches_trainer FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    batch_id INT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    progress_pct INT NOT NULL DEFAULT 0,
    enrolled_at VARCHAR(30) NOT NULL,
    UNIQUE KEY uq_enroll_student_course (student_id, course_id),
    CONSTRAINT fk_enroll_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_enroll_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_enroll_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    INDEX idx_enroll_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS module_progress (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    module_id INT NOT NULL,
    completed_at VARCHAR(30) NOT NULL,
    UNIQUE KEY uq_prog_student_mod (student_id, module_id),
    CONSTRAINT fk_prog_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_prog_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_prog_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS materials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    module_id INT NULL,
    kind ENUM('video','note') NOT NULL,
    title VARCHAR(220) NOT NULL,
    description TEXT,
    url VARCHAR(500) NOT NULL,
    file_name VARCHAR(255) DEFAULT '',
    uploaded_by INT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_mat_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_mat_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE SET NULL,
    CONSTRAINT fk_mat_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_materials_course_kind (course_id, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    batch_id INT NULL,
    title VARCHAR(220) NOT NULL,
    description TEXT NOT NULL,
    due_date VARCHAR(40) NOT NULL,
    max_marks INT NOT NULL DEFAULT 100,
    created_by INT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_asg_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_asg_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_asg_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_asg_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    assignment_id INT NOT NULL,
    student_id INT NOT NULL,
    notes TEXT,
    submission_url VARCHAR(500) DEFAULT '',
    file_name VARCHAR(255) DEFAULT '',
    marks INT NULL,
    feedback TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'submitted',
    submitted_at VARCHAR(30) NOT NULL,
    graded_at VARCHAR(30) NULL,
    UNIQUE KEY uq_sub_asg_student (assignment_id, student_id),
    CONSTRAINT fk_sub_asg FOREIGN KEY (assignment_id) REFERENCES assignments(id) ON DELETE CASCADE,
    CONSTRAINT fk_sub_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_sub_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    batch_id INT NULL,
    session_date VARCHAR(20) NOT NULL,
    status ENUM('present','absent','late') NOT NULL,
    remarks VARCHAR(255) DEFAULT '',
    marked_by INT NULL,
    updated_at VARCHAR(30) NOT NULL,
    UNIQUE KEY uq_att_stu_course_date (student_id, course_id, session_date),
    CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_att_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_att_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_att_marker FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_att_course_date (course_id, session_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS live_classes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    batch_id INT NULL,
    title VARCHAR(220) NOT NULL,
    meet_link VARCHAR(500) NOT NULL,
    session_date VARCHAR(40) NOT NULL,
    session_time VARCHAR(60) NOT NULL,
    is_live TINYINT(1) NOT NULL DEFAULT 0,
    created_by INT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_live_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_live_batch FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
    CONSTRAINT fk_live_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_live_course_date (course_id, session_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    course_id INT NULL,
    title VARCHAR(220) NOT NULL,
    description TEXT,
    status VARCHAR(40) NOT NULL DEFAULT 'In Progress',
    repo_url VARCHAR(500) DEFAULT '',
    demo_url VARCHAR(500) DEFAULT '',
    image_url VARCHAR(500) DEFAULT '',
    trainer_feedback TEXT,
    updated_at VARCHAR(30) NOT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_proj_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_proj_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
    INDEX idx_proj_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    receipt_no VARCHAR(80) NOT NULL UNIQUE,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    amount INT NOT NULL DEFAULT 0,
    method VARCHAR(50) NOT NULL DEFAULT 'UPI',
    status VARCHAR(30) NOT NULL DEFAULT 'paid',
    transaction_ref VARCHAR(150) DEFAULT '',
    paid_at VARCHAR(30) NOT NULL,
    recorded_by INT NULL,
    CONSTRAINT fk_pay_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_pay_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_pay_user FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_pay_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS certificates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    cert_code VARCHAR(80) NOT NULL UNIQUE,
    student_id INT NOT NULL,
    course_id INT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'requested',
    requested_at VARCHAR(30) NOT NULL,
    approved_at VARCHAR(30) NULL,
    approved_by INT NULL,
    remarks VARCHAR(255) DEFAULT '',
    UNIQUE KEY uq_cert_stu_course (student_id, course_id),
    CONSTRAINT fk_cert_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_cert_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_cert_user FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_cert_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(220) NOT NULL,
    body TEXT NOT NULL,
    audience VARCHAR(40) NOT NULL DEFAULT 'all',
    priority VARCHAR(30) NOT NULL DEFAULT 'normal',
    created_by INT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_notice_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS jobs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    company VARCHAR(200) NOT NULL,
    location VARCHAR(150) NOT NULL DEFAULT 'Chennai / Hybrid',
    job_type VARCHAR(60) NOT NULL DEFAULT 'Full Time',
    package_lpa VARCHAR(60) DEFAULT '4 - 6 LPA',
    skills TEXT,
    description TEXT,
    deadline VARCHAR(40) DEFAULT '',
    status VARCHAR(30) NOT NULL DEFAULT 'open',
    created_by INT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_job_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_job_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS job_applications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    job_id INT NOT NULL,
    student_id INT NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'Applied',
    notes TEXT,
    applied_at VARCHAR(30) NOT NULL,
    updated_at VARCHAR(30) NOT NULL,
    UNIQUE KEY uq_app_job_student (job_id, student_id),
    CONSTRAINT fk_app_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
    CONSTRAINT fk_app_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enquiries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(191) NOT NULL,
    phone VARCHAR(40) NOT NULL,
    course VARCHAR(150) NOT NULL,
    message TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'new',
    admin_notes TEXT,
    created_at VARCHAR(30) NOT NULL,
    INDEX idx_enq_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    channel ENUM('support','private','community') NOT NULL,
    sender_id INT NOT NULL,
    recipient_id INT NULL,
    body TEXT NOT NULL,
    image_url VARCHAR(500) DEFAULT '',
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_chat_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_chat_recipient FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_chat_channel (channel, id),
    INDEX idx_chat_private (channel, sender_id, recipient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quizzes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    title VARCHAR(220) NOT NULL,
    description TEXT,
    questions_json LONGTEXT NOT NULL,
    pass_pct INT NOT NULL DEFAULT 60,
    created_by INT NULL,
    created_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_quiz_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
    CONSTRAINT fk_quiz_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_quizzes_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    quiz_id INT NOT NULL,
    student_id INT NOT NULL,
    score INT NOT NULL,
    total INT NOT NULL,
    pct INT NOT NULL,
    passed TINYINT(1) NOT NULL DEFAULT 0,
    attempted_at VARCHAR(30) NOT NULL,
    CONSTRAINT fk_qa_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
    CONSTRAINT fk_qa_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_qa_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
