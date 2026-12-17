import { jsPDF } from 'jspdf';
import type { CandidateDetail, CandidateListItem } from '../types/resumeai';

function formatStatusLabel(status: string): string {
  switch (status) {
    case 'shortlisted':
      return 'Shortlisted';
    case 'interview':
      return 'Interview Stage';
    case 'rejected':
      return 'Rejected';
    default:
      return 'Under Review';
  }
}

export function downloadCandidatePdfReport(candidate: CandidateDetail): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const addHeading = (title: string) => {
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    y += 6;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  };

  const addParagraph = (text: string, size = 10, color: [number, number, number] = [51, 65, 85]) => {
    if (!text) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(15);
      doc.text(line, margin, y);
      y += 14;
    }
    y += 4;
  };

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('ResumeAI — Candidate Evaluation Report', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Target Role: ${candidate.jobTitle} (${candidate.jobDepartment})  |  Generated: ${new Date().toLocaleDateString()}`,
    margin,
    58,
  );
  y = 114;

  // Candidate summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(candidate.fullName, margin, y);
  y += 18;

  addParagraph(
    `${candidate.currentTitle || 'Candidate'}  ·  ${candidate.totalExperienceYears} yrs experience  ·  Status: ${formatStatusLabel(candidate.status)}`,
    10,
    [71, 85, 105],
  );
  addParagraph(
    [candidate.email, candidate.phone, candidate.location].filter(Boolean).join('  ·  '),
    9.5,
    [100, 116, 139],
  );
  y += 6;

  // Score breakdown
  addHeading('Matching Score Breakdown');
  const scoreLine = `Overall Match: ${candidate.overallScore}%   |   Skills Match: ${candidate.skillsScore}%   |   Experience Relevance: ${candidate.experienceRelevance}%   |   Education Relevance: ${candidate.educationRelevance}%`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(109, 40, 217);
  doc.text(scoreLine, margin, y);
  y += 18;

  addParagraph(candidate.explainableSummary);

  // Skill gap analysis
  addHeading('Skill Gap Analysis');
  addParagraph(
    `Matching Skills (${candidate.matchingSkills.length}): ${candidate.matchingSkills.join(', ') || 'None identified'}`,
  );
  addParagraph(
    `Missing / Gap Skills (${candidate.missingSkills.length}): ${candidate.missingSkills.join(', ') || 'None — meets all core skills'}`,
  );

  // AI Recommendations & Strengths
  addHeading('Candidate Strengths');
  for (const s of candidate.strengths) {
    addParagraph(`• ${s}`);
  }

  addHeading('Improvement & Interview Focus Suggestions');
  for (const imp of candidate.improvementSuggestions) {
    addParagraph(`• ${imp}`);
  }

  // Experience & Education
  if (candidate.extractedData.workExperience.length > 0) {
    addHeading('Extracted Work Experience');
    for (const exp of candidate.extractedData.workExperience) {
      ensureSpace(26);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(`${exp.role} — ${exp.company} (${exp.duration})`, margin, y);
      y += 14;
      for (const h of exp.highlights.slice(0, 3)) {
        addParagraph(`  - ${h}`, 9.5);
      }
    }
  }

  if (candidate.extractedData.education.length > 0) {
    addHeading('Education & Certifications');
    for (const ed of candidate.extractedData.education) {
      addParagraph(`• ${ed.degree} — ${ed.institution} (${ed.year})`);
    }
    if (candidate.extractedData.certifications.length > 0) {
      addParagraph(`Certifications: ${candidate.extractedData.certifications.join(', ')}`);
    }
  }

  addHeading('Ethical AI Governance Notice');
  addParagraph(candidate.fairnessAuditNote, 9, [100, 116, 139]);

  const safeName = candidate.fullName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`${safeName}_ResumeAI_Report.pdf`);
}

export function downloadPipelineSummaryPdf(candidates: CandidateListItem[]): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  let y = 44;

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text('ResumeAI — Candidate Ranking Summary Report', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Total Candidates: ${candidates.length}  |  Generated: ${new Date().toLocaleString()}`,
    margin,
    54,
  );
  y = 100;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Rank', margin, y);
  doc.text('Candidate', margin + 36, y);
  doc.text('Applied Role', margin + 185, y);
  doc.text('Match', margin + 355, y);
  doc.text('Exp', margin + 405, y);
  doc.text('Status', margin + 445, y);
  y += 8;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  candidates.forEach((c, idx) => {
    if (y > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`#${idx + 1}`, margin, y);
    doc.text(c.fullName.slice(0, 26), margin + 36, y);
    doc.text(c.jobTitle.slice(0, 28), margin + 185, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(109, 40, 217);
    doc.text(`${c.overallScore}%`, margin + 355, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(`${c.totalExperienceYears}y`, margin + 405, y);
    doc.text(formatStatusLabel(c.status), margin + 445, y);
    y += 20;
  });

  doc.save('ResumeAI_Candidate_Ranking_Summary.pdf');
}
