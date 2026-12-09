import React, { useState } from 'react';
import { Search, ChevronDown, ChevronUp, MessageCircle, Mail, HelpCircle } from 'lucide-react';
import { MOCK_FAQS } from '../data/mockData';

interface FAQPageProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onNavigate?: (route: string) => void;
}

export const FAQPage: React.FC<FAQPageProps> = ({ showToast, onNavigate }) => {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({ 'General-0': true, 'Printing-0': true });
  const [supportMessage, setSupportMessage] = useState('');

  const categories = ['All', 'General', 'OMR Creator', 'Printing & PDF', 'Online Practice', 'Free Access'];

  const toggleItem = (key: string) => {
    setOpenItems((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSendSupport = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = supportMessage.trim();
    if (!cleanMsg) return;
    const mailtoHref = `mailto:omrwallah@gmail.com?subject=${encodeURIComponent(
      '[OMRWallah FAQ Inquiry] Question from Help Center'
    )}&body=${encodeURIComponent(cleanMsg)}`;
    window.location.href = mailtoHref;
    showToast(
      'Opening your email app to send this question to omrwallah@gmail.com.',
      'info'
    );
  };

  const allItems = MOCK_FAQS.flatMap((cat) =>
    cat.items.map((item, idx) => ({
      ...item,
      category: cat.category,
      key: `${cat.category}-${idx}`,
    }))
  );

  const filteredItems = allItems.filter((item) => {
    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    const matchesSearch =
      item.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.a.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="ow-container max-w-5xl py-6 sm:py-8 lg:py-10 space-y-8 w-full max-w-full overflow-x-hidden">
      
      {/* Top Header */}
      <div className="text-center max-w-2xl mx-auto space-y-2.5 w-full">
        <span className="ow-kicker">
          HELP CENTER
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-slate-600">
          Find answers to common questions about sheet creation, A4 printing, and online practice evaluation
        </p>

        {/* Search */}
        <div className="pt-4 relative max-w-md mx-auto w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-6.5" />
          <input
            type="text"
            placeholder="Search questions (e.g. A4 size, answer key, negative marking, printing)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-2xl shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
          />
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto pb-2 scrollbar-none w-full max-w-full">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 text-xs font-bold rounded-xl border transition-all whitespace-nowrap cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#1E1B4B] text-white border-[#1E1B4B] shadow-xs'
                : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* FAQ Accordion List */}
      <div className="space-y-3">
        {filteredItems.map((item) => {
          const isOpen = Boolean(openItems[item.key]);
          return (
            <div
              key={item.key}
              className="ow-card overflow-hidden transition-colors hover:border-indigo-200"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleItem(item.key)}
                className="w-full p-4 sm:p-5 text-left font-extrabold text-sm text-slate-900 flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-[#1E1B4B] uppercase shrink-0">
                    {item.category}
                  </span>
                  <span>{item.q}</span>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#1E1B4B] flex-shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                )}
              </button>

              <div
                className={
                  isOpen
                    ? 'p-4 sm:p-5 pt-0 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100'
                    : 'hidden'
                }
              >
                {item.a}
              </div>
            </div>
          );
        })}
      </div>

      {/* Still Have Questions Box */}
      <div className="ow-card bg-indigo-50/50 border-indigo-200/80 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-extrabold text-slate-900">Still have questions?</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Can't find what you're looking for? Reach out to our exam technology specialists.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <a
              href="mailto:omrwallah@gmail.com"
              className="flex items-center gap-1.5 bg-white hover:bg-indigo-50 text-slate-800 px-3 py-2 rounded-xl border border-slate-200 transition-colors"
              title="Opens your default email application"
            >
              <Mail className="w-4 h-4 text-[#1E1B4B]" />
              <span>omrwallah@gmail.com</span>
            </a>
            <a
              href="https://omrwallah.in/contact"
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                  e.preventDefault();
                  onNavigate('contact');
                }
              }}
              className="flex items-center gap-1.5 bg-white hover:bg-indigo-50 text-[#1E1B4B] px-3 py-2 rounded-xl border border-indigo-200 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 text-[#1E1B4B]" />
              <span>Contact Us Page →</span>
            </a>
          </div>
        </div>

        <form onSubmit={handleSendSupport} className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Type your question to open an email draft to omrwallah@gmail.com..."
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              className="flex-1 px-4 py-2.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E1B4B]/20 focus:border-[#1E1B4B]"
            />
            <button
              type="submit"
              className="px-6 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-extrabold rounded-xl cursor-pointer shrink-0 transition-colors"
            >
              Open in Email App
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Note: Clicking &ldquo;Open in Email App&rdquo; opens your device&apos;s email application addressed to <strong>omrwallah@gmail.com</strong> so you can send your query directly.
          </p>
        </form>
      </div>

    </div>
  );
};
