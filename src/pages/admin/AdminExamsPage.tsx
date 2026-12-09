import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Archive,
  X,
} from 'lucide-react';
import {
  CategoryRecord,
  ExamMode,
  ExamRecord,
  PublicationStatus,
} from '../../types/admin';
import { sanitizeSlugInput, slugifyText } from '../../services/adminDataService';

interface AdminExamsPageProps {
  exams: ExamRecord[];
  categories: CategoryRecord[];
  onSaveExam: (
    input: Omit<ExamRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => void;
  onUpdateStatus: (id: string, status: PublicationStatus) => void;
  onDeleteExam: (id: string) => void;
}

const ALL_MODES: { id: ExamMode; label: string }[] = [
  { id: 'omr', label: 'OMR Practice' },
  { id: 'cbt', label: 'CBT Interface' },
  { id: 'pyq', label: 'Previous Papers (PYQ)' },
  { id: 'mock', label: 'Mock Tests' },
];

const EXAM_ICONS = [
  'GraduationCap',
  'Landmark',
  'Train',
  'Microscope',
  'Atom',
  'Building2',
  'Shield',
  'Briefcase',
  'Scale',
  'BookOpen',
  'FileSpreadsheet',
  'Wrench',
  'Sliders',
];

export const AdminExamsPage: React.FC<AdminExamsPageProps> = ({
  exams,
  categories,
  onSaveExam,
  onUpdateStatus,
  onDeleteExam,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PublicationStatus>('all');
  const [editing, setEditing] = useState<ExamRecord | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Full 18-field exam form state
  const [name, setName] = useState('');
  const [hindiName, setHindiName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [shortName, setShortName] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('GraduationCap');
  const [featuredImage, setFeaturedImage] = useState('');
  const [supportedModes, setSupportedModes] = useState<ExamMode[]>(['omr', 'mock', 'pyq']);
  const [subjectsText, setSubjectsText] = useState('');
  const [defaultDurationMinutes, setDefaultDurationMinutes] = useState(120);
  const [defaultMarkingCorrect, setDefaultMarkingCorrect] = useState(1);
  const [defaultMarkingWrong, setDefaultMarkingWrong] = useState(0);
  const [seoTitle, setSeoTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState(1);
  const [status, setStatus] = useState<PublicationStatus>('published');

  const categoryMap = useMemo(() => {
    const map: Record<string, CategoryRecord> = {};
    for (const c of categories) map[c.id] = c;
    return map;
  }, [categories]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setHindiName('');
    setEnglishName('');
    setShortName('');
    setSlug('');
    setCategoryId(categories[0]?.id || '');
    setDescription('');
    setIcon('GraduationCap');
    setFeaturedImage('');
    setSupportedModes(['omr', 'mock', 'pyq']);
    setSubjectsText('');
    setDefaultDurationMinutes(120);
    setDefaultMarkingCorrect(4);
    setDefaultMarkingWrong(-1);
    setSeoTitle('');
    setMetaDescription('');
    setDisplayOrder(exams.length + 1);
    setStatus('published');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (exam: ExamRecord) => {
    setEditing(exam);
    setName(exam.name);
    setHindiName(exam.hindiName);
    setEnglishName(exam.englishName);
    setShortName(exam.shortName);
    setSlug(exam.slug);
    setCategoryId(exam.categoryId);
    setDescription(exam.description);
    setIcon(exam.icon || 'GraduationCap');
    setFeaturedImage(exam.featuredImage || '');
    setSupportedModes(exam.supportedModes || ['omr']);
    setSubjectsText((exam.subjects || []).join(', '));
    setDefaultDurationMinutes(exam.defaultDurationMinutes);
    setDefaultMarkingCorrect(exam.defaultMarkingCorrect);
    setDefaultMarkingWrong(exam.defaultMarkingWrong);
    setSeoTitle(exam.seoTitle);
    setMetaDescription(exam.metaDescription);
    setDisplayOrder(exam.displayOrder);
    setStatus(exam.status);
    setFormError(null);
    setShowModal(true);
  };

  const toggleMode = (mode: ExamMode) => {
    setSupportedModes((prev) =>
      prev.includes(mode) ? prev.filter((m) => m !== mode) : [...prev, mode]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Exam name is required.');
      return;
    }
    if (!categoryId) {
      setFormError('Select a parent category.');
      return;
    }
    const cleanSlug = slugifyText(slug || name);
    if (!cleanSlug) {
      setFormError('A valid URL slug is required.');
      return;
    }
    const duplicate = exams.find(
      (ex) => ex.slug === cleanSlug && (!editing || ex.id !== editing.id)
    );
    if (duplicate) {
      setFormError(`Slug "${cleanSlug}" is already used by "${duplicate.name}".`);
      return;
    }
    if (supportedModes.length === 0) {
      setFormError('Select at least one supported exam mode.');
      return;
    }

    const subjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onSaveExam({
      id: editing?.id,
      name: name.trim(),
      hindiName: hindiName.trim(),
      englishName: englishName.trim() || name.trim(),
      shortName: shortName.trim() || name.trim(),
      slug: cleanSlug,
      categoryId,
      description: description.trim(),
      icon,
      featuredImage: featuredImage.trim(),
      supportedModes,
      subjects,
      defaultDurationMinutes: Math.max(5, Number(defaultDurationMinutes) || 60),
      defaultMarkingCorrect: Number(defaultMarkingCorrect) || 1,
      defaultMarkingWrong: Number(defaultMarkingWrong) || 0,
      seoTitle: seoTitle.trim() || `${name.trim()} OMR Practice & Mock Tests | OMRWallah`,
      metaDescription: metaDescription.trim() || description.trim(),
      displayOrder: Math.max(1, Number(displayOrder) || 1),
      status,
    });
    setShowModal(false);
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((ex) => {
      if (categoryFilter !== 'all' && ex.categoryId !== categoryFilter) return false;
      if (statusFilter !== 'all' && ex.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.englishName.toLowerCase().includes(q) ||
        ex.hindiName.toLowerCase().includes(q) ||
        ex.shortName.toLowerCase().includes(q) ||
        ex.slug.toLowerCase().includes(q)
      );
    });
  }, [exams, categoryFilter, statusFilter, searchQuery]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Manage Exams ({exams.length})
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Configure bilingual titles, slugs, exam modes, subjects, default durations, marking schemes, and SEO metadata without code edits.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-3.5 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Exam</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search exams by English/Hindi name, short name, or slug..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1E1B4B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-[140px] max-w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
          >
            <option value="all">All Categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PublicationStatus)}
            className="flex-1 sm:flex-none min-w-[125px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-700 focus:outline-none focus:border-[#1E1B4B]"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Exams Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="md:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
          <span>Scroll horizontally to view all columns</span>
          <span aria-hidden="true">→</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-bold">Exam</th>
                <th className="py-3 px-4 font-bold">Category</th>
                <th className="py-3 px-4 font-bold">Modes</th>
                <th className="py-3 px-4 font-bold">Defaults</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">
                      {ex.name}{' '}
                      <span className="font-mono text-[10px] text-slate-400">/{ex.slug}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{ex.hindiName || ex.englishName}</div>
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-700">
                    {categoryMap[ex.categoryId]?.name || 'Unassigned'}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] uppercase text-slate-600">
                    {ex.supportedModes.join(' • ')}
                  </td>
                  <td className="py-3 px-4 text-[11px] text-slate-600 tabular-nums">
                    <div>{ex.defaultDurationMinutes} mins</div>
                    <div className="font-mono text-slate-500">
                      +{ex.defaultMarkingCorrect} / {ex.defaultMarkingWrong}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wide ${
                        ex.status === 'published'
                          ? 'text-emerald-700'
                          : ex.status === 'draft'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(ex)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-[#1E1B4B] cursor-pointer"
                        title="Edit exam"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatus(
                            ex.id,
                            ex.status === 'published' ? 'draft' : 'published'
                          )
                        }
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-[#1E1B4B] cursor-pointer"
                        title={ex.status === 'published' ? 'Unpublish' : 'Publish'}
                      >
                        {ex.status === 'published' ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {ex.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(ex.id, 'archived')}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-amber-700 cursor-pointer"
                          title="Archive exam"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {confirmDeleteId === ex.id ? (
                        <div className="flex items-center gap-1 ml-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteExam(ex.id);
                            }}
                            className="px-2 py-1 bg-rose-600 text-white text-[11px] font-bold rounded cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 bg-slate-100 text-slate-700 text-[11px] font-bold rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ex.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete exam"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No exams match your filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Exam Modal (All 18 Required Fields) */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900">
                {editing ? `Edit Exam — ${editing.name}` : 'Create New Exam'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Display Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!editing) {
                        setSlug(slugifyText(e.target.value));
                        if (!shortName) setShortName(e.target.value);
                      }
                    }}
                    placeholder="e.g. CTET"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Short Name *</label>
                  <input
                    type="text"
                    required
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    placeholder="e.g. CTET"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full English Name</label>
                  <input
                    type="text"
                    value={englishName}
                    onChange={(e) => setEnglishName(e.target.value)}
                    placeholder="e.g. Central Teacher Eligibility Test"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hindi Name</label>
                  <input
                    type="text"
                    value={hindiName}
                    onChange={(e) => setHindiName(e.target.value)}
                    placeholder="e.g. केंद्रीय शिक्षक पात्रता परीक्षा"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">URL Slug *</label>
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(sanitizeSlugInput(e.target.value))}
                    onBlur={(e) => setSlug(slugifyText(e.target.value))}
                    placeholder="ctet"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1E1B4B]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Icon</label>
                  <select
                    value={icon}
                    onChange={(e) => setIcon(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1E1B4B]"
                  >
                    {EXAM_ICONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Featured Image URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={featuredImage}
                    onChange={(e) => setFeaturedImage(e.target.value)}
                    placeholder="/images/omr/neet-180-questions-omr-sheet-preview.png"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Subjects (Comma-Separated)
                  </label>
                  <input
                    type="text"
                    value={subjectsText}
                    onChange={(e) => setSubjectsText(e.target.value)}
                    placeholder="Physics, Chemistry, Biology"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Supported Exam Modes *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_MODES.map((m) => {
                    const checked = supportedModes.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMode(m.id)}
                        className={`px-3 py-2 rounded-lg border font-bold text-left cursor-pointer transition-colors ${
                          checked
                            ? 'bg-indigo-50 border-[#1E1B4B] text-[#1E1B4B]'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Duration (Mins)</label>
                  <input
                    type="number"
                    min={5}
                    max={360}
                    value={defaultDurationMinutes}
                    onChange={(e) => setDefaultDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correct Marks (+)</label>
                  <input
                    type="number"
                    step="0.25"
                    min={0.25}
                    value={defaultMarkingCorrect}
                    onChange={(e) => setDefaultMarkingCorrect(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Wrong Penalty (-)</label>
                  <input
                    type="number"
                    step="0.01"
                    max={0}
                    value={defaultMarkingWrong}
                    onChange={(e) => setDefaultMarkingWrong(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">SEO Title</label>
                  <input
                    type="text"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Publication Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PublicationStatus)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1E1B4B]"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">SEO Meta Description</label>
                <textarea
                  rows={2}
                  value={metaDescription}
                  onChange={(e) => setMetaDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold rounded-lg cursor-pointer"
                >
                  {editing ? 'Save Exam Changes' : 'Create Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
