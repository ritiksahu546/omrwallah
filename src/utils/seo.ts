import { BLOG_ARTICLES } from '../data/blogArticles';
import PUBLISHED_CMS_ROUTES from '../data/publishedCmsRoutes.json';
import {
  getCachedCBTPapers,
  getCachedMockTests,
  getCachedPYQPapers,
} from '../services/cmsFirestoreService';

export interface SEOProps {
  title: string;
  description: string;
  canonicalPath?: string;
  type?: 'website' | 'article';
  image?: string;
  primaryImage?: {
    url: string;
    width?: number;
    height?: number;
    name?: string;
    caption?: string;
  };
  noindex?: boolean;
  lang?: string;
  alternates?: { hreflang: string; href: string }[];
  breadcrumbs?: { name: string; path: string }[];
  faqs?: { question: string; answer: string }[];
  howTo?: {
    name: string;
    description: string;
    steps: { name: string; text: string }[];
  };
  article?: {
    publishedTime?: string;
    modifiedTime?: string;
    author?: string;
    category?: string;
  };
  learningResource?: {
    name: string;
    educationalLevel?: string;
    about?: string;
    timeRequiredMinutes?: number;
    numberOfQuestions?: number;
    isAccessibleForFree?: boolean;
  };
}

export const BASE_URL = 'https://omrwallah.in';
export const DEFAULT_OG_IMAGE = `${BASE_URL}/images/omrwallah-og-1200x630.jpg`;
export const BRAND_LOGO_IMAGE = `${BASE_URL}/images/omrwallah-logo-512.png`;
export const BRAND_IMAGE_ALT =
  'OMRWallah — Free OMR Sheet Creator, Printable PDFs & Online Practice';
export const BRAND_LOGO_ALT = 'OMRWallah logo';

export function updatePageSEO(seo: SEOProps) {
  // Title
  document.title = seo.title;

  // Helpers to set or create meta tags
  const setMeta = (attr: 'name' | 'property', key: string, value: string) => {
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', value);
  };

  // Description
  setMeta('name', 'description', seo.description);

  // Robots
  if (seo.noindex) {
    setMeta('name', 'robots', 'noindex, nofollow');
  } else {
    setMeta('name', 'robots', 'index, follow');
  }

  // Document language
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = seo.lang || 'en';
  }

  // Canonical link
  const canonicalUrl = seo.canonicalPath
    ? (seo.canonicalPath.startsWith('http') ? seo.canonicalPath : `${BASE_URL}${seo.canonicalPath}`)
    : BASE_URL;

  let canonicalLink = document.querySelector('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalUrl);

  // Bidirectional hreflang alternates
  document
    .querySelectorAll('link[rel="alternate"][hreflang]')
    .forEach((node) => node.remove());
  if (seo.alternates && seo.alternates.length > 0) {
    seo.alternates.forEach((alt) => {
      const linkEl = document.createElement('link');
      linkEl.setAttribute('rel', 'alternate');
      linkEl.setAttribute('hreflang', alt.hreflang);
      linkEl.setAttribute(
        'href',
        alt.href.startsWith('http') ? alt.href : `${BASE_URL}${alt.href}`
      );
      document.head.appendChild(linkEl);
    });
  }

  const resolvedImage = seo.image || DEFAULT_OG_IMAGE;

  // Open Graph
  setMeta('property', 'og:title', seo.title);
  setMeta('property', 'og:description', seo.description);
  setMeta('property', 'og:url', canonicalUrl);
  setMeta('property', 'og:type', seo.type || 'website');
  setMeta('property', 'og:site_name', 'OMRWallah');
  setMeta('property', 'og:image', resolvedImage);
  setMeta('property', 'og:image:secure_url', resolvedImage);
  setMeta('property', 'og:image:width', '1200');
  setMeta('property', 'og:image:height', '630');
  setMeta(
    'property',
    'og:image:type',
    resolvedImage.toLowerCase().endsWith('.jpg') ||
      resolvedImage.toLowerCase().endsWith('.jpeg')
      ? 'image/jpeg'
      : 'image/png'
  );
  setMeta('property', 'og:image:alt', BRAND_IMAGE_ALT);

  // Twitter
  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', seo.title);
  setMeta('name', 'twitter:description', seo.description);
  setMeta('name', 'twitter:image', resolvedImage);
  setMeta('name', 'twitter:image:alt', BRAND_IMAGE_ALT);

  // Structured Data (JSON-LD)
  const pagePath =
    typeof window !== 'undefined' && window.location ? window.location.pathname : undefined;
  updateStructuredData(seo, canonicalUrl, pagePath);
}

