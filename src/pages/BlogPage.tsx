import React, { useEffect, useState } from 'react';
import { Search, Clock, Calendar, ArrowRight, Share2, Sparkles, ChevronLeft } from 'lucide-react';
import { BLOG_ARTICLES } from '../data/blogArticles';
import { BlogArticle } from '../types/omr';
import { Breadcrumbs } from '../components/common/Breadcrumbs';

interface BlogPageProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onNavigate?: (route: string) => void;
  initialArticleSlug?: string;
}

function renderInlineMarkdown(
  text: string,
  onNavigate?: (route: string) => void
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, rawHref] = linkMatch;
        const cleanRoute = rawHref.replace(/^\/+|\/+$/g, '');
        const fullHref = rawHref.startsWith('http')
          ? rawHref
          : `https://omrwallah.in/${cleanRoute}`;
        nodes.push(
          <a
            key={`a-${keyIdx++}`}
            href={fullHref}
            onClick={(e) => {
              if (
                !rawHref.startsWith('http') &&
                !e.ctrlKey &&
                !e.metaKey &&
                e.button === 0 &&
                onNavigate
              ) {
                e.preventDefault();
                onNavigate(cleanRoute || 'home');
              }
            }}
            className="text-blue-600 font-bold hover:underline"
          >
            {label}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderArticleBody(
  content: string,
  onNavigate?: (route: string) => void
): React.ReactNode[] {
  const lines = content.trim().split('\n');
  const elements: React.ReactNode[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (!listType || listItems.length === 0) return;
    if (listType === 'ul') {
      elements.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-2 text-slate-700">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, onNavigate)}</li>
          ))}
        </ul>
      );
    } else {
      elements.push(
        <ol key={`${keyPrefix}-ol`} className="list-decimal pl-5 space-y-2 text-slate-700">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, onNavigate)}</li>
          ))}
        </ol>
      );
    }
    listType = null;
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }

    if (line.startsWith('### ')) {
      flushList(`h3-${idx}`);
      elements.push(
        <h3 key={`h3-${idx}`} className="text-lg sm:text-xl font-bold text-slate-900 pt-2">
          {line.slice(4)}
        </h3>
      );
      return;
    }

    if (line.startsWith('## ')) {
      flushList(`h2-${idx}`);
      elements.push(
        <h2 key={`h2-${idx}`} className="text-xl sm:text-2xl font-extrabold text-slate-900 pt-3">
          {line.slice(3)}
        </h2>
      );
      return;
    }

    if (line.startsWith('* ') || line.startsWith('- ')) {
      if (listType !== 'ul') {
        flushList(`sw-${idx}`);
        listType = 'ul';
      }
      listItems.push(line.slice(2));
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      if (listType !== 'ol') {
        flushList(`sw-${idx}`);
        listType = 'ol';
      }
      listItems.push(orderedMatch[1]);
      return;
    }

    flushList(`p-${idx}`);
    elements.push(
      <p key={`p-${idx}`} className="text-slate-700 leading-relaxed">
        {renderInlineMarkdown(line, onNavigate)}
      </p>
    );
  });

  flushList('end');
  return elements;
}

