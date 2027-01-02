import crypto from 'node:crypto';

// Play closed-test tester allowlist — SERVER ONLY.
// Tester emails plain text me kahin nahi hain: sirf SHA-256 hash (normalized
// lowercase email ke) rakhe hain, aur ye module sirf api/ handlers import
// karte hain — client bundle me kabhi nahi jata. Tester ko login ke baad
// All Govt Pass + CTET Notes entitlement milta hai, bina koi fake
// payment/order record banaye. Closed test khatm ho to ye file + iske
// call-site hata do, access apne aap band ho jayega.
const PLAY_TESTER_EMAIL_HASHES = new Set<string>([
  '30bdf7da1e82e5208a923dc2bb63bc470682e3208daf2679ae6a1aa06ff958fb',
  '188b57ed6dc4b12daad55d7b5a2249c27e519dc7a2af0be8bf6a1028bbdeedce',
  'a7f3529792da5890ffa2cd4ff1f605b07476676b36de773505ace1bc7c2fe075',
  'e5292985bbb778e636b6975d52561e7f66f14075f0099f539485bd4aef92484d',
  '49cc6597cf133ca2404fce2d682987fc2a242b776bf02d76261b1163d416040a',
  '1c9eb50379c4ff83201d91e55e68eda99d035c24e55b6d80c2ab650760cd09e3',
  '54f048d6fc4580239e1c96180c2afb9e65b8a91227d79ba1172485b1388b4765',
  '3de59cdc4282fb9620af6d94bb8796970b7bd1cde94584d60fe6f5472b694baf',
  '817a09f4353501a60d091bedc042a5c9b755fe6d3e5ba15c209374ee7daa465f',
  '0ef4747e995f43c213baa0c7b6141fcba5eb0013f808093a5cb89e958c55f5ca',
  '1f156cf841a800abc201005db6ec6ff7147df56c4f87e340c6440777dd08d893',
  '9b2dc0f3cd8d86ea5b8e25d8f380a8629080e40ececee66e7f47fb640200d7e9',
  'c44d344c456eb358e181909491ceb47ec1cd62908885a4691dada736ee7288bd',
  '7ca443ac199af447f9b76663aef4f687f98d67a626eae4bfdcf2727af2290bdd',
  'fca0b719d76956f089a08a88ccab1cf365620bd56388aaf4eda89528d0ae187c',
  '0c7ac80d5069ce626f91f882cbdbbe43837d2c478f4e67da0638c3ef796c9c2a',
  'c9fecad4e05867e5f427b732d6d645bad651de29bf3977fd77932719ba9b03ad',
  'fe0691f1439ecae23eaa294f88d9f397d80d3f8622d3dc45caf1c16387792d4a',
  'ec3c72029c005f1250f12e4751d2b09a8d75886b46304b98559a1dbd4a4b128d',
  '0b7d338e1455eb2017d2f76927e1cfbca28def5074a7c6e9affafd80a867105f',
  '47558c5d9f57d6db692b02069aa3c52facb3845c600f705deaf894c46b5b3bce',
  '663ef768a239d875763ab9b8741c92ff616634b7a2727661c3508e009326f3b2',
]);

export function normalizeTesterEmail(email: unknown): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function hashTesterEmail(email: unknown): string {
  const normalized = normalizeTesterEmail(email);
  if (!normalized) return '';
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

/**
 * Sirf server-verified login email par call karo (Supabase/Firebase token se
 * aaya email) — client ke bheje hue email par kabhi nahi.
 */
export function isPlayTesterEmail(email: unknown): boolean {
  const hash = hashTesterEmail(email);
  return hash !== '' && PLAY_TESTER_EMAIL_HASHES.has(hash);
}

export const PLAY_TESTER_COUNT = PLAY_TESTER_EMAIL_HASHES.size;
