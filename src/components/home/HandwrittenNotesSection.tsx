import React, { useState } from 'react';
import { BookOpen, Check, PenLine, X } from 'lucide-react';
import { trackOMREvent } from '../../utils/analytics';

/**
 * Handwritten Notes section — Ritik ke approved homepage preview jaisa
 * (workspace/proactivity/notes-homepage/preview.html).
 *
 * Sach: notes abhi taiyaar ho rahe hain, checkout live nahi hai. Isliye
 * "खरीदें" par nakli payment nahi khulta — "जल्द आ रहा है" dikhta hai aur
 * interest GA4 me track hota hai. Sample asal notes page dikhata hai.
 */

const NOTE_PRODUCTS = [
  {
    id: 'ctet-paper-1-notes',
    badge: 'Paper 1',
    title: 'CTET Notes',
    sub: 'कक्षा 1–5 · Class 1–5',
  },
  {
    id: 'ctet-paper-2-notes',
    badge: 'Paper 2',
    title: 'CTET Notes',
    sub: 'कक्षा 6–8 · Class 6–8',
  },
  {
    id: 'mp-tet-notes',
    badge: 'MP TET',
    title: 'MP TET Notes',
    sub: 'वर्ग 2 · वर्ग 3',
  },
] as const;

const TICKS: Array<{ main: string; small: string }> = [
  { main: 'शुद्ध हिंदी और शुद्ध English', small: '— अलग-अलग PDF' },
  { main: 'आधारभूत से उन्नत', small: '· Basic to Advance' },
  { main: 'हर अध्याय के बाद MCQ', small: '+ हल (Solution)' },
  { main: 'समझने के लिए उदाहरण', small: 'हर विषय में' },
];

const INSIDE = [
  { n: '1', label: 'Basic → Advance' },
  { n: '2', label: 'उदाहरण · Example' },
  { n: '3', label: 'अध्याय MCQ' },
  { n: '4', label: 'हल · Solution' },
];

