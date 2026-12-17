import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Check,
  GraduationCap,
  Languages,
  Minus,
  RefreshCw,
} from 'lucide-react';
import { resumeApi } from '../lib/api';
import type {
  CandidateDetail,
  CandidateListItem,
  Job,
} from '../types/resumeai';
import { StatusIndicator } from './StatusIndicator';

interface AnalysisViewProps {
  onSelectCandidate: (applicationId: number) => void;
}

export function AnalysisView({ onSelectCandidate }: AnalysisViewProps) {
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [detail, setDetail] = useState<CandidateDetail | null>(null);
  const [compareJobId, setCompareJobId] = useState<number | ''>('');

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = async () => {
    setLoadingList(true);
    try {
      const [candRes, jobRes] = await Promise.all([
        resumeApi.listCandidates({ sortBy: 'recent' }),
        resumeApi.listJobs({ status: 'all' }),
      ]);
      setCandidates(candRes.candidates);
      setJobs(jobRes.jobs);
      if (candRes.candidates.length > 0 && !selectedAppId) {
        setSelectedAppId(candRes.candidates[0].applicationId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analyses.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    void loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedAppId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    resumeApi
      .getCandidateDetail(selectedAppId)
      .then((res) => {
        setDetail(res.candidate);
        setCompareJobId(res.candidate.jobId);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load analysis details.');
      })
      .finally(() => {
        setLoadingDetail(false);
      });
  }, [selectedAppId]);

  const handleReanalyze = async () => {
    if (!detail || !compareJobId) return;
    setReanalyzing(true);
    setError(null);
    try {
      await resumeApi.reanalyzeApplication(detail.applicationId, Number(compareJobId));
      const updated = await resumeApi.getCandidateDetail(detail.applicationId);
      setDetail(updated.candidate);
      const list = await resumeApi.listCandidates({ sortBy: 'recent' });
      setCandidates(list.candidates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-analysis failed.');
    } finally {
      setReanalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          AI Resume Analysis & Job Matching
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Inspect structured NLP extractions and re-evaluate candidates against any open job description.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loadingList ? (
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : candidates.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
          No analyzed resumes yet. Upload resumes to inspect AI extraction and matching breakdown.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left selector list */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <p className="text-xs font-semibold text-slate-700">
                Analyzed Resumes ({candidates.length})
              </p>
            </div>
            <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
              {candidates.map((c) => {
                const active = c.applicationId === selectedAppId;
                return (
                  <button
                    key={c.applicationId}
                    type="button"
                    onClick={() => setSelectedAppId(c.applicationId)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      active ? 'bg-violet-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {c.fullName}
                      </span>
                      <span className="font-mono text-xs font-semibold text-violet-700 tabular-nums shrink-0">
                        {c.overallScore}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {c.jobTitle}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-1">
                      {c.fileName}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Analysis Detail */}
          <div className="lg:col-span-8 space-y-5">
            {loadingDetail || !detail ? (
              <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ) : (
              <>
                {/* Top Summary + Re-match bar */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="font-display text-xl font-bold text-slate-900">
                          {detail.fullName}
                        </h3>
                        <StatusIndicator status={detail.status} />
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {[
                          detail.currentTitle,
                          `${detail.totalExperienceYears} yrs experience`,
                          detail.email,
                          detail.phone,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectCandidate(detail.applicationId)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Full Candidate Profile</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Compare against another job */}
                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                    <span className="text-xs font-medium text-slate-600">
                      Compare Against Job:
                    </span>
                    <select
                      value={compareJobId}
                      onChange={(e) => setCompareJobId(Number(e.target.value))}
                      className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title} ({j.department})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={reanalyzing}
                      onClick={handleReanalyze}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${reanalyzing ? 'animate-spin' : ''}`} />
                      <span>{reanalyzing ? 'Evaluating...' : 'Run AI Job Match'}</span>
                    </button>
                  </div>

                  {/* 4 Explainable Score Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    <div className="p-3.5 bg-slate-50 rounded-lg">
                      <p className="text-[11px] text-slate-500">Overall Match</p>
                      <p className="font-mono text-xl font-bold text-violet-700 tabular-nums mt-0.5">
                        {detail.overallScore}%
                      </p>
                    </div>
                    <div className="p-3.5 bg-slate-50 rounded-lg">
                      <p className="text-[11px] text-slate-500">Skills Match</p>
                      <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                        {detail.skillsScore}%
                      </p>
                    </div>
                    <div className="p-3.5 bg-slate-50 rounded-lg">
                      <p className="text-[11px] text-slate-500">Experience Fit</p>
                      <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                        {detail.experienceRelevance}%
                      </p>
                    </div>
                    <div className="p-3.5 bg-slate-50 rounded-lg">
                      <p className="text-[11px] text-slate-500">Education Fit</p>
                      <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                        {detail.educationRelevance}%
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    {detail.explainableSummary}
                  </p>
                </div>

                {/* Matching vs Missing Skills */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <h4 className="text-xs font-semibold text-slate-900 mb-3">
                      Matching Skills ({detail.matchingSkills.length})
                    </h4>
                    {detail.matchingSkills.length === 0 ? (
                      <p className="text-xs text-slate-500">No direct skill matches detected.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {detail.matchingSkills.map((sk) => (
                          <li key={sk} className="flex items-center gap-2 text-xs text-slate-700">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{sk}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <h4 className="text-xs font-semibold text-slate-900 mb-3">
                      Missing / Gap Skills ({detail.missingSkills.length})
                    </h4>
                    {detail.missingSkills.length === 0 ? (
                      <p className="text-xs text-emerald-700">
                        Meets all listed core skill requirements.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {detail.missingSkills.map((sk) => (
                          <li key={sk} className="flex items-center gap-2 text-xs text-slate-700">
                            <Minus className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>{sk}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Extracted Resume Entities */}
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                  <h4 className="font-display text-sm font-semibold text-slate-900">
                    Extracted Resume Entities
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 mb-2">
                        <Briefcase className="w-3.5 h-3.5 text-slate-500" />
                        <span>Work Experience</span>
                      </div>
                      {detail.extractedData.workExperience.length === 0 ? (
                        <p className="text-slate-500">No work history extracted.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {detail.extractedData.workExperience.map((w, i) => (
                            <div key={i} className="pb-2 border-b border-slate-100 last:border-0">
                              <p className="font-medium text-slate-900">{w.role}</p>
                              <p className="text-slate-500">
                                {w.company} · {w.duration}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 mb-2">
                          <GraduationCap className="w-3.5 h-3.5 text-slate-500" />
                          <span>Education</span>
                        </div>
                        {detail.extractedData.education.length === 0 ? (
                          <p className="text-slate-500">Not specified</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {detail.extractedData.education.map((ed, i) => (
                              <li key={i} className="text-slate-700">
                                <span className="font-medium">{ed.degree}</span> · {ed.institution} ({ed.year})
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 mb-1.5">
                          <Award className="w-3.5 h-3.5 text-slate-500" />
                          <span>Certifications</span>
                        </div>
                        <p className="text-slate-600">
                          {detail.extractedData.certifications.length > 0
                            ? detail.extractedData.certifications.join(' · ')
                            : 'None listed'}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-slate-800 mb-1.5">
                          <Languages className="w-3.5 h-3.5 text-slate-500" />
                          <span>Languages</span>
                        </div>
                        <p className="text-slate-600">
                          {detail.extractedData.languages.length > 0
                            ? detail.extractedData.languages.join(' · ')
                            : 'Not specified'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
