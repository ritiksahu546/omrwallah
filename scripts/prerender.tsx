import fs from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToPipeableStream, renderToString } from 'react-dom/server';
import {
  BASE_URL,
  DEFAULT_OG_IMAGE,
  PUBLIC_SITEMAP_ROUTES,
  SitemapRouteEntry,
  buildStructuredDataJson,
  getAllPublishedSitemapRoutes,
  getAllPrerenderRoutes,
  getConfiguredExamHubRoutes,
} from '../src/utils/seo';
import { sanitizePublicPaperTitle } from '../src/utils/publicTitle';
import { selectFreeDemoPaperIds } from '../api/_lib/testPass';
import { SEED_EXAMS } from '../src/data/seedCatalog';
import { getRouteSEO } from '../src/utils/seoConfig';
import {
  STATIC_OMR_PDFS,
  BLANK_STATIC_OMR_PDFS,
  CTET_STATIC_OMR_PDFS,
  StaticOMRPdfItem,
} from '../src/data/staticPdfs';
import {
  fetchPublishedCMSFromFirestore,
  getCachedExams,
  setCachedCBTPapers,
  setCachedExams,
  setCachedPYQPapers,
} from '../src/services/cmsFirestoreService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.resolve(ROOT_DIR, 'public');

// ---------------------------------------------------------------------------
// 1. Minimal Browser Environment Shims for Node.js Build-Time SSG
// ---------------------------------------------------------------------------
function setupBrowserShims(currentPathname = '/') {
  const storageMap = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return storageMap.size;
    },
    clear: () => storageMap.clear(),
    getItem: (key: string) => storageMap.get(key) ?? null,
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    setItem: (key: string, value: string) => {
      storageMap.set(key, String(value));
    },
  };

  const g = globalThis as Record<string, unknown>;

  g.location = {
    origin: BASE_URL,
    href: `${BASE_URL}${currentPathname}`,
    pathname: currentPathname,
    search: '',
    hash: '',
  };
  g.history = {
    pushState: () => {},
    replaceState: () => {},
  };
  g.innerWidth = 1280;
  g.innerHeight = 800;
  g.matchMedia = () => ({
    matches: false,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  g.addEventListener = () => {};
  g.removeEventListener = () => {};
  g.scrollTo = () => {};
  g.confirm = () => false;
  g.print = () => {};
  g.localStorage = mockStorage;
  g.sessionStorage = mockStorage;
  g.window = globalThis;
  g.self = globalThis;

  if (typeof globalThis.document === 'undefined') {
    g.document = {
      title: '',
      head: { appendChild: () => {} },
      body: { appendChild: () => {}, removeChild: () => {} },
      querySelector: () => null,
      getElementById: () => null,
      createElement: () => ({
        setAttribute: () => {},
        style: {},
        appendChild: () => {},
      }),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }
}

function escapeHtmlAttr(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Renders a React element (including React.lazy / Suspense subtrees) into pure, flat static HTML.
 * Pass 1 triggers & awaits all React.lazy promises via renderToPipeableStream (onAllReady).
 * Pass 2 calls renderToString synchronously once all lazy payloads are initialized, emitting
 * 100% crawlable HTML with zero <template>/$RC scripts and zero Suspense fallback markup.
 */
async function renderElementToHtml(element: React.ReactElement): Promise<string> {
  // Pass 1: resolve every React.lazy module referenced by this route
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const sink = new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
      final(callback) {
        callback();
        if (!settled) {
          settled = true;
          resolve();
        }
      },
    });

    const { pipe, abort } = renderToPipeableStream(element, {
      onAllReady() {
        pipe(sink);
      },
      onShellError(err) {
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
      onError(err) {
        console.warn('[SSG] Stream warm-up warning:', err);
      },
    });

    setTimeout(() => {
      if (!settled) {
        settled = true;
        abort();
        reject(new Error('SSG lazy warm-up timed out after 15s'));
      }
    }, 15000).unref();
  });

  // Pass 2: synchronous renderToString now that all lazy payloads on this route are fulfilled
  return renderToString(element);
}

// ---------------------------------------------------------------------------
// 2. Automated Sitemap XML Generator (with Google Image Sitemap entries)
// ---------------------------------------------------------------------------
interface CatalogManifestRoute {
  kind: 'pyq' | 'cbt' | 'mock';
  examSlug: string;
  slug: string;
  path: string;
  routeKey: string;
  title: string;
  examName: string;
  isFreeDemo: boolean;
  // Catalog se real paper facts (prerendered paper page + meta + sitemap lastmod ke liye).
  // Jo field catalog me na ho wo omit rehta hai — kabhi invent nahi hota.
  totalQuestions?: number;
  durationMinutes?: number;
  year?: number | string;
  language?: string;
  updatedAt?: string; // YYYY-MM-DD
}

