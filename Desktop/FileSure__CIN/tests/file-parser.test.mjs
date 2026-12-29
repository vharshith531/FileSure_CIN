import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_FILE_SIZE_BYTES,
  formatFileSize,
  validateUploadedFileMeta,
  parseCSVText,
  parseTXTText,
  parseExcelBuffer,
  extractIdentifiersFromRows,
  processUploadedFile,
} from '../js/file-parser.js';
import { processBulkInput } from '../js/app.js';

test('1. File metadata validation rejects unsupported formats, empty files, and >10MB', () => {
  const badExt = validateUploadedFileMeta({ name: 'report.pdf', size: 1024 });
  assert.equal(badExt.ok, false);
  assert.match(badExt.error, /Unsupported file format/);

  const empty = validateUploadedFileMeta({ name: 'empty.csv', size: 0 });
  assert.equal(empty.ok, false);
  assert.match(empty.error, /is empty/);

  const tooBig = validateUploadedFileMeta({
    name: 'huge.xlsx',
    size: MAX_FILE_SIZE_BYTES + 1,
  });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.error, /exceeds the 10 MB maximum limit/);

  assert.equal(validateUploadedFileMeta({ name: 'data.CSV', size: 500 }).ok, true);
  assert.equal(validateUploadedFileMeta({ name: 'data.xlsx', size: 500 }).ok, true);
  assert.equal(validateUploadedFileMeta({ name: 'data.xls', size: 500 }).ok, true);
  assert.equal(validateUploadedFileMeta({ name: 'data.txt', size: 500 }).ok, true);
  assert.equal(formatFileSize(1536), '1.5 KB');
});

test('2. Native CSV parser handles BOM, quotes, commas inside quotes, and CRLF', () => {
  const csv = '\uFEFF"Company Name","CIN","Notes"\r\n"Acme, Ltd.",L17110MH1973PLC019786,"Quoted ""note"""\r\nBeta LLP,AAB-4343,Active';
  const rows = parseCSVText(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], ['Company Name', 'CIN', 'Notes']);
  assert.deepEqual(rows[1], ['Acme, Ltd.', 'L17110MH1973PLC019786', 'Quoted "note"']);
  assert.deepEqual(rows[2], ['Beta LLP', 'AAB-4343', 'Active']);
});

test('3. Native TXT parser handles lines and delimiters', () => {
  const txt = '\n  L17110MH1973PLC019786  \nAAB-4343, U51109KA2012PTC066107\n\n';
  const rows = parseTXTText(txt);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], ['L17110MH1973PLC019786']);
  assert.deepEqual(rows[1], ['AAB-4343', 'U51109KA2012PTC066107']);
});

test('4. Excel parser handles SheetJS workbook and corrupted Excel errors', () => {
  const mockXlsx = {
    read: () => ({
      SheetNames: ['Sheet1'],
      Sheets: { Sheet1: {} },
    }),
    utils: {
      sheet_to_json: () => [
        ['Entity', 'Registration Number'],
        ['Reliance', 'L17110MH1973PLC019786'],
        ['EY India', 'AAB-4343'],
      ],
    },
  };

  const rows = parseExcelBuffer(new ArrayBuffer(8), mockXlsx);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['Reliance', 'L17110MH1973PLC019786']);

  const corruptedXlsx = {
    read: () => {
      throw new Error('Zip bad');
    },
  };
  assert.throws(
    () => parseExcelBuffer(new ArrayBuffer(8), corruptedXlsx),
    /Unable to read Excel file/
  );
});

test('5. Extraction supports registration column, scans other columns, deduplicates, and preserves originals', () => {
  const rows = [
    ['Company Name', 'CIN', 'Secondary ID'],
    ['Reliance', '  l17110mh1973plc019786  ', ''],
    ['Duplicate Reliance', 'L17110MH1973PLC019786', 'AAB-4343'],
    ['Empty Row', '', ''],
    ['Bad CIN in reg col', 'INVALID_123', 'U51109KA2012PTC066107'],
  ];

  const extracted = extractIdentifiersFromRows(rows);
  assert.deepEqual(extracted.detectedColumns, ['CIN']);
  assert.equal(extracted.duplicatesIgnored, 1);
  assert.deepEqual(extracted.identifiers, [
    '  l17110mh1973plc019786  ',
    'AAB-4343',
    'INVALID_123',
    'U51109KA2012PTC066107',
  ]);
});

test('6. End-to-end processUploadedFile rejects files with no identifiable CINs/LLPINs and validates valid CSV', async () => {
  const noIdFile = {
    name: 'unrelated.csv',
    size: 40,
    text: async () => 'Name,City\nAlice,Mumbai\nBob,Delhi',
  };
  await assert.rejects(
    () => processUploadedFile(noIdFile),
    /No identifiable CINs, LLPINs, or registration-number columns were found/
  );

  const validFile = {
    name: 'clients.csv',
    size: 120,
    text: async () =>
      'Company,CIN/LLPIN\nReliance,L17110MH1973PLC019786\nEY,AAB-4343\nBad,L17110XX1973PLC019786',
  };
  const extracted = await processUploadedFile(validFile);
  assert.equal(extracted.identifiers.length, 3);

  const { results, summary } = processBulkInput(extracted.identifiers.join('\n'), {
    maxYear: 2026,
  });
  assert.equal(summary.total, 3);
  assert.equal(summary.valid, 2);
  assert.equal(summary.invalid, 1);
  assert.equal(summary.companies, 2);
  assert.equal(summary.llps, 1);
  assert.equal(results[2].isValid, false);
});
