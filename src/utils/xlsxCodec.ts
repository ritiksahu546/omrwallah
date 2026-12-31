import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const MAX_ARCHIVE_BYTES = 20 * 1024 * 1024; // 20 MB input limit
const MAX_XML_BYTES = 25 * 1024 * 1024; // 25 MB per XML entry guard against zip bombs
const MAX_ROWS = 25_000;
const MAX_TOTAL_XML_BYTES = 50 * 1024 * 1024; // kul decompressed XML cap (zip bomb rok)

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i) - 64; // 'A' => 1
    if (code < 1 || code > 26) return -1;
    idx = idx * 26 + code;
  }
  return idx - 1;
}

function indexToColLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/gi;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const body = siMatch[1];
    let combined = '';
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(body)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function resolveFirstSheetEntry(files: Record<string, Uint8Array>): string | null {
  const wbBytes = files['xl/workbook.xml'];
  const relsBytes = files['xl/_rels/workbook.xml.rels'];
  if (wbBytes && relsBytes && wbBytes.byteLength <= MAX_XML_BYTES && relsBytes.byteLength <= MAX_XML_BYTES) {
    const wbXml = strFromU8(wbBytes);
    const relsXml = strFromU8(relsBytes);
    const sheetMatch = wbXml.match(/<sheet\b[^>]*r:id="([^"]+)"/i);
    if (sheetMatch) {
      const rid = sheetMatch[1];
      const relRegex = /<Relationship\b[^>]*>/gi;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const tag = relMatch[0];
        const idM = tag.match(/\bId="([^"]+)"/i);
        const targetM = tag.match(/\bTarget="([^"]+)"/i);
        if (idM && idM[1] === rid && targetM) {
          const cleanTarget = targetM[1].replace(/^\/+/, '');
          const candidate = cleanTarget.startsWith('xl/') ? cleanTarget : `xl/${cleanTarget}`;
          if (files[candidate]) return candidate;
        }
      }
    }
  }
  if (files['xl/worksheets/sheet1.xml']) return 'xl/worksheets/sheet1.xml';
  const fallback = Object.keys(files).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
  return fallback || null;
}

function parseWorksheetXml(xml: string, sharedStrings: string[]): string[][] {
  const matrix: string[][] = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/gi;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    if (matrix.length >= MAX_ROWS) break;
    const rowBody = rowMatch[1];
    const rowValues: string[] = [];
    let autoCol = 0;

    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1] ?? cellMatch[3] ?? '';
      const body = cellMatch[2] ?? '';

      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : autoCol;
      if (colIdx < 0 || colIdx > 256) continue;
      autoCol = colIdx + 1;

      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const cellType = (typeMatch ? typeMatch[1] : '').toLowerCase();

      let value = '';
      if (cellType === 'inlinestr') {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(body)) !== null) {
          value += decodeXmlEntities(tMatch[1]);
        }
      } else {
        const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = Number(rawVal);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length
            ? sharedStrings[idx]
            : '';
        } else if (cellType === 'b') {
          value = rawVal === '1' ? 'true' : 'false';
        } else {
          value = rawVal;
        }
      }

      while (rowValues.length <= colIdx) rowValues.push('');
      rowValues[colIdx] = value;
    }

    matrix.push(rowValues);
  }

  return matrix;
}

/**
 * Synchronously parses the first worksheet of an OOXML (.xlsx) workbook into a 2D string matrix.
 * Replaces the legacy `xlsx` npm package (which carried unpatched Prototype Pollution & ReDoS advisories).
 */
export function readXlsxFirstSheetMatrix(buffer: ArrayBuffer | Uint8Array): string[][] {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_ARCHIVE_BYTES) {
    throw new Error('Excel (.xlsx) file is empty or exceeds the 20 MB safety limit.');
  }

  // Verify ZIP magic bytes (PK\x03\x04)
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Invalid .xlsx archive (expected OpenXML ZIP format).');
  }

  // Decompress karne se PEHLE har entry ka asal size (originalSize) jaancho:
  // zip bomb wali entry khulegi hi nahi, kul size par bhi cap hai.
  let oversizedEntry = false;
  let totalXmlBytes = 0;
  const files = unzipSync(bytes, {
    filter: (file) => {
      const allowed =
        file.name === 'xl/workbook.xml' ||
        file.name === 'xl/_rels/workbook.xml.rels' ||
        file.name === 'xl/sharedStrings.xml' ||
        /^xl\/worksheets\/sheet\d+\.xml$/i.test(file.name);
      if (!allowed) return false;
      const originalSize = Number((file as { originalSize?: number }).originalSize || 0);
      if (originalSize > MAX_XML_BYTES || totalXmlBytes + originalSize > MAX_TOTAL_XML_BYTES) {
        oversizedEntry = true;
        return false;
      }
      totalXmlBytes += originalSize;
      return true;
    },
  });
  if (oversizedEntry) {
    throw new Error('Excel (.xlsx) file ke andar ka data safety size limit se bada hai.');
  }

  const sheetKey = resolveFirstSheetEntry(files);
  if (!sheetKey || !files[sheetKey]) return [];
  if (files[sheetKey].byteLength > MAX_XML_BYTES) {
    throw new Error('Worksheet XML exceeds safety size limit.');
  }

  let sharedStrings: string[] = [];
  const ssBytes = files['xl/sharedStrings.xml'];
  if (ssBytes && ssBytes.byteLength <= MAX_XML_BYTES) {
    sharedStrings = parseSharedStrings(strFromU8(ssBytes));
  }

  return parseWorksheetXml(strFromU8(files[sheetKey]), sharedStrings);
}

/**
 * Synchronously generates a standards-compliant OOXML (.xlsx) workbook buffer from row objects.
 */
export function writeRowsToXlsxBuffer(
  rows: Array<Record<string, unknown>>,
  sheetName = 'Sheet1'
): Uint8Array {
  const safeSheetName = escapeXml(sheetName.replace(/[\[\]:*?/\\]/g, '').slice(0, 31) || 'Sheet1');
  const headers: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }

  const xmlRows: string[] = [];
  const buildRowXml = (rowNumber: number, values: unknown[]): string => {
    const cells = values.map((val, colIdx) => {
      const ref = `${indexToColLetters(colIdx)}${rowNumber}`;
      if (typeof val === 'number' && Number.isFinite(val)) {
        return `<c r="${ref}"><v>${val}</v></c>`;
      }
      const strVal = val === null || val === undefined ? '' : String(val);
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(strVal)}</t></is></c>`;
    });
    return `<row r="${rowNumber}">${cells.join('')}</row>`;
  };

  if (headers.length > 0) {
    xmlRows.push(buildRowXml(1, headers));
    rows.forEach((row, idx) => {
      xmlRows.push(
        buildRowXml(
          idx + 2,
          headers.map((h) => row[h] ?? '')
        )
      );
    });
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`;

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'xl/workbook.xml': strToU8(workbookXml),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
    'xl/worksheets/sheet1.xml': strToU8(sheetXml),
  });
}