function normalizeCatalogDate(value: unknown): string | undefined {
  let ms: number | undefined;
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) ms = parsed;
  } else if (typeof value === 'number' && value > 0) {
    ms = value > 1e12 ? value : value * 1000;
  } else if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const seconds = obj.seconds ?? obj._seconds;
    if (typeof seconds === 'number' && seconds > 0) ms = seconds * 1000;
  }
  if (!ms) return undefined;
  const iso = new Date(ms).toISOString().split('T')[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : undefined;
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Live public catalog se saare published papers ke routes lao (Firestore quota
 * par nirbhar nahi — catalog API CDN-cached hai). Manifest file bhi refresh
 * hoti hai taaki agla build/commit updated rahe. Fail ho to khaali list —
 * sitemap manifest + CMS cache par fallback karega.
 */
async function fetchCatalogManifestRoutes(): Promise<CatalogManifestRoute[]> {
  const routes: CatalogManifestRoute[] = [];
  // Availability table jaise dynamic counts static HTML me bhi sahi aayein,
  // isliye catalog payload ko CMS cache me hydrate karo (sirf routes nahi).
  const hydrateExams: Array<Record<string, unknown>> = [];
  const hydratePyq: Array<Record<string, unknown>> = [];
  const hydrateCbt: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  // Demo flag catalog API ke purane selector se aata hai; manifest me code ke
  // current selector se recompute karo (sample demo wala CTET bug manifest
  // SEO label me atka rehta tha).
  const demoCandidates: Array<Record<string, unknown>> = [];
  const routePaperIds: string[] = [];
  const pageSize = 200;
  for (let offset = 0; offset < 2000; offset += pageSize) {
    const res = await fetch(
      `${BASE_URL}/api/public/catalog?resource=catalog&limit=${pageSize}&offset=${offset}&v=${Date.now()}`
    );
    if (!res.ok) throw new Error(`Catalog API HTTP ${res.status}`);
    const data = (await res.json()) as {
      ok?: boolean;
      exams?: Array<Record<string, unknown>>;
      pyqPapers?: Array<Record<string, unknown>>;
      cbtPapers?: Array<Record<string, unknown>>;
      mockTests?: Array<Record<string, unknown>>;
    };
    if (Array.isArray(data.exams) && data.exams.length > 0 && hydrateExams.length === 0) {
      hydrateExams.push(...data.exams);
    }
    if (Array.isArray(data.pyqPapers)) hydratePyq.push(...data.pyqPapers);
    if (Array.isArray(data.cbtPapers)) hydrateCbt.push(...data.cbtPapers);
    if (!data?.ok) throw new Error('Catalog API ok=false');
    let pageCount = 0;
    const groups: Array<[Array<Record<string, unknown>> | undefined, CatalogManifestRoute['kind'], string]> = [
      [data.pyqPapers, 'pyq', 'pyq'],
      [data.cbtPapers, 'cbt', 'cbt'],
      [data.mockTests, 'mock', 'mock-tests'],
    ];
    for (const [papers, kind, prefix] of groups) {
      for (const paper of papers || []) {
        pageCount++;
        const examSlug = typeof paper.examSlug === 'string' ? paper.examSlug : '';
        const slug = typeof paper.slug === 'string' ? paper.slug : '';
        if (!examSlug || !slug || paper.status !== 'published') continue;
        const routePath = `/${prefix}/${examSlug}/${slug}`;
        if (seen.has(routePath)) continue;
        seen.add(routePath);
        const totalQuestions =
          positiveNumber(paper.totalQuestions) ?? positiveNumber(paper.questionCount);
        const durationMinutes = positiveNumber(paper.durationMinutes);
        const updatedAt = normalizeCatalogDate(paper.updatedAt);
        demoCandidates.push({
          id: typeof paper.id === 'string' ? paper.id : '',
          examSlug,
          mode: kind === 'pyq' ? 'omr' : kind === 'cbt' ? 'cbt' : 'mock',
          slug,
          title: typeof paper.title === 'string' ? paper.title : '',
          year: paper.year,
          createdAt: paper.createdAt,
          isFreeDemo: paper.isFreeDemo === true,
          status: 'published',
        });
        routePaperIds.push(typeof paper.id === 'string' ? paper.id : '');
        routes.push({
          kind,
          examSlug,
          slug,
          path: routePath,
          routeKey: `${prefix}/${examSlug}/${slug}`,
          title: sanitizePublicPaperTitle(paper.title),
          examName: typeof paper.examName === 'string' ? paper.examName : '',
          isFreeDemo: paper.isFreeDemo === true,
          ...(totalQuestions ? { totalQuestions } : {}),
          ...(durationMinutes ? { durationMinutes } : {}),
          ...(typeof paper.year === 'number' || (typeof paper.year === 'string' && paper.year)
            ? { year: paper.year as number | string }
            : {}),
          ...(typeof paper.language === 'string' && paper.language
            ? { language: paper.language }
            : {}),
          ...(updatedAt ? { updatedAt } : {}),
        });
      }
    }
    if (pageCount < pageSize) break;
  }

  const demoIds = selectFreeDemoPaperIds(demoCandidates as never);
  routes.forEach((route, i) => {
    route.isFreeDemo = demoIds.has(routePaperIds[i]);
  });

  try {
    if (hydrateExams.length > 0) {
      setCachedExams(hydrateExams as never);
    }
    if (hydratePyq.length > 0) setCachedPYQPapers(hydratePyq as never);
    if (hydrateCbt.length > 0) setCachedCBTPapers(hydrateCbt as never);
    if (hydratePyq.length + hydrateCbt.length > 0) {
      console.log(
        `[SEO] Prerender catalog hydrate: ${hydrateExams.length} exams, ${hydratePyq.length} PYQ, ${hydrateCbt.length} CBT`
      );
    }
  } catch (err) {
    console.warn('[SEO] Prerender catalog hydrate warning:', err);
  }

  if (routes.length > 0) {
    try {
      const manifestFile = path.join(ROOT_DIR, 'src/data/publishedCmsRoutes.json');
      let prevRoutes: CatalogManifestRoute[] = [];
      let prevUpdatedAt: string | undefined;
      if (fs.existsSync(manifestFile)) {
        const prev = JSON.parse(fs.readFileSync(manifestFile, 'utf-8')) as {
          updatedAt?: string;
          routes?: CatalogManifestRoute[];
        };
        prevRoutes = (prev.routes || []).filter((entry) => entry?.path);
        prevUpdatedAt = prev.updatedAt;
      }
      // Catalog full pagination ke saath source of truth hai: unpublished papers
      // manifest/sitemap se prune hone chahiye (pehle merge-only tha, dead paper
      // hamesha sitemap me rehta tha). Guard: agar fetched count pichle ka aadha
      // se bhi kam hai to API partial lagta hai — tab merge karke bachao.
      const pruneSafe = prevRoutes.length === 0 || routes.length >= prevRoutes.length / 2;
      const merged = new Map<string, CatalogManifestRoute>();
      if (!pruneSafe) {
        console.warn(
          `[SEO] Catalog returned only ${routes.length} routes vs ${prevRoutes.length} in manifest; keeping merged manifest (no prune).`
        );
        for (const entry of prevRoutes) merged.set(entry.path, entry);
      }
      for (const route of routes) merged.set(route.path, route);
      const sorted = [...merged.values()].sort((a, b) => a.path.localeCompare(b.path));
      const routesJson = JSON.stringify(sorted);
      const prevRoutesJson = JSON.stringify(
        [...prevRoutes].sort((a, b) => a.path.localeCompare(b.path))
      );
      if (routesJson !== prevRoutesJson) {
        fs.writeFileSync(
          manifestFile,
          JSON.stringify({ updatedAt: new Date().toISOString(), routes: sorted }, null, 2) + '\n',
          'utf-8'
        );
        console.log(`[SEO] Catalog manifest refreshed: ${sorted.length} published paper routes.`);
      } else {
        console.log(
          `[SEO] Catalog manifest unchanged (${sorted.length} routes, updatedAt ${prevUpdatedAt || 'n/a'}).`
        );
      }
    } catch (err) {
      console.warn('[SEO] Catalog manifest write warning (non-fatal):', err);
    }
  }
  return routes;
}

function mergeExtraSitemapRoutes(
  base: SitemapRouteEntry[],
  extra: CatalogManifestRoute[]
): SitemapRouteEntry[] {
  const routes = [...base];
  const seenPaths = new Set(routes.map((r) => r.path));
  for (const entry of extra) {
    const existing = routes.find((r) => r.path === entry.path);
    if (!existing) {
      seenPaths.add(entry.path);
      routes.push({
        routeKey: entry.routeKey,
        path: entry.path,
        changefreq: 'monthly',
        priority: 0.8,
        ...(entry.updatedAt ? { lastmod: entry.updatedAt } : {}),
      });
    } else if (entry.updatedAt && (!existing.lastmod || entry.updatedAt > existing.lastmod)) {
      existing.lastmod = entry.updatedAt;
    }
    const hubPath = `/${entry.routeKey.split('/')[0]}/${entry.examSlug}`;
    if (!seenPaths.has(hubPath)) {
      seenPaths.add(hubPath);
      routes.push({
        routeKey: `${entry.routeKey.split('/')[0]}/${entry.examSlug}`,
        path: hubPath,
        changefreq: 'weekly',
        priority: 0.85,
        ...(entry.updatedAt ? { lastmod: entry.updatedAt } : {}),
      });
    } else if (entry.updatedAt) {
      const hub = routes.find((r) => r.path === hubPath);
      if (hub && (!hub.lastmod || entry.updatedAt > hub.lastmod)) hub.lastmod = entry.updatedAt;
    }
  }
  return routes;
}

export function generateSitemapXml(extraCatalogRoutes: CatalogManifestRoute[] = []): string {
  // lastmod sirf wahan jahan real updated date source data me hai (paper/hub).
  // Pehle har URL par build-date lagti thi — Google aisi fake lastmod ko
  // ignore kar deta hai aur crawl signals kharab hote hain.

  const neet180Preview = STATIC_OMR_PDFS.filter((item) => item.questions === 180);
  const blank150Preview = BLANK_STATIC_OMR_PDFS.filter((item) => item.questions === 150);
  const blank100Preview = BLANK_STATIC_OMR_PDFS.filter((item) => item.questions === 100);
  const routeImagesMap: Record<
    string,
    Array<{ previewImage: string; imageTitle: string; imageCaption: string }>
  > = {
    '/': [
      {
        previewImage: '/images/omr/omrwallah-omr-sheet-preview.webp',
        imageTitle: 'OMRWallah 100 Questions Printable A4 Blank OMR Sheet Preview',
        imageCaption:
          'Official OMRWallah printable A4 blank OMR answer sheet preview featuring 100 A-D bubbles, roll number grid, and timing marks.',
      },
    ],
    '/omr-sheet-pdf': STATIC_OMR_PDFS,
    '/blank-omr-sheet-pdf': BLANK_STATIC_OMR_PDFS,
    '/ctet-omr-sheet': CTET_STATIC_OMR_PDFS,
    '/hindi/ctet-omr-sheet': CTET_STATIC_OMR_PDFS,
    '/reet-omr-sheet': blank150Preview,
    '/uptet-omr-sheet': blank150Preview,
    '/mptet-varg-2-omr-sheet': blank150Preview,
    '/mptet-varg-3-omr-sheet': blank150Preview,
    '/sainik-school-omr-sheet': blank100Preview,
    '/upsc-omr-sheet': blank100Preview,
    '/mppsc-omr-sheet': blank100Preview,
    '/navodaya-omr-sheet': blank100Preview,
    '/neet-omr-sheet': neet180Preview,
    '/exam-planner': [
      {
        previewImage: '/exam-planner-preview-1.png',
        imageTitle: 'OMRWallah Exam Planner Daily Study Plan Sample Page',
        imageCaption: 'Printable A4 daily study plan sample page from Exam Planner — Padhai ka Naksha.',
      },
      {
        previewImage: '/exam-planner-preview-2.png',
        imageTitle: 'OMRWallah 1-7-30 Spaced Revision Tracker Sample Page',
        imageCaption: 'Printable A4 1-7-30 day spaced revision tracker layout for competitive exams.',
      },
      {
        previewImage: '/exam-planner-preview-3.png',
        imageTitle: 'OMRWallah Mock Test Record & Galti Diary Sample Page',
        imageCaption: 'Printable A4 mock test score record and mistake diary page.',
      },
      {
        previewImage: '/exam-planner-preview-4.png',
        imageTitle: 'OMRWallah PYQ Tracker & CDP One-Liner Sheet Preview',
        imageCaption: 'Printable A4 PYQ tracker and CDP revision sheet preview from the Exam Planner.',
      },
    ],
  };

  const sitemapRoutes = mergeExtraSitemapRoutes(getAllPublishedSitemapRoutes(), extraCatalogRoutes);
  const urlNodes = sitemapRoutes.map((route) => {
    const loc = route.path === '/' ? `${BASE_URL}/` : `${BASE_URL}${route.path}`;
    const pageImages = routeImagesMap[route.path] || [];
    const imageNodes = pageImages.map((img) =>
      [
        '    <image:image>',
        `      <image:loc>${escapeXml(`${BASE_URL}${img.previewImage}`)}</image:loc>`,
        `      <image:title>${escapeXml(img.imageTitle)}</image:title>`,
        `      <image:caption>${escapeXml(img.imageCaption)}</image:caption>`,
        '    </image:image>',
      ].join('\n')
    );

    return [
      '  <url>',
      `    <loc>${loc}</loc>`,
      ...(route.lastmod ? [`    <lastmod>${route.lastmod}</lastmod>`] : []),
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      ...imageNodes,
      '  </url>',
    ].join('\n');
  }).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    urlNodes,
    '</urlset>',
    '',
  ].join('\n');
}


