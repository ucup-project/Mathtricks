import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { sortCategories } from '../../utils/course';

export function AdminCategoriesTab() {
  const { categories, tricks, createCategory, updateCategory, deleteCategory } = useApp();
  const orderedCategories = useMemo(() => sortCategories(categories), [categories]);

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = await createCategory(newName);
    if (created) setNewName('');
  }

  async function handleSaveEdit(id: string) {
    if (!editName.trim()) return;
    const ok = await updateCategory(id, { name: editName });
    if (ok) {
      setEditingId(null);
      setEditName('');
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedCategories.length) return;
    const current = orderedCategories[index];
    const swapWith = orderedCategories[targetIndex];
    await updateCategory(current.id, { sort_order: swapWith.sort_order });
    await updateCategory(swapWith.id, { sort_order: current.sort_order });
  }

  return (
    <div className="space-y-6">
      {/* Add New Category */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm p-6">
        <h2 className="text-base font-bold text-zinc-100">Add New Module Category</h2>
        <p className="mt-0.5 text-[13px] text-zinc-400">
          Categories appear as collapsible module groups on the Learning Workspace and Landing Page.
        </p>

        <form onSubmit={handleAdd} className="mt-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Logarithms & Exponents"
            aria-label="New module category name"
            required
            className="flex-1 rounded-xl border border-zinc-800 bg-[#09090B] px-3.5 py-2.5 text-[15px] text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-[15px] font-bold text-zinc-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Category</span>
          </button>
        </form>
      </section>

      {/* Category List */}
      <section className="rounded-2xl border border-zinc-800 bg-[#111217]/75 backdrop-blur-sm overflow-hidden">
        <div className="border-b border-zinc-800 px-6 py-4">
          <h2 className="text-base font-bold text-zinc-100">
            Module Categories &amp; Order ({orderedCategories.length})
          </h2>
        </div>

        <div className="divide-y divide-zinc-800/70">
          {orderedCategories.map((cat, idx) => {
            const trickCount = tricks.filter((t) => t.category_id === cat.id).length;
            const isEditing = editingId === cat.id;
            const isConfirming = confirmDeleteId === cat.id;

            return (
              <div
                key={cat.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 hover:bg-zinc-800/20 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <span className="font-mono text-[13px] text-zinc-400 w-6 shrink-0 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  {isEditing ? (
                    <div className="flex items-center gap-2 flex-1 max-w-md">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label={`Rename category ${cat.name}`}
                        className="flex-1 rounded-lg border border-emerald-500/50 bg-[#09090B] px-3 py-1.5 text-[15px] text-zinc-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveEdit(cat.id)}
                        aria-label="Save category name"
                        className="rounded-lg bg-emerald-500 p-1.5 text-zinc-950 hover:bg-emerald-400"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename category"
                        className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 hover:text-zinc-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-zinc-100 truncate">{cat.name}</p>
                      <p className="text-[13px] text-zinc-400 tabular-nums mt-0.5">
                        <span className="font-mono">{cat.slug}</span>
                        <span className="mx-1.5">·</span>
                        <span>
                          {trickCount} {trickCount === 1 ? 'trick' : 'tricks'}
                        </span>
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label={`Move ${cat.name} up`}
                    className="rounded-lg border border-zinc-800 bg-[#09090B] p-2 text-zinc-400 hover:text-zinc-100 disabled:opacity-30 transition-colors"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedCategories.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label={`Move ${cat.name} down`}
                    className="rounded-lg border border-zinc-800 bg-[#09090B] p-2 text-zinc-400 hover:text-zinc-100 disabled:opacity-30 transition-colors"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditName(cat.name);
                      }}
                      aria-label={`Edit category ${cat.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-[13px] font-medium text-zinc-300 hover:text-white transition-colors"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  )}

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      {trickCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[13px] text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>
                            Still has {trickCount} {trickCount === 1 ? 'trick' : 'tricks'}
                          </span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCategory(cat.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[13px] font-semibold text-white hover:bg-rose-400"
                        >
                          Delete
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-zinc-700 px-2 py-1.5 text-[13px] text-zinc-300 hover:bg-zinc-800"
                      >
                        Close
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(cat.id)}
                      aria-label={`Delete category ${cat.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-[13px] font-medium text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
