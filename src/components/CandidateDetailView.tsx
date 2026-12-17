import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Check,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Languages,
  Mail,
  MapPin,
  MessageSquare,
  Minus,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { fetchAuthorizedBlobUrl, resumeApi } from '../lib/api';
import { downloadCandidatePdfReport } from '../lib/pdfReport';
import type { ApplicationStatus, CandidateDetail } from '../types/resumeai';
import { StatusIndicator } from './StatusIndicator';

interface CandidateDetailViewProps {
  applicationId: number;
  onBack: () => void;
}

export function CandidateDetailView({
  applicationId,
  onBack,
}: CandidateDetailViewProps) {
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [previewTab, setPreviewTab] = useState<'structured' | 'raw' | 'file'>(
    'structured',
  );
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    resumeApi
      .getCandidateDetail(applicationId)
      .then((res) => {
        if (active) setCandidate(res.candidate);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load candidate details.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applicationId]);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) {
        URL.revokeObjectURL(pdfBlobUrl);
      }
    };
  }, [pdfBlobUrl]);

  const handleLoadOriginalFile = async () => {
    if (!candidate?.hasStoredFile) return;
    setPreviewTab('file');
    if (pdfBlobUrl || candidate.fileType !== 'pdf') return;
    setLoadingFile(true);
    try {
      const url = await fetchAuthorizedBlobUrl(
        `/api/resumes/${candidate.resumeId}/file`,
      );
      setPdfBlobUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview file.');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleDownloadOriginalFile = async () => {
    if (!candidate?.hasStoredFile) return;
    try {
      const url = await fetchAuthorizedBlobUrl(
        `/api/resumes/${candidate.resumeId}/file?download=1`,
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = candidate.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download file.');
    }
  };

  const handleStatusUpdate = async (status: ApplicationStatus) => {
    if (!candidate) return;
    setUpdatingStatus(true);
    try {
      await resumeApi.updateApplicationStatus(candidate.applicationId, status);
      setCandidate({ ...candidate, status });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate || !commentText.trim()) return;
    setSubmittingComment(true);
    try {
      const res = await resumeApi.addComment(
        candidate.applicationId,
        commentText.trim(),
      );
      setCandidate({
        ...candidate,
        comments: [res.comment, ...candidate.comments],
      });
      setCommentText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save comment.');
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !candidate) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <div className="p-6 bg-white border border-rose-200 rounded-xl text-sm text-rose-700">
          {error || 'Candidate not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Candidates</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={updatingStatus}
            onClick={() => handleStatusUpdate('shortlisted')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
              candidate.status === 'shortlisted'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Shortlist
          </button>
          <button
            type="button"
            disabled={updatingStatus}
            onClick={() => handleStatusUpdate('interview')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
              candidate.status === 'interview'
                ? 'bg-violet-700 text-white border-violet-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Interview
          </button>
          <button
            type="button"
            disabled={updatingStatus}
            onClick={() => handleStatusUpdate('under_review')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
              candidate.status === 'under_review'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Under Review
          </button>
          <button
            type="button"
            disabled={updatingStatus}
            onClick={() => handleStatusUpdate('rejected')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
              candidate.status === 'rejected'
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Reject
          </button>

          <button
            type="button"
            onClick={() => downloadCandidatePdfReport(candidate)}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 inline-flex items-center gap-1.5 ml-1"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF Report</span>
          </button>
        </div>
      </div>

      {/* Candidate Header Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {candidate.fullName}
              </h2>
              <StatusIndicator status={candidate.status} />
            </div>
            <p className="text-sm text-slate-600 mt-1">
              {candidate.currentTitle || 'Candidate'} · Applied for{' '}
              <span className="font-medium text-slate-900">{candidate.jobTitle}</span> ({candidate.jobDepartment})
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-3">
              {candidate.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {candidate.email}
                </span>
              )}
              {candidate.phone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {candidate.phone}
                </span>
              )}
              {candidate.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {candidate.location}
                </span>
              )}
              <span className="font-mono">
                {candidate.totalExperienceYears} yrs experience
              </span>
            </div>
          </div>

          {/* 4-Part Explainable Match Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="px-4 py-3 bg-violet-50 border border-violet-200 rounded-lg text-center">
              <p className="text-[11px] font-medium text-violet-700">Overall</p>
              <p className="font-mono text-2xl font-bold text-violet-800 tabular-nums">
                {candidate.overallScore}%
              </p>
            </div>
            <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
              <p className="text-[11px] text-slate-500">Skills</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {candidate.skillsScore}%
              </p>
            </div>
            <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
              <p className="text-[11px] text-slate-500">Experience</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {candidate.experienceRelevance}%
              </p>
            </div>
            <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
              <p className="text-[11px] text-slate-500">Education</p>
              <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {candidate.educationRelevance}%
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 columns: AI Report + Resume Preview */}
        <div className="lg:col-span-7 space-y-6">
          {/* AI-Generated Evaluation Report */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                AI Evaluation Summary
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed mt-2">
                {candidate.explainableSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">
                  Matching Skills ({candidate.matchingSkills.length})
                </h4>
                <ul className="space-y-1.5">
                  {candidate.matchingSkills.length === 0 ? (
                    <li className="text-xs text-slate-500">None detected</li>
                  ) : (
                    candidate.matchingSkills.map((s) => (
                      <li key={s} className="flex items-center gap-2 text-xs text-slate-700">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{s}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">
                  Missing Skills ({candidate.missingSkills.length})
                </h4>
                <ul className="space-y-1.5">
                  {candidate.missingSkills.length === 0 ? (
                    <li className="text-xs text-emerald-700">No core gaps identified</li>
                  ) : (
                    candidate.missingSkills.map((s) => (
                      <li key={s} className="flex items-center gap-2 text-xs text-slate-700">
                        <Minus className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>{s}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">
                  Key Strengths
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                  {candidate.strengths.map((st, i) => (
                    <li key={i}>{st}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">
                  Improvement & Interview Probes
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                  {candidate.improvementSuggestions.map((imp, i) => (
                    <li key={i}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-lg flex items-start gap-2.5 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>{candidate.fairnessAuditNote}</span>
            </div>
          </div>

          {/* Resume Preview & Extracted Details */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewTab('structured')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    previewTab === 'structured'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Structured Profile
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('raw')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    previewTab === 'raw'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Extracted Text
                </button>
                {candidate.hasStoredFile && (
                  <button
                    type="button"
                    onClick={handleLoadOriginalFile}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      previewTab === 'file'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Original Document
                  </button>
                )}
              </div>

              {candidate.hasStoredFile && (
                <button
                  type="button"
                  onClick={handleDownloadOriginalFile}
                  className="text-xs font-medium text-violet-700 hover:text-violet-800 inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Download {candidate.fileType.toUpperCase()}</span>
                </button>
              )}
            </div>

            <div className="p-6">
              {previewTab === 'structured' && (
                <div className="space-y-6 text-xs">
                  {candidate.extractedData.professionalSummary && (
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-1.5">
                        Professional Summary
                      </h4>
                      <p className="text-slate-600 leading-relaxed">
                        {candidate.extractedData.professionalSummary}
                      </p>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-2.5">
                      <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                      <span>Work Experience</span>
                    </div>
                    {candidate.extractedData.workExperience.length === 0 ? (
                      <p className="text-slate-500">No work history recorded.</p>
                    ) : (
                      <div className="space-y-4">
                        {candidate.extractedData.workExperience.map((exp, i) => (
                          <div key={i} className="pb-3 border-b border-slate-100 last:border-0">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900">
                                {exp.role} · {exp.company}
                              </p>
                              <span className="font-mono text-[11px] text-slate-500">
                                {exp.duration}
                              </span>
                            </div>
                            <ul className="mt-1.5 space-y-1 text-slate-600 list-disc pl-4">
                              {exp.highlights.map((h, hi) => (
                                <li key={hi}>{h}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {candidate.extractedData.projects.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-slate-900 mb-2">Projects</h4>
                      <div className="space-y-3">
                        {candidate.extractedData.projects.map((proj, i) => (
                          <div key={i} className="p-3 bg-slate-50 rounded-lg">
                            <p className="font-medium text-slate-900">{proj.name}</p>
                            <p className="text-slate-600 mt-0.5">{proj.description}</p>
                            {proj.technologies.length > 0 && (
                              <p className="text-[11px] font-mono text-slate-500 mt-1">
                                {proj.technologies.join(' · ')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-2">
                        <GraduationCap className="w-3.5 h-3.5 text-slate-500" />
                        <span>Education</span>
                      </div>
                      {candidate.extractedData.education.map((ed, i) => (
                        <p key={i} className="text-slate-700 mb-1">
                          {ed.degree} — {ed.institution} ({ed.year})
                        </p>
                      ))}
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-1">
                          <Award className="w-3.5 h-3.5 text-slate-500" />
                          <span>Certifications</span>
                        </div>
                        <p className="text-slate-600">
                          {candidate.extractedData.certifications.join(' · ') || 'None'}
                        </p>
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900 mb-1">
                          <Languages className="w-3.5 h-3.5 text-slate-500" />
                          <span>Languages</span>
                        </div>
                        <p className="text-slate-600">
                          {candidate.extractedData.languages.join(' · ') || 'Not specified'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'raw' && (
                <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-4 rounded-lg max-h-[540px] overflow-y-auto">
                  {candidate.extractedText}
                </pre>
              )}

              {previewTab === 'file' && (
                <div>
                  {loadingFile ? (
                    <div className="h-96 flex items-center justify-center text-xs text-slate-500">
                      Loading document preview...
                    </div>
                  ) : candidate.fileType === 'pdf' && pdfBlobUrl ? (
                    <iframe
                      title="Resume PDF Preview"
                      src={pdfBlobUrl}
                      className="w-full h-[580px] border border-slate-200 rounded-lg"
                    />
                  ) : (
                    <div className="p-8 text-center bg-slate-50 rounded-lg">
                      <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <p className="text-xs text-slate-700 font-medium">
                        {candidate.fileName}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 mb-4">
                        DOCX files render in the Structured Profile and Extracted Text tabs above, or you can download the original file.
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadOriginalFile}
                        className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
                      >
                        Download Original DOCX
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 5 columns: Skills Inventory + HR Comments */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
              Extracted Technical & Domain Skills
            </h3>
            {candidate.skills.length === 0 ? (
              <p className="text-xs text-slate-500">No skills cataloged.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {candidate.skills.map((sk, idx) => (
                  <div
                    key={`${sk.name}-${idx}`}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-slate-900">{sk.name}</span>
                      <span className="text-slate-400 ml-2">{sk.category}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-600">
                      {sk.proficiency}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* HR Comments */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-500" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                HR Review Notes ({candidate.comments.length})
              </h3>
            </div>

            <form onSubmit={handleAddComment} className="space-y-2.5">
              <textarea
                rows={3}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add interview feedback, salary alignment notes, or hiring panel observations..."
                className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingComment || !commentText.trim()}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  {submittingComment ? 'Saving...' : 'Post HR Note'}
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 pt-2">
              {candidate.comments.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No HR notes added yet.
                </p>
              ) : (
                candidate.comments.map((cm) => (
                  <div key={cm.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {cm.authorName} ·{' '}
                        <span className="font-normal text-slate-500 uppercase">
                          {cm.authorRole}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {new Date(cm.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed mt-1">
                      {cm.commentText}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
