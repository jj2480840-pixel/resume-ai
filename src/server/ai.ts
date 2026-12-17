import { GoogleGenAI } from '@google/genai';
import type {
  ExtractedResumeData,
  Job,
  JobMatchAnalysis,
} from '../types/resumeai.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets to run AI resume analysis.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    candidateName: { type: 'string' },
    email: { type: 'string' },
    phone: { type: 'string' },
    location: { type: 'string' },
    currentTitle: { type: 'string' },
    totalExperienceYears: { type: 'number' },
    education: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          degree: { type: 'string' },
          institution: { type: 'string' },
          year: { type: 'string' },
          field: { type: 'string' },
        },
        required: ['degree', 'institution', 'year'],
      },
    },
    workExperience: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          role: { type: 'string' },
          company: { type: 'string' },
          duration: { type: 'string' },
          highlights: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['role', 'company', 'duration', 'highlights'],
      },
    },
    technicalSkills: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          category: { type: 'string' },
          proficiency: { type: 'string' },
        },
        required: ['name', 'category', 'proficiency'],
      },
    },
    certifications: {
      type: 'array',
      items: { type: 'string' },
    },
    projects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          technologies: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['name', 'description', 'technologies'],
      },
    },
    languages: {
      type: 'array',
      items: { type: 'string' },
    },
    professionalSummary: { type: 'string' },
  },
  required: [
    'candidateName',
    'email',
    'phone',
    'location',
    'currentTitle',
    'totalExperienceYears',
    'education',
    'workExperience',
    'technicalSkills',
    'certifications',
    'projects',
    'languages',
    'professionalSummary',
  ],
};

const MATCH_SCHEMA = {
  type: 'object',
  properties: {
    overallScore: { type: 'integer' },
    skillsScore: { type: 'integer' },
    experienceRelevance: { type: 'integer' },
    educationRelevance: { type: 'integer' },
    matchingSkills: {
      type: 'array',
      items: { type: 'string' },
    },
    missingSkills: {
      type: 'array',
      items: { type: 'string' },
    },
    strengths: {
      type: 'array',
      items: { type: 'string' },
    },
    improvementSuggestions: {
      type: 'array',
      items: { type: 'string' },
    },
    explainableSummary: { type: 'string' },
    fairnessAuditNote: { type: 'string' },
  },
  required: [
    'overallScore',
    'skillsScore',
    'experienceRelevance',
    'educationRelevance',
    'matchingSkills',
    'missingSkills',
    'strengths',
    'improvementSuggestions',
    'explainableSummary',
    'fairnessAuditNote',
  ],
};

