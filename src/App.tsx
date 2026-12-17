import { useState } from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  FileBarChart2,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { AnalysisView } from './components/AnalysisView';
import { CandidateDetailView } from './components/CandidateDetailView';
import { CandidatesAndRankingView } from './components/CandidatesAndRankingView';
import { DashboardView } from './components/DashboardView';
import { JobsView } from './components/JobsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { UploadResumeView } from './components/UploadResumeView';
import { setAuthToken } from './lib/api';
import type { AuthUser } from './types/resumeai';

type NavTab =
  | 'dashboard'
  | 'jobs'
  | 'upload'
  | 'analysis'
  | 'candidates'
  | 'ranking'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'jobs', label: 'Job Management', Icon: Briefcase },
  { id: 'upload', label: 'Upload Resume', Icon: Upload },
  { id: 'analysis', label: 'Resume Analysis', Icon: BarChart3 },
  { id: 'candidates', label: 'Candidates', Icon: Users },
  { id: 'ranking', label: 'Ranking', Icon: Award },
  { id: 'reports', label: 'Reports', Icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedApplicationId, setSelectedApplicationId] = useState<number | null>(
    null,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setActiveTab('dashboard');
          setSelectedApplicationId(null);
        }}
      />
    );
  }

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setSelectedApplicationId(null);
    setActiveTab('dashboard');
  };

  const handleSelectNav = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedApplicationId(null);
    setMobileMenuOpen(false);
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200">
      <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center text-white shrink-0">
            <FileSearch className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            ResumeAI
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id && selectedApplicationId === null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectNav(id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/80 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-800 text-xs">
        <p className="font-medium text-white truncate">{user.name}</p>
        <p className="text-slate-400 truncate mt-0.5">
          {user.role === 'admin' ? 'Administrator' : 'HR / Recruiter'} ·{' '}
          {user.department}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shrink-0">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close menu backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-900/50"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
              <span className="font-medium text-slate-900">ResumeAI</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">
                {selectedApplicationId !== null
                  ? 'Candidate Profile'
                  : activeNavMeta?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectNav('upload')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-violet-700 rounded-lg hover:bg-violet-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Analyze Resume</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto">
          {selectedApplicationId !== null ? (
            <CandidateDetailView
              applicationId={selectedApplicationId}
              onBack={() => setSelectedApplicationId(null)}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              onNavigate={(tab) => handleSelectNav(tab)}
              onSelectCandidate={(id) => setSelectedApplicationId(id)}
            />
          ) : activeTab === 'jobs' ? (
            <JobsView />
          ) : activeTab === 'upload' ? (
            <UploadResumeView
              onSelectCandidate={(id) => setSelectedApplicationId(id)}
              onGoToJobs={() => handleSelectNav('jobs')}
            />
          ) : activeTab === 'analysis' ? (
            <AnalysisView
              onSelectCandidate={(id) => setSelectedApplicationId(id)}
            />
          ) : activeTab === 'candidates' ? (
            <CandidatesAndRankingView
              mode="candidates"
              onSelectCandidate={(id) => setSelectedApplicationId(id)}
            />
          ) : activeTab === 'ranking' ? (
            <CandidatesAndRankingView
              mode="ranking"
              onSelectCandidate={(id) => setSelectedApplicationId(id)}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              onSelectCandidate={(id) => setSelectedApplicationId(id)}
            />
          ) : (
            <SettingsView currentUser={user} />
          )}
        </main>
      </div>
    </div>
  );
}
