import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import {
  db,
  initializeDatabase,
  seedSampleRecruitmentData,
} from './src/server/db.ts';
import {
  generateRecoveryCode,
  hashSecret,
  requireAdmin,
  requireAuth,
  signSessionToken,
  verifySecret,
  type AuthenticatedRequest,
} from './src/server/auth.ts';
import {
  detectAndValidateFileType,
  extractResumeText,
  resolveStoredResumePath,
  saveResumeBufferSecurely,
} from './src/server/extractor.ts';
import {
  extractResumeWithAI,
  matchCandidateToJobWithAI,
} from './src/server/ai.ts';
import type {
  ApplicationStatus,
  CandidateDetail,
  CandidateListItem,
  CandidateSkillItem,
  DashboardMetrics,
  ExtractedResumeData,
  HrComment,
  Job,
  JobStatus,
  UserRole,
} from './src/types/resumeai.ts';

initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '2mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB per file
    files: 10,
  },
});

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapJobRow(row: Record<string, unknown>): Job {
  return {
    id: Number(row.id),
    title: String(row.title),
    department: String(row.department),
    experienceRequired: String(row.experience_required),
    requiredSkills: parseJsonSafe<string[]>(String(row.required_skills), []),
    qualifications: String(row.qualifications),
    description: String(row.description),
    status: (row.status as JobStatus) || 'active',
    createdBy: row.created_by !== null && row.created_by !== undefined ? Number(row.created_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    applicantCount: row.applicant_count !== undefined ? Number(row.applicant_count) : undefined,
    shortlistedCount: row.shortlisted_count !== undefined ? Number(row.shortlisted_count) : undefined,
  };
}

function getSkillsByCandidateIds(candidateIds: number[]): Map<number, CandidateSkillItem[]> {
  const map = new Map<number, CandidateSkillItem[]>();
  if (candidateIds.length === 0) return map;
  const placeholders = candidateIds.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `SELECT candidate_id, skill_name, category, proficiency FROM candidate_skills WHERE candidate_id IN (${placeholders})`,
    )
    .all(...candidateIds) as Array<{
    candidate_id: number;
    skill_name: string;
    category: string;
    proficiency: string;
  }>;
  for (const r of rows) {
    const list = map.get(r.candidate_id) ?? [];
    list.push({
      name: r.skill_name,
      category: r.category,
      proficiency: r.proficiency,
    });
    map.set(r.candidate_id, list);
  }
  return map;
}

// ==================== AUTH ROUTES ====================

app.get('/api/auth/status', (_req, res) => {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  res.json({ hasUsers: row.count > 0 });
});

