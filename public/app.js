(function () {
  'use strict';

  const formatINR = (num) => {
    const val = Number.isFinite(Number(num)) ? Number(num) : 0;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);
  };

  const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

  const state = {
    activeTab: 'calculator',
    goldRates: {
      status: 'loading',
      rates: { '24K': 0, '22K': 0, '21K': 0, '18K': 0 },
      source: 'Connecting...',
      updatedAt: null,
      warning: null,
    },
    categories: [],
    selectedProduct: null,
    provenance: {
      itemName: 'manual',
      purity: 'auto',
      goldRate: 'auto',
      makingCharge: 'auto',
      makingType: 'auto',
      wastage: 'auto',
      tax: 'auto',
      stoneCharge: 'auto',
      additionalCharge: 'auto',
    },
    catalogue: {
      category: 'all',
      subcategory: 'all',
      purity: 'all',
      search: '',
      page: 1,
      pageSize: 12,
      total: 0,
      totalPages: 1,
      items: [],
    },
    autocompleteItems: [],
    autocompleteIndex: -1,
    admin: {
      authenticated: false,
      username: null,
      storageMode: 'sqlite',
      subtab: 'inventory',
      products: [],
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 1,
      editingId: null,
      pendingDelete: null,
      categories: [],
      billingRecords: [],
      autoImages: {
        items: [],
        page: 1,
        pageSize: 15,
        total: 0,
        totalPages: 1,
        bulkRunning: false,
        bulkStopRequested: false,
        activeProduct: null,
        currentQuery: '',
      },
    },
    lastCalculation: null,
    lightboxProduct: null,
  };

  const el = {
    navTabs: document.querySelectorAll('.nav-tab'),
    tabPanels: document.querySelectorAll('.tab-panel'),
    adminNavBadge: document.getElementById('adminNavBadge'),

    rateStatusPill: document.getElementById('rateStatusPill'),
    rateSourceText: document.getElementById('rateSourceText'),
    rateUpdatedText: document.getElementById('rateUpdatedText'),
    rateWarningBanner: document.getElementById('rateWarningBanner'),
    refreshRatesBtn: document.getElementById('refreshRatesBtn'),
    rateCards: document.querySelectorAll('.rate-card'),

    jewellerySearchForm: document.getElementById('jewellerySearchForm'),
    jewelleryIdInput: document.getElementById('jewelleryIdInput'),
    autocompleteList: document.getElementById('autocompleteList'),
    lookupFeedback: document.getElementById('lookupFeedback'),
    openBrowseShortcutBtn: document.getElementById('openBrowseShortcutBtn'),
    clearSelectionBtn: document.getElementById('clearSelectionBtn'),
    selectedProductCard: document.getElementById('selectedProductCard'),
    selectedImagePreviewBtn: document.getElementById('selectedImagePreviewBtn'),
    selectedProductImg: document.getElementById('selectedProductImg'),
    selectedImageSourceBadge: document.getElementById('selectedImageSourceBadge'),
    selectedCodeBadge: document.getElementById('selectedCodeBadge'),
    selectedCategoryBadge: document.getElementById('selectedCategoryBadge'),
    selectedSubcategoryBadge: document.getElementById('selectedSubcategoryBadge'),
    selectedPurityBadge: document.getElementById('selectedPurityBadge'),
    selectedProductName: document.getElementById('selectedProductName'),
    selectedProductDescription: document.getElementById('selectedProductDescription'),
    specMakingCharge: document.getElementById('specMakingCharge'),
    specWastage: document.getElementById('specWastage'),
    specTax: document.getElementById('specTax'),
    specExtraCharges: document.getElementById('specExtraCharges'),
    resetDefaultsBtn: document.getElementById('resetDefaultsBtn'),

    calculatorForm: document.getElementById('calculatorForm'),
    resetCalculatorBtn: document.getElementById('resetCalculatorBtn'),
    calcItemName: document.getElementById('calcItemName'),
    calcWeight: document.getElementById('calcWeight'),
    calcPurity: document.getElementById('calcPurity'),
    calcGoldRate: document.getElementById('calcGoldRate'),
    applyLiveRateBtn: document.getElementById('applyLiveRateBtn'),
    calcMakingCharge: document.getElementById('calcMakingCharge'),
    calcMakingType: document.getElementById('calcMakingType'),
    calcWastage: document.getElementById('calcWastage'),
    calcTax: document.getElementById('calcTax'),
    calcStoneCharge: document.getElementById('calcStoneCharge'),
    calcAdditionalCharge: document.getElementById('calcAdditionalCharge'),
    customerName: document.getElementById('customerName'),
    customerPhone: document.getElementById('customerPhone'),

    summaryContextPill: document.getElementById('summaryContextPill'),
    calcValidationBanner: document.getElementById('calcValidationBanner'),
    outGoldAmount: document.getElementById('outGoldAmount'),
    outMakingAmount: document.getElementById('outMakingAmount'),
    outWastageAmount: document.getElementById('outWastageAmount'),
    outStoneAmount: document.getElementById('outStoneAmount'),
    outAdditionalAmount: document.getElementById('outAdditionalAmount'),
    outSubtotal: document.getElementById('outSubtotal'),
    outTaxAmount: document.getElementById('outTaxAmount'),
    outFinalCost: document.getElementById('outFinalCost'),
    formulaGoldMeta: document.getElementById('formulaGoldMeta'),
    formulaMakingMeta: document.getElementById('formulaMakingMeta'),
    formulaWastageMeta: document.getElementById('formulaWastageMeta'),
    formulaTaxMeta: document.getElementById('formulaTaxMeta'),
    generateInvoiceBtn: document.getElementById('generateInvoiceBtn'),

    // Browse Catalogue
    categoryNavBar: document.getElementById('categoryNavBar'),
    catalogueResultCount: document.getElementById('catalogueResultCount'),
    catalogueSearchInput: document.getElementById('catalogueSearchInput'),
    catalogueCategorySelect: document.getElementById('catalogueCategorySelect'),
    catalogueSubcategorySelect: document.getElementById('catalogueSubcategorySelect'),
    cataloguePuritySelect: document.getElementById('cataloguePuritySelect'),
    catalogueGrid: document.getElementById('catalogueGrid'),
    catalogueImageStatus: document.getElementById('catalogueImageStatus'),
    lightboxCredit: document.getElementById('lightboxCredit'),
    cataloguePagination: document.getElementById('cataloguePagination'),

    // Admin
    adminLoginView: document.getElementById('adminLoginView'),
    adminDashboardView: document.getElementById('adminDashboardView'),
    adminLoginForm: document.getElementById('adminLoginForm'),
    adminUsername: document.getElementById('adminUsername'),
    adminPassword: document.getElementById('adminPassword'),
    adminLoginError: document.getElementById('adminLoginError'),
    adminUserDisplay: document.getElementById('adminUserDisplay'),
    adminDbModeBadge: document.getElementById('adminDbModeBadge'),
    adminLogoutBtn: document.getElementById('adminLogoutBtn'),
    addJewelleryBtn: document.getElementById('addJewelleryBtn'),
    statTotalCount: document.getElementById('statTotalCount'),
    statActiveInactive: document.getElementById('statActiveInactive'),
    statCategoriesCount: document.getElementById('statCategoriesCount'),
    statBillsCount: document.getElementById('statBillsCount'),
    subtabBtns: document.querySelectorAll('.subtab-btn'),
    adminFeedbackBanner: document.getElementById('adminFeedbackBanner'),
    adminSearchInput: document.getElementById('adminSearchInput'),
    adminCategoryFilter: document.getElementById('adminCategoryFilter'),
    adminStatusFilter: document.getElementById('adminStatusFilter'),
    adminPurityFilter: document.getElementById('adminPurityFilter'),
    adminTableBody: document.getElementById('adminTableBody'),
    adminPagination: document.getElementById('adminPagination'),
    addCategoryForm: document.getElementById('addCategoryForm'),
    newCatName: document.getElementById('newCatName'),
    newCatPrefix: document.getElementById('newCatPrefix'),
    newCatDesc: document.getElementById('newCatDesc'),
    adminCategoriesBody: document.getElementById('adminCategoriesBody'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
    exportExcelBtn: document.getElementById('exportExcelBtn'),
    importFileInput: document.getElementById('importFileInput'),
    runImportBtn: document.getElementById('runImportBtn'),
    importResultBox: document.getElementById('importResultBox'),
    refreshBillingBtn: document.getElementById('refreshBillingBtn'),
    adminBillingBody: document.getElementById('adminBillingBody'),

    // Auto Fetch Images
    imgStatAvailable: document.getElementById('imgStatAvailable'),
    imgStatMissing: document.getElementById('imgStatMissing'),
    imgStatFailed: document.getElementById('imgStatFailed'),
    activeImageProvidersBar: document.getElementById('activeImageProvidersBar'),
    bulkFetchCategory: document.getElementById('bulkFetchCategory'),
    bulkFetchScope: document.getElementById('bulkFetchScope'),
    bulkFetchBatchLimit: document.getElementById('bulkFetchBatchLimit'),
    startBulkFetchBtn: document.getElementById('startBulkFetchBtn'),
    stopBulkFetchBtn: document.getElementById('stopBulkFetchBtn'),
    bulkFetchProgressWrap: document.getElementById('bulkFetchProgressWrap'),
    bulkFetchProgressBar: document.getElementById('bulkFetchProgressBar'),
    bulkFetchProgressText: document.getElementById('bulkFetchProgressText'),
    autoImgSearchInput: document.getElementById('autoImgSearchInput'),
    autoImgCategoryFilter: document.getElementById('autoImgCategoryFilter'),
    autoImgStatusFilter: document.getElementById('autoImgStatusFilter'),
    refreshAutoImgListBtn: document.getElementById('refreshAutoImgListBtn'),
    autoImgTableBody: document.getElementById('autoImgTableBody'),
    autoImgPagination: document.getElementById('autoImgPagination'),

    // Candidates Modal
    imageCandidatesModalBackdrop: document.getElementById('imageCandidatesModalBackdrop'),
    candidatesModalTitle: document.getElementById('candidatesModalTitle'),
    candidatesModalSubtitle: document.getElementById('candidatesModalSubtitle'),
    closeCandidatesModalBtn: document.getElementById('closeCandidatesModalBtn'),
    closeCandidatesFooterBtn: document.getElementById('closeCandidatesFooterBtn'),
    candidatesQueryInput: document.getElementById('candidatesQueryInput'),
    retryCandidatesSearchBtn: document.getElementById('retryCandidatesSearchBtn'),
    candidatesManualUploadInput: document.getElementById('candidatesManualUploadInput'),
    candidatesFeedback: document.getElementById('candidatesFeedback'),
    candidatesGrid: document.getElementById('candidatesGrid'),

    // Product Modal
    productModalBackdrop: document.getElementById('productModalBackdrop'),
    productModalTitle: document.getElementById('productModalTitle'),
    closeProductModalBtn: document.getElementById('closeProductModalBtn'),
    cancelProductModalBtn: document.getElementById('cancelProductModalBtn'),
    productForm: document.getElementById('productForm'),
    prodDbId: document.getElementById('prodDbId'),
    prodImageUrl: document.getElementById('prodImageUrl'),
    prodImageSource: document.getElementById('prodImageSource'),
    prodImagePreview: document.getElementById('prodImagePreview'),
    prodImageStatusLabel: document.getElementById('prodImageStatusLabel'),
    prodImageFileInput: document.getElementById('prodImageFileInput'),
    revertIllustrativeBtn: document.getElementById('revertIllustrativeBtn'),
    uploadImageStatus: document.getElementById('uploadImageStatus'),
    prodCategory: document.getElementById('prodCategory'),
    prodSubcategory: document.getElementById('prodSubcategory'),
    prodCode: document.getElementById('prodCode'),
    autoGenIdBtn: document.getElementById('autoGenIdBtn'),
    prodName: document.getElementById('prodName'),
    prodPurity: document.getElementById('prodPurity'),
    prodMakingCharge: document.getElementById('prodMakingCharge'),
    prodMakingType: document.getElementById('prodMakingType'),
    prodWastage: document.getElementById('prodWastage'),
    prodTax: document.getElementById('prodTax'),
    prodStoneCharge: document.getElementById('prodStoneCharge'),
    prodAdditionalCharge: document.getElementById('prodAdditionalCharge'),
    prodDescription: document.getElementById('prodDescription'),
    prodIsActive: document.getElementById('prodIsActive'),
    productFormError: document.getElementById('productFormError'),

    // Lightbox Modal
    lightboxModalBackdrop: document.getElementById('lightboxModalBackdrop'),
    lightboxTitle: document.getElementById('lightboxTitle'),
    closeLightboxBtn: document.getElementById('closeLightboxBtn'),
    lightboxCloseFooterBtn: document.getElementById('lightboxCloseFooterBtn'),
    lightboxImg: document.getElementById('lightboxImg'),
    lightboxCode: document.getElementById('lightboxCode'),
    lightboxCategory: document.getElementById('lightboxCategory'),
    lightboxSource: document.getElementById('lightboxSource'),
    lightboxDesc: document.getElementById('lightboxDesc'),
    lightboxSelectBtn: document.getElementById('lightboxSelectBtn'),

    // Delete Modal
    deleteModalBackdrop: document.getElementById('deleteModalBackdrop'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
    cancelDeleteBtn: document.getElementById('cancelDeleteBtn'),
    confirmDeleteBtn: document.getElementById('confirmDeleteBtn'),
    deleteTargetLabel: document.getElementById('deleteTargetLabel'),

    // Invoice Modal
    invoiceModalBackdrop: document.getElementById('invoiceModalBackdrop'),
    closeInvoiceModalBtn: document.getElementById('closeInvoiceModalBtn'),
    downloadInvoiceBtn: document.getElementById('downloadInvoiceBtn'),
    printInvoiceBtn: document.getElementById('printInvoiceBtn'),
  };

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
    const text = await res.text();
    let json = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { error: text || 'Unexpected server response' };
    }
    if (!res.ok) {
      const err = new Error(json.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = json;
      throw err;
    }
    return json;
  }

  function showAlert(element, message, type = 'danger') {
    if (!message) {
      element.className = 'alert hidden';
      element.textContent = '';
      return;
    }
    element.className = `alert alert-${type}`;
    element.textContent = message;
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    el.navTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    el.tabPanels.forEach((panel) => {
      const active = panel.id === `tab-${tabName}`;
      panel.classList.toggle('active', active);
      panel.classList.toggle('hidden', !active);
    });
    if (tabName === 'catalogue') {
      loadCategories().then(() => loadCatalogue());
    } else if (tabName === 'admin' && state.admin.authenticated) {
      loadAdminDashboardData();
    }
  }

  function setProvenance(field, mode) {
    state.provenance[field] = mode;
    const badge = document.getElementById(`badge-${field}`);
    if (!badge) return;
    if (mode === 'auto') {
      badge.className = 'provenance-badge provenance-auto';
      badge.textContent = 'Auto-populated';
    } else {
      badge.className = 'provenance-badge provenance-manual';
      badge.textContent = 'Manually Overridden';
    }
    updateResetDefaultsVisibility();
  }

  function updateResetDefaultsVisibility() {
    if (!state.selectedProduct) {
      el.resetDefaultsBtn.classList.add('hidden');
      return;
    }
    const tracked = [
      'itemName',
      'purity',
      'goldRate',
      'makingCharge',
      'makingType',
      'wastage',
      'tax',
      'stoneCharge',
      'additionalCharge',
    ];
    const hasManualOverride = tracked.some((key) => state.provenance[key] === 'manual');
    el.resetDefaultsBtn.classList.toggle('hidden', !hasManualOverride);
  }

  function updateRateCardHighlights() {
    const currentPurity = el.calcPurity.value;
    el.rateCards.forEach((card) => {
      card.classList.toggle('active-purity', card.dataset.purity === currentPurity);
    });
  }

  function updateUseLiveRateButton() {
    const purity = el.calcPurity.value;
    const liveRate = Number(state.goldRates.rates[purity] || 0);
    const currentVal = Number(el.calcGoldRate.value || 0);
    const showBtn =
      liveRate > 0 &&
      state.provenance.goldRate === 'manual' &&
      Math.abs(liveRate - currentVal) > 0.01;
    el.applyLiveRateBtn.classList.toggle('hidden', !showBtn);
  }

  async function loadGoldRates(forceRefresh = false) {
    el.refreshRatesBtn.disabled = true;
    el.refreshRatesBtn.textContent = 'Refreshing...';
    try {
      const data = await apiFetch(`/api/gold-rates${forceRefresh ? '?refresh=1' : ''}`);
      state.goldRates = data;

      el.rateStatusPill.className = 'status-pill';
      if (data.status === 'live') {
        el.rateStatusPill.classList.add('status-live');
        el.rateStatusPill.textContent = 'Live API';
      } else if (data.status === 'cached') {
        el.rateStatusPill.classList.add('status-cached');
        el.rateStatusPill.textContent = 'Cached Rate';
      } else {
        el.rateStatusPill.classList.add('status-fallback');
        el.rateStatusPill.textContent = 'Offline Fallback';
      }

      el.rateSourceText.textContent = `Source: ${data.source}`;
      el.rateUpdatedText.textContent = data.updatedAt
        ? `Updated: ${new Date(data.updatedAt).toLocaleString('en-IN')}`
        : '';

      showAlert(el.rateWarningBanner, data.warning || '', 'warning');

      ['24K', '22K', '21K', '18K'].forEach((purity) => {
        const val = Number(data.rates[purity] || 0);
        document.getElementById(`rateValue${purity}`).textContent = `${formatINR(val)} / g`;
        document.getElementById(`rate10g${purity}`).textContent = `${formatINR(val * 10)} / 10g`;
      });

      if (state.provenance.goldRate === 'auto') {
        const activePurity = el.calcPurity.value || '22K';
        const rateForPurity = data.rates[activePurity];
        if (Number.isFinite(Number(rateForPurity))) {
          el.calcGoldRate.value = rateForPurity;
          setProvenance('goldRate', 'auto');
        }
      }
      updateUseLiveRateButton();
      recalculate();
    } catch (err) {
      el.rateStatusPill.className = 'status-pill status-fallback';
      el.rateStatusPill.textContent = 'API Error';
      showAlert(
        el.rateWarningBanner,
        `Failed to fetch gold rates: ${err.message}. You can enter a gold rate manually.`,
        'warning'
      );
    } finally {
      el.refreshRatesBtn.disabled = false;
      el.refreshRatesBtn.textContent = 'Refresh Live Rates';
    }
  }

  function applyProductToCalculator(product) {
    state.selectedProduct = product;

    el.jewelleryIdInput.value = product.jewellery_code;
    el.calcItemName.value = product.jewellery_name;
    el.calcPurity.value = product.purity;

    const liveRate = Number(state.goldRates.rates[product.purity] || 0);
    if (liveRate > 0) {
      el.calcGoldRate.value = liveRate;
    }

    el.calcMakingCharge.value = product.making_charge;
    el.calcMakingType.value = product.making_charge_type;
    el.calcWastage.value = product.wastage_percentage;
    el.calcTax.value = product.tax_percentage;
    el.calcStoneCharge.value = product.stone_charge ?? 0;
    el.calcAdditionalCharge.value = product.additional_charge ?? 0;

    [
      'itemName',
      'purity',
      'goldRate',
      'makingCharge',
      'makingType',
      'wastage',
      'tax',
      'stoneCharge',
      'additionalCharge',
    ].forEach((field) => setProvenance(field, 'auto'));

    // Selected Design Card + Product Image
    el.selectedProductImg.src =
      product.image_url || `/api/images/designs/${encodeURIComponent(product.jewellery_code)}.svg`;
    el.selectedProductImg.alt = product.jewellery_name;
    const isUploaded = product.image_source === 'uploaded';
    el.selectedImageSourceBadge.textContent = isUploaded ? 'Shop Photo' : 'No photo';
    el.selectedImageSourceBadge.className = `img-source-pill ${isUploaded ? 'is-uploaded' : ''}`;

    el.selectedCodeBadge.textContent = product.jewellery_code;
    el.selectedCategoryBadge.textContent = product.category;
    if (product.subcategory) {
      el.selectedSubcategoryBadge.textContent = product.subcategory;
      el.selectedSubcategoryBadge.classList.remove('hidden');
    } else {
      el.selectedSubcategoryBadge.classList.add('hidden');
    }
    el.selectedPurityBadge.textContent = product.purity;
    el.selectedProductName.textContent = product.jewellery_name;
    el.selectedProductDescription.textContent =
      product.description || 'Active design record from master inventory.';

    el.specMakingCharge.textContent =
      product.making_charge_type === 'fixed'
        ? `${formatINR(product.making_charge)} Fixed`
        : `${formatINR(product.making_charge)} / g`;
    el.specWastage.textContent = `${product.wastage_percentage}%`;
    el.specTax.textContent = `${product.tax_percentage}%`;
    el.specExtraCharges.textContent = `${formatINR(product.stone_charge)} / ${formatINR(
      product.additional_charge
    )}`;

    el.selectedProductCard.classList.remove('hidden');
    el.clearSelectionBtn.classList.remove('hidden');
    el.summaryContextPill.textContent = `${product.jewellery_code} • ${product.jewellery_name}`;

    updateRateCardHighlights();
    updateUseLiveRateButton();
    recalculate();
  }

  function clearSelectedProduct() {
    state.selectedProduct = null;
    el.selectedProductCard.classList.add('hidden');
    el.clearSelectionBtn.classList.add('hidden');
    el.resetDefaultsBtn.classList.add('hidden');
    el.jewelleryIdInput.value = '';
    el.summaryContextPill.textContent = 'Manual Calculation';
    showAlert(el.lookupFeedback, '');
  }

  function resetCalculatorForm() {
    clearSelectedProduct();
    el.calcItemName.value = 'Custom Gold Ornament';
    el.calcWeight.value = '10';
    el.calcPurity.value = '22K';
    el.calcGoldRate.value = state.goldRates.rates['22K'] || '';
    el.calcMakingCharge.value = '450';
    el.calcMakingType.value = 'per_gram';
    el.calcWastage.value = '5';
    el.calcTax.value = '3';
    el.calcStoneCharge.value = '0';
    el.calcAdditionalCharge.value = '0';

    setProvenance('itemName', 'manual');
    setProvenance('purity', 'auto');
    setProvenance('goldRate', 'auto');
    ['makingCharge', 'makingType', 'wastage', 'tax', 'stoneCharge', 'additionalCharge'].forEach(
      (f) => setProvenance(f, 'manual')
    );

    updateRateCardHighlights();
    updateUseLiveRateButton();
    recalculate();
  }

  async function lookupJewelleryByCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    hideAutocomplete();
    if (!code) {
      showAlert(el.lookupFeedback, 'Please enter a Jewellery ID to search.', 'warning');
      return;
    }

    try {
      const data = await apiFetch(`/api/jewellery/code/${encodeURIComponent(code)}`);
      showAlert(el.lookupFeedback, '');
      applyProductToCalculator(data.product);
    } catch (err) {
      if (err.data?.inactive) {
        showAlert(el.lookupFeedback, err.message, 'warning');
      } else {
        showAlert(
          el.lookupFeedback,
          err.message || 'Jewellery ID not found. Please check the ID or contact the administrator.',
          'danger'
        );
      }
    }
  }

  // Autocomplete with design thumbnails
  let searchTimer = null;

  function hideAutocomplete() {
    el.autocompleteList.classList.add('hidden');
    el.autocompleteList.innerHTML = '';
    state.autocompleteItems = [];
    state.autocompleteIndex = -1;
  }

  function renderAutocomplete(items) {
    state.autocompleteItems = items;
    state.autocompleteIndex = -1;
    if (!items || items.length === 0) {
      hideAutocomplete();
      return;
    }

    el.autocompleteList.innerHTML = '';
    items.forEach((item, index) => {
      const li = document.createElement('li');
      li.className = 'autocomplete-item';
      li.setAttribute('role', 'option');
      li.dataset.index = String(index);

      const left = document.createElement('div');
      left.className = 'autocomplete-main';

      const thumb = document.createElement('img');
      thumb.className = 'autocomplete-thumb';
      thumb.src = item.image_url || `/api/images/designs/${encodeURIComponent(item.jewellery_code)}.svg`;
      thumb.alt = item.jewellery_name;

      const codeSpan = document.createElement('span');
      codeSpan.className = 'code-badge';
      codeSpan.textContent = item.jewellery_code;

      const nameStrong = document.createElement('strong');
      nameStrong.textContent = item.jewellery_name;

      const puritySpan = document.createElement('span');
      puritySpan.className = 'category-badge';
      puritySpan.textContent = `${item.category} • ${item.purity}`;

      left.append(thumb, codeSpan, nameStrong, puritySpan);

      const meta = document.createElement('span');
      meta.className = 'autocomplete-meta';
      const makingLabel =
        item.making_charge_type === 'fixed'
          ? `${formatINR(item.making_charge)} fixed`
          : `${formatINR(item.making_charge)}/g`;
      meta.textContent = `${makingLabel} • ${item.wastage_percentage}% wastage`;

      li.append(left, meta);
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        hideAutocomplete();
        lookupJewelleryByCode(item.jewellery_code);
      });
      el.autocompleteList.appendChild(li);
    });
    el.autocompleteList.classList.remove('hidden');
  }

  async function fetchAutocompleteSuggestions(query) {
    const q = String(query || '').trim();
    if (!q) {
      hideAutocomplete();
      return;
    }
    try {
      const data = await apiFetch(`/api/jewellery/search?q=${encodeURIComponent(q)}&limit=8`);
      renderAutocomplete(data.products || []);
    } catch {
      hideAutocomplete();
    }
  }

  function setFieldError(inputId, message) {
    const errEl = document.getElementById(`err-${inputId}`);
    if (!errEl) return;
    if (message) {
      errEl.textContent = message;
      errEl.classList.remove('hidden');
    } else {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }

  function recalculate() {
    const weight = Number(el.calcWeight.value);
    const goldRate = Number(el.calcGoldRate.value);
    const makingCharge = Number(el.calcMakingCharge.value);
    const makingType = el.calcMakingType.value;
    const wastagePct = Number(el.calcWastage.value);
    const taxPct = Number(el.calcTax.value);
    const stoneRaw = el.calcStoneCharge.value;
    const additionalRaw = el.calcAdditionalCharge.value;
    const stoneCharge = stoneRaw === '' ? 0 : Number(stoneRaw);
    const additionalCharge = additionalRaw === '' ? 0 : Number(additionalRaw);

    const errors = [];
    [
      'calcWeight',
      'calcGoldRate',
      'calcMakingCharge',
      'calcWastage',
      'calcTax',
      'calcStoneCharge',
      'calcAdditionalCharge',
    ].forEach((id) => setFieldError(id, ''));

    if (!Number.isFinite(weight) || weight <= 0) {
      const msg = 'Enter a valid gold weight > 0 g.';
      setFieldError('calcWeight', msg);
      errors.push(msg);
    }
    if (!Number.isFinite(goldRate) || goldRate < 0 || el.calcGoldRate.value === '') {
      const msg = 'Enter a valid gold rate >= 0.';
      setFieldError('calcGoldRate', msg);
      errors.push(msg);
    }
    if (!Number.isFinite(makingCharge) || makingCharge < 0 || el.calcMakingCharge.value === '') {
      const msg = 'Making charge must be >= 0.';
      setFieldError('calcMakingCharge', msg);
      errors.push(msg);
    }
    if (!Number.isFinite(wastagePct) || wastagePct < 0 || wastagePct > 100 || el.calcWastage.value === '') {
      const msg = 'Wastage must be between 0% and 100%.';
      setFieldError('calcWastage', msg);
      errors.push(msg);
    }
    if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 100 || el.calcTax.value === '') {
      const msg = 'Tax must be between 0% and 100%.';
      setFieldError('calcTax', msg);
      errors.push(msg);
    }
    if (!Number.isFinite(stoneCharge) || stoneCharge < 0) {
      const msg = 'Stone charge must be >= 0.';
      setFieldError('calcStoneCharge', msg);
      errors.push(msg);
    }
    if (!Number.isFinite(additionalCharge) || additionalCharge < 0) {
      const msg = 'Additional charges must be >= 0.';
      setFieldError('calcAdditionalCharge', msg);
      errors.push(msg);
    }

    if (errors.length > 0) {
      showAlert(el.calcValidationBanner, errors[0], 'danger');
      el.generateInvoiceBtn.disabled = true;
      state.lastCalculation = null;
      return;
    }

    showAlert(el.calcValidationBanner, '');
    el.generateInvoiceBtn.disabled = false;

    const goldAmount = round2(goldRate * weight);
    const makingChargeAmount = round2(
      makingType === 'fixed' ? makingCharge : makingCharge * weight
    );
    const wastageAmount = round2((goldAmount * wastagePct) / 100);
    const subtotal = round2(
      goldAmount + makingChargeAmount + wastageAmount + stoneCharge + additionalCharge
    );
    const taxAmount = round2((subtotal * taxPct) / 100);
    const finalCost = round2(subtotal + taxAmount);

    el.outGoldAmount.textContent = formatINR(goldAmount);
    el.outMakingAmount.textContent = formatINR(makingChargeAmount);
    el.outWastageAmount.textContent = formatINR(wastageAmount);
    el.outStoneAmount.textContent = formatINR(stoneCharge);
    el.outAdditionalAmount.textContent = formatINR(additionalCharge);
    el.outSubtotal.textContent = formatINR(subtotal);
    el.outTaxAmount.textContent = formatINR(taxAmount);
    el.outFinalCost.textContent = formatINR(finalCost);

    el.formulaGoldMeta.textContent = `${formatINR(goldRate)} × ${weight} g`;
    el.formulaMakingMeta.textContent =
      makingType === 'fixed' ? 'Fixed fee' : `${formatINR(makingCharge)} × ${weight} g`;
    el.formulaWastageMeta.textContent = `${wastagePct}% of ${formatINR(goldAmount)}`;
    el.formulaTaxMeta.textContent = `${taxPct}% of ${formatINR(subtotal)}`;

    state.lastCalculation = {
      itemName: el.calcItemName.value.trim() || 'Gold Ornament',
      jewelleryCode: state.selectedProduct ? state.selectedProduct.jewellery_code : 'CUSTOM',
      category: state.selectedProduct ? state.selectedProduct.category : 'Custom',
      purity: el.calcPurity.value,
      weight,
      goldRate,
      makingCharge,
      makingType,
      wastagePct,
      taxPct,
      stoneCharge: round2(stoneCharge),
      additionalCharge: round2(additionalCharge),
      goldAmount,
      makingChargeAmount,
      wastageAmount,
      subtotal,
      taxAmount,
      finalCost,
    };
  }

  // Invoice Modal + Persist to billing_records
  async function openInvoiceModal() {
    if (!state.lastCalculation) return;
    const c = state.lastCalculation;
    const now = new Date();
    const invNum = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}${String(now.getDate()).padStart(2, '0')}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`;

    const custName = el.customerName.value.trim() || 'Walk-in Customer';
    const custPhone = el.customerPhone.value.trim() || '';

    document.getElementById('invNumber').textContent = invNum;
    document.getElementById('invDate').textContent = now.toLocaleString('en-IN');
    document.getElementById('invCustomerName').textContent = custName;
    document.getElementById('invCustomerPhone').textContent = custPhone || 'No phone provided';
    document.getElementById('invProductTitle').textContent = `${c.jewelleryCode} — ${c.itemName}`;
    document.getElementById('invProductMeta').textContent = `Category: ${c.category} • Purity: ${c.purity} • Weight: ${c.weight} g`;

    const lineItemsBody = document.getElementById('invLineItems');
    lineItemsBody.innerHTML = '';
    const rows = [
      ['Gold Value', `${c.weight} g × ${formatINR(c.goldRate)}/g (${c.purity})`, formatINR(c.goldAmount)],
      [
        'Making Charges',
        c.makingType === 'fixed' ? 'Fixed ornament charge' : `${c.weight} g × ${formatINR(c.makingCharge)}/g`,
        formatINR(c.makingChargeAmount),
      ],
      ['Wastage Charges', `${c.wastagePct}% on gold amount`, formatINR(c.wastageAmount)],
      ['Stone Charge', 'Gemstone / studding charges', formatINR(c.stoneCharge)],
      ['Additional Charges', 'Hallmark / ancillary charges', formatINR(c.additionalCharge)],
    ];
    rows.forEach(([title, detail, amount]) => {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      td1.textContent = title;
      const td2 = document.createElement('td');
      td2.textContent = detail;
      const td3 = document.createElement('td');
      td3.className = 'text-right';
      td3.textContent = amount;
      tr.append(td1, td2, td3);
      lineItemsBody.appendChild(tr);
    });

    document.getElementById('invSubtotal').textContent = formatINR(c.subtotal);
    document.getElementById('invTaxLabel').textContent = `Tax / GST (${c.taxPct}%)`;
    document.getElementById('invTaxAmount').textContent = formatINR(c.taxAmount);
    document.getElementById('invGrandTotal').textContent = formatINR(c.finalCost);
    document.getElementById('invRateSource').textContent = state.goldRates.source || 'Live Feed';

    el.invoiceModalBackdrop.classList.remove('hidden');

    // Persist invoice record to database
    try {
      await apiFetch('/api/billing', {
        method: 'POST',
        body: JSON.stringify({
          invoice_number: invNum,
          jewellery_code: c.jewelleryCode,
          jewellery_name: c.itemName,
          category: c.category,
          purity: c.purity,
          weight_grams: c.weight,
          gold_rate: c.goldRate,
          making_charge: c.makingCharge,
          making_charge_type: c.makingType,
          wastage_percentage: c.wastagePct,
          stone_charge: c.stoneCharge,
          additional_charge: c.additionalCharge,
          tax_percentage: c.taxPct,
          customer_name: custName,
          customer_phone: custPhone,
          rate_source: state.goldRates.source || 'Live Feed',
        }),
      });
    } catch {
      // Invoice preview still opens even if billing log fails
    }
  }

  function downloadInvoiceHtml() {
    const content = document.getElementById('invoicePrintableArea').outerHTML;
    const invNum = document.getElementById('invNumber').textContent || 'invoice';
    const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${invNum} - Aurum Atelier</title>
<style>
  body { font-family: 'Segoe UI', sans-serif; padding: 24px; color: #231b12; max-width: 780px; margin: auto; }
  .invoice-top { display: flex; justify-content: space-between; border-bottom: 2px solid #b8862d; padding-bottom: 12px; margin-bottom: 16px; }
  .invoice-brand { font-family: Georgia, serif; font-size: 22px; font-weight: bold; color: #8e641b; }
  .invoice-parties { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: #fcf8ee; border: 1px solid #e6d6b5; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
  .invoice-label { display: block; font-size: 11px; text-transform: uppercase; color: #847563; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 10px 8px; border-bottom: 1px solid #ece4d4; text-align: left; }
  th { background: #f8f1e1; font-size: 12px; text-transform: uppercase; }
  .text-right { text-align: right; }
  .invoice-grand-row td { background: #2b2014; color: #f6dc9c; font-size: 16px; }
  .invoice-footer-note { margin-top: 18px; font-size: 12px; color: #847563; text-align: center; }
</style>
</head>
<body>${content}</body>
</html>`;
    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invNum}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Lightbox Image Preview
  function openLightbox(product, allowSelect = true) {
    state.lightboxProduct = product;
    el.lightboxTitle.textContent = product.jewellery_name;
    el.lightboxImg.src =
      product.image_url || `/api/images/designs/${encodeURIComponent(product.jewellery_code)}.svg`;
    el.lightboxImg.alt = product.jewellery_name;
    el.lightboxCode.textContent = product.jewellery_code;
    el.lightboxCategory.textContent = `${product.category}${
      product.subcategory ? ' • ' + product.subcategory : ''
    } • ${product.purity}`;
    const isUploaded = product.image_source === 'uploaded';
    const ref = !isUploaded && product.reference_image ? product.reference_image : null;
    if (ref) el.lightboxImg.src = ref.url;
    renderCredit(el.lightboxCredit, ref);
    el.lightboxSource.textContent = isUploaded
      ? 'Uploaded Shop Photograph'
      : ref
        ? 'Reference Photograph'
        : 'No photo yet';
    el.lightboxSource.className = `img-source-pill ${isUploaded ? 'is-uploaded' : ''}`;
    el.lightboxDesc.textContent = product.description || '';
    el.lightboxSelectBtn.classList.toggle('hidden', !allowSelect);
    el.lightboxModalBackdrop.classList.remove('hidden');
  }

  function closeLightbox() {
    el.lightboxModalBackdrop.classList.add('hidden');
    state.lightboxProduct = null;
  }

  // Categories & Browse Catalogue
  async function loadCategories() {
    try {
      const data = await apiFetch('/api/categories');
      state.categories = data.categories || [];
      renderCategorySelects();
      renderCategoryPills();
    } catch {
      // ignore non-fatal
    }
  }

  function renderCategorySelects() {
    const populateSelect = (selectEl, includeAll = true) => {
      const current = selectEl.value;
      selectEl.innerHTML = '';
      if (includeAll) {
        const opt = document.createElement('option');
        opt.value = 'all';
        opt.textContent = 'All Categories';
        selectEl.appendChild(opt);
      }
      state.categories.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat.name;
        opt.textContent = includeAll
          ? `${cat.name} (${cat.active_count ?? cat.product_count ?? 0})`
          : cat.name;
        selectEl.appendChild(opt);
      });
      if (current && [...selectEl.options].some((o) => o.value === current)) {
        selectEl.value = current;
      }
    };

    populateSelect(el.catalogueCategorySelect, true);
    populateSelect(el.adminCategoryFilter, true);
    populateSelect(el.bulkFetchCategory, true);
    populateSelect(el.autoImgCategoryFilter, true);
    populateSelect(el.prodCategory, false);
  }

  function renderCategoryPills() {
    el.categoryNavBar.innerHTML = '';
    const totalActive = state.categories.reduce(
      (sum, c) => sum + Number(c.active_count ?? c.product_count ?? 0),
      0
    );

    const makePill = (label, value, count) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `category-pill ${state.catalogue.category === value ? 'active' : ''}`;
      btn.innerHTML = `<strong></strong> <span></span>`;
      btn.querySelector('strong').textContent = label;
      btn.querySelector('span').textContent = `(${count})`;
      btn.addEventListener('click', () => {
        state.catalogue.category = value;
        state.catalogue.subcategory = 'all';
        state.catalogue.page = 1;
        el.catalogueCategorySelect.value = value;
        renderCategoryPills();
        loadSubcategories(value).then(loadCatalogue);
      });
      return btn;
    };

    el.categoryNavBar.appendChild(makePill('All Categories', 'all', totalActive));
    state.categories.forEach((cat) => {
      el.categoryNavBar.appendChild(
        makePill(cat.name, cat.name, cat.active_count ?? cat.product_count ?? 0)
      );
    });
  }

  async function loadSubcategories(category) {
    try {
      const qs = category && category !== 'all' ? `?category=${encodeURIComponent(category)}` : '';
      const data = await apiFetch(`/api/subcategories${qs}`);
      const subs = data.subcategories || [];
      el.catalogueSubcategorySelect.innerHTML = '<option value="all">All Styles / Subcategories</option>';
      subs.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        el.catalogueSubcategorySelect.appendChild(opt);
      });
      el.catalogueSubcategorySelect.value = state.catalogue.subcategory;
    } catch {
      // ignore
    }
  }

  async function loadCatalogue() {
    const params = new URLSearchParams({
      category: state.catalogue.category,
      subcategory: state.catalogue.subcategory,
      purity: state.catalogue.purity,
      search: state.catalogue.search,
      page: String(state.catalogue.page),
      pageSize: String(state.catalogue.pageSize),
    });

    try {
      const data = await apiFetch(`/api/jewellery?${params.toString()}`);
      state.catalogue.items = data.items || [];
      state.catalogue.total = data.total || 0;
      state.catalogue.page = data.page || 1;
      state.catalogue.totalPages = data.totalPages || 1;
      renderCatalogueGrid();
      renderPagination(el.cataloguePagination, state.catalogue, (nextPage) => {
        state.catalogue.page = nextPage;
        loadCatalogue();
      });
    } catch (err) {
      el.catalogueGrid.innerHTML = `<div class="alert alert-danger">Failed to load catalogue: ${err.message}</div>`;
    }
  }

  const refCache = {}; // code -> reference image info (server also caches for 1 hour)

  function renderCatalogueGrid() {
    const { items, total } = state.catalogue;
    el.catalogueResultCount.textContent = `${total} Designs`;
    el.catalogueGrid.innerHTML = '';

    if (items.length === 0) {
      el.catalogueGrid.innerHTML =
        '<p class="muted-text">No active jewellery designs match the selected filters.</p>';
      return;
    }

    items.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'catalogue-item-card';

      const mediaBtn = document.createElement('button');
      mediaBtn.type = 'button';
      mediaBtn.className = 'catalogue-card-media';
      mediaBtn.title = 'Click to preview full image';
      const img = document.createElement('img');
      img.src = p.image_url || `/api/images/designs/${encodeURIComponent(p.jewellery_code)}.svg`;
      img.alt = p.jewellery_name;
      img.loading = 'lazy';
      const srcPill = document.createElement('span');
      const isUploaded = p.image_source === 'uploaded';
      srcPill.className = `img-source-pill ${isUploaded ? 'is-uploaded' : ''}`;
      srcPill.textContent = isUploaded ? 'Shop Photo' : 'No photo';
      mediaBtn.append(img, srcPill);
      mediaBtn.addEventListener('click', () => openLightbox(p, true));

      const top = document.createElement('div');
      const badges = document.createElement('div');
      badges.className = 'selected-badges';
      badges.innerHTML = `<span class="code-badge"></span><span class="purity-badge"></span><span class="category-badge"></span>`;
      badges.children[0].textContent = p.jewellery_code;
      badges.children[1].textContent = p.purity;
      badges.children[2].textContent = p.subcategory || p.category;

      const title = document.createElement('h3');
      title.textContent = p.jewellery_name;

      const specs = document.createElement('div');
      specs.className = 'catalogue-item-specs';
      const makingStr =
        p.making_charge_type === 'fixed'
          ? `${formatINR(p.making_charge)} Fixed`
          : `${formatINR(p.making_charge)}/g`;
      specs.innerHTML = `
        <div><span>Making:</span> <strong></strong></div>
        <div><span>Wastage:</span> <strong></strong></div>
        <div><span>Tax:</span> <strong></strong></div>
        <div><span>Stone/Addl:</span> <strong></strong></div>
      `;
      specs.querySelectorAll('strong')[0].textContent = makingStr;
      specs.querySelectorAll('strong')[1].textContent = `${p.wastage_percentage}%`;
      specs.querySelectorAll('strong')[2].textContent = `${p.tax_percentage}%`;
      specs.querySelectorAll('strong')[3].textContent = formatINR(
        Number(p.stone_charge) + Number(p.additional_charge)
      );

      top.append(badges, title);

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'btn btn-primary btn-sm';
      selectBtn.textContent = `Select Design (${p.jewellery_code})`;
      selectBtn.addEventListener('click', () => {
        switchTab('calculator');
        lookupJewelleryByCode(p.jewellery_code);
      });

      const credit = document.createElement('div');
      credit.className = 'photo-credit';
      card.append(mediaBtn, credit, top, specs, selectBtn);
      el.catalogueGrid.appendChild(card);
      card._ref = { product: p, img, srcPill, credit };
    });

    loadReferencePhotos();
  }

  // ---- Real reference photos: fetched after the grid renders so the catalogue is never blocked
  function renderCredit(target, ref) {
    target.textContent = '';
    if (!ref) return;
    const a = document.createElement('a');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (ref.sourceUrl) a.href = ref.sourceUrl;
    a.textContent = `Photo: ${ref.attribution || ref.provider}`;
    target.append(a, ` · ${ref.provider} · ${ref.license}`);
  }

  async function loadReferencePhotos() {
    const jobs = [...el.catalogueGrid.children]
      .map((c) => c._ref)
      .filter((r) => r && r.product.image_source !== 'uploaded');
    const token = (state.refToken = (state.refToken || 0) + 1);
    if (jobs.length === 0) {
      el.catalogueImageStatus.textContent = '';
      return;
    }
    let pending = jobs.length;
    el.catalogueImageStatus.textContent = 'Loading real jewellery photos…';

    const run = async ({ product, img, srcPill, credit }) => {
      try {
        const code = product.jewellery_code;
        if (!(code in refCache)) {
          const data = await apiFetch(`/api/images/reference/${encodeURIComponent(code)}`);
          refCache[code] = data.found ? data.image : null;
        }
        const ref = refCache[code];
        if (token !== state.refToken || !ref) return;
        // Preload first so a broken link keeps the placeholder instead of a broken image
        await new Promise((resolve, reject) => {
          const pre = new Image();
          pre.onload = resolve;
          pre.onerror = reject;
          pre.src = ref.url;
        });
        if (token !== state.refToken) return;
        img.src = ref.url;
        img.referrerPolicy = 'no-referrer';
        srcPill.textContent = 'Reference Photo';
        renderCredit(credit, ref);
        product.reference_image = ref;
      } catch {
        /* keep the placeholder */
      } finally {
        if (token === state.refToken && --pending === 0) {
          el.catalogueImageStatus.textContent = '';
        }
      }
    };

    // 4 at a time so we never flood the server or the image hosts
    const queue = [...jobs];
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length) await run(queue.shift());
      })
    );
  }

  function renderPagination(container, pageState, onPageChange) {
    container.innerHTML = '';
    const { page, totalPages, total, pageSize } = pageState;
    if (total === 0) return;

    const start = (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, total);

    const info = document.createElement('span');
    info.className = 'muted-text';
    info.textContent = `Showing ${start}–${end} of ${total} designs (Page ${page} of ${totalPages})`;

    const controls = document.createElement('div');
    controls.className = 'pagination-controls';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'page-btn';
    prevBtn.textContent = 'Prev';
    prevBtn.disabled = page <= 1;
    prevBtn.addEventListener('click', () => onPageChange(page - 1));
    controls.appendChild(prevBtn);

    const maxButtons = 5;
    let startPage = Math.max(1, page - 2);
    let endPage = Math.min(totalPages, startPage + maxButtons - 1);
    if (endPage - startPage < maxButtons - 1) {
      startPage = Math.max(1, endPage - maxButtons + 1);
    }

    for (let p = startPage; p <= endPage; p++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `page-btn ${p === page ? 'active' : ''}`;
      btn.textContent = String(p);
      btn.addEventListener('click', () => onPageChange(p));
      controls.appendChild(btn);
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'page-btn';
    nextBtn.textContent = 'Next';
    nextBtn.disabled = page >= totalPages;
    nextBtn.addEventListener('click', () => onPageChange(page + 1));
    controls.appendChild(nextBtn);

    container.append(info, controls);
  }

  // Admin Session, Dashboard & Subtabs
  async function checkAdminSession() {
    try {
      const data = await apiFetch('/api/admin/session');
      state.admin.authenticated = Boolean(data.authenticated);
      state.admin.username = data.username || null;
      state.admin.storageMode = data.storageMode || 'sqlite';
      renderAdminAuthState();
    } catch {
      state.admin.authenticated = false;
      renderAdminAuthState();
    }
  }

  function renderAdminAuthState() {
    const authed = state.admin.authenticated;
    el.adminLoginView.classList.toggle('hidden', authed);
    el.adminDashboardView.classList.toggle('hidden', !authed);
    el.adminNavBadge.classList.toggle('hidden', !authed);
    if (authed) {
      el.adminUserDisplay.textContent = state.admin.username || 'admin';
      el.adminDbModeBadge.textContent =
        state.admin.storageMode === 'supabase'
          ? 'Supabase PostgreSQL + Storage'
          : 'Local SQLite + File Storage';
      loadAdminDashboardData();
    }
  }

  function switchAdminSubtab(subtab) {
    state.admin.subtab = subtab;
    el.subtabBtns.forEach((b) => b.classList.toggle('active', b.dataset.subtab === subtab));
    document.querySelectorAll('.admin-subpanel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `subtab-${subtab}`);
    });
    if (subtab === 'categories') loadAdminCategories();
    if (subtab === 'billing') loadAdminBilling();
    if (subtab === 'auto-images') {
      loadAutoImageProviders();
      loadAutoImageQueue();
    }
  }

  async function loadAdminDashboardData() {
    await Promise.all([loadCategories(), loadAdminStats(), loadAdminProducts()]);
    if (state.admin.subtab === 'categories') await loadAdminCategories();
    if (state.admin.subtab === 'billing') await loadAdminBilling();
    if (state.admin.subtab === 'auto-images') {
      await Promise.all([loadAutoImageProviders(), loadAutoImageQueue()]);
    }
  }

  async function loadAdminStats() {
    if (!state.admin.authenticated) return;
    try {
      const { stats } = await apiFetch('/api/admin/stats');
      el.statTotalCount.textContent = String(stats.total_products);
      el.statActiveInactive.textContent = `${stats.active_products} / ${stats.inactive_products}`;
      el.statCategoriesCount.textContent = String(stats.total_categories);
      el.statBillsCount.textContent = String(stats.total_bills);
      el.imgStatAvailable.textContent = String(stats.image_available ?? 0);
      el.imgStatMissing.textContent = String(stats.image_missing ?? 0);
      el.imgStatFailed.textContent = String(stats.image_failed ?? 0);
    } catch {
      // ignore
    }
  }

  async function loadAdminProducts() {
    if (!state.admin.authenticated) return;
    try {
      const params = new URLSearchParams({
        search: el.adminSearchInput.value.trim(),
        category: el.adminCategoryFilter.value || 'all',
        status: el.adminStatusFilter.value || 'all',
        purity: el.adminPurityFilter.value || 'all',
        page: String(state.admin.page),
        pageSize: String(state.admin.pageSize),
      });
      const data = await apiFetch(`/api/admin/jewellery?${params.toString()}`);
      state.admin.products = data.products || [];
      state.admin.total = data.total || 0;
      state.admin.page = data.page || 1;
      state.admin.totalPages = data.totalPages || 1;
      renderAdminTable(state.admin.products);
      renderPagination(el.adminPagination, state.admin, (nextPage) => {
        state.admin.page = nextPage;
        loadAdminProducts();
      });
    } catch (err) {
      if (err.status === 401) {
        state.admin.authenticated = false;
        renderAdminAuthState();
      } else {
        showAlert(el.adminFeedbackBanner, err.message, 'danger');
      }
    }
  }

  function renderAdminTable(products) {
    el.adminTableBody.innerHTML = '';
    if (products.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 10;
      td.className = 'muted-text';
      td.textContent = 'No jewellery designs match the current filters.';
      tr.appendChild(td);
      el.adminTableBody.appendChild(tr);
      return;
    }

    products.forEach((p) => {
      const tr = document.createElement('tr');

      const tdImg = document.createElement('td');
      const img = document.createElement('img');
      img.className = 'table-thumb';
      img.src = p.image_url || `/api/images/designs/${encodeURIComponent(p.jewellery_code)}.svg`;
      img.alt = p.jewellery_name;
      img.addEventListener('click', () => openLightbox(p, false));
      tdImg.appendChild(img);

      const tdCode = document.createElement('td');
      const codeBadge = document.createElement('span');
      codeBadge.className = 'code-badge';
      codeBadge.textContent = p.jewellery_code;
      tdCode.appendChild(codeBadge);

      const tdName = document.createElement('td');
      const nameStrong = document.createElement('strong');
      nameStrong.textContent = p.jewellery_name;
      const catSmall = document.createElement('div');
      catSmall.className = 'muted-text';
      catSmall.textContent = `${p.category}${p.subcategory ? ' • ' + p.subcategory : ''}`;
      tdName.append(nameStrong, catSmall);

      const tdPurity = document.createElement('td');
      const purityBadge = document.createElement('span');
      purityBadge.className = 'purity-badge';
      purityBadge.textContent = p.purity;
      tdPurity.appendChild(purityBadge);

      const tdMaking = document.createElement('td');
      tdMaking.textContent =
        p.making_charge_type === 'fixed'
          ? `${formatINR(p.making_charge)} (Fixed)`
          : `${formatINR(p.making_charge)} / g`;

      const tdWastage = document.createElement('td');
      tdWastage.textContent = `${p.wastage_percentage}%`;

      const tdTax = document.createElement('td');
      tdTax.textContent = `${p.tax_percentage}%`;

      const tdExtra = document.createElement('td');
      tdExtra.textContent = `${formatINR(p.stone_charge)} / ${formatINR(p.additional_charge)}`;

      const tdStatus = document.createElement('td');
      const statusBtn = document.createElement('button');
      statusBtn.type = 'button';
      statusBtn.className = `status-toggle-btn ${p.is_active ? 'is-active' : 'is-inactive'}`;
      statusBtn.textContent = p.is_active ? 'Active' : 'Inactive';
      statusBtn.addEventListener('click', () => toggleProductStatus(p));
      tdStatus.appendChild(statusBtn);

      const tdActions = document.createElement('td');
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'table-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-outline btn-xs';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openProductModal(p));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-xs';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => openDeleteModal(p));

      actionsWrap.append(editBtn, delBtn);
      tdActions.appendChild(actionsWrap);

      tr.append(
        tdImg,
        tdCode,
        tdName,
        tdPurity,
        tdMaking,
        tdWastage,
        tdTax,
        tdExtra,
        tdStatus,
        tdActions
      );
      el.adminTableBody.appendChild(tr);
    });
  }

  // Categories Admin
  async function loadAdminCategories() {
    try {
      const data = await apiFetch('/api/admin/categories');
      state.admin.categories = data.categories || [];
      el.adminCategoriesBody.innerHTML = '';
      state.admin.categories.forEach((cat) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><strong></strong></td><td><span class="code-badge"></span></td><td></td><td></td><td class="muted-text"></td>`;
        tr.querySelector('strong').textContent = cat.name;
        tr.querySelector('.code-badge').textContent = cat.id_prefix;
        tr.children[2].textContent = String(cat.product_count ?? 0);
        tr.children[3].textContent = String(cat.active_count ?? 0);
        tr.children[4].textContent = cat.description || '';
        el.adminCategoriesBody.appendChild(tr);
      });
    } catch (err) {
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
    }
  }

  // Billing History Admin
  async function loadAdminBilling() {
    try {
      const data = await apiFetch('/api/admin/billing?limit=50');
      state.admin.billingRecords = data.records || [];
      el.adminBillingBody.innerHTML = '';
      if (state.admin.billingRecords.length === 0) {
        el.adminBillingBody.innerHTML =
          '<tr><td colspan="8" class="muted-text">No invoices generated yet.</td></tr>';
        return;
      }
      state.admin.billingRecords.forEach((b) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><strong></strong></td><td></td><td></td><td></td><td></td><td></td><td></td><td><strong></strong></td>`;
        tr.children[0].querySelector('strong').textContent = b.invoice_number;
        tr.children[1].textContent = new Date(b.created_at).toLocaleString('en-IN');
        tr.children[2].textContent = b.customer_name + (b.customer_phone ? ` (${b.customer_phone})` : '');
        tr.children[3].textContent = `${b.jewellery_code} — ${b.jewellery_name} (${b.purity})`;
        tr.children[4].textContent = `${b.weight_grams} g`;
        tr.children[5].textContent = formatINR(b.subtotal);
        tr.children[6].textContent = formatINR(b.tax_amount);
        tr.children[7].querySelector('strong').textContent = formatINR(b.final_cost);
        el.adminBillingBody.appendChild(tr);
      });
    } catch (err) {
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
    }
  }

  // Auto Fetch Images & Candidate Selection
  async function loadAutoImageProviders() {
    try {
      const data = await apiFetch('/api/admin/images/providers');
      const providers = data.providers || [];
      const names = providers.map((p) => `${p.name} (${p.license})`).join(' • ');
      el.activeImageProvidersBar.textContent = `Authorized Providers Active: ${names}`;
    } catch {
      el.activeImageProvidersBar.textContent = 'Authorized Image Providers Ready';
    }
  }

  async function loadAutoImageQueue() {
    if (!state.admin.authenticated) return;
    try {
      const params = new URLSearchParams({
        search: el.autoImgSearchInput.value.trim(),
        category: el.autoImgCategoryFilter.value || 'all',
        imageStatus: el.autoImgStatusFilter.value || 'all',
        page: String(state.admin.autoImages.page),
        pageSize: String(state.admin.autoImages.pageSize),
      });
      const data = await apiFetch(`/api/admin/jewellery?${params.toString()}`);
      state.admin.autoImages.items = data.products || [];
      state.admin.autoImages.total = data.total || 0;
      state.admin.autoImages.page = data.page || 1;
      state.admin.autoImages.totalPages = data.totalPages || 1;
      renderAutoImageTable(state.admin.autoImages.items);
      renderPagination(el.autoImgPagination, state.admin.autoImages, (nextPage) => {
        state.admin.autoImages.page = nextPage;
        loadAutoImageQueue();
      });
    } catch (err) {
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
    }
  }

  function renderAutoImageTable(items) {
    el.autoImgTableBody.innerHTML = '';
    if (!items || items.length === 0) {
      el.autoImgTableBody.innerHTML =
        '<tr><td colspan="5" class="muted-text">No jewellery designs match the selected image filter.</td></tr>';
      return;
    }

    items.forEach((p) => {
      const tr = document.createElement('tr');

      // 1. Preview
      const tdImg = document.createElement('td');
      const img = document.createElement('img');
      img.className = 'table-thumb';
      img.src = p.image_url || `/api/images/designs/${encodeURIComponent(p.jewellery_code)}.svg`;
      img.alt = p.jewellery_name;
      img.addEventListener('click', () => openLightbox(p, false));
      tdImg.appendChild(img);

      // 2. Code & Name
      const tdInfo = document.createElement('td');
      const codeSpan = document.createElement('span');
      codeSpan.className = 'code-badge';
      codeSpan.textContent = p.jewellery_code;
      const nameDiv = document.createElement('div');
      nameDiv.innerHTML = '<strong></strong>';
      nameDiv.querySelector('strong').textContent = p.jewellery_name;
      const catDiv = document.createElement('div');
      catDiv.className = 'muted-text';
      catDiv.textContent = `${p.category}${p.subcategory ? ' • ' + p.subcategory : ''}`;
      tdInfo.append(codeSpan, nameDiv, catDiv);

      // 3. Status & License
      const tdStatus = document.createElement('td');
      const chip = document.createElement('span');
      const st = p.image_status || 'missing';
      chip.className = `img-stat-chip status-${st}`;
      chip.textContent = st === 'available' ? 'Available' : st === 'failed' ? 'Failed' : 'Missing';
      const metaDiv = document.createElement('div');
      metaDiv.className = 'muted-text';
      if (st === 'available') {
        metaDiv.textContent = [p.image_provider, p.image_license].filter(Boolean).join(' • ') || 'Stored photo';
      } else if (st === 'failed') {
        metaDiv.textContent = p.image_fetch_error || 'No suitable photo found; placeholder retained.';
      } else {
        metaDiv.textContent = 'No photo yet';
      }
      tdStatus.append(chip, metaDiv);

      // 4. Editable Query Input
      const tdQuery = document.createElement('td');
      const queryInput = document.createElement('input');
      queryInput.type = 'text';
      queryInput.className = 'inline-query-input';
      queryInput.value = p.suggested_query || p.image_search_query || `${p.jewellery_name} gold jewellery`;
      tdQuery.appendChild(queryInput);

      // 5. Actions
      const tdActions = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'table-actions';

      const fetchBtn = document.createElement('button');
      fetchBtn.type = 'button';
      fetchBtn.className = st === 'available' ? 'btn btn-outline btn-xs' : 'btn btn-primary btn-xs';
      fetchBtn.textContent =
        st === 'available' ? 'Replace Image' : st === 'failed' ? 'Retry Search' : 'Fetch Image';
      fetchBtn.addEventListener('click', () => {
        openImageCandidatesModal(p, queryInput.value.trim());
      });

      const uploadLabel = document.createElement('label');
      uploadLabel.className = 'btn btn-ghost btn-xs file-upload-label';
      uploadLabel.textContent = 'Upload';
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/png,image/jpeg,image/webp';
      fileInput.className = 'sr-only';
      fileInput.addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) await uploadManualFileForProduct(p, f);
        e.target.value = '';
      });
      uploadLabel.appendChild(fileInput);

      wrap.append(fetchBtn, uploadLabel);
      tdActions.appendChild(wrap);

      tr.append(tdImg, tdInfo, tdStatus, tdQuery, tdActions);
      el.autoImgTableBody.appendChild(tr);
    });
  }

  async function uploadManualFileForProduct(product, file) {
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      await apiFetch('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          jewellery_code: product.jewellery_code,
          filename: file.name,
          mimeType: file.type,
          base64,
        }),
      });
      showAlert(
        el.adminFeedbackBanner,
        `Uploaded photograph for ${product.jewellery_code} (${product.jewellery_name}).`,
        'success'
      );
      await loadAdminDashboardData();
      if (!el.imageCandidatesModalBackdrop.classList.contains('hidden')) {
        closeImageCandidatesModal();
      }
    } catch (err) {
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
    }
  }

  function closeImageCandidatesModal() {
    el.imageCandidatesModalBackdrop.classList.add('hidden');
    state.admin.autoImages.activeProduct = null;
  }

  async function openImageCandidatesModal(product, customQuery = '') {
    state.admin.autoImages.activeProduct = product;
    const q = customQuery || product.suggested_query || product.image_search_query || product.jewellery_name;
    el.candidatesModalTitle.textContent = `Fetch Photograph for ${product.jewellery_code}`;
    el.candidatesModalSubtitle.textContent = `${product.jewellery_name} (${product.category}${
      product.subcategory ? ' • ' + product.subcategory : ''
    })`;
    el.candidatesQueryInput.value = q;
    el.candidatesGrid.innerHTML = '<p class="muted-text">Searching authorized image providers...</p>';
    showAlert(el.candidatesFeedback, '');
    el.imageCandidatesModalBackdrop.classList.remove('hidden');

    await searchImageCandidates(product, q);
  }

  async function searchImageCandidates(product, query) {
    el.retryCandidatesSearchBtn.disabled = true;
    el.retryCandidatesSearchBtn.textContent = 'Searching...';
    el.candidatesGrid.innerHTML = '<p class="muted-text">Searching authorized image providers...</p>';
    showAlert(el.candidatesFeedback, '');

    try {
      const res = await apiFetch('/api/admin/images/search', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          query,
          limit: 8,
        }),
      });

      state.admin.autoImages.currentQuery = res.query;
      el.candidatesQueryInput.value = res.query;
      renderImageCandidates(res.candidates || [], res.errors || []);
      await Promise.all([loadAdminStats(), loadAutoImageQueue()]);
    } catch (err) {
      el.candidatesGrid.innerHTML = '';
      showAlert(el.candidatesFeedback, `Search failed: ${err.message}`, 'danger');
    } finally {
      el.retryCandidatesSearchBtn.disabled = false;
      el.retryCandidatesSearchBtn.textContent = 'Retry Search';
    }
  }

  function renderImageCandidates(candidates, errors) {
    el.candidatesGrid.innerHTML = '';
    if (!candidates || candidates.length === 0) {
      const errDetail = errors.length ? ` (${errors[0]})` : '';
      showAlert(
        el.candidatesFeedback,
        `No suitable authorized photographs were found${errDetail}. The design keeps its "no photo" tile—try refining the search query above or click Manual Upload.`,
        'warning'
      );
      return;
    }

    candidates.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'candidate-card';

      const imgWrap = document.createElement('div');
      imgWrap.className = 'candidate-img-wrap';
      const img = document.createElement('img');
      img.src = c.previewUrl || c.downloadUrl;
      img.alt = c.title || 'Jewellery candidate';
      img.loading = 'lazy';

      const provBadge = document.createElement('span');
      provBadge.className = 'candidate-provider-badge';
      provBadge.textContent = c.provider;
      imgWrap.append(img, provBadge);

      if (c.alreadyUsedBy) {
        const usedBadge = document.createElement('span');
        usedBadge.className = 'candidate-used-badge';
        usedBadge.textContent = `Used by ${c.alreadyUsedBy}`;
        imgWrap.appendChild(usedBadge);
      }

      const body = document.createElement('div');
      body.className = 'candidate-body';

      const title = document.createElement('div');
      title.className = 'candidate-title';
      title.textContent = c.title || 'Jewellery Photograph';

      const meta = document.createElement('div');
      meta.className = 'candidate-meta';
      meta.textContent = `${c.license}${c.width ? ` • ${c.width}×${c.height}` : ''}`;

      const attr = document.createElement('div');
      attr.className = 'candidate-meta';
      attr.textContent = c.attribution ? `By: ${c.attribution}` : '';

      body.append(title, meta, attr);

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = c.alreadyUsedBy ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm';
      selectBtn.textContent = c.alreadyUsedBy ? `Assigned to ${c.alreadyUsedBy}` : 'Select Image';
      selectBtn.disabled = Boolean(c.alreadyUsedBy);
      selectBtn.addEventListener('click', () => selectImageCandidate(c, selectBtn));

      card.append(imgWrap, body, selectBtn);
      el.candidatesGrid.appendChild(card);
    });
  }

  async function selectImageCandidate(candidate, btnEl) {
    const product = state.admin.autoImages.activeProduct;
    if (!product) return;
    btnEl.disabled = true;
    btnEl.textContent = 'Saving...';
    showAlert(el.candidatesFeedback, '');

    try {
      const res = await apiFetch('/api/admin/images/select', {
        method: 'POST',
        body: JSON.stringify({
          product_id: product.id,
          candidate,
          query: el.candidatesQueryInput.value.trim(),
        }),
      });

      showAlert(
        el.adminFeedbackBanner,
        `Saved verified ${candidate.provider} photograph for ${res.product.jewellery_code} (${res.product.jewellery_name}).`,
        'success'
      );
      closeImageCandidatesModal();
      await loadAdminDashboardData();
      if (state.selectedProduct && state.selectedProduct.id === res.product.id) {
        applyProductToCalculator(res.product);
      }
    } catch (err) {
      btnEl.disabled = false;
      btnEl.textContent = 'Select Image';
      showAlert(el.candidatesFeedback, err.message, 'danger');
      await Promise.all([loadAdminStats(), loadAutoImageQueue()]);
    }
  }

  async function startBulkAutoFetch() {
    if (state.admin.autoImages.bulkRunning) return;
    state.admin.autoImages.bulkRunning = true;
    state.admin.autoImages.bulkStopRequested = false;

    el.startBulkFetchBtn.disabled = true;
    el.stopBulkFetchBtn.classList.remove('hidden');
    el.bulkFetchProgressWrap.classList.remove('hidden');
    el.bulkFetchProgressBar.style.width = '10%';

    const category = el.bulkFetchCategory.value || 'all';
    const imageStatus = el.bulkFetchScope.value || 'missing_or_failed';
    const limit = Number(el.bulkFetchBatchLimit.value || 10);

    el.bulkFetchProgressText.textContent = `Searching authorized providers for up to ${limit} designs...`;

    try {
      const res = await apiFetch('/api/admin/images/bulk-fetch', {
        method: 'POST',
        body: JSON.stringify({
          category,
          imageStatus,
          limit,
        }),
      });

      el.bulkFetchProgressBar.style.width = '100%';
      el.bulkFetchProgressText.textContent = `Processed ${res.processed} designs: ${res.succeeded} photos saved, ${res.failed} failed/unmatched (placeholders retained).`;
      showAlert(
        el.adminFeedbackBanner,
        `Bulk Auto-Fetch finished: ${res.succeeded} available, ${res.failed} failed out of ${res.processed} processed.`,
        res.succeeded > 0 ? 'success' : 'warning'
      );
      await loadAdminDashboardData();
    } catch (err) {
      el.bulkFetchProgressText.textContent = `Bulk fetch failed: ${err.message}`;
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
    } finally {
      state.admin.autoImages.bulkRunning = false;
      el.startBulkFetchBtn.disabled = false;
      el.stopBulkFetchBtn.classList.add('hidden');
    }
  }

  // Product Modal + Image Upload / Preview
  function updateModalImagePreview(url, source) {
    el.prodImageUrl.value = url;
    el.prodImageSource.value = source;
    el.prodImagePreview.src = url;
    el.prodImageStatusLabel.textContent =
      source === 'uploaded' ? 'Uploaded Product Photograph' : 'No photo yet';
  }

  async function openProductModal(product = null) {
    showAlert(el.productFormError, '');
    el.uploadImageStatus.textContent = '';
    await loadCategories();

    if (product) {
      state.admin.editingId = product.id;
      el.productModalTitle.textContent = `Edit ${product.jewellery_code}`;
      el.prodDbId.value = String(product.id);
      el.prodCategory.value = product.category;
      el.prodSubcategory.value = product.subcategory || '';
      el.prodCode.value = product.jewellery_code;
      el.prodName.value = product.jewellery_name;
      el.prodPurity.value = product.purity;
      el.prodMakingCharge.value = product.making_charge;
      el.prodMakingType.value = product.making_charge_type;
      el.prodWastage.value = product.wastage_percentage;
      el.prodTax.value = product.tax_percentage;
      el.prodStoneCharge.value = product.stone_charge;
      el.prodAdditionalCharge.value = product.additional_charge;
      el.prodDescription.value = product.description || '';
      el.prodIsActive.checked = Boolean(product.is_active);

      const imgUrl =
        product.image_url || `/api/images/designs/${encodeURIComponent(product.jewellery_code)}.svg`;
      updateModalImagePreview(imgUrl, product.image_source || 'illustrative');
    } else {
      state.admin.editingId = null;
      el.productModalTitle.textContent = 'Add New Jewellery Design';
      el.prodDbId.value = '';
      el.productForm.reset();
      if (state.categories.length > 0) {
        el.prodCategory.value = state.categories[0].name;
      }
      el.prodPurity.value = '22K';
      el.prodMakingType.value = 'per_gram';
      el.prodTax.value = '3';
      el.prodStoneCharge.value = '0';
      el.prodAdditionalCharge.value = '0';
      el.prodIsActive.checked = true;
      await generateNextIdIntoField();
      updateModalImagePreview(
        `/api/images/designs/${encodeURIComponent(el.prodCode.value)}.svg`,
        'illustrative'
      );
    }
    el.productModalBackdrop.classList.remove('hidden');
  }

  function closeProductModal() {
    el.productModalBackdrop.classList.add('hidden');
  }

  async function generateNextIdIntoField() {
    try {
      const cat = el.prodCategory.value || '';
      const data = await apiFetch(
        `/api/admin/next-id?category=${encodeURIComponent(cat)}`
      );
      el.prodCode.value = data.jewellery_code;
      if (el.prodImageSource.value !== 'uploaded') {
        updateModalImagePreview(
          `/api/images/designs/${encodeURIComponent(data.jewellery_code)}.svg`,
          'illustrative'
        );
      }
    } catch (err) {
      showAlert(el.productFormError, err.message, 'danger');
    }
  }

  async function handleImageFileUpload(file) {
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      showAlert(el.productFormError, 'Please select a PNG, JPEG, or WebP photograph.', 'danger');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showAlert(el.productFormError, 'Image file size must be 5 MB or less.', 'danger');
      return;
    }

    el.uploadImageStatus.textContent = 'Uploading photograph...';
    showAlert(el.productFormError, '');

    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read selected file'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch('/api/admin/upload-image', {
        method: 'POST',
        body: JSON.stringify({
          product_id: state.admin.editingId || null,
          jewellery_code: el.prodCode.value.trim().toUpperCase() || 'DESIGN',
          filename: file.name,
          mimeType: file.type,
          base64,
        }),
      });

      updateModalImagePreview(res.image_url, 'uploaded');
      el.uploadImageStatus.textContent = 'Photograph uploaded and linked to this design.';
    } catch (err) {
      el.uploadImageStatus.textContent = '';
      showAlert(el.productFormError, `Image upload failed: ${err.message}`, 'danger');
    }
  }

  async function saveProductFromModal(e) {
    e.preventDefault();
    showAlert(el.productFormError, '');

    const payload = {
      jewellery_code: el.prodCode.value.trim().toUpperCase(),
      jewellery_name: el.prodName.value.trim(),
      category: el.prodCategory.value.trim(),
      subcategory: el.prodSubcategory.value.trim(),
      image_url: el.prodImageUrl.value.trim(),
      image_source: el.prodImageSource.value || 'illustrative',
      purity: el.prodPurity.value,
      making_charge: Number(el.prodMakingCharge.value),
      making_charge_type: el.prodMakingType.value,
      wastage_percentage: Number(el.prodWastage.value),
      tax_percentage: Number(el.prodTax.value),
      stone_charge: el.prodStoneCharge.value === '' ? 0 : Number(el.prodStoneCharge.value),
      additional_charge:
        el.prodAdditionalCharge.value === '' ? 0 : Number(el.prodAdditionalCharge.value),
      description: el.prodDescription.value.trim(),
      is_active: el.prodIsActive.checked,
    };

    try {
      let saved;
      if (state.admin.editingId) {
        const res = await apiFetch(`/api/admin/jewellery/${state.admin.editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        saved = res.product;
        showAlert(
          el.adminFeedbackBanner,
          `Updated ${saved.jewellery_code} (${saved.jewellery_name}) successfully.`,
          'success'
        );
      } else {
        const res = await apiFetch('/api/admin/jewellery', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        saved = res.product;
        showAlert(
          el.adminFeedbackBanner,
          `Created ${saved.jewellery_code} (${saved.jewellery_name}) successfully.`,
          'success'
        );
      }

      closeProductModal();
      await loadAdminDashboardData();
      await syncCalculatorIfSelected(saved);
    } catch (err) {
      showAlert(el.productFormError, err.message, 'danger');
    }
  }

  async function toggleProductStatus(product) {
    try {
      const res = await apiFetch(`/api/admin/jewellery/${product.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !product.is_active }),
      });
      showAlert(
        el.adminFeedbackBanner,
        `${res.product.jewellery_code} marked as ${res.product.is_active ? 'Active' : 'Inactive'}.`,
        'success'
      );
      await loadAdminDashboardData();
      await syncCalculatorIfSelected(res.product);
    } catch (err) {
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
    }
  }

  function openDeleteModal(product) {
    state.admin.pendingDelete = product;
    el.deleteTargetLabel.textContent = `${product.jewellery_code} — ${product.jewellery_name}`;
    el.deleteModalBackdrop.classList.remove('hidden');
  }

  function closeDeleteModal() {
    state.admin.pendingDelete = null;
    el.deleteModalBackdrop.classList.add('hidden');
  }

  async function confirmDeleteProduct() {
    const target = state.admin.pendingDelete;
    if (!target) return;
    try {
      await apiFetch(`/api/admin/jewellery/${target.id}`, { method: 'DELETE' });
      showAlert(
        el.adminFeedbackBanner,
        `Deleted ${target.jewellery_code} (${target.jewellery_name}).`,
        'success'
      );
      if (state.selectedProduct && state.selectedProduct.id === target.id) {
        clearSelectedProduct();
      }
      closeDeleteModal();
      await loadAdminDashboardData();
    } catch (err) {
      showAlert(el.adminFeedbackBanner, err.message, 'danger');
      closeDeleteModal();
    }
  }

  async function syncCalculatorIfSelected(updatedProduct) {
    if (!state.selectedProduct || state.selectedProduct.id !== updatedProduct.id) return;
    if (!updatedProduct.is_active) {
      clearSelectedProduct();
      showAlert(
        el.lookupFeedback,
        `Previously selected ${updatedProduct.jewellery_code} was deactivated by administrator.`,
        'warning'
      );
    } else {
      applyProductToCalculator(updatedProduct);
    }
  }

  // Event Bindings
  function bindEvents() {
    el.navTabs.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    el.openBrowseShortcutBtn.addEventListener('click', () => switchTab('catalogue'));
    el.refreshRatesBtn.addEventListener('click', () => loadGoldRates(true));

    el.rateCards.forEach((card) => {
      card.addEventListener('click', () => {
        const purity = card.dataset.purity;
        el.calcPurity.value = purity;
        setProvenance('purity', 'manual');
        if (state.provenance.goldRate === 'auto' && state.goldRates.rates[purity]) {
          el.calcGoldRate.value = state.goldRates.rates[purity];
          setProvenance('goldRate', 'auto');
        }
        updateRateCardHighlights();
        updateUseLiveRateButton();
        recalculate();
      });
    });

    el.selectedImagePreviewBtn.addEventListener('click', () => {
      if (state.selectedProduct) openLightbox(state.selectedProduct, false);
    });

    el.jewellerySearchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      lookupJewelleryByCode(el.jewelleryIdInput.value);
    });

    el.jewelleryIdInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      const q = el.jewelleryIdInput.value;
      if (!q.trim()) {
        hideAutocomplete();
        return;
      }
      searchTimer = setTimeout(() => fetchAutocompleteSuggestions(q), 180);
    });

    el.jewelleryIdInput.addEventListener('keydown', (e) => {
      const items = el.autocompleteList.querySelectorAll('.autocomplete-item');
      if (items.length === 0 || el.autocompleteList.classList.contains('hidden')) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.autocompleteIndex = Math.min(state.autocompleteIndex + 1, items.length - 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        state.autocompleteIndex = Math.max(state.autocompleteIndex - 1, 0);
      } else if (e.key === 'Enter' && state.autocompleteIndex >= 0) {
        e.preventDefault();
        const chosen = state.autocompleteItems[state.autocompleteIndex];
        if (chosen) lookupJewelleryByCode(chosen.jewellery_code);
        return;
      } else if (e.key === 'Escape') {
        hideAutocomplete();
        return;
      } else {
        return;
      }
      items.forEach((item, idx) =>
        item.classList.toggle('active', idx === state.autocompleteIndex)
      );
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.autocomplete-wrap')) hideAutocomplete();
    });

    el.clearSelectionBtn.addEventListener('click', clearSelectedProduct);
    el.resetDefaultsBtn.addEventListener('click', () => {
      if (state.selectedProduct) lookupJewelleryByCode(state.selectedProduct.jewellery_code);
    });
    el.resetCalculatorBtn.addEventListener('click', resetCalculatorForm);

    el.calcItemName.addEventListener('input', () => setProvenance('itemName', 'manual'));
    el.calcWeight.addEventListener('input', recalculate);

    el.calcPurity.addEventListener('change', () => {
      setProvenance('purity', 'manual');
      const purity = el.calcPurity.value;
      if (state.provenance.goldRate === 'auto' && state.goldRates.rates[purity]) {
        el.calcGoldRate.value = state.goldRates.rates[purity];
        setProvenance('goldRate', 'auto');
      }
      updateRateCardHighlights();
      updateUseLiveRateButton();
      recalculate();
    });

    el.calcGoldRate.addEventListener('input', () => {
      setProvenance('goldRate', 'manual');
      updateUseLiveRateButton();
      recalculate();
    });

    el.applyLiveRateBtn.addEventListener('click', () => {
      const purity = el.calcPurity.value;
      const liveRate = state.goldRates.rates[purity];
      if (liveRate > 0) {
        el.calcGoldRate.value = liveRate;
        setProvenance('goldRate', 'auto');
        updateUseLiveRateButton();
        recalculate();
      }
    });

    [
      [el.calcMakingCharge, 'makingCharge', 'input'],
      [el.calcMakingType, 'makingType', 'change'],
      [el.calcWastage, 'wastage', 'input'],
      [el.calcTax, 'tax', 'input'],
      [el.calcStoneCharge, 'stoneCharge', 'input'],
      [el.calcAdditionalCharge, 'additionalCharge', 'input'],
    ].forEach(([inputEl, key, eventName]) => {
      inputEl.addEventListener(eventName, () => {
        setProvenance(key, 'manual');
        recalculate();
      });
    });

    // Invoice
    el.generateInvoiceBtn.addEventListener('click', openInvoiceModal);
    el.closeInvoiceModalBtn.addEventListener('click', () =>
      el.invoiceModalBackdrop.classList.add('hidden')
    );
    el.printInvoiceBtn.addEventListener('click', () => window.print());
    el.downloadInvoiceBtn.addEventListener('click', downloadInvoiceHtml);

    // Lightbox
    el.closeLightboxBtn.addEventListener('click', closeLightbox);
    el.lightboxCloseFooterBtn.addEventListener('click', closeLightbox);
    el.lightboxSelectBtn.addEventListener('click', () => {
      if (state.lightboxProduct) {
        const code = state.lightboxProduct.jewellery_code;
        closeLightbox();
        switchTab('calculator');
        lookupJewelleryByCode(code);
      }
    });

    // Browse Catalogue filters
    let catSearchTimer = null;
    el.catalogueSearchInput.addEventListener('input', () => {
      clearTimeout(catSearchTimer);
      catSearchTimer = setTimeout(() => {
        state.catalogue.search = el.catalogueSearchInput.value.trim();
        state.catalogue.page = 1;
        loadCatalogue();
      }, 200);
    });

    el.catalogueCategorySelect.addEventListener('change', () => {
      state.catalogue.category = el.catalogueCategorySelect.value;
      state.catalogue.subcategory = 'all';
      state.catalogue.page = 1;
      renderCategoryPills();
      loadSubcategories(state.catalogue.category).then(loadCatalogue);
    });

    el.catalogueSubcategorySelect.addEventListener('change', () => {
      state.catalogue.subcategory = el.catalogueSubcategorySelect.value;
      state.catalogue.page = 1;
      loadCatalogue();
    });

    el.cataloguePuritySelect.addEventListener('change', () => {
      state.catalogue.purity = el.cataloguePuritySelect.value;
      state.catalogue.page = 1;
      loadCatalogue();
    });

    // Admin Auth
    el.adminLoginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showAlert(el.adminLoginError, '');
      try {
        const res = await apiFetch('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({
            username: el.adminUsername.value.trim(),
            password: el.adminPassword.value,
          }),
        });
        state.admin.authenticated = true;
        state.admin.username = res.username;
        el.adminPassword.value = '';
        renderAdminAuthState();
      } catch (err) {
        showAlert(el.adminLoginError, err.message, 'danger');
      }
    });

    el.adminLogoutBtn.addEventListener('click', async () => {
      await apiFetch('/api/admin/logout', { method: 'POST' });
      state.admin.authenticated = false;
      state.admin.username = null;
      renderAdminAuthState();
    });

    // Admin Subtabs & Filters
    el.subtabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchAdminSubtab(btn.dataset.subtab));
    });

    let adminFilterTimer = null;
    el.adminSearchInput.addEventListener('input', () => {
      clearTimeout(adminFilterTimer);
      adminFilterTimer = setTimeout(() => {
        state.admin.page = 1;
        loadAdminProducts();
      }, 180);
    });
    el.adminCategoryFilter.addEventListener('change', () => {
      state.admin.page = 1;
      loadAdminProducts();
    });
    el.adminStatusFilter.addEventListener('change', () => {
      state.admin.page = 1;
      loadAdminProducts();
    });
    el.adminPurityFilter.addEventListener('change', () => {
      state.admin.page = 1;
      loadAdminProducts();
    });

    // Admin Product Modal
    el.addJewelleryBtn.addEventListener('click', () => openProductModal(null));
    el.closeProductModalBtn.addEventListener('click', closeProductModal);
    el.cancelProductModalBtn.addEventListener('click', closeProductModal);
    el.autoGenIdBtn.addEventListener('click', generateNextIdIntoField);
    el.prodCategory.addEventListener('change', () => {
      if (!state.admin.editingId) {
        generateNextIdIntoField();
      }
    });
    el.prodImageFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleImageFileUpload(file);
      e.target.value = '';
    });
    el.revertIllustrativeBtn.addEventListener('click', () => {
      const code = el.prodCode.value.trim().toUpperCase() || 'NCK001';
      updateModalImagePreview(
        `/api/images/designs/${encodeURIComponent(code)}.svg`,
        'illustrative'
      );
      el.uploadImageStatus.textContent = 'Photo removed.';
    });
    el.productForm.addEventListener('submit', saveProductFromModal);

    // Admin Categories Form
    el.addCategoryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify({
            name: el.newCatName.value.trim(),
            id_prefix: el.newCatPrefix.value.trim().toUpperCase(),
            description: el.newCatDesc.value.trim(),
          }),
        });
        el.addCategoryForm.reset();
        showAlert(el.adminFeedbackBanner, 'Category created successfully.', 'success');
        await loadAdminDashboardData();
      } catch (err) {
        showAlert(el.adminFeedbackBanner, err.message, 'danger');
      }
    });

    // CSV / Excel Export & Import
    el.exportCsvBtn.addEventListener('click', () => {
      window.location.href = '/api/admin/export?format=csv';
    });
    el.exportExcelBtn.addEventListener('click', () => {
      window.location.href = '/api/admin/export?format=excel';
    });
    el.runImportBtn.addEventListener('click', async () => {
      const file = el.importFileInput.files && el.importFileInput.files[0];
      if (!file) {
        showAlert(el.importResultBox, 'Please choose a .csv or .xls file first.', 'warning');
        return;
      }
      try {
        const content = await file.text();
        const res = await apiFetch('/api/admin/import', {
          method: 'POST',
          body: JSON.stringify({ content }),
        });
        const msg = `Import complete: ${res.created} created, ${res.updated} updated, ${res.skipped} skipped.`;
        showAlert(el.importResultBox, msg, res.skipped > 0 ? 'warning' : 'success');
        el.importFileInput.value = '';
        await loadAdminDashboardData();
      } catch (err) {
        showAlert(el.importResultBox, err.message, 'danger');
      }
    });

    el.refreshBillingBtn.addEventListener('click', loadAdminBilling);

    // Auto Fetch Images & Candidates Modal
    let autoImgTimer = null;
    el.autoImgSearchInput.addEventListener('input', () => {
      clearTimeout(autoImgTimer);
      autoImgTimer = setTimeout(() => {
        state.admin.autoImages.page = 1;
        loadAutoImageQueue();
      }, 180);
    });
    el.autoImgCategoryFilter.addEventListener('change', () => {
      state.admin.autoImages.page = 1;
      loadAutoImageQueue();
    });
    el.autoImgStatusFilter.addEventListener('change', () => {
      state.admin.autoImages.page = 1;
      loadAutoImageQueue();
    });
    el.refreshAutoImgListBtn.addEventListener('click', loadAutoImageQueue);
    el.startBulkFetchBtn.addEventListener('click', startBulkAutoFetch);
    el.stopBulkFetchBtn.addEventListener('click', () => {
      state.admin.autoImages.bulkStopRequested = true;
    });

    el.closeCandidatesModalBtn.addEventListener('click', closeImageCandidatesModal);
    el.closeCandidatesFooterBtn.addEventListener('click', closeImageCandidatesModal);
    el.retryCandidatesSearchBtn.addEventListener('click', () => {
      const prod = state.admin.autoImages.activeProduct;
      if (prod) searchImageCandidates(prod, el.candidatesQueryInput.value.trim());
    });
    el.candidatesManualUploadInput.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      const prod = state.admin.autoImages.activeProduct;
      if (f && prod) await uploadManualFileForProduct(prod, f);
      e.target.value = '';
    });

    el.closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    el.cancelDeleteBtn.addEventListener('click', closeDeleteModal);
    el.confirmDeleteBtn.addEventListener('click', confirmDeleteProduct);
  }

  async function init() {
    bindEvents();
    updateRateCardHighlights();
    await Promise.all([
      loadGoldRates(false),
      loadCategories().then(() => loadSubcategories('all')),
      checkAdminSession(),
    ]);
    recalculate();
  }

  init();
})();
