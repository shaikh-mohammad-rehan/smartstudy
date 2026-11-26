import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Trash2,
} from 'lucide-react';
import {
  BookmarkItem,
  RecentMaterial,
  StudyGoal,
  StudyToolMode,
} from '../types/campus';
import { MarkdownRenderer } from './MarkdownRenderer';

interface LibraryPanelProps {
  bookmarks: BookmarkItem[];
  goals: StudyGoal[];
  recentMaterials: RecentMaterial[];
  completedTaskIds: string[];
  onRemoveBookmark: (id: string) => void;
  onLaunchTool: (tool: StudyToolMode, prompt: string, subject?: string) => void;
  onEraseAllLocalData: () => void;
}

export function LibraryPanel({
  bookmarks,
  goals,
  recentMaterials,
  completedTaskIds,
  onRemoveBookmark,
  onLaunchTool,
  onEraseAllLocalData,
}: LibraryPanelProps) {
  const [confirmErase, setConfirmErase] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(
    bookmarks[0]?.id ?? null,
  );

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <div className="space-y-6">
      {/* Saved Bookmarks */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121824]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-sky-500" />
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Saved Bookmarks
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                AI notes and VTU module summaries stored locally in your browser.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {bookmarks.length} saved
          </span>
        </div>

        {bookmarks.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No bookmarks saved yet. Use the Save or Bookmark button in Academic Chat, Study Tools, or the Dashboard to keep notes here.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {bookmarks.map((bm) => {
              const isOpen = expandedId === bm.id;
              return (
                <div key={bm.id} className="py-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : bm.id)}
                      className="text-left"
                    >
                      <h3 className="text-sm font-semibold text-slate-900 hover:text-sky-600 dark:text-white dark:hover:text-sky-400">
                        {bm.title}
                      </h3>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono">{bm.subjectCode}</span>
                        <span className="mx-1.5">·</span>
                        <span>{bm.format}</span>
                        <span className="mx-1.5">·</span>
                        <span>{new Date(bm.createdAt).toLocaleDateString()}</span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(bm.id, bm.content)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        {copiedId === bm.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(bm.id)}
                        aria-label="Remove bookmark"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:border-slate-700 dark:text-red-400 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B0F17]">
                      <MarkdownRenderer content={bm.content} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Viewed Materials */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121824]">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-sky-500" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Recently Viewed Modules
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {recentMaterials.length} items
          </span>
        </div>

        {recentMaterials.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No modules viewed yet. Explore subjects on the Home Dashboard to populate your history.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {recentMaterials.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    {item.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono">{item.subjectCode}</span>
                    <span className="mx-1.5">·</span>
                    <span>{item.semester}</span>
                    <span className="mx-1.5">·</span>
                    <span>{item.branch}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchTool(
                      'quick-revision',
                      `${item.title} (${item.subjectCode})`,
                      item.subjectCode,
                    )
                  }
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 self-start sm:self-auto whitespace-nowrap shrink-0"
                >
                  Revise Now
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Local Browser Storage & Erase Data Control */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#121824]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Browser Local Storage &amp; Privacy
            </h2>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              CAMPUSNEX stores your bookmarks ({bookmarks.length}), study goals ({goals.length}), completed modules ({completedTaskIds.length}), recently viewed items ({recentMaterials.length}), and theme preference locally in this browser—no account or cloud profile is used.
            </p>
          </div>

          {!confirmErase ? (
            <button
              type="button"
              onClick={() => setConfirmErase(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/40 px-4 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <Trash2 className="h-4 w-4" />
              <span>Erase Locally Stored Data</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2">
              <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
              <span className="text-xs font-medium text-red-700 dark:text-red-300">
                Erase all bookmarks, goals, and progress?
              </span>
              <button
                type="button"
                onClick={() => {
                  onEraseAllLocalData();
                  setConfirmErase(false);
                }}
                className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-500 whitespace-nowrap shrink-0"
              >
                Confirm Erase
              </button>
              <button
                type="button"
                onClick={() => setConfirmErase(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-300 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
