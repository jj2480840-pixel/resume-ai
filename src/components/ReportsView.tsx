import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { resumeApi } from '../lib/api';
import {
  downloadCandidatePdfReport,
  downloadPipelineSummaryPdf,
} from '../lib/pdfReport';
import type { CandidateListItem, Job } from '../types/resumeai';
import { StatusIndicator } from './StatusIndicator';

interface ReportsViewProps {
  onSelectCandidate: (applicationId: number) => void;
}

export function ReportsView({ onSelectCandidate }: ReportsViewProps) {
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      resumeApi.listCandidates({
        jobId: jobId === 'all' ? null : Number(jobId),
        sortBy: 'score_desc',
      }),
      resumeApi.listJobs({ status: 'all' }),
    ])
      .then(([candRes, jobRes]) => {
        setCandidates(candRes.candidates);
        setJobs(jobRes.jobs);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load reports.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [jobId]);

  const handleDownloadIndividualPdf = async (applicationId: number) => {
    setDownloadingId(applicationId);
    setError(null);
    try {
      const res = await resumeApi.getCandidateDetail(applicationId);
      downloadCandidatePdfReport(res.candidate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Rank',
      'Candidate Name',
      'Email',
      'Applied Role',
      'Department',
      'Overall Match %',
      'Skills Match %',
      'Experience Relevance %',
      'Education Relevance %',
      'Experience Years',
      'Status',
      'Matching Skills',
      'Missing Skills',
    ];

    const rows = candidates.map((c, idx) => [
      idx + 1,
      c.fullName,
      c.email,
      c.jobTitle,
      c.jobDepartment,
      c.overallScore,
      c.skillsScore,
      c.experienceRelevance,
      c.educationRelevance,
      c.totalExperienceYears,
      c.status,
      c.matchingSkills.join('; '),
      c.missingSkills.join('; '),
    ]);

    const csv = [header, ...rows]
      .map((r) =>
        r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','),
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ResumeAI_Candidate_Report.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Candidate Evaluation Reports
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Download individual PDF candidate evaluations, skill-gap summaries, or full pipeline exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={candidates.length === 0}
            onClick={handleExportCsv}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={candidates.length === 0}
            onClick={() => downloadPipelineSummaryPdf(candidates)}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Summary PDF</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-600">Filter by Job:</span>
          <select
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">All Job Openings</option>
            {jobs.map((j) => (
              <option key={j.id} value={String(j.id)}>
                {j.title}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {candidates.length} report{candidates.length === 1 ? '' : 's'} ready
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : candidates.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <p className="text-sm text-slate-600">
              No candidate reports available for the selected filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Candidate</th>
                  <th className="py-3 px-4">Target Role</th>
                  <th className="py-3 px-4 text-right">Match Score</th>
                  <th className="py-3 px-4 text-right">Skill Gaps</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {candidates.map((c) => (
                  <tr key={c.applicationId} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(c.applicationId)}
                        className="font-medium text-slate-900 hover:text-violet-700 text-left"
                      >
                        {c.fullName}
                      </button>
                      <p className="text-xs text-slate-500">{c.email}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">
                      {c.jobTitle}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-violet-700 tabular-nums">
                      {c.overallScore}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {c.missingSkills.length}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusIndicator status={c.status} />
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        disabled={downloadingId === c.applicationId}
                        onClick={() => handleDownloadIndividualPdf(c.applicationId)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {downloadingId === c.applicationId
                            ? 'Generating...'
                            : 'PDF Report'}
                        </span>
                      </button>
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
