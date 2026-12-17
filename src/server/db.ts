import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'resumeai.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      recovery_code_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'hr')),
      department TEXT NOT NULL DEFAULT 'Talent Acquisition',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      experience_required TEXT NOT NULL,
      required_skills TEXT NOT NULL,
      qualifications TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      current_title TEXT NOT NULL DEFAULT '',
      total_experience_years REAL NOT NULL DEFAULT 0,
      education_summary TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS resumes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      stored_path TEXT NOT NULL DEFAULT '',
      file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx')),
      file_size INTEGER NOT NULL DEFAULT 0,
      extracted_text TEXT NOT NULL,
      uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS candidate_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      skill_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Technical',
      proficiency TEXT NOT NULL DEFAULT 'Intermediate'
    );

    CREATE TABLE IF NOT EXISTS job_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      skill_name TEXT NOT NULL,
      is_required INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS resume_analysis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resume_id INTEGER NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      extracted_json TEXT NOT NULL,
      summary TEXT NOT NULL,
      analyzed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      resume_id INTEGER NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
      overall_score INTEGER NOT NULL DEFAULT 0,
      skills_score INTEGER NOT NULL DEFAULT 0,
      experience_relevance INTEGER NOT NULL DEFAULT 0,
      education_relevance INTEGER NOT NULL DEFAULT 0,
      matching_skills_json TEXT NOT NULL DEFAULT '[]',
      missing_skills_json TEXT NOT NULL DEFAULT '[]',
      strengths_json TEXT NOT NULL DEFAULT '[]',
      improvements_json TEXT NOT NULL DEFAULT '[]',
      explainable_summary TEXT NOT NULL DEFAULT '',
      fairness_audit_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'under_review' CHECK (status IN ('under_review', 'shortlisted', 'interview', 'rejected')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hr_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      comment_text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

export function seedSampleRecruitmentData(createdByUserId: number): { seededJobs: number; seededCandidates: number } {
  const existingJobs = db.prepare('SELECT COUNT(*) as count FROM jobs').get() as { count: number };
  if (existingJobs.count > 0) {
    return { seededJobs: 0, seededCandidates: 0 };
  }

  const insertJob = db.prepare(`
    INSERT INTO jobs (title, department, experience_required, required_skills, qualifications, description, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertJobSkill = db.prepare(`
    INSERT INTO job_skills (job_id, skill_name, is_required)
    VALUES (?, ?, 1)
  `);

  const sampleJobs = [
    {
      title: 'Senior Full-Stack Engineer',
      department: 'Engineering',
      experienceRequired: '4-7 years',
      requiredSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'REST APIs', 'Docker', 'AWS'],
      qualifications: 'B.S. in Computer Science or equivalent production software engineering experience.',
      description:
        'Design and build scalable web applications, RESTful APIs, and distributed cloud services. Lead architecture reviews, mentor engineers, and collaborate with product teams to ship reliable software.',
      status: 'active',
    },
    {
      title: 'Applied NLP & ML Engineer',
      department: 'Data Science & AI',
      experienceRequired: '3-6 years',
      requiredSkills: ['Python', 'PyTorch', 'Transformers', 'NLP', 'Scikit-learn', 'SQL', 'FastAPI'],
      qualifications: 'M.S. or B.S. in Machine Learning, Computer Science, or quantitative discipline.',
      description:
        'Develop semantic search, document extraction, and text classification pipelines. Evaluate model quality rigorously, reduce inference latency, and deploy production ML microservices.',
      status: 'active',
    },
    {
      title: 'Product Operations Analyst',
      department: 'Product & Operations',
      experienceRequired: '2-4 years',
      requiredSkills: ['SQL', 'Tableau', 'Python', 'Excel', 'A/B Testing', 'Stakeholder Management'],
      qualifications: 'Bachelor degree in Business Analytics, Economics, Statistics, or related field.',
      description:
        'Partner with product managers and leadership to measure funnel conversion, automate KPI reporting, design experiments, and surface operational insights.',
      status: 'active',
    },
    {
      title: 'Cloud Infrastructure Architect',
      department: 'Platform Engineering',
      experienceRequired: '6+ years',
      requiredSkills: ['Kubernetes', 'Terraform', 'AWS', 'CI/CD', 'Linux', 'Security Compliance'],
      qualifications: 'B.S. in Computer Engineering or equivalent cloud architecture credentials.',
      description:
        'Own multi-region cloud architecture, zero-trust network hardening, infrastructure-as-code automation, and observability standards.',
      status: 'closed',
    },
  ];

  const jobIds: number[] = [];
  for (const j of sampleJobs) {
    const res = insertJob.run(
      j.title,
      j.department,
      j.experienceRequired,
      JSON.stringify(j.requiredSkills),
      j.qualifications,
      j.description,
      j.status,
      createdByUserId,
    );
    const jobId = Number(res.lastInsertRowid);
    jobIds.push(jobId);
    for (const skill of j.requiredSkills) {
      insertJobSkill.run(jobId, skill);
    }
  }

  const sampleProfiles = [
    {
      jobId: jobIds[0],
      fullName: 'Elena Vance',
      email: 'elena.vance@example.com',
      phone: '+1 (415) 555-0192',
      location: 'San Francisco, CA',
      currentTitle: 'Staff Software Engineer',
      totalExperienceYears: 6.5,
      educationSummary: 'M.S. Computer Science, University of Washington',
      fileName: 'Elena_Vance_Resume.pdf',
      fileType: 'pdf' as const,
      overallScore: 93,
      skillsScore: 95,
      experienceRelevance: 92,
      educationRelevance: 94,
      status: 'shortlisted' as const,
      matchingSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'REST APIs', 'Docker', 'AWS'],
      missingSkills: [],
      strengths: [
        '6.5 years building high-throughput TypeScript, React, and Node.js applications.',
        'Architected PostgreSQL schemas and containerized microservices on AWS ECS.',
        'Strong technical leadership mentoring 5 engineers across cross-functional squads.',
      ],
      improvementSuggestions: [
        'Include quantitative p99 latency or uptime metrics from recent cloud migrations.',
      ],
      explainableSummary:
        'Strong architectural and hands-on alignment with the Senior Full-Stack Engineer role. All core required technologies and senior ownership expectations are verified across recent roles.',
      extracted: {
        candidateName: 'Elena Vance',
        email: 'elena.vance@example.com',
        phone: '+1 (415) 555-0192',
        location: 'San Francisco, CA',
        currentTitle: 'Staff Software Engineer',
        totalExperienceYears: 6.5,
        education: [
          {
            degree: 'M.S. in Computer Science',
            institution: 'University of Washington',
            year: '2019',
            field: 'Distributed Systems',
          },
        ],
        workExperience: [
          {
            role: 'Senior Full-Stack Engineer',
            company: 'Northstar Cloud Systems',
            duration: '2022 - Present',
            highlights: [
              'Led TypeScript + React frontend modernization reducing bundle size by 38%.',
              'Designed Node.js API gateway backed by PostgreSQL and Redis.',
            ],
          },
          {
            role: 'Software Engineer',
            company: 'Harborline Analytics',
            duration: '2019 - 2022',
            highlights: [
              'Built containerized ingestion pipelines using Docker and AWS Lambda.',
            ],
          },
        ],
        technicalSkills: [
          { name: 'TypeScript', category: 'Language', proficiency: 'Expert' },
          { name: 'React', category: 'Frontend', proficiency: 'Expert' },
          { name: 'Node.js', category: 'Backend', proficiency: 'Expert' },
          { name: 'PostgreSQL', category: 'Database', proficiency: 'Advanced' },
          { name: 'Docker', category: 'DevOps', proficiency: 'Advanced' },
          { name: 'AWS', category: 'Cloud', proficiency: 'Advanced' },
        ],
        certifications: ['AWS Certified Solutions Architect - Associate'],
        projects: [
          {
            name: 'Realtime Telemetry Dashboard',
            description: 'High-density analytics portal serving 45k monthly active enterprise users.',
            technologies: ['React', 'TypeScript', 'PostgreSQL'],
          },
        ],
        languages: ['English'],
        professionalSummary:
          'Full-stack software engineer specializing in TypeScript web platforms, relational databases, and resilient cloud APIs.',
      },
    },
    {
      jobId: jobIds[0],
      fullName: 'Marcus Chen',
      email: 'marcus.chen@example.com',
      phone: '+1 (206) 555-0148',
      location: 'Seattle, WA',
      currentTitle: 'Full-Stack Developer',
      totalExperienceYears: 4.0,
      educationSummary: 'B.S. Software Engineering, UC Irvine',
      fileName: 'Marcus_Chen_CV.docx',
      fileType: 'docx' as const,
      overallScore: 81,
      skillsScore: 84,
      experienceRelevance: 79,
      educationRelevance: 85,
      status: 'interview' as const,
      matchingSkills: ['TypeScript', 'React', 'Node.js', 'REST APIs', 'Docker'],
      missingSkills: ['PostgreSQL', 'AWS'],
      strengths: [
        'Solid 4-year track record shipping React and Node.js SaaS features.',
        'Hands-on Docker containerization and automated CI integration.',
      ],
      improvementSuggestions: [
        'Demonstrate deeper experience with PostgreSQL query optimization and AWS production deployments.',
      ],
      explainableSummary:
        'Strong frontend and API fundamentals matching core JavaScript/TypeScript requirements. Slight gap in direct AWS and PostgreSQL production tuning compared to senior benchmark.',
      extracted: {
        candidateName: 'Marcus Chen',
        email: 'marcus.chen@example.com',
        phone: '+1 (206) 555-0148',
        location: 'Seattle, WA',
        currentTitle: 'Full-Stack Developer',
        totalExperienceYears: 4.0,
        education: [
          {
            degree: 'B.S. in Software Engineering',
            institution: 'University of California, Irvine',
            year: '2021',
            field: 'Software Engineering',
          },
        ],
        workExperience: [
          {
            role: 'Full-Stack Developer',
            company: 'CedarPay Financial',
            duration: '2022 - Present',
            highlights: [
              'Developed customer onboarding workflows in React and TypeScript.',
              'Maintained Express REST APIs and Docker local environments.',
            ],
          },
        ],
        technicalSkills: [
          { name: 'TypeScript', category: 'Language', proficiency: 'Advanced' },
          { name: 'React', category: 'Frontend', proficiency: 'Advanced' },
          { name: 'Node.js', category: 'Backend', proficiency: 'Advanced' },
          { name: 'MySQL', category: 'Database', proficiency: 'Intermediate' },
          { name: 'Docker', category: 'DevOps', proficiency: 'Intermediate' },
        ],
        certifications: [],
        projects: [
          {
            name: 'Invoice Reconciliation Service',
            description: 'Automated ledger matching engine for SMB accounts.',
            technologies: ['Node.js', 'MySQL', 'Docker'],
          },
        ],
        languages: ['English', 'Mandarin'],
        professionalSummary:
          'Product-focused full-stack developer experienced in TypeScript, React interfaces, and REST service delivery.',
      },
    },
    {
      jobId: jobIds[1],
      fullName: 'Priya Nair',
      email: 'priya.nair@example.com',
      phone: '+1 (617) 555-0174',
      location: 'Boston, MA',
      currentTitle: 'Machine Learning Engineer',
      totalExperienceYears: 4.5,
      educationSummary: 'M.S. Data Science, Northeastern University',
      fileName: 'Priya_Nair_NLP_Resume.pdf',
      fileType: 'pdf' as const,
      overallScore: 91,
      skillsScore: 93,
      experienceRelevance: 90,
      educationRelevance: 95,
      status: 'shortlisted' as const,
      matchingSkills: ['Python', 'PyTorch', 'Transformers', 'NLP', 'Scikit-learn', 'SQL'],
      missingSkills: ['FastAPI'],
      strengths: [
        'Built semantic document retrieval and named-entity extraction models using Hugging Face Transformers.',
        'Strong evaluation discipline with Scikit-learn benchmarking and SQL feature pipelines.',
      ],
      improvementSuggestions: [
        'Highlight production serving latency metrics or FastAPI deployment experience if applicable.',
      ],
      explainableSummary:
        'Exceptional alignment with the Applied NLP & ML Engineer opening. Direct hands-on work with PyTorch, Transformers, and semantic similarity scoring.',
      extracted: {
        candidateName: 'Priya Nair',
        email: 'priya.nair@example.com',
        phone: '+1 (617) 555-0174',
        location: 'Boston, MA',
        currentTitle: 'Machine Learning Engineer',
        totalExperienceYears: 4.5,
        education: [
          {
            degree: 'M.S. in Data Science',
            institution: 'Northeastern University',
            year: '2021',
            field: 'Natural Language Processing',
          },
        ],
        workExperience: [
          {
            role: 'Machine Learning Engineer',
            company: 'Lexicon Health AI',
            duration: '2021 - Present',
            highlights: [
              'Trained transformer-based semantic retrieval models improving recall@10 by 19%.',
              'Built automated entity extraction pipelines in Python and PyTorch.',
            ],
          },
        ],
        technicalSkills: [
          { name: 'Python', category: 'Language', proficiency: 'Expert' },
          { name: 'PyTorch', category: 'ML Framework', proficiency: 'Advanced' },
          { name: 'Transformers', category: 'NLP', proficiency: 'Expert' },
          { name: 'NLP', category: 'Domain', proficiency: 'Expert' },
          { name: 'Scikit-learn', category: 'ML Framework', proficiency: 'Advanced' },
          { name: 'SQL', category: 'Database', proficiency: 'Advanced' },
        ],
        certifications: ['DeepLearning.AI Natural Language Processing Specialization'],
        projects: [
          {
            name: 'Clinical Trial Semantic Matcher',
            description: 'Embedding-based eligibility matcher across 120k trial criteria.',
            technologies: ['Python', 'PyTorch', 'Sentence Transformers'],
          },
        ],
        languages: ['English', 'Hindi'],
        professionalSummary:
          'ML Engineer focused on production NLP, semantic similarity search, and transformer fine-tuning.',
      },
    },
    {
      jobId: jobIds[2],
      fullName: 'David Kowalski',
      email: 'david.kowalski@example.com',
      phone: '+1 (312) 555-0119',
      location: 'Chicago, IL',
      currentTitle: 'Business Intelligence Analyst',
      totalExperienceYears: 3.0,
      educationSummary: 'B.S. Economics & Analytics, University of Illinois',
      fileName: 'David_Kowalski_Resume.docx',
      fileType: 'docx' as const,
      overallScore: 76,
      skillsScore: 78,
      experienceRelevance: 75,
      educationRelevance: 82,
      status: 'under_review' as const,
      matchingSkills: ['SQL', 'Tableau', 'Excel', 'Stakeholder Management'],
      missingSkills: ['Python', 'A/B Testing'],
      strengths: [
        'Strong executive reporting in Tableau and advanced SQL funnel analysis.',
        'Clear cross-functional stakeholder alignment across finance and product.',
      ],
      improvementSuggestions: [
        'Add Python data automation scripting and controlled A/B experimentation examples.',
      ],
      explainableSummary:
        'Good analytical foundation for Product Operations Analyst. Meets SQL and BI visualization needs; Python scripting and formal experimentation remain growth areas.',
      extracted: {
        candidateName: 'David Kowalski',
        email: 'david.kowalski@example.com',
        phone: '+1 (312) 555-0119',
        location: 'Chicago, IL',
        currentTitle: 'Business Intelligence Analyst',
        totalExperienceYears: 3.0,
        education: [
          {
            degree: 'B.S. in Economics',
            institution: 'University of Illinois Urbana-Champaign',
            year: '2022',
            field: 'Econometrics',
          },
        ],
        workExperience: [
          {
            role: 'Business Intelligence Analyst',
            company: 'Lakefront Logistics',
            duration: '2022 - Present',
            highlights: [
              'Built automated Tableau executive scorecards driven by SQL data marts.',
            ],
          },
        ],
        technicalSkills: [
          { name: 'SQL', category: 'Database', proficiency: 'Advanced' },
          { name: 'Tableau', category: 'BI', proficiency: 'Expert' },
          { name: 'Excel', category: 'Analytics', proficiency: 'Expert' },
          { name: 'Stakeholder Management', category: 'Operations', proficiency: 'Advanced' },
        ],
        certifications: ['Tableau Desktop Specialist'],
        projects: [],
        languages: ['English', 'Polish'],
        professionalSummary:
          'Business intelligence analyst turning complex SQL datasets into executive operational dashboards.',
      },
    },
  ];

  const insertCandidate = db.prepare(`
    INSERT INTO candidates (full_name, email, phone, location, current_title, total_experience_years, education_summary)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertResume = db.prepare(`
    INSERT INTO resumes (candidate_id, file_name, stored_path, file_type, file_size, extracted_text, uploaded_by)
    VALUES (?, ?, '', ?, ?, ?, ?)
  `);
  const insertSkill = db.prepare(`
    INSERT INTO candidate_skills (candidate_id, skill_name, category, proficiency)
    VALUES (?, ?, ?, ?)
  `);
  const insertAnalysis = db.prepare(`
    INSERT INTO resume_analysis (resume_id, candidate_id, extracted_json, summary)
    VALUES (?, ?, ?, ?)
  `);
  const insertApplication = db.prepare(`
    INSERT INTO applications (
      candidate_id, job_id, resume_id, overall_score, skills_score,
      experience_relevance, education_relevance, matching_skills_json,
      missing_skills_json, strengths_json, improvements_json,
      explainable_summary, fairness_audit_note, status, reviewed_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of sampleProfiles) {
    const cRes = insertCandidate.run(
      p.fullName,
      p.email,
      p.phone,
      p.location,
      p.currentTitle,
      p.totalExperienceYears,
      p.educationSummary,
    );
    const candidateId = Number(cRes.lastInsertRowid);

    const textPreview = [
      `${p.fullName} — ${p.currentTitle}`,
      `${p.email} | ${p.phone} | ${p.location}`,
      '',
      'SUMMARY',
      p.extracted.professionalSummary,
      '',
      'EXPERIENCE',
      ...p.extracted.workExperience.map(
        (e) => `${e.role} at ${e.company} (${e.duration})\n- ${e.highlights.join('\n- ')}`,
      ),
      '',
      'EDUCATION',
      ...p.extracted.education.map((ed) => `${ed.degree}, ${ed.institution} (${ed.year})`),
      '',
      'SKILLS',
      p.extracted.technicalSkills.map((s) => `${s.name} (${s.proficiency})`).join(', '),
    ].join('\n');

    const rRes = insertResume.run(
      candidateId,
      p.fileName,
      p.fileType,
      Buffer.byteLength(textPreview, 'utf8'),
      textPreview,
      createdByUserId,
    );
    const resumeId = Number(rRes.lastInsertRowid);

    for (const sk of p.extracted.technicalSkills) {
      insertSkill.run(candidateId, sk.name, sk.category, sk.proficiency);
    }

    insertAnalysis.run(
      resumeId,
      candidateId,
      JSON.stringify(p.extracted),
      p.extracted.professionalSummary,
    );

    insertApplication.run(
      candidateId,
      p.jobId,
      resumeId,
      p.overallScore,
      p.skillsScore,
      p.experienceRelevance,
      p.educationRelevance,
      JSON.stringify(p.matchingSkills),
      JSON.stringify(p.missingSkills),
      JSON.stringify(p.strengths),
      JSON.stringify(p.improvementSuggestions),
      p.explainableSummary,
      'Score reflects job-relevant technical skills, experience depth, and qualifications only. Protected personal attributes are excluded; final hiring decisions remain with human HR reviewers.',
      p.status,
      createdByUserId,
    );
  }

  return { seededJobs: sampleJobs.length, seededCandidates: sampleProfiles.length };
}