export interface SitemapRouteEntry {
  routeKey: string;
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: number;
  /** Real last-modified date (YYYY-MM-DD) jab source data me ho; warna undefined (sitemap me omit). */
  lastmod?: string;
}

const BLOG_SITEMAP_ROUTES: SitemapRouteEntry[] = BLOG_ARTICLES.map((art) => ({
  routeKey: `blog/${art.slug}`,
  path: `/blog/${art.slug}`,
  changefreq: 'monthly',
  priority: 0.75,
}));

/**
 * Secondary landing routes that remain live and pre-rendered for direct visitors,
 * but canonicalize to their primary tool URL (/creator or /practice) to avoid keyword cannibalization.
 */
export const CANONICALIZED_SECONDARY_ROUTES: SitemapRouteEntry[] = [
  { routeKey: 'omr-sheet-generator', path: '/omr-sheet-generator', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'omr-practice', path: '/omr-practice', changefreq: 'weekly', priority: 0.8 },
];

/**
 * Primary canonical indexable routes included in sitemap.xml
 * (excludes canonicalized secondary routes so search engines receive clean canonical signals).
 */
export const PUBLIC_SITEMAP_ROUTES: SitemapRouteEntry[] = [
  { routeKey: 'home', path: '/', changefreq: 'daily', priority: 1.0 },
  { routeKey: 'creator', path: '/creator', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'omr-sheet-maker', path: '/omr-sheet-maker', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'online-omr-sheet', path: '/online-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'templates', path: '/templates', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'omr-sheet-pdf', path: '/omr-sheet-pdf', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'blank-omr-sheet-pdf', path: '/blank-omr-sheet-pdf', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'exam-planner', path: '/exam-planner', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'test-pass', path: '/test-pass', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'notes', path: '/notes', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'free-kit', path: '/free-kit', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'practice', path: '/practice', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'pyq', path: '/pyq', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'pyq/ctet', path: '/pyq/ctet', changefreq: 'weekly', priority: 0.85 },
  {
    routeKey: 'pyq/ctet/ctet-paper-1-demonstration-sample-30q',
    path: '/pyq/ctet/ctet-paper-1-demonstration-sample-30q',
    changefreq: 'monthly',
    priority: 0.8,
  },
  { routeKey: 'cbt', path: '/cbt', changefreq: 'weekly', priority: 0.9 },
  { routeKey: 'cbt/ssc-cgl', path: '/cbt/ssc-cgl', changefreq: 'weekly', priority: 0.85 },
  {
    routeKey: 'cbt/ssc-cgl/ssc-cgl-demonstration-sample-cbt-24q',
    path: '/cbt/ssc-cgl/ssc-cgl-demonstration-sample-cbt-24q',
    changefreq: 'monthly',
    priority: 0.8,
  },
  { routeKey: 'mock-tests', path: '/mock-tests', changefreq: 'daily', priority: 0.9 },
  { routeKey: 'mock-tests/ssc-cgl', path: '/mock-tests/ssc-cgl', changefreq: 'weekly', priority: 0.85 },
  {
    routeKey: 'mock-tests/ssc-cgl/ssc-cgl-demonstration-full-length-mock-24q',
    path: '/mock-tests/ssc-cgl/ssc-cgl-demonstration-full-length-mock-24q',
    changefreq: 'monthly',
    priority: 0.8,
  },
  { routeKey: 'omr-sheet-for-coaching', path: '/omr-sheet-for-coaching', changefreq: 'monthly', priority: 0.8 },
  { routeKey: 'omr-sheet-for-schools', path: '/omr-sheet-for-schools', changefreq: 'monthly', priority: 0.8 },
  { routeKey: 'omr-exams', path: '/omr-exams', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'neet-omr-sheet', path: '/neet-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'jee-omr-sheet', path: '/jee-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'ssc-omr-sheet', path: '/ssc-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'cuet-omr-sheet', path: '/cuet-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'ctet-omr-sheet', path: '/ctet-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'hindi/ctet-omr-sheet', path: '/hindi/ctet-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'reet-omr-sheet', path: '/reet-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'uptet-omr-sheet', path: '/uptet-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'mptet-varg-2-omr-sheet', path: '/mptet-varg-2-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'mptet-varg-3-omr-sheet', path: '/mptet-varg-3-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'sainik-school-omr-sheet', path: '/sainik-school-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'upsc-omr-sheet', path: '/upsc-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'mppsc-omr-sheet', path: '/mppsc-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'navodaya-omr-sheet', path: '/navodaya-omr-sheet', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'blog', path: '/blog', changefreq: 'weekly', priority: 0.8 },
  ...BLOG_SITEMAP_ROUTES,
  { routeKey: 'faq', path: '/faq', changefreq: 'monthly', priority: 0.7 },
  { routeKey: 'pricing', path: '/pricing', changefreq: 'monthly', priority: 0.7 },
  { routeKey: 'about', path: '/about', changefreq: 'monthly', priority: 0.7 },
  { routeKey: 'contact', path: '/contact', changefreq: 'monthly', priority: 0.7 },
  { routeKey: 'copyright-policy', path: '/copyright-policy', changefreq: 'monthly', priority: 0.6 },
  { routeKey: 'privacy-policy', path: '/privacy-policy', changefreq: 'monthly', priority: 0.6 },
  { routeKey: 'terms', path: '/terms', changefreq: 'monthly', priority: 0.6 },
  { routeKey: 'refund', path: '/refund', changefreq: 'monthly', priority: 0.6 },
  { routeKey: 'delete-account', path: '/delete-account', changefreq: 'monthly', priority: 0.6 },
  { routeKey: 'student-tools', path: '/student-tools', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'kids-games', path: '/kids-games', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'kids-games/addition', path: '/kids-games/addition', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'kids-games/multiplication', path: '/kids-games/multiplication', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'kids-games/alphabet-matching', path: '/kids-games/alphabet-matching', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'kids-games/memory-matching', path: '/kids-games/memory-matching', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'kids-games/english-spelling', path: '/kids-games/english-spelling', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'brain-games', path: '/brain-games', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'brain-games/sudoku', path: '/brain-games/sudoku', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'brain-games/memory-card', path: '/brain-games/memory-card', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'brain-games/number-series', path: '/brain-games/number-series', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'brain-games/sliding-puzzle', path: '/brain-games/sliding-puzzle', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'brain-games/word-scramble', path: '/brain-games/word-scramble', changefreq: 'weekly', priority: 0.8 },
  { routeKey: 'pdf-tools', path: '/pdf-tools', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'image-tools', path: '/image-tools', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'teacher-tools', path: '/teacher-tools', changefreq: 'weekly', priority: 0.85 },
  { routeKey: 'daily-learning', path: '/daily-learning', changefreq: 'daily', priority: 0.85 },
  { routeKey: 'free-resources', path: '/free-resources', changefreq: 'weekly', priority: 0.85 },
];

/**
 * Dynamically resolves all published papers, mock tests, and exam hubs
 * alongside static indexable pages for sitemap.xml.
 */
export function getAllPublishedSitemapRoutes(): SitemapRouteEntry[] {
  const routes: SitemapRouteEntry[] = [...PUBLIC_SITEMAP_ROUTES];
  const seenPaths = new Set(routes.map((r) => r.path));

  // Include persisted published CMS routes manifest (ensures published papers remain in sitemap even if Firestore is offline/throttled during build)
  if (Array.isArray(PUBLISHED_CMS_ROUTES?.routes)) {
    for (const entry of PUBLISHED_CMS_ROUTES.routes) {
      if (entry?.path && entry?.routeKey && !seenPaths.has(entry.path)) {
        seenPaths.add(entry.path);
        const updatedAt = (entry as { updatedAt?: unknown }).updatedAt;
        routes.push({
          routeKey: entry.routeKey,
          path: entry.path,
          changefreq: 'monthly',
          priority: 0.8,
          ...(typeof updatedAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(updatedAt)
            ? { lastmod: updatedAt.slice(0, 10) }
            : {}),
        });
      }
    }
  }

  // Dynamically include all published PYQ papers from CMS cache
  try {
    const pyqPapers = getCachedPYQPapers();
    for (const paper of pyqPapers) {
      if (paper.status === 'published' && paper.examSlug && paper.slug) {
        const path = `/pyq/${paper.examSlug}/${paper.slug}`;
        if (!seenPaths.has(path)) {
          seenPaths.add(path);
          routes.push({
            routeKey: `pyq/${paper.examSlug}/${paper.slug}`,
            path,
            changefreq: 'monthly',
            priority: 0.8,
          });
        }
      }
    }
  } catch {
    // Graceful fallback if invoked outside CMS environment
  }

  // Dynamically include all published CBT papers from CMS cache
  try {
    const cbtPapers = getCachedCBTPapers();
    for (const paper of cbtPapers) {
      if (paper.status === 'published' && paper.examSlug && paper.slug) {
        const path = `/cbt/${paper.examSlug}/${paper.slug}`;
        if (!seenPaths.has(path)) {
          seenPaths.add(path);
          routes.push({
            routeKey: `cbt/${paper.examSlug}/${paper.slug}`,
            path,
            changefreq: 'monthly',
            priority: 0.8,
          });
        }
      }
    }
  } catch {
    // Graceful fallback
  }

  // Dynamically include all published Mock Tests from CMS cache
  try {
    const mockTests = getCachedMockTests();
    for (const mock of mockTests) {
      if (mock.status === 'published' && mock.examSlug && mock.slug) {
        const path = `/mock-tests/${mock.examSlug}/${mock.slug}`;
        if (!seenPaths.has(path)) {
          seenPaths.add(path);
          routes.push({
            routeKey: `mock-tests/${mock.examSlug}/${mock.slug}`,
            path,
            changefreq: 'monthly',
            priority: 0.8,
          });
        }
      }
    }
  } catch {
    // Graceful fallback
  }

  // Exam hub pages (/pyq/<exam>, /cbt/<exam>, /mock-tests/<exam>) for every
  // exam that has at least one published paper route above.
  const hubPaths = new Set<string>();
  const hubLastmod = new Map<string, string>();
  for (const route of [...routes]) {
    const match = route.path.match(/^\/(pyq|cbt|mock-tests)\/([a-z0-9-]+)\/[a-z0-9-]+$/i);
    if (!match) continue;
    const hubPath = `/${match[1]}/${match[2]}`;
    if (route.lastmod && route.lastmod > (hubLastmod.get(hubPath) || '')) {
      hubLastmod.set(hubPath, route.lastmod);
    }
    if (!seenPaths.has(hubPath) && !hubPaths.has(hubPath)) {
      hubPaths.add(hubPath);
      seenPaths.add(hubPath);
      routes.push({
        routeKey: `${match[1]}/${match[2]}`,
        path: hubPath,
        changefreq: 'weekly',
        priority: 0.85,
      });
    }
  }
  for (const route of routes) {
    const hubDate = hubLastmod.get(route.path);
    if (hubDate && (!route.lastmod || hubDate > route.lastmod)) route.lastmod = hubDate;
  }

  return routes;
}

/**
 * Full list of public routes pre-rendered to static HTML at build time
 * (all canonical sitemap routes + dynamic published papers + canonicalized secondary routes).
 */
export const ALL_PRERENDER_ROUTES: SitemapRouteEntry[] = [
  ...PUBLIC_SITEMAP_ROUTES,
  ...CANONICALIZED_SECONDARY_ROUTES,
];

/**
 * Har configured exam ke teeno hub (PYQ/CBT/Mock) prerender ke liye.
 * Homepage/search har exam ke hub link deta hai, lekin pehle hub static page
 * sirf tab banta tha jab us exam+mode ka published paper ho — zero-paper hub
 * signed-out 404 deta tha (30 Dec audit: 21 homepage link dead). Library
 * pages me honest empty state pehle se hai aur zero-paper hub SEO me
 * noindex hai, isliye page banao, sitemap me mat dalo (thin page index
 * nahi hona chahiye; paper aate hi hub sitemap me khud aa jayega).
 */
export function getConfiguredExamHubRoutes(
  exams: Array<{ slug?: unknown; status?: unknown }>
): SitemapRouteEntry[] {
  const routes: SitemapRouteEntry[] = [];
  const seen = new Set<string>();
  for (const exam of exams || []) {
    const slug = typeof exam?.slug === 'string' ? exam.slug.trim().toLowerCase() : '';
    if (!/^[a-z0-9-]+$/.test(slug)) continue;
    if (exam.status !== undefined && exam.status !== 'published') continue;
    for (const prefix of ['pyq', 'cbt', 'mock-tests'] as const) {
      const path = `/${prefix}/${slug}`;
      if (seen.has(path)) continue;
      seen.add(path);
      routes.push({
        routeKey: `${prefix}/${slug}`,
        path,
        changefreq: 'weekly',
        priority: 0.85,
      });
    }
  }
  return routes;
}

export function getAllPrerenderRoutes(): SitemapRouteEntry[] {
  const dynamic = getAllPublishedSitemapRoutes();
  const seenPaths = new Set(dynamic.map((r) => r.path));
  const full = [...dynamic];
  for (const r of CANONICALIZED_SECONDARY_ROUTES) {
    if (!seenPaths.has(r.path)) {
      seenPaths.add(r.path);
      full.push(r);
    }
  }
  return full;
}

export function buildStructuredDataJson(
  seo: SEOProps,
  currentUrl: string,
  pagePath?: string
): string {
  // Canonicalized secondary page (e.g. /omr-sheet-generator -> /creator):
  // page-specific entities (WebPage/FAQ/HowTo/LearningResource) canonical URL
  // ke @id par chipak kar canonical page ke schema se conflict karte hain,
  // isliye aisi page par sirf site-level entities emit karo.
  const canonicalPathname = (() => {
    try {
      return new URL(currentUrl).pathname;
    } catch {
      return currentUrl;
    }
  })();
  const normalizePath = (value: string) =>
    value.length > 1 ? value.replace(/\/+$/, '') : value;
  const isCanonicalizedPage = Boolean(
    pagePath && normalizePath(pagePath) !== normalizePath(canonicalPathname)
  );
  const hasValidBreadcrumbs = Boolean(seo.breadcrumbs && seo.breadcrumbs.length >= 2);
  const primaryImageUrl = seo.primaryImage?.url
    ? seo.primaryImage.url.startsWith('http')
      ? seo.primaryImage.url
      : `${BASE_URL}${seo.primaryImage.url}`
    : null;
  const primaryImageId = primaryImageUrl ? `${currentUrl}#primaryimage` : null;

  const graphs: Record<string, unknown>[] = [
    // Organization schema
    {
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: 'OMRWallah',
      alternateName: ['OMR Wallah', 'omrwallah.in'],
      url: BASE_URL,
      email: 'omrwallah@gmail.com',
      logo: {
        '@type': 'ImageObject',
        '@id': `${BASE_URL}/#logo`,
        url: BRAND_LOGO_IMAGE,
        contentUrl: BRAND_LOGO_IMAGE,
        width: 512,
        height: 512,
        caption: BRAND_LOGO_ALT,
      },
      image: {
        '@type': 'ImageObject',
        '@id': `${BASE_URL}/#brandimage`,
        url: DEFAULT_OG_IMAGE,
        contentUrl: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        caption: BRAND_IMAGE_ALT,
      },
      description: 'Practice Today. Perform Better Tomorrow. Free browser-based A4 OMR sheet creator, printable exam templates, and timed online OMR practice simulator.',
      sameAs: [
        'https://www.instagram.com/omrwallah/',
        'https://www.youtube.com/@omrwallah',
        'https://in.pinterest.com/omrwallah/',
      ],
    },
    // WebSite schema
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      name: 'OMRWallah',
      alternateName: ['OMR Wallah', 'omrwallah.in'],
      url: BASE_URL,
      inLanguage: 'en-IN',
      image: {
        '@type': 'ImageObject',
        '@id': `${BASE_URL}/#brandimage`,
        url: DEFAULT_OG_IMAGE,
        contentUrl: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        caption: BRAND_IMAGE_ALT,
      },
      publisher: {
        '@id': `${BASE_URL}/#organization`,
      },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${BASE_URL}/templates?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
    // WebPage schema connecting current URL into site hierarchy
    {
      '@type': 'WebPage',
      '@id': `${currentUrl}#webpage`,
      url: currentUrl,
      name: seo.title,
      description: seo.description,
      inLanguage: seo.lang === 'hi' ? 'hi-IN' : 'en-IN',
      isPartOf: {
        '@id': `${BASE_URL}/#website`,
      },
      about: {
        '@id': `${BASE_URL}/#organization`,
      },
      ...(primaryImageId
        ? {
            primaryImageOfPage: {
              '@id': primaryImageId,
            },
          }
        : {}),
      ...(hasValidBreadcrumbs
        ? {
            breadcrumb: {
              '@id': `${currentUrl}#breadcrumb`,
            },
          }
        : {}),
    },
    ...(primaryImageUrl && primaryImageId && seo.primaryImage
      ? [
          {
            '@type': 'ImageObject',
            '@id': primaryImageId,
            url: primaryImageUrl,
            contentUrl: primaryImageUrl,
            ...(seo.primaryImage.width ? { width: seo.primaryImage.width } : {}),
            ...(seo.primaryImage.height ? { height: seo.primaryImage.height } : {}),
            ...(seo.primaryImage.name ? { name: seo.primaryImage.name } : {}),
            ...(seo.primaryImage.caption ? { caption: seo.primaryImage.caption } : {}),
            inLanguage: seo.lang === 'hi' ? 'hi-IN' : 'en-IN',
          },
        ]
      : []),
    // WebApplication schema
    {
      '@type': 'WebApplication',
      '@id': `${BASE_URL}/#webapp`,
      name: 'OMRWallah - OMR Sheet Generator & Practice Platform',
      url: BASE_URL,
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'All',
      description: 'Browser-based A4 OMR sheet creator, printable PDF templates, online OMR simulator, PYQ papers, CBT and mock tests. Core OMR tools free hain; PYQ/CBT full access Test Pass se milta hai.',
      // offers/price yahan nahi: ye entity har page par jaati hai, price 0
      // Test Pass / Exam Planner jaise paid pages par galat free claim ban jata tha.
    },
  ];

  if (isCanonicalizedPage) {
    for (let i = graphs.length - 1; i >= 0; i--) {
      const type = graphs[i]['@type'];
      if (type === 'WebPage' || (type === 'ImageObject' && graphs[i]['@id'] === primaryImageId)) {
        graphs.splice(i, 1);
      }
    }
  }

  // Breadcrumbs (emit only for multi-level interior trails of 2+ items)
  if (!isCanonicalizedPage && hasValidBreadcrumbs && seo.breadcrumbs) {
    graphs.push({
      '@type': 'BreadcrumbList',
      '@id': `${currentUrl}#breadcrumb`,
      itemListElement: seo.breadcrumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: crumb.path.startsWith('http') ? crumb.path : `${BASE_URL}${crumb.path}`,
      })),
    });
  }

  // FAQ schema if visibly present on the page (duplicate questions dedupe)
  const uniqueFaqs = seo.faqs
    ? seo.faqs.filter(
        (f, idx, arr) =>
          arr.findIndex((x) => x.question.trim().toLowerCase() === f.question.trim().toLowerCase()) === idx
      )
    : [];
  if (!isCanonicalizedPage && uniqueFaqs.length > 0) {
    graphs.push({
      '@type': 'FAQPage',
      '@id': `${currentUrl}#faq`,
      mainEntity: uniqueFaqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer,
        },
      })),
    });
  }

  // HowTo schema if step-by-step instructions are visibly present on the page
  if (!isCanonicalizedPage && seo.howTo && seo.howTo.steps.length > 0) {
    graphs.push({
      '@type': 'HowTo',
      '@id': `${currentUrl}#howto`,
      name: seo.howTo.name,
      description: seo.howTo.description,
      step: seo.howTo.steps.map((s, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    });
  }

  // Article schema if viewing a blog post
  if (!isCanonicalizedPage && seo.type === 'article' && seo.article) {
    graphs.push({
      '@type': 'Article',
      '@id': `${currentUrl}#article`,
      headline: seo.title,
      description: seo.description,
      image: seo.image || DEFAULT_OG_IMAGE,
      datePublished: seo.article.publishedTime || new Date().toISOString(),
      dateModified: seo.article.modifiedTime || new Date().toISOString(),
      author: {
        '@type': 'Organization',
        name: seo.article.author || 'OMRWallah Editorial Team',
        url: BASE_URL,
      },
      publisher: {
        '@id': `${BASE_URL}/#organization`,
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': currentUrl,
      },
    });
  }

  // LearningResource schema for PYQ & practice papers
  if (!isCanonicalizedPage && seo.learningResource) {
    graphs.push({
      '@type': 'LearningResource',
      '@id': `${currentUrl}#learning-resource`,
      name: seo.learningResource.name,
      description: seo.description,
      url: currentUrl,
      isAccessibleForFree: seo.learningResource.isAccessibleForFree !== false,
      educationalUse: 'Practice',
      learningResourceType: 'Practice Exam Paper',
      ...(seo.learningResource.educationalLevel
        ? { educationalLevel: seo.learningResource.educationalLevel }
        : {}),
      ...(seo.learningResource.about ? { about: seo.learningResource.about } : {}),
      ...(seo.learningResource.timeRequiredMinutes
        ? { timeRequired: `PT${Math.round(seo.learningResource.timeRequiredMinutes)}M` }
        : {}),
      provider: {
        '@id': `${BASE_URL}/#organization`,
      },
    });
  }

  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graphs,
  });
}

function updateStructuredData(seo: SEOProps, currentUrl: string, pagePath?: string) {
  const schemaId = 'omrwallah-schema-jsonld';
  let scriptEl = document.getElementById(schemaId) as HTMLScriptElement | null;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = schemaId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }

  scriptEl.textContent = buildStructuredDataJson(seo, currentUrl, pagePath);
}

