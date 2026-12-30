import React, { useState } from 'react';
import {
  LayoutDashboard,
  FolderTree,
  GraduationCap,
  FileText,
  FileSpreadsheet,
  MonitorCheck,
  ClipboardList,
  Database,
  Upload,
  Users,
  Search,
  Settings,
  ScrollText,
  Images,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FlaskConical,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Info,
} from 'lucide-react';
import { AdminRecord } from '../../types/admin';
import { isIsolatedAdminAdapterActive } from '../../services/adminDataService';

interface AdminLayoutProps {
  currentRoute: string;
  activeQueryTab?: string;
  adminRecord: AdminRecord;
  onNavigate: (route: string) => void;
  onLogout: () => void;
  syncNotice?: {
    type: 'error' | 'success' | 'info';
    message: string;
    details?: string[];
  } | null;
  onDismissSyncNotice?: () => void;
  onManualSync?: () => Promise<any> | void;
  isSyncingCloud?: boolean;
  children: React.ReactNode;
}

interface AdminNavItem {
  id: string;
  label: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
  section: 'core' | 'content' | 'system';
  phaseTag?: string;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', route: 'admin', icon: LayoutDashboard, section: 'core' },
  { id: 'categories', label: 'Categories', route: 'admin/categories', icon: FolderTree, section: 'core' },
  { id: 'exams', label: 'Manage Exams', route: 'admin/exams', icon: GraduationCap, section: 'core' },
  { id: 'papers', label: 'Previous Papers', route: 'admin/papers', icon: FileText, section: 'content', phaseTag: 'P2' },
  { id: 'omr-pyq', label: 'OMR PYQ', route: 'admin/papers/omr', icon: FileSpreadsheet, section: 'content', phaseTag: 'P2' },
  { id: 'cbt-pyq', label: 'CBT PYQ', route: 'admin/papers/cbt', icon: MonitorCheck, section: 'content', phaseTag: 'P3' },
  { id: 'mock-tests', label: 'Mock Tests', route: 'admin/mock-tests', icon: ClipboardList, section: 'content', phaseTag: 'P4' },
  { id: 'questions', label: 'Question Bank', route: 'admin/questions', icon: Database, section: 'content', phaseTag: 'P3' },
  { id: 'import', label: 'Bulk Import', route: 'admin/import', icon: Upload, section: 'content', phaseTag: 'P3' },
  { id: 'banners', label: 'Banner Management', route: 'admin/banners', icon: Images, section: 'content' },
  { id: 'users', label: 'Manage Users', route: 'admin/users', icon: Users, section: 'system' },
  { id: 'seo-settings', label: 'SEO Settings', route: 'admin/settings/seo', icon: Search, section: 'system' },
  { id: 'web-settings', label: 'Website Settings', route: 'admin/settings/website', icon: Settings, section: 'system' },
  { id: 'audit-logs', label: 'Audit Logs', route: 'admin/audit-logs', icon: ScrollText, section: 'system' },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentRoute,
  adminRecord,
  onNavigate,
  onLogout,
  syncNotice,
  onDismissSyncNotice,
  onManualSync,
  isSyncingCloud = false,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isolatedAdapter = isIsolatedAdminAdapterActive();

  const isRouteActive = (itemRoute: string) => {
    if (itemRoute === 'admin') return currentRoute === 'admin';
    if (itemRoute === 'admin/settings/seo') {
      return currentRoute === 'admin/settings' || currentRoute === 'admin/settings/seo';
    }
    return currentRoute === itemRoute || currentRoute.startsWith(`${itemRoute}/`);
  };

