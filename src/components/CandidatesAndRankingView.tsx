import { useEffect, useState } from 'react';
import { Award, Search, Trash2 } from 'lucide-react';
import { resumeApi } from '../lib/api';
import type {
  ApplicationStatus,
  CandidateListItem,
  Job,
} from '../types/resumeai';
import { StatusIndicator } from './StatusIndicator';

interface CandidatesAndRankingViewProps {
  mode: 'candidates' | 'ranking';
  onSelectCandidate: (applicationId: number) => void;
}

export function CandidatesAndRankingView({
  mode,
  onSelectCandidate,
}: CandidatesAndRankingViewProps) {
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [jobId, setJobId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [minScore, setMinScore] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>(
    mode === 'ranking' ? 'score_desc' : 'recent',
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    setSortBy(mode === 'ranking' ? 'score_desc' : 'recent');
  }, [mode]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [candRes, jobRes] = await Promise.all([
        resumeApi.listCandidates({
          jobId: jobId === 'all' ? null : Number(jobId),
          status: statusFilter,
          minScore,
          q: searchQuery,
          sortBy,
        }),
        resumeApi.listJobs({ status: 'all' }),
      ]);
      setCandidates(candRes.candidates);
      setJobs(jobRes.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load candidates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [jobId, statusFilter, minScore, sortBy]);

  const handleStatusChange = async (
    applicationId: number,
    nextStatus: ApplicationStatus,
  ) => {
    try {
      await resumeApi.updateApplicationStatus(applicationId, nextStatus);
      setCandidates((prev) =>
        prev.map((c) =>
          c.applicationId === applicationId ? { ...c, status: nextStatus } : c,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDelete = async (applicationId: number) => {
    try {
      await resumeApi.deleteApplication(applicationId);
      setConfirmDeleteId(null);
      setCandidates((prev) => prev.filter((c) => c.applicationId !== applicationId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove candidate.');
    }
  };

  const filtered = candidates.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.jobTitle.toLowerCase().includes(q) ||
      c.currentTitle.toLowerCase().includes(q) ||
      c.skills.some((s) => s.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            {mode === 'ranking' ? 'Candidate Relevance Ranking' : 'Candidate Directory'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {mode === 'ranking'
              ? 'Candidates ordered by AI job match score for human HR shortlisting and interview decisions.'
              : 'Search parsed profiles, filter by job or status, and open detailed evaluation reports.'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, skill, or role..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
          />
        </div>

        <div className="lg:col-span-3">
          <select
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Job Openings</option>
            {jobs.map((j) => (
              <option key={j.id} value={String(j.id)}>
                {j.title}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="under_review">Under Review</option>
            <option value="shortlisted">Shortlisted</option>
            <option value="interview">Interview</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <div className="lg:col-span-3 flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="score_desc">Sort: Highest Match</option>
            <option value="score_asc">Sort: Lowest Match</option>
            <option value="experience_desc">Sort: Most Experienced</option>
            <option value="recent">Sort: Most Recent</option>
          </select>

          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            aria-label="Minimum Score"
            className="w-28 px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white shrink-0"
          >
            <option value={0}>Score: All</option>
            <option value={85}>85%+</option>
            <option value={75}>75%+</option>
            <option value={60}>60%+</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Award className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-900">
              No matching candidates found
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Adjust your search filters or upload new PDF/DOCX resumes.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  {mode === 'ranking' && <th className="py-3 px-4 w-16">Rank</th>}
                  <th className="py-3 px-5">Candidate</th>
                  <th className="py-3 px-4">Applied Job</th>
                  <th className="py-3 px-4">Key Skills</th>
                  <th className="py-3 px-4 text-right">Exp</th>
                  <th className="py-3 px-4 text-right">Match Score</th>
                  <th className="py-3 px-4">HR Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((c, idx) => (
                  <tr
                    key={c.applicationId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    {mode === 'ranking' && (
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        #{idx + 1}
                      </td>
                    )}
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(c.applicationId)}
                        className="text-left group"
                      >
                        <p className="font-medium text-slate-900 group-hover:text-violet-700 transition-colors">
                          {c.fullName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {c.currentTitle || c.email}
                        </p>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-medium text-slate-800">{c.jobTitle}</p>
                      <p className="text-[11px] text-slate-500">{c.jobDepartment}</p>
                    </td>
                    <td className="py-3.5 px-4 max-w-[240px]">
                      <p className="text-xs text-slate-600 truncate">
                        {c.matchingSkills.length > 0
                          ? c.matchingSkills.slice(0, 4).join(' · ')
                          : c.skills
                              .slice(0, 4)
                              .map((s) => s.name)
                              .join(' · ')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {c.totalExperienceYears} yrs
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-mono text-sm font-bold text-violet-700 tabular-nums">
                        {c.overallScore}%
                      </span>
                      <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                        Skills {c.skillsScore}%
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1">
                        <StatusIndicator status={c.status} />
                        <select
                          value={c.status}
                          aria-label={`Change status for ${c.fullName}`}
                          onChange={(e) =>
                            handleStatusChange(
                              c.applicationId,
                              e.target.value as ApplicationStatus,
                            )
                          }
                          className="text-[11px] text-slate-600 bg-transparent border border-slate-200 rounded px-1.5 py-0.5 focus:outline-none focus:border-violet-600"
                        >
                          <option value="under_review">Under Review</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="interview">Interview</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      {confirmDeleteId === c.applicationId ? (
                        <div className="inline-flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => handleDelete(c.applicationId)}
                            className="px-2 py-1 bg-rose-600 text-white rounded hover:bg-rose-700"
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 border border-slate-200 rounded text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectCandidate(c.applicationId)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.applicationId)}
                            aria-label={`Delete ${c.fullName}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
