# FileSure CIN & LLPIN Bulk Validator

A production-quality, zero-dependency **Corporate Identification Number (CIN)** and **Limited Liability Partnership Identification Number (LLPIN)** bulk format validator built for Indian Chartered Accountants, Company Secretaries, legal professionals, and compliance teams at [FileSure](https://filesure.in).

## Features

- **File Upload (CSV, Excel, TXT):** Drag-and-drop or browse `.csv`, `.xlsx`, `.xls`, and `.txt` files (up to 10 MB). Files are parsed 100% locally in the browser using native JavaScript for CSV/TXT and SheetJS (`xlsx`) for Excel—nothing is uploaded to any server. Automatically detects registration-number columns as well as CIN/LLPIN values in other columns, ignores empty cells and duplicates, preserves original values, and lets you validate all extracted identifiers with one click.
- **Bulk Multiline Validation:** Paste hundreds or thousands of CINs and LLPINs (one per line) with instant summary cards (**Total**, **Valid Format**, **Invalid Format**, **Companies**, **LLPs**).
- **21-Character CIN Parser:** Validates and extracts:
  - Position 1: Listing status (`L` = Listed, `U` = Unlisted)
  - Positions 2–6: 5-digit NIC industry/activity code
  - Positions 7–8: 2-letter MCA State / Union Territory ROC code
  - Positions 9–12: 4-digit incorporation year (`1850` to current year)
  - Positions 13–15: 3-letter company category code (`PLC`, `PTC`, `OPC`, `GOI`, `SGC`, `GOG`, `NPL`, `FTC`, `ULL`, `ULT`, `GAP`, `GAT`, `FLC`)
  - Positions 16–21: 6-digit ROC registration number
- **LLPIN Parser (`AAA-1234`):** Validates the 7-character alphanumeric + hyphen format (`^[A-Z]{3}-[0-9]{4}$`), detects missing hyphens (e.g., `AAB1234`), and explicitly marks unencoded fields (`N/A (Not encoded in LLPIN)`) instead of guessing.
- **Smart Normalization:** Normalizes harmless leading/trailing/internal whitespace and lowercase letters while preserving the exact original input for display and auditability.
- **Duplicate & Blank Line Handling:** Automatically skips blank lines and either flags duplicate identifiers or removes them on demand.
- **Search, Filter & Pagination:** Real-time search across identifiers, states, years, and error messages; quick filter tabs (`All`, `Valid`, `Invalid`, `Companies`, `LLPs`); paginated rendering (`50 / 100 / 500 / All`) for large lists.
- **CSV Export & Clipboard Copy:** RFC 4180 compliant CSV download (with UTF-8 BOM for Excel compatibility), a dedicated **Download Invalid** CSV export for remediation workflows, and one-click clipboard copy.

---

## Architecture

Pure static frontend using semantic HTML5, custom responsive CSS3, and modular ES6+ JavaScript—no frameworks, build steps, or paid APIs required.

```text
FileSure__CIN/
├── index.html               # Semantic HTML5 application shell
├── css/
│   └── styles.css           # Enterprise SaaS responsive stylesheet
├── js/
│   ├── constants.js         # Verified MCA state codes, category codes, sample data
│   ├── cin-validator.js     # 21-char CIN parser & normalizer
│   ├── llpin-validator.js   # LLPIN validator & CIN/LLPIN router
│   ├── file-parser.js       # Client-side CSV, TXT, and Excel (SheetJS) extractor
│   └── app.js               # Pure bulk/CSV helpers + DOM controller
├── tests/
│   ├── validators.test.mjs  # Automated CIN/LLPIN & bulk validation tests
│   └── file-parser.test.mjs # Automated file upload, parsing & extraction tests
├── ai-chats/                # Genuine conversation exports added by the developer
└── README.md
```

---

## Validation Rules & Limitations

> **Important:** This application performs **structural and format validation only**. A `Valid Format` result confirms that an identifier conforms to published Ministry of Corporate Affairs (MCA) rules—it does **not** verify active corporate existence, strike-off status, or MCA Master Data records. Always verify live entity status on [mca.gov.in](https://www.mca.gov.in).

### What Can & Cannot Be Inferred
- **CIN:** Encodes listing status, 5-digit NIC activity code, ROC state/UT jurisdiction, incorporation year, company category, and 6-digit registration number. Note: While the NIC code is validated as 5 digits, this client-side tool does not bundle the full NIC-2004/2008 industry description table.
- **LLPIN (`AAA-1234`):** Assigned chronologically in alphabetical batches (`AAA-`, `AAB-`, `AAC-`, etc.) under the LLP Act, 2008. **LLPINs do not encode state, incorporation year, industry, or listing status.** Those columns are explicitly marked `N/A` for LLPs.
- **Foreign LLPs (FLLPIN):** Foreign LLPs registered in India use a separate FLLPIN identifier; this tool validates standard domestic LLPINs (`AAA-1234`).

### Reference Sources
- Ministry of Corporate Affairs (MCA) — CIN & LLPIN Master Data specifications (`mca.gov.in`)
- Companies Act, 2013 & Limited Liability Partnership Act, 2008
- Verified public corporate disclosures: Reliance Industries (`L17110MH1973PLC019786`), Infosys (`L85110KA1981PLC013115`), TCS (`L22210MH1995PLC084781`), Flipkart Internet (`U51109KA2012PTC066107`), Zerodha Broking (`U65929KA2018PLC116815`), Ernst & Young LLP (`AAB-4343`), Deloitte Haskins & Sells LLP (`AAB-8737`).

---

## Local Setup & Testing

Because the app uses native ES6 modules (`<script type="module">`), serve it over HTTP rather than `file://`:

```bash
# Option 1: Python built-in HTTP server
python -m http.server 8080

# Option 2: Node.js static server
npx serve .
```

Then open `http://localhost:8080` in your browser.

### Running Automated Tests

Requires **Node.js 18+** (uses the built-in `node:test` runner):

```bash
node --test tests/validators.test.mjs tests/file-parser.test.mjs
```

The test suite covers valid listed/unlisted CINs, length/state/year/category/registration errors, valid/invalid LLPINs, case/whitespace normalization, empty/blank lines, duplicate handling, 10,000-row batch performance, and RFC 4180 CSV export.

---

## Deployment

### GitHub Pages
1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, and click **Save**.
4. Your site will be live at `https://<username>.github.io/<repo-name>/`.

### Vercel
1. Import the GitHub repository in [Vercel](https://vercel.com).
2. Set **Framework Preset** to `Other` and **Output Directory** to `.` (root). No build command is needed.
3. Click **Deploy**.
