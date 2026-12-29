import {
  CIN_MIN_YEAR,
  COMPANY_CATEGORY_CODES,
  LISTING_STATUS_CODES,
  STATE_CODES,
} from './constants.js';

/**
 * Normalizes a raw identifier by trimming surrounding whitespace, removing
 * internal spaces, and converting to uppercase.
 *
 * @param {string} rawInput
 * @returns {string}
 */
export function normalizeIdentifier(rawInput) {
  if (typeof rawInput !== 'string') {
    return '';
  }
  return rawInput.trim().replace(/\s+/g, '').toUpperCase();
}

/**
 * Validates and parses a 21-character Indian Corporate Identification Number (CIN).
 *
 * Structure:
 * - Pos 1     : Listing status ('L' | 'U')
 * - Pos 2-6   : 5-digit NIC industry/activity code
 * - Pos 7-8   : 2-letter State / UT ROC code
 * - Pos 9-12  : 4-digit incorporation year
 * - Pos 13-15 : 3-letter company category code
 * - Pos 16-21 : 6-digit ROC registration number
 *
 * @param {string} rawInput
 * @param {number} [maxYear=new Date().getFullYear()]
 * @returns {object}
 */
export function validateCIN(rawInput, maxYear = new Date().getFullYear()) {
  const original = typeof rawInput === 'string' ? rawInput : String(rawInput ?? '');
  const normalized = normalizeIdentifier(original);
  const errors = [];

  if (!normalized) {
    return {
      original,
      normalized,
      isValid: false,
      entityType: 'Company',
      listingStatus: null,
      industryCode: null,
      stateCode: null,
      stateName: null,
      incorporationYear: null,
      categoryCode: null,
      companyType: null,
      registrationNumber: null,
      errors: ['Empty identifier provided.'],
    };
  }

  if (/[^A-Z0-9]/.test(normalized)) {
    errors.push('CIN must contain only alphanumeric characters (A-Z, 0-9).');
  }

  if (normalized.length !== 21) {
    errors.push(
      `Incorrect CIN length: expected 21 characters, got ${normalized.length}.`
    );
  }

  // If length is not 21, segment extraction is unreliable; return early with length/char errors.
  if (normalized.length !== 21) {
    return {
      original,
      normalized,
      isValid: false,
      entityType: 'Company',
      listingStatus: null,
      industryCode: null,
      stateCode: null,
      stateName: null,
      incorporationYear: null,
      categoryCode: null,
      companyType: null,
      registrationNumber: null,
      errors,
    };
  }

  const listingCode = normalized.slice(0, 1);
  const industryCode = normalized.slice(1, 6);
  const stateCode = normalized.slice(6, 8);
  const yearStr = normalized.slice(8, 12);
  const categoryCode = normalized.slice(12, 15);
  const registrationNumber = normalized.slice(15, 21);

  // 1. Listing status (Pos 1)
  const listingStatus = LISTING_STATUS_CODES[listingCode] ?? null;
  if (!listingStatus) {
    errors.push(
      `Invalid listing status "${listingCode}" at position 1 (expected "L" for Listed or "U" for Unlisted).`
    );
  }

  // 2. Industry/activity code (Pos 2-6)
  const validIndustry = /^[0-9]{5}$/.test(industryCode);
  if (!validIndustry) {
    errors.push(
      `Invalid industry/activity code "${industryCode}" at positions 2-6 (expected 5 digits).`
    );
  }

  // 3. State/UT code (Pos 7-8)
  const stateName = STATE_CODES[stateCode] ?? null;
  if (!/^[A-Z]{2}$/.test(stateCode)) {
    errors.push(
      `Invalid state code "${stateCode}" at positions 7-8 (expected 2 uppercase letters).`
    );
  } else if (!stateName) {
    errors.push(
      `Unknown MCA state/UT code "${stateCode}" at positions 7-8.`
    );
  }

  // 4. Incorporation year (Pos 9-12)
  let incorporationYear = null;
  if (!/^[0-9]{4}$/.test(yearStr)) {
    errors.push(
      `Invalid incorporation year "${yearStr}" at positions 9-12 (expected 4 digits).`
    );
  } else {
    const parsedYear = Number.parseInt(yearStr, 10);
    if (parsedYear < CIN_MIN_YEAR || parsedYear > maxYear) {
      errors.push(
        `Invalid incorporation year "${yearStr}" at positions 9-12 (must be between ${CIN_MIN_YEAR} and ${maxYear}).`
      );
    } else {
      incorporationYear = parsedYear;
    }
  }

  // 5. Company category code (Pos 13-15)
  const companyType = COMPANY_CATEGORY_CODES[categoryCode] ?? null;
  if (!/^[A-Z]{3}$/.test(categoryCode)) {
    errors.push(
      `Invalid company category code "${categoryCode}" at positions 13-15 (expected 3 letters).`
    );
  } else if (!companyType) {
    errors.push(
      `Unknown company category code "${categoryCode}" at positions 13-15.`
    );
  }

  // 6. Registration number (Pos 16-21)
  const validRegDigits = /^[0-9]{6}$/.test(registrationNumber);
  if (!validRegDigits) {
    errors.push(
      `Invalid registration number "${registrationNumber}" at positions 16-21 (expected 6 digits).`
    );
  } else if (registrationNumber === '000000') {
    errors.push(
      'Invalid registration number "000000" at positions 16-21 (cannot be all zeros).'
    );
  }

  return {
    original,
    normalized,
    isValid: errors.length === 0,
    entityType: 'Company',
    listingStatus: listingStatus ?? 'Unknown',
    industryCode: validIndustry ? industryCode : null,
    stateCode: /^[A-Z]{2}$/.test(stateCode) ? stateCode : null,
    stateName: stateName ?? 'Unknown',
    incorporationYear,
    categoryCode: /^[A-Z]{3}$/.test(categoryCode) ? categoryCode : null,
    companyType: companyType ?? 'Unknown',
    registrationNumber: validRegDigits ? registrationNumber : null,
    errors,
  };
}