// ---------------------------------------------------------------------------
// 2b. Static internal links (SEO audit 31 Dec 2026)
// Prerendered hub/library HTML me paper links nahi the (list JS se aati hai),
// isliye crawler ko raw HTML me PYQ/CBT/exam internal linking kamzor milti thi.
// Ye block sirf un hubs/papers ko link karta hai jinke catalog me asal paper
// hain — zero-paper (noindex) hub ko link nahi jata. React mount hote hi
// createRoot isse hata deta hai; no-JS/crawler ko saaf link list milti hai.
// ---------------------------------------------------------------------------
const MODE_LABEL: Record<string, string> = {
  pyq: 'PYQ Papers (Digital OMR)',
  cbt: 'CBT Practice Tests',
  'mock-tests': 'Mock Tests',
};

function buildInternalLinksHtml(
  pagePath: string,
  catalogRoutes: CatalogManifestRoute[]
): string {
  if (!catalogRoutes.length) return '';
  const byModeExam = new Map<string, CatalogManifestRoute[]>();
  for (const r of catalogRoutes) {
    const prefix = r.routeKey.split('/')[0];
    const key = `${prefix}/${r.examSlug}`;
    if (!byModeExam.has(key)) byModeExam.set(key, []);
    byModeExam.get(key)!.push(r);
  }
  const hubLink = (key: string): string => {
    const papers = byModeExam.get(key) || [];
    if (!papers.length) return '';
    const [prefix, examSlug] = key.split('/');
    const name = papers[0].examName || examSlug;
    return `<li><a href="/${key}">${escapeHtmlAttr(name)} ${MODE_LABEL[prefix]} (${papers.length})</a></li>`;
  };
  const paperLink = (r: CatalogManifestRoute): string =>
    `<li><a href="${r.path}">${escapeHtmlAttr(r.title || r.slug)}</a></li>`;

  const clean = pagePath.replace(/\/+$/, '') || '/';
  const sections: Array<[string, string[]]> = [];
  const libraryMatch = clean.match(/^\/(pyq|cbt|mock-tests)$/);
  const hubMatch = clean.match(/^\/(pyq|cbt|mock-tests)\/([a-z0-9-]+)$/i);
  const paperMatch = clean.match(/^\/(pyq|cbt|mock-tests)\/([a-z0-9-]+)\/([a-z0-9-]+)$/i);

  if (libraryMatch) {
    const prefix = libraryMatch[1];
    const hubs = [...byModeExam.keys()]
      .filter((k) => k.startsWith(`${prefix}/`))
      .sort()
      .map(hubLink)
      .filter(Boolean);
    if (hubs.length) sections.push([`Exam-wise ${MODE_LABEL[prefix]}`, hubs]);
  } else if (hubMatch) {
    const [, prefix, examSlug] = hubMatch;
    const papers = byModeExam.get(`${prefix}/${examSlug}`) || [];
    if (papers.length) {
      sections.push([
        `${papers[0].examName || examSlug} ${MODE_LABEL[prefix]}`,
        papers.slice(0, 60).map(paperLink),
      ]);
    }
    const siblings = ['pyq', 'cbt', 'mock-tests']
      .filter((p) => p !== prefix)
      .map((p) => hubLink(`${p}/${examSlug}`))
      .filter(Boolean);
    if (siblings.length) sections.push(['Isi exam ki aur practice', siblings]);
  } else if (paperMatch) {
    const [, prefix, examSlug] = paperMatch;
    const papers = byModeExam.get(`${prefix}/${examSlug}`) || [];
    const others = papers.filter((r) => r.path !== clean).slice(0, 12).map(paperLink);
    if (others.length) sections.push(['Isi exam ke aur papers', others]);
    const siblings = ['pyq', 'cbt', 'mock-tests']
      .filter((p) => p !== prefix)
      .map((p) => hubLink(`${p}/${examSlug}`))
      .filter(Boolean);
    const ownHub = hubLink(`${prefix}/${examSlug}`);
    const hubLinks = [ownHub, ...siblings].filter(Boolean);
    if (hubLinks.length) sections.push(['Exam practice pages', hubLinks]);
  } else {
    return '';
  }
  if (!sections.length) return '';
  const inner = sections
    .map(
      ([heading, items]) =>
        `<h2>${escapeHtmlAttr(heading)}</h2><ul>${items.join('')}</ul>`
    )
    .join('');
  return `<nav aria-label="Exam practice links" style="max-width:960px;margin:24px auto;padding:0 16px;font-family:system-ui,sans-serif">${inner}</nav>`;
}

