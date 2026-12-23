import React, { useMemo } from 'react';
import { OMRConfig } from '../../types/omr';
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  MM_TO_PX,
  OMRColumnLayout,
  OMRComputedLayout,
  OMRIdGridSpec,
  OMRPageLayout,
  RectMm,
  computeOMRLayout,
  formatQuestionNumber,
  sanitizeFooterText,
} from '../../utils/omrLayoutEngine';
import {
  buildQrPngDataUrl,
  buildSheetBarcodeValue,
  buildSheetQrPayload,
  encodeCode128B,
  generateQRMatrix,
} from '../../utils/barcodeGenerator';

interface OMRSheetRendererProps {
  config: OMRConfig;
  interactive?: boolean;
  selectedAnswers?: Record<number, string>;
  markedAnswers?: Record<number, string>;
  onSelectAnswer?: (qNo: number, option: string) => void;
  onAnswerChange?: (qNo: number, option: string) => void;
  scale?: number;
  highlightQuestions?: Record<number, 'correct' | 'wrong' | 'skipped'>;
  activeQuestion?: number;
  onQuestionFocus?: (qNo: number) => void;
  containerId?: string;
}

const mm = (v: number) => `${v}mm`;

const ShieldCrestSvg: React.FC<{ sizeMm: number; strokeColor: string }> = ({
  sizeMm,
  strokeColor,
}) => (
  <div
    style={{
      width: mm(sizeMm),
      height: mm(sizeMm),
      border: `1.5px solid ${strokeColor}`,
      backgroundColor: '#f8fafc',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxSizing: 'border-box',
    }}
  >
    <svg
      viewBox="0 0 24 24"
      style={{ width: '64%', height: '64%' }}
      fill="none"
      stroke={strokeColor}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3l7 3v5.5c0 4.2-2.9 7.8-7 9.5-4.1-1.7-7-5.3-7-9.5V6l7-3z" />
      <path d="M9.2 12.2l2 2 3.8-4.2" />
    </svg>
  </div>
);

const Code128Svg: React.FC<{ value: string; widthMm: number; heightMm: number; color: string }> = ({
  value,
  widthMm,
  heightMm,
  color,
}) => {
  const encoded = useMemo(() => encodeCode128B(value, 10), [value]);
  const barAreaH = Math.max(3.5, heightMm - 2.6);

  return (
    <div
      style={{
        width: mm(widthMm),
        height: mm(heightMm),
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <svg
        viewBox={`0 0 ${encoded.totalModules} 20`}
        preserveAspectRatio="none"
        style={{ width: '100%', height: mm(barAreaH), display: 'block' }}
        aria-label={`Code 128 barcode ${encoded.text}`}
      >
        {encoded.bars.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={0} width={bar.width} height={20} fill={color} />
        ))}
      </svg>
      <div
        style={{
          fontSize: '5.4pt',
          fontWeight: 700,
          color,
          lineHeight: 1.15,
          letterSpacing: '0.06em',
          marginTop: '0.3mm',
          whiteSpace: 'nowrap',
        }}
      >
        {encoded.text}
      </div>
    </div>
  );
};

const QrCodeSvg: React.FC<{ payload: string; sizeMm: number; borderColor: string }> = ({
  payload,
  sizeMm,
  borderColor,
}) => {
  const qrDataUrl = useMemo(() => {
    const qr = generateQRMatrix(payload);
    return buildQrPngDataUrl(qr, 5, 1);
  }, [payload]);

  const padMm = 0.8;
  const innerMm = Math.max(6, Number((sizeMm - padMm * 2).toFixed(2)));
  const innerPx = Math.max(24, Math.round(innerMm * MM_TO_PX));

  return (
    <div
      style={{
        width: mm(sizeMm),
        height: mm(sizeMm),
        backgroundColor: '#ffffff',
        border: `0.9px solid ${borderColor}`,
        padding: mm(padMm),
        boxSizing: 'border-box',
        display: 'block',
        lineHeight: 0,
      }}
    >
      <img
        src={qrDataUrl}
        width={innerPx}
        height={innerPx}
        alt="Sheet QR Code"
        aria-label="Sheet QR Code"
        decoding="sync"
        draggable={false}
        style={{
          width: mm(innerMm),
          height: mm(innerMm),
          maxWidth: 'none',
          display: 'block',
          imageRendering: 'pixelated',
        }}
      />
    </div>
  );
};

