import React from 'react';
import {
  FolderTree,
  GraduationCap,
  FileText,
  FileSpreadsheet,
  MonitorCheck,
  ClipboardList,
  Database,
  Users,
  CheckCircle2,
  Plus,
  Upload,
  Lock,
  Activity,
  RefreshCw,
  CloudUpload,
} from 'lucide-react';
import { AdminDashboardStats, AuditLogEntry } from '../../types/admin';
import { PLATFORM_CONFIG } from '../../config/platformConfig';

interface AdminDashboardPageProps {
  stats: AdminDashboardStats;
  recentLogs: AuditLogEntry[];
  onNavigate: (route: string) => void;
  onManualSync?: () => Promise<any> | void;
  isSyncingCloud?: boolean;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  stats,
  recentLogs,
  onNavigate,
  onManualSync,
  isSyncingCloud = false,
}) => {
  const kpiCards = [
    {
      label: 'Exam Categories',
      value: stats.totalCategories,
      sub: `${stats.publishedCategories} published`,
      icon: FolderTree,
      route: 'admin/categories',
    },
    {
      label: 'Configured Exams',
      value: stats.totalExams,
      sub: `${stats.publishedExams} published`,
      icon: GraduationCap,
      route: 'admin/exams',
    },
    {
      label: 'Total Papers',
      value: stats.totalPapers,
      sub: `${stats.publishedPapers} published • ${stats.draftPapers} draft`,
      icon: FileText,
      route: 'admin/papers',
    },
    {
      label: 'OMR / CBT PYQs',
      value: stats.omrPapers + stats.cbtPapers,
      sub: `${stats.omrPapers} OMR • ${stats.cbtPapers} CBT`,
      icon: MonitorCheck,
      route: 'admin/papers',
    },
    {
      label: 'Mock Tests',
      value: stats.mockTests,
      sub: 'Published & draft mocks',
      icon: ClipboardList,
      route: 'admin/mock-tests',
    },
    {
      label: 'Question Bank',
      value: stats.questionBankCount,
      sub: 'Central bilingual bank',
      icon: Database,
      route: 'admin/questions',
    },
    {
      label: 'Registered Students',
      value: stats.registeredStudents,
      sub: 'Live directory in Phase 5',
      icon: Users,
      route: 'admin/users',
    },
    {
      label: 'Completed Attempts',
      value: stats.completedAttempts,
      sub: 'Local practice records',
      icon: CheckCircle2,
      route: 'admin/audit-logs',
    },
  ];

  const quickActions = [
    { label: 'Add Category', route: 'admin/categories', icon: FolderTree, active: true },
    { label: 'Add Exam', route: 'admin/exams', icon: GraduationCap, active: true },
    { label: 'Add OMR PYQ', route: 'admin/papers/new', icon: FileSpreadsheet, active: true },
    { label: 'Add CBT PYQ', route: 'admin/papers/cbt/new', icon: MonitorCheck, active: true },
    { label: 'Create Mock Test', route: 'admin/mock-tests/new', icon: ClipboardList, active: true },
    { label: 'Add Question', route: 'admin/questions', icon: Database, active: true },
    { label: 'Bulk Import', route: 'admin/import', icon: Upload, active: true },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Super Admin Dashboard
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Real database counts only — manage dynamic exam categories, exams, SEO settings, and platform governance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onManualSync && (
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={onManualSync}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-bold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
              title="Upload local papers, questions, exams and seed catalog to cloud Firestore"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin text-[#C2410C]' : 'text-indigo-200'}`}
              />
              <span>{isSyncingCloud ? 'Syncing to Cloud...' : 'Sync Local Data to Cloud'}</span>
            </button>
          )}
          <div className="text-xs font-semibold text-[#1E1B4B] bg-indigo-50 border border-indigo-200/80 rounded-lg px-3 py-1.5">
            Student Launch Mode: 100% Free
          </div>
        </div>
      </div>

      {/* Real Database Counts Grid */}
      <section aria-label="Platform Statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.route)}
              className="bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-4 text-left transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                <Icon className="w-4 h-4 text-[#1E1B4B] shrink-0" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">{card.value}</div>
              <div className="text-[11px] font-medium text-slate-500">{card.sub}</div>
            </button>
          );
        })}
      </section>

      {/* Quick Actions */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Quick Actions</h2>
            <p className="text-xs text-slate-500">
              Jump directly to active Super Admin CMS tools across Categories, Exams, OMR/CBT Papers, Mock Tests, Question Bank, and Bulk Import.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                onClick={() => onNavigate(action.route)}
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                  action.active
                    ? 'bg-[#1E1B4B] hover:bg-[#312E81] text-white border-[#1E1B4B]'
                    : 'bg-slate-50 hover:bg-indigo-50/70 text-slate-700 border-slate-200'
                }`}
              >
                {action.active ? (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
          {onManualSync && (
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={onManualSync}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer bg-indigo-50 hover:bg-indigo-100 text-[#1E1B4B] border-indigo-300 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin text-[#C2410C]' : 'text-[#1E1B4B]'}`}
              />
              <span className="truncate">{isSyncingCloud ? 'Syncing...' : 'Sync to Cloud'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Bottom Split: Recent Audit Activity & Future Modules Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#1E1B4B]" />
              <h2 className="text-sm font-extrabold text-slate-900">Recent Admin Activity</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin/audit-logs')}
              className="text-xs font-bold text-[#1E1B4B] hover:underline cursor-pointer"
            >
              View All Logs
            </button>
          </div>

          {recentLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No admin mutations recorded yet in this isolated session. Create or edit a category or exam to see live audit records.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{log.summary}</div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {log.action} • {log.actorEmail || log.actorUid}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-500" />
            <h2 className="text-sm font-extrabold text-slate-900">Architecture Feature Flags</h2>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200/80">
              <div className="font-bold text-[#1E1B4B]">Free OMR Tools + Test Pass</div>
              <div className="text-[11px] text-slate-600 mt-0.5">
                Active — OMR tools, Local PDF practice, and 1 demo paper per exam are free; remaining PYQ/CBT papers require Test Pass.
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">Institute / Multi-Tenant Module</span>
                <span className="text-[10px] font-mono font-bold text-slate-500">
                  {PLATFORM_CONFIG.institutesEnabled ? 'ENABLED' : 'INACTIVE'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Schema prepared (<code className="font-mono">organizations</code>, <code className="font-mono">memberships</code>, <code className="font-mono">batches</code>). UI disabled in Phase 1.
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">Subscriptions &amp; Monetization</span>
                <span className="text-[10px] font-mono font-bold text-slate-500">
                  {PLATFORM_CONFIG.monetizationEnabled ? 'ENABLED' : 'INACTIVE'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                No payment gateways, checkout buttons, or student locks active in Phase 1.
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
