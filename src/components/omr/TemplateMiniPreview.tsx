import React from 'react';
import { OMRConfig } from '../../types/omr';

interface TemplateMiniPreviewProps {
  config: OMRConfig;
  columns?: number;
  options?: number;
  questions?: number;
  compact?: boolean;
}

/**
 * Lightweight, accurate black-and-white miniature A4 OMR preview.
 * Keeps pre-rendered SSR HTML fast and compact while faithfully reflecting
 * each template's header, roll-number boxes, column count, option labels, and corner marks.
 */
export const TemplateMiniPreview: React.FC<TemplateMiniPreviewProps> = ({
  config,
  columns,
  options,
  questions,
  compact = false,
}) => {
  const qCount = questions ?? config.questionsCount ?? 50;
  const optCount = options ?? config.optionsCount ?? 4;
  const resolvedCols =
    columns ??
    (config.layoutColumns === 'auto'
      ? qCount <= 30
        ? 1
        : qCount <= 75
        ? 2
        : qCount <= 130
        ? 3
        : 4
      : parseInt(config.layoutColumns, 10) || 2);

  const labels = (config.optionLabels || ['A', 'B', 'C', 'D', 'E', 'F']).slice(0, optCount);
  const previewCols = Math.min(Math.max(resolvedCols, 1), 4);
  const previewRows = previewCols === 1 ? 7 : previewCols === 2 ? 7 : 6;
  const isTwoUp = config.sheetsPerPage === 2;

  return (
    <div
      className={`${
        compact ? 'w-[152px] h-[214px]' : 'w-[168px] h-[236px]'
      } bg-white shadow-md rounded-xs border border-slate-300 relative p-2.5 flex flex-col justify-between select-none overflow-hidden`}
      aria-hidden="true"
    >
      {/* 4-Corner Optical Registration Marks */}
      <span className="absolute top-1 left-1 w-1.5 h-1.5 bg-slate-900" />
      <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-slate-900" />
      <span className="absolute bottom-1 left-1 w-1.5 h-1.5 bg-slate-900" />
      <span className="absolute bottom-1 right-1 w-1.5 h-1.5 bg-slate-900" />

      {/* Outer Black-and-White Printable Frame */}
      <div className="w-full h-full border border-slate-900 p-1.5 flex flex-col justify-between gap-1">
        {/* Header Block */}
        <div className="border-b border-slate-800 pb-1 text-center space-y-0.5">
          <div className="text-[6.5px] font-black uppercase tracking-tight text-slate-900 truncate leading-tight">
            {config.header.schoolName}
          </div>
          <div className="text-[5px] font-semibold text-slate-600 truncate leading-tight">
            {config.header.examName}
          </div>
          <div className="flex items-center justify-center gap-1 pt-0.5">
            <span className="bg-slate-900 text-white text-[4.5px] font-black px-1 py-px uppercase tracking-wider">
              OMR ANSWER SHEET
            </span>
            {config.enableSetSeries && (
              <span className="border border-slate-900 text-[4.5px] font-black px-1 py-px text-slate-900">
                SET {config.header.setSeries || 'A'}
              </span>
            )}
          </div>
        </div>

        {/* Roll Number Strip */}
        <div className="border border-slate-300 bg-slate-50 px-1 py-0.5 flex items-center justify-between text-[4.5px] font-bold text-slate-700">
          <span>ROLL NO ({config.rollNumberDigits || 7}D)</span>
          <span className="flex gap-0.5">
            {Array.from({ length: Math.min(config.rollNumberDigits || 7, 7) }).map((_, idx) => (
              <span
                key={idx}
                className="w-1.5 h-1.5 border border-slate-700 bg-white inline-block"
              />
            ))}
          </span>
        </div>

        {/* Miniature Bubble Columns */}
        <div
          className="flex-1 grid gap-1 overflow-hidden"
          style={{ gridTemplateColumns: `repeat(${previewCols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: previewCols }).map((_, colIdx) => {
            const perCol = Math.ceil(qCount / previewCols);
            const startQ = colIdx * perCol + 1;
            return (
              <div
                key={colIdx}
                className="border border-slate-400 flex flex-col overflow-hidden"
              >
                <div className="bg-slate-200 border-b border-slate-400 px-0.5 py-px flex items-center justify-between text-[4px] font-black text-slate-900">
                  <span>Q</span>
                  <span className="flex gap-0.5">
                    {labels.map((lbl) => (
                      <span key={lbl}>{lbl}</span>
                    ))}
                  </span>
                </div>
                <div className="flex-1 flex flex-col justify-around px-0.5 py-0.5">
                  {Array.from({ length: previewRows }).map((_, rowIdx) => (
                    <div
                      key={rowIdx}
                      className="flex items-center justify-between gap-0.5"
                    >
                      <span className="text-[4px] font-bold text-slate-600 tabular-nums">
                        {startQ + rowIdx}
                      </span>
                      <span className="flex items-center gap-0.5">
                        {labels.map((lbl, optIdx) => (
                          <span
                            key={lbl}
                            className={`w-1.5 h-1.5 rounded-full border border-slate-800 inline-block ${
                              rowIdx === 1 && colIdx === 0 && optIdx === 1
                                ? 'bg-slate-900'
                                : 'bg-white'
                            }`}
                          />
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Summary Bar */}
        <div className="border-t border-slate-300 pt-0.5 flex items-center justify-between text-[4.5px] font-bold text-slate-600">
          <span>
            {qCount} Qs • {labels[0]}–{labels[labels.length - 1]}
          </span>
          <span>{isTwoUp ? '2-UP A4' : 'A4 B&W'}</span>
        </div>
      </div>
    </div>
  );
};
