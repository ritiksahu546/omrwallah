-- ============================================================================
-- CTET 6 papers: galat source_note + title_en mojibake fix
-- ============================================================================
-- RITIK: ye file Pax ne sirf banayi hai, chalayi NAHI hai.
-- Chalane se pehle:
--   1. Supabase dashboard se backup lo.
--   2. Neeche wala pre-check SELECT pehle chalao aur confirm karo ki
--      exactly ye 6 slugs aate hain aur unka source_note abhi galat
--      "CTET July 2024 Paper 1 Set A" jaisa dikh raha hai.
--   3. Fir UPDATE chalao. Sirf in 6 slugs ki rows badlengi, aur koi nahi.
-- File idempotent hai: dobara chalane par wahi sahi values dobara likhengi.
--
-- Pre-check (pehle alag se chalao):
--   select slug, title_en, source_note from public.papers
--    where slug in (
--      'ctet-paper-1-august-2023-set-a',
--      'ctet-paper-2-august-2023-set-e-mathematics-and-science',
--      'ctet-paper-2-august-2023-set-e-social-science',
--      'ctet-paper-1-january-2024-set-i',
--      'ctet-paper-2-january-2024-set-m-mathematics-and-science',
--      'ctet-paper-2-january-2024-set-m-social-science'
--    )
--    order by slug;
-- ============================================================================

begin;

update public.papers as p
set
  source_note = v.source_note,
  -- Mojibake safai (UTF-8 punctuation cp1252 me mis-decode):
  --   â€” -> — (em dash), â€“ -> – (en dash), â€™ -> ' (apostrophe)
  -- catalog.ts ke repairMojibakeTitle wala hi pattern.
  title_en = replace(
               replace(
                 replace(p.title_en, E'\u00e2\u20ac\u201d', E'\u2014'),
                 E'\u00e2\u20ac\u201c', E'\u2013'),
               E'\u00e2\u20ac\u2122', ''''),
  updated_at = now()
from (values
  ('ctet-paper-1-august-2023-set-a',
   'CTET August 2023 Paper 1 Set A — official question paper'),
  ('ctet-paper-2-august-2023-set-e-mathematics-and-science',
   'CTET August 2023 Paper 2 Set E (Mathematics & Science) — official question paper'),
  ('ctet-paper-2-august-2023-set-e-social-science',
   'CTET August 2023 Paper 2 Set E (Social Science) — official question paper'),
  ('ctet-paper-1-january-2024-set-i',
   'CTET January 2024 Paper 1 Set I — official question paper'),
  ('ctet-paper-2-january-2024-set-m-mathematics-and-science',
   'CTET January 2024 Paper 2 Set M (Mathematics & Science) — official question paper'),
  ('ctet-paper-2-january-2024-set-m-social-science',
   'CTET January 2024 Paper 2 Set M (Social Science) — official question paper')
) as v(slug, source_note)
where p.slug = v.slug;

commit;

-- Chalane ke baad verify: 6 rows, sahi source_note, title me â€” nahi.
--   select slug, title_en, source_note from public.papers
--    where slug like 'ctet-paper-%-2023-%' or slug like 'ctet-paper-%-2024-%'
--    order by slug;
