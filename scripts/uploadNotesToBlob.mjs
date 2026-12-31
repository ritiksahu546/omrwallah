// CTET Paper 1 Notes ko private Vercel Blob me upload karta hai.
// Token sirf environment se aata hai (upload-notes.ps1 clipboard se set
// karta hai) — kabhi print/log nahi hota.
// Chalana: pehle Vercel dashboard se BLOB_READ_WRITE_TOKEN copy karo,
// fir PowerShell me haath se type karo: .\upload-notes.ps1
import { put, head } from '@vercel/blob';
import fs from 'node:fs';
import path from 'node:path';

const token = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
if (!token) {
  console.error('Token nahi mila. Pehle Vercel se BLOB_READ_WRITE_TOKEN copy karke fir chalao.');
  process.exit(1);
}

const dir = process.argv[2] || path.join(process.cwd(), 'notes-upload');
const files = [
  ['CTET-Paper1-Notes-Hindi-OMRWallah.pdf', 'paid-products/handwritten-notes/ctet-paper-1-hindi.pdf'],
  ['CTET-Paper1-Notes-English-OMRWallah.pdf', 'paid-products/handwritten-notes/ctet-paper-1-english.pdf'],
];

for (const [name, pathname] of files) {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) {
    console.error(`File nahi mili: ${file}`);
    process.exit(1);
  }
  const size = fs.statSync(file).size;
  console.log(`Upload ho raha hai: ${name} (${Math.round(size / 1024 / 1024)} MB) ...`);
  await put(pathname, fs.createReadStream(file), {
    access: 'private',
    token,
    contentType: 'application/pdf',
    addRandomSuffix: false,
    allowOverwrite: true,
    multipart: true,
  });
  const meta = await head(pathname, { token });
  console.log(`OK: ${pathname} — ${meta.size} bytes private storage me hai.`);
}
console.log('Dono notes upload ho gaye. Ab website par payment live chalega.');
