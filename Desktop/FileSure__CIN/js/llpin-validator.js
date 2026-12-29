import { normalizeIdentifier, validateCIN } from './cin-validator.js';

/**
 * Validates an Indian Limited Liability Partnership Identification Number (LLPIN).
 *
 * Researched MCA Format:
 * - Standard LLPIN: 7 alphanumeric characters formatted with a hyphen as `AAA-1234`
 *   (3 uppercase letters + '-' + 4 digits, total 8 characters).
 * - Unlike a CIN, an LLPIN is a sequential system-generated identifier and does
 *   NOT encode listing status, industry/NIC code, state/ROC jurisdiction,
 *   incorporation year, or company sub-category.
 *
 * @param {string} rawInput
 * @returns {object}
 */
export function validateLLPIN(rawInput) {
  const original = typeof rawInput === 'string' ? rawInput : String(rawInput ?? '');
  const normalized = normalizeIdentifier(original);
  const errors = [];

  if (!normalized) {
    return {
      original,
      normalized,
      isValid: false,
      entityType: 'LLP',
      listingStatus: 'N/A (Not encoded in LLPIN)',
      industryCode: null,
      stateCode: null,
      stateName: 'N/A (Not encoded in LLPIN)',
      incorporationYear: null,
      categoryCode: null,
      companyType: 'Limited Liability Partnership (LLP)',
      registrationNumber: null,
      errors: ['Empty identifier provided.'],
    };
  }

  // Detect common missing-hyphen mistake: e.g., AAB1234
  if (/^[A-Z]{3}[0-9]{4}$/.test(normalized)) {
    errors.push(
      `Missing hyphen separator in LLPIN "${normalized}" (expected format: AAA-1234).`
    );
  } else if (/[^A-Z0-9-]/.test(normalized)) {
    errors.push(
      'LLPIN must contain only uppercase letters (A-Z), digits (0-9), and a single hyphen (-).'
    );
  } else if (!/^[A-Z]{3}-[0-9]{4}$/.test(normalized)) {
    if (normalized.length !== 8) {
      errors.push(
        `Incorrect LLPIN length: expected 8 characters in AAA-1234 format, got ${normalized.length}.`
      );
    } else {
      errors.push(
        `Malformed LLPIN "${normalized}" (expected 3 letters, a hyphen, and 4 digits, e.g., AAB-4343).`
      );
    }
  }

  const digits = normalized.includes('-') ? normalized.split('-')[1] : null;
  if (errors.length === 0 && digits === '0000') {
    errors.push('Invalid LLPIN sequence "0000" (cannot be all zeros).');
  }

  const isValid = errors.length === 0;

  return {
    original,
    normalized,
    isValid,
    entityType: 'LLP',
    listingStatus: 'N/A (Not encoded in LLPIN)',
    industryCode: null,
    stateCode: null,
    stateName: 'N/A (Not encoded in LLPIN)',
    incorporationYear: null,
    categoryCode: null,
    companyType: 'Limited Liability Partnership (LLP)',
    registrationNumber: isValid ? normalized : null,
    errors,
  };
}

/**
 * Classifies an identifier as CIN or LLPIN based on its structural signature
 * and routes it to the appropriate validator.
 *
 * @param {string} rawInput
 * @param {number} [maxYear=new Date().getFullYear()]
 * @returns {object}
 */
export function validateIdentifier(rawInput, maxYear = new Date().getFullYear()) {
  const original = typeof rawInput === 'string' ? rawInput : String(rawInput ?? '');
  const normalized = normalizeIdentifier(original);

  if (!normalized) {
    return validateCIN(original, maxYear);
  }

  // Route to LLPIN validator if it contains a hyphen, matches 3-letter+4-digit pattern,
  // or is short (<= 10 chars) and starts with 3 letters (likely an attempted LLPIN).
  const looksLikeLLPIN =
    normalized.includes('-') ||
    /^[A-Z]{3}[0-9]{4}$/.test(normalized) ||
    (normalized.length <= 10 && /^[A-Z]{2,4}[0-9-]+$/.test(normalized));

  if (looksLikeLLPIN) {
    return validateLLPIN(original);
  }

  return validateCIN(original, maxYear);
}
