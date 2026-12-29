import { SAMPLE_IDENTIFIERS } from './constants.js';
import { validateIdentifier } from './llpin-validator.js';
import { formatFileSize, processUploadedFile } from './file-parser.js';

/**
 * Processes multiline bulk input into structured validation results and summary stats.
 *
 * @param {string} rawText
 * @param {object} [options]
 * @param {boolean} [options.deduplicate=false]
 * @param {number} [options.maxYear=new Date().getFullYear()]
 * @returns {{ results: Array<object>, summary: object }}
 */
export function processBulkInput(
  rawText,
  { deduplicate = false, maxYear = new Date().getFullYear() } = {}
) {
  const lines = typeof rawText === 'string' ? rawText.split(/\r?\n/) : [];
  const seen = new Set();
  const results = [];

  let blankLinesSkipped = 0;
  let duplicateCount = 0;
  let duplicatesRemoved = 0;

  for (const line of lines) {
    if (line.trim() === '') {
      blankLinesSkipped += 1;
      continue;
    }

    const parsed = validateIdentifier(line, maxYear);
    const key = parsed.normalized;
    const isDuplicate = key !== '' && seen.has(key);

    if (isDuplicate) {
      duplicateCount += 1;
      if (deduplicate) {
        duplicatesRemoved += 1;
        continue;
      }
    } else if (key !== '') {
      seen.add(key);
    }

    results.push({
      ...parsed,
      rowNumber: results.length + 1,
      isDuplicate,
    });
  }

  const summary = computeSummary(results, {
    blankLinesSkipped,
    duplicateCount,
    duplicatesRemoved,
  });

  return { results, summary };
}

/**
 * Computes dashboard summary counts from processed results.
 *
 * @param {Array<object>} results
 * @param {object} [meta]
 * @returns {object}
 */
export function computeSummary(results, meta = {}) {
  let valid = 0;
  let invalid = 0;
  let companies = 0;
  let llps = 0;

  for (const item of results) {
    if (item.isValid) {
      valid += 1;
    } else {
      invalid += 1;
    }

    if (item.entityType === 'Company') {
      companies += 1;
    } else if (item.entityType === 'LLP') {
      llps += 1;
    }
  }

  return {
    total: results.length,
    valid,
    invalid,
    companies,
    llps,
    blankLinesSkipped: meta.blankLinesSkipped ?? 0,
    duplicateCount: meta.duplicateCount ?? 0,
    duplicatesRemoved: meta.duplicatesRemoved ?? 0,
  };
}

/**
 * Filters validation results by category filter and search query.
 *
 * @param {Array<object>} results
 * @param {string} filter - 'all' | 'valid' | 'invalid' | 'company' | 'llp'
 * @param {string} searchQuery
 * @returns {Array<object>}
 */