  const renderNavSection = (title: string, section: AdminNavItem['section']) => {
    const items = ADMIN_NAV_ITEMS.filter((i) => i.section === section);
    return (
      <div className="space-y-0.5">
        {!sidebarCollapsed && (
          <div className="px-3 pt-4 pb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(item.route);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate(item.route);
              }}
              title={sidebarCollapsed ? item.label : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1E1B4B] text-white'
                  : 'text-slate-700 hover:bg-indigo-50/70 hover:text-[#1E1B4B]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-200' : 'text-slate-500'}`} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!sidebarCollapsed && item.phaseTag && (
                <span
                  className={`text-[10px] font-mono font-bold ${
                    active ? 'text-indigo-200' : 'text-slate-400'
                  }`}
                >
                  {item.phaseTag}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col overflow-x-hidden max-w-full">
      {/* Top Isolated Environment Notice Bar */}
      {isolatedAdapter && (
        <div className="bg-[#1E1B4B] text-indigo-50 px-4 py-1.5 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 border-b border-indigo-950">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span>
              <strong>Isolated Local Test/Dev Adapter Active:</strong> All CMS edits, seed data, and audit logs stay in local dev storage. Production Firestore &amp; GA4 are untouched.
            </span>
          </div>
          <span className="font-mono text-[10px] text-indigo-200">PHASE 1 FOUNDATION</span>
        </div>
      )}

      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Open admin navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="flex items-center gap-2.5 cursor-pointer text-left min-w-0"
          >
            <div className="w-8 h-8 rounded-lg bg-[#1E1B4B] text-white flex items-center justify-center font-black text-xs shrink-0">
              OW
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 leading-tight truncate">
                OMRWallah Admin
              </div>
              <div className="text-[10px] font-semibold text-slate-500 leading-tight truncate">
                Super Admin CMS • V23
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {onManualSync && (
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={onManualSync}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-[#1E1B4B] text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
              title="Sync local catalog & seed data directly to cloud Firestore database"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin text-[#C2410C]' : 'text-[#1E1B4B]'}`}
              />
              <span className="hidden sm:inline">
                {isSyncingCloud ? 'Syncing...' : 'Sync to Cloud'}
              </span>
              <span className="sm:hidden">{isSyncingCloud ? '...' : 'Sync'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-[#1E1B4B] hover:border-indigo-200 cursor-pointer"
          >
            <span>View Student Site</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </button>

          <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-200 text-[#1E1B4B] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="hidden md:block text-right">
              <div className="text-xs font-bold text-slate-900 leading-tight">
                {adminRecord.displayName || 'Super Admin'}
              </div>
              <div className="text-[10px] text-slate-500 font-mono leading-tight">
                {adminRecord.email || adminRecord.uid.slice(0, 10)}
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden lg:flex flex-col bg-white border-r border-slate-200 transition-all duration-150 shrink-0 ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
        >
          <div className="flex-1 overflow-y-auto px-2.5 py-3">
            {renderNavSection('Overview & Catalog', 'core')}
            {renderNavSection('Exam Content (Phase 2–4)', 'content')}
            {renderNavSection('Platform & Security', 'system')}
          </div>

          <div className="p-2.5 border-t border-slate-200 space-y-1">
            <button
              type="button"
              onClick={onLogout}
              title="Logout"
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Logout</span>}
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Collapse Sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer Overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-2xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-64 max-w-[82vw] bg-white h-full flex flex-col border-r border-slate-200 shadow-2xl">
              <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
                <span className="font-extrabold text-sm text-[#1E1B4B]">Admin Navigation</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-2.5 py-2">
                {renderNavSection('Overview & Catalog', 'core')}
                {renderNavSection('Exam Content (Phase 2–4)', 'content')}
                {renderNavSection('Platform & Security', 'system')}
              </div>
              <div className="p-2.5 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace Surface */}
        <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full overflow-x-hidden">
          {/* Visible Admin Cloud Sync / Firestore Error Notice Banner */}
          {syncNotice && (
            <div
              role="status"
              className={`mb-6 p-4 rounded-xl border flex items-start justify-between gap-3 shadow-2xs ${
                syncNotice.type === 'error'
                  ? 'bg-rose-50 border-rose-300 text-rose-950'
                  : syncNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-indigo-50 border-indigo-300 text-indigo-950'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                {syncNotice.type === 'error' ? (
                  <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                ) : syncNotice.type === 'success' ? (
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1.5 min-w-0">
                  <div className="text-xs font-extrabold flex items-center gap-2">
                    <span>
                      {syncNotice.type === 'error'
                        ? 'Firestore Notice / Sync Failure'
                        : syncNotice.type === 'success'
                        ? 'Cloud Database Sync Succeeded'
                        : 'Cloud Database Status'}
                    </span>
                  </div>
                  <p className="text-xs font-medium leading-relaxed break-words">
                    {syncNotice.message}
                  </p>
                  {syncNotice.details && syncNotice.details.length > 0 && (
                    <ul className="text-[11px] list-disc list-inside space-y-0.5 text-slate-700 pt-1 font-mono">
                      {syncNotice.details.map((d, i) => (
                        <li key={i} className="break-all">
                          {d}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {syncNotice.type === 'error' && onManualSync && (
                  <button
                    type="button"
                    disabled={isSyncingCloud}
                    onClick={onManualSync}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] rounded-lg cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {isSyncingCloud ? 'Retrying...' : 'Retry Cloud Sync'}
                  </button>
                )}
                {onDismissSyncNotice && (
                  <button
                    type="button"
                    onClick={onDismissSyncNotice}
                    className="p-1 rounded-lg hover:bg-black/5 text-slate-500 cursor-pointer"
                    aria-label="Dismiss notice"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
};
