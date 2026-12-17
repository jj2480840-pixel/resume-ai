import type {
  ApplicationStatus,
  AuthUser,
  CandidateDetail,
  CandidateListItem,
  DashboardMetrics,
  Job,
  JobStatus,
  UserRole,
} from '../types/resumeai';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (
    options.body &&
    typeof options.body === 'string' &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    if (contentType.includes('application/json')) {
      const errData = (await response.json()) as { error?: string };
      if (errData?.error) message = errData.error;
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export async function fetchAuthorizedBlobUrl(url: string): Promise<string> {
  const headers = new Headers();
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error('Unable to load resume file preview.');
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export interface UploadBatchResult {
  succeeded: Array<{
    applicationId: number;
    candidateName: string;
    fileName: string;
    overallScore: number;
  }>;
  failed: Array<{
    fileName: string;
    error: string;
  }>;
}

export function uploadResumesWithProgress(
  jobId: number,
  files: File[],
  onProgress: (percent: number) => void,
): Promise<UploadBatchResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('jobId', String(jobId));
    for (const file of files) {
      formData.append('files', file);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/resumes/upload');
    if (inMemoryToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemoryToken}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const pct = Math.min(85, Math.round((event.loaded / event.total) * 85));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      onProgress(100);
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as UploadBatchResult & {
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error('Unexpected server response during resume upload.'));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error occurred while uploading resumes.'));
    };

    xhr.send(formData);
  });
}

export const resumeApi = {
  authStatus: () => apiFetch<{ hasUsers: boolean }>('/api/auth/status'),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    department: string;
    seedSample?: boolean;
  }) =>
    apiFetch<{ token: string; recoveryCode: string; user: AuthUser }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (payload: {
    email: string;
    recoveryCode: string;
    newPassword: string;
  }) =>
    apiFetch<{ message: string; recoveryCode: string }>(
      '/api/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),
  dashboard: () => apiFetch<DashboardMetrics>('/api/dashboard'),
  seedSample: () =>
    apiFetch<{ seededJobs: number; seededCandidates: number }>(
      '/api/workspace/seed-sample',
      { method: 'POST' },
    ),
  listJobs: (params?: { status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    return apiFetch<{ jobs: Job[] }>(`/api/jobs?${sp.toString()}`);
  },
  createJob: (payload: {
    title: string;
    department: string;
    experienceRequired: string;
    requiredSkills: string[];
    qualifications: string;
    description: string;
    status: JobStatus;
  }) =>
    apiFetch<{ job: Job }>('/api/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateJob: (
    id: number,
    payload: {
      title: string;
      department: string;
      experienceRequired: string;
      requiredSkills: string[];
      qualifications: string;
      description: string;
      status: JobStatus;
    },
  ) =>
    apiFetch<{ job: Job }>(`/api/jobs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteJob: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/jobs/${id}`, { method: 'DELETE' }),
  listCandidates: (params?: {
    jobId?: number | null;
    status?: string;
    minScore?: number;
    q?: string;
    sortBy?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.jobId) sp.set('jobId', String(params.jobId));
    if (params?.status) sp.set('status', params.status);
    if (params?.minScore) sp.set('minScore', String(params.minScore));
    if (params?.q) sp.set('q', params.q);
    if (params?.sortBy) sp.set('sortBy', params.sortBy);
    return apiFetch<{ candidates: CandidateListItem[] }>(
      `/api/candidates?${sp.toString()}`,
    );
  },
  getCandidateDetail: (applicationId: number) =>
    apiFetch<{ candidate: CandidateDetail }>(`/api/candidates/${applicationId}`),
  updateApplicationStatus: (applicationId: number, status: ApplicationStatus) =>
    apiFetch<{ ok: boolean; status: ApplicationStatus }>(
      `/api/applications/${applicationId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
    ),
  addComment: (applicationId: number, commentText: string) =>
    apiFetch<{ comment: CandidateDetail['comments'][number] }>(
      `/api/applications/${applicationId}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ commentText }),
      },
    ),
  reanalyzeApplication: (applicationId: number, jobId?: number) =>
    apiFetch<{ ok: boolean }>(`/api/applications/${applicationId}/reanalyze`, {
      method: 'POST',
      body: JSON.stringify(jobId ? { jobId } : {}),
    }),
  deleteApplication: (applicationId: number) =>
    apiFetch<{ ok: boolean }>(`/api/applications/${applicationId}`, {
      method: 'DELETE',
    }),
  listUsers: () => apiFetch<{ users: AuthUser[] }>('/api/users'),
  createUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department: string;
  }) =>
    apiFetch<{ user: AuthUser; recoveryCode: string }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUserRole: (id: number, role: UserRole) =>
    apiFetch<{ ok: boolean }>(`/api/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  deleteUser: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/users/${id}`, { method: 'DELETE' }),
};
