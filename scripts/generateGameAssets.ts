import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'images', 'games');
const SRC_ASSETS = path.join(ROOT, 'src', 'assets', 'images');

fs.mkdirSync(OUT_DIR, { recursive: true });

function findGenerated(prefix: string): string | null {
  if (!fs.existsSync(SRC_ASSETS)) return null;
  const files = fs
    .readdirSync(SRC_ASSETS)
    .filter((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort()
    .reverse();
  return files[0] ? path.join(SRC_ASSETS, files[0]) : null;
}

async function svgToWebp(filename: string, svg: string, width = 480, height = 360) {
  const outPath = path.join(OUT_DIR, filename);
  await sharp(Buffer.from(svg), { density: 144 })
    .resize(width, height, { fit: 'cover' })
    .webp({ quality: 82 })
    .toFile(outPath);
  return outPath;
}

const KIDS_SVGS: Record<string, string> = {
  'kids-addition.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E0F2FE"/><stop offset="100%" stop-color="#FEF9C3"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <circle cx="90" cy="70" r="46" fill="#FFFFFF" fill-opacity="0.5"/>
    <circle cx="400" cy="295" r="64" fill="#FFFFFF" fill-opacity="0.4"/>
    <rect x="46" y="102" width="146" height="156" rx="28" fill="#FFFFFF" stroke="#BAE6FD" stroke-width="4"/>
    <circle cx="94" cy="156" r="24" fill="#EF4444"/><ellipse cx="101" cy="128" rx="9" ry="5" fill="#22C55E" transform="rotate(-25 101 128)"/>
    <circle cx="148" cy="156" r="24" fill="#EF4444"/><ellipse cx="155" cy="128" rx="9" ry="5" fill="#22C55E" transform="rotate(-25 155 128)"/>
    <circle cx="121" cy="210" r="24" fill="#EF4444"/><ellipse cx="128" cy="182" rx="9" ry="5" fill="#22C55E" transform="rotate(-25 128 182)"/>
    <circle cx="240" cy="180" r="34" fill="#0284C7"/>
    <rect x="223" y="173" width="34" height="14" rx="7" fill="#FFFFFF"/>
    <rect x="233" y="163" width="14" height="34" rx="7" fill="#FFFFFF"/>
    <rect x="288" y="102" width="146" height="156" rx="28" fill="#FFFFFF" stroke="#FDE68A" stroke-width="4"/>
    <circle cx="336" cy="180" r="24" fill="#F59E0B"/><circle cx="336" cy="180" r="11" fill="#FEF3C7"/>
    <circle cx="388" cy="180" r="24" fill="#F59E0B"/><circle cx="388" cy="180" r="11" fill="#FEF3C7"/>
    <text x="119" y="295" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="800" fill="#0369A1">3</text>
    <text x="361" y="295" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="800" fill="#B45309">2</text>
  </svg>`,

  'kids-subtraction.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFE4E6"/><stop offset="100%" stop-color="#FFF7ED"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="52" y="88" width="376" height="184" rx="32" fill="#FFFFFF" stroke="#FECDD3" stroke-width="4"/>
    <g transform="translate(106 150)"><polygon points="0,-28 8,-9 28,-9 12,4 18,24 0,12 -18,24 -12,4 -28,-9 -8,-9" fill="#F59E0B" stroke="#D97706" stroke-width="2.5"/></g>
    <g transform="translate(174 150)"><polygon points="0,-28 8,-9 28,-9 12,4 18,24 0,12 -18,24 -12,4 -28,-9 -8,-9" fill="#F59E0B" stroke="#D97706" stroke-width="2.5"/></g>
    <g transform="translate(242 150)"><polygon points="0,-28 8,-9 28,-9 12,4 18,24 0,12 -18,24 -12,4 -28,-9 -8,-9" fill="#F59E0B" stroke="#D97706" stroke-width="2.5"/></g>
    <g transform="translate(310 150)" opacity="0.32"><polygon points="0,-28 8,-9 28,-9 12,4 18,24 0,12 -18,24 -12,4 -28,-9 -8,-9" fill="#CBD5E1" stroke="#64748B" stroke-width="2" stroke-dasharray="5 3"/></g>
    <g transform="translate(378 150)" opacity="0.32"><polygon points="0,-28 8,-9 28,-9 12,4 18,24 0,12 -18,24 -12,4 -28,-9 -8,-9" fill="#CBD5E1" stroke="#64748B" stroke-width="2" stroke-dasharray="5 3"/></g>
    <rect x="148" y="210" width="184" height="38" rx="19" fill="#F43F5E"/>
    <text x="240" y="236" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="800" fill="#FFFFFF">5 − 2 = ?</text>
    <line x1="286" y1="126" x2="334" y2="174" stroke="#E11D48" stroke-width="5" stroke-linecap="round"/>
    <line x1="354" y1="126" x2="402" y2="174" stroke="#E11D48" stroke-width="5" stroke-linecap="round"/>
  </svg>`,

  'kids-multiplication.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#DCFCE7"/><stop offset="100%" stop-color="#E0F2FE"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <g>
      <rect x="50" y="72" width="114" height="196" rx="22" fill="#FFFFFF" stroke="#86EFAC" stroke-width="4"/>
      <circle cx="107" cy="112" r="18" fill="#10B981"/><circle cx="107" cy="166" r="18" fill="#10B981"/><circle cx="107" cy="220" r="18" fill="#10B981"/>
      <rect x="183" y="72" width="114" height="196" rx="22" fill="#FFFFFF" stroke="#7DD3FC" stroke-width="4"/>
      <circle cx="240" cy="112" r="18" fill="#0EA5E9"/><circle cx="240" cy="166" r="18" fill="#0EA5E9"/><circle cx="240" cy="220" r="18" fill="#0EA5E9"/>
      <rect x="316" y="72" width="114" height="196" rx="22" fill="#FFFFFF" stroke="#FCD34D" stroke-width="4"/>
      <circle cx="373" cy="112" r="18" fill="#F59E0B"/><circle cx="373" cy="166" r="18" fill="#F59E0B"/><circle cx="373" cy="220" r="18" fill="#F59E0B"/>
    </g>
    <rect x="155" y="286" width="170" height="44" rx="22" fill="#059669"/>
    <text x="240" y="315" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">3 × 3 = 9</text>
  </svg>`,

  'kids-division.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF3C7"/><stop offset="100%" stop-color="#ECFDF5"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <circle cx="110" cy="176" r="68" fill="#FFFFFF" stroke="#FBBF24" stroke-width="5"/>
    <circle cx="88" cy="158" r="18" fill="#FB7185"/><circle cx="132" cy="158" r="18" fill="#FB7185"/><circle cx="110" cy="198" r="18" fill="#FB7185"/>
    <circle cx="240" cy="176" r="68" fill="#FFFFFF" stroke="#34D399" stroke-width="5"/>
    <circle cx="218" cy="158" r="18" fill="#38BDF8"/><circle cx="262" cy="158" r="18" fill="#38BDF8"/><circle cx="240" cy="198" r="18" fill="#38BDF8"/>
    <circle cx="370" cy="176" r="68" fill="#FFFFFF" stroke="#A78BFA" stroke-width="5"/>
    <circle cx="348" cy="158" r="18" fill="#F59E0B"/><circle cx="392" cy="158" r="18" fill="#F59E0B"/><circle cx="370" cy="198" r="18" fill="#F59E0B"/>
    <rect x="148" y="274" width="184" height="44" rx="22" fill="#0F766E"/>
    <text x="240" y="303" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">9 ÷ 3 = 3</text>
    <text x="240" y="64" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="800" fill="#92400E">Equal Sharing</text>
  </svg>`,

  'kids-number-match.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#EDE9FE"/><stop offset="100%" stop-color="#E0F2FE"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="58" y="66" width="144" height="96" rx="22" fill="#6366F1"/>
    <text x="130" y="130" text-anchor="middle" font-family="sans-serif" font-size="56" font-weight="800" fill="#FFFFFF">4</text>
    <rect x="278" y="66" width="144" height="96" rx="22" fill="#FFFFFF" stroke="#818CF8" stroke-width="4"/>
    <circle cx="322" cy="96" r="12" fill="#6366F1"/><circle cx="378" cy="96" r="12" fill="#6366F1"/>
    <circle cx="322" cy="132" r="12" fill="#6366F1"/><circle cx="378" cy="132" r="12" fill="#6366F1"/>
    <path d="M202 114 L278 114" stroke="#4F46E5" stroke-width="6" stroke-dasharray="10 8" stroke-linecap="round"/>
    <rect x="58" y="198" width="144" height="96" rx="22" fill="#0EA5E9"/>
    <text x="130" y="262" text-anchor="middle" font-family="sans-serif" font-size="56" font-weight="800" fill="#FFFFFF">3</text>
    <rect x="278" y="198" width="144" height="96" rx="22" fill="#FFFFFF" stroke="#38BDF8" stroke-width="4"/>
    <text x="350" y="258" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="800" fill="#0369A1">Three</text>
    <path d="M202 246 L278 246" stroke="#0284C7" stroke-width="6" stroke-dasharray="10 8" stroke-linecap="round"/>
  </svg>`,

  'kids-alphabet-match.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#DBEAFE"/><stop offset="100%" stop-color="#FCE7F3"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="58" y="92" width="132" height="148" rx="26" fill="#2563EB" transform="rotate(-6 124 166)"/>
    <text x="124" y="194" text-anchor="middle" font-family="sans-serif" font-size="88" font-weight="800" fill="#FFFFFF" transform="rotate(-6 124 166)">A</text>
    <rect x="290" y="98" width="132" height="148" rx="26" fill="#FFFFFF" stroke="#F472B6" stroke-width="6" transform="rotate(6 356 172)"/>
    <text x="356" y="196" text-anchor="middle" font-family="sans-serif" font-size="88" font-weight="800" fill="#DB2777" transform="rotate(6 356 172)">a</text>
    <path d="M196 170 L284 170" stroke="#F59E0B" stroke-width="8" stroke-linecap="round"/>
    <circle cx="240" cy="170" r="22" fill="#F59E0B"/>
    <text x="240" y="178" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="900" fill="#FFFFFF">↔</text>
    <rect x="126" y="276" width="228" height="44" rx="22" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="3"/>
    <text x="240" y="305" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="800" fill="#1E3A8A">B ↔ b · C ↔ c</text>
  </svg>`,

  'kids-shapes.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FEF9C3"/><stop offset="100%" stop-color="#E0F2FE"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <circle cx="118" cy="128" r="56" fill="#EF4444"/>
    <rect x="206" y="72" width="108" height="108" rx="18" fill="#2563EB"/>
    <polygon points="392,72 446,180 338,180" fill="#10B981"/>
    <polygon points="154,218 206,272 154,326 102,272" fill="#8B5CF6"/>
    <polygon points="320,210 338,248 380,254 350,282 358,324 320,304 282,324 290,282 260,254 302,248" fill="#F59E0B"/>
  </svg>`,

  'kids-colours.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#F1F5F9"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="52" y="66" width="112" height="112" rx="28" fill="#EF4444"/>
    <rect x="184" y="66" width="112" height="112" rx="28" fill="#F59E0B"/>
    <rect x="316" y="66" width="112" height="112" rx="28" fill="#10B981"/>
    <rect x="52" y="198" width="112" height="112" rx="28" fill="#2563EB"/>
    <rect x="184" y="198" width="112" height="112" rx="28" fill="#8B5CF6"/>
    <rect x="316" y="198" width="112" height="112" rx="28" fill="#EC4899"/>
    <circle cx="108" cy="122" r="24" fill="#FFFFFF" fill-opacity="0.3"/>
    <polygon points="240,94 268,144 212,144" fill="#FFFFFF" fill-opacity="0.35"/>
    <rect x="348" y="98" width="48" height="48" rx="10" fill="#FFFFFF" fill-opacity="0.32"/>
    <polygon points="108,226 136,254 108,282 80,254" fill="#FFFFFF" fill-opacity="0.32"/>
    <circle cx="240" cy="254" r="26" fill="none" stroke="#FFFFFF" stroke-opacity="0.5" stroke-width="8"/>
    <polygon points="372,226 382,246 404,248 388,262 392,284 372,272 352,284 356,262 340,248 362,246" fill="#FFFFFF" fill-opacity="0.4"/>
  </svg>`,

  'kids-memory.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E0E7FF"/><stop offset="100%" stop-color="#FCE7F3"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="64" y="64" width="102" height="114" rx="20" fill="#0EA5E9"/>
    <text x="115" y="138" text-anchor="middle" font-family="sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">?</text>
    <rect x="189" y="64" width="102" height="114" rx="20" fill="#FFFFFF" stroke="#F59E0B" stroke-width="5"/>
    <polygon points="240,86 252,110 278,113 259,130 264,156 240,143 216,156 221,130 202,113 228,110" fill="#F59E0B"/>
    <rect x="314" y="64" width="102" height="114" rx="20" fill="#8B5CF6"/>
    <text x="365" y="138" text-anchor="middle" font-family="sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">?</text>
    <rect x="64" y="196" width="102" height="114" rx="20" fill="#FFFFFF" stroke="#F59E0B" stroke-width="5"/>
    <polygon points="115,218 127,242 153,245 134,262 139,288 115,275 91,288 96,262 77,245 103,242" fill="#F59E0B"/>
    <rect x="189" y="196" width="102" height="114" rx="20" fill="#10B981"/>
    <text x="240" y="270" text-anchor="middle" font-family="sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">?</text>
    <rect x="314" y="196" width="102" height="114" rx="20" fill="#F43F5E"/>
    <text x="365" y="270" text-anchor="middle" font-family="sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">?</text>
  </svg>`,

  'kids-counting.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#DCFCE7"/><stop offset="100%" stop-color="#FEF9C3"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="52" y="64" width="376" height="232" rx="30" fill="#FFFFFF" stroke="#BBF7D0" stroke-width="5"/>
    <circle cx="118" cy="136" r="28" fill="#F97316"/>
    <circle cx="198" cy="136" r="28" fill="#F97316"/>
    <circle cx="278" cy="136" r="28" fill="#F97316"/>
    <circle cx="358" cy="136" r="28" fill="#F97316"/>
    <circle cx="158" cy="222" r="28" fill="#10B981"/>
    <circle cx="238" cy="222" r="28" fill="#10B981"/>
    <circle cx="318" cy="222" r="28" fill="#10B981"/>
    <text x="118" y="145" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">1</text>
    <text x="198" y="145" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">2</text>
    <text x="278" y="145" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">3</text>
    <text x="358" y="145" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">4</text>
    <text x="158" y="231" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">5</text>
    <text x="238" y="231" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">6</text>
    <text x="318" y="231" text-anchor="middle" font-family="sans-serif" font-size="24" font-weight="800" fill="#FFFFFF">7</text>
  </svg>`,

  'kids-missing-number.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E0F2FE"/><stop offset="100%" stop-color="#EDE9FE"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <path d="M60 220 Q150 110 240 200 T420 140" fill="none" stroke="#93C5FD" stroke-width="6" stroke-dasharray="10 8"/>
    <circle cx="80" cy="200" r="40" fill="#2563EB"/>
    <text x="80" y="214" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="800" fill="#FFFFFF">2</text>
    <circle cx="186" cy="158" r="40" fill="#0EA5E9"/>
    <text x="186" y="172" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="800" fill="#FFFFFF">4</text>
    <circle cx="294" cy="198" r="42" fill="#FFFFFF" stroke="#F59E0B" stroke-width="6" stroke-dasharray="8 6"/>
    <text x="294" y="213" text-anchor="middle" font-family="sans-serif" font-size="42" font-weight="900" fill="#D97706">?</text>
    <circle cx="400" cy="148" r="40" fill="#6366F1"/>
    <text x="400" y="162" text-anchor="middle" font-family="sans-serif" font-size="38" font-weight="800" fill="#FFFFFF">8</text>
    <rect x="148" y="274" width="184" height="44" rx="22" fill="#FFFFFF" stroke="#C7D2FE" stroke-width="3"/>
    <text x="240" y="303" text-anchor="middle" font-family="sans-serif" font-size="21" font-weight="800" fill="#3730A3">Step Rule: +2</text>
  </svg>`,

  'kids-spelling.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FCE7F3"/><stop offset="100%" stop-color="#FEF3C7"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <circle cx="240" cy="116" r="52" fill="#FDE047" stroke="#F59E0B" stroke-width="5"/>
    <circle cx="222" cy="108" r="6" fill="#78350F"/><circle cx="258" cy="108" r="6" fill="#78350F"/>
    <path d="M220 126 Q240 144 260 126" fill="none" stroke="#78350F" stroke-width="5" stroke-linecap="round"/>
    <rect x="92" y="206" width="84" height="92" rx="18" fill="#2563EB"/>
    <text x="134" y="268" text-anchor="middle" font-family="sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">S</text>
    <rect x="198" y="206" width="84" height="92" rx="18" fill="#FFFFFF" stroke="#EC4899" stroke-width="5" stroke-dasharray="9 6"/>
    <text x="240" y="268" text-anchor="middle" font-family="sans-serif" font-size="48" font-weight="800" fill="#DB2777">?</text>
    <rect x="304" y="206" width="84" height="92" rx="18" fill="#10B981"/>
    <text x="346" y="268" text-anchor="middle" font-family="sans-serif" font-size="52" font-weight="800" fill="#FFFFFF">N</text>
  </svg>`,
};

const BRAIN_SVGS: Record<string, string> = {
  'brain-number-series.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#EEF2FF"/><stop offset="100%" stop-color="#F8FAFC"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="38" y="136" width="82" height="86" rx="16" fill="#FFFFFF" stroke="#C7D2FE" stroke-width="3"/>
    <text x="79" y="191" text-anchor="middle" font-family="monospace" font-size="36" font-weight="700" fill="#1E1B4B">2</text>
    <rect x="142" y="136" width="82" height="86" rx="16" fill="#FFFFFF" stroke="#C7D2FE" stroke-width="3"/>
    <text x="183" y="191" text-anchor="middle" font-family="monospace" font-size="36" font-weight="700" fill="#1E1B4B">6</text>
    <rect x="246" y="136" width="82" height="86" rx="16" fill="#FFFFFF" stroke="#C7D2FE" stroke-width="3"/>
    <text x="287" y="191" text-anchor="middle" font-family="monospace" font-size="36" font-weight="700" fill="#1E1B4B">12</text>
    <rect x="350" y="136" width="90" height="86" rx="16" fill="#4338CA"/>
    <text x="395" y="193" text-anchor="middle" font-family="monospace" font-size="40" font-weight="800" fill="#FFFFFF">?</text>
    <path d="M79 124 Q131 74 183 124" fill="none" stroke="#6366F1" stroke-width="3.5"/>
    <path d="M183 124 Q235 74 287 124" fill="none" stroke="#6366F1" stroke-width="3.5"/>
    <path d="M287 124 Q341 74 395 124" fill="none" stroke="#4338CA" stroke-width="3.5" stroke-dasharray="6 4"/>
    <text x="131" y="90" text-anchor="middle" font-family="monospace" font-size="18" font-weight="700" fill="#4F46E5">+4</text>
    <text x="235" y="90" text-anchor="middle" font-family="monospace" font-size="18" font-weight="700" fill="#4F46E5">+6</text>
    <text x="341" y="90" text-anchor="middle" font-family="monospace" font-size="18" font-weight="700" fill="#4338CA">+8</text>
  </svg>`,

  'brain-mental-maths.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F1F5F9"/><stop offset="100%" stop-color="#EDE9FE"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="64" y="64" width="166" height="106" rx="20" fill="#312E81"/>
    <text x="147" y="138" text-anchor="middle" font-family="sans-serif" font-size="56" font-weight="800" fill="#FFFFFF">+</text>
    <rect x="250" y="64" width="166" height="106" rx="20" fill="#FFFFFF" stroke="#C7D2FE" stroke-width="3"/>
    <text x="333" y="136" text-anchor="middle" font-family="sans-serif" font-size="56" font-weight="800" fill="#4338CA">×</text>
    <rect x="64" y="190" width="166" height="106" rx="20" fill="#FFFFFF" stroke="#C7D2FE" stroke-width="3"/>
    <text x="147" y="262" text-anchor="middle" font-family="sans-serif" font-size="56" font-weight="800" fill="#0369A1">÷</text>
    <rect x="250" y="190" width="166" height="106" rx="20" fill="#4F46E5"/>
    <text x="333" y="262" text-anchor="middle" font-family="monospace" font-size="40" font-weight="800" fill="#FFFFFF">42</text>
  </svg>`,

  'brain-logical-reasoning.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#E0E7FF"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <circle cx="195" cy="180" r="88" fill="#6366F1" fill-opacity="0.18" stroke="#4F46E5" stroke-width="4"/>
    <circle cx="285" cy="180" r="88" fill="#0EA5E9" fill-opacity="0.18" stroke="#0284C7" stroke-width="4"/>
    <circle cx="240" cy="180" r="30" fill="#312E81"/>
    <path d="M226 180 L236 190 L256 168" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="150" y="186" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" fill="#312E81">A</text>
    <text x="330" y="186" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" fill="#0C4A6E">B</text>
    <text x="240" y="54" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" fill="#1E293B">A → B ⇒ Deduce</text>
  </svg>`,

  'brain-word-scramble.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#EDE9FE"/><stop offset="100%" stop-color="#F8FAFC"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="46" y="122" width="76" height="86" rx="14" fill="#FFFFFF" stroke="#A5B4FC" stroke-width="3" transform="rotate(-8 84 165)"/>
    <text x="84" y="182" text-anchor="middle" font-family="sans-serif" font-size="42" font-weight="800" fill="#312E81" transform="rotate(-8 84 165)">R</text>
    <rect x="140" y="114" width="76" height="86" rx="14" fill="#4338CA" transform="rotate(6 178 157)"/>
    <text x="178" y="174" text-anchor="middle" font-family="sans-serif" font-size="42" font-weight="800" fill="#FFFFFF" transform="rotate(6 178 157)">A</text>
    <rect x="234" y="130" width="76" height="86" rx="14" fill="#FFFFFF" stroke="#818CF8" stroke-width="3" transform="rotate(-5 272 173)"/>
    <text x="272" y="190" text-anchor="middle" font-family="sans-serif" font-size="42" font-weight="800" fill="#312E81" transform="rotate(-5 272 173)">T</text>
    <rect x="328" y="114" width="76" height="86" rx="14" fill="#6366F1" transform="rotate(8 366 157)"/>
    <text x="366" y="174" text-anchor="middle" font-family="sans-serif" font-size="42" font-weight="800" fill="#FFFFFF" transform="rotate(8 366 157)">S</text>
    <rect x="130" y="254" width="220" height="40" rx="12" fill="#E0E7FF"/>
    <text x="240" y="281" text-anchor="middle" font-family="monospace" font-size="20" font-weight="700" fill="#312E81">S · T · A · R</text>
  </svg>`,

  'brain-pattern-recognition.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#EEF2FF"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <g transform="translate(88 104)"><rect x="0" y="0" width="84" height="84" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/><circle cx="42" cy="42" r="22" fill="#4338CA"/></g>
    <g transform="translate(198 104)"><rect x="0" y="0" width="84" height="84" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/><polygon points="42,18 68,64 16,64" fill="#0284C7"/></g>
    <g transform="translate(308 104)"><rect x="0" y="0" width="84" height="84" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/><rect x="20" y="20" width="44" height="44" rx="8" fill="#6366F1"/></g>
    <g transform="translate(88 206)"><rect x="0" y="0" width="84" height="84" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/><polygon points="42,18 68,64 16,64" fill="#0284C7"/></g>
    <g transform="translate(198 206)"><rect x="0" y="0" width="84" height="84" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/><rect x="20" y="20" width="44" height="44" rx="8" fill="#6366F1"/></g>
    <g transform="translate(308 206)"><rect x="0" y="0" width="84" height="84" rx="16" fill="#312E81" stroke="#4338CA" stroke-width="3"/><text x="42" y="56" text-anchor="middle" font-family="sans-serif" font-size="40" font-weight="800" fill="#FFFFFF">?</text></g>
  </svg>`,

  'brain-sliding-puzzle.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#EEF2FF"/><stop offset="100%" stop-color="#E2E8F0"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="114" y="48" width="252" height="252" rx="22" fill="#1E1B4B"/>
    <g font-family="monospace" font-size="30" font-weight="700" text-anchor="middle">
      <rect x="128" y="62" width="68" height="68" rx="10" fill="#FFFFFF"/><text x="162" y="106" fill="#1E1B4B">1</text>
      <rect x="206" y="62" width="68" height="68" rx="10" fill="#FFFFFF"/><text x="240" y="106" fill="#1E1B4B">2</text>
      <rect x="284" y="62" width="68" height="68" rx="10" fill="#6366F1"/><text x="318" y="106" fill="#FFFFFF">3</text>
      <rect x="128" y="140" width="68" height="68" rx="10" fill="#FFFFFF"/><text x="162" y="184" fill="#1E1B4B">4</text>
      <rect x="206" y="140" width="68" height="68" rx="10" fill="#4338CA"/><text x="240" y="184" fill="#FFFFFF">5</text>
      <rect x="284" y="140" width="68" height="68" rx="10" fill="#FFFFFF"/><text x="318" y="184" fill="#1E1B4B">6</text>
      <rect x="128" y="218" width="68" height="68" rx="10" fill="#FFFFFF"/><text x="162" y="262" fill="#1E1B4B">7</text>
      <rect x="206" y="218" width="68" height="68" rx="10" fill="#E0E7FF"/><text x="240" y="262" fill="#312E81">8</text>
      <rect x="284" y="218" width="68" height="68" rx="10" fill="#312E81" stroke="#6366F1" stroke-width="2" stroke-dasharray="5 4"/>
    </g>
  </svg>`,

  'brain-odd-one-out.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#EDE9FE"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <rect x="74" y="64" width="144" height="106" rx="20" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
    <circle cx="146" cy="117" r="28" fill="#64748B"/>
    <rect x="262" y="64" width="144" height="106" rx="20" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
    <circle cx="334" cy="117" r="28" fill="#64748B"/>
    <rect x="74" y="190" width="144" height="106" rx="20" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
    <circle cx="146" cy="243" r="28" fill="#64748B"/>
    <rect x="262" y="190" width="144" height="106" rx="20" fill="#EEF2FF" stroke="#4338CA" stroke-width="5"/>
    <polygon points="334,210 364,264 304,264" fill="#4338CA"/>
  </svg>`,

  'brain-quick-calc.webp': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E1B4B"/><stop offset="100%" stop-color="#312E81"/></linearGradient></defs>
    <rect width="480" height="360" fill="url(#bg)"/>
    <circle cx="240" cy="180" r="110" fill="none" stroke="#6366F1" stroke-opacity="0.35" stroke-width="14"/>
    <path d="M240 70 A110 110 0 1 1 135 215" fill="none" stroke="#818CF8" stroke-width="14" stroke-linecap="round"/>
    <text x="240" y="176" text-anchor="middle" font-family="monospace" font-size="48" font-weight="800" fill="#FFFFFF">60s</text>
    <text x="240" y="218" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="600" fill="#C7D2FE">14 + 28 = ?</text>
  </svg>`,
};

async function run() {
  const mascot = findGenerated('ow_mascot_owl');
  if (mascot) {
    await sharp(mascot)
      .resize(256, 256, { fit: 'cover' })
      .webp({ quality: 84 })
      .toFile(path.join(OUT_DIR, 'mascot-owl.webp'));
  }

  const kidsHero = findGenerated('kids_games_hero_banner');
  if (kidsHero) {
    await sharp(kidsHero)
      .resize(960, 540, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(path.join(OUT_DIR, 'kids-hero-banner.webp'));
  }

  const brainSudoku = findGenerated('brain_sudoku_cover');
  if (brainSudoku) {
    await sharp(brainSudoku)
      .resize(480, 360, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(path.join(OUT_DIR, 'brain-sudoku.webp'));
  }

  const brainMemory = findGenerated('brain_memory_cover');
  if (brainMemory) {
    await sharp(brainMemory)
      .resize(480, 360, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(path.join(OUT_DIR, 'brain-memory.webp'));
  }

  const kidsMath = findGenerated('kids_math_cover');
  if (kidsMath) {
    await sharp(kidsMath)
      .resize(480, 360, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(path.join(OUT_DIR, 'kids-math-cover.webp'));
  }

  const kidsWord = findGenerated('kids_word_cover');
  if (kidsWord) {
    await sharp(kidsWord)
      .resize(480, 360, { fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(path.join(OUT_DIR, 'kids-word-cover.webp'));
  }

  for (const [name, svg] of Object.entries(KIDS_SVGS)) {
    await svgToWebp(name, svg);
  }
  for (const [name, svg] of Object.entries(BRAIN_SVGS)) {
    await svgToWebp(name, svg);
  }

  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.webp')).sort();
  let totalBytes = 0;
  for (const f of files) {
    const size = fs.statSync(path.join(OUT_DIR, f)).size;
    totalBytes += size;
    console.log(`  ${f.padEnd(32)} ${(size / 1024).toFixed(1)} KB`);
  }
  console.log(`Total: ${files.length} WebP files, ${(totalBytes / 1024).toFixed(1)} KB`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
