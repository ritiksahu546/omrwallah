import { useState, useCallback } from 'react';
import { OMRConfig } from '../types/omr';
import { TEMPLATES_DATA } from '../data/templates';
import { downloadOMRVectorPdf } from '../utils/pdfGenerator';
import { trackOMREvent } from '../utils/analytics';
import { notifyPdfDownloaded } from '../utils/postDownloadBanner';

/**
 * Provides one-click true-vector A4 PDF downloads for any OMRConfig directly on
 * landing and template pages without requiring login or off-screen DOM rendering.
 */
export function useInstantOMRPdfDownload(
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void
) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const triggerDownload = useCallback(
    async (
      id: string,
      config: OMRConfig,
      filename: string,
      meta?: {
        examType?: string;
        sourcePage?: string;
        isTemplate?: boolean;
        durationMinutes?: number;
      }
    ) => {
      if (downloadingId) return;
      setDownloadingId(id);

      showToast?.('Generating vector A4 PDF...', 'info');

      try {
        const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
        const monoConfig: OMRConfig = {
          ...config,
          printMode: 'monochrome',
        };
        const ok = await downloadOMRVectorPdf(monoConfig, safeName);
        if (ok) {
          const matchedTemplate = TEMPLATES_DATA.find((t) => t.id === id);
          const resolvedDurationMinutes =
            typeof meta?.durationMinutes === 'number' && meta.durationMinutes > 0
              ? meta.durationMinutes
              : matchedTemplate?.durationMinutes;
          const eventParams = {
            template_id: id,
            exam_type: meta?.examType,
            question_count: config.questionsCount,
            options_count: config.optionsCount,
            source_page: meta?.sourcePage,
          };
          trackOMREvent('pdf_downloaded', eventParams);
          if (meta?.isTemplate !== false) {
            trackOMREvent('template_downloaded', eventParams);
          }
          notifyPdfDownloaded({
            id: `${id}-practice`,
            name: `${config.header?.examName || meta?.examType || 'Custom'} ${config.questionsCount}Q Practice Sheet`,
            questionsCount: config.questionsCount,
            optionsCount: config.optionsCount,
            durationMinutes: resolvedDurationMinutes,
            sections: config.sections,
            examType: meta?.examType || 'blank',
            sourcePage: meta?.sourcePage || 'template_download',
            filename: safeName,
          });
          showToast?.(`Downloaded ${safeName} (A4 vector print-ready)`, 'success');
        } else {
          showToast?.('Could not generate PDF. Please try opening the sheet in Creator.', 'error');
        }
      } finally {
        setDownloadingId(null);
      }
    },
    [downloadingId, showToast]
  );

  return {
    downloadingId,
    triggerDownload,
    pdfRenderHost: null,
  };
}