export const OMRSheetRenderer: React.FC<OMRSheetRendererProps> = ({
  config,
  interactive = false,
  selectedAnswers: propSelectedAnswers,
  markedAnswers,
  onSelectAnswer,
  onAnswerChange,
  scale = 1,
  highlightQuestions = {},
  activeQuestion,
  onQuestionFocus,
  containerId = 'printable-omr-container',
}) => {
  const selectedAnswers = propSelectedAnswers || markedAnswers || {};
  const handleSelect = onSelectAnswer || onAnswerChange;

  const layout: OMRComputedLayout = useMemo(() => computeOMRLayout(config), [config]);

  const primaryColor = layout.isMono ? '#000000' : config.bubble?.fillColor || '#0f172a';
  const fontStack =
    config.page?.fontFamily === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : config.page?.fontFamily === 'mono'
      ? '"Courier New", Courier, monospace'
      : 'Helvetica, Arial, ui-sans-serif, system-ui, sans-serif';

  const borderPx =
    config.bubble?.borderThickness === 'thick'
      ? '1.5px'
      : config.bubble?.borderThickness === 'thin'
      ? '0.75px'
      : '1.1px';

  const bubbleRadiusCss =
    config.bubble?.shape === 'square'
      ? '0px'
      : config.bubble?.shape === 'rounded'
      ? '2.5px'
      : '9999px';

  // Render an individual ID grid (Roll / Reg / Centre) using exact layout spec
  const renderIdGrid = (grid: OMRIdGridSpec, x: number, y: number) => {
    const colUnitW = Math.max(grid.boxW, grid.bubbleD);
    const innerW = grid.digits * colUnitW + Math.max(0, grid.digits - 1) * grid.colGap;
    const startXOffset = Math.max(2.0, (grid.widthMm - innerW) / 2);
    const digitFontPt = Number(Math.max(4.8, grid.bubbleD * 1.65).toFixed(1));

    return (
      <div
        key={grid.id}
        style={{
          position: 'absolute',
          left: mm(x),
          top: mm(y),
          width: mm(grid.widthMm),
          height: mm(grid.heightMm),
          backgroundColor: '#ffffff',
          border: `1.1px solid ${primaryColor}`,
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: '100%',
            height: '3.8mm',
            backgroundColor: '#f1f5f9',
            borderBottom: `1px solid ${primaryColor}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '6.2pt',
            fontWeight: 800,
            color: primaryColor,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            boxSizing: 'border-box',
          }}
        >
          {grid.title}
        </div>

        <div
          style={{
            position: 'relative',
            paddingTop: '1mm',
            paddingLeft: mm(startXOffset),
            display: 'flex',
            flexDirection: 'row',
            gap: mm(grid.colGap),
          }}
        >
          {Array.from({ length: grid.digits }).map((_, cIdx) => (
            <div
              key={cIdx}
              style={{
                width: mm(colUnitW),
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
              }}
            >
              {grid.showBoxes && (
                <div
                  style={{
                    width: mm(grid.boxW),
                    height: mm(grid.boxH),
                    border: `0.95px solid ${primaryColor}`,
                    backgroundColor: '#f8fafc',
                    marginBottom: grid.showBubbles ? '0.9mm' : '0mm',
                    boxSizing: 'border-box',
                  }}
                />
              )}
              {grid.showBubbles && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: mm(grid.rowGap),
                  }}
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                    <div
                      key={d}
                      style={{
                        width: mm(grid.bubbleD),
                        height: mm(grid.bubbleD),
                        borderRadius: '9999px',
                        border: `0.85px solid ${primaryColor}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: `${digitFontPt}pt`,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: primaryColor,
                        boxSizing: 'border-box',
                      }}
                    >
                      {d}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Render candidate metadata fields box matching pdfGenerator.ts row breakdown 1:1
  const renderMetaFieldsBox = (rect: RectMm, narrowWidth: boolean) => {
    if (rect.h <= 1) return null;

    interface FieldRow {
      items: Array<{
        label: string;
        value?: string;
        weight: number;
        customBoxes?: number;
      }>;
    }

    const rows: FieldRow[] = [];

    if (config.enableSubjectExam || config.enableDateField) {
      if (narrowWidth && config.enableSubjectExam && config.enableDateField) {
        rows.push({
          items: [{ label: 'EXAM:', value: config.header.examName || '', weight: 1 }],
        });
        rows.push({
          items: [
            { label: 'SUBJECT:', value: config.header.subjectName || '', weight: 1.65 },
            { label: 'DATE:', value: config.header.date || '___/___/20__', weight: 0.65 },
          ],
        });
      } else {
        const rowItems: FieldRow['items'] = [];
        if (config.enableSubjectExam) {
          rowItems.push({ label: 'EXAM:', value: config.header.examName || '', weight: 1.35 });
          rowItems.push({ label: 'SUBJECT:', value: config.header.subjectName || '', weight: 1.35 });
        }
        if (config.enableDateField) {
          rowItems.push({ label: 'DATE:', value: config.header.date || '___/___/20__', weight: 0.55 });
        }
        rows.push({ items: rowItems });
      }
    }

    if (config.enableCandidateName || config.enableClassBatch) {
      if (narrowWidth && config.enableCandidateName && config.enableClassBatch) {
        rows.push({ items: [{ label: 'CANDIDATE NAME:', weight: 1 }] });
        rows.push({ items: [{ label: 'CLASS / BATCH:', weight: 1 }] });
      } else {
        const rowItems: FieldRow['items'] = [];
        if (config.enableCandidateName) rowItems.push({ label: 'CANDIDATE NAME:', weight: 1.65 });
        if (config.enableClassBatch) rowItems.push({ label: 'CLASS / BATCH:', weight: 1 });
        rows.push({ items: rowItems });
      }
    }

    if (config.enableFatherName) {
      rows.push({ items: [{ label: "FATHER'S NAME:", weight: 1 }] });
    }

    const customFields = config.customFields || [];
    if (customFields.length > 0) {
      const perRow = narrowWidth ? 1 : 2;
      for (let i = 0; i < customFields.length; i += perRow) {
        const slice = customFields.slice(i, i + perRow);
        rows.push({
          items: slice.map((cf) => ({
            label: `${(cf.label || 'FIELD').toUpperCase()}:`,
            weight: 1,
            customBoxes: cf.type === 'boxes' || cf.type === 'bubbles' ? cf.digits || 5 : undefined,
          })),
        });
      }
    }

    if (rows.length === 0) return null;

    const labelFontPt = rect.h < 18 ? 6.4 : 7.0;

    return (
      <div
        style={{
          position: 'absolute',
          left: mm(rect.x),
          top: mm(rect.y),
          width: mm(rect.w),
          height: mm(rect.h),
          backgroundColor: '#f8fafc',
          border: `1.1px solid ${primaryColor}`,
          padding: '1.4mm 2.2mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-around',
          overflow: 'hidden',
        }}
      >
        {rows.map((row, rIdx) => (
          <div
            key={rIdx}
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '2.6mm',
              width: '100%',
            }}
          >
            {row.items.map((item, iIdx) => (
              <div
                key={iIdx}
                style={{
                  flex: item.weight,
                  minWidth: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1.2mm',
                }}
              >
                <span
                  style={{
                    fontSize: `${labelFontPt}pt`,
                    fontWeight: 800,
                    color: primaryColor,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {item.label}
                </span>
                {item.customBoxes ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5mm' }}>
                    {Array.from({ length: Math.min(10, Math.max(2, item.customBoxes)) }).map((_, bIdx) => (
                      <div
                        key={bIdx}
                        style={{
                          width: '3.2mm',
                          height: '3.4mm',
                          border: `0.9px solid ${primaryColor}`,
                          backgroundColor: '#ffffff',
                          boxSizing: 'border-box',
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      borderBottom: `1px dotted ${primaryColor}`,
                      fontSize: `${
                        (item.value || '').trim().length > 26
                          ? Math.max(5.2, labelFontPt - 1.3)
                          : (item.value || '').trim().length > 18
                          ? Math.max(5.6, labelFontPt - 0.8)
                          : labelFontPt
                      }pt`,
                      fontWeight: 500,
                      color: '#1e293b',
                      lineHeight: 1.15,
                      whiteSpace: 'normal',
                      overflowWrap: 'break-word',
                      paddingBottom: '0.2mm',
                    }}
                  >
                    {item.value || '\u00A0'}
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  };

  const renderMarkingGuideBox = (rect: RectMm) => {
    if (rect.h < 7 || rect.w < 30) return null;
    return (
      <div
        style={{
          position: 'absolute',
          left: mm(rect.x),
          top: mm(rect.y),
          width: mm(rect.w),
          height: mm(rect.h),
          backgroundColor: '#f8fafc',
          border: `1px solid ${primaryColor}`,
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-evenly',
          padding: '0.8mm 1.5mm',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            fontSize: '6.3pt',
            fontWeight: 800,
            color: primaryColor,
            letterSpacing: '0.03em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
          }}
        >
          MARKING METHOD (USE BLUE / BLACK BALL PEN ONLY)
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4mm',
            fontSize: '6pt',
            fontWeight: 700,
            color: primaryColor,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1.3mm' }}>
            <span
              style={{
                width: '3.3mm',
                height: '3.3mm',
                borderRadius: '9999px',
                backgroundColor: primaryColor,
                border: `1px solid ${primaryColor}`,
                display: 'inline-block',
              }}
            />
            <span>CORRECT (FULL)</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1.3mm' }}>
            <span
              style={{
                width: '3.3mm',
                height: '3.3mm',
                borderRadius: '9999px',
                border: `1px solid ${primaryColor}`,
                backgroundColor: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '6pt',
                lineHeight: 1,
                fontWeight: 800,
              }}
            >
              ×
            </span>
            <span
              style={{
                width: '3.3mm',
                height: '3.3mm',
                borderRadius: '9999px',
                border: `1px solid ${primaryColor}`,
                backgroundColor: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  width: '1.1mm',
                  height: '1.1mm',
                  borderRadius: '9999px',
                  backgroundColor: primaryColor,
                  display: 'inline-block',
                }}
              />
            </span>
            <span>WRONG (CROSS / PARTIAL)</span>
          </span>
        </div>
      </div>
    );
  };

  const renderCandidateBand = (rect: RectMm) => {
    const band = layout.candidateBand;
    if (!band.enabled || band.mode === 'none') return null;

    if (band.mode === 'meta-only') {
      return renderMetaFieldsBox(rect, false);
    }

    if (band.mode === 'side-by-side') {
      let gx = rect.x;
      const gy = rect.y + Math.max(0, (rect.h - band.gridsHeightMm) / 2);
      const gridNodes = band.grids.map((g) => {
        const node = renderIdGrid(g, gx, gy);
        gx += g.widthMm + 2.5;
        return node;
      });

      const rightX = rect.x + band.gridsWidthMm + 3.0;
      const rightW = Math.max(40, rect.x + rect.w - rightX);
      const guideH = band.showMarkingGuide ? 11.5 : 0;
      const metaAvailH =
        band.metaHeightMm > 0
          ? Math.max(band.metaHeightMm, rect.h - (guideH > 0 ? guideH + 1.8 : 0))
          : 0;
      const guideY = metaAvailH > 0 ? rect.y + metaAvailH + 1.8 : rect.y;
      const actualGuideH = Math.max(9.5, rect.y + rect.h - guideY);

      return (
        <>
          {gridNodes}
          {metaAvailH > 0 &&
            renderMetaFieldsBox(
              { x: rightX, y: rect.y, w: rightW, h: metaAvailH },
              rightW < 105
            )}
          {band.showMarkingGuide &&
            renderMarkingGuideBox({ x: rightX, y: guideY, w: rightW, h: actualGuideH })}
        </>
      );
    }

    // Stacked mode
    let curY = rect.y;
    const metaNode =
      band.metaHeightMm > 0
        ? renderMetaFieldsBox({ x: rect.x, y: curY, w: rect.w, h: band.metaHeightMm }, false)
        : null;
    if (band.metaHeightMm > 0) curY += band.metaHeightMm + 1.8;

    let gx = rect.x + Math.max(0, (rect.w - band.gridsWidthMm) / 2);
    const gridNodes = band.grids.map((g) => {
      const node = renderIdGrid(g, gx, curY + 0.8);
      gx += g.widthMm + 2.5;
      return node;
    });

    return (
      <>
        {metaNode}
        {gridNodes}
      </>
    );
  };

  const renderPage1Header = (rect: RectMm) => {
    const h = config.header;
    const logoSize = h.logoSize === 'large' ? 14 : h.logoSize === 'small' ? 9.5 : 12;
    const setBoxW = config.enableSetSeries ? 16.5 : 0;
    const setBoxH = 12.2;

    const hasLeftLogo = h.logoPosition === 'left';
    const hasRightLogo = h.logoPosition === 'right';
    const hasCenterLogo = h.logoPosition === 'center';

    const leftReservedW = hasLeftLogo ? logoSize + 2.5 : 0;
    const rightReservedW =
      (config.enableSetSeries ? setBoxW + 2.5 : 0) + (hasRightLogo ? logoSize + 2.5 : 0);
    const symmetricPad =
      h.textAlignment === 'center' ? Math.max(leftReservedW, rightReservedW) : 0;
    const textAreaX =
      h.textAlignment === 'center' ? rect.x + symmetricPad : rect.x + leftReservedW;
    const textAreaW =
      h.textAlignment === 'center'
        ? Math.max(60, rect.w - symmetricPad * 2)
        : Math.max(60, rect.w - leftReservedW - rightReservedW);

    const titleFontPt = h.headerFontSize === 'large' ? 14 : h.headerFontSize === 'small' ? 10.5 : 12.2;

    const renderLogo = (sizeMm: number) =>
      h.logoUrl ? (
        <img
          src={h.logoUrl}
          alt="Institute Logo"
          referrerPolicy="no-referrer"
          style={{
            width: mm(sizeMm),
            height: mm(sizeMm),
            objectFit: 'contain',
            border: `1px solid ${primaryColor}`,
            padding: '0.4mm',
            backgroundColor: '#ffffff',
            boxSizing: 'border-box',
          }}
        />
      ) : (
        <ShieldCrestSvg sizeMm={sizeMm} strokeColor={primaryColor} />
      );

    return (
      <div
        style={{
          position: 'absolute',
          left: mm(rect.x),
          top: mm(rect.y),
          width: mm(rect.w),
          height: mm(rect.h),
          boxSizing: 'border-box',
          borderBottom: h.showDivider ? `1.5px solid ${primaryColor}` : 'none',
          overflow: 'hidden',
        }}
      >
        {hasLeftLogo && (
          <div style={{ position: 'absolute', left: 0, top: '0.4mm' }}>{renderLogo(logoSize)}</div>
        )}

        {config.enableSetSeries && (
          <div
            style={{
              position: 'absolute',
              right: 0,
              top: '0.4mm',
              width: mm(setBoxW),
              height: mm(setBoxH),
              border: `1.5px solid ${primaryColor}`,
              backgroundColor: '#ffffff',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '4.1mm',
                backgroundColor: '#f1f5f9',
                borderBottom: `1px solid ${primaryColor}`,
                fontSize: '5.8pt',
                fontWeight: 800,
                color: primaryColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                letterSpacing: '0.03em',
              }}
            >
              SET / CODE
            </div>
            <div
              style={{
                flex: 1,
                fontSize: '13pt',
                fontWeight: 900,
                color: primaryColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1,
              }}
            >
              {(h.setSeries || 'A').toUpperCase().slice(0, 3)}
            </div>
          </div>
        )}

        {hasRightLogo && (
          <div
            style={{
              position: 'absolute',
              right: mm(config.enableSetSeries ? setBoxW + 2.5 : 0),
              top: '0.4mm',
            }}
          >
            {renderLogo(logoSize)}
          </div>
        )}

        <div
          style={{
            position: 'absolute',
            left: mm(textAreaX - rect.x),
            top: '0.2mm',
            width: mm(textAreaW),
            textAlign: h.textAlignment || 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems:
              h.textAlignment === 'left'
                ? 'flex-start'
                : h.textAlignment === 'right'
                ? 'flex-end'
                : 'center',
          }}
        >
          {hasCenterLogo && (
            <div style={{ marginBottom: '1mm' }}>
              {renderLogo(h.logoSize === 'large' ? 11 : h.logoSize === 'small' ? 7.5 : 9.2)}
            </div>
          )}

          <div
            style={{
              fontSize: `${titleFontPt}pt`,
              fontWeight: 900,
              color: primaryColor,
              lineHeight: 1.15,
              textTransform: 'uppercase',
              letterSpacing: '-0.01em',
              maxWidth: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {h.schoolName || 'OMR ANSWER SHEET'}
          </div>

          {h.tagline && h.tagline.trim() && (
            <div
              style={{
                fontSize: '7.1pt',
                fontWeight: 700,
                color: '#3c4452',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                lineHeight: 1.2,
                marginTop: '0.4mm',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {h.tagline}
            </div>
          )}

          {h.contactInfo && h.contactInfo.trim() && (
            <div
              style={{
                fontSize: '6.5pt',
                fontWeight: 500,
                color: '#505a69',
                lineHeight: 1.2,
                marginTop: '0.3mm',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {h.contactInfo}
            </div>
          )}

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2.2mm',
              marginTop: '0.8mm',
            }}
          >
            <span
              style={{
                backgroundColor: primaryColor,
                color: '#ffffff',
                fontSize: '7pt',
                fontWeight: 900,
                padding: '0.5mm 2.5mm',
                letterSpacing: '0.05em',
                textTransform: 'uppercase',
                lineHeight: 1.2,
              }}
            >
              OMR ANSWER SHEET
            </span>
            {h.sessionYear && h.sessionYear.trim() && (
              <span style={{ fontSize: '7.1pt', fontWeight: 700, color: primaryColor }}>
                Session: {h.sessionYear}
              </span>
            )}
          </div>

          {h.customNote && h.customNote.trim() && (
            <div
              style={{
                fontSize: '6.8pt',
                fontWeight: 700,
                color: primaryColor,
                marginTop: '0.5mm',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {h.customNote}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderContinuationHeader = (page: OMRPageLayout, rect: RectMm) => (
    <div
      style={{
        position: 'absolute',
        left: mm(rect.x),
        top: mm(rect.y),
        width: mm(rect.w),
        height: mm(rect.h),
        backgroundColor: '#f8fafc',
        border: `1.1px solid ${primaryColor}`,
        padding: '1.4mm 2.4mm',
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '3mm',
        overflow: 'hidden',
      }}
    >
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: '8.4pt',
            fontWeight: 900,
            color: primaryColor,
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {(config.header.schoolName || 'OMR ANSWER SHEET').toUpperCase()} — {config.header.examName || 'OMR SHEET'}
        </div>
        <div style={{ fontSize: '6.7pt', color: '#475569', fontWeight: 600, marginTop: '0.5mm' }}>
          Continued Answer Sheet • Questions {page.startQ} to {page.endQ}
          {config.enableSetSeries ? ` • Set: ${config.header.setSeries || 'A'}` : ''}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '1mm', flexShrink: 0 }}>
        <span
          style={{
            backgroundColor: primaryColor,
            color: '#ffffff',
            fontSize: '7pt',
            fontWeight: 800,
            padding: '0.5mm 2.2mm',
            letterSpacing: '0.04em',
          }}
        >
          PAGE {page.pageNumber} OF {page.totalPages}
        </span>
        {config.enableRollNumber && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.2mm', fontSize: '6.6pt', fontWeight: 800, color: primaryColor }}>
            <span>ROLL NO:</span>
            <span style={{ display: 'inline-block', width: '26mm', borderBottom: `1px dotted ${primaryColor}` }}>
              &nbsp;
            </span>
          </div>
        )}
      </div>
    </div>
  );

  const renderQuestionColumn = (page: OMRPageLayout, col: OMRColumnLayout) => {
    const { x, y, w, h } = col.rect;
    const bubbleD = page.bubbleDiameterMm;

    return (
      <div
        key={col.index}
        style={{
          position: 'absolute',
          left: mm(x),
          top: mm(y),
          width: mm(w),
          height: mm(h),
          backgroundColor: '#ffffff',
          border: `1.1px solid ${primaryColor}`,
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* Column Header Bar */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: mm(page.colHeaderH),
            backgroundColor: '#e2e8f0',
            borderBottom: `1px solid ${primaryColor}`,
            boxSizing: 'border-box',
          }}
        >
          <span
            style={{
              position: 'absolute',
              left: '1.4mm',
              top: 0,
              width: mm(page.qNumWidthMm),
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: `${Math.min(7.5, Math.max(6.0, page.qNumFontPt - 0.3))}pt`,
              fontWeight: 900,
              color: primaryColor,
            }}
          >
            Q.No.
          </span>

          {layout.optionLabels.map((lbl, oIdx) => (
            <span
              key={oIdx}
              style={{
                position: 'absolute',
                left: mm(page.optionCentersOffsetMm[oIdx] - bubbleD / 2),
                top: 0,
                width: mm(bubbleD),
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: `${Math.min(7.5, Math.max(6.0, page.qNumFontPt - 0.3))}pt`,
                fontWeight: 900,
                color: primaryColor,
              }}
            >
              {lbl}
            </span>
          ))}
        </div>

        {/* Rows & Section Banners */}
        {col.items.map((item, idx) => {
          if (item.type === 'section') {
            const isLongLabel = item.label.length > 26;
            const secFontSize =
              item.label.length > 30 ? '5.1pt' : isLongLabel ? '5.5pt' : '6.1pt';
            return (
              <div
                key={`sec-${item.section.id || idx}`}
                style={{
                  width: '100%',
                  height: mm(page.sectionBannerH),
                  backgroundColor: primaryColor,
                  color: '#ffffff',
                  fontSize: secFontSize,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: isLongLabel ? '0.01em' : '0.04em',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: isLongLabel ? '0 0.7mm' : '0 1.2mm',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  boxSizing: 'border-box',
                }}
              >
                {item.label}
              </div>
            );
          }

          const qNum = item.qNum;
          const selected = selectedAnswers[qNum];
          const qHighlight = highlightQuestions[qNum];
          const isActiveRow = interactive && activeQuestion === qNum;

          const rowBg =
            qHighlight === 'correct'
              ? '#ecfdf5'
              : qHighlight === 'wrong'
              ? '#fff1f2'
              : isActiveRow
              ? '#dbeafe'
              : qNum % 2 === 0
              ? '#f8fafc'
              : '#ffffff';

          return (
            <div
              key={qNum}
              onClick={() => interactive && onQuestionFocus?.(qNum)}
              style={{
                position: 'relative',
                width: '100%',
                height: mm(page.rowHeightMm),
                backgroundColor: rowBg,
                borderBottom: '0.6px solid #dae0e8',
                boxShadow: isActiveRow ? 'inset 2.5px 0 0 #2563eb' : undefined,
                boxSizing: 'border-box',
                cursor: interactive ? 'pointer' : 'default',
              }}
            >
              {/* Question Number */}
              <span
                style={{
                  position: 'absolute',
                  left: '1.4mm',
                  top: 0,
                  width: mm(page.qNumWidthMm - 0.4),
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  fontSize: `${page.qNumFontPt}pt`,
                  fontWeight: 800,
                  color: primaryColor,
                  lineHeight: 1,
                }}
              >
                {formatQuestionNumber(qNum, config.numberingStyle)}
              </span>

              {/* Option Bubbles positioned on exact shared center coordinates */}
              {layout.optionLabels.map((optLabel, oIdx) => {
                const isSelected = selected === optLabel;
                const centerX = page.optionCentersOffsetMm[oIdx];

                let bg = '#ffffff';
                let fg = interactive ? '#0f172a' : primaryColor;
                let bColor = interactive ? '#334155' : primaryColor;
                let bubbleShadow: string | undefined;

                if (isSelected) {
                  if (qHighlight === 'correct') {
                    bg = '#059669';
                    fg = '#ffffff';
                    bColor = '#047857';
                  } else if (qHighlight === 'wrong') {
                    bg = '#e11d48';
                    fg = '#ffffff';
                    bColor = '#be123c';
                  } else if (interactive) {
                    bg = '#047857';
                    fg = '#ffffff';
                    bColor = '#064E3B';
                    bubbleShadow = '0 0 0 1.4px #064E3B, 0 0 0 2.8px rgba(16, 185, 129, 0.35)';
                  } else {
                    bg = '#000000';
                    fg = '#ffffff';
                    bColor = '#000000';
                  }
                }

                return (
                  <button
                    key={oIdx}
                    type="button"
                    disabled={!interactive}
                    aria-label={interactive ? `Question ${qNum} Option ${optLabel}` : undefined}
                    aria-pressed={interactive ? isSelected : undefined}
                    data-selected={isSelected ? 'true' : 'false'}
                    className={isSelected && !qHighlight ? 'omr-bubble-selected' : undefined}
                    onClick={(e) => {
                      if (!interactive) return;
                      e.stopPropagation();
                      handleSelect?.(qNum, optLabel);
                    }}
                    style={{
                      position: 'absolute',
                      left: mm(centerX - bubbleD / 2),
                      top: mm((page.rowHeightMm - bubbleD) / 2),
                      width: mm(bubbleD),
                      height: mm(bubbleD),
                      borderRadius: bubbleRadiusCss,
                      border: `${borderPx} solid ${bColor}`,
                      backgroundColor: bg,
                      color: fg,
                      boxShadow: bubbleShadow,
                      fontSize: `${page.bubbleFontPt}pt`,
                      fontWeight: 800,
                      lineHeight: 1,
                      padding: 0,
                      margin: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box',
                      cursor: interactive ? 'pointer' : 'default',
                      outline: 'none',
                      forcedColorAdjust: 'none',
                      WebkitPrintColorAdjust: 'exact',
                      printColorAdjust: 'exact',
                    }}
                  >
                    {optLabel}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  };

  const renderBottomBlock = (page: OMRPageLayout, rect: RectMm) => {
    const b = layout.bottomBlock;
    if (!b.enabled) return null;

    const barcodeVal = buildSheetBarcodeValue(config, page.pageNumber, page.totalPages);
    const qrPayload = buildSheetQrPayload(config, page.pageNumber, page.totalPages);

    const hasRightPanel = b.showSignatures || b.showBarcode || b.showQr;
    const gap = 2.6;
    const leftW =
      b.showInstructions && hasRightPanel
        ? b.instructionsWidthMm > 0
          ? b.instructionsWidthMm
          : Number((rect.w * 0.48).toFixed(2))
        : b.showInstructions
        ? rect.w
        : 0;
    const rightX = b.showInstructions && hasRightPanel ? rect.x + leftW + gap : rect.x;
    const rightW = b.showInstructions && hasRightPanel ? rect.w - leftW - gap : rect.w;

    const qrSize = b.showQr ? Math.min(rect.h, 16.5) : 0;
    const qrGap = b.showQr ? 2.4 : 0;
    const sigAndBarW = rightW - (b.showQr ? qrSize + qrGap : 0);

    const barcodeH = b.showBarcode ? Math.min(8.2, Math.max(6.4, rect.h * 0.38)) : 0;
    const sigH = b.showSignatures
      ? Math.max(8.0, rect.h - (b.showBarcode ? barcodeH + 1.4 : 0))
      : 0;

    const sigBoxes: string[] = [];
    if (config.enableSignatureBox) sigBoxes.push('CANDIDATE SIGNATURE');
    if (config.enableInvigilatorSign) sigBoxes.push('INVIGILATOR SIGNATURE');

    const visibleInstructions = (config.instructions || [])
      .map((line) => String(line || '').trim())
      .filter(Boolean)
      .slice(0, b.maxInstructions);

    return (
      <>
        {b.showInstructions && (
          <div
            style={{
              position: 'absolute',
              left: mm(rect.x),
              top: mm(rect.y),
              width: mm(leftW),
              height: mm(rect.h),
              backgroundColor: '#f8fafc',
              border: `1px solid ${primaryColor}`,
              padding: '1.2mm 2mm',
              boxSizing: 'border-box',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                fontSize: '6.5pt',
                fontWeight: 800,
                color: primaryColor,
                borderBottom: '0.7px solid #b4beca',
                paddingBottom: '0.5mm',
                marginBottom: '0.75mm',
                textTransform: 'uppercase',
              }}
            >
              IMPORTANT INSTRUCTIONS
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: mm(b.instructionItemGapMm || 0.65),
              }}
            >
              {visibleInstructions.map((ins, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: `${b.instructionFontPt || 6.0}pt`,
                    color: '#1e293b',
                    lineHeight: 1.24,
                    whiteSpace: 'normal',
                    overflowWrap: 'break-word',
                  }}
                >
                  {i + 1}. {ins}
                </div>
              ))}
            </div>
          </div>
        )}

        {hasRightPanel && (
          <>
            {b.showSignatures && (
              <div
                style={{
                  position: 'absolute',
                  left: mm(rightX),
                  top: mm(rect.y),
                  width: mm(sigAndBarW),
                  height: mm(sigH),
                  display: 'flex',
                  gap: '2.2mm',
                }}
              >
                {sigBoxes.map((lbl, idx) => (
                  <div
                    key={idx}
                    style={{
                      flex: 1,
                      height: '100%',
                      backgroundColor: '#ffffff',
                      border: `1px solid ${primaryColor}`,
                      boxSizing: 'border-box',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                      alignItems: 'center',
                      padding: '0 2.5mm 1mm',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        borderTop: '0.75px solid #94a3b8',
                        paddingTop: '0.6mm',
                        textAlign: 'center',
                        fontSize: '5.7pt',
                        fontWeight: 800,
                        color: primaryColor,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {lbl}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {b.showBarcode && (
              <div
                style={{
                  position: 'absolute',
                  left: mm(rightX),
                  top: mm(
                    b.showSignatures
                      ? rect.y + sigH + 1.4
                      : rect.y + Math.max(0, (rect.h - barcodeH) / 2)
                  ),
                  width: mm(sigAndBarW),
                  height: mm(
                    Math.max(
                      6.0,
                      b.showSignatures ? rect.h - sigH - 1.4 : barcodeH
                    )
                  ),
                  backgroundColor: '#ffffff',
                  border: '0.8px solid #cbd5e1',
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.4mm 1.2mm',
                  overflow: 'hidden',
                }}
              >
                <Code128Svg
                  value={barcodeVal}
                  widthMm={Math.max(24, Math.min(sigAndBarW - 2.4, 54))}
                  heightMm={Math.max(
                    5.2,
                    (b.showSignatures ? rect.h - sigH - 1.4 : barcodeH) - 0.8
                  )}
                  color={primaryColor}
                />
              </div>
            )}

            {b.showQr && (
              <div
                style={{
                  position: 'absolute',
                  left: mm(rightX + rightW - qrSize),
                  top: mm(rect.y + Math.max(0, (rect.h - qrSize) / 2)),
                }}
              >
                <QrCodeSvg payload={qrPayload} sizeMm={qrSize} borderColor={primaryColor} />
              </div>
            )}
          </>
        )}
      </>
    );
  };

  const renderFooter = (page: OMRPageLayout, rect: RectMm) => (
    <div
      style={{
        position: 'absolute',
        left: mm(rect.x),
        top: mm(rect.y),
        width: mm(rect.w),
        height: mm(rect.h),
        borderTop: `1px solid ${primaryColor}`,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: '6.2pt',
        fontWeight: 700,
        color: '#475569',
        paddingTop: '0.4mm',
      }}
    >
      <span style={{ whiteSpace: 'nowrap' }}>
        A4 (210 × 297 mm) • Q.{page.startQ}–{page.endQ}
      </span>
      <span
        style={{
          color: primaryColor,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          padding: '0 3mm',
        }}
      >
        {sanitizeFooterText(config.footerText)}
      </span>
      <span style={{ whiteSpace: 'nowrap' }}>
        Page {page.pageNumber} of {page.totalPages}
      </span>
    </div>
  );

  const pageWidthPx = A4_WIDTH_MM * MM_TO_PX;
  const pageHeightPx = A4_HEIGHT_MM * MM_TO_PX;
  const pageGapPx = layout.totalPages > 1 ? 20 : 0;
  const totalUnscaledH =
    layout.totalPages * pageHeightPx + Math.max(0, layout.totalPages - 1) * pageGapPx;

  const pagesStack = (
    <div
      id={containerId}
      style={{
        width: mm(A4_WIDTH_MM),
        display: 'flex',
        flexDirection: 'column',
        gap: layout.totalPages > 1 ? `${pageGapPx}px` : '0px',
        fontFamily: fontStack,
        userSelect: 'none',
      }}
    >
      {layout.pages.map((page) => (
        <div
          key={page.pageNumber}
          className="omr-a4-page"
          style={{
            position: 'relative',
            width: mm(A4_WIDTH_MM),
            height: mm(A4_HEIGHT_MM),
            backgroundColor: '#ffffff',
            color: primaryColor,
            colorScheme: 'light',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.12)',
            boxSizing: 'border-box',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {/* Optional diagonal watermark */}
          {config.watermark?.enabled && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                transform: 'rotate(-35deg)',
                opacity: Math.max(0.04, Math.min(0.18, config.watermark.opacity ?? 0.07)),
                zIndex: 0,
              }}
            >
              <span
                style={{
                  fontSize: '34pt',
                  fontWeight: 900,
                  letterSpacing: '0.14em',
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                }}
              >
                {config.watermark.text || 'OFFICIAL OMR'}
              </span>
            </div>
          )}

          {/* Corner Registration Marks + Outer Timing Ticks (strictly outside frameRect) */}
          {layout.enableCornerMarks && (
            <>
              <div style={{ position: 'absolute', left: '4.5mm', top: '4.5mm', width: '4.2mm', height: '4.2mm', backgroundColor: '#000000' }} aria-hidden="true" />
              <div style={{ position: 'absolute', right: '4.5mm', top: '4.5mm', width: '4.2mm', height: '4.2mm', backgroundColor: '#000000' }} aria-hidden="true" />
              <div style={{ position: 'absolute', left: '4.5mm', bottom: '4.5mm', width: '4.2mm', height: '4.2mm', backgroundColor: '#000000' }} aria-hidden="true" />
              <div style={{ position: 'absolute', right: '4.5mm', bottom: '4.5mm', width: '4.2mm', height: '4.2mm', backgroundColor: '#000000' }} aria-hidden="true" />

              {Array.from({ length: 26 }).map((_, idx) => {
                const ty = 18 + (idx * (A4_HEIGHT_MM - 36)) / 25 - 0.45;
                return (
                  <React.Fragment key={idx}>
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: '5.8mm',
                        top: mm(ty),
                        width: '1.6mm',
                        height: '0.9mm',
                        backgroundColor: '#000000',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        right: '5.8mm',
                        top: mm(ty),
                        width: '1.6mm',
                        height: '0.9mm',
                        backgroundColor: '#000000',
                      }}
                    />
                  </React.Fragment>
                );
              })}
            </>
          )}

          {/* Outer Frame Border */}
          {config.header?.showBorder !== false && (
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: mm(layout.frameRect.x),
                top: mm(layout.frameRect.y),
                width: mm(layout.frameRect.w),
                height: mm(layout.frameRect.h),
                border: `1.8px solid ${primaryColor}`,
                boxSizing: 'border-box',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Header */}
          {page.isFirstPage
            ? renderPage1Header(page.headerRect)
            : renderContinuationHeader(page, page.headerRect)}

          {/* Candidate Info & Roll/Reg/Centre Band (Page 1) */}
          {page.candidateRect && renderCandidateBand(page.candidateRect)}

          {/* Question Grid Columns */}
          {page.columns.map((col) => renderQuestionColumn(page, col))}

          {/* Bottom Block (Instructions, Signatures, Real Code 128 Barcode, Real QR Code) */}
          {page.bottomRect && renderBottomBlock(page, page.bottomRect)}

          {/* Page Footer */}
          {renderFooter(page, page.footerRect)}
        </div>
      ))}
    </div>
  );

  if (scale !== 1) {
    return (
      <div
        className="mx-auto"
        style={{
          width: `${Math.round(pageWidthPx * scale)}px`,
          height: `${Math.round(totalUnscaledH * scale)}px`,
          position: 'relative',
          overflow: 'visible',
        }}
      >
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            width: `${pageWidthPx}px`,
            height: `${totalUnscaledH}px`,
          }}
        >
          {pagesStack}
        </div>
      </div>
    );
  }

  return pagesStack;
};
