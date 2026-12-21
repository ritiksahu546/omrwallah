import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useOptionalAuth } from '../../context/AuthContext';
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
}) => {
  const auth = useOptionalAuth();
  const ownerScope = resolveOwnerScope(auth?.user?.uid);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(isItemBookmarked(itemType, itemId, ownerScope));
  }, [itemType, itemId, ownerScope]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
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
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${title} from Saved Papers` : `Bookmark ${title} to Dashboard`}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors cursor-pointer ${
        compact ? 'px-2.5 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
      } ${
        saved
          ? 'bg-emerald-50 border-emerald-300 text-[#064E3B] hover:bg-emerald-100'
          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-slate-400'
      } ${className}`}
    >
      {saved ? (
        <BookmarkCheck className="w-4 h-4 text-[#047857] shrink-0" />
      ) : (
        <Bookmark className="w-4 h-4 text-slate-500 shrink-0" />
      )}
      {!compact && <span>{saved ? 'Bookmarked in Dashboard' : 'Bookmark Paper'}</span>}
    </button>
  );
};
