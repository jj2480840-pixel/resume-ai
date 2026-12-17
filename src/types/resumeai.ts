export type UserRole = 'admin' | 'hr';

export type JobStatus = 'active' | 'closed';

export type ApplicationStatus =
  | 'under_review'
  | 'shortlisted'
  | 'interview'
  | 'rejected';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  createdAt: string;
}

export interface Job {
  id: number;
  title: string;
  department: string;
  experienceRequired: string;
  requiredSkills: string[];
  qualifications: string;
  description: string;
  status: JobStatus;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
  applicantCount?: number;
  shortlistedCount?: number;
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
  field?: string;
}

export interface ExperienceItem {
  role: string;
  company: string;
  duration: string;
  highlights: string[];
}

export interface ProjectItem {
  name: string;
  description: string;
  technologies: string[];
}

export interface CandidateSkillItem {
  name: string;
  category: string;
  proficiency: string;
}

export interface ExtractedResumeData {
  candidateName: string;
  email: string;
  phone: string;
  location: string;
  currentTitle: string;
  totalExperienceYears: number;
  education: EducationItem[];
  workExperience: ExperienceItem[];
  technicalSkills: CandidateSkillItem[];
  certifications: string[];
  projects: ProjectItem[];
  languages: string[];
  professionalSummary: string;
}

export interface JobMatchAnalysis {
  overallScore: number;
  skillsScore: number;
  experienceRelevance: number;
  educationRelevance: number;
  matchingSkills: string[];
  missingSkills: string[];
  strengths: string[];
  improvementSuggestions: string[];
  explainableSummary: string;
  fairnessAuditNote: string;
}

export interface CandidateListItem {
  applicationId: number;
  candidateId: number;
  resumeId: number;
  jobId: number;
  jobTitle: string;
  jobDepartment: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  currentTitle: string;
  totalExperienceYears: number;
  educationSummary: string;
  overallScore: number;
  skillsScore: number;
  experienceRelevance: number;
  educationRelevance: number;
  status: ApplicationStatus;
  skills: CandidateSkillItem[];
  matchingSkills: string[];
  missingSkills: string[];
  fileName: string;
  fileType: string;
  analyzedAt: string;
  createdAt: string;
}

export interface HrComment {
  id: number;
  applicationId: number;
  userId: number;
  authorName: string;
  authorRole: UserRole;
  commentText: string;
  createdAt: string;
}

export interface CandidateDetail {
  applicationId: number;
  candidateId: number;
  resumeId: number;
  jobId: number;
  jobTitle: string;
  jobDepartment: string;
  jobRequiredSkills: string[];
  jobExperienceRequired: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  currentTitle: string;
  totalExperienceYears: number;
  educationSummary: string;
  overallScore: number;
  skillsScore: number;
  experienceRelevance: number;
  educationRelevance: number;
  matchingSkills: string[];
  missingSkills: string[];
  strengths: string[];
  improvementSuggestions: string[];
  explainableSummary: string;
  fairnessAuditNote: string;
  status: ApplicationStatus;
  fileName: string;
  fileType: 'pdf' | 'docx';
  fileSize: number;
  hasStoredFile: boolean;
  extractedText: string;
  extractedData: ExtractedResumeData;
  skills: CandidateSkillItem[];
  comments: HrComment[];
  analyzedAt: string;
  createdAt: string;
}

export interface DashboardMetrics {
  totalResumes: number;
  totalCandidates: number;
  totalJobs: number;
  activeJobs: number;
  shortlistedCount: number;
  underReviewCount: number;
  interviewCount: number;
  rejectedCount: number;
  averageMatchScore: number;
  scoreDistribution: Array<{ label: string; count: number }>;
  departmentBreakdown: Array<{ department: string; candidates: number; avgScore: number }>;
  topSkills: Array<{ skill: string; count: number }>;
  recentUploads: CandidateListItem[];
}
