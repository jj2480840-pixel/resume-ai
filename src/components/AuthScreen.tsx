import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  FileSearch,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { resumeApi, setAuthToken } from '../lib/api';
import type { AuthUser } from '../types/resumeai';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser) => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [hasUsers, setHasUsers] = useState<boolean | null>(null);
  const [mode, setMode] = useState<AuthMode>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('Talent Acquisition');
  const [seedSample, setSeedSample] = useState(true);

  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [pendingSession, setPendingSession] = useState<{
    user: AuthUser;
    recoveryCode: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    resumeApi
      .authStatus()
      .then((res) => {
        if (!active) return;
        setHasUsers(res.hasUsers);
        if (!res.hasUsers) {
          setMode('register');
        }
      })
      .catch(() => {
        if (active) setHasUsers(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await resumeApi.login({ email, password });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else if (mode === 'register') {
        const res = await resumeApi.register({
          name,
          email,
          password,
          department,
          seedSample,
        });
        setAuthToken(res.token);
        setPendingSession({ user: res.user, recoveryCode: res.recoveryCode });
      } else {
        const res = await resumeApi.forgotPassword({
          email,
          recoveryCode: recoveryCodeInput,
          newPassword,
        });
        setNotice(
          `${res.message} New recovery code: ${res.recoveryCode}`,
        );
        setRecoveryCodeInput('');
        setNewPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  if (pendingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-lg bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Save Your Recovery Code
              </h1>
              <p className="text-xs text-slate-500">
                Account created as {pendingSession.user.role === 'admin' ? 'Administrator' : 'HR Recruiter'}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            Store this one-time recovery code safely. You will need it if you ever reset your password on this workspace.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-3 mb-6">
            <code className="font-mono text-base font-semibold tracking-wider text-slate-900">
              {pendingSession.recoveryCode}
            </code>
            <button
              type="button"
              onClick={() => handleCopyCode(pendingSession.recoveryCode)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAuthenticated(pendingSession.user)}
            className="w-full py-2.5 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-2"
          >
            <span>Continue to ResumeAI</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      {/* Left Brand / Context Panel */}
      <div className="lg:col-span-5 bg-slate-900 text-white p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2.5 mb-12">
            <div className="w-9 h-9 rounded-lg bg-violet-600 flex items-center justify-center text-white">
              <FileSearch className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">
              ResumeAI
            </span>
          </div>

          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight leading-tight mb-4 max-w-md">
            Structured resume intelligence for modern HR teams.
          </h1>
          <p className="text-slate-300 text-sm lg:text-base leading-relaxed max-w-md mb-10">
            Analyze PDF and DOCX resumes, evaluate semantic alignment against job descriptions, rank candidates transparently, and export audit-ready reports.
          </p>

          <div className="space-y-4 border-t border-slate-800 pt-8 max-w-md">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">
                  Fair, Explainable Evaluation
                </p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Scores focus strictly on skills, experience, and qualifications while keeping human HR reviewers in control.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">
                  Role-Based Team Workspace
                </p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Separate Administrator governance and HR Recruiter workflows for job openings, ranking, and review notes.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400 mt-10">
          ResumeAI · Company Resume Analyzer
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
          <div className="mb-6">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {hasUsers === false
                ? 'Set up Admin Workspace'
                : mode === 'login'
                  ? 'Sign in to ResumeAI'
                  : mode === 'register'
                    ? 'Create HR Account'
                    : 'Reset Password'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {hasUsers === false
                ? 'Create the first Administrator account to initialize your recruitment workspace.'
                : mode === 'login'
                  ? 'Access job openings, candidate rankings, and AI resume reports.'
                  : mode === 'register'
                    ? 'Register as an HR Recruiter to analyze and review candidates.'
                    : 'Use your registered email and recovery code to set a new password.'}
            </p>
          </div>

          {hasUsers !== false && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'forgot'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Forgot Password
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 break-words">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Talent Acquisition"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="hr@company.com"
                  className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                />
              </div>
            </div>

            {mode !== 'forgot' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'
                    }
                    className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Recovery Code
                  </label>
                  <input
                    type="text"
                    required
                    value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-600/20 focus:border-violet-600"
                  />
                </div>
              </>
            )}

            {mode === 'register' && hasUsers === false && (
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={seedSample}
                  onChange={(e) => setSeedSample(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-violet-600 focus:ring-violet-600"
                />
                <span className="text-xs text-slate-600 leading-relaxed">
                  Load sample job openings and pre-analyzed candidate profiles so you can explore rankings and reports immediately.
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading || hasUsers === null}
              className="w-full py-2.5 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 mt-2"
            >
              {mode === 'register' && <UserPlus className="w-4 h-4" />}
              <span>
                {loading
                  ? 'Processing...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                      ? hasUsers === false
                        ? 'Create Admin Account'
                        : 'Create HR Account'
                      : 'Update Password'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
