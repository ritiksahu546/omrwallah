import { AnswerType } from '../types/pyq';

const BONUS_TOKENS = new Set(['ALL', 'ALL_CORRECT', 'BONUS', '*']);

/**
 * Checks whether a raw answer string represents a bonus / all-correct token (case-insensitive).
 */
export function isBonusAnswerToken(raw: string | undefined | null): boolean {
  const clean = String(raw || '').trim().toUpperCase();
  return BONUS_TOKENS.has(clean);
}

/**
 * Resolves the canonical AnswerType ('single' | 'multi' | 'bonus') for any
 * Question Bank record, CBT question snapshot, Answer Key entry, or review item.
 * Fully backward compatible with legacy records that omit `answerType` / `isBonus`.
 */
export function resolveAnswerType(input: {
  answerType?: AnswerType;
  isBonus?: boolean;
  correctAnswers?: string[];
  acceptedAnswers?: string[];
}): AnswerType {
  if (input.answerType === 'bonus' || input.isBonus === true) return 'bonus';
  if (input.answerType === 'multi') return 'multi';
  if (input.answerType === 'single') return 'single';

  const list = (input.acceptedAnswers ?? input.correctAnswers ?? [])
    .map((a) => String(a || '').trim().toUpperCase())
    .filter(Boolean);

  if (list.some((a) => BONUS_TOKENS.has(a))) return 'bonus';
  if (list.length > 1) return 'multi';
  return 'single';
}
