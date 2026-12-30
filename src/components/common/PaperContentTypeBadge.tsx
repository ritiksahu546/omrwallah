import React from 'react';
import { FileText, KeyRound } from 'lucide-react';

/**
 * Paper content type label (2026-12-30 key-only fix): kharidne se PEHLE
 * card/detail par saaf jaankari ki paper full hai ya key-only.
 * Flag server catalog se aata hai (hasQuestionText/contentType); unknown
 * ho (Firestore fallback / purana cache) to kuch nahi dikhta — galat
 * label kabhi nahi.
 */
export type PaperContentType = 'full' | 'key-only';

export function paperContentType(paper: {
  hasQuestionText?: boolean;
  contentType?: string;
}): PaperContentType | null {
  if (paper.contentType === 'full' || paper.contentType === 'key-only') {
    return paper.contentType;
  }
  if (typeof paper.hasQuestionText === 'boolean') {
    return paper.hasQuestionText ? 'full' : 'key-only';
  }
  return null;
}

export const PaperContentTypeBadge: React.FC<{
  paper: { hasQuestionText?: boolean; contentType?: string };
  className?: string;
  /** Isi paper ke CBT version me full question text hai (workspace me
   * paper PDF side-by-side dikhta hai) — tab "question text shamil
   * nahi" bolna galat hai. */
  hasSiblingText?: boolean;
}> = ({ paper, className = '', hasSiblingText = false }) => {
  const type = paperContentType(paper);
  if (!type) return null;
  if (type === 'key-only' && hasSiblingText) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold leading-snug text-emerald-900 ${className}`}
      >
        <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Question Paper + OMR Sheet (paper dekhkar practice)
      </span>
    );
  }
  if (type === 'key-only') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold leading-snug text-amber-900 ${className}`}
      >
        <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Key-Only Paper — Answer Key + OMR Sheet (question text shamil nahi)
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold leading-snug text-emerald-900 ${className}`}
    >
      <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Question Paper + Answer Key
    </span>
  );
};
