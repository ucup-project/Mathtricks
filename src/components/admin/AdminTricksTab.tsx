import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Trick } from '../../types';
import { TrickSheetImportModal } from './TrickSheetImportModal';
import {
  parseCorrectAnswersList,
  serializeCorrectAnswersList,
} from '../../utils/answerCheck';
import { sortCategories } from '../../utils/course';
import {
  extractYoutubeId,
  getYoutubeEmbedUrl,
  getYoutubeThumbnailUrl,
} from '../../utils/youtube';

export function AdminTricksTab() {
  const {
    categories,
    tricks,
    createCategory,
    createTrick,
    updateTrick,
    deleteTrick,
  } = useApp();

  const orderedCategories = useMemo(() => sortCategories(categories), [categories]);
  const currentFreeCount = useMemo(() => tricks.filter((t) => t.is_free).length, [tricks]);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>(() => orderedCategories[0]?.id ?? '');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [correctAnswers, setCorrectAnswers] = useState<string[]>(['']);
  const [isFree, setIsFree] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);

  // Quick inline new category creation
  const [addingCategory, setAddingCategory] = useState(false);
  const [quickCategoryName, setQuickCategoryName] = useState('');

  // Table filter, import modal & delete confirmation
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCatId, setFilterCatId] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);

  const parsedVideoId = extractYoutubeId(youtubeUrl);
  const previewThumb = getYoutubeThumbnailUrl(youtubeUrl);
  const previewEmbed = getYoutubeEmbedUrl(youtubeUrl);

  const effectiveCategoryId =
    categoryId && categories.some((c) => c.id === categoryId)
      ? categoryId
      : orderedCategories[0]?.id ?? '';

  const filteredTricks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tricks
      .filter((t) => {
        if (filterCatId !== 'all' && t.category_id !== filterCatId) return false;
        if (q && !`${t.title} ${t.description}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title));
  }, [filterCatId, searchQuery, tricks]);

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setYoutubeUrl('');
    setCorrectAnswers(['']);
    setIsFree(false);
    setFormError(null);
    setShowEmbedPreview(false);
  }

  function startEdit(trick: Trick) {
    const parsedAnswers = parseCorrectAnswersList(trick.correct_answer);
    setEditingId(trick.id);
    setTitle(trick.title);
    setCategoryId(trick.category_id);
    setYoutubeUrl(trick.youtube_url);
    setCorrectAnswers(parsedAnswers.length > 0 ? parsedAnswers : ['']);
    setIsFree(trick.is_free);
    setFormError(null);
    setShowEmbedPreview(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAnswerOptionChange(index: number, value: string) {
    setCorrectAnswers((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  }

  function handleAddAnswerOption() {
    setCorrectAnswers((prev) => [...prev, '']);
  }

  function handleRemoveAnswerOption(index: number) {
    setCorrectAnswers((prev) => {
      if (prev.length <= 1) return [''];
      return prev.filter((_, idx) => idx !== index);
    });
  }

  async function handleQuickCreateCategory() {
    const trimmed = quickCategoryName.trim();
    if (!trimmed) return;
    const created = await createCategory(trimmed);
    if (created) {
      setCategoryId(created.id);
      setQuickCategoryName('');
      setAddingCategory(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Trick title is required.');
      return;
    }
    if (!effectiveCategoryId) {
      setFormError('Please select a module category first.');
      return;
    }
    if (!parsedVideoId) {
      setFormError(
        'Invalid YouTube URL. Use youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/...'
      );
      return;
    }

    setSaving(true);
    try {
      const serializedCorrectAnswer = serializeCorrectAnswersList(correctAnswers);
      const ok = editingId
        ? await updateTrick(editingId, {
            title,
            category_id: effectiveCategoryId,
            description: '',
            youtube_url: youtubeUrl,
            is_free: isFree,
            correct_answer: serializedCorrectAnswer,
          })
        : await createTrick({
            title,
            category_id: effectiveCategoryId,
            description: '',
            youtube_url: youtubeUrl,
            is_free: isFree,
            correct_answer: serializedCorrectAnswer,
          });

      if (ok) {
        resetForm();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Add / Edit Trick Form */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-100">
              {editingId ? 'Edit Math Trick' : 'Add New Math Trick'}
            </h2>
            <p className="mt-0.5 text-[13px] text-zinc-400">
              Enter the title, module category, YouTube video link, and accepted answers for the instant answer checker.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-[13px] font-semibold text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Import from Sheet</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[13px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {/* Trick Title */}
            <div>
              <label
                htmlFor="trick-title"
                className="block text-[13px] font-semibold text-zinc-300 mb-1.5"
              >
                Trick Title <span className="text-rose-400">*</span>
              </label>
              <input
                id="trick-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Divide Any Number by 5 in 2 Seconds"
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            {/* Module Category + Quick Create */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="trick-category"
                  className="text-[13px] font-semibold text-zinc-300"
                >
                  Module Category <span className="text-rose-400">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAddingCategory((v) => !v)}
                  className="text-[13px] font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  {addingCategory ? 'Close category form' : '+ Create New Category'}
                </button>
              </div>

              <select
                id="trick-category"
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
              >
                {orderedCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              {addingCategory && (
                <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#09090B] p-2.5">
                  <input
                    type="text"
                    value={quickCategoryName}
                    onChange={(e) => setQuickCategoryName(e.target.value)}
                    placeholder="New category name (e.g. Trigonometry)"
                    aria-label="New category name"
                    className="flex-1 bg-transparent px-2 text-[15px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleQuickCreateCategory()}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[13px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>

            {/* YouTube URL */}
            <div>
              <label
                htmlFor="trick-youtube"
                className="block text-[13px] font-semibold text-zinc-300 mb-1.5"
              >
                YouTube URL <span className="text-rose-400">*</span>
              </label>
              <input
                id="trick-youtube"
                type="url"
                required
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                className="w-full rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] font-mono text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
              {youtubeUrl.trim() && (
                <p
                  className={`mt-1.5 text-[13px] ${
                    parsedVideoId ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {parsedVideoId
                    ? `Valid link · Video ID: ${parsedVideoId}`
                    : 'YouTube URL format is not valid yet.'}
                </p>
              )}
            </div>

            {/* Free Preview Toggle */}
            <div className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-[#09090B] px-4 py-3">
              <div>
                <label htmlFor="trick-is-free" className="text-[15px] font-semibold text-zinc-200 cursor-pointer">
                  Free Preview Access
                </label>
                <p className="text-[13px] text-zinc-400 mt-0.5 tabular-nums">
                  Currently <span className="font-semibold text-emerald-400">{currentFreeCount}</span> free tricks available (recommended: 1–2 standout tricks as an interactive demo before the paywall).
                </p>
              </div>
              <input
                id="trick-is-free"
                type="checkbox"
                checked={isFree}
                onChange={(e) => setIsFree(e.target.checked)}
                className="h-5 w-5 rounded border-zinc-700 bg-zinc-900 accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Accepted Correct Answers (Multi-Option) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="trick-correct-answer"
                  className="block text-[13px] font-semibold text-zinc-300"
                >
                  Correct Answer (Video Practice Box)
                </label>
                <button
                  type="button"
                  onClick={handleAddAnswerOption}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Answer Variant</span>
                </button>
              </div>

              <div className="space-y-2">
                {correctAnswers.map((optionValue, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-16 shrink-0 rounded-lg border border-zinc-800 bg-[#09090B] px-2 py-2.5 text-center text-xs font-semibold text-zinc-400">
                      Opt {idx + 1}
                    </span>
                    <input
                      id={idx === 0 ? 'trick-correct-answer' : `trick-correct-answer-${idx}`}
                      type="text"
                      value={optionValue}
                      onChange={(e) => handleAnswerOptionChange(idx, e.target.value)}
                      placeholder={
                        idx === 0
                          ? 'e.g. 10 (primary)'
                          : `Alternative answer ${idx + 1} (e.g. ten)`
                      }
                      aria-label={`Correct answer option ${idx + 1}`}
                      className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] font-mono text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
                    />
                    {correctAnswers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAnswerOption(idx)}
                        aria-label={`Remove answer option ${idx + 1}`}
                        className="shrink-0 rounded-xl border border-zinc-800 bg-[#09090B] p-2.5 text-zinc-400 hover:border-rose-500/40 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Automatically matches answers even inside full sentences (e.g., <span className="font-mono text-zinc-300">&quot;the answer is 10&quot;</span> matches <span className="font-mono text-zinc-300">&quot;10&quot;</span>). Click <span className="text-emerald-400">+ Add Answer Variant</span> to allow multiple valid formats.
              </p>
            </div>

            {formError && (
              <p role="alert" className="text-[15px] text-rose-400 font-medium">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Add Trick'}
                </span>
              </button>
            </div>
          </div>

          {/* Live YouTube Preview Panel */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-4 h-full flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[13px] font-semibold text-zinc-300">
                  YouTube Video Preview
                </span>
                {parsedVideoId && (
                  <button
                    type="button"
                    onClick={() => setShowEmbedPreview((v) => !v)}
                    className="text-[13px] font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    {showEmbedPreview ? 'Show Thumbnail' : 'Test Video Player'}
                  </button>
                )}
              </div>

              <div className="aspect-video w-full overflow-hidden rounded-lg border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm flex items-center justify-center">
                {parsedVideoId && showEmbedPreview && previewEmbed ? (
                  <iframe
                    src={previewEmbed}
                    title="YouTube Video Preview"
                    className="h-full w-full"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                ) : parsedVideoId && previewThumb ? (
                  <div className="relative h-full w-full">
                    <img
                      src={previewThumb}
                      alt="YouTube video thumbnail"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-3">
                      <span className="text-[13px] font-mono text-zinc-200">
                        ID: {parsedVideoId}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 px-4 text-center text-zinc-400">
                    <Youtube className="h-8 w-8 text-zinc-600" />
                    <p className="text-[13px]">
                      Paste a valid YouTube link to preview the thumbnail and test playback before saving.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-4 text-[13px] text-zinc-400 space-y-1">
                <p className="font-medium text-zinc-300 truncate">
                  {title.trim() || 'Trick title will appear here'}
                </p>
                <p className="text-zinc-400">
                  Access: {isFree ? 'Free (Open to everyone)' : 'Locked (Lifetime Members only)'}
                </p>
              </div>
            </div>
          </div>
        </form>
      </section>

      {/* All Tricks Table */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 p-5">
          <div>
            <h2 className="text-base font-bold text-zinc-100">
              All Math Tricks ({filteredTricks.length})
            </h2>
            <p className="text-[13px] text-zinc-400 mt-0.5">
              Manage free preview vs. locked status, edit details, or remove tricks.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search trick title..."
                aria-label="Search trick titles in admin table"
                className="w-full sm:w-52 rounded-lg border border-zinc-800 bg-[#09090B] py-2 pl-9 pr-3 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter tricks by category"
              value={filterCatId}
              onChange={(e) => setFilterCatId(e.target.value)}
              className="rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2 text-[13px] text-zinc-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {orderedCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-zinc-800 bg-[#09090B]/60 text-[13px] font-semibold text-zinc-400">
                <th className="px-5 py-3">Trick Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Correct Answer</th>
                <th className="px-4 py-3">Access</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {filteredTricks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[15px] text-zinc-400">
                    No tricks match the current filter.
                  </td>
                </tr>
              ) : (
                filteredTricks.map((trick) => {
                  const isConfirming = confirmDeleteId === trick.id;
                  return (
                    <tr key={trick.id} className="hover:bg-zinc-800/25 transition-colors">
                      <td className="px-5 py-3.5 max-w-md">
                        <p className="font-medium text-zinc-100 leading-snug">{trick.title}</p>
                        <a
                          href={trick.youtube_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[13px] font-mono text-zinc-400 hover:text-emerald-400 transition-colors"
                        >
                          <span className="truncate max-w-[240px]">{trick.youtube_url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </td>
                      <td className="px-4 py-3.5 text-[13px] text-zinc-300 whitespace-nowrap">
                        {categoryNameMap.get(trick.category_id) ?? '-'}
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px]">
                        {(() => {
                          const answers = parseCorrectAnswersList(trick.correct_answer);
                          if (answers.length === 0) {
                            return <span className="text-[13px] text-zinc-400">Not set</span>;
                          }
                          return (
                            <div className="flex flex-wrap gap-1.5">
                              {answers.map((ans, idx) => (
                                <span
                                  key={`${trick.id}-ans-${idx}`}
                                  className="inline-block rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[13px] text-emerald-300"
                                >
                                  {ans}
                                </span>
                              ))}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {trick.is_free ? (
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Free
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-zinc-400">
                            <Lock className="h-3.5 w-3.5" />
                            Locked
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTrick(trick.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-400 transition-colors"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-[13px] font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(trick)}
                              aria-label={`Edit trick ${trick.title}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-[13px] font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(trick.id)}
                              aria-label={`Delete trick ${trick.title}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-[13px] font-medium text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <TrickSheetImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
      />
    </div>
  );
}
