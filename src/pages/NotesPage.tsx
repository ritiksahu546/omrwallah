import React, { useState } from 'react';
import { ChevronRight, Eye, Info, X } from 'lucide-react';
import { trackOMREvent } from '../utils/analytics';

interface NotesPageProps {
  onNavigate: (route: string) => void;
}

const BTN =
  'inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#dfe6ef] bg-white px-[15px] py-[10px] font-[650] text-[#15233e] transition-[border-color,background-color] duration-150 hover:border-[#9eb8f4] hover:bg-[#f9fbff] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2';

const PRIMARY_BTN =
  'inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[9px] border border-[#235ee8] bg-[#235ee8] px-[15px] py-[10px] font-[650] text-white transition-[border-color,background-color] duration-150 hover:border-[#1647bf] hover:bg-[#1647bf] focus:outline-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#87b0ff] focus-visible:outline-offset-2';

const CARDS: Array<[string, string, string]> = [
  ['CTET Paper 1 Notes', 'CDP + Pedagogy + Content', '₹149'],
  ['CTET Paper 2 Notes', 'CDP + Subject Pedagogy', '₹149'],
  ['MP TET Notes', 'Varg 2 + Varg 3', '₹149'],
];

export const NotesPage: React.FC<NotesPageProps> = ({ onNavigate }) => {
  const [modal, setModal] = useState<'sample' | 'buy' | null>(null);

  const openSample = () => {
    trackOMREvent('sample_viewed', { item_id: 'handwritten_notes', source: 'notes_page' });
    setModal('sample');
  };
  const openBuy = (title: string) => {
    trackOMREvent('product_cta_clicked', {
      item_id: 'handwritten_notes',
      item_name: title,
      source: 'notes_page',
    });
    setModal('buy');
  };

  return (
    <div className="bg-[#f3f6fb] text-[14px] leading-[1.5] text-[#15233e] [font-family:Inter,'Segoe_UI',Arial,sans-serif]">
      <div className="mx-auto w-[calc(100%-28px)] pb-[34px] pt-[25px] md:w-[calc(100%-36px)] min-[1001px]:w-[min(1320px,calc(100%-56px))]">
        <div className="mb-[18px] flex items-center gap-2 text-[12px] text-[#79879b]">
          <a
            href="/"
            onClick={(e) => {
              if (!e.ctrlKey && !e.metaKey && e.button === 0) {
                e.preventDefault();
                onNavigate('home');
              }
            }}
            className="font-semibold text-[#5876bb] hover:underline"
          >
            Home
          </a>
          <ChevronRight className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
          <span>हाथ की लिखाई वाले Notes</span>
        </div>

        <div className="mb-5 flex items-end justify-between gap-4 max-[720px]:flex-col max-[720px]:items-start">
          <div>
            <span className="mb-[7px] block text-[12px] font-[650] text-[#3570d8]">नया · CTET · MP TET</span>
            <h1 className="m-0 mb-[7px] text-[31px] font-bold leading-[1.15] tracking-[-1.1px] max-[720px]:text-[25px]">
              हाथ की लिखाई वाले Notes
            </h1>
            <p className="m-0 max-w-[780px] text-[14px] text-[#66758c]">
              शुद्ध हिंदी और शुद्ध English अलग-अलग PDF · Basic to Advance · उदाहरण · हर अध्याय के बाद MCQ और हल।
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-[14px] min-[721px]:grid-cols-2 min-[1001px]:grid-cols-3">
          {CARDS.map(([title, desc, price]) => (
            <article
              key={title}
              className="flex min-h-[294px] flex-col gap-3 rounded-[15px] border border-[#dfe6ef] bg-white p-[19px] shadow-[0_2px_8px_rgba(25,45,80,0.045)]"
            >
              <div className="mx-auto min-h-[215px] w-[200px] -rotate-[3deg] rounded-[6px] border border-[#e3d9b8] border-l-[3px] border-l-[#f2a7a7] bg-[repeating-linear-gradient(#fffdf3,#fffdf3_21px,#dbe7f5_22px)] py-4 pl-[22px] pr-[14px] text-[#1d3a8f] shadow-[0_10px_30px_rgba(138,122,58,0.2)] [font-family:'Segoe_Print','Comic_Sans_MS',cursive]">
                <b className="text-[15px] text-[#c2185b]">{title}</b>
                <div className="text-[12px] leading-[22px]">Basic → Advance ✓</div>
                <div className="text-[12px] leading-[22px]">उदाहरण + Trick ✓</div>
                <div className="text-[12px] leading-[22px]">MCQ + हल ✓</div>
                <div className="text-[12px] leading-[22px] text-[#c2185b]">OMRWallah.in</div>
              </div>
              <h3 className="m-0 text-[18px] font-bold leading-[1.35]">{title}</h3>
              <p className="m-0 text-[#66758c]">{desc}</p>
              <div className="text-[26px] font-extrabold">{price}</div>
              <div className="mt-auto flex gap-2 pt-[5px]">
                <button
                  type="button"
                  onClick={openSample}
                  className={`${PRIMARY_BTN} flex-1`}
                >
                  <Eye className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
                  मुफ़्त Sample
                </button>
                <button type="button" onClick={() => openBuy(title)} className={`${BTN} flex-1`}>
                  खरीदें
                </button>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-7 flex items-center gap-[10px] rounded-[11px] border border-[#efdfaf] bg-[#fff9ed] px-[15px] py-[13px] text-[13px] text-[#7d5623]">
          <Info className="h-5 w-5 shrink-0 stroke-[1.8]" aria-hidden="true" />
          <div>Notes अभी तैयार हो रहे हैं — Sample देखकर बताओ कैसा लगा। हर page पर OMRWallah branding रहेगी।</div>
        </div>
      </div>

      {modal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0f1e3d]/50 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={modal === 'sample' ? 'Notes sample' : 'Notes जल्द आ रहे हैं'}
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-[460px] rounded-[15px] bg-white p-[22px] shadow-[0_20px_50px_rgba(9,37,76,0.35)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <h3 className="m-0 text-[17px] font-bold leading-[1.35]">
                {modal === 'sample' ? 'मुफ़्त Sample' : 'Notes जल्द आ रहे हैं'}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModal(null)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border border-[#dfe6ef] bg-white text-[#516078] hover:bg-[#f9fbff]"
              >
                <X className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
              </button>
            </div>
            {modal === 'sample' ? (
              <>
                <img
                  src="/images/notes/notes-page.webp"
                  alt="CTET Handwritten Notes ka asal sample page"
                  className="mx-auto block max-h-[52vh] w-auto rounded-[8px] border border-[#e3d9b8]"
                  loading="lazy"
                  decoding="async"
                />
                <p className="mb-0 mt-3 text-[#66758c]">
                  असली notes का एक page ऐसा दिखेगा — शुद्ध हिंदी + शुद्ध English।
                </p>
              </>
            ) : (
              <p className="m-0 text-[#66758c]">
                ये Notes अभी तैयार हो रहे हैं। तैयार होते ही यहीं से खरीद सकेंगे।
              </p>
            )}
            <button
              type="button"
              onClick={() => setModal(null)}
              className={`${PRIMARY_BTN} mt-4 w-full`}
            >
              {modal === 'sample' ? 'Close' : 'ठीक है'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
