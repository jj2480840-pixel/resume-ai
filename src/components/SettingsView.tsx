import React, { useEffect, useState } from 'react';
import { Database, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { resumeApi } from '../lib/api';
import type { AuthUser, UserRole } from '../types/resumeai';

interface SettingsViewProps {
  currentUser: AuthUser;
}

export function SettingsView({ currentUser }: SettingsViewProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('hr');
  const [newDepartment, setNewDepartment] = useState('Talent Acquisition');
  const [creating, setCreating] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const loadTeam = async () => {
    if (currentUser.role !== 'admin') return;
    setLoadingUsers(true);
    try {
      const res = await resumeApi.listUsers();
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load team members.');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    void loadTeam();
  }, [currentUser.role]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resumeApi.createUser({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        department: newDepartment,
      });
      setUsers((prev) => [...prev, res.user]);
      setNotice(
        `Created ${res.user.role.toUpperCase()} account for ${res.user.email}. One-time recovery code: ${res.recoveryCode}`,
      );
      setNewName('');
      setNewEmail('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create team member.');
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    setError(null);
    try {
      await resumeApi.updateUserRole(userId, role);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role } : u)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleDeleteUser = async (userId: number) => {
    setError(null);
    try {
      await resumeApi.deleteUser(userId);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user.');
    }
  };

  const handleSeedSample = async () => {
    setSeeding(true);
    setError(null);
    setNotice(null);
    try {
      const res = await resumeApi.seedSample();
      if (res.seededJobs === 0) {
        setNotice('Workspace already contains recruitment records.');
      } else {
        setNotice(
          `Loaded ${res.seededJobs} sample jobs and ${res.seededCandidates} candidate profiles.`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to seed sample data.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Workspace Settings & Access Control
        </h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your profile, HR team permissions, and fair AI scoring governance.
        </p>
      </div>

      {/* Account Info */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
          Active Session Profile
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <p className="text-slate-500">Name</p>
            <p className="font-medium text-slate-900 mt-0.5">{currentUser.name}</p>
          </div>
          <div>
            <p className="text-slate-500">Email</p>
            <p className="font-medium text-slate-900 mt-0.5">{currentUser.email}</p>
          </div>
          <div>
            <p className="text-slate-500">Role & Department</p>
            <p className="font-medium text-slate-900 mt-0.5">
              {currentUser.role === 'admin' ? 'Administrator' : 'HR / Recruiter'} ·{' '}
              {currentUser.department}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 break-words">
          {notice}
        </div>
      )}

      {/* Admin Team Management */}
      {currentUser.role === 'admin' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-violet-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Team Access Management (Admin Only)
            </h3>
          </div>

          <form
            onSubmit={handleCreateUser}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end pb-6 border-b border-slate-100"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Email
              </label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="alex@company.com"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Temp Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="8+ chars"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Role
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="hr">HR / Recruiter</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{creating ? 'Adding...' : 'Add Member'}</span>
            </button>
          </form>

          {loadingUsers ? (
            <p className="text-xs text-slate-500">Loading team members...</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {u.name} {u.id === currentUser.id && '(You)'}
                    </p>
                    <p className="text-slate-500">
                      {u.email} · {u.department}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={u.role}
                      disabled={u.id === currentUser.id}
                      onChange={(e) =>
                        handleRoleChange(u.id, e.target.value as UserRole)
                      }
                      className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white disabled:opacity-60"
                    >
                      <option value="hr">HR / Recruiter</option>
                      <option value="admin">Administrator</option>
                    </select>
                    {u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u.id)}
                        aria-label={`Remove ${u.name}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Workspace Data & Ethical AI Policy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-slate-600" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Sample Recruitment Dataset
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Populate realistic sample job descriptions and analyzed candidate profiles if your workspace is currently empty.
          </p>
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedSample}
            className="px-4 py-2 text-xs font-medium text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            {seeding ? 'Loading...' : 'Load Sample Jobs & Candidates'}
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-violet-700" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Ethical AI & Bias Safeguards
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            ResumeAI strictly evaluates job-relevant skills, experience relevance, and educational qualifications. Protected characteristics (age, gender, religion, caste, or ethnicity) are excluded from ranking, and AI scores serve purely as decision support for human HR review.
          </p>
        </div>
      </div>
    </div>
  );
}