app.post('/api/auth/register', (req, res) => {
  try {
    const { name, email, password, department, seedSample } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      department?: string;
      seedSample?: boolean;
    };

    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanDept = (department || 'Talent Acquisition').trim();

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid work email address.' });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
    const assignedRole: UserRole = totalUsers.count === 0 ? 'admin' : 'hr';

    const passwordHash = hashSecret(password);
    const recoveryCode = generateRecoveryCode();
    const recoveryCodeHash = hashSecret(recoveryCode);

    const insertRes = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, recovery_code_hash, role, department)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(cleanName, cleanEmail, passwordHash, recoveryCodeHash, assignedRole, cleanDept);

    const userId = Number(insertRes.lastInsertRowid);

    if (totalUsers.count === 0 && seedSample !== false) {
      seedSampleRecruitmentData(userId);
    }

    const userRow = db
      .prepare('SELECT id, name, email, role, department, created_at FROM users WHERE id = ?')
      .get(userId) as {
      id: number;
      name: string;
      email: string;
      role: UserRole;
      department: string;
      created_at: string;
    };

    const token = signSessionToken({ id: userRow.id, role: userRow.role });
    res.status(201).json({
      token,
      recoveryCode,
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        role: userRow.role,
        department: userRow.department,
        createdAt: userRow.created_at,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to create account. Please try again.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const userRow = db
      .prepare('SELECT id, name, email, password_hash, role, department, created_at FROM users WHERE email = ?')
      .get(cleanEmail) as
      | {
          id: number;
          name: string;
          email: string;
          password_hash: string;
          role: UserRole;
          department: string;
          created_at: string;
        }
      | undefined;

    if (!userRow || !verifySecret(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signSessionToken({ id: userRow.id, role: userRow.role });
    res.json({
      token,
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        role: userRow.role,
        department: userRow.department,
        createdAt: userRow.created_at,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

app.post('/api/auth/forgot-password', (req, res) => {
  try {
    const { email, recoveryCode, newPassword } = req.body as {
      email?: string;
      recoveryCode?: string;
      newPassword?: string;
    };

    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanCode = (recoveryCode || '').trim().toUpperCase();

    if (!cleanEmail || !cleanCode || !newPassword) {
      res.status(400).json({ error: 'Email, recovery code, and new password are required.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    const userRow = db
      .prepare('SELECT id, recovery_code_hash FROM users WHERE email = ?')
      .get(cleanEmail) as { id: number; recovery_code_hash: string } | undefined;

    if (!userRow || !verifySecret(cleanCode, userRow.recovery_code_hash)) {
      res.status(401).json({ error: 'Invalid email or recovery code.' });
      return;
    }

    const nextRecoveryCode = generateRecoveryCode();
    db.prepare('UPDATE users SET password_hash = ?, recovery_code_hash = ? WHERE id = ?').run(
      hashSecret(newPassword),
      hashSecret(nextRecoveryCode),
      userRow.id,
    );

    res.json({
      message: 'Password updated successfully. Save your new recovery code.',
      recoveryCode: nextRecoveryCode,
    });
  } catch (err) {
    console.error('Password reset error:', err);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

// ==================== USER & TEAM MANAGEMENT ====================

app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare('SELECT id, name, email, role, department, created_at FROM users ORDER BY created_at ASC')
    .all() as Array<{
    id: number;
    name: string;
    email: string;
    role: UserRole;
    department: string;
    created_at: string;
  }>;

  res.json({
    users: rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role,
      department: r.department,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/users', requireAuth, requireAdmin, (req, res) => {
  try {
    const { name, email, password, role, department } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      department?: string;
    };

    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanRole: UserRole = role === 'admin' ? 'admin' : 'hr';
    const cleanDept = (department || 'Talent Acquisition').trim();

    if (cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Valid name and work email are required.' });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
      return;
    }

    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (exists) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }

    const recoveryCode = generateRecoveryCode();
    const info = db
      .prepare(
        'INSERT INTO users (name, email, password_hash, recovery_code_hash, role, department) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(cleanName, cleanEmail, hashSecret(password), hashSecret(recoveryCode), cleanRole, cleanDept);

    const created = db
      .prepare('SELECT id, name, email, role, department, created_at FROM users WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as {
      id: number;
      name: string;
      email: string;
      role: UserRole;
      department: string;
      created_at: string;
    };

    res.status(201).json({
      user: {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        department: created.department,
        createdAt: created.created_at,
      },
      recoveryCode,
    });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Failed to create team member.' });
  }
});

app.patch('/api/users/:id/role', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  const { role } = req.body as { role?: UserRole };
  if (!Number.isInteger(targetId) || (role !== 'admin' && role !== 'hr')) {
    res.status(400).json({ error: 'Invalid user ID or role.' });
    return;
  }

  if (targetId === req.authUser?.id && role !== 'admin') {
    const adminCount = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get() as {
      count: number;
    };
    if (adminCount.count <= 1) {
      res.status(400).json({ error: 'At least one Administrator account must remain active.' });
      return;
    }
  }

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
  res.json({ ok: true });
});

app.delete('/api/users/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId)) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (targetId === req.authUser?.id) {
    res.status(400).json({ error: 'You cannot delete your own active session account.' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  res.json({ ok: true });
});

// ==================== DASHBOARD & SAMPLE SEED ====================

app.post('/api/workspace/seed-sample', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = seedSampleRecruitmentData(req.authUser!.id);
    res.json(result);
  } catch (err) {
    console.error('Seed error:', err);
    res.status(500).json({ error: 'Failed to load sample recruitment records.' });
  }
});

app.get('/api/dashboard', requireAuth, (_req, res) => {
  try {
    const totalResumes = (db.prepare('SELECT COUNT(*) as c FROM resumes').get() as { c: number }).c;
    const totalCandidates = (db.prepare('SELECT COUNT(*) as c FROM candidates').get() as { c: number }).c;
    const totalJobs = (db.prepare('SELECT COUNT(*) as c FROM jobs').get() as { c: number }).c;
    const activeJobs = (
      db.prepare("SELECT COUNT(*) as c FROM jobs WHERE status = 'active'").get() as { c: number }
    ).c;

    const statusRows = db
      .prepare('SELECT status, COUNT(*) as count FROM applications GROUP BY status')
      .all() as Array<{ status: ApplicationStatus; count: number }>;

    const statusCounts: Record<ApplicationStatus, number> = {
      under_review: 0,
      shortlisted: 0,
      interview: 0,
      rejected: 0,
    };
    for (const r of statusRows) {
      statusCounts[r.status] = r.count;
    }

    const avgRow = db
      .prepare('SELECT AVG(overall_score) as avgScore FROM applications')
      .get() as { avgScore: number | null };
    const averageMatchScore = avgRow.avgScore ? Math.round(avgRow.avgScore) : 0;

    const allScores = db
      .prepare('SELECT overall_score FROM applications')
      .all() as Array<{ overall_score: number }>;

    const buckets = [
      { label: '90-100%', min: 90, max: 100, count: 0 },
      { label: '75-89%', min: 75, max: 89, count: 0 },
      { label: '60-74%', min: 60, max: 74, count: 0 },
      { label: '<60%', min: 0, max: 59, count: 0 },
    ];
    for (const row of allScores) {
      const b = buckets.find((x) => row.overall_score >= x.min && row.overall_score <= x.max);
      if (b) b.count += 1;
    }

    const deptRows = db
      .prepare(`
        SELECT j.department as department, COUNT(a.id) as candidates, COALESCE(ROUND(AVG(a.overall_score)), 0) as avgScore
        FROM jobs j
        LEFT JOIN applications a ON a.job_id = j.id
        GROUP BY j.department
        ORDER BY candidates DESC, avgScore DESC
      `)
      .all() as Array<{ department: string; candidates: number; avgScore: number }>;

    const topSkills = db
      .prepare(`
        SELECT skill_name as skill, COUNT(*) as count
        FROM candidate_skills
        GROUP BY LOWER(skill_name)
        ORDER BY count DESC, skill ASC
        LIMIT 8
      `)
      .all() as Array<{ skill: string; count: number }>;

    const recentRows = db
      .prepare(`
        SELECT
          a.id as applicationId,
          c.id as candidateId,
          r.id as resumeId,
          j.id as jobId,
          j.title as jobTitle,
          j.department as jobDepartment,
          c.full_name as fullName,
          c.email as email,
          c.phone as phone,
          c.location as location,
          c.current_title as currentTitle,
          c.total_experience_years as totalExperienceYears,
          c.education_summary as educationSummary,
          a.overall_score as overallScore,
          a.skills_score as skillsScore,
          a.experience_relevance as experienceRelevance,
          a.education_relevance as educationRelevance,
          a.status as status,
          a.matching_skills_json as matchingSkillsJson,
          a.missing_skills_json as missingSkillsJson,
          r.file_name as fileName,
          r.file_type as fileType,
          ra.analyzed_at as analyzedAt,
          a.created_at as createdAt
        FROM applications a
        JOIN candidates c ON c.id = a.candidate_id
        JOIN resumes r ON r.id = a.resume_id
        JOIN jobs j ON j.id = a.job_id
        LEFT JOIN resume_analysis ra ON ra.resume_id = r.id
        ORDER BY a.created_at DESC, a.id DESC
        LIMIT 6
      `)
      .all() as Array<Record<string, unknown>>;

    const candidateIds = recentRows.map((r) => Number(r.candidateId));
    const skillsMap = getSkillsByCandidateIds(candidateIds);

    const recentUploads: CandidateListItem[] = recentRows.map((r) => ({
      applicationId: Number(r.applicationId),
      candidateId: Number(r.candidateId),
      resumeId: Number(r.resumeId),
      jobId: Number(r.jobId),
      jobTitle: String(r.jobTitle),
      jobDepartment: String(r.jobDepartment),
      fullName: String(r.fullName),
      email: String(r.email),
      phone: String(r.phone),
      location: String(r.location),
      currentTitle: String(r.currentTitle),
      totalExperienceYears: Number(r.totalExperienceYears),
      educationSummary: String(r.educationSummary),
      overallScore: Number(r.overallScore),
      skillsScore: Number(r.skillsScore),
      experienceRelevance: Number(r.experienceRelevance),
      educationRelevance: Number(r.educationRelevance),
      status: r.status as ApplicationStatus,
      skills: skillsMap.get(Number(r.candidateId)) ?? [],
      matchingSkills: parseJsonSafe<string[]>(String(r.matchingSkillsJson), []),
      missingSkills: parseJsonSafe<string[]>(String(r.missingSkillsJson), []),
      fileName: String(r.fileName),
      fileType: String(r.fileType),
      analyzedAt: String(r.analyzedAt || r.createdAt),
      createdAt: String(r.createdAt),
    }));

    const metrics: DashboardMetrics = {
      totalResumes,
      totalCandidates,
      totalJobs,
      activeJobs,
      shortlistedCount: statusCounts.shortlisted,
      underReviewCount: statusCounts.under_review,
      interviewCount: statusCounts.interview,
      rejectedCount: statusCounts.rejected,
      averageMatchScore,
      scoreDistribution: buckets.map((b) => ({ label: b.label, count: b.count })),
      departmentBreakdown: deptRows,
      topSkills,
      recentUploads,
    };

    res.json(metrics);
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to load dashboard metrics.' });
  }
});

// ==================== JOB MANAGEMENT ====================

app.get('/api/jobs', requireAuth, (req, res) => {
  try {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const rows = db
      .prepare(`
        SELECT
          j.*,
          COUNT(a.id) as applicant_count,
          SUM(CASE WHEN a.status = 'shortlisted' THEN 1 ELSE 0 END) as shortlisted_count
        FROM jobs j
        LEFT JOIN applications a ON a.job_id = j.id
        GROUP BY j.id
        ORDER BY j.status ASC, j.created_at DESC, j.id DESC
      `)
      .all() as Array<Record<string, unknown>>;

    let jobs = rows.map(mapJobRow);
    if (statusFilter === 'active' || statusFilter === 'closed') {
      jobs = jobs.filter((j) => j.status === statusFilter);
    }
    if (q) {
      jobs = jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.department.toLowerCase().includes(q) ||
          j.requiredSkills.some((s) => s.toLowerCase().includes(q)),
      );
    }

    res.json({ jobs });
  } catch (err) {
    console.error('Get jobs error:', err);
    res.status(500).json({ error: 'Failed to fetch job openings.' });
  }
});

app.post('/api/jobs', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const {
      title,
      department,
      experienceRequired,
      requiredSkills,
      qualifications,
      description,
      status,
    } = req.body as {
      title?: string;
      department?: string;
      experienceRequired?: string;
      requiredSkills?: string[] | string;
      qualifications?: string;
      description?: string;
      status?: JobStatus;
    };

    const cleanTitle = (title || '').trim();
    const cleanDept = (department || '').trim();
    const cleanExp = (experienceRequired || '').trim();
    const cleanQual = (qualifications || '').trim();
    const cleanDesc = (description || '').trim();
    const cleanStatus: JobStatus = status === 'closed' ? 'closed' : 'active';

    const skillsList = Array.isArray(requiredSkills)
      ? requiredSkills.map((s) => s.trim()).filter(Boolean)
      : String(requiredSkills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!cleanTitle || !cleanDept || !cleanExp || skillsList.length === 0 || !cleanDesc) {
      res.status(400).json({
        error: 'Title, department, experience required, at least one skill, and description are required.',
      });
      return;
    }

    const result = db
      .prepare(`
        INSERT INTO jobs (title, department, experience_required, required_skills, qualifications, description, status, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        cleanTitle,
        cleanDept,
        cleanExp,
        JSON.stringify(skillsList),
        cleanQual,
        cleanDesc,
        cleanStatus,
        req.authUser!.id,
      );

    const jobId = Number(result.lastInsertRowid);
    const insertSkill = db.prepare('INSERT INTO job_skills (job_id, skill_name, is_required) VALUES (?, ?, 1)');
    for (const sk of skillsList) {
      insertSkill.run(jobId, sk);
    }

    const created = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as Record<string, unknown>;
    res.status(201).json({ job: mapJobRow({ ...created, applicant_count: 0, shortlisted_count: 0 }) });
  } catch (err) {
    console.error('Create job error:', err);
    res.status(500).json({ error: 'Failed to create job opening.' });
  }
});

app.put('/api/jobs/:id', requireAuth, (req, res) => {
  try {
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM jobs WHERE id = ?').get(jobId);
    if (!existing) {
      res.status(404).json({ error: 'Job opening not found.' });
      return;
    }

    const {
      title,
      department,
      experienceRequired,
      requiredSkills,
      qualifications,
      description,
      status,
    } = req.body as {
      title?: string;
      department?: string;
      experienceRequired?: string;
      requiredSkills?: string[] | string;
      qualifications?: string;
      description?: string;
      status?: JobStatus;
    };

    const cleanTitle = (title || '').trim();
    const cleanDept = (department || '').trim();
    const cleanExp = (experienceRequired || '').trim();
    const cleanQual = (qualifications || '').trim();
    const cleanDesc = (description || '').trim();
    const cleanStatus: JobStatus = status === 'closed' ? 'closed' : 'active';

    const skillsList = Array.isArray(requiredSkills)
      ? requiredSkills.map((s) => s.trim()).filter(Boolean)
      : String(requiredSkills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!cleanTitle || !cleanDept || !cleanExp || skillsList.length === 0 || !cleanDesc) {
      res.status(400).json({
        error: 'Title, department, experience required, required skills, and description are required.',
      });
      return;
    }

    db.prepare(`
      UPDATE jobs
      SET title = ?, department = ?, experience_required = ?, required_skills = ?,
          qualifications = ?, description = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      cleanTitle,
      cleanDept,
      cleanExp,
      JSON.stringify(skillsList),
      cleanQual,
      cleanDesc,
      cleanStatus,
      jobId,
    );

    db.prepare('DELETE FROM job_skills WHERE job_id = ?').run(jobId);
    const insertSkill = db.prepare('INSERT INTO job_skills (job_id, skill_name, is_required) VALUES (?, ?, 1)');
    for (const sk of skillsList) {
      insertSkill.run(jobId, sk);
    }

    const updated = db
      .prepare(`
        SELECT j.*, COUNT(a.id) as applicant_count,
          SUM(CASE WHEN a.status = 'shortlisted' THEN 1 ELSE 0 END) as shortlisted_count
        FROM jobs j LEFT JOIN applications a ON a.job_id = j.id
        WHERE j.id = ?
        GROUP BY j.id
      `)
      .get(jobId) as Record<string, unknown>;

    res.json({ job: mapJobRow(updated) });
  } catch (err) {
    console.error('Update job error:', err);
    res.status(500).json({ error: 'Failed to update job opening.' });
  }
});

app.delete('/api/jobs/:id', requireAuth, (req, res) => {
  try {
    const jobId = Number(req.params.id);
    if (!Number.isInteger(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }
    const info = db.prepare('DELETE FROM jobs WHERE id = ?').run(jobId);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Job opening not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete job error:', err);
    res.status(500).json({ error: 'Failed to delete job opening.' });
  }
});

// ==================== RESUME UPLOAD & AI ANALYSIS ====================

app.post(
  '/api/resumes/upload',
  requireAuth,
  (req, res, next) => {
    upload.array('files', 10)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'File upload error.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    try {
      const jobId = Number(req.body.jobId);
      if (!Number.isInteger(jobId)) {
        res.status(400).json({ error: 'Please select a valid target job opening.' });
        return;
      }

      const jobRow = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId) as
        | Record<string, unknown>
        | undefined;
      if (!jobRow) {
        res.status(404).json({ error: 'Selected job opening was not found.' });
        return;
      }
      const job = mapJobRow(jobRow);

      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        res.status(400).json({ error: 'Please attach at least one PDF or DOCX resume.' });
        return;
      }

      const succeeded: Array<{
        applicationId: number;
        candidateName: string;
        fileName: string;
        overallScore: number;
      }> = [];
      const failed: Array<{ fileName: string; error: string }> = [];

      for (const file of files) {
        try {
          const fileType = detectAndValidateFileType(
            file.originalname,
            file.mimetype,
            file.buffer,
          );
          const rawText = await extractResumeText(file.buffer, fileType);
          const { extracted, resolvedText } = await extractResumeWithAI(
            rawText,
            file.buffer,
            fileType,
          );
          const match = await matchCandidateToJobWithAI(extracted, resolvedText, job);
          const storedFilename = saveResumeBufferSecurely(file.buffer, fileType);

          const educationSummary =
            extracted.education.length > 0
              ? `${extracted.education[0].degree}${extracted.education[0].institution ? `, ${extracted.education[0].institution}` : ''}`
              : 'Not specified';

          const candInfo = db
            .prepare(`
              INSERT INTO candidates (full_name, email, phone, location, current_title, total_experience_years, education_summary)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              extracted.candidateName || path.parse(file.originalname).name,
              extracted.email || '',
              extracted.phone || '',
              extracted.location || '',
              extracted.currentTitle || 'Candidate',
              Number(extracted.totalExperienceYears) || 0,
              educationSummary,
            );
          const candidateId = Number(candInfo.lastInsertRowid);

          const resumeInfo = db
            .prepare(`
              INSERT INTO resumes (candidate_id, file_name, stored_path, file_type, file_size, extracted_text, uploaded_by)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              candidateId,
              file.originalname,
              storedFilename,
              fileType,
              file.size,
              resolvedText,
              req.authUser!.id,
            );
          const resumeId = Number(resumeInfo.lastInsertRowid);

          const insertSkill = db.prepare(
            'INSERT INTO candidate_skills (candidate_id, skill_name, category, proficiency) VALUES (?, ?, ?, ?)',
          );
          for (const sk of extracted.technicalSkills) {
            if (sk.name?.trim()) {
              insertSkill.run(
                candidateId,
                sk.name.trim(),
                sk.category?.trim() || 'Technical',
                sk.proficiency?.trim() || 'Intermediate',
              );
            }
          }

          db.prepare(
            'INSERT INTO resume_analysis (resume_id, candidate_id, extracted_json, summary) VALUES (?, ?, ?, ?)',
          ).run(resumeId, candidateId, JSON.stringify(extracted), extracted.professionalSummary || '');

          const appInfo = db
            .prepare(`
              INSERT INTO applications (
                candidate_id, job_id, resume_id, overall_score, skills_score,
                experience_relevance, education_relevance, matching_skills_json,
                missing_skills_json, strengths_json, improvements_json,
                explainable_summary, fairness_audit_note, status, reviewed_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'under_review', ?)
            `)
            .run(
              candidateId,
              job.id,
              resumeId,
              match.overallScore,
              match.skillsScore,
              match.experienceRelevance,
              match.educationRelevance,
              JSON.stringify(match.matchingSkills),
              JSON.stringify(match.missingSkills),
              JSON.stringify(match.strengths),
              JSON.stringify(match.improvementSuggestions),
              match.explainableSummary,
              match.fairnessAuditNote,
              req.authUser!.id,
            );

          succeeded.push({
            applicationId: Number(appInfo.lastInsertRowid),
            candidateName: extracted.candidateName || file.originalname,
            fileName: file.originalname,
            overallScore: match.overallScore,
          });
        } catch (fileErr) {
          console.error(`Failed processing file ${file.originalname}:`, fileErr);
          failed.push({
            fileName: file.originalname,
            error: fileErr instanceof Error ? fileErr.message : 'Analysis failed for this file.',
          });
        }
      }

      if (succeeded.length === 0 && failed.length > 0) {
        res.status(422).json({
          error: failed[0].error,
          succeeded,
          failed,
        });
        return;
      }

      res.status(201).json({ succeeded, failed });
    } catch (err) {
      console.error('Upload route error:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process uploaded resumes.',
      });
    }
  },
);

app.post('/api/applications/:id/reanalyze', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const applicationId = Number(req.params.id);
    const targetJobId = req.body?.jobId ? Number(req.body.jobId) : null;

    if (!Number.isInteger(applicationId)) {
      res.status(400).json({ error: 'Invalid application ID.' });
      return;
    }

    const row = db
      .prepare(`
        SELECT a.id, a.job_id, a.resume_id, r.extracted_text, ra.extracted_json
        FROM applications a
        JOIN resumes r ON r.id = a.resume_id
        JOIN resume_analysis ra ON ra.resume_id = r.id
        WHERE a.id = ?
      `)
      .get(applicationId) as
      | {
          id: number;
          job_id: number;
          resume_id: number;
          extracted_text: string;
          extracted_json: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }

    const jobIdToUse = targetJobId && Number.isInteger(targetJobId) ? targetJobId : row.job_id;
    const jobRow = db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobIdToUse) as
      | Record<string, unknown>
      | undefined;
    if (!jobRow) {
      res.status(404).json({ error: 'Target job opening not found.' });
      return;
    }

    const job = mapJobRow(jobRow);
    const extracted = JSON.parse(row.extracted_json) as ExtractedResumeData;
    const match = await matchCandidateToJobWithAI(extracted, row.extracted_text, job);

    db.prepare(`
      UPDATE applications
      SET job_id = ?, overall_score = ?, skills_score = ?, experience_relevance = ?,
          education_relevance = ?, matching_skills_json = ?, missing_skills_json = ?,
          strengths_json = ?, improvements_json = ?, explainable_summary = ?,
          fairness_audit_note = ?, reviewed_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      job.id,
      match.overallScore,
      match.skillsScore,
      match.experienceRelevance,
      match.educationRelevance,
      JSON.stringify(match.matchingSkills),
      JSON.stringify(match.missingSkills),
      JSON.stringify(match.strengths),
      JSON.stringify(match.improvementSuggestions),
      match.explainableSummary,
      match.fairnessAuditNote,
      req.authUser!.id,
      applicationId,
    );

    res.json({ ok: true, match });
  } catch (err) {
    console.error('Reanalyze error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to re-evaluate candidate against job.',
    });
  }
});

app.get('/api/resumes/:id/file', requireAuth, (req, res) => {
  const resumeId = Number(req.params.id);
  if (!Number.isInteger(resumeId)) {
    res.status(400).json({ error: 'Invalid resume ID.' });
    return;
  }

  const row = db
    .prepare('SELECT file_name, stored_path, file_type FROM resumes WHERE id = ?')
    .get(resumeId) as { file_name: string; stored_path: string; file_type: 'pdf' | 'docx' } | undefined;

  if (!row || !row.stored_path) {
    res.status(404).json({ error: 'Original uploaded file is not available for this record.' });
    return;
  }

  const resolved = resolveStoredResumePath(row.stored_path);
  if (!resolved) {
    res.status(404).json({ error: 'Resume file could not be located.' });
    return;
  }

  const mime =
    row.file_type === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const safeDownloadName = row.file_name.replace(/[^\w.\- ]+/g, '_');
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';

  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeDownloadName}"`);
  fs.createReadStream(resolved).pipe(res);
});

// ==================== CANDIDATES, RANKING & DETAILS ====================

app.get('/api/candidates', requireAuth, (req, res) => {
  try {
    const jobIdParam = req.query.jobId ? Number(req.query.jobId) : null;
    const statusParam = typeof req.query.status === 'string' ? req.query.status : 'all';
    const minScoreParam = req.query.minScore ? Number(req.query.minScore) : 0;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'score_desc';

    let orderClause = 'a.overall_score DESC, a.skills_score DESC, a.id DESC';
    if (sortBy === 'score_asc') orderClause = 'a.overall_score ASC, a.id DESC';
    if (sortBy === 'recent') orderClause = 'a.created_at DESC, a.id DESC';
    if (sortBy === 'experience_desc') orderClause = 'c.total_experience_years DESC, a.overall_score DESC';

    const rows = db
      .prepare(`
        SELECT
          a.id as applicationId,
          c.id as candidateId,
          r.id as resumeId,
          j.id as jobId,
          j.title as jobTitle,
          j.department as jobDepartment,
          c.full_name as fullName,
          c.email as email,
          c.phone as phone,
          c.location as location,
          c.current_title as currentTitle,
          c.total_experience_years as totalExperienceYears,
          c.education_summary as educationSummary,
          a.overall_score as overallScore,
          a.skills_score as skillsScore,
          a.experience_relevance as experienceRelevance,
          a.education_relevance as educationRelevance,
          a.status as status,
          a.matching_skills_json as matchingSkillsJson,
          a.missing_skills_json as missingSkillsJson,
          r.file_name as fileName,
          r.file_type as fileType,
          ra.analyzed_at as analyzedAt,
          a.created_at as createdAt
        FROM applications a
        JOIN candidates c ON c.id = a.candidate_id
        JOIN resumes r ON r.id = a.resume_id
        JOIN jobs j ON j.id = a.job_id
        LEFT JOIN resume_analysis ra ON ra.resume_id = r.id
        ORDER BY ${orderClause}
      `)
      .all() as Array<Record<string, unknown>>;

    const candidateIds = rows.map((r) => Number(r.candidateId));
    const skillsMap = getSkillsByCandidateIds(candidateIds);

    let items: CandidateListItem[] = rows.map((r) => ({
      applicationId: Number(r.applicationId),
      candidateId: Number(r.candidateId),
      resumeId: Number(r.resumeId),
      jobId: Number(r.jobId),
      jobTitle: String(r.jobTitle),
      jobDepartment: String(r.jobDepartment),
      fullName: String(r.fullName),
      email: String(r.email),
      phone: String(r.phone),
      location: String(r.location),
      currentTitle: String(r.currentTitle),
      totalExperienceYears: Number(r.totalExperienceYears),
      educationSummary: String(r.educationSummary),
      overallScore: Number(r.overallScore),
      skillsScore: Number(r.skillsScore),
      experienceRelevance: Number(r.experienceRelevance),
      educationRelevance: Number(r.educationRelevance),
      status: r.status as ApplicationStatus,
      skills: skillsMap.get(Number(r.candidateId)) ?? [],
      matchingSkills: parseJsonSafe<string[]>(String(r.matchingSkillsJson), []),
      missingSkills: parseJsonSafe<string[]>(String(r.missingSkillsJson), []),
      fileName: String(r.fileName),
      fileType: String(r.fileType),
      analyzedAt: String(r.analyzedAt || r.createdAt),
      createdAt: String(r.createdAt),
    }));

    if (jobIdParam && Number.isInteger(jobIdParam)) {
      items = items.filter((item) => item.jobId === jobIdParam);
    }
    if (
      statusParam === 'under_review' ||
      statusParam === 'shortlisted' ||
      statusParam === 'interview' ||
      statusParam === 'rejected'
    ) {
      items = items.filter((item) => item.status === statusParam);
    }
    if (minScoreParam > 0) {
      items = items.filter((item) => item.overallScore >= minScoreParam);
    }
    if (q) {
      items = items.filter(
        (item) =>
          item.fullName.toLowerCase().includes(q) ||
          item.email.toLowerCase().includes(q) ||
          item.currentTitle.toLowerCase().includes(q) ||
          item.jobTitle.toLowerCase().includes(q) ||
          item.skills.some((s) => s.name.toLowerCase().includes(q)),
      );
    }

    res.json({ candidates: items });
  } catch (err) {
    console.error('List candidates error:', err);
    res.status(500).json({ error: 'Failed to load candidates.' });
  }
});

app.get('/api/candidates/:applicationId', requireAuth, (req, res) => {
  try {
    const applicationId = Number(req.params.applicationId);
    if (!Number.isInteger(applicationId)) {
      res.status(400).json({ error: 'Invalid candidate application ID.' });
      return;
    }

    const row = db
      .prepare(`
        SELECT
          a.id as applicationId,
          c.id as candidateId,
          r.id as resumeId,
          j.id as jobId,
          j.title as jobTitle,
          j.department as jobDepartment,
          j.required_skills as jobRequiredSkills,
          j.experience_required as jobExperienceRequired,
          c.full_name as fullName,
          c.email as email,
          c.phone as phone,
          c.location as location,
          c.current_title as currentTitle,
          c.total_experience_years as totalExperienceYears,
          c.education_summary as educationSummary,
          a.overall_score as overallScore,
          a.skills_score as skillsScore,
          a.experience_relevance as experienceRelevance,
          a.education_relevance as educationRelevance,
          a.matching_skills_json as matchingSkillsJson,
          a.missing_skills_json as missingSkillsJson,
          a.strengths_json as strengthsJson,
          a.improvements_json as improvementsJson,
          a.explainable_summary as explainableSummary,
          a.fairness_audit_note as fairnessAuditNote,
          a.status as status,
          r.file_name as fileName,
          r.file_type as fileType,
          r.file_size as fileSize,
          r.stored_path as storedPath,
          r.extracted_text as extractedText,
          ra.extracted_json as extractedJson,
          ra.analyzed_at as analyzedAt,
          a.created_at as createdAt
        FROM applications a
        JOIN candidates c ON c.id = a.candidate_id
        JOIN resumes r ON r.id = a.resume_id
        JOIN jobs j ON j.id = a.job_id
        LEFT JOIN resume_analysis ra ON ra.resume_id = r.id
        WHERE a.id = ?
      `)
      .get(applicationId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Candidate profile not found.' });
      return;
    }

    const candidateId = Number(row.candidateId);
    const skillsMap = getSkillsByCandidateIds([candidateId]);

    const commentsRows = db
      .prepare(`
        SELECT hc.id, hc.application_id, hc.user_id, u.name as author_name, u.role as author_role, hc.comment_text, hc.created_at
        FROM hr_comments hc
        JOIN users u ON u.id = hc.user_id
        WHERE hc.application_id = ?
        ORDER BY hc.created_at DESC, hc.id DESC
      `)
      .all(applicationId) as Array<{
      id: number;
      application_id: number;
      user_id: number;
      author_name: string;
      author_role: UserRole;
      comment_text: string;
      created_at: string;
    }>;

    const comments: HrComment[] = commentsRows.map((c) => ({
      id: c.id,
      applicationId: c.application_id,
      userId: c.user_id,
      authorName: c.author_name,
      authorRole: c.author_role,
      commentText: c.comment_text,
      createdAt: c.created_at,
    }));

    const fallbackExtracted: ExtractedResumeData = {
      candidateName: String(row.fullName),
      email: String(row.email),
      phone: String(row.phone),
      location: String(row.location),
      currentTitle: String(row.currentTitle),
      totalExperienceYears: Number(row.totalExperienceYears),
      education: [],
      workExperience: [],
      technicalSkills: skillsMap.get(candidateId) ?? [],
      certifications: [],
      projects: [],
      languages: [],
      professionalSummary: '',
    };

    const storedPath = String(row.storedPath || '');
    const hasStoredFile = Boolean(storedPath && resolveStoredResumePath(storedPath));

    const detail: CandidateDetail = {
      applicationId: Number(row.applicationId),
      candidateId,
      resumeId: Number(row.resumeId),
      jobId: Number(row.jobId),
      jobTitle: String(row.jobTitle),
      jobDepartment: String(row.jobDepartment),
      jobRequiredSkills: parseJsonSafe<string[]>(String(row.jobRequiredSkills), []),
      jobExperienceRequired: String(row.jobExperienceRequired),
      fullName: String(row.fullName),
      email: String(row.email),
      phone: String(row.phone),
      location: String(row.location),
      currentTitle: String(row.currentTitle),
      totalExperienceYears: Number(row.totalExperienceYears),
      educationSummary: String(row.educationSummary),
      overallScore: Number(row.overallScore),
      skillsScore: Number(row.skillsScore),
      experienceRelevance: Number(row.experienceRelevance),
      educationRelevance: Number(row.educationRelevance),
      matchingSkills: parseJsonSafe<string[]>(String(row.matchingSkillsJson), []),
      missingSkills: parseJsonSafe<string[]>(String(row.missingSkillsJson), []),
      strengths: parseJsonSafe<string[]>(String(row.strengthsJson), []),
      improvementSuggestions: parseJsonSafe<string[]>(String(row.improvementsJson), []),
      explainableSummary: String(row.explainableSummary),
      fairnessAuditNote: String(row.fairnessAuditNote),
      status: row.status as ApplicationStatus,
      fileName: String(row.fileName),
      fileType: (row.fileType as 'pdf' | 'docx') || 'pdf',
      fileSize: Number(row.fileSize || 0),
      hasStoredFile,
      extractedText: String(row.extractedText),
      extractedData: parseJsonSafe<ExtractedResumeData>(
        String(row.extractedJson),
        fallbackExtracted,
      ),
      skills: skillsMap.get(candidateId) ?? [],
      comments,
      analyzedAt: String(row.analyzedAt || row.createdAt),
      createdAt: String(row.createdAt),
    };

    res.json({ candidate: detail });
  } catch (err) {
    console.error('Candidate detail error:', err);
    res.status(500).json({ error: 'Failed to load candidate profile.' });
  }
});

app.patch('/api/applications/:id/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const applicationId = Number(req.params.id);
  const { status } = req.body as { status?: ApplicationStatus };

  const allowed: ApplicationStatus[] = ['under_review', 'shortlisted', 'interview', 'rejected'];
  if (!Number.isInteger(applicationId) || !status || !allowed.includes(status)) {
    res.status(400).json({ error: 'Invalid application ID or status.' });
    return;
  }

  const info = db
    .prepare(
      "UPDATE applications SET status = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .run(status, req.authUser!.id, applicationId);

  if (info.changes === 0) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  res.json({ ok: true, status });
});

app.post('/api/applications/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const applicationId = Number(req.params.id);
  const text = String(req.body?.commentText || '').trim();
  if (!Number.isInteger(applicationId) || text.length === 0) {
    res.status(400).json({ error: 'Comment text cannot be empty.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM applications WHERE id = ?').get(applicationId);
  if (!exists) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const info = db
    .prepare('INSERT INTO hr_comments (application_id, user_id, comment_text) VALUES (?, ?, ?)')
    .run(applicationId, req.authUser!.id, text);

  const created = db
    .prepare(`
      SELECT hc.id, hc.application_id, hc.user_id, u.name as author_name, u.role as author_role, hc.comment_text, hc.created_at
      FROM hr_comments hc
      JOIN users u ON u.id = hc.user_id
      WHERE hc.id = ?
    `)
    .get(Number(info.lastInsertRowid)) as {
    id: number;
    application_id: number;
    user_id: number;
    author_name: string;
    author_role: UserRole;
    comment_text: string;
    created_at: string;
  };

  res.status(201).json({
    comment: {
      id: created.id,
      applicationId: created.application_id,
      userId: created.user_id,
      authorName: created.author_name,
      authorRole: created.author_role,
      commentText: created.comment_text,
      createdAt: created.created_at,
    },
  });
});

app.delete('/api/applications/:id', requireAuth, (req, res) => {
  const applicationId = Number(req.params.id);
  if (!Number.isInteger(applicationId)) {
    res.status(400).json({ error: 'Invalid application ID.' });
    return;
  }

  const appRow = db
    .prepare('SELECT candidate_id, resume_id FROM applications WHERE id = ?')
    .get(applicationId) as { candidate_id: number; resume_id: number } | undefined;

  if (!appRow) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }

  const resumeRow = db
    .prepare('SELECT stored_path FROM resumes WHERE id = ?')
    .get(appRow.resume_id) as { stored_path: string } | undefined;

  db.prepare('DELETE FROM applications WHERE id = ?').run(applicationId);

  const remaining = db
    .prepare('SELECT COUNT(*) as c FROM applications WHERE candidate_id = ?')
    .get(appRow.candidate_id) as { c: number };

  if (remaining.c === 0) {
    if (resumeRow?.stored_path) {
      const resolved = resolveStoredResumePath(resumeRow.stored_path);
      if (resolved && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    db.prepare('DELETE FROM candidates WHERE id = ?').run(appRow.candidate_id);
  }

  res.json({ ok: true });
});

// ==================== VITE / STATIC SERVING ====================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ResumeAI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