export function filterResults(results, filter = 'all', searchQuery = '') {
  const query = searchQuery.trim().toLowerCase();

  return results.filter((item) => {
    if (filter === 'valid' && !item.isValid) return false;
    if (filter === 'invalid' && item.isValid) return false;
    if (filter === 'company' && item.entityType !== 'Company') return false;
    if (filter === 'llp' && item.entityType !== 'LLP') return false;

    if (!query) return true;

    const haystack = [
      item.original,
      item.normalized,
      item.entityType,
      item.listingStatus,
      item.stateName,
      item.stateCode,
      item.incorporationYear ? String(item.incorporationYear) : '',
      item.companyType,
      item.categoryCode,
      item.industryCode,
      item.registrationNumber,
      item.errors.join(' '),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

/**
 * Escapes a single cell value according to RFC 4180 CSV rules.
 *
 * @param {string|number|null|undefined} value
 * @returns {string}
 */
export function escapeCSVField(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Formats validation results into an RFC 4180 CSV string.
 *
 * @param {Array<object>} results
 * @returns {string}
 */
export function formatResultsAsCSV(results) {
  const headers = [
    'Row',
    'Original Identifier',
    'Normalized Identifier',
    'Validity Status',
    'Duplicate',
    'Entity Type',
    'Listing Status',
    'State',
    'Incorporation Year',
    'Company Type',
    'Industry Code',
    'Registration Number',
    'Validation Errors',
  ];

  const rows = [headers.map(escapeCSVField).join(',')];

  for (const item of results) {
    const stateDisplay =
      item.stateCode && item.stateName && item.stateName !== 'Unknown'
        ? `${item.stateName} (${item.stateCode})`
        : item.stateName ?? '';

    const companyTypeDisplay =
      item.categoryCode && item.companyType && item.companyType !== 'Unknown'
        ? `${item.companyType} (${item.categoryCode})`
        : item.companyType ?? '';

    const row = [
      item.rowNumber,
      item.original,
      item.normalized,
      item.isValid ? 'Valid Format' : 'Invalid Format',
      item.isDuplicate ? 'Yes' : 'No',
      item.entityType,
      item.listingStatus ?? '',
      stateDisplay,
      item.incorporationYear ?? '',
      companyTypeDisplay,
      item.industryCode ?? '',
      item.registrationNumber ?? '',
      item.errors.length > 0 ? item.errors.join(' | ') : 'None',
    ];

    rows.push(row.map(escapeCSVField).join(','));
  }

  return rows.join('\r\n');
}

/* -------------------------------------------------------------------------- */
/* Browser UI Controller                                                      */
/* -------------------------------------------------------------------------- */

function initApp() {
  const state = {
    allResults: [],
    filteredResults: [],
    uploadedIdentifiers: [],
    summary: {
      total: 0,
      valid: 0,
      invalid: 0,
      companies: 0,
      llps: 0,
      blankLinesSkipped: 0,
      duplicateCount: 0,
      duplicatesRemoved: 0,
    },
    activeFilter: 'all',
    searchQuery: '',
    currentPage: 1,
    pageSize: 100,
  };

  const els = {
    fileInput: document.getElementById('file-input'),
    dropZone: document.getElementById('drop-zone'),
    browseFilesBtn: document.getElementById('browse-files-btn'),
    fileInfoBar: document.getElementById('file-info-bar'),
    selectedFileName: document.getElementById('selected-file-name'),
    selectedFileSize: document.getElementById('selected-file-size'),
    extractedCountText: document.getElementById('extracted-count-text'),
    removeFileBtn: document.getElementById('remove-file-btn'),
    validateFileBtn: document.getElementById('validate-file-btn'),
    uploadErrorBanner: document.getElementById('upload-error-banner'),
    uploadErrorText: document.getElementById('upload-error-text'),

    textarea: document.getElementById('identifier-input'),
    lineCountBadge: document.getElementById('line-count-badge'),
    loadSampleBtn: document.getElementById('load-sample-btn'),
    clearBtn: document.getElementById('clear-btn'),
    dedupeCheckbox: document.getElementById('dedupe-checkbox'),
    validateBtn: document.getElementById('validate-btn'),
    processingIndicator: document.getElementById('processing-indicator'),
    inputErrorBanner: document.getElementById('input-error-banner'),
    inputErrorText: document.getElementById('input-error-text'),

    statTotal: document.getElementById('stat-total'),
    statValid: document.getElementById('stat-valid'),
    statInvalid: document.getElementById('stat-invalid'),
    statCompanies: document.getElementById('stat-companies'),
    statLlps: document.getElementById('stat-llps'),

    resultsMeta: document.getElementById('results-meta'),
    searchInput: document.getElementById('search-input'),
    filterBtns: Array.from(document.querySelectorAll('.filter-btn')),
    copyBtn: document.getElementById('copy-btn'),
    copyBtnLabel: document.getElementById('copy-btn-label'),
    downloadCsvBtn: document.getElementById('download-csv-btn'),
    downloadInvalidBtn: document.getElementById('download-invalid-btn'),

    emptyState: document.getElementById('empty-state'),
    emptyStateTitle: document.getElementById('empty-state-title'),
    emptyStateDesc: document.getElementById('empty-state-desc'),
    tableContainer: document.getElementById('table-container'),
    resultsTbody: document.getElementById('results-tbody'),

    paginationBar: document.getElementById('pagination-bar'),
    paginationInfo: document.getElementById('pagination-info'),
    pageSizeSelect: document.getElementById('page-size-select'),
    prevPageBtn: document.getElementById('prev-page-btn'),
    pageIndicator: document.getElementById('page-indicator'),
    nextPageBtn: document.getElementById('next-page-btn'),
  };

  function updateLineCount() {
    const raw = els.textarea.value;
    const nonEmptyCount = raw
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '').length;
    els.lineCountBadge.textContent = `${nonEmptyCount} ${nonEmptyCount === 1 ? 'line' : 'lines'}`;
  }

  function showInputError(message) {
    els.inputErrorText.textContent = message;
    els.inputErrorBanner.hidden = false;
  }

  function hideInputError() {
    els.inputErrorBanner.hidden = true;
    els.inputErrorText.textContent = '';
  }

  function updateSummaryCards() {
    els.statTotal.textContent = state.summary.total.toLocaleString();
    els.statValid.textContent = state.summary.valid.toLocaleString();
    els.statInvalid.textContent = state.summary.invalid.toLocaleString();
    els.statCompanies.textContent = state.summary.companies.toLocaleString();
    els.statLlps.textContent = state.summary.llps.toLocaleString();
  }

  function setToolbarEnabled(enabled) {
    els.searchInput.disabled = !enabled;
    els.copyBtn.disabled = !enabled;
    els.downloadCsvBtn.disabled = !enabled;
    els.downloadInvalidBtn.disabled = !enabled || state.summary.invalid === 0;
    for (const btn of els.filterBtns) {
      btn.disabled = !enabled;
    }
  }

  function showUploadError(message) {
    els.uploadErrorText.textContent = message;
    els.uploadErrorBanner.hidden = false;
  }

  function hideUploadError() {
    els.uploadErrorBanner.hidden = true;
    els.uploadErrorText.textContent = '';
  }

  function clearUploadedFile() {
    state.uploadedIdentifiers = [];
    els.fileInput.value = '';
    els.fileInfoBar.hidden = true;
    els.selectedFileName.textContent = '';
    els.selectedFileSize.textContent = '';
    els.extractedCountText.textContent = '';
    els.validateFileBtn.disabled = true;
    hideUploadError();
  }

  async function handleFileSelection(file) {
    if (!file) return;
    hideUploadError();

    try {
      const result = await processUploadedFile(file);
      state.uploadedIdentifiers = result.identifiers;

      els.selectedFileName.textContent = result.fileName;
      els.selectedFileSize.textContent = formatFileSize(result.fileSize);

      const count = result.identifiers.length;
      const parts = [`Extracted ${count.toLocaleString()} unique ${count === 1 ? 'identifier' : 'identifiers'}`];
      if (result.duplicatesIgnored > 0) {
        parts.push(`${result.duplicatesIgnored} duplicate(s) ignored`);
      }
      if (result.detectedColumns.length > 0) {
        parts.push(`Column: ${result.detectedColumns.join(', ')}`);
      }
      els.extractedCountText.textContent = parts.join(' • ');

      els.fileInfoBar.hidden = false;
      els.validateFileBtn.disabled = count === 0;
    } catch (err) {
      clearUploadedFile();
      showUploadError(err instanceof Error ? err.message : 'Failed to process the uploaded file.');
    }
  }

  function updateResultsMeta() {
    if (state.allResults.length === 0) {
      els.resultsMeta.textContent = '';
      return;
    }
    const parts = [
      `Showing ${state.filteredResults.length.toLocaleString()} of ${state.allResults.length.toLocaleString()}`,
    ];
    if (state.summary.blankLinesSkipped > 0) {
      parts.push(`${state.summary.blankLinesSkipped} blank skipped`);
    }
    if (state.summary.duplicatesRemoved > 0) {
      parts.push(`${state.summary.duplicatesRemoved} duplicates removed`);
    } else if (state.summary.duplicateCount > 0) {
      parts.push(`${state.summary.duplicateCount} duplicate(s) flagged`);
    }
    els.resultsMeta.textContent = parts.join(' • ');
  }

  function createTextCell(text, className = '') {
    const td = document.createElement('td');
    if (className) td.className = className;
    td.textContent = text;
    return td;
  }

  function renderTable() {
    els.resultsTbody.textContent = '';

    if (state.allResults.length === 0) {
      els.tableContainer.hidden = true;
      els.paginationBar.hidden = true;
      els.emptyState.hidden = false;
      els.emptyStateTitle.textContent = 'No identifiers validated yet';
      els.emptyStateDesc.innerHTML =
        'Paste one or more CINs or LLPINs above and click <strong>Validate Identifiers</strong>, or click <strong>Load Sample Data</strong> to inspect verified examples.';
      return;
    }

    if (state.filteredResults.length === 0) {
      els.tableContainer.hidden = true;
      els.paginationBar.hidden = true;
      els.emptyState.hidden = false;
      els.emptyStateTitle.textContent = 'No matching results';
      els.emptyStateDesc.textContent =
        'Try clearing your search query or switching to the "All" filter.';
      return;
    }

    els.emptyState.hidden = true;
    els.tableContainer.hidden = false;

    const totalFiltered = state.filteredResults.length;
    const isAll = state.pageSize === 'all';
    const perPage = isAll ? totalFiltered : Number(state.pageSize);
    const totalPages = Math.max(1, Math.ceil(totalFiltered / perPage));
    if (state.currentPage > totalPages) {
      state.currentPage = totalPages;
    }

    const startIdx = (state.currentPage - 1) * perPage;
    const endIdx = Math.min(startIdx + perPage, totalFiltered);
    const pageRows = state.filteredResults.slice(startIdx, endIdx);

    const fragment = document.createDocumentFragment();

    for (const item of pageRows) {
      const tr = document.createElement('tr');

      // 1. Row #
      tr.appendChild(createTextCell(String(item.rowNumber), 'cell-muted'));

      // 2. Original Identifier (+ normalized hint if changed + duplicate badge)
      const idTd = document.createElement('td');
      const codeSpan = document.createElement('span');
      codeSpan.className = 'cell-mono';
      codeSpan.textContent = item.original;
      idTd.appendChild(codeSpan);

      if (item.normalized && item.normalized !== item.original) {
        const normSpan = document.createElement('span');
        normSpan.className = 'normalized-hint';
        normSpan.textContent = `Normalized: ${item.normalized}`;
        idTd.appendChild(normSpan);
      }

      if (item.isDuplicate) {
        const dupBadge = document.createElement('span');
        dupBadge.className = 'badge badge-dup';
        dupBadge.textContent = 'Duplicate';
        idTd.appendChild(dupBadge);
      }
      tr.appendChild(idTd);

      // 3. Validity Status
      const statusTd = document.createElement('td');
      const statusBadge = document.createElement('span');
      statusBadge.className = item.isValid ? 'badge badge-valid' : 'badge badge-invalid';
      statusBadge.textContent = item.isValid ? 'Valid Format' : 'Invalid Format';
      statusTd.appendChild(statusBadge);
      tr.appendChild(statusTd);

      // 4. Entity Type
      const entityTd = document.createElement('td');
      const entityBadge = document.createElement('span');
      entityBadge.className = 'badge badge-entity';
      entityBadge.textContent = item.entityType;
      entityTd.appendChild(entityBadge);
      tr.appendChild(entityTd);

      // 5. Listing Status
      tr.appendChild(
        createTextCell(
          item.listingStatus ?? '—',
          item.listingStatus && !item.listingStatus.startsWith('N/A') && item.listingStatus !== 'Unknown'
            ? ''
            : 'cell-muted'
        )
      );

      // 6. State
      const stateText =
        item.stateCode && item.stateName && item.stateName !== 'Unknown'
          ? `${item.stateName} (${item.stateCode})`
          : item.stateName ?? '—';
      tr.appendChild(
        createTextCell(
          stateText,
          stateText === 'Unknown' || stateText === '—' || stateText.startsWith('N/A')
            ? 'cell-muted'
            : ''
        )
      );

      // 7. Incorporation Year
      const yearText =
        item.incorporationYear !== null
          ? String(item.incorporationYear)
          : item.entityType === 'LLP'
            ? 'N/A'
            : '—';
      tr.appendChild(
        createTextCell(yearText, item.incorporationYear !== null ? '' : 'cell-muted')
      );

      // 8. Company Type
      const typeText =
        item.categoryCode && item.companyType && item.companyType !== 'Unknown'
          ? `${item.companyType} (${item.categoryCode})`
          : item.companyType ?? '—';
      tr.appendChild(
        createTextCell(
          typeText,
          typeText === 'Unknown' || typeText === '—' ? 'cell-muted' : ''
        )
      );

      // 9. Industry Code
      const industryText =
        item.industryCode !== null
          ? item.industryCode
          : item.entityType === 'LLP'
            ? 'N/A'
            : '—';
      tr.appendChild(
        createTextCell(
          industryText,
          item.industryCode !== null ? 'cell-mono' : 'cell-muted'
        )
      );

      // 10. Registration Number
      const regText = item.registrationNumber ?? '—';
      tr.appendChild(
        createTextCell(
          regText,
          item.registrationNumber !== null ? 'cell-mono' : 'cell-muted'
        )
      );

      // 11. Exact Validation Errors
      const errTd = document.createElement('td');
      if (item.errors.length === 0) {
        errTd.className = 'cell-muted';
        errTd.textContent = 'No format errors';
      } else {
        const ul = document.createElement('ul');
        ul.className = 'error-list';
        for (const errMsg of item.errors) {
          const li = document.createElement('li');
          li.textContent = errMsg;
          ul.appendChild(li);
        }
        errTd.appendChild(ul);
      }
      tr.appendChild(errTd);

      fragment.appendChild(tr);
    }

    els.resultsTbody.appendChild(fragment);

    // Update pagination bar
    els.paginationBar.hidden = false;
    els.paginationInfo.textContent = `Showing ${startIdx + 1}–${endIdx} of ${totalFiltered.toLocaleString()} results`;
    els.pageIndicator.textContent = `Page ${state.currentPage} of ${totalPages}`;
    els.prevPageBtn.disabled = state.currentPage <= 1;
    els.nextPageBtn.disabled = state.currentPage >= totalPages;
  }

  function applyFiltersAndRender() {
    state.filteredResults = filterResults(
      state.allResults,
      state.activeFilter,
      state.searchQuery
    );
    state.currentPage = 1;
    updateResultsMeta();
    renderTable();
  }

  function runValidationOnText(rawText, { deduplicate = els.dedupeCheckbox.checked } = {}) {
    hideInputError();

    if (rawText.trim() === '') {
      showInputError('Please enter at least one CIN or LLPIN before validating.');
      els.textarea.focus();
      return;
    }

    els.processingIndicator.hidden = false;
    els.validateBtn.disabled = true;
    els.validateFileBtn.disabled = true;

    // Yield one frame so large batch validation displays loading feedback smoothly
    window.setTimeout(() => {
      const { results, summary } = processBulkInput(rawText, { deduplicate });

      state.allResults = results;
      state.summary = summary;
      state.activeFilter = 'all';
      state.searchQuery = '';
      els.searchInput.value = '';
      for (const btn of els.filterBtns) {
        btn.classList.toggle('active', btn.dataset.filter === 'all');
      }

      updateSummaryCards();
      setToolbarEnabled(results.length > 0);
      applyFiltersAndRender();

      els.processingIndicator.hidden = true;
      els.validateBtn.disabled = false;
      els.validateFileBtn.disabled = state.uploadedIdentifiers.length === 0;
    }, 0);
  }

  function runValidation() {
    runValidationOnText(els.textarea.value);
  }

  function clearAll() {
    hideInputError();
    els.textarea.value = '';
    updateLineCount();
    state.allResults = [];
    state.filteredResults = [];
    state.summary = {
      total: 0,
      valid: 0,
      invalid: 0,
      companies: 0,
      llps: 0,
      blankLinesSkipped: 0,
      duplicateCount: 0,
      duplicatesRemoved: 0,
    };
    state.activeFilter = 'all';
    state.searchQuery = '';
    els.searchInput.value = '';
    for (const btn of els.filterBtns) {
      btn.classList.toggle('active', btn.dataset.filter === 'all');
    }
    updateSummaryCards();
    setToolbarEnabled(false);
    updateResultsMeta();
    renderTable();
    els.textarea.focus();
  }

  async function copyResults() {
    if (state.filteredResults.length === 0) return;
    const csv = formatResultsAsCSV(state.filteredResults);

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(csv);
      } else {
        const temp = document.createElement('textarea');
        temp.value = csv;
        temp.setAttribute('readonly', '');
        temp.style.position = 'absolute';
        temp.style.left = '-9999px';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      els.copyBtnLabel.textContent = 'Copied!';
      window.setTimeout(() => {
        els.copyBtnLabel.textContent = 'Copy Results';
      }, 2000);
    } catch {
      showInputError('Unable to access clipboard. Please use Download CSV instead.');
    }
  }

  function triggerCSVDownload(rows, filenamePrefix) {
    if (rows.length === 0) return;
    const csv = `\uFEFF${formatResultsAsCSV(rows)}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);

    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function downloadCSV() {
    triggerCSVDownload(state.filteredResults, 'filesure-cin-llpin-validation');
  }

  function downloadInvalidCSV() {
    const invalidRows = state.allResults.filter((item) => !item.isValid);
    triggerCSVDownload(invalidRows, 'filesure-invalid-identifiers');
  }

  // Upload event listeners
  els.browseFilesBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    els.fileInput.click();
  });

  els.dropZone.addEventListener('click', () => {
    els.fileInput.click();
  });

  els.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.fileInput.click();
    }
  });

  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelection(file);
    }
  });

  els.dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropZone.classList.add('drag-over');
  });

  els.dropZone.addEventListener('dragleave', (e) => {
    if (!els.dropZone.contains(e.relatedTarget)) {
      els.dropZone.classList.remove('drag-over');
    }
  });

  els.dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropZone.classList.remove('drag-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleFileSelection(file);
    }
  });

  els.removeFileBtn.addEventListener('click', clearUploadedFile);

  els.validateFileBtn.addEventListener('click', () => {
    if (state.uploadedIdentifiers.length === 0) return;
    runValidationOnText(state.uploadedIdentifiers.join('\n'), { deduplicate: true });
  });

  // Manual input & results event listeners
  els.textarea.addEventListener('input', () => {
    updateLineCount();
    if (!els.inputErrorBanner.hidden) hideInputError();
  });

  els.loadSampleBtn.addEventListener('click', () => {
    hideInputError();
    els.textarea.value = SAMPLE_IDENTIFIERS.join('\n');
    updateLineCount();
    runValidation();
  });

  els.clearBtn.addEventListener('click', clearAll);
  els.validateBtn.addEventListener('click', runValidation);

  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    applyFiltersAndRender();
  });

  for (const btn of els.filterBtns) {
    btn.addEventListener('click', () => {
      state.activeFilter = btn.dataset.filter;
      for (const other of els.filterBtns) {
        other.classList.toggle('active', other === btn);
      }
      applyFiltersAndRender();
    });
  }

  els.copyBtn.addEventListener('click', copyResults);
  els.downloadCsvBtn.addEventListener('click', downloadCSV);
  els.downloadInvalidBtn.addEventListener('click', downloadInvalidCSV);

  els.pageSizeSelect.addEventListener('change', (e) => {
    state.pageSize = e.target.value === 'all' ? 'all' : Number(e.target.value);
    state.currentPage = 1;
    renderTable();
  });

  els.prevPageBtn.addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage -= 1;
      renderTable();
    }
  });

  els.nextPageBtn.addEventListener('click', () => {
    state.currentPage += 1;
    renderTable();
  });

  updateLineCount();
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initApp);
}
