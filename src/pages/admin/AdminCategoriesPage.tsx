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
  RotateCcw,
} from 'lucide-react';
import { CategoryRecord, PublicationStatus } from '../../types/admin';
import { sanitizeSlugInput, slugifyText } from '../../services/adminDataService';

interface AdminCategoriesPageProps {
  categories: CategoryRecord[];
  examCountsByCategory: Record<string, number>;
  onSaveCategory: (
    input: Omit<CategoryRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => void;
  onUpdateStatus: (id: string, status: PublicationStatus) => void;
  onDeleteCategory: (id: string) => void;
  onResetSeed: () => void;
}

const ICON_OPTIONS = [
  'GraduationCap',
  'Landmark',
  'Train',
  'Microscope',
  'Building2',
  'Briefcase',
  'BookOpen',
  'Shield',
  'Scale',
  'Award',
];

export const AdminCategoriesPage: React.FC<AdminCategoriesPageProps> = ({
  categories,
  examCountsByCategory,
  onSaveCategory,
  onUpdateStatus,
  onDeleteCategory,
  onResetSeed,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PublicationStatus>('all');
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [hindiName, setHindiName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('GraduationCap');
  const [displayOrder, setDisplayOrder] = useState(1);
  const [seoTitle, setSeoTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [status, setStatus] = useState<PublicationStatus>('published');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setHindiName('');
    setSlug('');
    setDescription('');
    setIcon('GraduationCap');
    setDisplayOrder(categories.length + 1);
    setSeoTitle('');
    setMetaDescription('');
    setStatus('published');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (cat: CategoryRecord) => {
    setEditing(cat);
    setName(cat.name);
    setHindiName(cat.hindiName);
    setSlug(cat.slug);
    setDescription(cat.description);
    setIcon(cat.icon || 'GraduationCap');
    setDisplayOrder(cat.displayOrder);
    setSeoTitle(cat.seoTitle);
    setMetaDescription(cat.metaDescription);
    setStatus(cat.status);
    setFormError(null);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Category name is required.');
      return;
    }
    const cleanSlug = slugifyText(slug || name);
    if (!cleanSlug) {
      setFormError('A valid URL slug is required.');
      return;
    }
    const duplicate = categories.find(
      (c) => c.slug === cleanSlug && (!editing || c.id !== editing.id)
    );
    if (duplicate) {
      setFormError(`Slug "${cleanSlug}" is already used by "${duplicate.name}".`);
      return;
    }

    onSaveCategory({
      id: editing?.id,
      name: name.trim(),
      hindiName: hindiName.trim(),
      slug: cleanSlug,
      description: description.trim(),
      icon,
      displayOrder: Math.max(1, Number(displayOrder) || 1),
      seoTitle: seoTitle.trim() || `${name.trim()} Exams | OMRWallah`,
      metaDescription: metaDescription.trim() || description.trim(),
      status,
    });
    setShowModal(false);
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categories.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.hindiName.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });
  }, [categories, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Exam Categories
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Add, edit, publish, unpublish, or archive exam categories dynamically without editing code.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onResetSeed}
            className="px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer"
            title="Restore initial 6 categories and 27 exams in isolated test adapter"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Test Seed</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-3.5 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search categories by name, Hindi title, or slug..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1E1B4B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['all', 'published', 'draft', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 rounded-lg font-bold capitalize cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#1E1B4B] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Categories Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="md:hidden px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 flex items-center justify-between">
          <span>Scroll horizontally to view all columns</span>
          <span aria-hidden="true">→</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-bold">Order</th>
                <th className="py-3 px-4 font-bold">Category</th>
                <th className="py-3 px-4 font-bold">Slug</th>
                <th className="py-3 px-4 font-bold">Exams</th>
                <th className="py-3 px-4 font-bold">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-slate-500 tabular-nums">
                    #{cat.displayOrder}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{cat.name}</div>
                    {cat.hindiName && (
                      <div className="text-[11px] text-slate-500">{cat.hindiName}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600">/{cat.slug}</td>
                  <td className="py-3 px-4 font-bold text-slate-800 tabular-nums">
                    {examCountsByCategory[cat.id] || 0}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block text-[11px] font-bold uppercase tracking-wide ${
                        cat.status === 'published'
                          ? 'text-emerald-700'
                          : cat.status === 'draft'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {cat.status}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(cat)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-[#1E1B4B] cursor-pointer"
                        title="Edit category"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatus(
                            cat.id,
                            cat.status === 'published' ? 'draft' : 'published'
                          )
                        }
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-indigo-50 hover:text-[#1E1B4B] cursor-pointer"
                        title={cat.status === 'published' ? 'Unpublish (Draft)' : 'Publish'}
                      >
                        {cat.status === 'published' ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {cat.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(cat.id, 'archived')}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-amber-700 cursor-pointer"
                          title="Archive category"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {confirmDeleteId === cat.id ? (
                        <div className="flex items-center gap-1 ml-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteCategory(cat.id);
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
                          onClick={() => setConfirmDeleteId(cat.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete category"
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
                    No categories match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Category Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900">
                {editing ? `Edit Category — ${editing.name}` : 'Create Exam Category'}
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
                  <label className="block font-bold text-slate-700 mb-1">Category Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!editing) setSlug(slugifyText(e.target.value));
                    }}
                    placeholder="e.g. Teaching"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hindi Name</label>
                  <input
                    type="text"
                    value={hindiName}
                    onChange={(e) => setHindiName(e.target.value)}
                    placeholder="e.g. शिक्षक पात्रता परीक्षाएं"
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
                    placeholder="teaching"
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#1E1B4B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Icon</label>
                  <select
                    value={icon}
                    onChange={(e) => setIcon(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#1E1B4B]"
                  >
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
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
                  {editing ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
