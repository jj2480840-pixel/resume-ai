import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  Upload,
  Users,
} from 'lucide-react';
import { resumeApi } from '../lib/api';
import type { DashboardMetrics } from '../types/resumeai';
import { StatusIndicator } from './StatusIndicator';

interface DashboardViewProps {
  onNavigate: (tab: 'jobs' | 'upload' | 'candidates' | 'ranking') => void;
  onSelectCandidate: (applicationId: number) => void;
}

export function DashboardView({
  onNavigate,
  onSelectCandidate,
}: DashboardViewProps) {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await resumeApi.dashboard();
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const handleLoadSample = async () => {
    setSeeding(true);
    try {
      await resumeApi.seedSample();
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="lg:col-span-5 h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div className="p-6 bg-white border border-rose-200 rounded-xl text-sm text-rose-700">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const maxBucket = Math.max(1, ...metrics.scoreDistribution.map((b) => b.count));
  const maxSkillCount = Math.max(1, ...metrics.topSkills.map((s) => s.count));

  return (
    <div className="space-y-6">
      {/* Header action row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Recruitment Overview
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Live resume ingestion, semantic match distribution, and review pipeline.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {metrics.totalJobs === 0 && (
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={seeding}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {seeding ? 'Loading Sample Data...' : 'Load Sample Data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Resumes</span>
          </button>
        </div>
      </div>

      {/* 5-KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-3">
            <span>Uploaded Resumes</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.totalResumes}
          </p>
          <p className="text-xs text-slate-500 mt-1">PDF & DOCX processed</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-3">
            <span>Total Candidates</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.totalCandidates}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Avg match <span className="font-mono font-medium text-violet-700">{metrics.averageMatchScore}%</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-3">
            <span>Job Openings</span>
            <Briefcase className="w-4 h-4 text-slate-400" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.totalJobs}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {metrics.activeJobs} active · {metrics.totalJobs - metrics.activeJobs} closed
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-3">
            <span>Shortlisted</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.shortlistedCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {metrics.interviewCount} in interview stage
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-3">
            <span>Under Review</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.underReviewCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Awaiting HR decision</p>
        </div>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Match Score Distribution + Department Breakdown */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Candidate Matching Analytics
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribution of overall AI semantic match scores across applications
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ranking')}
              className="text-xs font-medium text-violet-700 hover:text-violet-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>View Ranking</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {metrics.scoreDistribution.map((bucket) => {
              const pct = Math.round((bucket.count / maxBucket) * 100);
              return (
                <div key={bucket.label} className="grid grid-cols-12 items-center gap-3">
                  <span className="col-span-3 sm:col-span-2 text-xs font-mono text-slate-600 tabular-nums">
                    {bucket.label}
                  </span>
                  <div className="col-span-7 sm:col-span-8 h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-violet-600 rounded-full transition-all duration-300"
                      style={{ width: `${bucket.count === 0 ? 0 : Math.max(8, pct)}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right text-xs font-mono font-medium text-slate-900 tabular-nums">
                    {bucket.count}
                  </span>
                </div>
              );
            })}
          </div>

          {metrics.departmentBreakdown.length > 0 && (
            <div className="mt-7 pt-6 border-t border-slate-100">
              <h4 className="text-xs font-semibold text-slate-700 mb-3">
                Department Pipeline
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {metrics.departmentBreakdown.map((dept) => (
                  <div
                    key={dept.department}
                    className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {dept.department}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {dept.candidates} candidate{dept.candidates === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums shrink-0">
                      {dept.avgScore}% avg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top Extracted Technical Skills */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Top Candidate Skills
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Most frequently extracted competencies
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('candidates')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Directory</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {metrics.topSkills.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500">
                No extracted skills yet. Upload resumes to populate skill analytics.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {metrics.topSkills.map((item) => {
                const width = Math.round((item.count / maxSkillCount) * 100);
                return (
                  <div key={item.skill} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{item.skill}</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {item.count}
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-900 rounded-full"
                        style={{ width: `${Math.max(12, width)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Resume Uploads */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Recent Resume Uploads
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest analyzed candidates and job relevance scores
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('candidates')}
            className="text-xs font-medium text-violet-700 hover:text-violet-800 whitespace-nowrap"
          >
            See All Candidates
          </button>
        </div>

        {metrics.recentUploads.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600 mb-4">
              No resumes have been uploaded yet. Create a job opening and upload PDF or DOCX resumes to begin AI screening.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('jobs')}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Manage Jobs
              </button>
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Upload Resumes
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Candidate</th>
                  <th className="py-3 px-4">Target Role</th>
                  <th className="py-3 px-4">File</th>
                  <th className="py-3 px-4 text-right">Match</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {metrics.recentUploads.map((item) => (
                  <tr
                    key={item.applicationId}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-slate-900">{item.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {item.currentTitle || 'Candidate'} · {item.totalExperienceYears} yrs
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-slate-800">{item.jobTitle}</p>
                      <p className="text-xs text-slate-500">{item.jobDepartment}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600">
                      {item.fileName}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-violet-700 tabular-nums">
                      {item.overallScore}%
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusIndicator status={item.status} />
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectCandidate(item.applicationId)}
                        className="text-xs font-medium text-slate-900 hover:text-violet-700 whitespace-nowrap"
                      >
                        Inspect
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
