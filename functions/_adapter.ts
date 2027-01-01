/**
 * Cloudflare Pages Functions adapter for OMRWallah's existing Vercel-style
 * API handlers in /api (default export: (req, res) => ...).
 *
 * The handlers themselves are NOT modified: this bridge converts the
 * Fetch API Request into the req object they expect (method, url, query,
 * headers, body) and captures res.status/setHeader/json/send/write/end
 * back into a Fetch Response. Streaming (res.write) is supported via
 * TransformStream for PDF downloads.
 *
 * Runtime requirements: wrangler.toml sets compatibility_flags =
 * ["nodejs_compat"], which provides Buffer / node:crypto / node:stream
 * and populates process.env from Pages environment variables. As a belt
 * and braces measure we also copy string bindings from context.env into
 * process.env before invoking the handler.
 */

type Handler = (req: any, res: any) => unknown;

interface AdaptOptions {
  /** Extra query params merged into req.query / req.url (Vercel rewrite aliases). */
  extraQuery?: Record<string, string>;
  /** Pass the raw body as a Buffer (Razorpay webhook signature check). */
  rawBufferBody?: boolean;
}

// Same global security headers vercel.json applies to /(.*). _headers does
// not apply to Pages Functions responses, so the adapter adds them as
// defaults; handler-set headers win.
const DEFAULT_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy':
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
};

export function adapt(handler: Handler, options: AdaptOptions = {}) {
  return async (context: any): Promise<Response> => {
    const { request, env } = context;

    try {
      const proc = (globalThis as any).process;
      if (proc?.env && env) {
        for (const [key, value] of Object.entries(env)) {
          if (typeof value === 'string' && proc.env[key] === undefined) {
            proc.env[key] = value;
          }
        }
      }
    } catch {
      // process.env already populated by nodejs_compat; ignore.
    }

    const url = new URL(request.url);
    if (options.extraQuery) {
      for (const [key, value] of Object.entries(options.extraQuery)) {
        url.searchParams.set(key, value);
      }
    }

    const headers: Record<string, string> = {};
    request.headers.forEach((value: string, key: string) => {
      headers[key.toLowerCase()] = value;
    });
    // Handlers read client IP from x-forwarded-for; Cloudflare provides
    // cf-connecting-ip instead.
    if (!headers['x-forwarded-for'] && headers['cf-connecting-ip']) {
      headers['x-forwarded-for'] = headers['cf-connecting-ip'];
    }

    let body: unknown = undefined;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const buf = await request.arrayBuffer();
      if (buf.byteLength > 0) {
        body = options.rawBufferBody
          ? Buffer.from(buf)
          : new TextDecoder().decode(buf);
      }
    }

    const req: any = {
      method: request.method,
      url: url.pathname + url.search,
      query: Object.fromEntries(url.searchParams.entries()),
      headers,
      body,
      // Minimal stream shim for handlers that read req.on('data'/'end').
      on(event: string, cb: (chunk?: any) => void) {
        if (event === 'data' && body !== undefined) {
          queueMicrotask(() =>
            cb(
              Buffer.isBuffer(body)
                ? body
                : Buffer.from(String(body), 'utf8'),
            ),
          );
        }
        if (event === 'end') queueMicrotask(() => cb());
        return req;
      },
    };

    let statusCode = 200;
    const resHeaders = new Headers();
    for (const [key, value] of Object.entries(DEFAULT_HEADERS)) {
      resHeaders.set(key, value);
    }

    let streamController: ReadableStreamDefaultController | null = null;
    let streamResponse: Response | null = null;
    const chunks: Uint8Array[] = [];
    let ended = false;
    let resolveDone!: (res: Response) => void;
    const done = new Promise<Response>((resolve) => {
      resolveDone = resolve;
    });

    const encoder = new TextEncoder();
    const toBytes = (chunk: any): Uint8Array =>
      typeof chunk === 'string'
        ? encoder.encode(chunk)
        : chunk instanceof Uint8Array
          ? chunk
          : new Uint8Array(chunk);

    const finish = (finalChunk?: any) => {
      if (ended) return;
      ended = true;
      if (streamController) {
        if (finalChunk !== undefined) {
          streamController.enqueue(toBytes(finalChunk));
        }
        streamController.close();
        return; // streamResponse already resolved
      }
      if (finalChunk !== undefined) chunks.push(toBytes(finalChunk));
      const total = chunks.reduce((n, c) => n + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      resolveDone(
        new Response(total > 0 ? merged : null, {
          status: statusCode,
          headers: resHeaders,
        }),
      );
    };

    const res: any = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      setHeader(name: string, value: string | string[]) {
        resHeaders.set(name, Array.isArray(value) ? value.join(', ') : value);
        return res;
      },
      getHeader(name: string) {
        return resHeaders.get(name) ?? undefined;
      },
      writeHead(code: number, hdrs?: Record<string, string>) {
        statusCode = code;
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) resHeaders.set(k, v);
        }
        return res;
      },
      write(chunk: any) {
        if (!streamController && !ended) {
          const stream = new ReadableStream({
            start(controller) {
              streamController = controller;
            },
          });
          streamResponse = new Response(stream, {
            status: statusCode,
            headers: resHeaders,
          });
          resolveDone(streamResponse);
        }
        streamController?.enqueue(toBytes(chunk));
        return true;
      },
      json(payload: unknown) {
        if (!resHeaders.has('Content-Type')) {
          resHeaders.set('Content-Type', 'application/json; charset=utf-8');
        }
        finish(JSON.stringify(payload));
        return res;
      },
      send(payload: any) {
        if (payload !== null && typeof payload === 'object' && !Buffer.isBuffer(payload)) {
          return res.json(payload);
        }
        finish(payload);
        return res;
      },
      end(chunk?: any) {
        finish(chunk);
        return res;
      },
    };

    try {
      const result = handler(req, res);
      if (result && typeof (result as any).then === 'function') {
        await result;
      }
      if (!ended && !streamController) finish();
      else if (!ended && streamController) finish();
    } catch (err) {
      if (!ended && !streamController) {
        statusCode = 500;
        resHeaders.set('Content-Type', 'application/json; charset=utf-8');
        finish(JSON.stringify({ ok: false, error: 'Internal server error.' }));
      } else if (streamController) {
        try {
          (streamController as any).error(err);
        } catch {
          // already closed
        }
      }
    }

    return done;
  };
}
