import test from 'node:test';
import assert from 'node:assert/strict';

import { validateCIN, normalizeIdentifier } from '../js/cin-validator.js';
import { validateLLPIN, validateIdentifier } from '../js/llpin-validator.js';
import {
  processBulkInput,
  filterResults,
  formatResultsAsCSV,
  escapeCSVField,
} from '../js/app.js';

const FIXED_MAX_YEAR = 2026;

test('1. Valid listed CIN (Reliance Industries Limited)', () => {
  const res = validateCIN('L17110MH1973PLC019786', FIXED_MAX_YEAR);
  assert.equal(res.isValid, true);
  assert.equal(res.entityType, 'Company');
  assert.equal(res.listingStatus, 'Listed');
  assert.equal(res.industryCode, '17110');
  assert.equal(res.stateCode, 'MH');
  assert.equal(res.stateName, 'Maharashtra');
  assert.equal(res.incorporationYear, 1973);
  assert.equal(res.categoryCode, 'PLC');
  assert.equal(res.companyType, 'Public Limited Company');
  assert.equal(res.registrationNumber, '019786');
  assert.deepEqual(res.errors, []);
});

test('2. Valid unlisted CINs (Flipkart, Zerodha, Razorpay)', () => {
  const flipkart = validateCIN('U51109KA2012PTC066107', FIXED_MAX_YEAR);
  assert.equal(flipkart.isValid, true);
  assert.equal(flipkart.listingStatus, 'Unlisted');
  assert.equal(flipkart.stateCode, 'KA');
  assert.equal(flipkart.stateName, 'Karnataka');
  assert.equal(flipkart.incorporationYear, 2012);
  assert.equal(flipkart.categoryCode, 'PTC');
  assert.equal(flipkart.companyType, 'Private Limited Company');

  const zerodha = validateCIN('U65929KA2018PLC116815', FIXED_MAX_YEAR);
  assert.equal(zerodha.isValid, true);
  assert.equal(zerodha.listingStatus, 'Unlisted');
  assert.equal(zerodha.categoryCode, 'PLC');

  const razorpayTech = validateCIN('U67100KA2015FTC082538', FIXED_MAX_YEAR);
  assert.equal(razorpayTech.isValid, true);
  assert.equal(razorpayTech.categoryCode, 'FTC');
  assert.equal(razorpayTech.companyType, 'Subsidiary of a Foreign Company');
});

test('3. Incorrect CIN length', () => {
  const shortCin = validateCIN('L17110MH1973PLC01978', FIXED_MAX_YEAR);
  assert.equal(shortCin.isValid, false);
  assert.match(shortCin.errors[0], /Incorrect CIN length: expected 21 characters, got 20/);

  const longCin = validateCIN('L17110MH1973PLC0197860', FIXED_MAX_YEAR);
  assert.equal(longCin.isValid, false);
  assert.match(longCin.errors[0], /Incorrect CIN length: expected 21 characters, got 22/);
});

test('4. Invalid state code in CIN', () => {
  const unknownState = validateCIN('L17110XX1973PLC019786', FIXED_MAX_YEAR);
  assert.equal(unknownState.isValid, false);
  assert.equal(unknownState.stateName, 'Unknown');
  assert.ok(unknownState.errors.some((e) => e.includes('Unknown MCA state/UT code "XX"')));

  const numericState = validateCIN('L17110121973PLC019786', FIXED_MAX_YEAR);
  assert.equal(numericState.isValid, false);
  assert.ok(numericState.errors.some((e) => e.includes('Invalid state code "12"')));
});

test('5. Invalid incorporation year in CIN', () => {
  const futureYear = validateCIN('U12345MH2099PTC000001', FIXED_MAX_YEAR);
  assert.equal(futureYear.isValid, false);
  assert.ok(futureYear.errors.some((e) => e.includes('must be between 1850 and 2026')));

  const ancientYear = validateCIN('U12345MH1799PTC000001', FIXED_MAX_YEAR);
  assert.equal(ancientYear.isValid, false);
  assert.ok(ancientYear.errors.some((e) => e.includes('must be between 1850 and 2026')));

  const alphaYear = validateCIN('U12345MH20ABPTC000001', FIXED_MAX_YEAR);
  assert.equal(alphaYear.isValid, false);
  assert.ok(alphaYear.errors.some((e) => e.includes('Invalid incorporation year "20AB"')));
});

test('6. Invalid company category in CIN', () => {
  const unknownCat = validateCIN('L17110MH1973XYZ019786', FIXED_MAX_YEAR);
  assert.equal(unknownCat.isValid, false);
  assert.equal(unknownCat.companyType, 'Unknown');
  assert.ok(unknownCat.errors.some((e) => e.includes('Unknown company category code "XYZ"')));

  const badCatChars = validateCIN('L17110MH1973P1C019786', FIXED_MAX_YEAR);
  assert.equal(badCatChars.isValid, false);
  assert.ok(badCatChars.errors.some((e) => e.includes('Invalid company category code "P1C"')));
});

test('7. Invalid registration number in CIN', () => {
  const zeroReg = validateCIN('U12345MH2020PTC000000', FIXED_MAX_YEAR);
  assert.equal(zeroReg.isValid, false);
  assert.ok(zeroReg.errors.some((e) => e.includes('cannot be all zeros')));

  const alphaReg = validateCIN('U12345MH2020PTC01978A', FIXED_MAX_YEAR);
  assert.equal(alphaReg.isValid, false);
  assert.ok(alphaReg.errors.some((e) => e.includes('Invalid registration number "01978A"')));
});

