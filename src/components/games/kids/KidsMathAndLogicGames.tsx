import React, { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import {
  AnswerFeedback,
  GameBoard,
  GameCompletionScreen,
  GameDifficulty,
  GameProgress,
  HintButton,
  ReviewItem,
  ScoreDisplay,
} from '../index';
import {
  ENCOURAGEMENT_CORRECT,
  ENCOURAGEMENT_WRONG,
  KidsGameId,
  shuffleArray,
} from '../../../data/kidsGamesData';
import { CountingItemType, CountingObjectSvg } from './KidsVisuals';
import { playKidsCompleteSound, playKidsCorrectSound, playKidsWrongSound } from '../../../utils/safeAudio';

export interface KidsGamePlayProps {
  gameId: KidsGameId;
  difficulty: GameDifficulty;
  language: 'en' | 'hi' | 'both';
  soundEnabled: boolean;
  volume: number;
  reducedMotion: boolean;
  onChooseAnother: () => void;
  onBackToHub: () => void;
  onFinish?: () => void;
}

interface MathQuestion {
  kind: 'addition' | 'subtraction' | 'multiplication' | 'division' | 'counting' | 'missing-number';
  promptEn: string;
  promptHi: string;
  a: number;
  b: number;
  answer: number;
  options: number[];
  hintEn: string;
  hintHi: string;
  explanationEn: string;
  explanationHi: string;
  itemType: CountingItemType;
  sequence?: Array<number | null>;
  missingIdx?: number;
  step?: number;
}

const ITEM_TYPES: CountingItemType[] = ['apple', 'star', 'block', 'leaf', 'ball', 'gem'];

function buildUniqueOptions(answer: number, spread: number, minVal = 0): number[] {
  const set = new Set<number>([answer]);
  let attempts = 0;
  while (set.size < 4 && attempts < 80) {
    attempts++;
    const delta = Math.floor(Math.random() * spread * 2 + 1) - spread;
    const candidate = answer + delta;
    if (candidate >= minVal && candidate !== answer) {
      set.add(candidate);
    }
  }
  let fallback = answer + 1;
  while (set.size < 4) {
    if (!set.has(fallback) && fallback >= minVal) set.add(fallback);
    fallback++;
  }
  return shuffleArray(Array.from(set));
}

export function generateKidsMathQuestions(
  gameId: 'addition' | 'subtraction' | 'multiplication' | 'division' | 'counting' | 'missing-number',
  difficulty: GameDifficulty,
  total = 8
): MathQuestion[] {
  const questions: MathQuestion[] = [];
  for (let i = 0; i < total; i++) {
    const itemType = ITEM_TYPES[i % ITEM_TYPES.length];

    if (gameId === 'addition') {
      const max = difficulty === 'easy' ? 5 : difficulty === 'medium' ? 8 : 12;
      const a = 1 + Math.floor(Math.random() * max);
      const b = 1 + Math.floor(Math.random() * max);
      const answer = a + b;
      questions.push({
        kind: 'addition',
        promptEn: `How many in all? (${a} + ${b})`,
        promptHi: `कुल मिलाकर कितने हैं? (${a} + ${b})`,
        a,
        b,
        answer,
        options: buildUniqueOptions(answer, 4, 2),
        hintEn: `Start from ${a} and count ${b} more objects.`,
        hintHi: `${a} से शुरू करें और ${b} और आगे गिनें।`,
        explanationEn: `${a} and ${b} put together make ${answer}.`,
        explanationHi: `${a} और ${b} को मिलाने पर कुल ${answer} होते हैं।`,
        itemType,
      });
    } else if (gameId === 'subtraction') {
      const maxA = difficulty === 'easy' ? 8 : difficulty === 'medium' ? 12 : 16;
      const a = 3 + Math.floor(Math.random() * (maxA - 2));
      const b = 1 + Math.floor(Math.random() * Math.min(a - 1, difficulty === 'easy' ? 4 : 7));
      const answer = a - b;
      questions.push({
        kind: 'subtraction',
        promptEn: `How many are left? (${a} − ${b})`,
        promptHi: `कितने बचे हैं? (${a} − ${b})`,
        a,
        b,
        answer,
        options: buildUniqueOptions(answer, 4, 0),
        hintEn: `Count only the bright objects that are NOT crossed out.`,
        hintHi: 'केवल उन चमकदार चीज़ों को गिनें जिन पर क्रॉस नहीं लगा है।',
        explanationEn: `Starting with ${a} and taking away ${b} leaves ${answer}.`,
        explanationHi: `${a} में से ${b} हटाने पर ${answer} बचते हैं।`,
        itemType,
      });
    } else if (gameId === 'multiplication') {
      const maxR = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 5 : 6;
      const maxC = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 5 : 7;
      const a = 2 + Math.floor(Math.random() * (maxR - 1));
      const b = 2 + Math.floor(Math.random() * (maxC - 1));
      const answer = a * b;
      questions.push({
        kind: 'multiplication',
        promptEn: `${a} equal groups of ${b} (${a} × ${b})`,
        promptHi: `${b} के ${a} बराबर समूह (${a} × ${b})`,
        a,
        b,
        answer,
        options: buildUniqueOptions(answer, Math.max(4, b), 2),
        hintEn: `Add ${b} together ${a} times.`,
        hintHi: `${b} को ${a} बार जोड़ें।`,
        explanationEn: `${a} groups of ${b} = ${Array(a).fill(b).join(' + ')} = ${answer}.`,
        explanationHi: `${b} के ${a} समूह मिलकर ${answer} बनते हैं।`,
        itemType,
      });
    } else if (gameId === 'division') {
      // Strictly zero-remainder equal sharing
      const maxGroups = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 4 : 5;
      const maxEach = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 5 : 6;
      const groups = 2 + Math.floor(Math.random() * (maxGroups - 1));
      const each = 1 + Math.floor(Math.random() * maxEach);
      const totalItems = groups * each;
      questions.push({
        kind: 'division',
        promptEn: `Share ${totalItems} equally into ${groups} baskets. How many in each basket?`,
        promptHi: `${totalItems} चीज़ों को ${groups} टोकरियों में बराबर बाँटें। हर टोकरी में कितनी आएंगी?`,
        a: totalItems,
        b: groups,
        answer: each,
        options: buildUniqueOptions(each, 3, 1),
        hintEn: `Think: ${groups} × ? = ${totalItems}.`,
        hintHi: `सोचें: ${groups} × ? = ${totalItems}।`,
        explanationEn: `${totalItems} shared equally into ${groups} baskets gives ${each} in every basket (remainder 0).`,
        explanationHi: `${totalItems} को ${groups} बराबर भागों में बाँटने पर हर भाग में ${each} आता है।`,
        itemType,
      });
    } else if (gameId === 'counting') {
      const minC = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 6 : 10;
      const maxC = difficulty === 'easy' ? 8 : difficulty === 'medium' ? 14 : 20;
      const count = minC + Math.floor(Math.random() * (maxC - minC + 1));
      questions.push({
        kind: 'counting',
        promptEn: 'Count all the objects carefully. How many are there?',
        promptHi: 'सभी चीज़ों को ध्यान से गिनें। ये कुल कितनी हैं?',
        a: count,
        b: 0,
        answer: count,
        options: buildUniqueOptions(count, 4, 1),
        hintEn: 'Count row by row from left to right.',
        hintHi: 'बाएं से दाएं, एक-एक पंक्ति में गिनें।',
        explanationEn: `Counting every object one by one gives ${count}.`,
        explanationHi: `एक-एक करके गिनने पर कुल ${count} चीज़ें हैं।`,
        itemType,
      });
    } else {
      // Missing number stepping sequence
      const stepChoices = difficulty === 'easy' ? [1, 2] : difficulty === 'medium' ? [2, 3, 5] : [3, 4, 5, 10];
      const step = stepChoices[Math.floor(Math.random() * stepChoices.length)];
      const start = 1 + Math.floor(Math.random() * (difficulty === 'easy' ? 5 : 10));
      const len = 5;
      const seq: Array<number | null> = Array.from({ length: len }, (_, idx) => start + idx * step);
      const missingIdx = 1 + Math.floor(Math.random() * (len - 2));
      const answer = seq[missingIdx] as number;
      seq[missingIdx] = null;
      questions.push({
        kind: 'missing-number',
        promptEn: 'Which number goes on the blank stepping stone?',
        promptHi: 'खाली पत्थर पर कौन-सी संख्या आएगी?',
        a: start,
        b: step,
        answer,
        options: buildUniqueOptions(answer, Math.max(3, step * 2), 1),
        hintEn: `Each stone jumps forward by +${step}.`,
        hintHi: `हर अगली संख्या +${step} बढ़ रही है।`,
        explanationEn: `The pattern adds +${step} at each step, so the missing number is ${answer}.`,
        explanationHi: `हर बार +${step} जुड़ रहा है, इसलिए सही संख्या ${answer} है।`,
        itemType,
        sequence: seq,
        missingIdx,
        step,
      });
    }
  }
  return questions;
}

export const KidsMathAndLogicGame: React.FC<
  KidsGamePlayProps & {
    gameId: 'addition' | 'subtraction' | 'multiplication' | 'division' | 'counting' | 'missing-number';
  }
> = ({
  gameId,
  difficulty,
  language,
  soundEnabled,
  volume,
  reducedMotion,
  onChooseAnother,
  onBackToHub,
  onFinish,
}) => {
  const TOTAL = difficulty === 'easy' ? 6 : difficulty === 'medium' ? 8 : 10;
  const [roundKey, setRoundKey] = useState(0);
  const questions = useMemo(
    () => generateKidsMathQuestions(gameId, difficulty, TOTAL),
    [gameId, difficulty, TOTAL, roundKey]
  );

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [hintOpen, setHintOpen] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [feedbackPhrase, setFeedbackPhrase] = useState<{ en: string; hi: string }>({
    en: '',
    hi: '',
  });
  const [tappedCountIndices, setTappedCountIndices] = useState<Set<number>>(new Set());

  const current = questions[idx];

  const handleRestart = () => {
    setRoundKey((k) => k + 1);
    setIdx(0);
    setSelected(null);
    setHintOpen(false);
    setScore(0);
    setFinished(false);
    setReview([]);
    setTappedCountIndices(new Set());
  };

  const handleSelectOption = (option: number) => {
    if (selected !== null) return;
    setSelected(option);
    const isRight = option === current.answer;
    if (isRight) {
      setScore((s) => s + 1);
      setFeedbackPhrase(ENCOURAGEMENT_CORRECT[idx % ENCOURAGEMENT_CORRECT.length]);
      playKidsCorrectSound(soundEnabled, volume);
    } else {
      setFeedbackPhrase(ENCOURAGEMENT_WRONG[idx % ENCOURAGEMENT_WRONG.length]);
      playKidsWrongSound(soundEnabled, volume);
    }
    setReview((prev) => [
      ...prev,
      {
        prompt: current.promptEn,
        userAnswer: String(option),
        correctAnswer: String(current.answer),
        isCorrect: isRight,
        explanation: current.explanationEn,
      },
    ]);
  };

  const handleNext = () => {
    if (idx + 1 >= questions.length) {
      setFinished(true);
      playKidsCompleteSound(soundEnabled, volume);
      onFinish?.();
      return;
    }
    setIdx((i) => i + 1);
    setSelected(null);
    setHintOpen(false);
    setTappedCountIndices(new Set());
  };

  if (finished) {
    return (
      <GameCompletionScreen
        title="Round Complete!"
        subtitle={`${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} level`}
        score={score}
        totalQuestions={questions.length}
        encouragement="Wonderful effort! Practice makes numbers feel easy and fun."
        encouragementHi="बहुत अच्छा प्रयास! अभ्यास से गणित आसान और मज़ेदार लगता है।"
        reviewItems={review}
        onPlayAgain={handleRestart}
        onChooseAnother={onChooseAnother}
        onBackToHub={onBackToHub}
        variant="kids"
      />
    );
  }

  return (
    <GameBoard variant="kids" reducedMotion={reducedMotion}>
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <GameProgress
            current={idx + (selected !== null ? 1 : 0)}
            total={questions.length}
            variant="kids"
            label={`Q${idx + 1} of ${questions.length}`}
          />
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ScoreDisplay score={score} total={questions.length} variant="kids" />
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex min-h-[36px] min-w-[36px] sm:min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 sm:px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            aria-label="Restart round"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Restart</span>
          </button>
        </div>
      </div>

      <div className="mt-2.5 sm:mt-6 text-center">
        {(language === 'en' || language === 'both') && (
          <h2 className="font-display text-base font-bold text-slate-900 sm:text-2xl leading-snug tracking-normal">
            {current.promptEn}
          </h2>
        )}
        {(language === 'hi' || language === 'both') && (
          <p className="mt-0.5 text-xs sm:text-base font-medium text-slate-700" lang="hi">
            {current.promptHi}
          </p>
        )}
      </div>

      {/* Visual Interactive Stage */}
      <div className="my-2.5 sm:my-6 flex flex-col items-center justify-center rounded-2xl sm:rounded-3xl border border-sky-100 bg-sky-50/45 p-2.5 sm:p-7">
        {current.kind === 'addition' && (
          <div className="flex items-center justify-center gap-2 sm:gap-6">
            <div className="rounded-xl sm:rounded-2xl border border-sky-200 bg-white p-2 sm:p-4">
              <div className="flex max-w-[132px] sm:max-w-[190px] flex-wrap justify-center gap-1 sm:gap-2 [&>span]:!h-7 [&>span]:!w-7 sm:[&>span]:!h-[38px] sm:[&>span]:!w-[38px] [&_svg]:h-7 [&_svg]:w-7 sm:[&_svg]:h-[38px] sm:[&_svg]:w-[38px]">
                {Array.from({ length: current.a }).map((_, i) => (
                  <CountingObjectSvg key={i} type={current.itemType} size={38} />
                ))}
              </div>
              <p className="mt-1 sm:mt-2 text-center font-mono text-sm sm:text-lg font-bold tabular-nums text-sky-800">
                {current.a}
              </p>
            </div>
            <span className="font-display text-2xl sm:text-4xl font-extrabold text-sky-700">+</span>
            <div className="rounded-xl sm:rounded-2xl border border-amber-200 bg-white p-2 sm:p-4">
              <div className="flex max-w-[132px] sm:max-w-[190px] flex-wrap justify-center gap-1 sm:gap-2 [&>span]:!h-7 [&>span]:!w-7 sm:[&>span]:!h-[38px] sm:[&>span]:!w-[38px] [&_svg]:h-7 [&_svg]:w-7 sm:[&_svg]:h-[38px] sm:[&_svg]:w-[38px]">
                {Array.from({ length: current.b }).map((_, i) => (
                  <CountingObjectSvg key={i} type={current.itemType} size={38} />
                ))}
              </div>
              <p className="mt-1 sm:mt-2 text-center font-mono text-sm sm:text-lg font-bold tabular-nums text-amber-800">
                {current.b}
              </p>
            </div>
          </div>
        )}

        {current.kind === 'subtraction' && (
          <div className="space-y-1.5 sm:space-y-3 text-center">
            <div className="flex max-w-lg flex-wrap justify-center gap-1.5 sm:gap-2.5 rounded-xl sm:rounded-2xl border border-rose-200 bg-white p-2 sm:p-4 [&>span]:!h-7 [&>span]:!w-7 sm:[&>span]:!h-[40px] sm:[&>span]:!w-[40px] [&_svg]:h-7 [&_svg]:w-7 sm:[&_svg]:h-[40px] sm:[&_svg]:w-[40px]">
              {Array.from({ length: current.a }).map((_, i) => (
                <CountingObjectSvg
                  key={i}
                  type={current.itemType}
                  size={40}
                  crossedOut={i >= current.a - current.b}
                />
              ))}
            </div>
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
              {`Total: ${current.a} · Taken away: ${current.b} · Remaining: ?`}
            </p>
          </div>
        )}

        {current.kind === 'multiplication' && (
          <div className="space-y-2 sm:space-y-3">
            <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
              {Array.from({ length: current.a }).map((_, rIdx) => (
                <div
                  key={rIdx}
                  className="rounded-xl sm:rounded-2xl border border-emerald-200 bg-white p-2 sm:p-3 text-center"
                >
                  <p className="mb-1 text-[10px] sm:text-xs font-bold text-emerald-700">{`Group ${rIdx + 1}`}</p>
                  <div className="flex max-w-[110px] sm:max-w-[140px] flex-wrap justify-center gap-1 sm:gap-1.5 [&>span]:!h-6 [&>span]:!w-6 sm:[&>span]:!h-[30px] sm:[&>span]:!w-[30px] [&_svg]:h-6 [&_svg]:w-6 sm:[&_svg]:h-[30px] sm:[&_svg]:w-[30px]">
                    {Array.from({ length: current.b }).map((__, cIdx) => (
                      <CountingObjectSvg key={cIdx} type={current.itemType} size={30} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {current.kind === 'division' && (
          <div className="space-y-2 sm:space-y-4 text-center">
            <p className="text-[11px] sm:text-xs font-bold text-slate-600">
              {selected !== null
                ? `Shared equally: ${current.answer} in every basket`
                : `Total to share equally: ${current.a} items across ${current.b} baskets`}
            </p>
            <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
              {Array.from({ length: current.b }).map((_, gIdx) => (
                <div
                  key={gIdx}
                  className="min-w-[74px] sm:min-w-[100px] rounded-xl sm:rounded-2xl border-2 border-dashed border-amber-400 bg-white p-2 sm:p-3"
                >
                  <p className="mb-1 text-[10px] sm:text-xs font-bold text-amber-800">{`Basket ${gIdx + 1}`}</p>
                  {selected !== null ? (
                    <div className="flex max-w-[110px] sm:max-w-[130px] flex-wrap justify-center gap-1 [&>span]:!h-6 [&>span]:!w-6 sm:[&>span]:!h-[28px] sm:[&>span]:!w-[28px] [&_svg]:h-6 [&_svg]:w-6 sm:[&_svg]:h-[28px] sm:[&_svg]:w-[28px]">
                      {Array.from({ length: current.answer }).map((__, k) => (
                        <CountingObjectSvg key={k} type={current.itemType} size={28} />
                      ))}
                    </div>
                  ) : (
                    <p className="py-1 sm:py-3 font-mono text-lg sm:text-2xl font-bold text-amber-500">?</p>
                  )}
                </div>
              ))}
            </div>
            {selected === null && (
              <div className="flex max-w-xl flex-wrap justify-center gap-1 sm:gap-1.5 rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-2 sm:p-3 [&>span]:!h-6 [&>span]:!w-6 sm:[&>span]:!h-[26px] sm:[&>span]:!w-[26px] [&_svg]:h-6 [&_svg]:w-6 sm:[&_svg]:h-[26px] sm:[&_svg]:w-[26px]">
                {Array.from({ length: current.a }).map((_, k) => (
                  <CountingObjectSvg key={k} type={current.itemType} size={26} />
                ))}
              </div>
            )}
          </div>
        )}

        {current.kind === 'counting' && (
          <div className="space-y-1.5 sm:space-y-3 text-center">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
              {`Tap items to count (${tappedCountIndices.size} marked)`}
            </p>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 rounded-xl sm:rounded-2xl border border-emerald-200 bg-white p-2 sm:p-4">
              {Array.from({ length: current.a }).map((_, i) => {
                const marked = tappedCountIndices.has(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setTappedCountIndices((prev) => {
                        const next = new Set(prev);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        return next;
                      });
                    }}
                    className={`flex min-h-[44px] min-w-[44px] sm:min-h-[54px] sm:min-w-[54px] items-center justify-center rounded-xl sm:rounded-2xl border-2 p-0.5 sm:p-1 transition-transform active:scale-95 [&>span]:!h-7 [&>span]:!w-7 sm:[&>span]:!h-[38px] sm:[&>span]:!w-[38px] [&_svg]:h-7 [&_svg]:w-7 sm:[&_svg]:h-[38px] sm:[&_svg]:w-[38px] ${
                      marked
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                        : 'border-slate-100 bg-slate-50 hover:border-sky-300'
                    }`}
                    aria-label={`Item ${i + 1}${marked ? ' counted' : ''}`}
                  >
                    <CountingObjectSvg type={current.itemType} size={38} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {current.kind === 'missing-number' && current.sequence && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-4">
            {current.sequence.map((num, sIdx) => (
              <React.Fragment key={sIdx}>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-full border-3 sm:border-4 font-mono text-base font-extrabold tabular-nums sm:h-20 sm:w-20 sm:text-3xl ${
                    num === null
                      ? selected !== null
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-dashed border-amber-500 bg-amber-50 text-amber-700'
                      : 'border-sky-600 bg-sky-600 text-white'
                  }`}
                >
                  {num === null ? (selected !== null ? current.answer : '?') : num}
                </div>
                {sIdx < current.sequence!.length - 1 && (
                  <span className="font-mono text-[10px] sm:text-xs font-bold text-slate-500">
                    {selected !== null || hintOpen ? `+${current.step}` : '→'}
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* Answer Options (4 across on mobile saves ~76px vertically while staying >=44px tap targets) */}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {current.options.map((opt) => {
          const isPicked = selected === opt;
          const isRight = opt === current.answer;
          let cls =
            'border-sky-200 bg-white text-slate-900 hover:border-sky-500 hover:bg-sky-50';
          if (selected !== null) {
            if (isRight) cls = 'border-emerald-500 bg-emerald-100 text-emerald-950';
            else if (isPicked) cls = 'border-amber-500 bg-amber-100 text-amber-950';
            else cls = 'border-slate-200 bg-slate-50 text-slate-400';
          }
          return (
            <button
              key={opt}
              type="button"
              disabled={selected !== null}
              onClick={() => handleSelectOption(opt)}
              className={`min-h-[48px] sm:min-h-[64px] rounded-xl sm:rounded-2xl border-2 px-2 py-2 sm:px-4 sm:py-3 font-mono text-xl font-extrabold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:text-3xl ${cls}`}
            >
              {opt}
            </button>
          );
        })}
      </div>

      {/* Hint or Feedback + Explicit Next Question Button (NO auto-advance) */}
      <div className="mt-2.5 sm:mt-5 flex flex-col gap-2 sm:gap-3">
        {selected === null ? (
          <div className="flex justify-center">
            <HintButton
              hintText={current.hintEn}
              hintTextHi={current.hintHi}
              revealed={hintOpen}
              onReveal={() => setHintOpen(true)}
              language={language}
              variant="kids"
            />
          </div>
        ) : (
          <>
            <AnswerFeedback
              status={selected === current.answer ? 'correct' : 'incorrect'}
              title={
                language === 'hi'
                  ? feedbackPhrase.hi
                  : language === 'en'
                  ? feedbackPhrase.en
                  : `${feedbackPhrase.en} ${feedbackPhrase.hi}`
              }
              explanation={current.explanationEn}
              explanationHi={current.explanationHi}
              language={language}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-sky-600 px-8 text-base font-bold text-white shadow-sm transition-colors hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <span>{idx + 1 >= questions.length ? 'Finish Round' : 'Next Question'}</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </>
        )}
      </div>
    </GameBoard>
  );
};
