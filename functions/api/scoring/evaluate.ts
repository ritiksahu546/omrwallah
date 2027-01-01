// Cloudflare Pages Function route. Existing Vercel handler in /api is
// reused unchanged through functions/_adapter.ts. See cloudflare/MIGRATION.md.
import handler from '../../../api/scoring/evaluate.js';
import { adapt } from '../../_adapter.js';

export const onRequest = adapt(handler);