test('8. Valid and invalid LLPIN examples', () => {
  const ey = validateIdentifier('AAB-4343', FIXED_MAX_YEAR);
  assert.equal(ey.isValid, true);
  assert.equal(ey.entityType, 'LLP');
  assert.equal(ey.registrationNumber, 'AAB-4343');
  assert.equal(ey.listingStatus, 'N/A (Not encoded in LLPIN)');
  assert.equal(ey.stateName, 'N/A (Not encoded in LLPIN)');
  assert.equal(ey.incorporationYear, null);

  const deloitte = validateIdentifier('AAB-8737', FIXED_MAX_YEAR);
  assert.equal(deloitte.isValid, true);

  const kpmg = validateIdentifier('AAA-1964', FIXED_MAX_YEAR);
  assert.equal(kpmg.isValid, true);

  const missingHyphen = validateIdentifier('AAB1234', FIXED_MAX_YEAR);
  assert.equal(missingHyphen.isValid, false);
  assert.equal(missingHyphen.entityType, 'LLP');
  assert.ok(missingHyphen.errors.some((e) => e.includes('Missing hyphen separator')));

  const zeroSeq = validateLLPIN('AAB-0000');
  assert.equal(zeroSeq.isValid, false);
  assert.ok(zeroSeq.errors.some((e) => e.includes('cannot be all zeros')));

  const badLen = validateLLPIN('AA-1234');
  assert.equal(badLen.isValid, false);
  assert.ok(badLen.errors.some((e) => e.includes('Incorrect LLPIN length')));
});

test('9. Lowercase and whitespace normalization preserves original', () => {
  const rawCin = '  u72200ka2013ptc097389  ';
  const res = validateIdentifier(rawCin, FIXED_MAX_YEAR);
  assert.equal(res.isValid, true);
  assert.equal(res.original, rawCin);
  assert.equal(res.normalized, 'U72200KA2013PTC097389');

  const rawLlpin = '  aab-4343 ';
  const llpRes = validateIdentifier(rawLlpin, FIXED_MAX_YEAR);
  assert.equal(llpRes.isValid, true);
  assert.equal(llpRes.original, rawLlpin);
  assert.equal(llpRes.normalized, 'AAB-4343');

  assert.equal(normalizeIdentifier(' L17110 MH 1973 PLC 019786 '), 'L17110MH1973PLC019786');
});

test('10. Empty input and blank lines handling', () => {
  const { results, summary } = processBulkInput('\n   \n\t\n', { maxYear: FIXED_MAX_YEAR });
  assert.equal(results.length, 0);
  assert.equal(summary.total, 0);
  assert.equal(summary.blankLinesSkipped, 4);
});

test('11. Duplicate identifiers flagging and deduplication', () => {
  const input = [
    'L17110MH1973PLC019786',
    '  l17110mh1973plc019786 ',
    'AAB-4343',
  ].join('\n');

  const flagged = processBulkInput(input, { deduplicate: false, maxYear: FIXED_MAX_YEAR });
  assert.equal(flagged.results.length, 3);
  assert.equal(flagged.results[0].isDuplicate, false);
  assert.equal(flagged.results[1].isDuplicate, true);
  assert.equal(flagged.summary.duplicateCount, 1);
  assert.equal(flagged.summary.duplicatesRemoved, 0);

  const deduped = processBulkInput(input, { deduplicate: true, maxYear: FIXED_MAX_YEAR });
  assert.equal(deduped.results.length, 2);
  assert.equal(deduped.summary.duplicatesRemoved, 1);
});

test('12. Very large list performance (10,000 identifiers)', () => {
  const lines = [];
  for (let i = 0; i < 5000; i += 1) {
    lines.push('L17110MH1973PLC019786');
    lines.push('AAB-4343');
  }
  const bulkText = lines.join('\n');
  const start = performance.now();
  const { results, summary } = processBulkInput(bulkText, { maxYear: FIXED_MAX_YEAR });
  const elapsedMs = performance.now() - start;

  assert.equal(results.length, 10000);
  assert.equal(summary.valid, 10000);
  assert.equal(summary.companies, 5000);
  assert.equal(summary.llps, 5000);
  assert.ok(elapsedMs < 1500, `Expected < 1500ms, took ${elapsedMs.toFixed(1)}ms`);
});

test('13. CSV export correctness and RFC 4180 escaping', () => {
  assert.equal(escapeCSVField('simple'), 'simple');
  assert.equal(escapeCSVField('a,b'), '"a,b"');
  assert.equal(escapeCSVField('say "hi"'), '"say ""hi"""');

  const input = [
    'L17110MH1973PLC019786',
    'L17110XX1973PLC019786',
  ].join('\n');
  const { results } = processBulkInput(input, { maxYear: FIXED_MAX_YEAR });
  const csv = formatResultsAsCSV(results);
  const rows = csv.split('\r\n');

  assert.equal(rows.length, 3);
  assert.match(rows[0], /^Row,Original Identifier,Normalized Identifier,Validity Status/);
  assert.match(rows[1], /^1,L17110MH1973PLC019786,L17110MH1973PLC019786,Valid Format,No,Company,Listed,Maharashtra \(MH\),1973,Public Limited Company \(PLC\),17110,019786,None$/);
  assert.match(rows[2], /Invalid Format/);
  assert.match(rows[2], /Unknown MCA state\/UT code/);
});

test('14. Filter and search helper accuracy', () => {
  const { results } = processBulkInput(
    'L17110MH1973PLC019786\nAAB-4343\nL17110XX1973PLC019786',
    { maxYear: FIXED_MAX_YEAR }
  );
  assert.equal(filterResults(results, 'valid', '').length, 2);
  assert.equal(filterResults(results, 'invalid', '').length, 1);
  assert.equal(filterResults(results, 'llp', '').length, 1);
  assert.equal(filterResults(results, 'company', 'maharashtra').length, 1);
});
