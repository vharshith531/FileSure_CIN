import { normalizeIdentifier } from './cin-validator.js';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const SUPPORTED_EXTENSIONS = Object.freeze(['csv', 'xlsx', 'xls', 'txt']);

const HEADER_KEYWORDS = new Set([
  'cin',
  'llpin',
  'cin/llpin',
  'cin_llpin',
  'cin-llpin',
  'cin llpin',
  'cin number',
  'llpin number',
  'cin / llpin',
  'registration number',
  'registration no',
  'reg no',
  'reg_no',
  'regno',
  'registration_number',
  'corporate identification number',
  'identifier',
  'identifiers',
  'entity id',
  'company id',
  'llp id',
]);

/**
 * Formats byte size into a human-readable string (B, KB, MB).
 *
 * @param {number} bytes
 * @returns {string}
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Extracts lowercase file extension without leading dot.
 *
 * @param {string} fileName
 * @returns {string}
 */
export function getFileExtension(fileName) {
  if (typeof fileName !== 'string') return '';
  const idx = fileName.lastIndexOf('.');
  if (idx === -1 || idx === fileName.length - 1) return '';
  return fileName.slice(idx + 1).trim().toLowerCase();
}

/**
 * Validates file metadata (extension, non-empty, <= 10 MB).
 *
 * @param {{ name: string, size: number }} file
 * @returns {{ ok: boolean, extension: string, error?: string }}
 */
export function validateUploadedFileMeta(file) {
  if (!file || typeof file.name !== 'string') {
    return { ok: false, extension: '', error: 'No file selected.' };
  }

  const extension = getFileExtension(file.name);
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    const extLabel = extension ? `.${extension}` : 'unknown';
    return {
      ok: false,
      extension,
      error: `Unsupported file format (${extLabel}). Please upload a CSV, Excel (.xlsx, .xls), or TXT file.`,
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      extension,
      error: `The file "${file.name}" is empty (0 bytes).`,
    };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      ok: false,
      extension,
      error: `File size (${formatFileSize(file.size)}) exceeds the 10 MB maximum limit.`,
    };
  }

  return { ok: true, extension };
}

/**
 * Parses RFC 4180 CSV text into a 2D array of strings.
 *
 * @param {string} rawText
 * @returns {string[][]}
 */
export function parseCSVText(rawText) {
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    return [];
  }

  const text = rawText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

/**
 * Parses plain text (.txt) into a 2D array of tokens, supporting one-per-line
 * as well as comma, semicolon, or tab-separated values.
 *
 * @param {string} rawText
 * @returns {string[][]}
 */
export function parseTXTText(rawText) {
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    return [];
  }

  const text = rawText.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  const rows = [];

  for (const line of lines) {
    if (line.trim() === '') continue;
    const cells = line.split(/[,;\t]+/).map((cell) => cell.trim());
    rows.push(cells);
  }

  return rows;
}

/**
 * Parses an Excel (.xlsx / .xls) ArrayBuffer using SheetJS (XLSX).
 *
 * @param {ArrayBuffer} buffer
 * @param {object} [xlsxLib]
 * @returns {string[][]}
 */
export function parseExcelBuffer(buffer, xlsxLib = globalThis.XLSX) {
  if (!xlsxLib || typeof xlsxLib.read !== 'function') {
    throw new Error(
      'Excel parser library (SheetJS) is not available. Please check your internet connection or use CSV/TXT format.'
    );
  }

  let workbook;
  try {
    workbook = xlsxLib.read(buffer, { type: 'array' });
  } catch {
    throw new Error(
      'Unable to read Excel file. The file may be corrupted, invalid, or password-protected.'
    );
  }

  if (!workbook || !Array.isArray(workbook.SheetNames) || workbook.SheetNames.length === 0) {
    throw new Error('The Excel workbook contains no readable sheets.');
  }

  const allRows = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const sheetRows = xlsxLib.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    for (const r of sheetRows) {
      if (Array.isArray(r)) {
        allRows.push(r.map((cell) => (cell === null || cell === undefined ? '' : String(cell))));
      }
    }
  }

  return allRows;
}

/**
 * Checks whether a normalized token looks like a CIN or LLPIN candidate
 * when scanning non-designated columns.
 *
 * @param {string} normalized
 * @returns {boolean}
 */
export function isCandidateIdentifier(normalized) {
  if (!normalized) return false;
  // 21-char CIN-like shape (e.g. L17110MH1973PLC019786 or malformed 21-char CIN)
  if (/^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/.test(normalized)) return true;
  if (/^[LU][0-9A-Z]{18,22}$/.test(normalized)) return true;
  // LLPIN-like shape (AAA-1234 or missing hyphen AAA1234)
  if (/^[A-Z]{3}-[0-9]{4}$/.test(normalized)) return true;
  if (/^[A-Z]{3}[0-9]{4}$/.test(normalized)) return true;
  return false;
}

