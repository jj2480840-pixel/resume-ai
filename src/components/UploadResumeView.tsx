import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  resumeApi,
  uploadResumesWithProgress,
  type UploadBatchResult,
} from '../lib/api';
import type { Job } from '../types/resumeai';

interface UploadResumeViewProps {
  onSelectCandidate: (applicationId: number) => void;
  onGoToJobs: () => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 10;

export function UploadResumeView({
  onSelectCandidate,
  onGoToJobs,
}: UploadResumeViewProps) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | ''>('');
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadBatchResult | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    resumeApi
      .listJobs({ status: 'active' })
      .then((res) => {
        setJobs(res.jobs);
        if (res.jobs.length > 0) {
          setSelectedJobId(res.jobs[0].id);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load active jobs.');
      });
  }, []);

  const addValidatedFiles = (incoming: FileList | File[]) => {
    setError(null);
    const list = Array.from(incoming);
    const valid: File[] = [];
    const errors: string[] = [];

    for (const file of list) {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
        errors.push(`"${file.name}" skipped: only PDF and DOCX files are supported.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        errors.push(`"${file.name}" exceeds the 10 MB limit.`);
        continue;
      }
      if (file.size === 0) {
        errors.push(`"${file.name}" is empty.`);
        continue;
      }
      valid.push(file);
    }

    if (errors.length > 0) {
      setError(errors.join(' '));
    }

    setQueuedFiles((prev) => {
      const combined = [...prev];
      for (const f of valid) {
        if (combined.length >= MAX_FILES) break;
        if (!combined.some((x) => x.name === f.name && x.size === f.size)) {
          combined.push(f);
        }
      }
      return combined;
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addValidatedFiles(e.dataTransfer.files);
    }
  };

  const handleUploadAndAnalyze = async () => {
    if (!selectedJobId) {
      setError('Please select a target job opening before uploading.');
      return;
    }
    if (queuedFiles.length === 0) {
      setError('Please select at least one PDF or DOCX resume.');
      return;
    }

    setUploading(true);
    setProgress(10);
    setError(null);
    setResult(null);

    try {
      const batchResult = await uploadResumesWithProgress(
        Number(selectedJobId),
        queuedFiles,
        (pct) => setProgress(pct),
      );
      setResult(batchResult);
      setQueuedFiles([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload and analysis failed.');
    } finally {
      setUploading(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Upload & Analyze Resumes
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Upload single or multiple PDF and DOCX resumes. Text is extracted, parsed by AI, and semantically matched against your chosen role.
        </p>
      </div>

      {jobs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p className="text-sm text-slate-700 font-medium">
            No active job openings available
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Create or activate a job description before uploading candidate resumes.
          </p>
          <button
            type="button"
            onClick={onGoToJobs}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            Go to Job Management
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {/* Job Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              1. Target Job Opening
            </label>
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
            >
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} — {job.department} ({job.experienceRequired})
                </option>
              ))}
            </select>
          </div>

          {/* Drag & Drop Zone */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              2. Resume Files (PDF or DOCX, max 10 MB each, up to 10 files)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => inputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-violet-600 bg-violet-50/50'
                  : 'border-slate-300 hover:border-slate-400 bg-slate-50/50'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    addValidatedFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
              <UploadCloud className="w-9 h-9 text-violet-700 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">
                Drag & drop resumes here, or click to browse
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Supports PDF and DOCX documents · Automatic text extraction & semantic scoring
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Queued Files */}
          {queuedFiles.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium">
                  Queued Resumes ({queuedFiles.length})
                </span>
                <button
                  type="button"
                  onClick={() => setQueuedFiles([])}
                  className="text-slate-500 hover:text-slate-900"
                >
                  Clear All
                </button>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {queuedFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {file.name}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {formatBytes(file.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() =>
                        setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Progress Bar */}
          {uploading && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  {progress < 85
                    ? 'Uploading files...'
                    : 'Extracting text & running AI job matching...'}
                </span>
                <span className="font-mono text-violet-700 tabular-nums">
                  {progress}%
                </span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-violet-600 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={uploading || queuedFiles.length === 0}
              onClick={handleUploadAndAnalyze}
              className="px-5 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              {uploading
                ? 'Analyzing Resumes...'
                : `Upload & Analyze (${queuedFiles.length})`}
            </button>
          </div>
        </div>
      )}

      {/* Batch Results */}
      {result && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Analysis Completed
          </h3>

          {result.succeeded.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {result.succeeded.map((item) => (
                <div
                  key={item.applicationId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {item.candidateName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {item.fileName}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-sm font-semibold text-violet-700 tabular-nums">
                      {item.overallScore}% Match
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectCandidate(item.applicationId)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                    >
                      View Analysis
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {result.failed.length > 0 && (
            <div className="space-y-2">
              {result.failed.map((f, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
                >
                  <span className="font-medium">{f.fileName}:</span> {f.error}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