export async function extractResumeWithAI(
  extractedText: string,
  fileBuffer?: Buffer,
  fileType?: 'pdf' | 'docx',
): Promise<{ extracted: ExtractedResumeData; resolvedText: string }> {
  const ai = getGeminiClient();

  const systemInstruction = `You are a precise recruitment resume parser for an enterprise HR platform.
Extract factual candidate information strictly from the provided resume content.
Rules:
- Never infer, guess, or record protected personal characteristics (age, date of birth, gender, religion, caste, marital status, or ethnicity).
- Normalize technical and professional skills clearly with category (e.g., Language, Frontend, Backend, Database, Cloud, ML/AI, Analytics, Operations) and proficiency (Beginner, Intermediate, Advanced, Expert).
- If a contact field is missing, return an empty string "".
- Estimate totalExperienceYears numerically from work history dates (0 if entry-level/none).`;

  const usePdfDocument =
    fileType === 'pdf' && fileBuffer && extractedText.trim().length < 80;

  const input = usePdfDocument
    ? [
        {
          type: 'document' as const,
          mime_type: 'application/pdf',
          data: fileBuffer.toString('base64'),
        },
        {
          type: 'text' as const,
          text: `Parse this PDF resume into the structured JSON schema. Extracted fallback text: ${extractedText.slice(0, 4000)}`,
        },
      ]
    : `Parse the following resume text into the structured JSON schema:\n\n${extractedText.slice(0, 24000)}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXTRACTION_SCHEMA,
    },
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('AI service returned an empty response while parsing resume.');
  }

  const parsed = JSON.parse(rawJson) as ExtractedResumeData;
  const resolvedText =
    extractedText.trim().length >= 80
      ? extractedText
      : [
          `${parsed.candidateName} — ${parsed.currentTitle}`,
          `${parsed.email} ${parsed.phone} ${parsed.location}`.trim(),
          '',
          parsed.professionalSummary,
          '',
          ...parsed.workExperience.map(
            (w) => `${w.role} at ${w.company} (${w.duration})\n${w.highlights.join('\n')}`,
          ),
          '',
          ...parsed.education.map((e) => `${e.degree} - ${e.institution} (${e.year})`),
          '',
          `Skills: ${parsed.technicalSkills.map((s) => s.name).join(', ')}`,
        ]
          .filter(Boolean)
          .join('\n');

  return { extracted: parsed, resolvedText };
}

export async function matchCandidateToJobWithAI(
  extracted: ExtractedResumeData,
  rawText: string,
  job: Job,
): Promise<JobMatchAnalysis> {
  const ai = getGeminiClient();

  const systemInstruction = `You are an explainable talent evaluation assistant helping HR teams compare a candidate resume against a job description.
Evaluation Principles:
1. Use semantic understanding and contextual equivalence (for example, recognizing transferable cloud, database, framework, or architectural experience rather than naive exact-keyword matching alone).
2. Calculate integer scores from 0 to 100 for overallScore, skillsScore, experienceRelevance, and educationRelevance.
3. Ensure overallScore is a transparent, balanced synthesis of skillsScore, experienceRelevance, and educationRelevance.
4. Strictly DO NOT use or reference protected personal characteristics (age, gender, religion, caste, ethnicity, nationality) in scoring or explanations.
5. Frame all insights as decision-support for human HR review—never as an automated hiring decision.
6. Provide concrete matchingSkills, missingSkills (from the job's required skills), evidence-backed strengths, and constructive improvementSuggestions.`;

  const prompt = `JOB OPENING:
Title: ${job.title}
Department: ${job.department}
Experience Required: ${job.experienceRequired}
Required Skills: ${job.requiredSkills.join(', ')}
Qualifications: ${job.qualifications}
Description: ${job.description}

CANDIDATE STRUCTURED PROFILE:
Current Title: ${extracted.currentTitle}
Total Experience (Years): ${extracted.totalExperienceYears}
Summary: ${extracted.professionalSummary}
Education: ${JSON.stringify(extracted.education)}
Work Experience: ${JSON.stringify(extracted.workExperience)}
Technical Skills: ${JSON.stringify(extracted.technicalSkills)}
Certifications: ${JSON.stringify(extracted.certifications)}
Projects: ${JSON.stringify(extracted.projects)}

RAW RESUME EXCERPT:
${rawText.slice(0, 12000)}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: MATCH_SCHEMA,
    },
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('AI service returned an empty response while matching candidate to job.');
  }

  const result = JSON.parse(rawJson) as JobMatchAnalysis;
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  return {
    overallScore: clamp(result.overallScore),
    skillsScore: clamp(result.skillsScore),
    experienceRelevance: clamp(result.experienceRelevance),
    educationRelevance: clamp(result.educationRelevance),
    matchingSkills: Array.isArray(result.matchingSkills) ? result.matchingSkills : [],
    missingSkills: Array.isArray(result.missingSkills) ? result.missingSkills : [],
    strengths: Array.isArray(result.strengths) ? result.strengths : [],
    improvementSuggestions: Array.isArray(result.improvementSuggestions)
      ? result.improvementSuggestions
      : [],
    explainableSummary: result.explainableSummary || '',
    fairnessAuditNote:
      result.fairnessAuditNote ||
      'Evaluated solely on job-relevant skills, experience, and qualifications. Human HR review governs all hiring decisions.',
  };
}
