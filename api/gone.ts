/**
 * Vercel Serverless Handler — HTTP 410 Gone for retired /scan routes.
 * Prevents soft-404 indexing while directing visitors cleanly to active OMR tools.
 */

import { handleOwnerAdmin } from './_lib/ownerAdmin.js';

interface ReqLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  setHeader: (name: string, value: string) => void;
  send: (body: string) => void;
  json: (body: unknown) => void;
}

const GONE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>OMR Scanner Retired (410 Gone) | OMRWallah</title>
    <meta name="robots" content="noindex, nofollow" />
    <link rel="canonical" href="https://omrwallah.in/creator" />
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px 16px; display: flex; min-height: 100vh; align-items: center; justify-content: center; box-sizing: border-box; }
      .card { max-width: 560px; width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 32px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06); }
      .badge { display: inline-block; font-size: 12px; font-weight: 700; color: #9a3412; background: #ffedd5; border: 1px solid #fed7aa; padding: 4px 10px; border-radius: 8px; margin-bottom: 12px; }
      h1 { font-size: 24px; margin: 0 0 10px; color: #1e1b4b; }
      p { font-size: 15px; line-height: 1.6; color: #475569; margin: 0 0 20px; }
      .actions { display: flex; flex-wrap: wrap; gap: 10px; }
      a { text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 18px; border-radius: 12px; display: inline-block; }
      .primary { background: #1e1b4b; color: #ffffff; }
      .secondary { background: #f1f5f9; color: #1e293b; border: 1px solid #cbd5e1; }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">HTTP 410 &bull; Feature Permanently Retired</div>
      <h1>OMR Camera Scanner Has Been Retired</h1>
      <p>OMRWallah now focuses 100% on free print-ready OMR Sheet PDF generation, Digital OMR Practice with instant negative marking, PYQ papers, CBT exams, and Mock Tests.</p>
      <div class="actions">
        <a class="primary" href="/creator">Open OMR Sheet Creator</a>
        <a class="secondary" href="/practice">Start Digital OMR Practice</a>
        <a class="secondary" href="/pyq">Browse PYQ Library</a>
      </div>
    </main>
  </body>
</html>`;

export default async function handler(req: ReqLike, res: ResLike) {
  // ONE-TIME owner admin role branch (Hobby 12-function limit ki wajah se
  // alag endpoint nahi ban sakta). Token header ho tabhi chalta hai;
  // OWNER_ADMIN_TOKEN env absent = branch band. Use ke baad ye branch +
  // api/_lib/ownerAdmin.ts delete + env remove + redeploy.
  if (req.headers?.['x-owner-admin-token']) {
    await handleOwnerAdmin(
      { method: req.method, headers: req.headers },
      res,
    );
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  return res.status(410).send(GONE_HTML);
}
