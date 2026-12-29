/**
 * Verified MCA (Ministry of Corporate Affairs, India) reference mappings
 * for CIN (Corporate Identification Number) and LLPIN (Limited Liability
 * Partnership Identification Number) structural validation.
 *
 * Note: Structural/format validity does not confirm active registration or
 * existence in MCA Master Data (mca.gov.in).
 */

export const LISTING_STATUS_CODES = Object.freeze({
  L: 'Listed',
  U: 'Unlisted',
});

/**
 * 2-letter State / Union Territory ROC jurisdiction codes used in MCA CINs
 * (positions 7-8). Includes both historical MCA codes (OR, UA, TS, DN) and
 * updated state abbreviations (OD, UK, TG, DD) observed across corporate filings.
 */
export const STATE_CODES = Object.freeze({
  AN: 'Andaman and Nicobar Islands',
  AP: 'Andhra Pradesh',
  AR: 'Arunachal Pradesh',
  AS: 'Assam',
  BR: 'Bihar',
  CG: 'Chhattisgarh',
  CH: 'Chandigarh',
  DD: 'Dadra and Nagar Haveli and Daman and Diu',
  DL: 'Delhi',
  DN: 'Dadra and Nagar Haveli (Legacy)',
  GA: 'Goa',
  GJ: 'Gujarat',
  HP: 'Himachal Pradesh',
  HR: 'Haryana',
  JH: 'Jharkhand',
  JK: 'Jammu and Kashmir',
  KA: 'Karnataka',
  KL: 'Kerala',
  LA: 'Ladakh',
  LD: 'Lakshadweep',
  MH: 'Maharashtra',
  ML: 'Meghalaya',
  MN: 'Manipur',
  MP: 'Madhya Pradesh',
  MZ: 'Mizoram',
  NL: 'Nagaland',
  OD: 'Odisha',
  OR: 'Odisha (MCA Traditional)',
  PB: 'Punjab',
  PY: 'Puducherry',
  RJ: 'Rajasthan',
  SK: 'Sikkim',
  TG: 'Telangana',
  TN: 'Tamil Nadu',
  TR: 'Tripura',
  TS: 'Telangana (MCA Official)',
  UA: 'Uttarakhand (MCA Legacy)',
  UK: 'Uttarakhand',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
});

/**
 * 3-letter Company Category codes used in MCA CINs (positions 13-15).
 */
export const COMPANY_CATEGORY_CODES = Object.freeze({
  PLC: 'Public Limited Company',
  PTC: 'Private Limited Company',
  OPC: 'One Person Company',
  GOI: 'Government of India Company',
  SGC: 'State Government Company',
  GOG: 'State Government Company (Legacy)',
  NPL: 'Not-for-Profit Company (Section 8)',
  FTC: 'Subsidiary of a Foreign Company',
  ULL: 'Public Company with Unlimited Liability',
  ULT: 'Private Company with Unlimited Liability',
  GAP: 'General Association – Public',
  GAT: 'General Association – Private',
  FLC: 'Financial Lease Company (Public)',
});

/**
 * Earliest plausible incorporation year under Indian corporate law
 * (Joint Stock Companies Act, 1850).
 */
export const CIN_MIN_YEAR = 1850;

/**
 * Verified real-world and edge-case sample identifiers for quick testing.
 */
export const SAMPLE_IDENTIFIERS = [
  'L17110MH1973PLC019786',
  'L85110KA1981PLC013115',
  'L22210MH1995PLC084781',
  'U51109KA2012PTC066107',
  'U65929KA2018PLC116815',
  'U67100KA2015FTC082538',
  'AAB-4343',
  'AAB-8737',
  'AAA-1964',
  '  u72200ka2013ptc097389  ',
  'L17110XX1973PLC019786',
  'U12345MH2099PTC000001',
  'AAB1234',
  'L17110MH1973PLC01978',
];