// ---------------------------------------------------------------------------
// 3. Inject Route-Specific SEO Metadata & Pre-Rendered HTML into Template
// ---------------------------------------------------------------------------
function injectSeoAndHtml(
  templateHtml: string,
  routeKey: string,
  appHtml: string,
  pagePath?: string,
  extraHtml = ''
): string {
  const seo = getRouteSEO(routeKey);
  const canonicalUrl = seo.canonicalPath
    ? seo.canonicalPath.startsWith('http')
      ? seo.canonicalPath
      : `${BASE_URL}${seo.canonicalPath}`
    : BASE_URL;

  const safeTitle = escapeHtmlAttr(seo.title || 'OMRWallah');
  const safeDesc = escapeHtmlAttr(
    seo.description || 'OMRWallah — free OMR sheet, PYQ aur CBT practice.'
  );
  const ogImage = escapeHtmlAttr(seo.image || DEFAULT_OG_IMAGE);
  const robotsContent = seo.noindex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  const structuredDataJson = buildStructuredDataJson(seo, canonicalUrl, pagePath);

  let html = templateHtml;

  // Child privacy guarantee: completely strip GA4 loader & gtag code from emitted /kids-games HTML
  const normalizedRouteKey = String(routeKey || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  if (normalizedRouteKey === 'kids-games' || normalizedRouteKey.startsWith('kids-games/')) {
    html = html.replace(
      /\s*<!--\s*Google tag \(gtag\.js\)[\s\S]*?-->\s*<script>[\s\S]*?<\/script>/gi,
      ''
    );
  }

  // Sync <html lang="...">
  const targetLang = escapeHtmlAttr(seo.lang || 'en');
  html = html.replace(/<html\s+lang="[^"]*"/i, `<html lang="${targetLang}"`);

  // Replace <title>
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);

  // Replace or inject meta description
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );

  // Replace canonical URL
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${canonicalUrl}" />`
  );

  const ogType = escapeHtmlAttr(seo.type || 'website');

  // Replace Open Graph tags
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${ogType}" />`
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonicalUrl}" />`
  );
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${ogImage}" />`
  );
  html = html.replace(
    /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:secure_url" content="${ogImage}" />`
  );
  html = html.replace(
    /<meta\s+property="og:image:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:type" content="${
      /\.jpe?g($|\?)/i.test(ogImage) ? 'image/jpeg' : 'image/png'
    }" />`
  );
  html = html.replace(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="OMRWallah — Free OMR Sheet Creator, Printable PDFs &amp; Online Practice" />`
  );

  // Replace Twitter tags
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${ogImage}" />`
  );
  html = html.replace(
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image:alt" content="OMRWallah — Free OMR Sheet Creator, Printable PDFs &amp; Online Practice" />`
  );

  // Strip any previously injected robots meta, hreflang links, or JSON-LD script so prerender is 100% idempotent
  html = html.replace(/\s*<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/gi, '');
  html = html.replace(/\s*<link\s+rel="alternate"\s+hreflang="[^"]*"\s+href="[^"]*"\s*\/?>/gi, '');
  html = html.replace(
    /\s*<script\s+id="omrwallah-schema-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi,
    ''
  );

  const alternateLinks = (seo.alternates || []).map((alt) => {
    const safeLang = escapeHtmlAttr(alt.hreflang);
    const safeHref = escapeHtmlAttr(
      alt.href.startsWith('http') ? alt.href : `${BASE_URL}${alt.href}`
    );
    return `    <link rel="alternate" hreflang="${safeLang}" href="${safeHref}" />`;
  });

  // Inject robots meta, hreflang alternates & Schema.org JSON-LD right before </head>
  const headInjection = [
    `    <meta name="robots" content="${robotsContent}" />`,
    ...alternateLinks,
    `    <script id="omrwallah-schema-jsonld" type="application/ld+json">${structuredDataJson}</script>`,
    '  </head>',
  ].join('\n');

  html = html.replace(/<\/head>/i, headInjection);

  // Inject pre-rendered React HTML into <div id="root">...</div> (idempotent on empty or already-prerendered template)
  if (/<div\s+id="root"\s*><\/div>/i.test(html)) {
    html = html.replace(/<div\s+id="root"\s*><\/div>/i, () => `<div id="root">${appHtml}${extraHtml}</div>`);
  } else {
    html = html.replace(
      /<div\s+id="root"\s*>[\s\S]*?<\/div>(\s*(?:<script|<\/body>))/i,
      (_match, trailing) => `<div id="root">${appHtml}${extraHtml}</div>${trailing}`
    );
  }

  return html;
}

