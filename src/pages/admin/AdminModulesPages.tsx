import React, { useState } from 'react';
import {
  FileText,
  Database,
  ClipboardList,
  Upload,
  Users,
  Settings,
  ScrollText,
  Save,
  ShieldCheck,
  Clock,
  CheckCircle2,
  RefreshCw,
  Cloud,
} from 'lucide-react';
import {
  AdminRecord,
  AuditLogEntry,
  PlatformSettingsRecord,
} from '../../types/admin';
import { PLATFORM_CONFIG } from '../../config/platformConfig';

export const AdminSettingsModulePage: React.FC<{
  settings: PlatformSettingsRecord;
  initialTab: 'seo' | 'website';
  onSaveSettings: (next: Omit<PlatformSettingsRecord, 'updatedAt'>) => void;
  onManualSync?: () => Promise<any> | void;
  isSyncingCloud?: boolean;
  syncNotice?: any;
}> = ({ settings, initialTab, onSaveSettings, onManualSync, isSyncingCloud = false, syncNotice }) => {
  const [tab, setTab] = useState<'seo' | 'website'>(initialTab);
  const [siteTitle, setSiteTitle] = useState(settings.siteTitle);
  const [tagline, setTagline] = useState(settings.tagline);
  const [defaultSeoTitle, setDefaultSeoTitle] = useState(settings.defaultSeoTitle);
  const [defaultMetaDescription, setDefaultMetaDescription] = useState(
    settings.defaultMetaDescription
  );
  const [canonicalBaseUrl, setCanonicalBaseUrl] = useState(settings.canonicalBaseUrl);
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail);
  const [announcementBanner, setAnnouncementBanner] = useState(settings.announcementBanner);
  const [announcementEnabled, setAnnouncementEnabled] = useState(settings.announcementEnabled);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      siteTitle: siteTitle.trim() || 'OMRWallah',
      tagline: tagline.trim() || 'Practice Today. Perform Better Tomorrow.',
      defaultSeoTitle: defaultSeoTitle.trim(),
      defaultMetaDescription: defaultMetaDescription.trim(),
      canonicalBaseUrl: canonicalBaseUrl.trim() || 'https://omrwallah.in',
      supportEmail: supportEmail.trim(),
      announcementBanner: announcementBanner.trim(),
      announcementEnabled,
    });
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          {tab === 'seo' ? 'SEO Settings' : 'Website Settings'}
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Manage platform metadata and site configuration in the isolated test adapter.
        </p>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-bold">
        <button
          type="button"
          onClick={() => setTab('seo')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer ${
            tab === 'seo' ? 'bg-[#1E1B4B] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          SEO Settings
        </button>
        <button
          type="button"
          onClick={() => setTab('website')}
          className={`px-3 py-1.5 rounded-lg cursor-pointer ${
            tab === 'website' ? 'bg-[#1E1B4B] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Website Settings
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
      >
        {tab === 'seo' ? (
          <>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Default SEO Title</label>
              <input
                type="text"
                value={defaultSeoTitle}
                onChange={(e) => setDefaultSeoTitle(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Default Meta Description
              </label>
              <textarea
                rows={3}
                value={defaultMetaDescription}
                onChange={(e) => setDefaultMetaDescription(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Canonical Base URL</label>
              <input
                type="url"
                value={canonicalBaseUrl}
                onChange={(e) => setCanonicalBaseUrl(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Platform Brand Name</label>
                <input
                  type="text"
                  value={siteTitle}
                  onChange={(e) => setSiteTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Support Email</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Official Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Notice Banner Text (Optional)
              </label>
              <input
                type="text"
                value={announcementBanner}
                onChange={(e) => setAnnouncementBanner(e.target.value)}
                placeholder="Optional student announcement..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
              />
              <label className="mt-2 inline-flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={announcementEnabled}
                  onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                />
                <span>Enable student announcement banner</span>
              </label>
            </div>
          </>
        )}

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            Free Launch Mode: <strong>{!PLATFORM_CONFIG.monetizationEnabled ? 'Active (100% Free)' : 'Off'}</strong>
          </span>
          <button
            type="submit"
            className="px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Configuration</span>
          </button>
        </div>
      </form>

      {/* Cloud Database & CMS Rescue Sync Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#1E1B4B]" />
            <h2 className="text-sm font-extrabold text-slate-900">
              Cloud Database &amp; Catalog Seeding Sync
            </h2>
          </div>
          {onManualSync && (
            <button
              type="button"
              disabled={isSyncingCloud}
              onClick={onManualSync}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1E1B4B] hover:bg-[#312E81] text-white font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncingCloud ? 'animate-spin text-[#C2410C]' : 'text-indigo-200'}`}
              />
              <span>{isSyncingCloud ? 'Syncing to Cloud...' : 'Sync Local Data to Cloud'}</span>
            </button>
          )}
        </div>
        <p className="text-slate-600 leading-relaxed">
          Executes cloud seeding of bundled demonstration categories, exams, mock tests, and sample PYQ/CBT papers, plus rescues any locally authored drafts and questions directly into your live Firestore database (<code className="font-mono text-slate-900">ai-studio-omrwallah-...</code>).
        </p>
      </div>

      {tab === 'website' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2 text-[#1E1B4B] font-extrabold text-sm">
              <ShieldCheck className="w-4 h-4 text-[#C2410C]" />
              <span>Legal Governance &amp; Data Breach Readiness (Internal Reference)</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-bold text-[10px]">
              INTERNAL DRAFT — PENDING LEGAL REVIEW
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-600">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900">Public Policy Draft Status</div>
              <p className="leading-relaxed">
                Privacy Policy, Terms &amp; Conditions, and Copyright &amp; Content Removal Policy
                are clearly labeled as <em>Draft Policy Text — Pending Owner &amp; Qualified Legal Review</em>.
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-slate-900">IT Rules Grievance Contact &amp; SLA</div>
              <p className="leading-relaxed">
                Official email: <code className="font-mono font-bold text-slate-900">omrwallah@gmail.com</code>.
                Complaints acknowledged within <strong>24 hours</strong> and resolved within{' '}
                <strong>15 days</strong>.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-indigo-50/60 border border-indigo-200/80 space-y-2">
            <div className="font-bold text-[#1E1B4B]">
              Data Breach Response Plan (Internal Draft — DPDP Act, 2023 Preparation)
            </div>
            <p className="text-slate-700 leading-relaxed">
              Full internal SOP maintained at{' '}
              <code className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                docs/legal/DATA_BREACH_RESPONSE_DRAFT.md
              </code>
              . Incident stages: <strong>(1) Detection &amp; Triage</strong> (0–4h) →{' '}
              <strong>(2) Containment &amp; Token/Rule Revocation</strong> →{' '}
              <strong>(3) Impact Assessment</strong> (including Under-18/minor profile check) →{' '}
              <strong>(4) Affected User Notification</strong> →{' '}
              <strong>(5) Notification to the Data Protection Board of India</strong> (under DPDP
              Act, 2023 &amp; notified rules, with qualified legal counsel) and CERT-In review where
              applicable.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminAuditLogsPage: React.FC<{ logs: AuditLogEntry[] }> = ({ logs }) => {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Admin Audit Logs ({logs.length})
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Immutable log of Super Admin changes recorded in the isolated test adapter.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="md:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
          <span>Scroll horizontally to view all columns</span>
          <span aria-hidden="true">→</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-bold">Timestamp</th>
                <th className="py-3 px-4 font-bold">Action</th>
                <th className="py-3 px-4 font-bold">Summary</th>
                <th className="py-3 px-4 font-bold">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-[#1E1B4B] whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-slate-800 font-medium">{log.summary}</td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                    {log.actorEmail || log.actorUid}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    <ScrollText className="w-5 h-5 mx-auto mb-2 text-slate-300" />
                    No audit log entries recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const AdminUsersPage: React.FC<{ adminRecord: AdminRecord }> = ({ adminRecord }) => {
  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Manage Users &amp; Role Governance
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Role-based access architecture prepared for Super Admins, Students, and future Institute roles.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#1E1B4B] font-extrabold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>Active Super Admin Session</span>
          </div>
          <div className="text-xs space-y-1.5 text-slate-600">
            <div>
              Name: <strong className="text-slate-900">{adminRecord.displayName || 'Super Admin'}</strong>
            </div>
            <div>
              Email: <strong className="font-mono text-slate-900">{adminRecord.email || '—'}</strong>
            </div>
            <div className="break-all">
              UID: <code className="font-mono text-slate-900">{adminRecord.uid}</code>
            </div>
            <div>
              Role: <strong className="font-mono text-[#1E1B4B]">super_admin</strong>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-slate-800 font-extrabold text-sm">
            <Users className="w-4 h-4 text-[#1E1B4B]" />
            <span>Platform Roles Matrix</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-600">
            <li className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-900">super_admin</span>
              <span className="text-emerald-700 font-bold">Active (Phase 1)</span>
            </li>
            <li className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-900">student</span>
              <span className="text-emerald-700 font-bold">Active (100% Free)</span>
            </li>
            <li className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-500">institute_admin</span>
              <span className="text-slate-400 font-semibold">Inactive (Phase 5)</span>
            </li>
            <li className="flex items-center justify-between">
              <span className="font-mono font-bold text-slate-500">teacher</span>
              <span className="text-slate-400 font-semibold">Inactive (Phase 5)</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-600 space-y-1.5">
        <div className="font-bold text-slate-900">Production Student Directory Protection</div>
        <p>
          In Phase 1, the isolated local test adapter does not query or mutate live production <code className="font-mono">users</code> records. Full paginated student directory search and analytics will connect in Phase 2 after owner approval and rule deployment.
        </p>
      </div>
    </div>
  );
};

export const AdminRoadmapWorkspacePage: React.FC<{
  moduleKey: 'papers' | 'omr-pyq' | 'cbt-pyq' | 'paper-editor' | 'questions' | 'mock-tests' | 'import';
  onNavigate: (route: string) => void;
}> = ({ moduleKey, onNavigate }) => {
  const metaMap = {
    papers: {
      title: 'Previous Year Papers (PYQ Library)',
      phase: 'Phase 2',
      icon: FileText,
      desc: 'Upload official exam PDFs, enter answer keys, map subject sections, and publish OMR or CBT PYQs. Zero fabricated papers are seeded.',
      schema: 'papers, paperVersions, answerKeys',
    },
    'omr-pyq': {
      title: 'OMR PYQ Mode Manager',
      phase: 'Phase 2',
      icon: FileText,
      desc: 'Pair official previous-year question paper PDFs with interactive digital OMR sheets, timers, and answer key validation.',
      schema: 'papers (mode: "omr"), answerKeys',
    },
    'cbt-pyq': {
      title: 'CBT PYQ Mode Manager',
      phase: 'Phase 3',
      icon: Settings,
      desc: 'Manage computer-based test papers with bilingual English/Hindi question blocks, NTA-style palette states, and section locks.',
      schema: 'papers (mode: "cbt"), paperQuestions',
    },
    'paper-editor': {
      title: 'Create / Edit Exam Paper',
      phase: 'Phase 2',
      icon: FileText,
      desc: 'Guided paper publishing workflow with draft, review, publish, version history, and immutable published snapshots.',
      schema: 'papers, paperVersions',
    },
    questions: {
      title: 'Central Question Bank',
      phase: 'Phase 3',
      icon: Database,
      desc: 'Reusable bilingual question repository tagged by exam, subject, topic, difficulty, year, and verified explanations.',
      schema: 'questions, questionVersions',
    },
    'mock-tests': {
      title: 'Mock Tests Builder',
      phase: 'Phase 4',
      icon: ClipboardList,
      desc: 'Assemble full-length and sectional mock tests from the Central Question Bank with configurable duration and negative marking.',
      schema: 'papers (type: "mock"), paperQuestions',
    },
    import: {
      title: 'Bulk Question & Answer Key Import',
      phase: 'Phase 3',
      icon: Upload,
      desc: 'Validated CSV / JSON / Word-template bulk importer with preview diffs and duplicate detection before saving.',
      schema: 'questions, answerKeys, auditLogs',
    },
  };

  const info = metaMap[moduleKey];
  const Icon = info.icon;

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono font-bold text-[#1E1B4B] uppercase">
            Scheduled for {info.phase} • Schema Ready in Phase 1
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
            {info.title}
          </h1>
        </div>
        <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-[#1E1B4B] flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{info.desc}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E1B4B]" />
              <span>Phase 1 Foundation Complete</span>
            </div>
            <div className="text-slate-600 font-mono text-[11px]">
              Collections: {info.schema}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>Current Record Count</span>
            </div>
            <div className="text-slate-600">
              <strong className="text-slate-900 tabular-nums">0</strong> records (no fabricated placeholder papers or questions).
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('admin/exams')}
            className="px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-lg cursor-pointer"
          >
            Manage Exams Catalog
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-lg cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