export const HandwrittenNotesSection: React.FC<{ variant?: 'mobile' | 'desktop' }> = ({ variant = 'desktop' }) => {
  const productsId = `handwritten-notes-products-${variant}`;
  const [sampleOpen, setSampleOpen] = useState(false);
  const [interestId, setInterestId] = useState<string | null>(null);

  const openSample = (source: string) => {
    trackOMREvent('sample_viewed', {
      source,
      item_id: 'handwritten_notes',
      item_name: 'Handwritten Notes Sample',
    });
    setSampleOpen(true);
  };

  const showInterest = (id: string, name: string) => {
    trackOMREvent('product_cta_clicked', {
      source: 'home_notes_card',
      item_id: id,
      item_name: name,
      target_route: 'notes-coming-soon',
    });
    setInterestId(id);
  };

  return (
    <section aria-label="Handwritten Notes" className="ow-notes-sec">
      <style>{`
        @font-face{font-family:'Kalam Notes';src:url('/fonts/kalam-regular.woff2') format('woff2');font-weight:400;font-display:swap}
        @font-face{font-family:'Kalam Notes';src:url('/fonts/kalam-bold.woff2') format('woff2');font-weight:700;font-display:swap}
        .ow-notes-sec{margin-top:26px}
        @media(min-width:768px){.ow-notes-sec{margin-top:0}}
        .ow-notebook{position:relative;border-radius:16px;border:2px solid #e7ddc8;overflow:hidden;
          background:linear-gradient(90deg,transparent 0 38px,#f3b8c6 38px 40px,transparent 40px),
          repeating-linear-gradient(#fffdf4 0 31px,#dbe7f7 31px 32px);
          padding:24px 18px 22px 52px}
        .ow-spiral{position:absolute;left:8px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:space-evenly}
        .ow-spiral i{width:24px;height:12px;border:3.5px solid #33456b;border-radius:50%;display:block;background:#fffdf4}
        .ow-notes-grid{display:grid;grid-template-columns:1fr;gap:8px}
        .ow-notes-copy h2{font-family:'Kalam Notes',cursive;font-weight:700;font-size:38px;line-height:1.12;margin:14px 0 4px;color:#172554}
        .ow-notes-copy .sub{font-family:'Kalam Notes',cursive;font-size:19px;color:#0d9488;font-weight:700}
        .ow-fan{position:relative;height:300px;margin-top:10px}
        .ow-fan img{position:absolute;width:195px;border-radius:8px;box-shadow:0 16px 38px rgba(15,30,58,.25);border:1px solid #e7ddc8}
        .ow-fan .p1{left:2%;top:8px;transform:rotate(-5deg);z-index:2}
        .ow-fan .p2{right:0;top:36px;transform:rotate(5deg)}
        .ow-fan .tag{position:absolute;z-index:3;background:#facc15;color:#422006;font-family:'Kalam Notes',cursive;
          font-weight:700;font-size:16px;padding:5px 16px;border-radius:6px;transform:rotate(-4deg);
          left:30%;bottom:2px;box-shadow:0 6px 16px rgba(15,30,58,.19)}
        @media(min-width:768px){
          .ow-notebook{padding:34px 40px 30px 78px;
            background:linear-gradient(90deg,transparent 0 52px,#f3b8c6 52px 54px,transparent 54px),
            repeating-linear-gradient(#fffdf4 0 33px,#dbe7f7 33px 34px)}
          .ow-spiral{left:14px}.ow-spiral i{width:30px;height:15px}
          .ow-notes-grid{grid-template-columns:1.05fr .95fr;gap:36px;align-items:center}
          .ow-notes-copy h2{font-size:52px}
          .ow-notes-copy .sub{font-size:23px}
          .ow-fan{height:400px;margin-top:0}
          .ow-fan img{width:265px}
          .ow-fan .p1{left:6%}
          .ow-fan .p2{right:2%;top:44px}
          .ow-fan .tag{left:38%;bottom:6px;font-size:19px}
        }
      `}</style>

      <div className="ow-notebook">
        <div className="ow-spiral" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="ow-notes-grid">
          <div className="ow-notes-copy">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#7c3aed] px-3.5 py-1.5 text-[12.5px] font-extrabold tracking-[0.6px] text-white">
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              HANDWRITTEN NOTES · नया
            </span>
            <h2>
              हाथ की लिखाई
              <br />
              वाले <span className="text-[#7c3aed]">Notes</span>,
              <br />
              <span className="text-[#e11d63]">CTET · MP TET</span>
            </h2>
            <div className="sub">पढ़िए, समझिए और परीक्षा में अंक लाइए।</div>
            <ul className="mb-[18px] mt-3.5 grid gap-[9px] text-[15px] font-bold text-[#24365e] md:mb-[22px] md:mt-[18px] md:text-[16px]">
              {TICKS.map((tick) => (
                <li key={tick.main} className="flex items-baseline gap-1.5">
                  <Check className="h-4 w-4 shrink-0 translate-y-[2px] text-[#0d9488]" strokeWidth={3.5} aria-hidden="true" />
                  <span>
                    {tick.main} <small className="font-semibold text-[#64748b]">{tick.small}</small>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => openSample('home_notes_hero')}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-[12px] bg-[#e11d63] px-4 py-3.5 text-[16px] font-black text-white transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d63] md:flex-none md:px-[26px]"
              >
                <BookOpen className="h-5 w-5" aria-hidden="true" />
                मुफ़्त Sample देखें
              </button>
              <a
                href={`#${productsId}`}
                onClick={() =>
                  trackOMREvent('product_cta_clicked', {
                    source: 'home_notes_hero',
                    item_id: 'handwritten_notes',
                    item_name: 'Handwritten Notes',
                    target_route: 'home-notes-products',
                  })
                }
                className="inline-flex flex-1 items-center justify-center rounded-[12px] border-2 border-[#7c3aed] bg-white px-4 py-3.5 text-[16px] font-black text-[#5b21b6] transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] md:flex-none md:px-[26px]"
              >
                सभी Notes देखें →
              </a>
            </div>
          </div>

          <div className="ow-fan">
            <img
              className="p1"
              src="/images/notes/notes-cover.webp"
              alt="CTET Handwritten Notes ka cover"
              width={620}
              height={877}
              loading="lazy"
              decoding="async"
            />
            <img
              className="p2"
              src="/images/notes/notes-page.webp"
              alt="Handwritten Notes ka andar ka page"
              width={620}
              height={877}
              loading="lazy"
              decoding="async"
            />
            <span className="tag">असली page ऐसा दिखेगा ↑</span>
          </div>
        </div>
      </div>

      <div id={productsId} className="mt-[18px] grid scroll-mt-24 gap-4 md:grid-cols-3">
        {NOTE_PRODUCTS.map((product) => (
          <article
            key={product.id}
            className="relative overflow-hidden rounded-[16px] border-[1.5px] border-[#e3e9f4] bg-white"
          >
            <span className="absolute right-3.5 top-3.5 rounded-full bg-[#fef3c7] px-[11px] py-1 text-[11.5px] font-black text-[#92400e]">
              {product.badge}
            </span>
            <div className="px-5 pt-5">
              <h3
                className="text-[27px] font-bold leading-[1.15] text-[#0f1e3a]"
                style={{ fontFamily: "'Kalam Notes', cursive" }}
              >
                {product.title}
                <small className="block text-[18px] text-[#e11d63]">{product.sub}</small>
              </h3>
            </div>
            <ul className="grid gap-1.5 px-5 pt-3 text-[14px] font-semibold text-[#47597e]">
              <li>
                <span className="font-black text-[#7c3aed]">• </span>सभी विषय · All subjects
              </li>
              <li>
                <span className="font-black text-[#7c3aed]">• </span>हिंदी PDF + English PDF
              </li>
              <li>
                <span className="font-black text-[#7c3aed]">• </span>अध्याय MCQ + हल
              </li>
            </ul>
            <div className="flex items-center gap-2.5 px-5 pb-5 pt-[18px]">
              <div className="text-[27px] font-black leading-none text-[#0f1e3a]">
                ₹149
                <small className="mt-1 block text-[12.5px] font-bold text-[#64748b]">एक बार · One time</small>
              </div>
              <button
                type="button"
                onClick={() => openSample('home_notes_card')}
                className="ml-auto rounded-[10px] border-2 border-[#2563eb] bg-white px-[15px] py-[9px] font-extrabold text-[#2563eb] transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
              >
                Sample
              </button>
              <button
                type="button"
                onClick={() => showInterest(product.id, `${product.title} ${product.badge}`)}
                className="rounded-[10px] bg-[#2563eb] px-[18px] py-[11px] font-black text-white transition-transform active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
              >
                खरीदें
              </button>
            </div>
            {interestId === product.id && (
              <p role="status" className="border-t border-[#e3e9f4] bg-[#faf7ff] px-5 py-3 text-[13.5px] font-bold text-[#5b21b6]">
                ये Notes अभी तैयार हो रहे हैं — जल्द आ रहा है। Sample देखकर रखिए, आते ही यहीं मिलेगा।
              </p>
            )}
          </article>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <span className="rounded-full border-[1.5px] border-dashed border-[#b6c4de] bg-white px-[18px] py-2 text-[14px] font-extrabold text-[#33456b]">
          अंदर क्या है?
        </span>
        {INSIDE.map((item) => (
          <span
            key={item.n}
            className="rounded-full border-[1.5px] border-dashed border-[#b6c4de] bg-white px-[18px] py-2 text-[14px] font-extrabold text-[#33456b]"
          >
            <b className="text-[#7c3aed]">{item.n}</b> {item.label}
          </span>
        ))}
        <span className="rounded-full border-[1.5px] border-dashed border-[#b6c4de] bg-white px-[18px] py-2 text-[14px] font-extrabold text-[#33456b]">
          हर page पर <b className="text-[#7c3aed]">OMRWallah</b> branding
        </span>
      </div>

      {sampleOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Handwritten Notes sample page"
          className="fixed inset-0 z-[80] grid place-items-center bg-[#0f1e3a]/80 p-4"
          onClick={() => setSampleOpen(false)}
        >
          <div className="relative max-h-full" onClick={(e) => e.stopPropagation()}>
            <img
              src="/images/notes/notes-page.webp"
              alt="CTET Handwritten Notes ka asal sample page"
              width={620}
              height={877}
              className="max-h-[86vh] w-auto rounded-[10px] shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setSampleOpen(false)}
              aria-label="Sample band karein"
              className="absolute -right-2 -top-2 grid h-10 w-10 place-items-center rounded-full bg-white text-[#0f1e3a] shadow-lg transition-transform active:scale-[0.95] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="mt-3 text-center text-[13.5px] font-bold text-white">
              असली sample page · पूरे Notes जल्द आ रहे हैं
            </p>
          </div>
        </div>
      )}
    </section>
  );
};

export default HandwrittenNotesSection;
