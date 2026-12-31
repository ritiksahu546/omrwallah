import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  ArrowRight,
  HelpCircle,
  CheckCircle2,
  Eye,
  Play,
  ClipboardCheck,
  Clock,
  Languages,
  BookOpen,
  Printer,
} from 'lucide-react';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { TestPassContextualCta } from '../../components/common/TestPassContextualCta';
import { TemplatePreviewModal } from '../../components/omr/TemplatePreviewModal';
import { useInstantOMRPdfDownload } from '../../hooks/useInstantOMRPdfDownload';
import { TEMPLATES_DATA } from '../../data/templates';
import { CTET_STATIC_OMR_PDFS } from '../../data/staticPdfs';
import { OMRTemplate, PracticeLaunchConfig } from '../../types/omr';
import { trackOMREvent } from '../../utils/analytics';
import { notifyPdfDownloaded } from '../../utils/postDownloadBanner';

interface HindiCtetOMRPageProps {
  onNavigate: (route: string) => void;
  onSelectTemplate?: (templateId: string) => void;
  onStartPractice?: (preset: PracticeLaunchConfig) => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const HINDI_CTET_FAQS = [
  {
    question: 'सीटेट पेपर 1 और पेपर 2 ओएमआर शीट में कुल कितने प्रश्न होते हैं?',
    answer:
      'सीटेट पेपर 1 (कक्षा 1–5) और पेपर 2 (कक्षा 6–8) दोनों में 150 बहुविकल्पीय प्रश्न होते हैं, जिनके कुल 150 अंक होते हैं। परीक्षा की अवधि 2 घंटे 30 मिनट (150 मिनट) होती है और इसमें कोई नेगेटिव मार्किंग नहीं होती।',
  },
  {
    question: 'सीटेट पेपर 1 की ओएमआर शीट में विषयों का सही क्रम क्या होता है?',
    answer:
      'सीटेट पेपर 1 पाँच भागों में विभाजित होता है (प्रत्येक में 30 प्रश्न): भाग I बाल विकास एवं शिक्षाशास्त्र (प्रश्न 1–30), भाग II गणित (प्रश्न 31–60), भाग III पर्यावरण अध्ययन (प्रश्न 61–90), भाग IV भाषा I — अनिवार्य (प्रश्न 91–120), और भाग V भाषा II — अनिवार्य (प्रश्न 121–150)।',
  },
  {
    question: 'सीटेट पेपर 2 की ओएमआर शीट में कौन-कौन से भाग होते हैं?',
    answer:
      'सीटेट पेपर 2 में चार भाग होते हैं (कुल 150 प्रश्न): बाल विकास एवं शिक्षाशास्त्र (30 प्रश्न), भाषा I — अनिवार्य (30 प्रश्न), भाषा II — अनिवार्य (30 प्रश्न), और वैकल्पिक भाग जिसमें गणित एवं विज्ञान (60 प्रश्न) या सामाजिक अध्ययन / सामाजिक विज्ञान (60 प्रश्न) में से किसी एक का चयन किया जाता है।',
  },
  {
    question: 'सीटेट ओएमआर शीट भरने के लिए कौन सा पेन उपयोग करना चाहिए?',
    answer:
      'गोले पूरी तरह गहराने के लिए केवल नीले या काले बॉलपॉइंट पेन का उपयोग करें। जेल पेन, पेंसिल, व्हाइटनर फ्लूइड या उत्तर ग्रिड पर अनावश्यक निशान लगाने से बचें।',
  },
  {
    question: 'क्या ये सीटेट ओएमआर शीट PDF आधिकारिक CBSE शीट हैं?',
    answer:
      'नहीं। OMRWallah पर उपलब्ध सभी सीटेट पेपर 1 और पेपर 2 ओएमआर शीट PDF केवल स्व-अध्ययन और मॉक अभ्यास के लिए अनौपचारिक शैक्षिक संसाधन हैं। हमारा CBSE या CTET से कोई आधिकारिक संबंध नहीं है।',
  },
];

export const HindiCtetOMRPage: React.FC<HindiCtetOMRPageProps> = ({
  onNavigate,
  onSelectTemplate,
  onStartPractice,
  showToast,
}) => {
  const { downloadingId, triggerDownload, pdfRenderHost } = useInstantOMRPdfDownload(showToast);
  const [previewTemplate, setPreviewTemplate] = useState<OMRTemplate | null>(null);

  const paper1Template = TEMPLATES_DATA.find((t) => t.id === 'ctet-paper1-150')!;
  const paper2Template = TEMPLATES_DATA.find((t) => t.id === 'ctet-paper2-150')!;
  const paper1Static = CTET_STATIC_OMR_PDFS.find((p) => p.templateId === 'ctet-paper1-150')!;
  const paper2Static = CTET_STATIC_OMR_PDFS.find((p) => p.templateId === 'ctet-paper2-150')!;

  const ctetPapers = [
    {
      template: paper1Template,
      staticPdf: paper1Static,
      paperLabel: 'पेपर 1 • कक्षा 1–5 (प्राथमिक स्तर)',
      displayTitle: 'सीटेट पेपर 1 ओएमआर शीट PDF (150 प्रश्न)',
      displayDesc:
        'प्राथमिक शिक्षक अभ्यास के लिए 150 प्रश्नों की ब्लैक-एंड-व्हाइट A4 OMR शीट, जिसमें 1–4 विकल्प गोले और आधिकारिक क्रम के पाँचों भाग शामिल हैं।',
      altText:
        'सीटेट पेपर 1 की 150 प्रश्नों वाली अनौपचारिक अभ्यास ओएमआर शीट PDF का A4 ब्लैक-एंड-व्हाइट प्रीव्यू, जिसमें बाल विकास, गणित, पर्यावरण अध्ययन, भाषा I और भाषा II के पाँच भाग हैं',
      highlights: [
        'भाग I: बाल विकास एवं शिक्षाशास्त्र (प्रश्न 1–30)',
        'भाग II: गणित (प्रश्न 31–60)',
        'भाग III: पर्यावरण अध्ययन / EVS (प्रश्न 61–90)',
        'भाग IV: भाषा I — अनिवार्य (प्रश्न 91–120)',
        'भाग V: भाषा II — अनिवार्य (प्रश्न 121–150)',
      ],
    },
    {
      template: paper2Template,
      staticPdf: paper2Static,
      paperLabel: 'पेपर 2 • कक्षा 6–8 (उच्च प्राथमिक स्तर)',
      displayTitle: 'सीटेट पेपर 2 ओएमआर शीट PDF (150 प्रश्न)',
      displayDesc:
        'उच्च प्राथमिक शिक्षक अभ्यास के लिए 150 प्रश्नों की ब्लैक-एंड-व्हाइट A4 OMR शीट, जिसमें 1–4 विकल्प गोले और पेपर 2 के चारों भाग शामिल हैं।',
      altText:
        'सीटेट पेपर 2 की 150 प्रश्नों वाली अनौपचारिक अभ्यास ओएमआर शीट PDF का A4 ब्लैक-एंड-व्हाइट प्रीव्यू, जिसमें बाल विकास, भाषा I, भाषा II और गणित-विज्ञान या सामाजिक अध्ययन का वैकल्पिक भाग है',
      highlights: [
        'बाल विकास एवं शिक्षाशास्त्र (30 प्रश्न)',
        'भाषा I — अनिवार्य (30 प्रश्न)',
        'भाषा II — अनिवार्य (30 प्रश्न)',
        'गणित एवं विज्ञान (60 प्रश्न) या सामाजिक अध्ययन / सामाजिक विज्ञान (60 प्रश्न)',
      ],
    },
  ];

  const handleLaunchPractice = (tmpl: OMRTemplate) => {
    if (onStartPractice) {
      onStartPractice({
        id: tmpl.id,
        name: tmpl.name,
        questionsCount: tmpl.questions,
        durationMinutes: tmpl.durationMinutes || 150,
        optionsCount: 4,
        sections: tmpl.config.sections,
        examType: 'CTET',
      });
    } else {
      onNavigate('practice');
    }
  };

  const handleStaticDownload = (templateId: string, filename: string, source: string) => {
    trackOMREvent('pdf_downloaded', {
      template_id: templateId,
      exam_type: 'CTET',
      question_count: 150,
      options_count: 4,
      source_page: source,
      action_type: 'static_pdf',
    });
    notifyPdfDownloaded({
      id: `${templateId}-practice`,
      name: 'CTET 150Q Online OMR Practice',
      questionsCount: 150,
      optionsCount: 4,
      durationMinutes: 150,
      examType: 'CTET',
      sourcePage: source,
      filename,
    });
    showToast?.(`${filename} डाउनलोड हो रहा है (A4 प्रिंट-रेडी PDF)`, 'success');
  };

  return (
    <div lang="hi" className="bg-[#F8FAFC] min-h-screen py-6 sm:py-10 px-4 sm:px-6 lg:px-8 leading-relaxed">
      <div className="max-w-6xl mx-auto space-y-10 sm:space-y-12">
        {/* Top Breadcrumb + English Language Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Breadcrumbs
            items={[
              { label: 'होम', route: 'home', path: '/' },
              { label: 'CTET OMR Guide (English)', route: 'ctet-omr-sheet', path: '/ctet-omr-sheet' },
              { label: 'सीटेट ओएमआर शीट (हिंदी)' },
            ]}
            onNavigate={onNavigate}
          />
          <a
            href="https://omrwallah.in/ctet-omr-sheet"
            hrefLang="en"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('ctet-omr-sheet');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-lg text-xs font-bold text-[#1E1B4B] transition"
          >
            <Languages className="w-3.5 h-3.5 text-[#C2410C]" />
            <span>Read in English</span>
          </a>
        </div>

        {/* Hero Section */}
        <header className="text-center space-y-3 sm:space-y-4">
          <div className="ow-kicker">अनौपचारिक अभ्यास • 150 प्रश्न • निःशुल्क</div>
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.2]">
            सीटेट ओएमआर शीट PDF डाउनलोड – पेपर 1 और पेपर 2 (निःशुल्क अभ्यास)
          </h1>
          <p className="text-sm sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
            पेपर 1 (कक्षा 1–5) और पेपर 2 (कक्षा 6–8) दोनों में 150 प्रश्न, 150 अंक और 150 मिनट। ऑफलाइन अभ्यास के लिए A4 PDF बिना साइनअप डाउनलोड करें या ऑनलाइन मॉक शुरू करें।
          </p>

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <a
              href={paper1Static.pdfPath}
              download={paper1Static.pdfFilename}
              onClick={() =>
                handleStaticDownload(
                  paper1Template.id,
                  paper1Static.pdfFilename,
                  'hindi-ctet-omr-hero'
                )
              }
              className="min-h-[44px] inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>पेपर 1 ओएमआर PDF डाउनलोड करें</span>
            </a>
            <a
              href={paper2Static.pdfPath}
              download={paper2Static.pdfFilename}
              onClick={() =>
                handleStaticDownload(
                  paper2Template.id,
                  paper2Static.pdfFilename,
                  'hindi-ctet-omr-hero'
                )
              }
              className="min-h-[44px] inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 bg-[#1E1B4B] hover:bg-[#312E81] text-white text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>पेपर 2 ओएमआर PDF डाउनलोड करें</span>
            </a>
          </div>
        </header>

        {/* Unofficial Disclaimer */}
        <div className="p-4 sm:p-5 bg-amber-50/90 border border-amber-200 rounded-2xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-amber-950 leading-relaxed">
            <strong>अस्वीकरण (Disclaimer):</strong> ये सभी सीटेट पेपर 1 और पेपर 2 ओएमआर शीट केवल छात्रों के स्व-अध्ययन और मॉक अभ्यास के लिए बनाई गई <strong>अनौपचारिक अभ्यास शीट</strong> हैं। OMRWallah का CBSE (केंद्रीय माध्यमिक शिक्षा बोर्ड) या CTET से कोई आधिकारिक संबंध नहीं है। परीक्षा के दिन कृपया अपने वास्तविक प्रश्न पत्र और प्रवेश पत्र के निर्देशों का ही पालन करें।
          </p>
        </div>

        {/* Paper 1 & Paper 2 Download Cards */}
        <section className="space-y-5">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              सीटेट पेपर 1 और पेपर 2 A4 ओएमआर शीट (निःशुल्क PDF)
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              नीचे दी गई दोनों शीट 150 प्रश्नों और 1–4 विकल्प गोलों के साथ मानक A4 प्रिंटर के लिए तैयार हैं।
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ctetPapers.map((paper) => (
              <article
                key={paper.template.id}
                className="ow-card overflow-hidden flex flex-col justify-between hover:border-indigo-300 transition-all"
              >
                <div className="bg-slate-100 border-b border-slate-200 p-5 flex items-center justify-center relative">
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(paper.template)}
                    className="block w-full max-w-[260px] aspect-[600/848] bg-white rounded-lg border border-slate-300 overflow-hidden shadow-xs hover:shadow-md transition-shadow cursor-pointer"
                    aria-label={`${paper.displayTitle} प्रीव्यू देखें`}
                  >
                    <img
                      src={paper.staticPdf.previewImage}
                      alt={paper.altText}
                      width={paper.staticPdf.imageWidth}
                      height={paper.staticPdf.imageHeight}
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </button>
                  <span className="absolute top-3 left-3 text-[11px] font-bold px-2.5 py-1 rounded-md bg-white/95 border border-slate-200 text-[#1E1B4B]">
                    {paper.paperLabel}
                  </span>
                </div>

                <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <h3 className="text-xl font-extrabold text-slate-900">{paper.displayTitle}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{paper.displayDesc}</p>

                    <div className="space-y-1.5 pt-1">
                      <div className="text-xs font-bold text-slate-500">विषय संरचना:</div>
                      <ul className="space-y-1.5 text-sm text-slate-700">
                        {paper.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-[#1E1B4B] shrink-0 mt-1" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-4 border-t border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <a
                        href={paper.staticPdf.pdfPath}
                        download={paper.staticPdf.pdfFilename}
                        onClick={() =>
                          handleStaticDownload(
                            paper.template.id,
                            paper.staticPdf.pdfFilename,
                            'hindi-ctet-omr-card'
                          )
                        }
                        className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>PDF डाउनलोड करें</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setPreviewTemplate(paper.template)}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-indigo-50 text-[#1E1B4B] border border-indigo-200 text-xs sm:text-sm font-bold rounded-xl transition cursor-pointer"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>प्रीव्यू देखें</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleLaunchPractice(paper.template)}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>ऑनलाइन अभ्यास</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectTemplate) onSelectTemplate(paper.template.id);
                          else onNavigate('creator');
                        }}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg transition cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>शीट कस्टमाइज़ करें</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Official Structure Comparison Table in Hindi */}
        <section className="ow-card overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              सीटेट पेपर 1 और पेपर 2 परीक्षा पैटर्न एवं भाग क्रम
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-white border-b border-slate-200 text-slate-600 text-xs">
                  <th className="py-3 px-4 font-bold">परीक्षा</th>
                  <th className="py-3 px-4 font-bold">भाग और सही क्रम</th>
                  <th className="py-3 px-4 font-bold">कुल प्रश्न / अंक</th>
                  <th className="py-3 px-4 font-bold">समय और मार्किंग</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="align-top">
                  <td className="py-4 px-4 font-bold text-slate-900 whitespace-nowrap">
                    पेपर 1<br />
                    <span className="text-xs font-medium text-slate-500">कक्षा 1–5 (प्राथमिक)</span>
                  </td>
                  <td className="py-4 px-4 text-slate-700 leading-relaxed">
                    <strong>पाँच भाग:</strong> भाग I बाल विकास एवं शिक्षाशास्त्र (प्रश्न 1–30), भाग II गणित (प्रश्न 31–60), भाग III पर्यावरण अध्ययन (प्रश्न 61–90), भाग IV भाषा I — अनिवार्य (प्रश्न 91–120), भाग V भाषा II — अनिवार्य (प्रश्न 121–150)
                  </td>
                  <td className="py-4 px-4 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    150 प्रश्न / 150 अंक
                  </td>
                  <td className="py-4 px-4 text-slate-600">
                    150 मिनट (2.5 घंटे)<br />
                    कोई नेगेटिव मार्किंग नहीं
                  </td>
                </tr>
                <tr className="align-top">
                  <td className="py-4 px-4 font-bold text-slate-900 whitespace-nowrap">
                    पेपर 2<br />
                    <span className="text-xs font-medium text-slate-500">कक्षा 6–8 (उच्च प्राथमिक)</span>
                  </td>
                  <td className="py-4 px-4 text-slate-700 leading-relaxed">
                    <strong>चार भाग:</strong> बाल विकास एवं शिक्षाशास्त्र (30 प्रश्न), भाषा I — अनिवार्य (30 प्रश्न), भाषा II — अनिवार्य (30 प्रश्न), और वैकल्पिक भाग: गणित एवं विज्ञान (60 प्रश्न) <strong>या</strong> सामाजिक अध्ययन / सामाजिक विज्ञान (60 प्रश्न)
                  </td>
                  <td className="py-4 px-4 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    150 प्रश्न / 150 अंक
                  </td>
                  <td className="py-4 px-4 text-slate-600">
                    150 मिनट (2.5 घंटे)<br />
                    कोई नेगेटिव मार्किंग नहीं
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Online Practice & PYQ Strip */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="ow-card p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#1E1B4B]">
              <BookOpen className="w-5 h-5" />
              <h2 className="text-lg font-extrabold text-slate-900">
                सीटेट पिछले वर्षों के प्रश्न पत्र (PYQ) हल करें
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              स्प्लिट-व्यू PDF और डिजिटल OMR शीट के साथ प्रकाशित सीटेट पेपर 1 और पेपर 2 के प्रश्न पत्रों का ऑनलाइन अभ्यास करें और तुरंत अपना स्कोरकार्ड देखें।
            </p>
            <a
              href="https://omrwallah.in/pyq/ctet"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                  e.preventDefault();
                  onNavigate('pyq/ctet');
                }
              }}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C] hover:text-[#9A3412] hover:underline"
            >
              <span>सीटेट PYQ लाइब्रेरी खोलें</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="ow-card p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#1E1B4B]">
              <Play className="w-5 h-5" />
              <h2 className="text-lg font-extrabold text-slate-900">
                150 मिनट के टाइमर के साथ ऑनलाइन OMR अभ्यास
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              मोबाइल या कंप्यूटर पर सीधे गोले भरने की गति बढ़ाएँ। अपनी उत्तर कुंजी जोड़ें, सटीकता जाँचें और तुरंत प्रिंट करने योग्य रिज़ल्ट PDF प्राप्त करें।
            </p>
            <button
              type="button"
              onClick={() => handleLaunchPractice(paper1Template)}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#C2410C] hover:text-[#9A3412] hover:underline cursor-pointer"
            >
              <span>सीटेट ऑनलाइन मॉक शुरू करें</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* How to Print & Fill Guide in Hindi */}
        <section className="ow-card p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-2.5">
            <Printer className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              सीटेट ओएमआर शीट सही तरीके से प्रिंट और भरने के नियम
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-700">
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>100% स्केल (Actual Size) पर प्रिंट करें:</strong> प्रिंटर सेटिंग में &ldquo;Fit to Page&rdquo; बंद रखें और सफेद A4 पेपर (210 × 297 मिमी, 70–80 GSM) पर ब्लैक-एंड-व्हाइट मोड चुनें।
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>नीला या काला बॉलपॉइंट पेन इस्तेमाल करें:</strong> प्रत्येक प्रश्न के सामने केवल एक ही गोले को पूरी तरह गहरा भरें। जेल पेन, पेंसिल या व्हाइटनर का उपयोग न करें।
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>भाषा I और भाषा II कोड ध्यान से मिलाएँ:</strong> अपने प्रश्न पत्र पुस्तिका और प्रवेश पत्र के अनुसार ही भाषा कोड और विषय वर्ग के गोले भरने का अभ्यास करें।
              </p>
            </div>
            <div className="flex items-start gap-2.5 p-4 bg-[#F8FAFC] rounded-xl border border-slate-200/90">
              <CheckCircle2 className="w-5 h-5 text-[#1E1B4B] shrink-0 mt-0.5" />
              <p>
                <strong>समय प्रबंधन का अभ्यास करें:</strong> चूँकि नेगेटिव मार्किंग नहीं होती, इसलिए 150 मिनट में सभी 150 प्रश्न बिना खाली छोड़े सही क्रम में भरने की आदत डालें।
              </p>
            </div>
          </div>
        </section>

        {/* Hindi FAQ matching FAQPage JSON-LD verbatim */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1E1B4B]" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              सीटेट ओएमआर शीट से जुड़े अक्सर पूछे जाने वाले प्रश्न (FAQ)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HINDI_CTET_FAQS.map((faq) => (
              <div key={faq.question} className="ow-card p-5 space-y-2">
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Internal Links Strip */}
        <section className="ow-card p-5 sm:p-6 space-y-3">
          <h2 className="text-base font-extrabold text-slate-900">अन्य उपयोगी निःशुल्क OMR संसाधन</h2>
          <div className="flex flex-wrap gap-2.5 text-xs sm:text-sm">
            {[
              { label: 'CTET OMR Guide (English)', route: 'ctet-omr-sheet', href: '/ctet-omr-sheet' },
              { label: 'REET OMR Sheet PDF (150 Qs)', route: 'reet-omr-sheet', href: '/reet-omr-sheet' },
              { label: 'UPTET OMR Sheet PDF (150 Qs)', route: 'uptet-omr-sheet', href: '/uptet-omr-sheet' },
              { label: 'Blank OMR Sheet PDF (25–200 Qs)', route: 'blank-omr-sheet-pdf', href: '/blank-omr-sheet-pdf' },
              { label: 'सभी OMR Sheet PDF डाउनलोड', route: 'omr-sheet-pdf', href: '/omr-sheet-pdf' },
              { label: 'कस्टम OMR शीट क्रिएटर', route: 'creator', href: '/creator' },
              { label: 'OMR टेम्प्लेट्स लाइब्रेरी', route: 'templates', href: '/templates' },
              { label: 'सीटेट PYQ अभ्यास', route: 'pyq/ctet', href: '/pyq/ctet' },
              { label: 'ऑनलाइन OMR अभ्यास', route: 'practice', href: '/practice' },
            ].map((link) => (
              <a
                key={link.route}
                href={`https://omrwallah.in${link.href}`}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                    e.preventDefault();
                    onNavigate(link.route);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-[#1E1B4B] font-semibold transition"
              >
                {link.label}
              </a>
            ))}
          </div>
        </section>
      </div>

      <div className="max-w-6xl mx-auto mt-10">
        <TestPassContextualCta
          examName="CTET"
          planLabel="Teaching Pass ₹149"
          source="hindi_ctet_guide"
          onNavigate={onNavigate}
        />
      </div>

      <TemplatePreviewModal
        title={previewTemplate ? `${previewTemplate.name} — A4 प्रीव्यू` : ''}
        subtitle={
          previewTemplate
            ? '150 प्रश्न • 4 विकल्प (1–4) • 5 कॉलम • अनौपचारिक अभ्यास शीट'
            : undefined
        }
        config={previewTemplate?.config || null}
        isDownloading={Boolean(previewTemplate && downloadingId === previewTemplate.id)}
        onClose={() => setPreviewTemplate(null)}
        onDownloadPdf={
          previewTemplate
            ? () =>
                triggerDownload(
                  previewTemplate.id,
                  previewTemplate.config,
                  `${previewTemplate.id}.pdf`,
                  {
                    examType: 'CTET',
                    sourcePage: 'hindi-ctet-omr-modal',
                    durationMinutes: previewTemplate.durationMinutes,
                  }
                )
            : undefined
        }
        onStartPractice={
          previewTemplate
            ? () => {
                const target = previewTemplate;
                setPreviewTemplate(null);
                handleLaunchPractice(target);
              }
            : undefined
        }
        onCustomize={
          previewTemplate
            ? () => {
                const tid = previewTemplate.id;
                setPreviewTemplate(null);
                if (onSelectTemplate) onSelectTemplate(tid);
                else onNavigate('creator');
              }
            : undefined
        }
      />

      {pdfRenderHost}
    </div>
  );
};
