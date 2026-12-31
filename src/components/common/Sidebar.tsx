import React from 'react';
import {
  Home,
  GraduationCap,
  LayoutDashboard,
  FileEdit,
  Layers,
  FolderOpen,
  PenTool,
  Award,
  BarChart3,
  User,
  Settings,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Monitor,
  ClipboardList,
} from 'lucide-react';

interface SidebarProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenProModal?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRoute,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}) => {
  const menuItems = [
    { id: 'home', label: 'Home', href: '/', icon: Home },
    { id: 'dashboard', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { id: 'pyq', label: 'PYQ Library', href: '/pyq', icon: BookOpen },
    { id: 'cbt', label: 'CBT Tests', href: '/cbt', icon: Monitor },
    { id: 'mock-tests', label: 'Mock Tests', href: '/mock-tests', icon: ClipboardList },
    { id: 'creator', label: 'Create OMR', href: '/creator', icon: FileEdit },
    { id: 'templates', label: 'Templates', href: '/templates', icon: Layers },
    { id: 'saved', label: 'Saved Sheets', href: '/saved', icon: FolderOpen },
    { id: 'practice', label: 'Online OMR Practice', href: '/practice', icon: PenTool },
    { id: 'results', label: 'Results & Tests', href: '/results', icon: Award },
    { id: 'analytics', label: 'Analytics', href: '/analytics', icon: BarChart3 },
    { id: 'profile', label: 'Profile', href: '/profile', icon: User },
    { id: 'settings', label: 'Settings', href: '/settings', icon: Settings },
  ];

  return (
    <aside
      className={`hidden md:flex bg-white text-slate-700 flex-col justify-between border-r border-slate-200/90 transition-all duration-300 select-none flex-shrink-0 z-30 ${
        collapsed ? 'w-16 sm:w-20' : 'w-60 lg:w-64'
      } min-h-screen`}
    >
      {/* Top Workspace Header & Collapse Toggle */}
      <div>
        <div className="h-16 flex items-center justify-between px-3.5 sm:px-4 border-b border-slate-200/80">
          {!collapsed ? (
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-xl bg-[#235ee8] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-900 block truncate whitespace-nowrap">
                  Student Workspace
                </span>
                <span className="text-[10px] text-slate-500 font-medium block truncate">
                  OMRWallah Portal
                </span>
              </div>
            </div>
          ) : (
            <div className="w-full flex justify-center">
              <div
                className="w-8 h-8 rounded-xl bg-[#235ee8] text-white flex items-center justify-center"
                title="Student Workspace"
              >
                <GraduationCap className="w-4 h-4" />
              </div>
            </div>
          )}

          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="grid min-h-[44px] min-w-[44px] place-items-center rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#235ee8] transition-colors cursor-pointer shrink-0"
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              aria-label={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <nav aria-label="Workspace Navigation" className="p-3 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const routeAliases: Record<string, string[]> = {
              practice: ['practice', 'omr-practice'],
              results: ['results', 'tests', 'my-tests'],
              saved: ['saved', 'saved-sheets'],
              dashboard: ['dashboard', 'my-purchases'],
            };
            const isActive =
              currentRoute === item.id ||
              (routeAliases[item.id] || []).includes(currentRoute) ||
              (item.id === 'pyq' && currentRoute.startsWith('pyq/')) ||
              (item.id === 'cbt' && currentRoute.startsWith('cbt/')) ||
              (item.id === 'mock-tests' && currentRoute.startsWith('mock-tests/'));

            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate(item.id);
                  }
                }}
                title={collapsed ? item.label : undefined}
                className={`w-full flex min-h-[44px] items-center gap-3 px-3.5 py-2.5 rounded-xl font-semibold text-sm transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#235ee8] text-white font-bold shadow-xs'
                    : 'text-slate-600 hover:text-[#235ee8] hover:bg-[#eef3fd]'
                }`}
              >
                <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </a>
            );
          })}
        </nav>
      </div>

      {/* Bottom Free Student Platform Notice (Monetization Disabled) */}
      <div className="p-3 border-t border-slate-200/80">
        {!collapsed ? (
          <div className="bg-[#eef3fd] border border-[#c7d7f5] rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-[#235ee8] font-bold text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0 text-[#235ee8]" />
              <span>Free Tools &amp; Free Demos</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              OMR Sheet Creator, A4 PDFs, and Local PDF Practice are free. Exams with both PYQ and CBT live include 1 OMR demo + 1 CBT demo; exams with only one live mode include that mode’s demo; full PYQ/CBT access uses Test Pass.
            </p>
          </div>
        ) : (
          <div
            className="w-full p-2.5 rounded-xl bg-[#eef3fd] border border-[#c7d7f5] text-[#235ee8] flex items-center justify-center"
            title="Free OMR Tools & Free Demos Per Exam"
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
        )}
      </div>
    </aside>
  );
};
