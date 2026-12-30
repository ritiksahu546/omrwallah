import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useOptionalAuth } from '../../context/AuthContext';
import { dispatchToast } from './Toast';
import {
  BookmarkItemType,
  isItemBookmarked,
  resolveOwnerScope,
  toggleStudentBookmark,
} from '../../services/studentWorkspaceService';

export interface BookmarkButtonProps {
  itemType: BookmarkItemType;
  itemId: string;
  examSlug: string;
  examName: string;
  slug: string;
  title: string;
  route: string;
  attemptRoute: string;
  questionCount: number;
  durationMinutes: number;
  language?: string;
  isDemonstration?: boolean;
  compact?: boolean;
  className?: string;
  variant?: 'default' | 'prototype';
  label?: string;
  savedLabel?: string;
}

export const BookmarkButton: React.FC<BookmarkButtonProps> = ({
  itemType,
  itemId,
  examSlug,
  examName,
  slug,
  title,
  route,
  attemptRoute,
  questionCount,
  durationMinutes,
  language,
  isDemonstration,
  compact = false,
  className = '',
  variant = 'default',
  label,
  savedLabel,
}) => {
  const auth = useOptionalAuth();
  const ownerScope = resolveOwnerScope(auth?.user?.uid);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(isItemBookmarked(itemType, itemId, ownerScope));
  }, [itemType, itemId, ownerScope]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const previous = saved;
    setSaved(!previous); // optimistic: turant dikhe
    try {
    const res = toggleStudentBookmark(
      {
        itemType,
        itemId,
        examSlug,
        examName,
        slug,
        title,
        route,
        attemptRoute,
        questionCount,
        durationMinutes,
        language,
        isDemonstration,
      },
      ownerScope
    );
    setSaved(res.bookmarked);
    dispatchToast({
      type: 'success',
      message: res.bookmarked ? 'Paper save ho gaya' : 'Saved se hataya gaya',
      actionLabel: 'Undo',
      onAction: () => {
        try {
          const again = toggleStudentBookmark(
            { itemType, itemId, examSlug, examName, slug, title, route, attemptRoute, questionCount, durationMinutes, language, isDemonstration },
            ownerScope
          );
          setSaved(again.bookmarked);
        } catch { /* undo fail: haal waisa hi */ }
      },
    });
    } catch {
      setSaved(previous); // fail ho to wapas
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from Saved Papers` : `Bookmark ${title} to Dashboard`}
      className={
        variant === 'prototype'
          ? `inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-[13px] border px-4 text-[15px] font-bold transition cursor-pointer ${
              saved
                ? 'border-[#c7d7f5] bg-[#eef3fd] text-[#1748b5]'
                : 'border-[#dbe4f0] bg-white text-[#2463eb] active:bg-[#e9f0ff]'
            } ${className}`
          : `inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors cursor-pointer ${
              compact ? 'px-2.5 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
            } ${
              saved
                ? 'bg-emerald-50 border-emerald-300 text-[#047857] hover:bg-emerald-100'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-slate-400'
            } ${className}`
      }
    >
      {saved ? (
        <BookmarkCheck key="saved" className={`ow-pop w-4 h-4 shrink-0 fill-current ${variant === 'prototype' ? 'text-[#1f5fe0]' : 'text-[#1f5fe0]'}`} />
      ) : (
        <Bookmark className={`w-4 h-4 shrink-0 ${variant === 'prototype' ? 'text-[#2463eb]' : 'text-slate-500'}`} />
      )}
      {!compact && <span>{saved ? savedLabel || 'Bookmarked in Dashboard' : label || 'Bookmark Paper'}</span>}
    </button>
  );
};