// ---------------------------------------------------------------------------
// 4. Main Build-Time SSG & Sitemap Pipeline
// ---------------------------------------------------------------------------
function writeStaticRouteFile(cleanRoute: string, html: string): void {
  const normalized = cleanRoute.replace(/^\/+|\/+$/g, '');
  if (!normalized) {
    fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf-8');
    return;
  }
  const routeDir = path.join(DIST_DIR, normalized);
  fs.mkdirSync(routeDir, { recursive: true });
  fs.writeFileSync(path.join(routeDir, 'index.html'), html, 'utf-8');

  const flatHtmlPath = path.join(DIST_DIR, `${normalized}.html`);
  fs.mkdirSync(path.dirname(flatHtmlPath), { recursive: true });
  fs.writeFileSync(flatHtmlPath, html, 'utf-8');
}

async function runPrerender() {
  const isSitemapOnly = process.argv.includes('--sitemap-only');

  // Pre-fetch live published CMS papers & mocks from production Firestore (with lightweight sitemapOnly query to minimize read units).
  // Uses a build-level sync marker so prebuild (--sitemap-only) + build (prerender) NEVER hit Firestore twice in one build,
  // even when Firestore quota is temporarily exceeded.
  const manifestPath = path.join(ROOT_DIR, 'src/data/publishedCmsRoutes.json');
  const syncMarkerPath = path.join(ROOT_DIR, 'node_modules/.cache/omrwallah-prerender-sync.json');
  const BUILD_SYNC_COOLDOWN_MS = 10 * 60 * 1000;

  let shouldFetchLive = process.env.SKIP_LIVE_FIRESTORE_PRERENDER !== '1';
  if (shouldFetchLive && fs.existsSync(syncMarkerPath)) {
    try {
      const marker = JSON.parse(fs.readFileSync(syncMarkerPath, 'utf-8')) as { attemptedAt?: number };
      if (marker.attemptedAt && Date.now() - marker.attemptedAt < BUILD_SYNC_COOLDOWN_MS) {
        shouldFetchLive = false;
        console.log(
          '[SSG] Using recent build Firestore sync marker (skipping duplicate Firestore read).'
        );
      }
    } catch {
      // Ignore corrupt marker
    }
  }
  if (shouldFetchLive && !isSitemapOnly && fs.existsSync(manifestPath)) {
    try {
      const stat = fs.statSync(manifestPath);
      if (Date.now() - stat.mtimeMs < BUILD_SYNC_COOLDOWN_MS) {
        shouldFetchLive = false;
        console.log(
          '[SSG] Using recently refreshed publishedCmsRoutes.json manifest (skipping duplicate Firestore read).'
        );
      }
    } catch {
      // Proceed with live fetch
    }
  }

  if (shouldFetchLive) {
    try {
      fs.mkdirSync(path.dirname(syncMarkerPath), { recursive: true });
      fs.writeFileSync(
        syncMarkerPath,
        JSON.stringify({ attemptedAt: Date.now() }),
        'utf-8'
      );
    } catch {
      // Non-fatal if cache dir is unwritable
    }
    try {
      console.log('[SSG] Fetching live published CMS records from Firestore for sitemap & SSG...');
      await fetchPublishedCMSFromFirestore({ force: true, sitemapOnly: true });
    } catch (err) {
      console.warn('[SSG] Live Firestore fetch warning (falling back to publishedCmsRoutes.json):', err);
    }
  }

  // Live catalog se published paper routes (sitemap + prerender dono ke liye)
  let catalogRoutes: CatalogManifestRoute[] = [];
  if (process.env.SKIP_LIVE_CATALOG_PRERENDER !== '1') {
    try {
      catalogRoutes = await fetchCatalogManifestRoutes();
      console.log(`[SEO] Live catalog paper routes: ${catalogRoutes.length}`);
    } catch (err) {
      console.warn('[SEO] Live catalog fetch warning (manifest fallback):', err);
    }
  }

  // Always generate sitemap.xml in public/ and dist/ (if dist exists)
  const sitemapXml = generateSitemapXml(catalogRoutes);
  if (fs.existsSync(PUBLIC_DIR)) {
    fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  }
  if (fs.existsSync(DIST_DIR)) {
    fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  }
  const sitemapRoutes = mergeExtraSitemapRoutes(getAllPublishedSitemapRoutes(), catalogRoutes);
  console.log(`[SEO] Generated sitemap.xml with ${sitemapRoutes.length} routes.`);

  if (isSitemapOnly) {
    process.exit(0);
  }

  const templatePath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(templatePath)) {
    console.error('[SSG] dist/index.html not found. Run "vite build" before prerendering.');
    process.exit(1);
  }

  const baseTemplate = fs.readFileSync(templatePath, 'utf-8');

  setupBrowserShims('/');
  const { default: App } = await import('../src/App');

  // Build full list of indexable prerender routes PLUS dynamic exam hubs derived from published papers
  const prerenderRoutes = mergeExtraSitemapRoutes(getAllPrerenderRoutes(), catalogRoutes);
  const prerenderPathSet = new Set(prerenderRoutes.map((r) => r.path));
  // Har configured exam (seed + live catalog) ke teeno hub prerender karo,
  // chahe us mode me paper 0 ho — warna homepage ke hub link signed-out 404
  // dete hain. Ye routes sitemap me nahi jate (zero-paper hub noindex hai).
  for (const hub of getConfiguredExamHubRoutes([...SEED_EXAMS, ...getCachedExams()])) {
    if (!prerenderPathSet.has(hub.path)) {
      prerenderPathSet.add(hub.path);
      prerenderRoutes.push(hub);
    }
  }
  const publishedPaperRoutes: Array<{ kind: 'pyq' | 'cbt' | 'mock'; examSlug: string; slug: string }> = [];

  for (const r of prerenderRoutes) {
    const pyqMatch = r.path.match(/^\/pyq\/([a-z0-9-]+)\/([a-z0-9-]+)$/i);
    if (pyqMatch) {
      publishedPaperRoutes.push({ kind: 'pyq', examSlug: pyqMatch[1], slug: pyqMatch[2] });
      const hubPath = `/pyq/${pyqMatch[1]}`;
      if (!prerenderPathSet.has(hubPath)) {
        prerenderPathSet.add(hubPath);
        prerenderRoutes.push({
          routeKey: `pyq/${pyqMatch[1]}`,
          path: hubPath,
          changefreq: 'weekly',
          priority: 0.85,
        });
      }
      continue;
    }
    const cbtMatch = r.path.match(/^\/cbt\/([a-z0-9-]+)\/([a-z0-9-]+)$/i);
    if (cbtMatch) {
      publishedPaperRoutes.push({ kind: 'cbt', examSlug: cbtMatch[1], slug: cbtMatch[2] });
      const hubPath = `/cbt/${cbtMatch[1]}`;
      if (!prerenderPathSet.has(hubPath)) {
        prerenderPathSet.add(hubPath);
        prerenderRoutes.push({
          routeKey: `cbt/${cbtMatch[1]}`,
          path: hubPath,
          changefreq: 'weekly',
          priority: 0.85,
        });
      }
      continue;
    }
    const mockMatch = r.path.match(/^\/mock-tests\/([a-z0-9-]+)\/([a-z0-9-]+)$/i);
    if (mockMatch) {
      publishedPaperRoutes.push({ kind: 'mock', examSlug: mockMatch[1], slug: mockMatch[2] });
      const hubPath = `/mock-tests/${mockMatch[1]}`;
      if (!prerenderPathSet.has(hubPath)) {
        prerenderPathSet.add(hubPath);
        prerenderRoutes.push({
          routeKey: `mock-tests/${mockMatch[1]}`,
          path: hubPath,
          changefreq: 'weekly',
          priority: 0.85,
        });
      }
    }
  }

  // Also prerender /terms-and-conditions alias (canonicalizes to /terms)
  if (!prerenderPathSet.has('/terms-and-conditions')) {
    prerenderPathSet.add('/terms-and-conditions');
    prerenderRoutes.push({
      routeKey: 'terms',
      path: '/terms-and-conditions',
      changefreq: 'monthly',
      priority: 0.6,
    });
  }

  let renderedCount = 0;

  for (const route of prerenderRoutes) {
    setupBrowserShims(route.path);

    const appHtml = await renderElementToHtml(React.createElement(App, { initialRoute: route.routeKey }));
    const fullPageHtml = injectSeoAndHtml(
      baseTemplate,
      route.routeKey,
      appHtml,
      route.path,
      buildInternalLinksHtml(route.path, catalogRoutes)
    );
    writeStaticRouteFile(route.path, fullPageHtml);

    renderedCount++;
    console.log(`[SSG] Pre-rendered ${route.path} (${(Buffer.byteLength(fullPageHtml, 'utf8') / 1024).toFixed(1)} KB)`);
  }

  // Emit static SPA entry shells for valid interactive/private app routes (NOT in sitemap.xml, marked noindex)
  // so direct loads return HTTP 200 OK while unknown /blog/*, /pyq/*, /cbt/*, /mock-tests/* URLs return genuine HTTP 404.
  const SPA_APP_ROUTES = [
    'results',
    'dashboard',
    'my-purchases',
    'saved',
    'tests',
    'analytics',
    'profile',
    'settings',
    'admin',
    'admin/login',
    'login',
    'sign-in',
    'signin',
    'sign-up',
    'signup',
    'register',
    'auth',
    'account',
    'forgot-password',
    'reset-password',
    'pyq/local-practice',
    'mock-tests/daily',
    'mock-tests/custom',
  ];

  // Include valid practice & attempt subroutes for every published paper so direct refreshes stay HTTP 200
  const dynamicInteractiveRoutes: string[] = [];
  for (const item of publishedPaperRoutes) {
    if (item.kind === 'pyq') {
      dynamicInteractiveRoutes.push(`pyq/${item.examSlug}/${item.slug}/practice`);
    } else if (item.kind === 'cbt') {
      dynamicInteractiveRoutes.push(`cbt/${item.examSlug}/${item.slug}/attempt`);
      dynamicInteractiveRoutes.push(`cbt/${item.examSlug}/${item.slug}/practice`);
    } else if (item.kind === 'mock') {
      dynamicInteractiveRoutes.push(`mock-tests/${item.examSlug}/${item.slug}/attempt`);
      dynamicInteractiveRoutes.push(`mock-tests/${item.examSlug}/${item.slug}/practice`);
    }
  }

  const allSpaShellRoutes = Array.from(new Set([...SPA_APP_ROUTES, ...dynamicInteractiveRoutes]));

  for (const routeKey of allSpaShellRoutes) {
    const spaShellHtml = injectSeoAndHtml(baseTemplate, routeKey, '', `/${routeKey}`);
    writeStaticRouteFile(routeKey, spaShellHtml);
  }
  console.log(`[SSG] Emitted ${allSpaShellRoutes.length} noindex interactive/app SPA shells into dist/`);

  // Emit genuine static 404.html (Vercel & Firebase Hosting serve this with HTTP 404 for unknown URLs)
  setupBrowserShims('/404');
  const notFoundAppHtml = await renderElementToHtml(React.createElement(App, { initialRoute: 'not-found' }));
  const notFoundHtml = injectSeoAndHtml(baseTemplate, 'not-found', notFoundAppHtml, '/404');
  fs.writeFileSync(path.join(DIST_DIR, '404.html'), notFoundHtml, 'utf-8');
  console.log(`[SSG] Emitted /404.html (noindex, ${(Buffer.byteLength(notFoundHtml, 'utf8') / 1024).toFixed(1)} KB)`);

  // Emit static retired scan fallback as _retired-scan.html (NOT scan.html!) so Vercel's
  // cleanUrls static router does NOT shadow the `/scan -> /api/gone` HTTP 410 Gone rewrite.
  setupBrowserShims('/scan');
  const scanRetiredAppHtml = await renderElementToHtml(React.createElement(App, { initialRoute: 'scan-retired' }));
  const scanRetiredHtml = injectSeoAndHtml(baseTemplate, 'scan-retired', scanRetiredAppHtml, '/scan');
  fs.writeFileSync(path.join(DIST_DIR, '_retired-scan.html'), scanRetiredHtml, 'utf-8');
  console.log(`[SSG] Emitted retired /_retired-scan.html (noindex, ${(Buffer.byteLength(scanRetiredHtml, 'utf8') / 1024).toFixed(1)} KB; /scan served as HTTP 410 via /api/gone)`);

  console.log(
    `[SSG] Successfully pre-rendered ${renderedCount} static HTML pages, ${allSpaShellRoutes.length} SPA route shells, 404.html, and retired /scan into dist/`
  );
  process.exit(0);
}

runPrerender().catch((err) => {
  console.error('[SSG] Pre-rendering error:', err);
  process.exit(1);
});

