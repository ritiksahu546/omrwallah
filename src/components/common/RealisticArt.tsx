import React from 'react';

/**
 * Clean realistic preview art (Ritik-approved "omrwallah-clean-mobile-ui").
 * Cartoon illustration nahi — asal OMR sheet / CBT exam window /
 * Test Pass card jaisi saaf preview, sirf SVG/CSS se.
 */

const SHEET_ROWS: Array<{ n: number; filled: number }> = [
  { n: 1, filled: 1 },
  { n: 2, filled: 0 },
  { n: 3, filled: 2 },
  { n: 4, filled: 3 },
  { n: 5, filled: 3 },
];
const LETTERS = ['A', 'B', 'C', 'D'];

/** Asal OMR sheet preview: header, roll-number box, A-D bubble bhare. */
export const OmrSheetArt: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
    <rect x="22" y="6" width="80" height="108" rx="4" fill="#fff" />
    <path d="M22 10a4 4 0 0 1 4-4h72a4 4 0 0 1 4 4v10H22z" fill="#1f5fe0" />
    <text x="28" y="16.5" fontFamily="Inter,sans-serif" fontSize="6.5" fontWeight="800" fill="#fff" letterSpacing="1">
      OMR SHEET
    </text>
    <text x="96" y="16.5" fontFamily="Inter,sans-serif" fontSize="6" fontWeight="700" fill="#c7d7f5" textAnchor="end">
      150 Q
    </text>
    <g fill="none" stroke="#c3cfe2" strokeWidth="1">
      <rect x="28" y="25" width="42" height="9" rx="1.5" />
      <rect x="74" y="25" width="22" height="9" rx="1.5" />
    </g>
    <rect x="31" y="28.5" width="24" height="2.4" rx="1.2" fill="#a9bcd9" />
    <rect x="77" y="28.5" width="12" height="2.4" rx="1.2" fill="#a9bcd9" />
    {SHEET_ROWS.map((row, r) => {
      const cy = 42 + r * 14;
      return (
        <g key={row.n}>
          <text
            x="34"
            y={cy + 2}
            fontFamily="Inter,sans-serif"
            fontSize="5.5"
            fontWeight="700"
            fill="#7c8aa3"
            textAnchor="middle"
          >
            {row.n}
          </text>
          {LETTERS.map((letter, c) => {
            const cx = 48 + c * 14;
            const filled = c === row.filled;
            return (
              <g key={letter}>
                <circle
                  cx={cx}
                  cy={cy}
                  r="5"
                  fill={filled ? (r === 4 ? '#1f5fe0' : '#1a2436') : 'none'}
                  stroke={filled ? 'none' : '#a9bcd9'}
                  strokeWidth="1.2"
                />
                {!filled && (
                  <text
                    x={cx}
                    y={cy + 1.8}
                    fontFamily="Inter,sans-serif"
                    fontSize="5"
                    fontWeight="700"
                    fill="#93a5c2"
                    textAnchor="middle"
                  >
                    {letter}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      );
    })}
  </svg>
);

/** Asal CBT exam window: timer + selected option. */
export const CbtWindowArt: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
    <rect x="8" y="16" width="104" height="82" rx="5" fill="#fff" />
    <path d="M8 21a5 5 0 0 1 5-5h94a5 5 0 0 1 5 5v11H8z" fill="#eef3fd" />
    <text x="15" y="28" fontFamily="Inter,sans-serif" fontSize="6.5" fontWeight="800" fill="#1748b5">
      Q. 42 / 150
    </text>
    <rect x="80" y="20" width="26" height="9" rx="4.5" fill="#1a2436" />
    <text x="93" y="27" fontFamily="Inter,sans-serif" fontSize="6" fontWeight="700" fill="#fff" textAnchor="middle">
      58:24
    </text>
    <rect x="15" y="40" width="66" height="4.5" rx="2.2" fill="#c3cfe2" />
    <rect x="15" y="48" width="48" height="4.5" rx="2.2" fill="#dde5f2" />
    <rect x="15" y="60" width="90" height="13" rx="4" fill="#fff" stroke="#d7deea" />
    <circle cx="24" cy="66.5" r="4" fill="none" stroke="#a9bcd9" strokeWidth="1.2" />
    <rect x="33" y="64.2" width="34" height="4.5" rx="2.2" fill="#dde5f2" />
    <rect x="15" y="77" width="90" height="13" rx="4" fill="#eef3fd" stroke="#1f5fe0" strokeWidth="1.2" />
    <circle cx="24" cy="83.5" r="4" fill="#1f5fe0" />
    <circle cx="24" cy="83.5" r="1.7" fill="#fff" />
    <rect x="33" y="81.2" width="42" height="4.5" rx="2.2" fill="#a9bcd9" />
    <rect x="52" y="104" width="16" height="5" rx="2.5" fill="rgba(255,255,255,.5)" />
  </svg>
);

/** Test Pass card preview. */
export const TestPassArt: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
    <rect x="6" y="30" width="108" height="62" rx="8" fill="#16233c" />
    <rect x="6" y="30" width="108" height="62" rx="8" fill="none" stroke="rgba(255,255,255,.25)" />
    <text x="16" y="49" fontFamily="Inter,sans-serif" fontSize="8" fontWeight="800" fill="#fff" letterSpacing="1.5">
      TEST PASS
    </text>
    <text x="16" y="60" fontFamily="Inter,sans-serif" fontSize="6" fontWeight="600" fill="#93a5c2">
      ALL GOVT EXAMS
    </text>
    <text x="16" y="69" fontFamily="Inter,sans-serif" fontSize="5.5" fontWeight="600" fill="#93a5c2">
      TEACHING ₹149
    </text>
    <rect x="88" y="41" width="16" height="12" rx="2.5" fill="none" stroke="#fbbf24" strokeWidth="1.4" />
    <path d="M88 47h16M96 41v12" stroke="#fbbf24" strokeWidth="1" />
    <g fill="#5d6b82">
      {[18, 25, 32, 39, 50, 57, 64, 71].map((cx) => (
        <circle key={cx} cx={cx} cy="78" r="1.8" />
      ))}
    </g>
    <text x="104" y="81" fontFamily="Inter,sans-serif" fontSize="8" fontWeight="800" fill="#fbbf24" textAnchor="end">
      ₹299
    </text>
  </svg>
);

/** Banner id/route se sahi realistic art chunein. */
export const BannerArt: React.FC<{ bannerId: string; ctaUrl: string; className?: string }> = ({
  bannerId,
  ctaUrl,
  className,
}) => {
  const key = `${bannerId} ${ctaUrl}`.toLowerCase();
  if (key.includes('cbt') || key.includes('mock')) return <CbtWindowArt className={className} />;
  if (key.includes('test-pass') || key.includes('planner') || key.includes('pricing'))
    return <TestPassArt className={className} />;
  return <OmrSheetArt className={className} />;
};

/** 3x3 bubble grid icon (logo / Practice center button). */
export const BubbleGridIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    {[6, 12, 18].map((cy) =>
      [6, 12, 18].map((cx) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r="2.6"
          fill={cx === 12 && cy === 12 ? 'currentColor' : 'none'}
        />
      ))
    )}
  </svg>
);

/**
 * PDFs card ke liye asal sheet preview (header + roll box + A-D rows).
 * `questions` asal template se aata hai, hardcode nahi.
 */
export const SheetPreview: React.FC<{ questions?: number; className?: string }> = ({
  questions,
  className,
}) => (
  <div
    aria-hidden="true"
    className={`overflow-hidden rounded-[8px] border border-[#d7deea] bg-white ${className || ''}`}
  >
    <div className="flex items-center justify-between bg-[#1f5fe0] px-[8px] py-[5px] text-[7.5px] font-extrabold tracking-[0.08em] text-white">
      <span>OMR SHEET</span>
      {questions ? <span className="text-[#c7d7f5]">{questions} Q</span> : null}
    </div>
    <div className="flex gap-[5px] px-[8px] pb-[2px] pt-[6px]">
      <span className="h-[9px] flex-1 rounded-[2px] border border-[#c3cfe2]" />
      <span className="h-[9px] w-[34%] rounded-[2px] border border-[#c3cfe2]" />
    </div>
    <div className="grid gap-[4.5px] px-[8px] pt-[5px]">
      {SHEET_ROWS.map((row) => (
        <div key={row.n} className="flex items-center gap-[5px]">
          <span className="w-[11px] text-right text-[7px] font-bold text-[#7c8aa3]">{row.n}</span>
          {LETTERS.map((letter, c) => (
            <span
              key={letter}
              className={`grid h-[10px] w-[10px] place-items-center rounded-full border text-[5.5px] font-bold ${
                c === row.filled
                  ? 'border-[#1a2436] bg-[#1a2436] text-white'
                  : 'border-[#a9bcd9] text-[#93a5c2]'
              }`}
            >
              {c === row.filled ? '' : letter}
            </span>
          ))}
        </div>
      ))}
    </div>
  </div>
);