function isHeaderCell(cellValue) {
  const cleaned = String(cellValue ?? '').trim().toLowerCase();
  return HEADER_KEYWORDS.has(cleaned);
}

/**
 * Extracts unique CIN/LLPIN identifiers from 2D tabular rows.
 * - Detects dedicated registration/CIN/LLPIN header columns when present.
 * - Also scans other columns for CIN/LLPIN-shaped values.
 * - Ignores empty cells and duplicate identifiers (after case/whitespace normalization).
 * - Preserves original raw cell values for reporting.
 *
 * @param {string[][]} rows
 * @returns {{
 *   identifiers: string[],
 *   duplicatesIgnored: number,
 *   emptyCellsIgnored: number,
 *   detectedColumns: string[]
 * }}
 */
export function extractIdentifiersFromRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      identifiers: [],
      duplicatesIgnored: 0,
      emptyCellsIgnored: 0,
      detectedColumns: [],
    };
  }

  const nonEmptyRows = rows.filter(
    (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (nonEmptyRows.length === 0) {
    return {
      identifiers: [],
      duplicatesIgnored: 0,
      emptyCellsIgnored: 0,
      detectedColumns: [],
    };
  }

  const firstRow = nonEmptyRows[0];
  const headerColIndices = new Set();
  const detectedColumns = [];

  firstRow.forEach((cell, idx) => {
    if (isHeaderCell(cell)) {
      headerColIndices.add(idx);
      detectedColumns.push(String(cell).trim());
    }
  });

  const hasHeaderRow = headerColIndices.size > 0;
  const startRowIndex = hasHeaderRow ? 1 : 0;

  // Determine if single-column file without an explicit header
  const maxCols = nonEmptyRows.reduce((max, r) => Math.max(max, r.length), 0);
  const isSingleColumnNoHeader = !hasHeaderRow && maxCols === 1;

  const seen = new Set();
  const identifiers = [];
  let duplicatesIgnored = 0;
  let emptyCellsIgnored = 0;

  for (let rIdx = startRowIndex; rIdx < nonEmptyRows.length; rIdx += 1) {
    const row = nonEmptyRows[rIdx];
    for (let cIdx = 0; cIdx < row.length; cIdx += 1) {
      const rawCell = row[cIdx] === null || row[cIdx] === undefined ? '' : String(row[cIdx]);
      if (rawCell.trim() === '') {
        emptyCellsIgnored += 1;
        continue;
      }

      const normalized = normalizeIdentifier(rawCell);
      if (!normalized) {
        emptyCellsIgnored += 1;
        continue;
      }

      const inDesignatedCol = headerColIndices.has(cIdx);
      const shouldInclude =
        inDesignatedCol || isSingleColumnNoHeader || isCandidateIdentifier(normalized);

      if (!shouldInclude) {
        continue;
      }

      if (seen.has(normalized)) {
        duplicatesIgnored += 1;
        continue;
      }

      seen.add(normalized);
      identifiers.push(rawCell);
    }
  }

  return {
    identifiers,
    duplicatesIgnored,
    emptyCellsIgnored,
    detectedColumns,
  };
}

/**
 * Reads and extracts identifiers from a browser File object (CSV, TXT, XLSX, XLS).
 *
 * @param {File} file
 * @param {object} [xlsxLib]
 * @returns {Promise<{
 *   fileName: string,
 *   fileSize: number,
 *   extension: string,
 *   identifiers: string[],
 *   duplicatesIgnored: number,
 *   emptyCellsIgnored: number,
 *   detectedColumns: string[]
 * }>}
 */
export async function processUploadedFile(file, xlsxLib = globalThis.XLSX) {
  const meta = validateUploadedFileMeta(file);
  if (!meta.ok) {
    throw new Error(meta.error);
  }

  let rows = [];
  if (meta.extension === 'csv') {
    const text = await file.text();
    rows = parseCSVText(text);
  } else if (meta.extension === 'txt') {
    const text = await file.text();
    rows = parseTXTText(text);
  } else if (meta.extension === 'xlsx' || meta.extension === 'xls') {
    const buffer = await file.arrayBuffer();
    rows = parseExcelBuffer(buffer, xlsxLib);
  }

  if (rows.length === 0) {
    throw new Error(`The file "${file.name}" contains no data.`);
  }

  const extracted = extractIdentifiersFromRows(rows);
  if (extracted.identifiers.length === 0) {
    throw new Error(
      `No identifiable CINs, LLPINs, or registration-number columns were found in "${file.name}".`
    );
  }

  return {
    fileName: file.name,
    fileSize: file.size,
    extension: meta.extension,
    ...extracted,
  };
}