export const BlogPage: React.FC<BlogPageProps> = ({ showToast, onNavigate, initialArticleSlug }) => {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(() => {
    if (initialArticleSlug) {
      return (
        BLOG_ARTICLES.find((a) => a.slug === initialArticleSlug || a.id === initialArticleSlug) ||
        null
      );
    }
    return null;
  });

  useEffect(() => {
    if (initialArticleSlug) {
      const matched =
        BLOG_ARTICLES.find((a) => a.slug === initialArticleSlug || a.id === initialArticleSlug) ||
        null;
      setActiveArticle(matched);
    } else {
      setActiveArticle(null);
    }
  }, [initialArticleSlug]);

  const categories = [
    'All',
    'Guides',
    'Tutorials',
    'Exam Tips',
    'Technology',
    'Printing',
    'Coaching',
    'Analysis',
  ];

  const filteredArticles = BLOG_ARTICLES.filter((art) => {
    const matchesCat = selectedCategory === 'All' || art.category === selectedCategory;
    const matchesSearch =
      art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      art.excerpt.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleOpenArticle = (e: React.MouseEvent<HTMLAnchorElement>, art: BlogArticle) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      if (onNavigate) {
        onNavigate(`blog/${art.slug}`);
      } else {
        setActiveArticle(art);
      }
    }
  };

  const handleBackToBlog = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!e.ctrlKey && !e.metaKey && e.button === 0) {
      e.preventDefault();
      if (onNavigate) {
        onNavigate('blog');
      } else {
        setActiveArticle(null);
      }
    }
  };

  // If viewing a full article directly at /blog/<slug>
  if (activeArticle) {
    const relatedArticles = BLOG_ARTICLES.filter((a) => a.slug !== activeArticle.slug).slice(0, 3);

    return (
      <div className="bg-slate-50 min-h-screen py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto space-y-8">
          {onNavigate && (
            <Breadcrumbs
              items={[
                { label: 'Home', route: 'home', path: '/' },
                { label: 'Knowledge Hub', route: 'blog', path: '/blog' },
                { label: activeArticle.title },
              ]}
              onNavigate={onNavigate}
            />
          )}

          {/* Back link */}
          <div>
            <a
              href="https://omrwallah.in/blog"
              onClick={handleBackToBlog}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-xs transition"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to All Articles</span>
            </a>
          </div>

          <article className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-10 shadow-xs space-y-6">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500">
              <span className="bg-blue-50 text-blue-700 px-2.5 py-1 rounded-md font-bold uppercase tracking-wider text-[10px]">
                {activeArticle.category}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>{activeArticle.date}</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{activeArticle.readTime}</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 leading-tight">
              {activeArticle.title}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed font-medium">
              {activeArticle.excerpt}
            </p>

            <div className="h-64 sm:h-80 rounded-2xl overflow-hidden bg-slate-100">
              <img
                src={activeArticle.imageUrl}
                alt={activeArticle.title}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Article Body */}
            <div className="prose prose-slate max-w-none text-slate-700 text-sm sm:text-base leading-relaxed space-y-4 pt-2">
              {activeArticle.content ? (
                renderArticleBody(activeArticle.content, onNavigate)
              ) : (
                <p>{activeArticle.excerpt}</p>
              )}
            </div>

            {/* Quick Links inside Article */}
            <div className="p-5 bg-blue-50 border border-blue-100 rounded-2xl space-y-3">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>Try Related OMR Tools on OMRWallah</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                <a
                  href="https://omrwallah.in/creator"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                      e.preventDefault();
                      onNavigate('creator');
                    }
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  OMR Sheet Creator
                </a>
                <a
                  href="https://omrwallah.in/templates"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                      e.preventDefault();
                      onNavigate('templates');
                    }
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Template Gallery
                </a>
                <a
                  href="https://omrwallah.in/practice"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                      e.preventDefault();
                      onNavigate('practice');
                    }
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Online OMR Practice
                </a>
                <a
                  href="https://omrwallah.in/omr-sheet-pdf"
                  onClick={(e) => {
                    if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                      e.preventDefault();
                      onNavigate('omr-sheet-pdf');
                    }
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Blank OMR Sheet PDFs
                </a>
              </div>
            </div>

            {/* Footer actions */}
            <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`https://omrwallah.in/blog/${activeArticle.slug}`);
                  showToast('Article link copied to clipboard!', 'info');
                }}
                className="text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-blue-600" />
                <span>Share This Guide</span>
              </button>

              <a
                href="https://omrwallah.in/blog"
                onClick={handleBackToBlog}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition"
              >
                Back to All Articles
              </a>
            </div>
          </article>

          {/* Related Articles */}
          <section className="space-y-4">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              More OMR Guides &amp; Exam Articles
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {relatedArticles.map((rel) => (
                <a
                  key={rel.slug}
                  href={`https://omrwallah.in/blog/${rel.slug}`}
                  onClick={(e) => handleOpenArticle(e, rel)}
                  className="bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 space-y-2 shadow-xs hover:shadow-md transition flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                      {rel.category}
                    </span>
                    <h3 className="font-bold text-sm text-slate-900 leading-snug">{rel.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2">{rel.excerpt}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-600 pt-1">
                    <span>Read Full Article</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-8 w-full max-w-full overflow-x-hidden">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full">
        <div>
          <span className="text-xs font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
            KNOWLEDGE BASE &amp; GUIDES
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-2">
            OMR Guides, Tips &amp; Tutorials
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Articles, guides and strategies to help you practice, design and evaluate OMR answer sheets
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72 max-w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search articles..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none w-full max-w-full">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 text-xs font-bold rounded-xl border transition-all whitespace-nowrap cursor-pointer ${
              selectedCategory === cat
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-300 hover:border-slate-400'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Articles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredArticles.map((art) => (
          <article
            key={art.id}
            className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
          >
            <div>
              {/* Image Banner */}
              <a
                href={`https://omrwallah.in/blog/${art.slug}`}
                onClick={(e) => handleOpenArticle(e, art)}
                className="block relative h-48 overflow-hidden bg-slate-100"
              >
                <img
                  src={art.imageUrl}
                  alt={art.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <span className="absolute top-3 left-3 text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white px-2.5 py-1 rounded-md shadow-xs">
                  {art.category}
                </span>
              </a>

              {/* Meta & Excerpt */}
              <div className="p-5">
                <div className="flex items-center gap-3 text-[11px] font-bold text-slate-400 mb-2">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{art.date}</span>
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{art.readTime}</span>
                  </span>
                </div>

                <h2 className="font-extrabold text-base text-slate-900 leading-snug group-hover:text-blue-600 transition-colors">
                  <a
                    href={`https://omrwallah.in/blog/${art.slug}`}
                    onClick={(e) => handleOpenArticle(e, art)}
                    className="hover:underline"
                  >
                    {art.title}
                  </a>
                </h2>

                <p className="text-xs text-slate-500 mt-2 leading-relaxed line-clamp-3">
                  {art.excerpt}
                </p>
              </div>
            </div>

            <div className="p-5 pt-0">
              <a
                href={`https://omrwallah.in/blog/${art.slug}`}
                onClick={(e) => handleOpenArticle(e, art)}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-600 hover:text-blue-700"
              >
                <span>Read Full Article</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </article>
        ))}
      </div>

      {/* Crawlable Tools & Exam Guides Hub on /blog */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5 mt-8">
        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Explore Interactive OMR Tools &amp; Exam Preparation Guides
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Put these exam strategies into practice using our free A4 OMR builders, printable templates, and timed online simulators:
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
          {[
            { label: 'OMR Sheet Creator', route: 'creator' },
            { label: 'Free OMR Templates', route: 'templates' },
            { label: 'OMR Sheet PDF Download', route: 'omr-sheet-pdf' },
            { label: 'Online OMR Practice', route: 'practice' },
            { label: 'OMR for Schools', route: 'omr-sheet-for-schools' },
            { label: 'OMR for Coaching', route: 'omr-sheet-for-coaching' },
            { label: 'All Exam OMR Hub', route: 'omr-exams' },
            { label: 'NEET 180Q OMR Guide', route: 'neet-omr-sheet' },
            { label: 'JEE Mock OMR Guide', route: 'jee-omr-sheet' },
            { label: 'SSC 100Q OMR Guide', route: 'ssc-omr-sheet' },
            { label: 'CUET 50Q OMR Guide', route: 'cuet-omr-sheet' },
            { label: 'CTET 150Q OMR Guide', route: 'ctet-omr-sheet' },
          ].map((item) => (
            <a
              key={item.route}
              href={`https://omrwallah.in/${item.route}`}
              onClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && e.button === 0 && onNavigate) {
                  e.preventDefault();
                  onNavigate(item.route);
                }
              }}
              className="p-2.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl font-bold text-slate-800 hover:text-blue-700 transition-colors flex items-center justify-between"
            >
              <span>{item.label}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
