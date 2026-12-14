const PAGE_INFORMATION = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Ringkasan pengelolaan artikel JIP'
    },
    'article-intake': {
      title: 'Artikel Masuk',
      subtitle: 'Input dan pengelolaan metadata artikel baru'
    },
    'editor-process': {
      title: 'Editor Process',
      subtitle: 'Pengelolaan proses editorial dan reviewer'
    },
    'article-accepted': {
      title: 'Article Accepted',
      subtitle: 'Pengelolaan artikel accepted, APC, dan LAA'
    },
    'finance-management': {
      title: 'Finance Management',
      subtitle: 'Invoice, verifikasi pembayaran, dan laporan keuangan JIP'
    },
    'edition-mapping': {
      title: 'Edition Plan Mapping',
      subtitle: 'Pemetaan artikel ke edisi January, May, dan September'
    },
    'published-articles': {
      title: 'Artikel Sudah Publish',
      subtitle: 'Daftar artikel yang telah dipublikasikan berdasarkan edisi dan tahun'
    },
    workload: {
      title: 'Rekap Pekerjaan',
      subtitle: 'Jumlah penanganan artikel berdasarkan nama dan bidang'
    },
    'article-search': {
      title: 'Pencarian Artikel',
      subtitle: 'Pencarian data dan riwayat artikel'
    },
    'reviewer-editor-master': {
      title: 'Reviewer dan Editor Master',
      subtitle: 'Pengelolaan Reviewer, Editor, pengguna, dan hak akses internal'
    },
    reports: {
      title: 'Laporan',
      subtitle: 'Rekapitulasi dan laporan pengelolaan artikel'
    },
    settings: {
      title: 'Pengaturan',
      subtitle: 'Pengaturan pilihan data dan aplikasi'
    }
  };

  const pageRefreshNeeded_ = {
    dashboard: false,
    articleIntake: false,
    editorProcess: false,
    articleAccepted: false,
    editionMapping: false
  };

  let acceptedLaaReminderPending_ = false;

  const settingsMasterState_ = {
    loaded: false,
    activeTab: 'reviewers',
    reviewers: [],
    editors: [],
    summary: {},
    permissions: {}
  };

  const settingsPageState_ = {
    activeTab: 'system'
  };

  const systemSettingsState_ = {
    loaded: false,
    canEdit: false,
    settings: {},
    editors: [],
    protectedMasterData: []
  };

  const backupRecoveryState_ = {
    loaded: false,
    backups: [],
    summary: {}
  };

  const workloadReportState_ = {
    loaded: false,
    selectedYear: '',
    selectedEdition: '',
    years: [],
    editions: [],
    summary: {},
    reviewers: [],
    editors: []
  };

  const reportsDashboardState_ = {
    loaded: false,
    activeTab: 'article',
    selectedYear: '',
    selectedEdition: '',
    years: [],
    editions: [],
    article: { summary: {} },
    editorial: { summary: {} },
    financial: { summary: {} }
  };

  const AUTH_TOKEN_KEY_ = 'jipInternalSessionToken';
  const INTERNAL_APP_ROOT_PATH_ = '/jipworkspace/';
  const INTERNAL_APP_DASHBOARD_PATH_ = '/jipworkspace/dashboard/';
  const internalAuthState_ = {
    token: '',
    user: null,
    initialized: false
  };

  const internalDeepLinkState_ = (function () {
    const params = new URLSearchParams(window.location.search || '');
    return {page: params.get('page') || '', tab: params.get('tab') || '',
      articleId: params.get('articleId') || '',
      confirmationCode: params.get('confirmationCode') || '', applied: false,
      locationResolved: false, locationPromise: null};
  })();

  let financeArticleViewObserver_ = null;

  function isFinanceArticleViewOnly_() {
    return String(internalAuthState_.user && internalAuthState_.user.role || '')
      .trim().toUpperCase() === 'FINANCE';
  }

  function applyFinanceArticleViewOnly_() {
    if (!isFinanceArticleViewOnly_()) return;
    [
      ['articleIntakeForm', 'Artikel Masuk'],
      ['editorProcessForm', 'Editor Process'],
      ['articleAcceptedForm', 'Article Accepted']
    ].forEach(function (item) {
      const form = document.getElementById(item[0]);
      if (!form) return;
      form.classList.add('finance-article-view-only');
      form.querySelectorAll('input, select, textarea, button').forEach(function (control) {
        if (item[0] === 'articleAcceptedForm' &&
            (control.classList.contains('production-editor-control') ||
             control.id === 'acceptedArticleId' ||
             control.id === 'acceptedLaaReferenceNumber' ||
             control.id === 'acceptedLaaStatus' ||
             control.id === 'acceptedLaaLink' ||
             control.id === 'acceptedSendLaaButton' ||
             control.id === 'saveAcceptedArticleButton' ||
             control.classList.contains('article-id-show-button'))) return;
        if (!control.disabled) control.disabled = true;
        control.setAttribute('aria-disabled', 'true');
        control.title = 'Mode hanya lihat untuk akun FINANCE.';
      });
      if (!form.querySelector('.finance-view-only-notice')) {
        const notice = document.createElement('p');
        notice.className = 'permission-note finance-view-only-notice';
        notice.textContent = item[0] === 'articleAcceptedForm'
          ? '🔒 Akun FINANCE hanya dapat mengubah data LAA setelah APCs Status LUNAS. Data editorial lainnya tetap dikunci.'
          : '🔒 Akun FINANCE hanya dapat melihat ' + item[1] + '. Semua kolom dan tindakan perubahan dikunci.';
        form.insertBefore(notice, form.firstChild);
      }
    });
  }

  function installFinanceArticleViewObserver_() {
    if (!isFinanceArticleViewOnly_() || financeArticleViewObserver_) return;
    financeArticleViewObserver_ = new MutationObserver(function () {
      applyFinanceArticleViewOnly_();
    });
    financeArticleViewObserver_.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled']
    });
    applyFinanceArticleViewOnly_();
  }

  const internalUsersState_ = {
    loaded: false,
    users: [],
    roles: [],
    editors: [],
    canManage: false
  };

  function refreshPageIfNeeded_(pageName) {
    if (
      pageName === 'article-intake' &&
      pageRefreshNeeded_.articleIntake
    ) {
      pageRefreshNeeded_.articleIntake = false;
      renderArticleIntakePage();
    }

    if (
      pageName === 'dashboard' &&
      pageRefreshNeeded_.dashboard
    ) {
      pageRefreshNeeded_.dashboard = false;
      loadDashboard();
    }

    if (
      pageName === 'editor-process' &&
      pageRefreshNeeded_.editorProcess
    ) {
      pageRefreshNeeded_.editorProcess = false;
      renderEditorProcessPage();
    }

    if (
      pageName === 'article-accepted' &&
      pageRefreshNeeded_.articleAccepted
    ) {
      pageRefreshNeeded_.articleAccepted = false;
      renderAcceptedPage();
    }

    if (
      pageName === 'edition-mapping' &&
      pageRefreshNeeded_.editionMapping
    ) {
      pageRefreshNeeded_.editionMapping = false;
      renderEditionPlanPage();
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const loginForm = document.getElementById('internalLoginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', submitInternalLogin_);
    }
    showInternalLogin_();

    const searchInput = document.getElementById('globalSearchInput');

    if (searchInput) {
      searchInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          runGlobalSearch();
        }
      });
    }

    const managedTableObserver =
      new MutationObserver(function () {
        scheduleManagedTableSizing_();
      });

    managedTableObserver.observe(
      document.body,
      {
        childList: true,
        subtree: true
      }
    );

    window.addEventListener(
      'resize',
      scheduleManagedTableSizing_
    );

    scheduleManagedTableSizing_();

    resizeVisibleMetadataTextareas_();
  });

  function callPublicServer_(functionName, ...argumentsList) {
    const timeoutMs = functionName === 'loginInternalUser' ? 30000 : 60000;
    return window.JIP_API.call(functionName, argumentsList, '', timeoutMs);
  }

  function replaceInternalAppUrl_(authenticated) {
    const targetPath = authenticated
      ? INTERNAL_APP_DASHBOARD_PATH_
      : INTERNAL_APP_ROOT_PATH_;
    const currentUrl = window.location.pathname + window.location.search + window.location.hash;
    if (currentUrl === targetPath) return;
    try {
      window.history.replaceState(
        {jipView: authenticated ? 'dashboard' : 'login'},
        '',
        targetPath
      );
    } catch (error) {
      console.log('Browser URL update skipped:', error);
    }
  }

  function showInternalLogin_(message) {
    replaceInternalAppUrl_(false);
    document.getElementById('loginScreen')?.classList.remove('hidden');
    document.getElementById('internalAppShell')?.classList.add('hidden');
    const errorElement = document.getElementById('loginErrorMessage');
    if (errorElement) {
      errorElement.textContent = message || '';
      errorElement.classList.toggle('hidden', !message);
    }
    setTimeout(function () {
      document.getElementById('loginIdentifier')?.focus();
    }, 50);
  }

  function showAuthenticatedApp_() {
    replaceInternalAppUrl_(true);
    const user = internalAuthState_.user || {};
    document.getElementById('loginScreen')?.classList.add('hidden');
    document.getElementById('internalAppShell')?.classList.remove('hidden');
    const nameElement = document.getElementById('currentUserName');
    const roleElement = document.getElementById('currentUserRole');
    if (nameElement) nameElement.textContent = user.fullName || user.email || '-';
    if (roleElement) roleElement.textContent = user.role || '-';

    if (!internalAuthState_.initialized) {
      internalAuthState_.initialized = true;
      renderInitialPages();
      if (user.mustChangePassword) {
        settingsPageState_.activeTab = 'security';
        showPageByName('settings');
        setTimeout(function () {
          switchSettingsSectionTab_('security');
          showToast('Untuk keamanan akun, silakan ganti password sementara sebelum menggunakan aplikasi.', 'error');
        }, 100);
      } else {
        showPageByName('dashboard');
        loadDashboard();
      }
    }

    applyRoleVisibility_();

    if (!user.mustChangePassword) {
      setTimeout(function () { applyInternalDeepLink_(); }, 100);
    }

    if (user.mustChangePassword) {
      showToast('Password sementara wajib diganti sebelum melanjutkan.', 'error');
    }
  }

  function applyPublicBranding_(branding) {
    branding = branding || {};
    ['loginJournalName', 'sidebarJournalName'].forEach(function (id) {
      const element = document.getElementById(id);
      if (element && branding.journalName) element.textContent = branding.journalName;
    });
    ['loginPublisherName', 'sidebarPublisherName'].forEach(function (id) {
      const element = document.getElementById(id);
      if (element && branding.publisherName) element.textContent = branding.publisherName;
    });
    if (branding.logoUrl) {
      document.querySelectorAll('.login-logo-image, .brand-logo-image').forEach(function (image) {
        image.src = branding.logoUrl;
      });
    }
  }

  async function submitInternalLogin_(event) {
    event.preventDefault();
    const identifier = getInputValue_('loginIdentifier');
    const password = getInputValue_('loginPassword');
    const button = document.getElementById('loginButton');
    const errorElement = document.getElementById('loginErrorMessage');
    if (errorElement) errorElement.classList.add('hidden');
    if (button) {
      button.disabled = true;
      button.textContent = 'Memeriksa...';
    }
    try {
      const result = await callPublicServer_('loginInternalUser', identifier, password);
      internalAuthState_.token = result.token;
      internalAuthState_.user = result.user;
      applyPublicBranding_(result.branding);
      document.getElementById('internalLoginForm')?.reset();
      showAuthenticatedApp_();
      callPublicServer_('finalizeInternalLogin', result.token).catch(function (error) {
        console.log('Login activity update skipped:', error);
      });
    } catch (error) {
      showInternalLogin_(settingsErrorMessage_(error));
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Login';
      }
    }
  }

  function toggleLoginPassword_() {
    const field = document.getElementById('loginPassword');
    if (!field) return;
    field.type = field.type === 'password' ? 'text' : 'password';
    const button = field.parentElement.querySelector('.password-toggle-button');
    if (button) button.textContent = field.type === 'password' ? 'Tampilkan' : 'Sembunyikan';
  }

  function logoutInternalApp_() {
    const token = internalAuthState_.token;
    internalAuthState_.token = '';
    internalAuthState_.user = null;
    internalAuthState_.initialized = false;
    settingsMasterState_.loaded = false;
    systemSettingsState_.loaded = false;
    systemSettingsState_.settings = {};
    systemSettingsState_.editors = [];
    systemSettingsState_.protectedMasterData = [];
    backupRecoveryState_.loaded = false;
    backupRecoveryState_.backups = [];
    backupRecoveryState_.summary = {};
    workloadReportState_.loaded = false;
    reportsDashboardState_.loaded = false;
    reportsDashboardState_.activeTab = 'article';
    reportsDashboardState_.financial = { summary: {}, locked: true };
    internalUsersState_.loaded = false;
    internalUsersState_.users = [];
    financeManagementState_.invoiceLoaded = false;
    financeManagementState_.paymentLoaded = false;
    financeManagementState_.financialLoaded = false;
    financeManagementState_.honorariumLoaded = false;
    financeManagementState_.honorariumData = null;
    financeManagementState_.generalPaymentLoaded = false;
    financeManagementState_.generalPaymentData = null;
    financeManagementState_.generalPaymentEditingId = '';
    document.getElementById('internalLoginForm')?.reset();
    showInternalLogin_();
    if (token) {
      callPublicServer_('logoutInternalUser', token).catch(function (error) {
        console.log('Logout activity update skipped:', error);
      });
    }
  }

  function applyRoleVisibility_() {
    const user = internalAuthState_.user || {};
    document.querySelectorAll('[data-admin-only="true"]').forEach(function (element) {
      element.classList.toggle('hidden', !user.isAdmin);
    });
    document.querySelectorAll('[data-financial-access="true"]').forEach(function (element) {
      const locked = !user.canAccessFinancial;
      element.classList.toggle('access-locked', locked);
      element.disabled = locked;
      element.setAttribute('aria-disabled', locked ? 'true' : 'false');
      element.title = locked
        ? 'Terkunci — hanya Admin dan Tim Keuangan yang dapat mengakses.'
        : '';
      const lockIcon = element.querySelector('.access-lock-icon');
      if (lockIcon) lockIcon.classList.toggle('hidden', !locked);
    });
    document.querySelectorAll('[data-finance-management-access="true"]').forEach(function (element) {
      const locked = !user.canAccessFinancial;
      element.classList.toggle('access-locked', locked);
      element.disabled = locked;
      element.setAttribute('aria-disabled', locked ? 'true' : 'false');
      element.title = locked
        ? 'Terkunci — Finance Management hanya dapat diakses oleh Admin, Finance, Journal Manager, atau Journal Editor.'
        : '';
      const lockIcon = element.querySelector('.access-lock-icon');
      if (lockIcon) lockIcon.classList.toggle('hidden', !locked);
    });
  }

  function showPage(pageName, buttonElement) {
    if (internalAuthState_.user && internalAuthState_.user.mustChangePassword &&
        pageName !== 'settings') {
      settingsPageState_.activeTab = 'security';
      showToast('Silakan ganti password sementara terlebih dahulu.', 'error');
      pageName = 'settings';
      buttonElement = null;
    }
    if (
      pageName === 'finance-management' &&
      !(internalAuthState_.user && internalAuthState_.user.canAccessFinancial)
    ) {
      showToast(
        'Finance Management terkunci untuk akun ini.',
        'error'
      );
      return;
    }

    const previouslyActivePage = document.querySelector('.page.active');
    const enteringAcceptedPage = pageName === 'article-accepted' &&
      (!previouslyActivePage || previouslyActivePage.id !== 'page-article-accepted');
    const acceptedPageNeededBeforeRefresh = Boolean(pageRefreshNeeded_.articleAccepted);
    if (enteringAcceptedPage) acceptedLaaReminderPending_ = true;

    document.querySelectorAll('.page').forEach(function (page) {
      page.classList.remove('active');
    });

    document.querySelectorAll('.nav-item').forEach(function (button) {
      button.classList.remove('active');
    });

    const selectedPage = document.getElementById('page-' + pageName);

    if (!selectedPage) {
      showToast('Halaman tidak ditemukan.', 'error');
      return;
    }

    selectedPage.classList.add('active');

    if (buttonElement) {
      buttonElement.classList.add('active');
    }

    const information = PAGE_INFORMATION[pageName];

    if (information) {
      document.getElementById('pageTitle').textContent = information.title;
      document.getElementById('pageSubtitle').textContent =
        information.subtitle;
    }

    if (window.innerWidth <= 820) {
      document.getElementById('sidebar').classList.remove('open');
    }

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });

    scheduleManagedTableSizing_();

    resizeVisibleMetadataTextareas_();

    refreshPageIfNeeded_(pageName);

    /* Saat menu Article Accepted dibuka kembali, ambil kondisi LAA terbaru
       walaupun halaman tidak sedang ditandai untuk refresh. */
    if (enteringAcceptedPage && !acceptedPageNeededBeforeRefresh) {
      renderAcceptedPage();
    }

    if (pageName === 'settings') {
      if (internalAuthState_.user && internalAuthState_.user.mustChangePassword) {
        renderReviewerEditorSettingsPage_();
        setTimeout(function () { switchSettingsSectionTab_('security'); }, 50);
      } else {
        loadSystemSettingsData_(false);
      }
    }

    if (pageName === 'reviewer-editor-master') {
      loadReviewerEditorSettingsData_(false);
    }

    if (pageName === 'finance-management') {
      renderFinanceManagementPage_();
    }

    if (pageName === 'workload') {
      loadWorkloadReport_(false);
    }

    if (pageName === 'published-articles') {
      loadPublishedArticles_();
    }

    if (pageName === 'reports') {
      loadReportsDashboardData_(false);
    }

    if (isFinanceArticleViewOnly_()) {
      installFinanceArticleViewObserver_();
      applyFinanceArticleViewOnly_();
    }
  }

  function showPageByName(pageName) {
    const button = document.querySelector(
      '.nav-item[data-page="' + pageName + '"]'
    );

    showPage(pageName, button);
  }

  function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
  }

  function renderInitialPages() {
    // Menu besar dimuat hanya ketika dibuka. Saat login, hanya Dashboard yang
    // diminta agar empat panggilan server tidak berjalan bersamaan.
    pageRefreshNeeded_.articleIntake = true;
    pageRefreshNeeded_.editorProcess = true;
    pageRefreshNeeded_.articleAccepted = true;
    pageRefreshNeeded_.editionMapping = true;

    renderPublishedArticlesPage_();

    renderWorkloadReportPage_();

    renderArticleSearchPage_();

    renderReportsPage_();

    renderReviewerEditorSettingsPage_();
  }

  function renderWorkloadReportPage_() {
    const container = document.getElementById(
      'workloadContent'
    );

    if (!container) {
      return;
    }

    container.innerHTML = `
      <div class="workload-summary-grid" id="workloadSummaryCards"></div>

      <div class="content-card workload-report-card">
        <div class="card-heading workload-report-heading">
          <div>
            <h3>Rekap Pekerjaan Reviewer dan Editor</h3>
            <p>
              Perhitungan penugasan berdasarkan data pada Editor Process.
            </p>
          </div>

          <div class="workload-filter-controls">
            <select
              id="workloadEditionFilter"
              onchange="changeWorkloadFilters_()">
              <option value="">Semua Edisi</option>
              <option value="January">January</option>
              <option value="May">May</option>
              <option value="September">September</option>
            </select>

            <select
              id="workloadYearFilter"
              onchange="changeWorkloadFilters_()">
              <option value="">Semua Tahun</option>
            </select>

            <input
              type="search"
              id="workloadSearchInput"
              placeholder="Cari nama, ID, atau peran"
              oninput="renderWorkloadTables_()">

            <select
              id="workloadDownloadType"
              onchange="updateWorkloadDownloadLabels_()"
              aria-label="Jenis rekap yang akan diunduh">
              <option value="reviewer">Unduh Rekap Reviewer</option>
              <option value="editor">Unduh Rekap Editor</option>
            </select>

            <button
              type="button"
              class="secondary-button"
              onclick="loadWorkloadReport_(true)">
              Muat Ulang
            </button>

            <button
              id="workloadDownloadPdfButton"
              type="button"
              class="primary-button workload-download-button"
              onclick="downloadWorkloadReport_('pdf')">
              Unduh PDF — Reviewer
            </button>

            <button
              id="workloadDownloadExcelButton"
              type="button"
              class="secondary-button workload-download-button"
              onclick="downloadWorkloadReport_('xlsx')">
              Unduh Excel — Reviewer
            </button>
          </div>
        </div>

        <section class="workload-section">
          <div class="workload-section-heading">
            <div>
              <h4>Rekap Reviewer</h4>
              <p id="workloadReviewerSummary"></p>
            </div>
          </div>
          <div
            id="workloadReviewerTable"
            class="table-wrapper workload-table-wrapper"></div>
        </section>

        <section class="workload-section">
          <div class="workload-section-heading">
            <div>
              <h4>Rekap Editor Berdasarkan Peran</h4>
              <p id="workloadEditorSummary"></p>
            </div>
          </div>
          <div
            id="workloadEditorTable"
            class="table-wrapper workload-table-wrapper"></div>
        </section>
      </div>
    `;

    renderWorkloadSummary_();
    renderWorkloadTables_();
  }

  function updateWorkloadDownloadLabels_() {
    const reportType = getInputValue_('workloadDownloadType') || 'reviewer';
    const label = reportType === 'editor' ? 'Editor' : 'Reviewer';
    const pdfButton = document.getElementById('workloadDownloadPdfButton');
    const excelButton = document.getElementById('workloadDownloadExcelButton');

    if (pdfButton) pdfButton.textContent = 'Unduh PDF — ' + label;
    if (excelButton) excelButton.textContent = 'Unduh Excel — ' + label;
  }

  async function loadWorkloadReport_(force) {
    if (
      workloadReportState_.loaded &&
      !force
    ) {
      return;
    }

    const yearSelect = document.getElementById(
      'workloadYearFilter'
    );

    const selectedYear = yearSelect
      ? yearSelect.value
      : workloadReportState_.selectedYear;

    const editionSelect = document.getElementById(
      'workloadEditionFilter'
    );

    const selectedEdition = editionSelect
      ? editionSelect.value
      : workloadReportState_.selectedEdition;

    try {
      const result = await callServer(
        'getWorkloadReportData',
        selectedYear || '',
        selectedEdition || '',
        Boolean(force)
      );

      if (!result || !result.success) {
        throw new Error(
          'Rekap Pekerjaan tidak dapat dimuat.'
        );
      }

      workloadReportState_.loaded = true;
      workloadReportState_.selectedYear =
        result.selectedYear || '';
      workloadReportState_.selectedEdition =
        result.selectedEdition || '';
      workloadReportState_.years =
        result.years || [];
      workloadReportState_.editions =
        result.editions || [];
      workloadReportState_.summary =
        result.summary || {};
      workloadReportState_.reviewers =
        result.reviewers || [];
      workloadReportState_.editors =
        result.editors || [];

      renderWorkloadYearOptions_();
      renderWorkloadSummary_();
      renderWorkloadTables_();
    } catch (error) {
      showToast(
        settingsErrorMessage_(error),
        'error'
      );
    }
  }

  function renderWorkloadYearOptions_() {
    const select = document.getElementById(
      'workloadYearFilter'
    );

    if (!select) {
      return;
    }

    const options = [
      '<option value="">Semua Tahun</option>'
    ].concat(
      workloadReportState_.years.map(
        function (year) {
          return `
            <option value="${escapeHtml(year)}">
              ${escapeHtml(year)}
            </option>
          `;
        }
      )
    );

    select.innerHTML = options.join('');
    select.value =
      workloadReportState_.selectedYear || '';

    const editionSelect = document.getElementById(
      'workloadEditionFilter'
    );

    if (editionSelect) {
      const editionOptions = [
        '<option value="">Semua Edisi</option>'
      ].concat(
        workloadReportState_.editions.map(
          function (edition) {
            return `
              <option value="${escapeHtml(edition)}">
                ${escapeHtml(edition)}
              </option>
            `;
          }
        )
      );

      editionSelect.innerHTML =
        editionOptions.join('');
      editionSelect.value =
        workloadReportState_.selectedEdition || '';
    }
  }

  function changeWorkloadFilters_() {
    workloadReportState_.selectedYear =
      getInputValue_('workloadYearFilter');
    workloadReportState_.selectedEdition =
      getInputValue_('workloadEditionFilter');
    workloadReportState_.loaded = false;
    loadWorkloadReport_(true);
  }

  function base64ToDownloadBlob_(
    base64,
    mimeType
  ) {
    const binary = atob(base64);
    const chunkSize = 8192;
    const chunks = [];

    for (
      let offset = 0;
      offset < binary.length;
      offset += chunkSize
    ) {
      const slice = binary.slice(
        offset,
        offset + chunkSize
      );

      const bytes = new Uint8Array(
        slice.length
      );

      for (
        let index = 0;
        index < slice.length;
        index += 1
      ) {
        bytes[index] = slice.charCodeAt(index);
      }

      chunks.push(bytes);
    }

    return new Blob(chunks, {
      type: mimeType
    });
  }

  async function downloadWorkloadReport_(format) {
    const selectedYear = getInputValue_(
      'workloadYearFilter'
    );

    const selectedEdition = getInputValue_(
      'workloadEditionFilter'
    );

    const reportType = getInputValue_(
      'workloadDownloadType'
    ) || 'reviewer';

    const isPdf = format === 'pdf';
    const reportLabel = reportType === 'editor'
      ? 'Rekap Pekerjaan Editor'
      : 'Rekap Pekerjaan Reviewer';

    showLoading(
      isPdf
        ? 'Menyiapkan ' + reportLabel + ' dalam PDF...'
        : 'Menyiapkan ' + reportLabel + ' dalam Excel...'
    );

    try {
      const result = await callServer(
        'downloadWorkloadReport',
        format,
        selectedYear,
        selectedEdition,
        reportType
      );

      if (
        !result ||
        !result.success ||
        !result.base64
      ) {
        throw new Error(
          'File laporan tidak berhasil dibuat.'
        );
      }

      const blob = base64ToDownloadBlob_(
        result.base64,
        result.mimeType
      );

      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');

      anchor.href = downloadUrl;
      anchor.download = result.fileName;
      anchor.style.display = 'none';

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(function () {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);

      showToast(
        isPdf
          ? 'Laporan PDF berhasil diunduh.'
          : 'Laporan Excel berhasil diunduh.',
        'success'
      );
    } catch (error) {
      showToast(
        settingsErrorMessage_(error),
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  function renderWorkloadSummary_() {
    const container = document.getElementById(
      'workloadSummaryCards'
    );

    if (!container) {
      return;
    }

    const summary =
      workloadReportState_.summary || {};

    container.innerHTML = `
      <article class="workload-summary-card">
        <span>Artikel Ditangani</span>
        <strong>${escapeHtml(summary.totalArticles || 0)}</strong>
      </article>
      <article class="workload-summary-card">
        <span>Penugasan Reviewer</span>
        <strong>${escapeHtml(summary.reviewerAssignments || 0)}</strong>
      </article>
      <article class="workload-summary-card">
        <span>Review Complete</span>
        <strong>${escapeHtml(summary.completedReviews || 0)}</strong>
      </article>
      <article class="workload-summary-card">
        <span>Penugasan Editor</span>
        <strong>${escapeHtml(summary.editorAssignments || 0)}</strong>
      </article>
    `;
  }

  function renderWorkloadTables_() {
    const keyword = String(
      document.getElementById(
        'workloadSearchInput'
      )?.value || ''
    ).trim().toLowerCase();

    renderReviewerWorkloadTable_(keyword);
    renderEditorWorkloadTable_(keyword);
  }

  function renderWorkloadArticleLinks_(articleIds) {
    const ids = Array.isArray(articleIds)
      ? articleIds
      : [];

    if (!ids.length) {
      return '-';
    }

    return ids.map(function (articleId) {
      return `
        <button
          type="button"
          class="workload-article-link"
          data-article-id="${escapeHtml(articleId)}"
          onclick="openWorkloadArticle_(this.dataset.articleId)">
          ${escapeHtml(articleId)}
        </button>
      `;
    }).join('');
  }

  async function openWorkloadArticle_(articleId) {
    showPageByName('editor-process');
    await loadEditorProcess(articleId);
  }

  function renderReviewerWorkloadTable_(keyword) {
    const container = document.getElementById(
      'workloadReviewerTable'
    );

    if (!container) {
      return;
    }

    const records =
      workloadReportState_.reviewers.filter(
        function (record) {
          const searchable = [
            record.reviewerId,
            record.fullName,
            (record.articleIds || []).join(' '),
            'Reviewer'
          ].join(' ').toLowerCase();

          return !keyword ||
            searchable.indexOf(keyword) !== -1;
        }
      );

    const summary = document.getElementById(
      'workloadReviewerSummary'
    );

    if (summary) {
      summary.textContent =
        'Menampilkan ' + records.length +
        ' Reviewer.';
    }

    if (!records.length) {
      container.innerHTML = `
        <p class="empty-state">
          Belum ada penugasan Reviewer.
        </p>
      `;
      return;
    }

    const rows = records.map(function (record) {
      return `
        <tr>
          <td><strong>${escapeHtml(record.reviewerId || '-')}</strong></td>
          <td>${escapeHtml(record.fullName)}</td>
          <td>${escapeHtml(record.totalAssigned)}</td>
          <td class="workload-article-ids">
            ${renderWorkloadArticleLinks_(record.articleIds)}
          </td>
          <td>${escapeHtml(record.inReview)}</td>
          <td>${escapeHtml(record.complete)}</td>
          <td>${escapeHtml(record.cancelled)}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="data-table workload-table reviewer-workload-table">
        <thead>
          <tr>
            <th>Reviewer ID</th>
            <th>Full Name</th>
            <th>Total Penugasan</th>
            <th>Article ID</th>
            <th>In Review</th>
            <th>Complete</th>
            <th>Cancelled</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function renderEditorWorkloadTable_(keyword) {
    const container = document.getElementById(
      'workloadEditorTable'
    );

    if (!container) {
      return;
    }

    const records =
      workloadReportState_.editors.filter(
        function (record) {
          const searchable = [
            record.editorId,
            record.fullName,
            record.role,
            (record.articleIds || []).join(' ')
          ].join(' ').toLowerCase();

          return !keyword ||
            searchable.indexOf(keyword) !== -1;
        }
      );

    const summary = document.getElementById(
      'workloadEditorSummary'
    );

    if (summary) {
      summary.textContent =
        'Menampilkan ' + records.length +
        ' rekap Editor berdasarkan peran.';
    }

    if (!records.length) {
      container.innerHTML = `
        <p class="empty-state">
          Belum ada penugasan Editor.
        </p>
      `;
      return;
    }

    const rows = records.map(function (record) {
      return `
        <tr>
          <td><strong>${escapeHtml(record.editorId || '-')}</strong></td>
          <td>${escapeHtml(record.fullName)}</td>
          <td>${escapeHtml(record.role)}</td>
          <td>${escapeHtml(record.totalAssigned)}</td>
          <td class="workload-article-ids">
            ${renderWorkloadArticleLinks_(record.articleIds)}
          </td>
          <td>${escapeHtml(record.inReview)}</td>
          <td>${escapeHtml(record.requestRevision)}</td>
          <td>${escapeHtml(record.accepted)}</td>
          <td>${escapeHtml(record.inPress)}</td>
          <td>${escapeHtml(record.publish)}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="data-table workload-table editor-workload-table">
        <thead>
          <tr>
            <th>Editor ID</th>
            <th>Full Name</th>
            <th>Role</th>
            <th>Total Penugasan</th>
            <th>Article ID</th>
            <th>In Review</th>
            <th>Request Revision</th>
            <th>Accepted</th>
            <th>In Press</th>
            <th>Publish</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function renderReportsPage_() {
    const container = document.getElementById(
      'reportsContent'
    );

    if (!container) {
      return;
    }

    container.innerHTML = `
      <div class="content-card reports-control-card">
        <div class="card-heading reports-heading">
          <div>
            <h3>Laporan Pengelolaan Artikel JIP</h3>
            <p>
              Laporan artikel dan editorial berdasarkan data aplikasi.
            </p>
          </div>

          <div class="reports-filter-controls">
            <select
              id="reportsEditionFilter"
              onchange="changeReportsFilters_()">
              <option value="">Semua Edisi</option>
            </select>

            <select
              id="reportsYearFilter"
              onchange="changeReportsFilters_()">
              <option value="">Semua Tahun</option>
            </select>

            <button
              type="button"
              class="secondary-button"
              onclick="loadReportsDashboardData_(true)">
              Muat Ulang
            </button>

            <button
              id="reportsDownloadPdfButton"
              type="button"
              class="primary-button"
              onclick="downloadReportsDashboard_('pdf')">
              Unduh PDF — Artikel
            </button>

            <button
              id="reportsDownloadExcelButton"
              type="button"
              class="secondary-button"
              onclick="downloadReportsDashboard_('xlsx')">
              Unduh Excel — Artikel
            </button>
          </div>
        </div>

        <div class="reports-tabs">
          <button
            type="button"
            class="reports-tab-button active"
            data-report-tab="article"
            onclick="switchReportsTab_('article', this)">
            Laporan Artikel
          </button>

          <button
            type="button"
            class="reports-tab-button"
            data-report-tab="editorial"
            onclick="switchReportsTab_('editorial', this)">
            Laporan Editorial
          </button>

        </div>
      </div>

      <div id="reportsActiveContent"></div>
    `;

    renderReportsActiveTab_();
    applyRoleVisibility_();
  }

  async function loadReportsDashboardData_(force) {
    if (
      reportsDashboardState_.loaded &&
      !force
    ) {
      return;
    }

    const yearSelect = document.getElementById(
      'reportsYearFilter'
    );

    const editionSelect = document.getElementById(
      'reportsEditionFilter'
    );

    const selectedYear = yearSelect
      ? yearSelect.value
      : reportsDashboardState_.selectedYear;

    const selectedEdition = editionSelect
      ? editionSelect.value
      : reportsDashboardState_.selectedEdition;

    try {
      const result = await callServer(
        'getReportsDashboardData',
        selectedYear,
        selectedEdition,
        Boolean(force)
      );

      reportsDashboardState_.loaded = true;
      reportsDashboardState_.selectedYear =
        result.selectedYear || '';
      reportsDashboardState_.selectedEdition =
        result.selectedEdition || '';
      reportsDashboardState_.years =
        result.years || [];
      reportsDashboardState_.editions =
        result.editions || [];
      reportsDashboardState_.article =
        result.article || { summary: {} };
      reportsDashboardState_.editorial =
        result.editorial || { summary: {} };
      reportsDashboardState_.financial =
        result.financial || { summary: {} };

      renderReportsFilterOptions_();
      renderReportsActiveTab_();
    } catch (error) {
      showToast(
        settingsErrorMessage_(error),
        'error'
      );
    }
  }

  function renderReportsFilterOptions_() {
    const yearSelect = document.getElementById(
      'reportsYearFilter'
    );

    const editionSelect = document.getElementById(
      'reportsEditionFilter'
    );

    if (yearSelect) {
      yearSelect.innerHTML = [
        '<option value="">Semua Tahun</option>'
      ].concat(
        reportsDashboardState_.years.map(
          function (year) {
            return `
              <option value="${escapeHtml(year)}">
                ${escapeHtml(year)}
              </option>
            `;
          }
        )
      ).join('');

      yearSelect.value =
        reportsDashboardState_.selectedYear || '';
    }

    if (editionSelect) {
      editionSelect.innerHTML = [
        '<option value="">Semua Edisi</option>'
      ].concat(
        reportsDashboardState_.editions.map(
          function (edition) {
            return `
              <option value="${escapeHtml(edition)}">
                ${escapeHtml(edition)}
              </option>
            `;
          }
        )
      ).join('');

      editionSelect.value =
        reportsDashboardState_.selectedEdition || '';
    }
  }

  function changeReportsFilters_() {
    reportsDashboardState_.selectedYear =
      getInputValue_('reportsYearFilter');
    reportsDashboardState_.selectedEdition =
      getInputValue_('reportsEditionFilter');
    reportsDashboardState_.loaded = false;
    loadReportsDashboardData_(true);
  }

  function switchReportsTab_(tabName, button) {
    if (
      tabName === 'financial' &&
      !(internalAuthState_.user && internalAuthState_.user.canAccessFinancial)
    ) {
      showToast('Laporan Keuangan dapat dilihat oleh Admin, Finance, Journal Manager, atau Journal Editor.', 'error');
      return;
    }
    reportsDashboardState_.activeTab = tabName;

    document.querySelectorAll(
      '.reports-tab-button'
    ).forEach(function (item) {
      item.classList.remove('active');
    });

    if (button) {
      button.classList.add('active');
    }

    updateReportsDownloadLabels_();
    renderReportsActiveTab_();
  }

  function updateReportsDownloadLabels_() {
    const labels = {
      article: 'Artikel',
      editorial: 'Editorial',
      financial: 'Keuangan'
    };
    const label = labels[reportsDashboardState_.activeTab] || 'Artikel';
    const pdfButton = document.getElementById('reportsDownloadPdfButton');
    const excelButton = document.getElementById('reportsDownloadExcelButton');

    if (pdfButton) pdfButton.textContent = 'Unduh PDF — ' + label;
    if (excelButton) excelButton.textContent = 'Unduh Excel — ' + label;
  }

  function formatReportCount_(value) {
    const numericValue = Number(value);
    return new Intl.NumberFormat('id-ID', {
      maximumFractionDigits: 0
    }).format(Number.isFinite(numericValue) ? numericValue : 0);
  }

  function setReportsContentType_(container, type) {
    ['article-report-content', 'editorial-report-content', 'financial-report-content']
      .forEach(function (className) { container.classList.remove(className); });
    container.classList.add(type + '-report-content');
  }

  function formatReportCurrency_(value) {
    const numericValue = Number(value);
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(Number.isFinite(numericValue) ? numericValue : 0);
  }

  function renderReportsSummaryCards_(items) {
    return `
      <div class="reports-summary-grid">
        ${items.map(function (item) {
          const displayValue = item.currency
            ? formatReportCurrency_(item.value)
            : formatReportCount_(item.value);

          return `
            <article class="reports-summary-card">
              <span>${escapeHtml(item.label)}</span>
              <strong>${escapeHtml(displayValue)}</strong>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderReportsTable_(
    headers,
    rows,
    cellRenderer
  ) {
    const safeRows = rows && rows.length
      ? rows
      : [headers.map(function (_, index) {
          return index === 0 ? 'Belum ada data' : '-';
        })];

    const body = safeRows.map(function (row) {
      return `
        <tr>
          ${row.map(function (value, columnIndex) {
            const rendered = cellRenderer
              ? cellRenderer(
                  value,
                  columnIndex,
                  row
                )
              : escapeHtml(value);

            return `<td>${rendered}</td>`;
          }).join('')}
        </tr>
      `;
    }).join('');

    return `
      <div class="table-wrapper reports-table-wrapper">
        <table class="data-table reports-table">
          <thead>
            <tr>
              ${headers.map(function (header) {
                return `<th>${escapeHtml(header)}</th>`;
              }).join('')}
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    `;
  }

  function renderReportsSection_(title, description, table) {
    return `
      <section class="content-card reports-section-card">
        <div class="reports-section-heading">
          <h4>${escapeHtml(title)}</h4>
          <p>${escapeHtml(description)}</p>
        </div>
        ${table}
      </section>
    `;
  }

  function renderReportsActiveTab_() {
    const container = document.getElementById(
      'reportsActiveContent'
    );

    if (!container) {
      return;
    }

    if (reportsDashboardState_.activeTab === 'editorial') {
      renderEditorialReport_(container);
      return;
    }

    if (reportsDashboardState_.activeTab === 'financial') {
      renderFinancialReport_(container);
      return;
    }

    renderArticleReport_(container);
  }

  function renderArticleReport_(container) {
    setReportsContentType_(container, 'article');
    const report = reportsDashboardState_.article || {};
    const summary = report.summary || {};

    const summaryCards = renderReportsSummaryCards_([
      { label: 'Total Artikel', value: summary.totalArticles },
      { label: 'Accepted for Processing', value: summary.acceptedForProcessing },
      { label: 'Process on Hold', value: summary.processOnHold },
      { label: 'Rejected', value: summary.rejected },
      { label: 'In Review', value: summary.inReview },
      { label: 'Request Revision', value: summary.requestRevision },
      { label: 'Accepted', value: summary.accepted },
      { label: 'In Press', value: summary.inPress },
      { label: 'Publish', value: summary.publish }
    ]);

    const groupTable = function (records, countLabel) {
      return renderReportsTable_(
        ['Kategori', countLabel || 'Jumlah Artikel'],
        (records || []).map(function (record) {
          return [record.label, record.count];
        }),
        function (value, columnIndex) {
          return columnIndex === 1
            ? escapeHtml(formatReportCount_(value))
            : escapeHtml(value);
        }
      )
        .replace(
          'table-wrapper reports-table-wrapper',
          'table-wrapper reports-table-wrapper compact-group-report-wrapper'
        )
        .replace(
          'data-table reports-table',
          'data-table reports-table compact-group-report-table'
        );
    };

    container.innerHTML = `
      ${summaryCards}
      <div class="reports-section-grid">
        ${renderReportsSection_(
          'Author Berdasarkan Affiliation',
          'Jumlah penulis menurut Affiliation pada filter aktif; penulis dengan afiliasi yang sama tetap dihitung masing-masing.',
          groupTable(report.affiliations, 'Jumlah Author')
        )}
        ${renderReportsSection_(
          'Author Berdasarkan Negara',
          'Jumlah penulis menurut Country pada filter aktif; negara yang sama tetap dihitung untuk setiap penulis.',
          groupTable(report.countries, 'Jumlah Author')
        )}
      </div>
      <div class="reports-section-grid reports-taxonomy-grid">
        ${renderReportsSection_(
          'Artikel Berdasarkan Focus & Scope',
          'Distribusi artikel menurut Focus & Scope.',
          groupTable(report.focusScopes)
        )}
        ${renderReportsSection_(
          'Artikel Berdasarkan Subjects Area (Scopus)',
          'Distribusi artikel menurut Subjects Area (Scopus).',
          groupTable(report.subjectAreas)
        )}
      </div>
      <section class="content-card reports-section-card author-report-section">
        <div class="reports-section-heading">
          <h4>Artikel Berdasarkan Author</h4>
          <p>Deteksi Author berulang berdasarkan pasangan nama dan afiliasi yang sama.</p>
        </div>
        <div class="author-report-filters">
          <input id="authorReportKeyword" class="form-control" type="search"
            placeholder="Cari Author, Affiliation, Article ID, atau Title"
            oninput="renderAuthorReportTable_()">
          <select id="authorReportIndication" class="form-control" onchange="renderAuthorReportTable_()">
            <option value="ALL">Semua Author</option>
            <option value="REPEATED">Author Berulang</option>
            <option value="DUPLICATE">Potensi Artikel Ganda</option>
            <option value="FORMAT">Perlu Pemeriksaan Format</option>
          </select>
          <select id="authorReportPosition" class="form-control" onchange="renderAuthorReportTable_()">
            <option value="">Semua Posisi Author</option>
            ${Array.from({length: 7}, function (_, index) {
              return '<option value="Author ' + (index + 1) + '">Author ' + (index + 1) + '</option>';
            }).join('')}
          </select>
        </div>
        <div id="authorReportTableHost"></div>
      </section>
    `;
    renderAuthorReportTable_();
  }

  function renderAuthorReportTable_() {
    const host = document.getElementById('authorReportTableHost');
    if (!host) return;
    const report = reportsDashboardState_.article || {};
    const keyword = String(document.getElementById('authorReportKeyword')?.value || '')
      .trim().toLowerCase();
    const indication = String(document.getElementById('authorReportIndication')?.value || 'ALL');
    const position = String(document.getElementById('authorReportPosition')?.value || '');
    const records = (report.authors || []).filter(function (record) {
      const searchable = [record.author, record.affiliation, record.articleId, record.title]
        .join(' ').toLowerCase();
      if (keyword && searchable.indexOf(keyword) === -1) return false;
      if (position && record.position !== position) return false;
      if (indication === 'REPEATED' && record.indication === 'TIDAK TERINDIKASI') return false;
      if (indication === 'DUPLICATE' && record.indication !== 'POTENSI ARTIKEL GANDA') return false;
      if (indication === 'FORMAT' && record.formatStatus !== 'PERLU PEMERIKSAAN FORMAT') return false;
      return true;
    });
    host.innerHTML = renderReportsTable_(
      ['Author', 'Affiliation', 'Article ID', 'Title', 'Posisi Author',
        'Jumlah Kemunculan', 'Indikasi'],
      records.map(function (record) {
        return [record.author, record.affiliation, record.articleId, record.title,
          record.position, record.occurrences, record.indication];
      }),
      function (value, columnIndex) {
        if (columnIndex === 5) return escapeHtml(formatReportCount_(value));
        if (columnIndex === 6) {
          const className = value === 'POTENSI ARTIKEL GANDA' ? 'author-duplicate' :
            value === 'AUTHOR BERULANG' ? 'author-repeated' : 'author-clear';
          return '<span class="author-indication ' + className + '">' + escapeHtml(value) + '</span>';
        }
        return escapeHtml(value);
      }
    );
  }

  function renderEditorialReport_(container) {
    setReportsContentType_(container, 'editorial');
    const report = reportsDashboardState_.editorial || {};
    const summary = report.summary || {};

    const editionTable = renderReportsTable_(
      ['Publication Plan', 'Month', 'Year', 'Jumlah Artikel'],
      (report.editions || []).map(function (record) {
        return [
          record.publicationPlan,
          record.month,
          record.year,
          record.articleCount
        ];
      }),
      function (value, columnIndex) {
        return columnIndex === 3
          ? escapeHtml(formatReportCount_(value))
          : escapeHtml(value);
      }
    );

    const reviewerTable = renderReportsTable_(
      [
        'Reviewer ID', 'Full Name', 'Total Penugasan',
        'Article ID', 'In Review', 'Complete', 'Cancelled'
      ],
      (report.reviewers || []).map(function (record) {
        return [
          record.reviewerId || '-',
          record.fullName,
          record.totalAssigned,
          record.articleIds || [],
          record.inReview,
          record.complete,
          record.cancelled
        ];
      }),
      function (value, columnIndex) {
        if (columnIndex === 3 && Array.isArray(value)) {
          return renderWorkloadArticleLinks_(value);
        }

        if (columnIndex >= 2 && columnIndex !== 3) {
          return escapeHtml(formatReportCount_(value));
        }

        return escapeHtml(value);
      }
    );

    const editorTable = renderReportsTable_(
      [
        'Editor ID', 'Full Name', 'Role', 'Total Penugasan',
        'Article ID', 'In Review', 'Request Revision',
        'Accepted', 'In Press', 'Publish'
      ],
      (report.editors || []).map(function (record) {
        return [
          record.editorId || '-',
          record.fullName,
          record.role,
          record.totalAssigned,
          record.articleIds || [],
          record.inReview,
          record.requestRevision,
          record.accepted,
          record.inPress,
          record.publish
        ];
      }),
      function (value, columnIndex) {
        if (columnIndex === 4 && Array.isArray(value)) {
          return renderWorkloadArticleLinks_(value);
        }

        if (columnIndex >= 3 && columnIndex !== 4) {
          return escapeHtml(formatReportCount_(value));
        }

        return escapeHtml(value);
      }
    );

    container.innerHTML = `
      ${renderReportsSummaryCards_([
        { label: 'Artikel Sedang Diproses', value: summary.articlesInProcess },
        { label: 'Review Complete', value: summary.reviewsComplete },
        { label: 'Review In Review', value: summary.reviewsInReview },
        { label: 'Artikel Dipetakan', value: summary.mappedArticles },
        { label: 'Penugasan Reviewer', value: summary.reviewerAssignments },
        { label: 'Penugasan Editor', value: summary.editorAssignments }
      ])}
      ${renderReportsSection_(
        'Rekap Berdasarkan Edisi',
        'Jumlah artikel yang telah dipetakan ke setiap edisi.',
        editionTable
      )}
      ${renderReportsSection_(
        'Rekap Reviewer',
        'Penugasan Reviewer berdasarkan nama dan Article ID.',
        reviewerTable
      )}
      ${renderReportsSection_(
        'Rekap Editor Berdasarkan Peran',
        'Penugasan Editor dipisahkan menurut perannya.',
        editorTable
      )}
    `;
    const editorialTables = container.querySelectorAll('.reports-table');
    if (editorialTables[0]) editorialTables[0].classList.add('editorial-edition-table');
    if (editorialTables[1]) editorialTables[1].classList.add('editorial-reviewer-table');
    if (editorialTables[2]) editorialTables[2].classList.add('editorial-editor-table');
  }

  function renderPaymentApplicationStatus_(records) {
    if (!records.length) {
      return `<section class="content-card reports-section-card integrated-finance-workflow-card">
        <div class="reports-section-heading"><div><h4>Status Pengajuan Pembayaran</h4>
        <p>Belum ada pengajuan pembayaran.</p></div></div></section>`;
    }
    const cards = records.map(function (record) {
      const typeLabel = record.type === 'HONORARIUM' ? 'Batch Pembayaran Honorarium' : 'Pembayaran Umum';
      return `<article class="payment-application-status-item">
        <div class="payment-application-status-head"><div><span class="payment-application-type">${escapeHtml(typeLabel)}</span>
          <strong>${escapeHtml(record.id || '-')}</strong><small>${escapeHtml(record.period || '-')}</small></div>
          ${honorariumBadge_(record.status || '-')}</div>
        <div class="payment-application-status-meta">
          <span><b>Nominal</b>${escapeHtml(formatReportCurrency_(record.amount || 0))}</span>
          <span><b>Diajukan</b>${escapeHtml(record.submittedBy || '-')}${record.submittedOnDate ? '<small>' + escapeHtml(record.submittedOnDate) + '</small>' : ''}</span>
          <span><b>Diperiksa</b>${escapeHtml(record.reviewedBy || '-')}${record.reviewedOnDate ? '<small>' + escapeHtml(record.reviewedOnDate) + '</small>' : ''}</span>
          <span><b>Disetujui</b>${escapeHtml(record.approvedBy || '-')}${record.approvedOnDate ? '<small>' + escapeHtml(record.approvedOnDate) + '</small>' : ''}</span>
          <span><b>Dibayar</b>${escapeHtml(record.paidBy || '-')}${record.paidOnDate ? '<small>' + escapeHtml(record.paidOnDate) + '</small>' : ''}</span>
        </div>
        ${record.correctionNotes ? '<div class="honorarium-correction-note"><b>Catatan koreksi:</b> ' + escapeHtml(record.correctionNotes) + '</div>' : ''}
        <div class="button-row"><button type="button" class="secondary-button compact-action-button"
          data-type="${escapeHtml(record.type)}" data-id="${escapeHtml(record.id)}" data-period="${escapeHtml(record.period || '')}"
          onclick="inspectPaymentApplication_(this.dataset.type,this.dataset.id,this.dataset.period)">Periksa</button></div>
      </article>`;
    }).join('');
    return `<section class="content-card reports-section-card integrated-finance-workflow-card">
      <div class="reports-section-heading"><div><h4>Status Pengajuan Pembayaran</h4>
      <p>Status otomatis dari Batch Pembayaran Honorarium dan Pembayaran Umum.</p></div></div>
      <div class="payment-application-status-list">${cards}</div></section>`;
  }

  async function inspectPaymentApplication_(type, id, period) {
    if (type === 'HONORARIUM') {
      financeManagementState_.honorariumSubTab = 'payment-batches';
      const edition = String(period || '').match(/(January|May|September)[^0-9]*(20\d{2})/i);
      await switchFinanceManagementTab_('honorarium');
      if (edition) {
        financeManagementState_.honorariumEdition = edition[1] + ' ' + edition[2];
        await renderHonorariumWorkRecap_(true);
      }
      setTimeout(function () {
        const target = document.querySelector('[data-batch-id="' + cssEscapeValue_(id) + '"]');
        if (target) target.closest('.honorarium-batch-card').scrollIntoView({behavior:'smooth', block:'center'});
      }, 150);
      return;
    }
    await switchFinanceManagementTab_('general-payment');
    await renderGeneralPaymentPage_(true);
    setTimeout(function () {
      const target = document.querySelector('[data-id="' + cssEscapeValue_(id) + '"]');
      if (target) target.closest('tr').scrollIntoView({behavior:'smooth', block:'center'});
    }, 150);
  }

  function cssEscapeValue_(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(String(value || ''));
    return String(value || '').replace(/["\\]/g, '\\$&');
  }

  function renderFinancialReport_(container) {
    setReportsContentType_(container, 'financial');
    const report = reportsDashboardState_.financial || {};

    if (
      !internalAuthState_.user ||
      !internalAuthState_.user.canAccessFinancial ||
      report.locked
    ) {
      container.innerHTML = `
        <div class="content-card access-denied-card">
          <h4>Akses Laporan Keuangan Dibatasi</h4>
          <p>Laporan Keuangan dapat dilihat oleh Admin, Finance, Journal Manager, atau Journal Editor.</p>
        </div>
      `;
      return;
    }
    const summary = report.summary || {};
    const integrated = report.integrated || {};
    const integratedSummary = integrated.summary || {};
    const approval = integrated.approval || {};
    const cumulative = integrated.cumulative || {};
    const cumulativeSummary = cumulative.summary || {};
    const selectedFinancialYear = reportsDashboardState_.selectedYear ||
      financeToday_().slice(0, 4);

    const uniqueOptions = function (values) {
      return Array.from(new Set(values.filter(Boolean))).sort();
    };

    const optionHtml = function (values, emptyLabel) {
      return '<option value="">' + escapeHtml(emptyLabel) + '</option>' +
        uniqueOptions(values).map(function (value) {
          return '<option value="' + escapeHtml(value) + '">' +
            escapeHtml(value) + '</option>';
        }).join('');
    };

    const receiptYears = optionHtml(
      (report.receipts || []).map(function (record) { return record.settlementYear; }),
      'Semua Tahun Pelunasan'
    );
    const publicationYears = optionHtml(
      (report.receipts || []).concat(report.receivables || [])
        .map(function (record) { return record.publicationYear; }),
      'Semua Tahun Penerbitan'
    );
    const publicationPlans = optionHtml(
      (report.receipts || []).concat(report.receivables || [])
        .map(function (record) { return record.publicationPlan; }),
      'Semua Edisi'
    );
    const receivableStatuses = optionHtml(
      (report.receivables || []).map(function (record) { return record.apcStatus; }),
      'Semua Status Piutang'
    );
    const receivableAcceptedYears = optionHtml(
      (report.receivables || []).map(function (record) { return record.acceptedYear; }),
      'Semua Tahun Accepted'
    );

    const financialTable = renderReportsTable_(
      [
        'Publication Plan', 'Jumlah Artikel', 'Total APC',
        'Total Expedited Review', 'Total Other',
        'Tax Amount', 'Total Amount', 'Total Penerimaan',
        'Lunas', 'Belum Lunas'
      ],
      (report.editions || []).map(function (record) {
        return [
          record.publicationPlan,
          record.articleCount,
          record.totalApc,
          record.totalExpeditedReview,
          record.totalOther,
          record.totalTax,
          record.totalAmount,
          record.totalReceived,
          record.paid,
          record.outstanding
        ];
      }),
      function (value, columnIndex) {
        if (columnIndex >= 2 && columnIndex <= 7) {
          return escapeHtml(formatReportCurrency_(value));
        }

        if (columnIndex >= 1) {
          return escapeHtml(formatReportCount_(value));
        }

        return escapeHtml(value);
      }
    );

    const settlementYearTable = renderReportsTable_(
      [
        'Tahun Pelunasan',
        'Jumlah Artikel Lunas',
        'Total Uang Masuk'
      ],
      (report.settlementYears || []).map(function (record) {
        return [
          record.settlementYear,
          record.paidArticles,
          record.totalReceived
        ];
      }),
      function (value, columnIndex) {
        if (columnIndex === 2) {
          return escapeHtml(formatReportCurrency_(value));
        }

        if (columnIndex === 1) {
          return escapeHtml(formatReportCount_(value));
        }

        return escapeHtml(value);
      }
    );

    const integratedMoneyTable_ = function (records, includeActions) {
      return renderReportsTable_(
        ['Transaction ID', 'Date', 'Category', 'Pihak/Batch', 'Keterangan', 'Nominal', 'Status', 'Bukti', 'Aksi'],
        (records || []).map(function (record) {
          const action = includeActions && integrated.canManage && record.status !== 'CANCELLED' && record.source === 'MANUAL'
            ? '<button type="button" class="danger-button compact-action-button" data-id="' + escapeHtml(record.transactionId) + '" onclick="cancelManualFinancialTransaction_(this.dataset.id)">Cancel</button>' : '-';
          return [record.transactionId, record.date, record.category, record.counterparty,
            record.description, record.amount, record.status,
            record.proofUrl ? '<a href="' + escapeHtml(record.proofUrl) + '" target="_blank" rel="noopener">Lihat Bukti</a>' : '-', action];
        }),
        function (value, columnIndex) {
          if (columnIndex === 5) return escapeHtml(formatReportCurrency_(value));
          return columnIndex >= 7 ? value : escapeHtml(value);
        }
      ).replace('reports-table-wrapper',
        'reports-table-wrapper financial-money-table-wrapper')
        .replace('data-table reports-table',
          'data-table reports-table financial-money-table');
    };
    const expenseTable = integratedMoneyTable_(integrated.expenses || [], false);
    const manualIncomeTable = integratedMoneyTable_(integrated.manualIncome || [], false);
    const manualTable = integratedMoneyTable_(integrated.manualTransactions || [], true);
    const refundTable = renderReportsTable_(
      ['Correction ID', 'Tanggal', 'Kategori', 'Batch', 'Alasan', 'Nominal', 'Status', 'Tindakan'],
      (integrated.refunds || []).map(function (record) {
        const action = integrated.canManage && String(record.status || '').toUpperCase() === 'RECEIVABLE'
          ? '<button type="button" class="primary-button compact-action-button" data-id="' +
            escapeHtml(record.transactionId) +
            '" onclick="settleHonorariumRefundReceivableAction_(this.dataset.id)">Tandai Dikembalikan</button>'
          : '-';
        return [record.transactionId, record.date, record.category, record.counterparty,
          record.description, record.amount, record.status, action];
      }),
      function (value, columnIndex) {
        if (columnIndex === 5) return escapeHtml(formatReportCurrency_(value));
        return columnIndex === 7 ? value : escapeHtml(value);
      }
    );
    const cumulativeYearTable = renderReportsTable_(
      ['Tahun', 'Total Penerimaan', 'Total Pengeluaran', 'Surplus', 'Defisit', 'Saldo Kumulatif'],
      (cumulative.yearlyRecap || []).map(function (record) {
        return [record.year, record.totalIncome, record.totalExpense,
          record.surplus || 0, record.deficit || 0, record.cumulativeBalance];
      }),
      function (value, columnIndex) {
        if (columnIndex >= 1) return escapeHtml(formatReportCurrency_(value));
        return escapeHtml(value);
      }
    );
    const currentObligationTable = renderReportsTable_(
      ['Jenis Kewajiban', 'ID', 'Siklus/Periode', 'Penerima/Transaksi', 'Nilai Kewajiban', 'Status'],
      (cumulative.currentObligations || []).map(function (record) {
        return [record.typeLabel, record.id, record.cycle, record.recipientCount,
          record.amount, record.status];
      }),
      function (value, columnIndex) {
        if (columnIndex === 4) return escapeHtml(formatReportCurrency_(value));
        if (columnIndex === 3) return escapeHtml(formatReportCount_(value));
        return escapeHtml(value);
      }
    );

    container.innerHTML = `
      ${renderReportsSummaryCards_([
        { label: 'Total APC', value: summary.totalApc, currency: true },
        { label: 'Total Expedited Review', value: summary.totalExpeditedReview, currency: true },
        { label: 'Total Other', value: summary.totalOther, currency: true },
        { label: 'Total Pajak', value: summary.totalTax, currency: true },
        { label: 'Total Tagihan APC', value: summary.totalBilled, currency: true },
        { label: 'Total Penerimaan APC', value: summary.totalReceived, currency: true },
        { label: 'Total Uang Masuk Lainnya', value: summary.totalManualIncome, currency: true },
        { label: 'Total Uang Masuk', value: summary.totalIncome, currency: true },
        { label: 'Total Uang Keluar', value: summary.totalExpense, currency: true },
        { label: 'Saldo Bersih Tahun ' + selectedFinancialYear, value: summary.netBalance, currency: true },
        { label: 'Belum Invoice', value: summary.notInvoiced },
        { label: 'Belum Bayar', value: summary.unpaid },
        { label: 'Lunas', value: summary.paid },
        { label: 'Honorarium Belum Dibayar', value: summary.honorariumLiability, currency: true },
        { label: 'Piutang Pengembalian Honorarium', value: summary.refundReceivable, currency: true }
      ])}
      <section class="content-card reports-section-card cumulative-finance-card">
        <div class="reports-section-heading"><div>
          <h4>Ringkasan Keuangan Seluruh Periode JIP</h4>
          <p>Akumulasi seluruh penerimaan dan pengeluaran yang telah dicatat dalam aplikasi.</p>
        </div></div>
        ${renderReportsSummaryCards_([
          { label: 'Total Penerimaan Seluruh Periode', value: cumulativeSummary.totalIncome, currency: true },
          { label: 'Total Pengeluaran Seluruh Periode', value: cumulativeSummary.totalExpense, currency: true },
          { label: 'Saldo Bersih Seluruh Periode', value: cumulativeSummary.netBalance, currency: true }
        ])}
        <div class="reports-section-heading"><div><h4>Rekap Keuangan per Tahun</h4>
          <p>Saldo kumulatif dihitung berurutan dari tahun paling lama.</p></div></div>
        ${cumulativeYearTable}
      </section>
      ${renderReportsSection_(
        'Posisi Kewajiban Saat Ini',
        'Hanya kewajiban aktif yang belum dibayar. Setelah berstatus PAID, data tidak lagi muncul di tabel ini dan tetap tersimpan dalam riwayat.',
        renderReportsSummaryCards_([
          { label: 'Total Kewajiban Saat Ini', value: cumulativeSummary.totalObligation, currency: true }
        ]) + currentObligationTable
      )}
      ${renderPaymentApplicationStatus_(integrated.paymentApplications || [])}
      ${integrated.canManage ? `<section class="content-card reports-section-card"><div class="reports-section-heading"><div><h4>Input Transaksi Manual</h4><p>Khusus uang masuk di luar pembayaran Invoice. Uang keluar diajukan melalui tab Pembayaran Umum.</p></div></div>
        <form onsubmit="saveManualFinancialTransaction_(event)"><div class="form-grid">
          <label>Jenis Transaksi<select id="manualFinanceType" class="form-control"><option value="INCOME">Uang Masuk Lainnya</option></select></label>
          <label>Tanggal<input id="manualFinanceDate" type="date" class="form-control" value="${escapeHtml(financeToday_())}" required></label>
          <label>Kategori<select id="manualFinanceCategory" class="form-control"><option>Operasional Jurnal</option><option>Editing dan Layout</option><option>Administrasi</option><option>Refund</option><option>Others</option></select></label>
          <label>Penerima/Sumber<input id="manualFinanceCounterparty" class="form-control"></label>
          <label class="full-width">Keperluan/Keterangan<input id="manualFinanceDescription" class="form-control" required></label>
          <label>Nominal IDR<input id="manualFinanceAmount" type="number" min="1" step="1" class="form-control" required></label>
          <label>Nomor Referensi<input id="manualFinanceReference" class="form-control"></label>
          <label>Bukti Transaksi<input id="manualFinanceProof" type="file" class="form-control" accept="application/pdf,image/jpeg,image/png"></label>
          <label class="full-width">Catatan<textarea id="manualFinanceNotes" class="form-control" rows="2"></textarea></label>
          <label class="permission-note"><input id="manualFinanceIsTest" type="checkbox"> TEST — dapat dibersihkan permanen</label>
        </div><button type="submit" class="primary-button">Simpan Transaksi</button></form></section>` : ''}
      ${renderReportsSection_('Daftar Uang Keluar', 'Honorarium PAID dan pengeluaran manual berdasarkan tanggal transaksi.', expenseTable)}
      ${renderReportsSection_('Uang Masuk Lainnya', 'Pemasukan manual di luar pembayaran Invoice.', manualIncomeTable)}
      ${renderReportsSection_('Piutang Pengembalian Honorarium', 'Kelebihan pembayaran honorarium yang belum dikembalikan. Setelah diselesaikan, nilainya dicatat otomatis sebagai uang masuk.', refundTable)}
      ${renderReportsSection_('Riwayat Transaksi Manual', 'Transaksi CANCELLED tetap tampil sebagai jejak audit.', manualTable)}
      ${renderReportsSection_(
        'Rekap Keuangan Berdasarkan Edisi',
        'Nominal APC, pajak, tagihan, dan penerimaan pada setiap edisi.',
        financialTable
      )}
      ${renderReportsSection_(
        'Uang Masuk Berdasarkan Tahun Pelunasan',
        'Pembayaran LUNAS dikelompokkan berdasarkan tahun Paid on Date tanpa membedakan edisi penerbitan.',
        settlementYearTable
      )}

      <section class="content-card reports-section-card">
        <div class="reports-section-heading">
          <div>
            <h4>Rincian Uang Masuk</h4>
            <p>Periode keuangan berdasarkan Paid on Date; periode penerbitan berdasarkan Publication Plan.</p>
          </div>
        </div>
        <div class="reports-filter-controls">
          <select id="financialReceiptYearFilter" onchange="refreshFinancialDetailTables_()">
            ${receiptYears}
          </select>
          <select id="financialReceiptMonthFilter" onchange="refreshFinancialDetailTables_()">
            <option value="">Semua Bulan Pelunasan</option>
            <option value="01">January</option><option value="02">February</option>
            <option value="03">March</option><option value="04">April</option>
            <option value="05">May</option><option value="06">June</option>
            <option value="07">July</option><option value="08">August</option>
            <option value="09">September</option><option value="10">October</option>
            <option value="11">November</option><option value="12">December</option>
          </select>
          <select id="financialPublicationYearFilter" onchange="refreshFinancialDetailTables_()">
            ${publicationYears}
          </select>
          <select id="financialPublicationPlanFilter" onchange="refreshFinancialDetailTables_()">
            ${publicationPlans}
          </select>
          <input type="search" id="financialReceiptKeywordFilter"
            placeholder="Cari Article ID, judul, atau invoice"
            onkeydown="if (event.key === 'Enter') refreshFinancialDetailTables_()">
          <button type="button" class="primary-button financial-search-button"
            onclick="refreshFinancialDetailTables_()">Cari</button>
        </div>
        <div id="financialReceiptSummary"></div>
        <div id="financialReceiptTable"></div>
      </section>

      <section class="content-card reports-section-card">
        <div class="reports-section-heading">
          <div>
            <h4>Laporan Pajak Berdasarkan Tahun</h4>
            <p>Pajak dikelompokkan menurut tahun Paid on Date, bukan tahun penerbitan.</p>
          </div>
        </div>
        <div id="financialTaxTable"></div>
      </section>

      <section class="content-card reports-section-card">
        <div class="reports-section-heading">
          <div>
            <h4>Daftar Piutang/Belum Lunas</h4>
            <p>Artikel keluar dari daftar ini setelah APCs Status menjadi LUNAS.</p>
          </div>
        </div>
        <div class="reports-filter-controls">
          <select id="financialReceivableStatusFilter" onchange="refreshFinancialDetailTables_()">
            ${receivableStatuses}
          </select>
          <select id="financialReceivableAcceptedYearFilter" onchange="refreshFinancialDetailTables_()">
            ${receivableAcceptedYears}
          </select>
          <select id="financialReceivablePublicationYearFilter" onchange="refreshFinancialDetailTables_()">
            ${publicationYears}
          </select>
          <select id="financialReceivablePublicationPlanFilter" onchange="refreshFinancialDetailTables_()">
            ${publicationPlans}
          </select>
          <select id="financialReceivableAgeFilter" onchange="refreshFinancialDetailTables_()">
            <option value="">Semua Lama Menunggu</option>
            <option value="0-30">0–30 hari</option>
            <option value="31-60">31–60 hari</option>
            <option value="61+">Lebih dari 60 hari</option>
          </select>
          <input type="search" id="financialReceivableKeywordFilter"
            placeholder="Cari Article ID, judul, invoice, atau email"
            onkeydown="if (event.key === 'Enter') refreshFinancialDetailTables_()">
          <button type="button" class="primary-button financial-search-button"
            onclick="refreshFinancialDetailTables_()">Cari</button>
        </div>
        <div id="financialReceivableSummary"></div>
        <div id="financialReceivableTable"></div>
      </section>
    `;

    const financialSummaryGrid = container.querySelector('.reports-summary-grid');
    if (financialSummaryGrid) {
      financialSummaryGrid.classList.add('financial-main-summary-grid');
    }
    const initialFinancialTables = container.querySelectorAll('.reports-table');
    if (initialFinancialTables[0]) {
      initialFinancialTables[0].classList.add('financial-edition-table');
      initialFinancialTables[0].parentElement.classList.add('financial-wide-table-wrapper');
    }

    refreshFinancialDetailTables_();
  }

  function financialFilterValue_(id) {
    const element = document.getElementById(id);
    return element ? String(element.value || '').trim() : '';
  }

  function refreshFinancialDetailTables_() {
    const report = reportsDashboardState_.financial || {};
    const receiptYear = financialFilterValue_('financialReceiptYearFilter');
    const receiptMonth = financialFilterValue_('financialReceiptMonthFilter');
    const publicationYear = financialFilterValue_('financialPublicationYearFilter');
    const publicationPlan = financialFilterValue_('financialPublicationPlanFilter');
    const receiptKeyword = financialFilterValue_('financialReceiptKeywordFilter').toLowerCase();

    const receipts = (report.receipts || []).filter(function (record) {
      const searchable = [record.articleId, record.title, record.invoiceNumber]
        .join(' ').toLowerCase();
      return (!receiptYear || record.settlementYear === receiptYear) &&
        (!receiptMonth || record.settlementMonth === receiptMonth) &&
        (!publicationYear || record.publicationYear === publicationYear) &&
        (!publicationPlan || record.publicationPlan === publicationPlan) &&
        (!receiptKeyword || searchable.indexOf(receiptKeyword) !== -1);
    });

    const receiptSummary = receipts.reduce(function (summary, record) {
      summary.totalApc += Number(record.totalApc || 0);
      summary.totalExpeditedReview += Number(record.expeditedReview || 0);
      summary.totalOther += Number(record.other || 0);
      summary.totalTax += Number(record.taxAmount || 0);
      summary.totalReceived += Number(record.amountPaid || record.totalAmount || 0);
      summary.totalDifference += Number(record.difference || 0);
      return summary;
    }, {totalApc: 0, totalExpeditedReview: 0, totalOther: 0,
      totalTax: 0, totalReceived: 0, totalDifference: 0});

    const receiptSummaryElement = document.getElementById('financialReceiptSummary');
    if (receiptSummaryElement) {
      receiptSummaryElement.innerHTML = renderReportsSummaryCards_([
        {label: 'Jumlah Transaksi', value: receipts.length},
        {label: 'Total APC', value: receiptSummary.totalApc, currency: true},
        {label: 'Total Expedited Review', value: receiptSummary.totalExpeditedReview, currency: true},
        {label: 'Total Other', value: receiptSummary.totalOther, currency: true},
        {label: 'Total Pajak APC', value: receiptSummary.totalTax, currency: true},
        {label: 'Total Uang Masuk APC', value: receiptSummary.totalReceived, currency: true},
        {label: 'Total Selisih', value: receiptSummary.totalDifference, currency: true}
      ]);
      const receiptSummaryGrid = receiptSummaryElement.querySelector('.reports-summary-grid');
      if (receiptSummaryGrid) {
        receiptSummaryGrid.classList.add('financial-receipt-summary-grid');
      }
    }

    const receiptTableElement = document.getElementById('financialReceiptTable');
    if (receiptTableElement) {
      receiptTableElement.innerHTML = renderReportsTable_(
        ['Article ID', 'Title', 'Invoice Number', 'Total APC', 'Expedited Review',
          'Other', 'Tax Amount', 'Total Amount', 'Amount Paid', 'Selisih', 'Paid on Date',
          'Tahun Pelunasan', 'Publication Plan', 'Tahun Penerbitan', 'Final Status'],
        receipts.map(function (record) {
          return [record.articleId, record.title, record.invoiceNumber,
            record.totalApc, record.expeditedReview, record.other,
            record.taxAmount, record.totalAmount, record.amountPaid,
            record.difference, record.paidOnDate,
            record.settlementYear, record.publicationPlan,
            record.publicationYear || '-', record.finalStatus];
        }),
        function (value, columnIndex) {
          if (columnIndex >= 3 && columnIndex <= 9) {
            return escapeHtml(formatReportCurrency_(value));
          }
          return escapeHtml(value);
        }
      );
      const receiptTable = receiptTableElement.querySelector('.reports-table');
      if (receiptTable) {
        receiptTable.classList.add('financial-receipt-detail-table', 'financial-sticky-id-table');
        receiptTable.parentElement.classList.add('financial-wide-table-wrapper');
      }
    }

    const taxMap = new Map();
    receipts.forEach(function (record) {
      const group = taxMap.get(record.settlementYear) || {
        year: record.settlementYear, count: 0, apc: 0, tax: 0, received: 0
      };
      group.count += 1;
      group.apc += Number(record.subtotalInvoice ||
        (Number(record.totalApc || 0) + Number(record.expeditedReview || 0) +
          Number(record.other || 0)));
      group.tax += Number(record.taxAmount || 0);
      group.received += Number(record.amountPaid || record.totalAmount || 0);
      taxMap.set(record.settlementYear, group);
    });
    const taxRows = Array.from(taxMap.values()).sort(function (a, b) {
      return Number(b.year) - Number(a.year);
    });
    const taxTableElement = document.getElementById('financialTaxTable');
    if (taxTableElement) {
      taxTableElement.innerHTML = renderReportsTable_(
        ['Tahun Pelunasan', 'Jumlah Artikel Lunas', 'Total APC', 'Total Pajak', 'Total Penerimaan'],
        taxRows.map(function (record) {
          return [record.year, record.count, record.apc, record.tax, record.received];
        }),
        function (value, columnIndex) {
          return columnIndex >= 2
            ? escapeHtml(formatReportCurrency_(value))
            : escapeHtml(value);
        }
      );
      const taxTable = taxTableElement.querySelector('.reports-table');
      if (taxTable) taxTable.classList.add('financial-tax-table');
    }

    const receivableStatus = financialFilterValue_('financialReceivableStatusFilter');
    const receivableAcceptedYear = financialFilterValue_('financialReceivableAcceptedYearFilter');
    const receivablePublicationYear = financialFilterValue_('financialReceivablePublicationYearFilter');
    const receivablePublicationPlan = financialFilterValue_('financialReceivablePublicationPlanFilter');
    const receivableAge = financialFilterValue_('financialReceivableAgeFilter');
    const receivableKeyword = financialFilterValue_('financialReceivableKeywordFilter').toLowerCase();
    const receivables = (report.receivables || []).filter(function (record) {
      const days = Number(record.waitingDays || 0);
      const ageMatches = !receivableAge ||
        (receivableAge === '0-30' && days <= 30) ||
        (receivableAge === '31-60' && days >= 31 && days <= 60) ||
        (receivableAge === '61+' && days > 60);
      const searchable = [record.articleId, record.title, record.invoiceNumber,
        record.correspondenceEmail].join(' ').toLowerCase();
      return (!receivableStatus || record.apcStatus === receivableStatus) &&
        (!receivableAcceptedYear || record.acceptedYear === receivableAcceptedYear) &&
        (!receivablePublicationYear || record.publicationYear === receivablePublicationYear) &&
        (!receivablePublicationPlan || record.publicationPlan === receivablePublicationPlan) &&
        ageMatches && (!receivableKeyword || searchable.indexOf(receivableKeyword) !== -1);
    });

    const receivableTotal = receivables.reduce(function (total, record) {
      return total + Number(record.totalAmount || 0);
    }, 0);
    const receivableSummaryElement = document.getElementById('financialReceivableSummary');
    if (receivableSummaryElement) {
      receivableSummaryElement.innerHTML = renderReportsSummaryCards_([
        {label: 'Jumlah Piutang', value: receivables.length},
        {label: 'Total Belum Lunas', value: receivableTotal, currency: true}
      ]);
      const receivableSummaryGrid = receivableSummaryElement.querySelector('.reports-summary-grid');
      if (receivableSummaryGrid) {
        receivableSummaryGrid.classList.add('financial-receivable-summary-grid');
      }
    }

    const receivableTableElement = document.getElementById('financialReceivableTable');
    if (receivableTableElement) {
      receivableTableElement.innerHTML = renderReportsTable_(
        ['Article ID', 'Title', 'Accepted on Date', 'Invoice Number',
          'Total APC', 'Tax Amount', 'Total Amount', 'APCs Status',
          'Payment Status', 'Publication Plan', 'Lama Menunggu', 'Correspondence Email'],
        receivables.map(function (record) {
          return [record.articleId, record.title, record.acceptedOnDate,
            record.invoiceNumber || '-', record.totalApc, record.taxAmount,
            record.totalAmount, record.apcStatus, record.paymentStatus || '-',
            record.publicationPlan, record.waitingDays === '' ? '-' : record.waitingDays + ' hari',
            record.correspondenceEmail];
        }),
        function (value, columnIndex) {
          return columnIndex >= 4 && columnIndex <= 6
            ? escapeHtml(formatReportCurrency_(value))
            : escapeHtml(value);
        }
      );
      const receivableTable = receivableTableElement.querySelector('.reports-table');
      if (receivableTable) {
        receivableTable.classList.add('financial-receivable-table', 'financial-sticky-id-table');
        receivableTable.parentElement.classList.add('financial-wide-table-wrapper');
      }
    }
  }

  async function downloadReportsDashboard_(format) {
    const selectedYear = getInputValue_(
      'reportsYearFilter'
    );

    const selectedEdition = getInputValue_(
      'reportsEditionFilter'
    );

    const isPdf = format === 'pdf';
    const reportType = reportsDashboardState_.activeTab || 'article';
    const reportLabels = {
      article: 'Laporan Artikel',
      editorial: 'Laporan Editorial',
      financial: 'Laporan Keuangan'
    };
    const reportLabel = reportLabels[reportType] || 'Laporan Artikel';

    showLoading(
      isPdf
        ? 'Menyiapkan ' + reportLabel + ' dalam PDF...'
        : 'Menyiapkan ' + reportLabel + ' dalam Excel...'
    );

    try {
      const result = await callServer(
        'downloadReportsDashboard',
        format,
        selectedYear,
        selectedEdition,
        reportType
      );

      if (!result || !result.base64) {
        throw new Error(
          'File laporan tidak berhasil dibuat.'
        );
      }

      const blob = base64ToDownloadBlob_(
        result.base64,
        result.mimeType
      );

      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');

      anchor.href = downloadUrl;
      anchor.download = result.fileName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(function () {
        URL.revokeObjectURL(downloadUrl);
      }, 1000);

      showToast(
        isPdf
          ? 'Laporan lengkap PDF berhasil diunduh.'
          : 'Laporan lengkap Excel berhasil diunduh.',
        'success'
      );
    } catch (error) {
      showToast(
        settingsErrorMessage_(error),
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  function renderReviewerEditorSettingsPage_() {
    const container = document.getElementById(
      'settingsContent'
    );

    if (!container) {
      return;
    }

    const settingsAdmin = Boolean(
      internalAuthState_.user && internalAuthState_.user.isAdmin
    );
    const settingsDisabled = settingsAdmin ? '' : ' disabled';

    container.innerHTML = `
      <div class="settings-page-tabs" role="tablist" aria-label="Bagian Pengaturan">
        <button type="button" class="settings-page-tab-button active" data-settings-page-tab="system" onclick="switchSettingsSectionTab_('system', this)">Sistem dan Master Data</button>
        <button type="button" class="settings-page-tab-button" data-settings-page-tab="protected" onclick="switchSettingsSectionTab_('protected', this)">Master Data Status yang Dilindungi</button>
        <button type="button" class="settings-page-tab-button" data-settings-page-tab="backup" onclick="switchSettingsSectionTab_('backup', this)">Backup dan Pemulihan Database</button>
        ${settingsAdmin ? '<button type="button" class="settings-page-tab-button" data-settings-page-tab="maintenance" onclick="switchSettingsSectionTab_(\'maintenance\', this)">Pemeliharaan Sistem</button>' : ''}
        <button type="button" class="settings-page-tab-button" data-settings-page-tab="security" onclick="switchSettingsSectionTab_('security', this)">Keamanan Akun</button>
      </div>

      <section id="settingsSectionSystem" class="settings-page-panel active" data-settings-page-panel="system">
        <div id="systemSettingsPanelHost"></div>
      </section>

      <section id="settingsSectionPeople" class="settings-page-panel" data-settings-page-panel="people">
        <div class="settings-summary-grid" id="settingsMasterSummary"></div>

      <div class="content-card settings-master-card">
        <div class="card-heading settings-master-heading">
          <div>
            <h3>Reviewer dan Editor Master</h3>
            <p>
              Kelola data personel, persetujuan Reviewer,
              status aktif, dan pembagian peran Editor.
            </p>
          </div>

          <button
            type="button"
            class="secondary-button"
            onclick="loadReviewerEditorSettingsData_(true)">
            Muat Ulang
          </button>
        </div>

        <div class="settings-master-tabs">
          <button
            type="button"
            class="settings-tab-button active"
            data-settings-tab="reviewers"
            onclick="switchSettingsMasterTab_('reviewers', this)">
            Reviewer Master
          </button>

          <button
            type="button"
            class="settings-tab-button"
            data-settings-tab="editors"
            onclick="switchSettingsMasterTab_('editors', this)">
            Editor Master
          </button>

          <button
            type="button"
            class="settings-tab-button"
            data-settings-tab="users"
            onclick="switchSettingsMasterTab_('users', this)">
            Pengguna & Hak Akses
          </button>
        </div>

        <section
          id="settingsReviewerPanel"
          class="settings-master-panel active">
          <form
            id="reviewerMasterForm"
            class="settings-master-form"
            onsubmit="submitReviewerMaster_(event)">
            <input type="hidden" id="reviewerMasterRowNumber">

            <p class="permission-note reviewer-validation-note">
              Tanda wajib tambahan hanya berlaku untuk <strong>PUBLIC REGISTRATION</strong>. Data <strong>LEGACY IMPORT</strong> dan <strong>INTERNAL ENTRY</strong> dapat disimpan meskipun belum lengkap.
            </p>

            <section class="reviewer-master-section">
              <div class="reviewer-section-heading"><h4>Identity and Contact</h4><p>Identitas utama dan informasi kontak Reviewer.</p></div>
              <div class="form-grid three-columns">
                <label>Reviewer ID<input type="text" id="reviewerMasterId" placeholder="Otomatis setelah APPROVED" readonly></label>
                <label>Full Name<span class="required-mark">*</span><input type="text" id="reviewerMasterFullName" required></label>
                <label>Email<span class="required-mark public-reviewer-required hidden">*</span><input type="email" id="reviewerMasterEmail" data-public-reviewer-required></label>
                <label>Phone Number/WhatsApp<span class="required-mark public-reviewer-required hidden">*</span><input type="text" id="reviewerMasterPhoneNumber" data-public-reviewer-required></label>
                <label class="form-span-two">Affiliation<span class="required-mark public-reviewer-required hidden">*</span><textarea id="reviewerMasterAffiliation" rows="2" data-public-reviewer-required></textarea></label>
                <label>Country<span class="required-mark public-reviewer-required hidden">*</span><input type="text" id="reviewerMasterCountry" data-public-reviewer-required oninput="updateReviewerSourceRequirements_()"></label>
              </div>
            </section>

            <section class="reviewer-master-section">
              <div class="reviewer-section-heading"><h4>Bank Account and Tax Information</h4><p>Untuk administrasi honorarium dan perpajakan. Isian di aplikasi internal bersifat opsional dan dapat dilengkapi kemudian, termasuk untuk Reviewer lama.</p></div>
              <div class="form-grid three-columns">
                <label>Bank Name<input type="text" id="reviewerMasterBankName" maxlength="150" placeholder="Nama bank"></label>
                <label>Account Number<input type="text" id="reviewerMasterAccountNumber" maxlength="100" placeholder="Nomor rekening, termasuk angka nol di awal"></label>
                <label>Account Holder Name<input type="text" id="reviewerMasterAccountHolderName" maxlength="150" placeholder="Nama sesuai rekening bank"></label>
                <label class="form-span-two">NPWP / Tax Identification Number (TIN)<input type="text" id="reviewerMasterTaxId" maxlength="100" placeholder="NPWP atau nomor pajak negara asal"></label>
              </div>
            </section>

            <section class="reviewer-master-section">
              <div class="reviewer-section-heading"><h4>Academic Profiles and Expertise</h4><p>Pengidentifikasi akademik digunakan untuk verifikasi dan mencegah pendaftaran ganda.</p></div>
              <div class="form-grid reviewer-profile-grid">
                <label>
                  ORCID ID URL<span class="required-mark public-reviewer-required hidden">*</span>
                  <input
                    type="text"
                    id="reviewerMasterOrcid"
                    placeholder="Official ORCID profile URL"
                    data-public-reviewer-required
                  >
                </label>
                <label>
                  SCOPUS ID URL<span class="required-mark public-reviewer-required hidden">*</span>
                  <input
                    type="text"
                    id="reviewerMasterScopusId"
                    placeholder="Official Scopus profile URL"
                    data-public-reviewer-required
                  >
                </label>
                <label>
                  WoS RID URL
                  <input
                    type="text"
                    id="reviewerMasterWosResearcherId"
                    placeholder="Official Web of Science profile URL"
                  >
                </label>
                <label>
                  SINTA ID URL<span class="required-mark sinta-reviewer-required hidden">*</span>
                  <input
                    type="text"
                    id="reviewerMasterSintaId"
                    placeholder="Official SINTA profile URL"
                  >
                </label>
                <label>
                  GS ID URL<span class="required-mark public-reviewer-required hidden">*</span>
                  <input
                    type="url"
                    id="reviewerMasterGoogleScholarUrl"
                    placeholder="Official Google Scholar profile URL"
                    data-public-reviewer-required
                  >
                </label>
                <label>
                  RG PROFILE URL
                  <input
                    type="url"
                    id="reviewerMasterRgProfileUrl"
                    placeholder="Official ResearchGate profile URL"
                  >
                </label>
                <label>
                  Expertise<span class="required-mark public-reviewer-required hidden">*</span>
                  <textarea id="reviewerMasterExpertise" rows="3" data-public-reviewer-required></textarea>
                </label>
              </div>
            </section>

            <section class="reviewer-master-section">
              <div class="reviewer-section-heading"><h4>Curriculum Vitae and Consent</h4><p>CV dan persetujuan wajib untuk pendaftar publik; data lama boleh kosong.</p></div>
              <div class="form-grid three-columns">
                <label class="form-span-three">Curriculum Vitae URL<span class="required-mark public-reviewer-required hidden">*</span><span class="reviewer-cv-field-row"><input type="url" id="reviewerMasterCvUrl" placeholder="Tautan file CV" data-public-reviewer-required readonly><a id="reviewerMasterCvOpenLink" class="reviewer-cv-open-button hidden" href="#" target="_blank" rel="noopener noreferrer">Buka CV ↗</a></span></label>
                <label>Reviewer Consent<span class="required-mark public-reviewer-required hidden">*</span><select id="reviewerMasterReviewerConsent" data-public-reviewer-required><option value="">Belum tersedia</option><option value="YES">YES — AGREED</option><option value="NO">NO — DECLINED</option></select></label>
                <label>Data Processing Consent<span class="required-mark public-reviewer-required hidden">*</span><select id="reviewerMasterDataConsent" data-public-reviewer-required><option value="">Belum tersedia</option><option value="YES">YES — AGREED</option><option value="NO">NO — DECLINED</option></select></label>
                <label>Consent On Date<input type="text" id="reviewerMasterConsentOnDate" placeholder="Otomatis setelah persetujuan" readonly></label>
              </div>
            </section>

            <section class="reviewer-master-section ojs-verification-section">
              <div class="reviewer-section-heading"><h4>OJS Account Verification</h4><p>Pendaftar publik wajib sudah mempunyai akun OJS JIP. Email pada pendaftaran Reviewer harus sama dengan email akun OJS.</p></div>
              <div class="form-grid three-columns">
                <label>OJS Username<span class="required-mark public-reviewer-required hidden">*</span><input type="text" id="reviewerMasterOjsUsername" data-public-reviewer-required></label>
                <label>OJS Verification Status<select id="reviewerMasterOjsVerificationStatus"><option value="">NOT YET VERIFIED</option><option value="PENDING VERIFICATION">PENDING VERIFICATION</option><option value="VERIFIED">VERIFIED</option><option value="NOT FOUND">NOT FOUND</option><option value="EMAIL MISMATCH">EMAIL MISMATCH</option></select></label>
                <label>OJS Verified On Date<input type="text" id="reviewerMasterOjsVerifiedOnDate" placeholder="Otomatis setelah VERIFIED" readonly></label>
              </div>
              <p class="ojs-verification-note">Admin memeriksa username pada OJS JIP dan mencocokkan emailnya. Reviewer dari PUBLIC REGISTRATION tidak dapat di-APPROVED sebelum status OJS menjadi VERIFIED.</p>
            </section>

            <section class="reviewer-master-section">
              <div class="reviewer-section-heading"><h4>Internal Approval and Status</h4><p>Status ini dikelola oleh aplikasi internal dan tidak diisi oleh pendaftar.</p></div>
              <div class="form-grid three-columns">
                <label>Approval Status<span class="required-mark">*</span><select id="reviewerMasterApprovalStatus" required onchange="updateReviewerProtectedFields_()"><option value="APPROVED">APPROVED</option><option value="PENDING">PENDING</option><option value="REVISION REQUIRED">REVISION REQUIRED</option><option value="REJECTED">REJECTED</option></select></label>
                <label>Active Status<span class="required-mark">*</span><select id="reviewerMasterActiveStatus" required onchange="updateReviewerProtectedFields_()"><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option></select></label>
                <label>Source<span class="required-mark">*</span><select id="reviewerMasterSource" required onchange="updateReviewerSourceRequirements_(true)"><option value="LEGACY IMPORT">LEGACY IMPORT</option><option value="INTERNAL ENTRY">INTERNAL ENTRY</option><option value="PUBLIC REGISTRATION">PUBLIC REGISTRATION</option></select></label>
                <label class="form-span-three">Notes<textarea id="reviewerMasterNotes" rows="3"></textarea></label>
              </div>
            </section>

            <div class="form-actions">
              <button type="submit" class="primary-button">
                Simpan Reviewer
              </button>
              <button
                type="button"
                class="secondary-button"
                onclick="clearReviewerMasterForm_()">
                Bersihkan Form
              </button>
            </div>
          </form>

          <div class="settings-list-section">
            <div class="settings-list-toolbar">
              <div>
                <h4>Daftar Reviewer</h4>
                <p id="reviewerMasterResultSummary"></p>
              </div>
              <input
                type="search"
                id="reviewerMasterSearch"
                placeholder="Cari nama, email, OJS username, afiliasi, atau expertise"
                oninput="renderReviewerMasterTable_()">
            </div>
            <div
              id="reviewerMasterTableContainer"
              class="table-wrapper settings-table-wrapper"></div>
          </div>
        </section>

        <section
          id="settingsEditorPanel"
          class="settings-master-panel">
          <form
            id="editorMasterForm"
            class="settings-master-form"
            onsubmit="submitEditorMaster_(event)">
            <input type="hidden" id="editorMasterRowNumber">

            <div class="form-grid three-columns">
              <label>
                Editor ID
                <input
                  type="text"
                  id="editorMasterId"
                  placeholder="Dibuat otomatis"
                  readonly>
              </label>

              <label>
                Full Name<span class="required-mark">*</span>
                <input type="text" id="editorMasterFullName" required>
              </label>

              <label>
                Email
                <input type="email" id="editorMasterEmail">
              </label>

              <label>
                Affiliation
                <textarea id="editorMasterAffiliation" rows="2"></textarea>
              </label>

              <label>
                Country
                <input type="text" id="editorMasterCountry">
              </label>

              <label>
                Active Status<span class="required-mark">*</span>
                <select id="editorMasterActiveStatus" required>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>

              <fieldset class="role-selector form-span-three">
                <legend>Role(s)<span class="required-mark">*</span></legend>
                <div class="role-checkbox-grid">
                  <label>
                    <input type="checkbox" name="editorMasterRole" value="Section Editor">
                    Section Editor
                  </label>
                  <label>
                    <input type="checkbox" name="editorMasterRole" value="Copyeditor">
                    Copyeditor
                  </label>
                  <label>
                    <input type="checkbox" name="editorMasterRole" value="ProEd/Layout Editor">
                    ProEd/Layout Editor
                  </label>
                  <label>
                    <input type="checkbox" name="editorMasterRole" value="Metadata Editor">
                    Metadata Editor
                  </label>
                </div>
              </fieldset>

              <label class="form-span-three">
                Notes
                <textarea id="editorMasterNotes" rows="3"></textarea>
              </label>
            </div>

            <div class="form-actions">
              <button type="submit" class="primary-button">
                Simpan Editor
              </button>
              <button
                type="button"
                class="secondary-button"
                onclick="clearEditorMasterForm_()">
                Bersihkan Form
              </button>
            </div>
          </form>

          <div class="settings-list-section">
            <div class="settings-list-toolbar">
              <div>
                <h4>Daftar Editor</h4>
                <p id="editorMasterResultSummary"></p>
              </div>
              <input
                type="search"
                id="editorMasterSearch"
                placeholder="Cari nama, email, afiliasi, atau role"
                oninput="renderEditorMasterTable_()">
            </div>
            <div
              id="editorMasterTableContainer"
              class="table-wrapper settings-table-wrapper"></div>
          </div>
        </section>

        <section
          id="settingsUsersPanel"
          class="settings-master-panel">
          <form
            id="internalUserForm"
            class="settings-master-form"
            onsubmit="submitInternalUser_(event)">
            <input type="hidden" id="internalUserRowNumber">

            <p class="permission-note">
              Admin mengelola akun internal. Password minimal 8 karakter dan tidak disimpan sebagai teks biasa.
            </p>

            <div class="form-grid three-columns">
              <label>
                Full Name<span class="required-mark">*</span>
                <input type="text" id="internalUserFullName" required>
              </label>
              <label>
                Username<span class="required-mark">*</span>
                <input type="text" id="internalUserUsername" required>
              </label>
              <label>
                Email<span class="required-mark">*</span>
                <input type="email" id="internalUserEmail" required>
              </label>
              <label>
                Peran<span class="required-mark">*</span>
                <select
                  id="internalUserRole"
                  onchange="updateInternalUserRoleControl_()"
                  required>
                  <option value="ADMIN">ADMIN</option>
                  <option value="EDITOR">EDITOR</option>
                  <option value="OPERATOR">OPERATOR</option>
                  <option value="FINANCE">FINANCE</option>
                </select>
              </label>
              <label>
                Editor ID<span id="internalUserEditorRequired" class="required-mark hidden">*</span>
                <select id="internalUserEditorId">
                  <option value="">Tidak dihubungkan</option>
                </select>
              </label>
              <label>
                Status<span class="required-mark">*</span>
                <select id="internalUserActiveStatus" required>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </label>
              <label>
                Password
                <input type="password" id="internalUserPassword" minlength="8"
                  placeholder="Wajib untuk akun baru; kosongkan jika tidak diubah">
              </label>
              <p class="permission-note form-span-three" id="internalUserPaymentAccessHelp">
                Payment Verification diberikan otomatis kepada ADMIN, Journal Manager, dan FINANCE.
              </p>
              <label class="form-span-three">
                Notes
                <textarea id="internalUserNotes" rows="2"></textarea>
              </label>
            </div>

            <div class="form-actions">
              <button type="submit" class="primary-button">Simpan Pengguna</button>
              <button type="button" class="secondary-button" onclick="clearInternalUserForm_()">
                Bersihkan Form
              </button>
            </div>
          </form>

          <div class="settings-list-section">
            <div class="settings-list-toolbar">
              <div>
                <h4>Daftar Pengguna Internal</h4>
                <p id="internalUsersResultSummary"></p>
              </div>
              <input type="search" id="internalUsersSearch"
                placeholder="Cari nama, username, email, atau peran"
                oninput="renderInternalUsersTable_()">
            </div>
            <div id="internalUsersTableContainer"
              class="table-wrapper settings-table-wrapper"></div>
          </div>
        </section>
      </div>

      </section>

      <section id="settingsSectionProtected" class="settings-page-panel" data-settings-page-panel="protected">
        <div id="protectedMasterDataPanelHost"></div>
      </section>

      <section id="settingsSectionBackup" class="settings-page-panel" data-settings-page-panel="backup">
        <div id="backupRecoveryPanelHost"></div>
      </section>

      ${settingsAdmin ? `
      <section id="settingsSectionMaintenance" class="settings-page-panel" data-settings-page-panel="maintenance">
        <div class="content-card test-cleanup-card">
          <div class="card-heading">
            <div>
              <h3>Master Test Data Cleanup</h3>
              <p>Khusus ADMIN. Pilih data artikel TEST atau Honorarium yang ditandai sebagai Test Batch. Activity Log tetap dipertahankan.</p>
            </div>
            <span class="locked-master-badge">🔒 ADMIN ONLY</span>
          </div>
          <div class="form-grid">
            <div class="form-group">
              <label>Jenis Data Uji</label>
              <select id="testCleanupType" class="form-control" onchange="changeMasterTestCleanupType_()">
                <option value="ARTICLE">Article/Test Data</option>
                <option value="HONORARIUM_BATCH">Honorarium Batch</option>
                <option value="FINANCIAL_TRANSACTION">Financial Transaction</option>
              </select>
            </div>
            <div class="form-group">
              <label id="testCleanupTargetLabel">Test Article ID</label>
              <input id="testCleanupTargetId" class="form-control" placeholder="Contoh: TEST-INV-001">
            </div>
            <div class="form-group test-cleanup-actions">
              <button type="button" class="secondary-button" onclick="previewMasterTestDataCleanup_()">Preview Cleanup</button>
            </div>
          </div>
          <div id="testCleanupPreview" class="test-cleanup-preview"></div>
        </div>
      </section>` : ''}

      <section id="settingsSectionSecurity" class="settings-page-panel" data-settings-page-panel="security">
      <div class="content-card settings-master-card">
        <div class="card-heading settings-master-heading">
          <div>
            <h3>Ganti Password Saya</h3>
            <p>Password berlaku khusus untuk aplikasi internal JIP.</p>
          </div>
        </div>
        <form class="settings-master-form" onsubmit="submitOwnPasswordChange_(event)">
          <p class="permission-note">Sesi login yang aktif digunakan sebagai verifikasi identitas. Setiap pengguna dapat mengganti password akunnya sendiri.</p>
          <div class="form-grid">
            <label>
              Password Baru
              <input type="password" id="ownNewPassword" minlength="8" required>
            </label>
            <label>
              Ulangi Password Baru
              <input type="password" id="ownConfirmPassword" minlength="8" required>
            </label>
          </div>
          <div class="form-actions">
            <button type="submit" class="primary-button">Ganti Password</button>
          </div>
        </form>
      </div>
      </section>
    `;

    const peopleSection = document.getElementById('settingsSectionPeople');
    const peopleHost = document.getElementById('reviewerEditorMasterContent');
    if (peopleSection && peopleHost) {
      peopleHost.innerHTML = '';
      while (peopleSection.firstChild) {
        peopleHost.appendChild(peopleSection.firstChild);
      }
      peopleSection.remove();
    }

    renderSettingsMasterSummary_();
    renderSystemSettingsPanel_();
    renderProtectedMasterDataPanel_();
    renderBackupRecoveryPanel_();
    renderReviewerMasterTable_();
    renderEditorMasterTable_();
    renderInternalUsersTable_();
    updateInternalUserRoleControl_();
    updateReviewerSourceRequirements_();
    applyRoleVisibility_();
    switchSettingsSectionTab_(settingsPageState_.activeTab);
  }

  function switchSettingsSectionTab_(tabName, button) {
    const requestedTab = String(tabName || 'system');
    const user = internalAuthState_.user || {};
    const safeTab = requestedTab;
    settingsPageState_.activeTab = safeTab;

    document.querySelectorAll('.settings-page-tab-button').forEach(function (tabButton) {
      const isActive = tabButton.dataset.settingsPageTab === safeTab;
      tabButton.classList.toggle('active', isActive);
      tabButton.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    document.querySelectorAll('.settings-page-panel').forEach(function (panel) {
      panel.classList.toggle(
        'active',
        panel.dataset.settingsPagePanel === safeTab
      );
    });

    const activeButton = button || document.querySelector(
      '.settings-page-tab-button[data-settings-page-tab="' + safeTab + '"]'
    );
    if (activeButton) activeButton.setAttribute('aria-selected', 'true');

    if (safeTab === 'backup') {
      loadBackupRecoveryData_(false);
    }

    window.scrollTo({top: 0, behavior: 'smooth'});
    scheduleManagedTableSizing_();
  }

  function renderSystemSettingsPanel_() {
    const host = document.getElementById('systemSettingsPanelHost');
    if (!host) return;
    if (!systemSettingsState_.loaded) {
      host.innerHTML = `
        <div class="content-card system-settings-card">
          <p class="empty-state">Pengaturan sistem sedang dimuat...</p>
        </div>`;
      return;
    }
    const settings = systemSettingsState_.settings || {};
    const isAdminSession = String(internalAuthState_.user && internalAuthState_.user.role || '')
      .trim().toUpperCase() === 'ADMIN';
    const canEdit = Boolean(systemSettingsState_.canEdit) && isAdminSession;
    const disabled = canEdit ? '' : ' disabled';
    const integrationUrlLock = canEdit
      ? ''
      : ' readonly disabled aria-readonly="true" tabindex="-1"';
    const integrationUrlStyle = canEdit
      ? ''
      : ' style="background:#eaf0f4!important;color:#617486!important;cursor:not-allowed!important;opacity:1!important;"';
    const selectedJournalEditorId = String(
      settings.journalEditorId || (settings.journalEditorIds || [])[0] || ''
    );
    function managementEditorOptions_(selectedId) {
      return ['<option value="">Belum ditentukan</option>']
        .concat(systemSettingsState_.editors.map(function (editor) {
          return `<option value="${escapeHtml(editor.editorId)}"${
            editor.editorId === selectedId ? ' selected' : ''
          }>${escapeHtml(editor.fullName)} — ${escapeHtml(editor.editorId)}</option>`;
        })).join('');
    }
    function managementEditorSummary_(selectedId, summaryId) {
      const selected = systemSettingsState_.editors.find(function (editor) {
        return editor.editorId === selectedId;
      });
      return `<div id="${summaryId}" class="management-editor-summary${selected ? '' : ' empty'}">
        ${selected
          ? `<strong>${escapeHtml(selected.fullName)}</strong><small>${escapeHtml(selected.editorId)}</small>`
          : '<strong>Belum ditentukan</strong><small>—</small>'}
      </div>`;
    }
    host.innerHTML = `
      <div class="content-card system-settings-card">
        <div class="card-heading settings-master-heading">
          <div>
            <h3>Pengaturan Sistem dan Master Data</h3>
            <p>Identitas jurnal, manajemen jurnal, publikasi, dan tautan OJS.</p>
          </div>
          <button type="button" class="secondary-button" onclick="loadSystemSettingsData_(true)">Muat Ulang</button>
        </div>
        ${canEdit ? '' : '<p class="settings-readonly-notice">🔒 Hanya Admin yang dapat mengubah pengaturan. Data ditampilkan dalam mode baca.</p>'}
        <form id="systemSettingsForm" class="settings-master-form" onsubmit="submitSystemSettings_(event)">
          <section class="system-setting-section">
            <div class="system-setting-section-title"><h4>Identitas Jurnal</h4><p>Informasi resmi yang digunakan oleh aplikasi.</p></div>
            <div class="form-grid three-columns">
              <label>Nama Jurnal<span class="required-mark">*</span><input id="systemJournalName" value="${escapeHtml(settings.journalName || '')}" required${disabled}></label>
              <label>Singkatan Jurnal<span class="required-mark">*</span><input id="systemJournalAcronym" value="${escapeHtml(settings.journalAcronym || '')}" required${disabled}></label>
              <label>Nama Penerbit<span class="required-mark">*</span><input id="systemPublisherName" value="${escapeHtml(settings.publisherName || '')}" required${disabled}></label>
              <label>Email Resmi Jurnal<span class="required-mark">*</span><input type="email" id="systemOfficialEmail" value="${escapeHtml(settings.officialEmail || '')}" required${disabled}></label>
              <label>URL OJS<span class="required-mark">*</span><input type="url" id="systemOjsBaseUrl" value="${escapeHtml(settings.ojsBaseUrl || '')}" required${disabled}></label>
              <label>URL Logo<span class="required-mark">*</span><input type="url" id="systemJournalLogoUrl" value="${escapeHtml(settings.journalLogoUrl || '')}" required${disabled}></label>
              <label>Zona Waktu<span class="required-mark">*</span><select id="systemTimeZone" required${disabled}>
                ${['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC'].map(function (zone) {
                  return `<option value="${zone}"${zone === settings.timeZone ? ' selected' : ''}>${zone}</option>`;
                }).join('')}
              </select></label>
            </div>
          </section>
          <section class="system-setting-section">
            <div class="system-setting-section-title"><h4>Manajemen Jurnal</h4><p>Jabatan tingkat jurnal; tidak dihitung sebagai penugasan artikel atau Workload.</p></div>
            <div class="form-grid three-columns journal-management-row">
              <label>Journal Manager
                <select id="systemJournalManager" onchange="updateManagementEditorSummary_(this, 'systemJournalManagerSummary')"${disabled}>${managementEditorOptions_(settings.journalManagerId || '')}</select>
                ${managementEditorSummary_(settings.journalManagerId || '', 'systemJournalManagerSummary')}
              </label>
              <label>Journal Editor
                <select id="systemJournalEditor" onchange="updateManagementEditorSummary_(this, 'systemJournalEditorSummary')"${disabled}>${managementEditorOptions_(selectedJournalEditorId)}</select>
                ${managementEditorSummary_(selectedJournalEditorId, 'systemJournalEditorSummary')}
              </label>
              <label>Managing Editor
                <select id="systemManagingEditor" onchange="updateManagementEditorSummary_(this, 'systemManagingEditorSummary')"${disabled}>${managementEditorOptions_(settings.managingEditorId || '')}</select>
                ${managementEditorSummary_(settings.managingEditorId || '', 'systemManagingEditorSummary')}
              </label>
            </div>
          </section>
          <section class="system-setting-section">
            <div class="system-setting-section-title"><h4>Pengaturan Publikasi</h4><p>Edisi tetap January, May, dan September. Kapasitas berlaku untuk validasi pemetaan berikutnya.</p></div>
            <div class="form-grid three-columns">
              <label>Kapasitas Artikel per Edisi<span class="required-mark">*</span><input type="number" min="1" max="200" id="systemPublicationCapacity" value="${escapeHtml(settings.publicationCapacity || 30)}" required${disabled}></label>
              <label>Tahun Publikasi Aktif<span class="required-mark">*</span><input type="number" min="2000" max="2100" id="systemActivePublicationYear" value="${escapeHtml(settings.activePublicationYear || '')}" required${disabled}></label>
              <div class="publication-month-field"><span class="field-label">Edisi Aktif</span><div class="publication-month-options">
                ${[['January','januaryActive'],['May','mayActive'],['September','septemberActive']].map(function (item) {
                  return `<label><input type="checkbox" data-publication-month="${item[0]}"${settings[item[1]] ? ' checked' : ''}${disabled}> ${item[0]}</label>`;
                }).join('')}
              </div></div>
            </div>
          </section>
          <section class="system-setting-section">
            <div class="system-setting-section-title"><h4>Pengaturan Tautan OJS</h4><p>Tautan dibentuk dari URL dasar + Article ID + akhiran workflow.</p></div>
            <div class="form-grid three-columns">
              <label>URL Dasar Workflow<span class="required-mark">*</span><input type="url" id="systemOjsWorkflowBaseUrl" value="${escapeHtml(settings.ojsWorkflowBaseUrl || '')}" required${disabled}></label>
              <label>Akhiran Workflow <input id="systemOjsWorkflowSuffix" value="${escapeHtml(settings.ojsWorkflowSuffix || '/3')}"${disabled}></label>
              <label>Contoh Article ID<input id="systemOjsTestArticleId" placeholder="Contoh: 12345"${disabled}></label>
            </div>
            <div class="inline-action-row"><button type="button" class="secondary-button" onclick="previewSystemOjsUrl_()"${disabled}>Uji Tautan</button><div id="systemOjsPreviewResult" class="ojs-preview-result"></div></div>
          </section>
          <section class="system-setting-section">
            <div class="system-setting-section-title">
              <h4>Integrasi Invoice dan Payment Confirmation</h4>
              <p>Gunakan Web App URL deployment yang berakhiran /exec agar Invoice publik dan konfirmasi pembayaran saling terhubung.</p>
            </div>
            <div class="form-grid">
              <label>Invoice Public Web App URL<span class="required-mark">*</span>
                <input type="url" data-admin-url-lock="true" class="integration-url-field${canEdit ? '' : ' integration-url-readonly'}" id="systemInvoicePublicWebAppUrl" value="${escapeHtml(settings.invoicePublicWebAppUrl || '')}" placeholder="https://script.google.com/.../exec" required${integrationUrlLock}${integrationUrlStyle}>
              </label>
              <label>Payment Confirmation Web App URL<span class="required-mark">*</span>
                <input type="url" data-admin-url-lock="true" class="integration-url-field${canEdit ? '' : ' integration-url-readonly'}" id="systemPaymentConfirmationWebAppUrl" value="${escapeHtml(settings.paymentConfirmationWebAppUrl || '')}" placeholder="https://script.google.com/.../exec" required${integrationUrlLock}${integrationUrlStyle}>
              </label>
            </div>
          </section>
          ${canEdit ? '<div class="form-actions"><button type="submit" class="primary-button">Simpan Pengaturan Sistem</button></div>' : ''}
        </form>
      </div>`;
    if (!isAdminSession) {
      ['systemInvoicePublicWebAppUrl', 'systemPaymentConfirmationWebAppUrl'].forEach(function (fieldId) {
        const field = document.getElementById(fieldId);
        if (!field) return;
        field.readOnly = true;
        field.disabled = true;
        field.tabIndex = -1;
        field.setAttribute('aria-readonly', 'true');
      });
    }
  }

  function renderProtectedMasterDataPanel_() {
    const host = document.getElementById('protectedMasterDataPanelHost');
    if (!host) return;
    if (!systemSettingsState_.loaded) {
      host.innerHTML = `
        <div class="content-card system-settings-card">
          <p class="empty-state">Master Data Status sedang dimuat...</p>
        </div>`;
      return;
    }
    const protectedRows = (systemSettingsState_.protectedMasterData || []).length
      ? systemSettingsState_.protectedMasterData.map(function (row) {
          return `<tr>
            <td>${escapeHtml(row.dataType)}</td>
            <td>${escapeHtml(row.dataValue)}</td>
            <td><span class="badge green">${escapeHtml(row.activeStatus || '-')}</span></td>
            <td>${escapeHtml(row.notes || '-')}</td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="4" class="empty-state">Data status dilindungi belum tersedia di MASTER_DATA.</td></tr>';
    host.innerHTML = `
      <div class="content-card system-settings-card">
        <div class="card-heading settings-master-heading">
          <div>
            <h3>Master Data Status yang Dilindungi</h3>
            <p>Daftar ini hanya untuk referensi. Nilainya dikunci karena digunakan oleh otomasi aplikasi.</p>
          </div>
          <span class="locked-master-badge">🔒 TERKUNCI</span>
        </div>
        <div class="table-wrapper">
          <table class="settings-master-table protected-master-table">
            <thead><tr><th>Data Type</th><th>Data Value</th><th>Status</th><th>Catatan</th></tr></thead>
            <tbody>${protectedRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  function applySystemSettingsData_(result) {
    systemSettingsState_.loaded = true;
    systemSettingsState_.canEdit = Boolean(result.canEdit);
    systemSettingsState_.settings = result.settings || {};
    systemSettingsState_.editors = result.editors || [];
    systemSettingsState_.protectedMasterData = result.protectedMasterData || [];
    renderSystemSettingsPanel_();
    renderProtectedMasterDataPanel_();
  }

  async function loadSystemSettingsData_(force) {
    if (systemSettingsState_.loaded && !force) return;
    try {
      const result = await callServer('getSystemSettingsData');
      if (!result || !result.success) throw new Error('Pengaturan sistem tidak dapat dimuat.');
      applySystemSettingsData_(result);
      applyPublicBranding_({
        journalName: result.settings && result.settings.journalName,
        publisherName: result.settings && result.settings.publisherName,
        logoUrl: result.settings && result.settings.journalLogoUrl
      });
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    }
  }

  function updateManagementEditorSummary_(selectElement, summaryId) {
    const summary = document.getElementById(summaryId);
    if (!summary || !selectElement) return;
    const selectedId = String(selectElement.value || '');
    const selected = (systemSettingsState_.editors || []).find(function (editor) {
      return editor.editorId === selectedId;
    });
    summary.classList.toggle('empty', !selected);
    summary.innerHTML = selected
      ? `<strong>${escapeHtml(selected.fullName)}</strong><small>${escapeHtml(selected.editorId)}</small>`
      : '<strong>Belum ditentukan</strong><small>—</small>';
  }

  function resolveInternalDeepLinkLocation_() {
    if (internalDeepLinkState_.locationResolved) return Promise.resolve();
    if (internalDeepLinkState_.locationPromise) return internalDeepLinkState_.locationPromise;

    internalDeepLinkState_.locationPromise = new Promise(function (resolve) {
      if (!(window.google && google.script && google.script.url && google.script.url.getLocation)) {
        internalDeepLinkState_.locationResolved = true;
        resolve();
        return;
      }
      google.script.url.getLocation(function (location) {
        const parameters = location && location.parameter ? location.parameter : {};
        internalDeepLinkState_.page = String(parameters.page || internalDeepLinkState_.page || '');
        internalDeepLinkState_.tab = String(parameters.tab || internalDeepLinkState_.tab || '');
        internalDeepLinkState_.articleId = String(
          parameters.articleId || internalDeepLinkState_.articleId || ''
        );
        internalDeepLinkState_.confirmationCode = String(
          parameters.confirmationCode || internalDeepLinkState_.confirmationCode || ''
        );
        internalDeepLinkState_.locationResolved = true;
        resolve();
      });
    });
    return internalDeepLinkState_.locationPromise;
  }

  async function applyInternalDeepLink_() {
    await resolveInternalDeepLinkLocation_();
    if (internalDeepLinkState_.applied ||
        internalDeepLinkState_.page !== 'finance-management' ||
        ['invoice', 'payment'].indexOf(internalDeepLinkState_.tab) === -1) return;
    if (!(internalAuthState_.user && internalAuthState_.user.canAccessFinancial)) {
      internalDeepLinkState_.applied = true;
      showToast('Tautan Financial Management hanya dapat dibuka oleh pengguna yang memiliki akses.', 'error');
      return;
    }
    internalDeepLinkState_.applied = true;
    showPageByName('finance-management');
    if (internalDeepLinkState_.tab === 'payment') {
      await switchFinanceManagementTab_('payment');
      const confirmationCode = String(internalDeepLinkState_.confirmationCode || '').trim();
      if (confirmationCode) openPaymentVerification(confirmationCode);
      return;
    }
    await switchFinanceManagementTab_('invoice');
    const articleId = String(internalDeepLinkState_.articleId || '').trim().toUpperCase();
    if (articleId) {
      setInvoiceFormValue_('invoiceArticleId', articleId);
      await loadInvoiceArticle_();
      const form = document.getElementById('invoiceManagementForm');
      if (form) form.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  }

  async function submitSystemSettings_(event) {
    event.preventDefault();
    if (!systemSettingsState_.canEdit) return;
    const monthCheckboxes = Array.from(document.querySelectorAll('[data-publication-month]'));
    const monthActive = {};
    monthCheckboxes.forEach(function (field) { monthActive[field.dataset.publicationMonth] = field.checked; });
    if (!monthActive.January && !monthActive.May && !monthActive.September) {
      showToast('Minimal satu edisi publikasi harus aktif.', 'error');
      return;
    }
    const payload = {
      journalName: document.getElementById('systemJournalName').value,
      journalAcronym: document.getElementById('systemJournalAcronym').value,
      publisherName: document.getElementById('systemPublisherName').value,
      officialEmail: document.getElementById('systemOfficialEmail').value,
      ojsBaseUrl: document.getElementById('systemOjsBaseUrl').value,
      journalLogoUrl: document.getElementById('systemJournalLogoUrl').value,
      timeZone: document.getElementById('systemTimeZone').value,
      journalManagerId: document.getElementById('systemJournalManager').value,
      journalEditorId: document.getElementById('systemJournalEditor').value,
      journalEditorIds: [document.getElementById('systemJournalEditor').value].filter(Boolean),
      managingEditorId: document.getElementById('systemManagingEditor').value,
      publicationCapacity: document.getElementById('systemPublicationCapacity').value,
      activePublicationYear: document.getElementById('systemActivePublicationYear').value,
      januaryActive: Boolean(monthActive.January),
      mayActive: Boolean(monthActive.May),
      septemberActive: Boolean(monthActive.September),
      ojsWorkflowBaseUrl: document.getElementById('systemOjsWorkflowBaseUrl').value,
      ojsWorkflowSuffix: document.getElementById('systemOjsWorkflowSuffix').value,
      invoicePublicWebAppUrl: document.getElementById('systemInvoicePublicWebAppUrl').value,
      paymentConfirmationWebAppUrl: document.getElementById('systemPaymentConfirmationWebAppUrl').value
    };
    const managementIds = [
      payload.journalManagerId,
      payload.journalEditorId,
      payload.managingEditorId
    ].filter(Boolean);
    if (new Set(managementIds).size !== managementIds.length) {
      showToast('Journal Manager, Journal Editor, dan Managing Editor harus dipilih dari orang yang berbeda.', 'error');
      return;
    }
    showLoading('Menyimpan Pengaturan Sistem...');
    try {
      const result = await callServer('saveSystemSettings', payload);
      applySystemSettingsData_(result);
      applyPublicBranding_({
        journalName: result.settings && result.settings.journalName,
        publisherName: result.settings && result.settings.publisherName,
        logoUrl: result.settings && result.settings.journalLogoUrl
      });
      pageRefreshNeeded_.dashboard = true;
      showToast(result.message || 'Pengaturan sistem berhasil disimpan.', 'success');
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  async function previewSystemOjsUrl_() {
    const articleId = document.getElementById('systemOjsTestArticleId').value;
    const baseUrl = document.getElementById('systemOjsWorkflowBaseUrl').value;
    const suffix = document.getElementById('systemOjsWorkflowSuffix').value;
    const resultElement = document.getElementById('systemOjsPreviewResult');
    try {
      const result = await callServer('previewOjsWorkflowUrl', articleId, baseUrl, suffix);
      resultElement.innerHTML = `<a href="${escapeHtml(result.url)}" target="_blank" rel="noopener noreferrer">Buka tautan uji OJS ↗</a>`;
    } catch (error) {
      resultElement.textContent = settingsErrorMessage_(error);
    }
  }

  function backupStatusBadge_(status) {
    const normalized = String(status || '').toUpperCase();
    const badgeClass = normalized === 'AVAILABLE' ? 'positive' : 'negative';
    return `<span class="master-status-badge ${badgeClass}">${escapeHtml(normalized || '-')}</span>`;
  }

  function renderBackupRecoveryPanel_() {
    const host = document.getElementById('backupRecoveryPanelHost');
    if (!host) return;
    const user = internalAuthState_.user || {};
    if (!user.isAdmin) {
      host.innerHTML = `
        <div class="content-card system-settings-card backup-recovery-card">
          <p class="settings-readonly-notice">🔒 Backup dan Pemulihan Database hanya dapat dilakukan oleh Admin. Menu ini ditampilkan dalam mode informasi.</p>
        </div>`;
      return;
    }
    if (!backupRecoveryState_.loaded) {
      host.innerHTML = `
        <div class="content-card system-settings-card backup-recovery-card">
          <p class="empty-state">Riwayat backup sedang dimuat...</p>
        </div>`;
      return;
    }
    const summary = backupRecoveryState_.summary || {};
    const rows = backupRecoveryState_.backups.length
      ? backupRecoveryState_.backups.map(function (backup) {
          const description = backup.description || '-';
          const restored = backup.lastRestoredOnDate
            ? `${escapeHtml(backup.lastRestoredOnDate)}<br><small>${escapeHtml(backup.lastRestoredBy || '')}</small>`
            : '-';
          return `<tr>
            <td><strong>${escapeHtml(backup.backupId)}</strong></td>
            <td>${escapeHtml(backup.createdOnDate || '-')}</td>
            <td>${escapeHtml(backup.backupType || '-')}</td>
            <td>${escapeHtml(backup.createdBy || '-')}</td>
            <td>${escapeHtml(description)}</td>
            <td>${escapeHtml(backup.sheetCount || 0)} tab<br><small>${escapeHtml(backup.dataRows || 0)} baris data</small></td>
            <td>${backupStatusBadge_(backup.status)}</td>
            <td>${restored}</td>
            <td class="backup-action-cell">
              ${backup.fileUrl ? `<a class="secondary-button compact-button" href="${escapeHtml(backup.fileUrl)}" target="_blank" rel="noopener noreferrer">Buka</a>` : ''}
              ${backup.canRestore ? `<button type="button" class="danger-button compact-button" onclick="requestDatabaseRestore_('${escapeHtml(backup.backupId)}')">Pulihkan</button>` : ''}
            </td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="9" class="empty-state">Belum ada backup database.</td></tr>';
    host.innerHTML = `
      <div class="content-card system-settings-card backup-recovery-card">
        <div class="card-heading settings-master-heading">
          <div>
            <h3>Backup dan Pemulihan Database</h3>
            <p>Backup disimpan sebagai salinan Spreadsheet privat dan hanya dapat dikelola oleh Admin.</p>
          </div>
          <button type="button" class="secondary-button" onclick="loadBackupRecoveryData_(true)">Muat Ulang</button>
        </div>
        <div class="backup-summary-grid">
          <div><span>Total Backup</span><strong>${escapeHtml(summary.totalBackups || 0)}</strong></div>
          <div><span>Backup Tersedia</span><strong>${escapeHtml(summary.availableBackups || 0)}</strong></div>
          <div><span>Backup Terakhir</span><strong class="backup-last-date">${escapeHtml(summary.lastBackupDate || 'Belum ada')}</strong></div>
        </div>
        <form class="settings-master-form backup-create-form" onsubmit="submitCreateDatabaseBackup_(event)">
          <div class="backup-create-row">
            <label>
              Keterangan Backup
              <input id="backupDescription" maxlength="500" placeholder="Contoh: Sebelum pembaruan data Editor dan Reviewer">
            </label>
            <button type="submit" class="primary-button">Buat Backup Sekarang</button>
          </div>
          <p class="backup-safety-note">Saat pemulihan dijalankan, sistem otomatis membuat backup pengaman kondisi terkini. Semua pengguna kemudian harus login kembali.</p>
        </form>
        <div class="settings-list-section">
          <div class="settings-list-toolbar">
            <div><h4>Riwayat Backup</h4><p>Menampilkan maksimal 100 backup terbaru.</p></div>
          </div>
          <div class="settings-table-wrapper">
            <table class="settings-master-table backup-history-table">
              <thead><tr><th>Backup ID</th><th>Dibuat</th><th>Tipe</th><th>Dibuat Oleh</th><th>Keterangan</th><th>Isi</th><th>Status</th><th>Terakhir Dipulihkan</th><th>Tindakan</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      </div>`;
  }

  function applyBackupRecoveryData_(result) {
    backupRecoveryState_.loaded = true;
    backupRecoveryState_.backups = result.backups || [];
    backupRecoveryState_.summary = result.summary || {};
    renderBackupRecoveryPanel_();
    applyRoleVisibility_();
  }

  async function loadBackupRecoveryData_(force) {
    const user = internalAuthState_.user || {};
    if (!user.isAdmin || (backupRecoveryState_.loaded && !force)) return;
    showLoading('Memuat riwayat backup...');
    try {
      const result = await callServer('getBackupRecoveryData');
      if (!result || !result.success) throw new Error('Riwayat backup tidak dapat dimuat.');
      applyBackupRecoveryData_(result);
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  function showApplicationConfirmation_(options) {
    return new Promise(function (resolve) {
      const overlay = document.createElement('div');
      overlay.className = 'application-confirm-overlay';
      overlay.innerHTML = `
        <div class="application-confirm-dialog" role="dialog" aria-modal="true"
          aria-labelledby="applicationConfirmTitle">
          <h3 id="applicationConfirmTitle">${escapeHtml(options.title || 'PERINGATAN!')}</h3>
          <p>${escapeHtml(options.message || '')}</p>
          <div class="application-confirm-actions">
            ${options.notice ? '' : `<button type="button" class="secondary-button" data-confirm="false">${escapeHtml(options.cancelLabel || 'Batal')}</button>`}
            <button type="button" class="primary-button" data-confirm="true">${escapeHtml(options.confirmLabel || 'Ya')}</button>
          </div>
        </div>`;
      const finish = function (confirmed) {
        document.removeEventListener('keydown', onKeydown);
        overlay.remove();
        resolve(confirmed);
      };
      const onKeydown = function (keyEvent) {
        if (keyEvent.key === 'Escape') finish(false);
      };
      overlay.addEventListener('click', function (clickEvent) {
        const button = clickEvent.target.closest('[data-confirm]');
        if (button) finish(button.dataset.confirm === 'true');
        else if (clickEvent.target === overlay) finish(false);
      });
      document.addEventListener('keydown', onKeydown);
      document.body.appendChild(overlay);
      overlay.querySelector('[data-confirm="true"]').focus();
    });
  }

  function showApplicationTextConfirmation_(options) {
    return new Promise(function (resolve) {
      const overlay = document.createElement('div');
      overlay.className = 'application-confirm-overlay';
      overlay.innerHTML = `
        <div class="application-confirm-dialog" role="dialog" aria-modal="true"
          aria-labelledby="applicationTextConfirmTitle">
          <h3 id="applicationTextConfirmTitle">PERINGATAN!</h3>
          <p>${escapeHtml(options.message || '')}</p>
          <label for="applicationRequiredText">Ketik tepat: <strong>${escapeHtml(options.requiredText)}</strong></label>
          <input id="applicationRequiredText" class="form-control" type="text" autocomplete="off"
            aria-label="Ketik teks konfirmasi" spellcheck="false">
          <div class="application-confirm-actions">
            <button type="button" class="secondary-button" data-cancel>Batal</button>
            <button type="button" class="primary-button" data-accept disabled>${escapeHtml(options.confirmLabel || 'Lanjutkan')}</button>
          </div>
        </div>`;
      const field = overlay.querySelector('input');
      const accept = overlay.querySelector('[data-accept]');
      const onKey = function (event) {
        if (event.key === 'Escape') close(null);
      };
      const close = function (result) {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(result);
      };
      field.addEventListener('input', function () {
        accept.disabled = field.value.trim() !== options.requiredText;
      });
      overlay.addEventListener('click', function (event) {
        if (event.target === overlay || event.target.closest('[data-cancel]')) close(null);
        else if (event.target.closest('[data-accept]') && !accept.disabled)
          close(options.requiredText);
      });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(overlay);
      field.focus();
    });
  }

  async function submitCreateDatabaseBackup_(event) {
    event.preventDefault();
    const confirmed = await showApplicationConfirmation_({
      title: 'PERINGATAN!',
      message: 'Apakah Anda yakin ingin membuat salinan lengkap database sekarang?',
      confirmLabel: 'Ya, Buat Backup',
      cancelLabel: 'Batal'
    });
    if (!confirmed) return;
    const description = document.getElementById('backupDescription')?.value || '';
    showLoading('Membuat backup database...');
    try {
      const result = await callServer('createDatabaseBackup', {description: description});
      applyBackupRecoveryData_(result);
      showToast(result.message || 'Backup database berhasil dibuat.', 'success');
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  async function requestDatabaseRestore_(backupId) {
    const firstConfirmation = await showApplicationConfirmation_({
      title: 'PERINGATAN!',
      message: 'Pemulihan akan mengganti data aplikasi dengan isi backup ' + backupId +
        '. Sistem akan membuat backup pengaman terlebih dahulu. Lanjutkan?',
      confirmLabel: 'Ya, Lanjutkan', cancelLabel: 'Batal'
    });
    if (!firstConfirmation) return;
    const requiredText = 'PULIHKAN ' + backupId;
    const confirmation = await showApplicationTextConfirmation_({
      message: 'Konfirmasi tahap kedua untuk pemulihan database.',
      requiredText: requiredText, confirmLabel: 'Ya, Pulihkan'
    });
    if (confirmation !== requiredText) return;
    showLoading('Memulihkan database. Jangan tutup halaman...');
    try {
      const result = await callServer('restoreDatabaseBackup', {
        backupId: backupId,
        confirmation: requiredText
      });
      hideLoading();
      await showApplicationConfirmation_({title: 'PERINGATAN!',
        message: result.message || 'Database berhasil dipulihkan. Silakan login kembali.',
        confirmLabel: 'OK', notice: true});
      window.location.reload();
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
      hideLoading();
    }
  }

  function switchSettingsMasterTab_(tabName, button) {
    settingsMasterState_.activeTab = tabName;

    document.querySelectorAll(
      '.settings-tab-button'
    ).forEach(function (tabButton) {
      tabButton.classList.remove('active');
    });

    document.querySelectorAll(
      '.settings-master-panel'
    ).forEach(function (panel) {
      panel.classList.remove('active');
    });

    if (button) {
      button.classList.add('active');
    }

    const panelId = tabName === 'users'
      ? 'settingsUsersPanel'
      : tabName === 'editors'
        ? 'settingsEditorPanel'
        : 'settingsReviewerPanel';

    const panel = document.getElementById(
      panelId
    );

    if (panel) {
      panel.classList.add('active');
    }

    if (tabName === 'users') {
      loadInternalUsersData_(false);
    }

    // Reviewer dan Editor berada pada panel yang bergantian tersembunyi.
    // Ukur kembali tabel setelah panel aktif agar batas 7 baris terpasang.
    scheduleManagedTableSizing_();
  }

  function applyReviewerEditorSettingsData_(result) {
    settingsMasterState_.reviewers =
      result.reviewers || [];
    settingsMasterState_.editors =
      result.editors || [];
    settingsMasterState_.summary =
      result.summary || {};
    settingsMasterState_.permissions = result.permissions || {};
    settingsMasterState_.loaded = true;

    renderSettingsMasterSummary_();
    renderReviewerMasterTable_();
    renderEditorMasterTable_();
    applySettingsMasterPermissions_();
  }

  function setFormReadOnlyByPermission_(formId, canEdit, message) {
    const form = document.getElementById(formId);
    if (!form) return;
    form.querySelectorAll('input, select, textarea, button').forEach(function (field) {
      if (field.type === 'hidden') return;
      field.disabled = !canEdit;
    });
    let notice = form.querySelector('.role-readonly-notice');
    if (!canEdit) {
      if (!notice) {
        notice = document.createElement('p');
        notice.className = 'settings-readonly-notice role-readonly-notice';
        form.insertBefore(notice, form.firstChild);
      }
      notice.textContent = '🔒 ' + message;
    } else if (notice) {
      notice.remove();
    }
  }

  function applySettingsMasterPermissions_() {
    const permissions = settingsMasterState_.permissions || {};
    setFormReadOnlyByPermission_(
      'reviewerMasterForm', Boolean(permissions.canManageReviewers),
      'Reviewer Master hanya dapat diubah oleh Admin, Journal Manager, atau Journal Editor.'
    );
    setFormReadOnlyByPermission_(
      'editorMasterForm', Boolean(permissions.canManageEditors),
      'Editor Master hanya dapat diubah oleh Admin atau Journal Manager.'
    );
    setFormReadOnlyByPermission_(
      'internalUserForm', Boolean(internalUsersState_.canManage),
      'Pengguna dan Hak Akses hanya dapat diubah oleh Admin.'
    );
    updateInternalUserRoleControl_();
  }

  async function loadReviewerEditorSettingsData_(force) {
    if (
      settingsMasterState_.loaded &&
      !force
    ) {
      return;
    }

    const summaryHost = document.getElementById('settingsMasterSummary');
    if (summaryHost) {
      summaryHost.innerHTML = '<div class="content-card"><p class="empty-state">Memuat Reviewer, Editor, dan pengguna...</p></div>';
    }

    try {
      const result = await callServer(
        'getReviewerEditorWorkspaceData'
      );

      if (!result || !result.success) {
        throw new Error(
          'Data Reviewer dan Editor tidak dapat dimuat.'
        );
      }

      applyReviewerEditorSettingsData_(result.master || {});
      applyInternalUsersData_(result.internalUsers || {});
    } catch (error) {
      showToast(
        settingsErrorMessage_(error),
        'error'
      );
    }
  }

  function renderSettingsMasterSummary_() {
    const container = document.getElementById(
      'settingsMasterSummary'
    );

    if (!container) {
      return;
    }

    const summary =
      settingsMasterState_.summary || {};

    container.innerHTML = `
      <article class="settings-summary-card">
        <span>Total Reviewer</span>
        <strong>${escapeHtml(summary.totalReviewers || 0)}</strong>
      </article>
      <article class="settings-summary-card">
        <span>Reviewer Approved & Active</span>
        <strong>${escapeHtml(summary.activeReviewers || 0)}</strong>
      </article>
      <article class="settings-summary-card">
        <span>Total Editor</span>
        <strong>${escapeHtml(summary.totalEditors || 0)}</strong>
      </article>
      <article class="settings-summary-card">
        <span>Editor Active</span>
        <strong>${escapeHtml(summary.activeEditors || 0)}</strong>
      </article>
    `;
  }

  function settingsStatusBadge_(status) {
    const value = String(status || '')
      .trim()
      .toUpperCase();

    let className = 'neutral';

    if (
      value === 'ACTIVE' ||
      value === 'APPROVED' ||
      value === 'VERIFIED'
    ) {
      className = 'positive';
    } else if (
      value === 'PENDING' ||
      value === 'PENDING VERIFICATION' ||
      value === 'REVISION REQUIRED'
    ) {
      className = 'warning';
    } else if (
      value === 'INACTIVE' ||
      value === 'REJECTED' ||
      value === 'NOT FOUND' ||
      value === 'EMAIL MISMATCH'
    ) {
      className = 'negative';
    }

    return `<span class="master-status-badge ${className}">${escapeHtml(value || '-')}</span>`;
  }

  function renderReviewerMasterTable_() {
    const container = document.getElementById(
      'reviewerMasterTableContainer'
    );

    if (!container) {
      return;
    }

    const keyword = String(
      document.getElementById(
        'reviewerMasterSearch'
      )?.value || ''
    ).trim().toLowerCase();

    const records =
      settingsMasterState_.reviewers.filter(
        function (record) {
          const searchable = [
            record.reviewerId,
            record.fullName,
            record.email,
            record.phoneNumber,
            record.affiliation,
            record.country,
            record.orcid,
            record.scopusId,
            record.webOfScienceResearcherId,
            record.googleScholarProfileUrl,
            record.sintaId,
            record.expertise,
            record.ojsUsername,
            record.ojsVerificationStatus
          ].join(' ').toLowerCase();

          return !keyword ||
            searchable.indexOf(keyword) !== -1;
        }
      );

    const summary = document.getElementById(
      'reviewerMasterResultSummary'
    );

    if (summary) {
      summary.textContent =
        'Menampilkan ' + records.length +
        ' dari ' +
        settingsMasterState_.reviewers.length +
        ' Reviewer.';
    }

    if (!records.length) {
      container.innerHTML = `
        <p class="empty-state">
          Belum ada Reviewer yang sesuai.
        </p>
      `;
      scheduleManagedTableSizing_();
      return;
    }

    const rows = records.map(function (record) {
      return `
        <tr>
          <td><strong>${escapeHtml(record.reviewerId || 'Belum diterbitkan')}</strong></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.fullName)}">${escapeHtml(record.fullName)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.email)}">${escapeHtml(record.email)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.affiliation)}">${escapeHtml(record.affiliation)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.country)}">${escapeHtml(record.country)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.expertise)}">${escapeHtml(record.expertise)}</div></td>
          <td>${settingsStatusBadge_(record.approvalStatus)}</td>
          <td>${settingsStatusBadge_(record.activeStatus)}</td>
          <td>
            <button
              type="button"
              class="table-action-button"
              onclick="editReviewerMaster_(${Number(record.rowNumber)})">
              Buka
            </button>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="data-table settings-master-table reviewer-master-table">
        <thead>
          <tr>
            <th>Reviewer ID</th>
            <th>Full Name</th>
            <th>Email</th>
            <th>Affiliation</th>
            <th>Country</th>
            <th>Expertise</th>
            <th>Approval</th>
            <th>Active</th>
            <th>Tindakan</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
    scheduleManagedTableSizing_();
  }

  function renderEditorMasterTable_() {
    const container = document.getElementById(
      'editorMasterTableContainer'
    );

    if (!container) {
      return;
    }

    const keyword = String(
      document.getElementById(
        'editorMasterSearch'
      )?.value || ''
    ).trim().toLowerCase();

    const records =
      settingsMasterState_.editors.filter(
        function (record) {
          const searchable = [
            record.editorId,
            record.fullName,
            record.email,
            record.affiliation,
            record.country,
            (record.roles || []).join(' ')
          ].join(' ').toLowerCase();

          return !keyword ||
            searchable.indexOf(keyword) !== -1;
        }
      );

    const summary = document.getElementById(
      'editorMasterResultSummary'
    );

    if (summary) {
      summary.textContent =
        'Menampilkan ' + records.length +
        ' dari ' +
        settingsMasterState_.editors.length +
        ' Editor.';
    }

    if (!records.length) {
      container.innerHTML = `
        <p class="empty-state">
          Belum ada Editor yang sesuai.
        </p>
      `;
      scheduleManagedTableSizing_();
      return;
    }

    const rows = records.map(function (record) {
      return `
        <tr>
          <td><strong>${escapeHtml(record.editorId)}</strong></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.fullName)}">${escapeHtml(record.fullName)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.email)}">${escapeHtml(record.email)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.affiliation)}">${escapeHtml(record.affiliation)}</div></td>
          <td><div class="master-cell-two-lines" title="${escapeHtml((record.roles || []).join('; '))}">${escapeHtml((record.roles || []).join('; '))}</div></td>
          <td>${settingsStatusBadge_(record.activeStatus)}</td>
          <td><div class="master-cell-two-lines" title="${escapeHtml(record.addedOnDate)}">${escapeHtml(record.addedOnDate)}</div></td>
          <td>
            <button
              type="button"
              class="table-action-button"
              onclick="editEditorMaster_(${Number(record.rowNumber)})">
              Buka
            </button>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="data-table settings-master-table editor-master-table">
        <thead>
          <tr>
            <th>Editor ID</th>
            <th>Full Name</th>
            <th>Email</th>
            <th>Affiliation</th>
            <th>Role(s)</th>
            <th>Active</th>
            <th>Added On Date</th>
            <th>Tindakan</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
    scheduleManagedTableSizing_();
  }

  function updateReviewerSourceRequirements_(sourceChanged) {
    const source = getInputValue_('reviewerMasterSource').toUpperCase();
    const isPublicRegistration = source === 'PUBLIC REGISTRATION';
    const country = getInputValue_('reviewerMasterCountry').toLowerCase();
    const requiresSinta = isPublicRegistration && country === 'indonesia';
    document.querySelectorAll('[data-public-reviewer-required]')
      .forEach(function (field) {
        field.required = isPublicRegistration;
      });
    document.querySelectorAll('.public-reviewer-required')
      .forEach(function (mark) {
        mark.classList.toggle('hidden', !isPublicRegistration);
      });
    const sintaField = document.getElementById('reviewerMasterSintaId');
    if (sintaField) sintaField.required = requiresSinta;
    document.querySelectorAll('.sinta-reviewer-required')
      .forEach(function (mark) {
        mark.classList.toggle('hidden', !requiresSinta);
      });
    const note = document.querySelector('.reviewer-validation-note');
    if (note) note.classList.toggle('public-validation-active', isPublicRegistration);
    if (sourceChanged && !getInputValue_('reviewerMasterRowNumber')) {
      setInputValue_(
        'reviewerMasterApprovalStatus',
        isPublicRegistration ? 'PENDING' : 'APPROVED'
      );
      setInputValue_(
        'reviewerMasterActiveStatus',
        isPublicRegistration ? 'INACTIVE' : 'ACTIVE'
      );
      setInputValue_(
        'reviewerMasterOjsVerificationStatus',
        isPublicRegistration ? 'PENDING VERIFICATION' : ''
      );
    }
  }

  function clearReviewerMasterForm_() {
    const form = document.getElementById(
      'reviewerMasterForm'
    );

    if (form) {
      form.reset();
    }

    setInputValue_('reviewerMasterRowNumber', '');
    setInputValue_('reviewerMasterId', '');
    setInputValue_('reviewerMasterOjsVerifiedOnDate', '');
    setInputValue_('reviewerMasterOjsVerificationStatus', '');
    setInputValue_('reviewerMasterApprovalStatus', 'APPROVED');
    setInputValue_('reviewerMasterActiveStatus', 'ACTIVE');
    setInputValue_('reviewerMasterSource', 'LEGACY IMPORT');
    updateReviewerCvOpenLink_();
    updateReviewerSourceRequirements_();
    updateReviewerProtectedFields_();
  }

  function clearEditorMasterForm_() {
    const form = document.getElementById(
      'editorMasterForm'
    );

    if (form) {
      form.reset();
    }

    setInputValue_('editorMasterRowNumber', '');
    setInputValue_('editorMasterId', '');
    setInputValue_('editorMasterActiveStatus', 'ACTIVE');
  }

  function editReviewerMaster_(rowNumber) {
    const record = settingsMasterState_.reviewers
      .find(function (item) {
        return Number(item.rowNumber) ===
          Number(rowNumber);
      });

    if (!record) {
      showToast('Data Reviewer tidak ditemukan.', 'error');
      return;
    }

    setInputValue_('reviewerMasterRowNumber', record.rowNumber);
    setInputValue_('reviewerMasterId', record.reviewerId);
    setInputValue_('reviewerMasterFullName', record.fullName);
    setInputValue_('reviewerMasterEmail', record.email);
    setInputValue_('reviewerMasterPhoneNumber', record.phoneNumber);
    setInputValue_('reviewerMasterAffiliation', record.affiliation);
    setInputValue_('reviewerMasterCountry', record.country);
    setInputValue_('reviewerMasterBankName', record.bankName || '');
    setInputValue_('reviewerMasterAccountNumber', record.accountNumber || '');
    setInputValue_('reviewerMasterAccountHolderName', record.accountHolderName || '');
    setInputValue_('reviewerMasterTaxId', record.taxId || '');
    setInputValue_('reviewerMasterOrcid', record.orcid);
    setInputValue_('reviewerMasterScopusId', record.scopusId);
    setInputValue_('reviewerMasterWosResearcherId', record.webOfScienceResearcherId);
    setInputValue_('reviewerMasterGoogleScholarUrl', record.googleScholarProfileUrl);
    setInputValue_('reviewerMasterSintaId', record.sintaId);
    setInputValue_('reviewerMasterRgProfileUrl', record.rgProfileUrl);
    setInputValue_('reviewerMasterExpertise', record.expertise);
    setInputValue_('reviewerMasterCvUrl', record.curriculumVitaeUrl);
    setInputValue_('reviewerMasterReviewerConsent', record.reviewerConsent);
    setInputValue_('reviewerMasterDataConsent', record.dataProcessingConsent);
    setInputValue_('reviewerMasterConsentOnDate', record.consentOnDate);
    setInputValue_('reviewerMasterOjsUsername', record.ojsUsername);
    setInputValue_('reviewerMasterOjsVerificationStatus', record.ojsVerificationStatus);
    setInputValue_('reviewerMasterOjsVerifiedOnDate', record.ojsVerifiedOnDate);
    setInputValue_('reviewerMasterApprovalStatus', record.approvalStatus || 'PENDING');
    setInputValue_('reviewerMasterActiveStatus', record.activeStatus || 'ACTIVE');
    setInputValue_('reviewerMasterSource', record.source || 'LEGACY IMPORT');
    setInputValue_('reviewerMasterNotes', record.notes);
    updateReviewerCvOpenLink_();
    updateReviewerSourceRequirements_();
    updateReviewerProtectedFields_();

    document.getElementById('reviewerMasterForm')
      ?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  function editEditorMaster_(rowNumber) {
    const record = settingsMasterState_.editors
      .find(function (item) {
        return Number(item.rowNumber) ===
          Number(rowNumber);
      });

    if (!record) {
      showToast('Data Editor tidak ditemukan.', 'error');
      return;
    }

    setInputValue_('editorMasterRowNumber', record.rowNumber);
    setInputValue_('editorMasterId', record.editorId);
    setInputValue_('editorMasterFullName', record.fullName);
    setInputValue_('editorMasterEmail', record.email);
    setInputValue_('editorMasterAffiliation', record.affiliation);
    setInputValue_('editorMasterCountry', record.country);
    setInputValue_('editorMasterActiveStatus', record.activeStatus || 'ACTIVE');
    setInputValue_('editorMasterNotes', record.notes);

    const selectedRoles = new Set(
      record.roles || []
    );

    document.querySelectorAll(
      'input[name="editorMasterRole"]'
    ).forEach(function (checkbox) {
      checkbox.checked =
        selectedRoles.has(checkbox.value);
    });

    document.getElementById('editorMasterForm')
      ?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  async function submitReviewerMaster_(event) {
    event.preventDefault();

    const form = event.currentTarget;

    if (!form.reportValidity()) {
      return;
    }

    const payload = {
      rowNumber: getInputValue_('reviewerMasterRowNumber'),
      fullName: getInputValue_('reviewerMasterFullName'),
      email: getInputValue_('reviewerMasterEmail'),
      phoneNumber: getInputValue_('reviewerMasterPhoneNumber'),
      affiliation: getInputValue_('reviewerMasterAffiliation'),
      country: getInputValue_('reviewerMasterCountry'),
      bankName: getInputValue_('reviewerMasterBankName'),
      accountNumber: getInputValue_('reviewerMasterAccountNumber'),
      accountHolderName: getInputValue_('reviewerMasterAccountHolderName'),
      taxId: getInputValue_('reviewerMasterTaxId'),
      orcid: getInputValue_('reviewerMasterOrcid'),
      scopusId: getInputValue_('reviewerMasterScopusId'),
      webOfScienceResearcherId: getInputValue_('reviewerMasterWosResearcherId'),
      googleScholarProfileUrl: getInputValue_('reviewerMasterGoogleScholarUrl'),
      sintaId: getInputValue_('reviewerMasterSintaId'),
      rgProfileUrl: getInputValue_('reviewerMasterRgProfileUrl'),
      expertise: getInputValue_('reviewerMasterExpertise'),
      curriculumVitaeUrl: getInputValue_('reviewerMasterCvUrl'),
      reviewerConsent: getInputValue_('reviewerMasterReviewerConsent'),
      dataProcessingConsent: getInputValue_('reviewerMasterDataConsent'),
      ojsUsername: getInputValue_('reviewerMasterOjsUsername'),
      ojsVerificationStatus: getInputValue_('reviewerMasterOjsVerificationStatus'),
      approvalStatus: getInputValue_('reviewerMasterApprovalStatus'),
      activeStatus: getInputValue_('reviewerMasterActiveStatus'),
      source: getInputValue_('reviewerMasterSource'),
      notes: getInputValue_('reviewerMasterNotes')
    };

    showLoading('Menyimpan Reviewer...');

    try {
      const result = await callServer(
        'saveReviewerMaster',
        payload
      );

      if (!result || !result.success) {
        throw new Error(
          'Reviewer tidak dapat disimpan.'
        );
      }

      applyReviewerEditorSettingsData_(result);
      clearReviewerMasterForm_();
      showToast(result.message, 'success');
      pageRefreshNeeded_.editorProcess = true;
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  async function submitEditorMaster_(event) {
    event.preventDefault();

    const form = event.currentTarget;

    if (!form.reportValidity()) {
      return;
    }

    const roles = Array.from(
      document.querySelectorAll(
        'input[name="editorMasterRole"]:checked'
      )
    ).map(function (checkbox) {
      return checkbox.value;
    });

    if (!roles.length) {
      showToast(
        'PERINGATAN: Pilih minimal satu Role Editor.',
        'error'
      );
      return;
    }

    const payload = {
      rowNumber: getInputValue_('editorMasterRowNumber'),
      fullName: getInputValue_('editorMasterFullName'),
      email: getInputValue_('editorMasterEmail'),
      affiliation: getInputValue_('editorMasterAffiliation'),
      country: getInputValue_('editorMasterCountry'),
      activeStatus: getInputValue_('editorMasterActiveStatus'),
      roles: roles,
      notes: getInputValue_('editorMasterNotes')
    };

    showLoading('Menyimpan Editor...');

    try {
      const result = await callServer(
        'saveEditorMaster',
        payload
      );

      if (!result || !result.success) {
        throw new Error(
          'Editor tidak dapat disimpan.'
        );
      }

      applyReviewerEditorSettingsData_(result);
      systemSettingsState_.editors = (result.editors || [])
        .filter(function (record) {
          return String(record.activeStatus || '').toUpperCase() === 'ACTIVE' && record.editorId;
        })
        .map(function (record) {
          return {editorId: record.editorId, fullName: record.fullName, email: record.email};
        });
      renderSystemSettingsPanel_();
      clearEditorMasterForm_();
      showToast(result.message, 'success');
      pageRefreshNeeded_.editorProcess = true;
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  function applyInternalUsersData_(result) {
    result = result || {};
    internalUsersState_.users = result.users || [];
    internalUsersState_.roles = result.roles || [];
    internalUsersState_.editors = result.editors || [];
    internalUsersState_.canManage = Boolean(result.canManage);
    internalUsersState_.loaded = true;
    renderInternalUserEditorOptions_();
    renderInternalUsersTable_();
    applySettingsMasterPermissions_();
  }

  async function loadInternalUsersData_(force) {
    if (internalUsersState_.loaded && !force) return;
    try {
      const result = await callServer('getInternalUsersData');
      applyInternalUsersData_(result);
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    }
  }

  function renderInternalUsersTable_() {
    const container = document.getElementById('internalUsersTableContainer');
    if (!container) return;
    const keyword = String(
      document.getElementById('internalUsersSearch')?.value || ''
    ).trim().toLowerCase();
    const records = (internalUsersState_.users || []).filter(function (record) {
      return !keyword || [record.fullName, record.username, record.email, record.role]
        .join(' ').toLowerCase().includes(keyword);
    });
    const summary = document.getElementById('internalUsersResultSummary');
    if (summary) {
      summary.textContent = 'Menampilkan ' + records.length + ' dari ' +
        (internalUsersState_.users || []).length + ' pengguna.';
    }
    if (!records.length) {
      container.innerHTML = '<p class="empty-state">Belum ada pengguna yang sesuai.</p>';
      return;
    }
    const rows = records.map(function (record) {
      const isCurrentUser = Boolean(
        internalAuthState_.user &&
        internalAuthState_.user.userId === record.userId
      );
      const deleteButton = internalUsersState_.canManage && !isCurrentUser
        ? `<button type="button" class="danger-button internal-user-delete-button"
            onclick="requestInternalUserDeletion_('${escapeHtml(record.userId)}')">Hapus</button>`
        : '';
      return `
        <tr>
          <td>${escapeHtml(record.fullName)}</td>
          <td>${escapeHtml(record.username)}</td>
          <td>${escapeHtml(record.email)}</td>
          <td>${settingsStatusBadge_(record.role)}</td>
          <td>${settingsStatusBadge_(record.activeStatus)}</td>
          <td>${settingsStatusBadge_(record.canAccessPaymentVerification ? 'YES' : 'NO')}</td>
          <td>${escapeHtml(record.lastLoginOnDate || '-')}</td>
          <td>
            <div class="internal-user-action-cell">
              <button type="button" class="table-action-button"
                onclick="editInternalUser_(${Number(record.rowNumber)})">Buka</button>
              ${deleteButton}
            </div>
          </td>
        </tr>`;
    }).join('');
    container.innerHTML = `
      <table class="data-table settings-master-table">
        <thead><tr>
          <th>Full Name</th><th>Username</th><th>Email</th><th>Peran</th>
          <th>Status</th><th>Payment Verification</th>
          <th>Login Terakhir</th><th>Tindakan</th>
        </tr></thead><tbody>${rows}</tbody>
      </table>`;
  }

  function renderInternalUserEditorOptions_() {
    const field = document.getElementById('internalUserEditorId');
    if (!field) return;
    const selected = field.value;
    field.innerHTML = '<option value="">Tidak dihubungkan</option>' +
      (internalUsersState_.editors || []).map(function (editor) {
        return '<option value="' + escapeHtml(editor.editorId) + '">' +
          escapeHtml(editor.fullName + ' — ' + editor.editorId) + '</option>';
      }).join('');
    field.value = selected;
  }

  function updateInternalUserRoleControl_() {
    const role = getInputValue_('internalUserRole').toUpperCase();
    const editorField = document.getElementById('internalUserEditorId');
    const editorRequired = document.getElementById('internalUserEditorRequired');
    const helpElement = document.getElementById(
      'internalUserPaymentAccessHelp'
    );
    const editorRequiredNow = role === 'EDITOR';
    if (editorField) {
      editorField.required = editorRequiredNow;
      editorField.disabled = !editorRequiredNow || !internalUsersState_.canManage;
      if (!editorRequiredNow) editorField.value = '';
    }
    if (editorRequired) editorRequired.classList.toggle('hidden', !editorRequiredNow);
    if (helpElement) {
      helpElement.textContent =
        'Payment Verification diberikan otomatis kepada ADMIN, Journal Manager, dan FINANCE.';
    }
  }

  function clearInternalUserForm_() {
    document.getElementById('internalUserForm')?.reset();
    setInputValue_('internalUserRowNumber', '');
    setInputValue_('internalUserRole', 'OPERATOR');
    setInputValue_('internalUserEditorId', '');
    setInputValue_('internalUserActiveStatus', 'ACTIVE');
    updateInternalUserRoleControl_();
  }

  function editInternalUser_(rowNumber) {
    const record = (internalUsersState_.users || []).find(function (item) {
      return Number(item.rowNumber) === Number(rowNumber);
    });
    if (!record) {
      showToast('Pengguna internal tidak ditemukan.', 'error');
      return;
    }
    setInputValue_('internalUserRowNumber', record.rowNumber);
    setInputValue_('internalUserFullName', record.fullName);
    setInputValue_('internalUserUsername', record.username);
    setInputValue_('internalUserEmail', record.email);
    setInputValue_('internalUserRole', record.role);
    renderInternalUserEditorOptions_();
    setInputValue_('internalUserEditorId', record.editorId || '');
    setInputValue_('internalUserActiveStatus', record.activeStatus);
    setInputValue_('internalUserPassword', '');
    setInputValue_('internalUserNotes', record.notes);
    updateInternalUserRoleControl_();
    document.getElementById('internalUserForm')?.scrollIntoView({
      behavior: 'smooth', block: 'start'
    });
  }

  async function requestInternalUserDeletion_(userId) {
    const record = (internalUsersState_.users || []).find(function (item) {
      return item.userId === userId;
    });

    if (!record) {
      showToast('Pengguna internal tidak ditemukan.', 'error');
      return;
    }

    const confirmed = await showApplicationConfirmation_({
      title: 'PERINGATAN!',
      message: 'Hapus akun pengguna "' + record.fullName + '" (' + record.email + ')?\n\n' +
        'Jika pengguna sudah memiliki riwayat aktivitas, akun tidak akan dihapus ' +
        'permanen dan hanya akan diubah menjadi INACTIVE.',
      confirmLabel: 'Ya, Proses', cancelLabel: 'Batal'
    });

    if (!confirmed) return;

    showLoading('Memproses penghapusan pengguna...');
    try {
      const result = await callServer('deleteInternalUser', {
        userId: record.userId
      });
      internalUsersState_.users = result.users || [];
      internalUsersState_.roles = result.roles || [];
      internalUsersState_.editors = result.editors || [];
      internalUsersState_.canManage = Boolean(result.canManage);
      internalUsersState_.loaded = true;
      clearInternalUserForm_();
      renderInternalUserEditorOptions_();
      renderInternalUsersTable_();
      showToast(result.message, 'success');
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  async function submitInternalUser_(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const payload = {
      rowNumber: getInputValue_('internalUserRowNumber'),
      fullName: getInputValue_('internalUserFullName'),
      username: getInputValue_('internalUserUsername'),
      email: getInputValue_('internalUserEmail'),
      role: getInputValue_('internalUserRole'),
      editorId: getInputValue_('internalUserEditorId'),
      activeStatus: getInputValue_('internalUserActiveStatus'),
      password: getInputValue_('internalUserPassword'),
      notes: getInputValue_('internalUserNotes'),
      paymentVerificationAccess: false,
      mustChangePassword: Boolean(getInputValue_('internalUserPassword'))
    };
    if (!payload.rowNumber && !payload.password) {
      showToast('Password wajib diisi untuk akun baru.', 'error');
      return;
    }
    showLoading('Menyimpan pengguna internal...');
    try {
      const result = await callServer('saveInternalUser', payload);
      internalUsersState_.users = result.users || [];
      internalUsersState_.roles = result.roles || [];
      internalUsersState_.loaded = true;
      clearInternalUserForm_();
      renderInternalUsersTable_();
      showToast(result.message, 'success');
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  async function submitOwnPasswordChange_(event) {
    event.preventDefault();
    const newPassword = getInputValue_('ownNewPassword');
    const confirmation = getInputValue_('ownConfirmPassword');
    if (newPassword !== confirmation) {
      showToast('Ulangan password baru tidak sama.', 'error');
      return;
    }
    showLoading('Mengganti password...');
    try {
      const result = await callServer('changeOwnPassword', {
        newPassword: newPassword,
        confirmation: confirmation
      });
      setInputValue_('ownNewPassword', '');
      setInputValue_('ownConfirmPassword', '');
      if (internalAuthState_.user) internalAuthState_.user.mustChangePassword = false;
      showToast(result.message, 'success');
      setTimeout(function () {
        showPageByName('dashboard');
        loadDashboard();
      }, 400);
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  function settingsErrorMessage_(error) {
    const message = error && error.message
      ? error.message
      : 'Proses tidak dapat diselesaikan.';

    return String(message).replace(
      /^Error:\s*/i,
      ''
    );
  }

  function setPlaceholder(elementId, title, description) {
    const element = document.getElementById(elementId);

    if (!element) {
      return;
    }

    element.innerHTML = `
      <div class="content-card">
        <div class="card-heading">
          <div>
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(description)}</p>
          </div>
        </div>

        <p class="empty-state">
          Modul sedang disiapkan.
        </p>
      </div>
    `;
  }

  let managedTableSizingFrame_ = 0;

  /* Gunakan judul kolom, karena Article ID tidak selalu kolom pertama. */
  function centerArticleIdColumns_() {
    document.querySelectorAll('table').forEach(function (table) {
      if (!table.tHead || !table.tBodies.length) return;
      const headerRow = table.tHead.rows[table.tHead.rows.length - 1];
      if (!headerRow) return;
      const idIndex = Array.from(headerRow.cells).findIndex(function (cell) {
        const heading = String(cell.textContent || '').trim()
          .replace(/\s+/g, ' ').toLowerCase();
        return ['article id', 'artikel id', 'id artikel'].indexOf(heading) !== -1;
      });
      if (idIndex === -1) return;
      Array.from(table.tBodies).forEach(function (body) {
        Array.from(body.rows).forEach(function (row) {
          const cell = row.cells[idIndex];
          if (cell && cell.colSpan === 1) cell.classList.add('article-id-centered');
        });
      });
    });
  }

  function scheduleManagedTableSizing_() {
    if (managedTableSizingFrame_) {
      cancelAnimationFrame(
        managedTableSizingFrame_
      );
    }

    managedTableSizingFrame_ =
      requestAnimationFrame(function () {
        managedTableSizingFrame_ = 0;
        sizeManagedTableViewports_();
      });
  }

  function sizeManagedTableViewports_() {
    centerArticleIdColumns_();
    const wrappers =
      document.querySelectorAll(
        '.sticky-id-table-wrapper, ' +
        '.edition-plan-table-wrapper, ' +
        '#reviewerMasterTableContainer, ' +
        '#editorMasterTableContainer'
      );

    wrappers.forEach(function (wrapper) {
      if (wrapper.offsetParent === null) {
        return;
      }

      wrapper.style.height = 'auto';
      wrapper.style.maxHeight = 'none';

      const table =
        wrapper.querySelector('.data-table');

      if (
        !table ||
        !table.tHead ||
        !table.tBodies.length
      ) {
        return;
      }

      const rows = Array.from(
        table.tBodies[0].rows
      );

      const headerHeight =
        table.tHead.getBoundingClientRect()
          .height;

      const visibleRowsHeight =
        rows.slice(0, 7).reduce(
          function (total, row) {
            return total +
              row.getBoundingClientRect()
                .height;
          },
          0
        );

      const scrollbarAndBorderHeight =
        Math.max(
          wrapper.offsetHeight -
          wrapper.clientHeight,
          2
        );

      const contentHeight = Math.ceil(
        headerHeight +
        visibleRowsHeight +
        scrollbarAndBorderHeight
      );

      const screenHeightLimit =
        Math.max(
          300,
          window.innerHeight - 210
        );

      if (
        rows.length <= 7 &&
        contentHeight <= screenHeightLimit
      ) {
        return;
      }

      const isReviewerEditorMaster =
        wrapper.id === 'reviewerMasterTableContainer' ||
        wrapper.id === 'editorMasterTableContainer';

      const viewportHeight = isReviewerEditorMaster
        ? contentHeight
        : Math.min(
            contentHeight,
            screenHeightLimit
          );

      wrapper.style.height =
        viewportHeight + 'px';

      wrapper.style.maxHeight =
        viewportHeight + 'px';
    });
  }

  let editionPlanEditMode = false;
  let editionPlanLocked = false;
  let editionPlanLoadedArticleId = '';
  let editionPlanRecordsCache = [];
  let editionCategoryDistributionCache_ = [];
  let editionPlanCapacity_ = 30;
  const EDITION_CATEGORY_NAMES_ = [
    'Religious Studies',
    'Education',
    'Law',
    'Politics',
    'Economics',
    'Language and Linguistics',
    'Humanities and Cultural Studies'
  ];

function setEditionPlanDetailVisible_(visible) {
  const form = document.getElementById('editionPlanForm');
  if (!form) return;

  form.querySelectorAll(
    '.form-grid > .form-group:not(.article-id-lookup-group)'
  ).forEach(function (group) {
    group.style.display = visible ? '' : 'none';
  });

  const buttonRow = form.querySelector('.button-row');
  if (buttonRow) {
    buttonRow.style.display = visible ? '' : 'none';
  }

  form.dataset.detailVisible = visible ? 'true' : 'false';
}

async function renderEditionPlanPage() {
  const container =
    document.getElementById(
      'editionMappingContent'
    );

  if (!container) {
    return;
  }

  container.innerHTML = `
    <div class="content-card">
      <p class="empty-state">
        Memuat Edition Plan Mapping...
      </p>
    </div>
  `;

  try {
    const result = await callServer(
      'getEditionPlanPageData'
    );

    const months =
      result.publicationMonths || [];

    const years =
      result.publicationYears || [];

    const records =
      result.records || [];

    const publicationCapacity =
      Number(result.publicationCapacity || 30);

    const canManageEditionPlan = Boolean(
      internalAuthState_.user &&
      internalAuthState_.user.canManageEditionPlan
    );

    const editionAccessNotice = canManageEditionPlan
      ? ''
      : '<p class="permission-note">' +
        '🔒 Edition Plan Mapping hanya dapat diubah oleh Admin, ' +
        'Journal Manager, atau Journal Editor.' +
        '</p>';
    
    editionPlanRecordsCache =
      records.slice();
    editionCategoryDistributionCache_ =
      (result.categoryDistribution || []).slice();
    editionPlanCapacity_ = publicationCapacity;

    const monthOptions = months
      .map(function (month) {
        return `
          <option value="${escapeHtml(month)}">
            ${escapeHtml(month)}
          </option>
        `;
      })
      .join('');

    const yearOptions = years
      .map(function (year) {
        return `
          <option value="${escapeHtml(year)}">
            ${escapeHtml(year)}
          </option>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="content-card">
        <div class="card-heading">
          <div>
            <h3>Edition Plan Mapping</h3>
            <p>
              Petakan artikel ke edisi January,
              May, atau September dengan kapasitas
              maksimal ${escapeHtml(publicationCapacity)} artikel per edisi.
            </p>
            ${editionAccessNotice}
          </div>

          <button
            type="button"
            class="secondary-button"
            onclick="resetEditionPlanForm()">
            Pemetaan Baru
          </button>
        </div>

        <form
          id="editionPlanForm"
          onsubmit="submitEditionPlan(event)"
          autocomplete="off">

          <div class="form-grid">
            <div class="form-group full-width article-id-lookup-group">
              <label>
                Article ID<span class="required">*</span>
              </label>

              <div class="article-id-lookup-row">
                <input
                  type="text"
                  id="editionArticleId"
                  class="form-control article-id-input"
                  placeholder="Masukkan Article ID"
                  required>

                <button
                  type="button"
                  class="primary-button article-id-show-button"
                  onclick="findEditionPlan()">
                  Show Data
                </button>
              </div>
            </div>
            <div
              id="editionPlanLockNotice"
              class="form-group full-width"
              style="display:none;">
            </div>

            <div class="form-group full-width">
              <label>Title</label>
              <textarea
                id="editionTitle"
                class="form-control metadata-textarea"
                rows="2"
                readonly></textarea>
            </div>

            <div class="form-group paired-metadata-field">
              <label>Authors</label>
              <textarea
                id="editionAuthors"
                class="form-control metadata-textarea"
                rows="2"
                readonly></textarea>
            </div>

            <div class="form-group paired-metadata-field">
              <label>Affiliation</label>
              <textarea
                id="editionAffiliation"
                class="form-control metadata-textarea"
                rows="2"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Country</label>
              <input
                type="text"
                id="editionCountry"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Received on Date</label>
              <input
                type="text"
                id="editionReceivedDate"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Article Scheme</label>
              <textarea
                id="editionArticleScheme"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Notes Article Scheme</label>
              <textarea
                id="editionArticleSchemeNotes"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Focus &amp; Scope</label>
              <textarea
                id="editionFocusScope"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Subjects Area (Scopus)</label>
              <textarea
                id="editionSubjectArea"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Discipline(s)</label>
              <textarea
                id="editionDiscipline"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Article Progress Status</label>
              <input
                type="text"
                id="editionProgressStatus"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Status On Date</label>
              <input
                type="text"
                id="editionStatusOnDate"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Final Article Status</label>
              <input
                type="text"
                id="editionFinalStatus"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>
                Publication Year<span class="required">*</span>
              </label>

              <select
                id="editionPublicationYear"
                class="form-control"
                onchange="updateEditionPublicationPlanPreview()"
                required>
                <option value="">
                  Pilih Tahun
                </option>
                ${yearOptions}
              </select>
            </div>

            <div class="form-group">
              <label>
                Publication Month<span class="required">*</span>
              </label>

              <select
                id="editionPublicationMonth"
                class="form-control"
                onchange="updateEditionPublicationPlanPreview()"
                required>
                <option value="">
                  Pilih Bulan
                </option>
                ${monthOptions}
              </select>
            </div>

            <div class="form-group">
              <label>
                Category<span class="required">*</span>
              </label>

              <select
                id="editionCategory"
                class="form-control"
                disabled
                required>
                <option value="">Pilih edisi terlebih dahulu</option>
              </select>
            </div>

            <div
              id="editionCategoryDistributionForm"
              class="form-group full-width edition-category-distribution-host">
            </div>

            <div class="form-group full-width">
              <label>
                Publication Plan (Edition)
              </label>

              <input
                type="text"
                id="editionPublicationPlan"
                class="form-control"
                readonly
                placeholder="Terbentuk otomatis">
            </div>
          </div>

          <div class="button-row">
            <button
              type="submit"
              id="saveEditionPlanButton"
              class="primary-button">
              Simpan Pemetaan
            </button>

            <button
              type="button"
              class="secondary-button"
              onclick="resetEditionPlanForm()">
              Bersihkan Form
            </button>
          </div>
        </form>
      </div>

      <div class="content-card edition-plan-list-card">
        <div class="edition-list-heading">
          <h3>Daftar Edition Plan Mapping</h3>
          <p>
            Seluruh artikel yang telah dipetakan
            ke edisi penerbitan.
          </p>
        </div>

        <div class="edition-filter-row">
          <select
            id="editionFilterMonth"
            class="form-control edition-filter-select"
            onchange="filterEditionPlanRecords()">
            <option value="">
              Semua Edisi
            </option>
            ${monthOptions}
          </select>

          <select
            id="editionFilterYear"
            class="form-control edition-filter-select"
            onchange="filterEditionPlanRecords()">
            <option value="">
              Semua Tahun
            </option>
            ${yearOptions}
          </select>

          <span id="editionFilterSummary">
            Menampilkan ${records.length} artikel dalam
            ${countEditionPlanGroups_(records)} grup edisi.
          </span>
        </div>

        <div class="edition-distribution-section">
          <div class="edition-distribution-section-heading">
            <h4>Rekap Distribusi Category</h4>
            <p>
              Hanya menghitung artikel yang masih aktif pada Edition Plan Mapping.
            </p>
          </div>
          <div id="editionCategoryDistributionList">
            ${renderEditionDistributionOverview_(
              editionCategoryDistributionCache_,
              publicationCapacity
            )}
          </div>
        </div>

        <div id="editionPlanRecords">
          ${renderEditionPlanGroups_(records, publicationCapacity)}
        </div>
      </div>
    `;

    editionPlanEditMode = false;
    editionPlanLocked = false;
    editionPlanLoadedArticleId = '';
    setEditionPlanDetailVisible_(false);

    const initialArticleIdInput = document.getElementById('editionArticleId');
    if (initialArticleIdInput) {
      initialArticleIdInput.readOnly = false;
    }
    scheduleManagedTableSizing_();
  } catch (error) {
    container.innerHTML = `
      <div class="content-card">
        <p class="empty-state">
          Edition Plan Mapping gagal dimuat.
        </p>
      </div>
    `;

    showToast(
      error && error.message
        ? error.message
        : 'Edition Plan Mapping gagal dimuat.',
      'error'
    );
  }
}

function renderEditionPlanRecords_(records) {
  if (!records.length) {
    return `
      <p class="empty-state">
        Belum ada artikel yang dipetakan
        ke edisi penerbitan.
      </p>
    `;
  }

  const rows = records
    .map(function (record) {
      return `
        <tr>
          <td>
            <strong>
              ${escapeHtml(
                record.articleId || ''
              )}
            </strong>
          </td>

          <td>
            ${escapeHtml(
              record.title || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.authors || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.affiliation || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.country || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.receivedOnDate || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.focusScope || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.subjectArea || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.discipline || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.category || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.articleScheme || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.articleSchemeNotes || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.progressStatus || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.statusOnDate || ''
            )}
          </td>

          <td>
            ${escapeHtml(
              record.finalStatus || ''
            )}
          </td>

          <td>
            <strong>
              ${escapeHtml(
                record.publicationPlan || ''
              )}
            </strong>
          </td>

          <td>
            <button
              type="button"
              class="secondary-button"
              data-article-id="${escapeHtml(
                record.articleId || ''
              )}"
              onclick="loadEditionPlan(
                this.dataset.articleId
              )">
              Buka
            </button>
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="table-wrapper edition-plan-table-wrapper">
      <table
        class="data-table edition-plan-table">

        <colgroup>
          <col style="width:95px;">
          <col style="width:210px;">
          <col style="width:170px;">
          <col style="width:150px;">
          <col style="width:85px;">
          <col style="width:105px;">
          <col style="width:115px;">
          <col style="width:125px;">
          <col style="width:130px;">
          <col style="width:105px;">
          <col style="width:115px;">
          <col style="width:170px;">
          <col style="width:105px;">
          <col style="width:115px;">
          <col style="width:90px;">
          <col style="width:110px;">
          <col style="width:70px;">
        </colgroup>

        <thead>
          <tr>
            <th>Article ID</th>
            <th>Title</th>
            <th>Authors</th>
            <th>Affiliation</th>
            <th>Country</th>
            <th>Received on Date</th>
            <th>Focus &amp; Scope</th>
            <th>Subjects Area (Scopus)</th>
            <th>Discipline(s)</th>
            <th>Category</th>
            <th>Article Scheme</th>
            <th>Notes Article Scheme</th>
            <th>Progress Status</th>
            <th>Status On Date</th>
            <th>Final Status</th>
            <th>Publication Plan</th>
            <th>Aksi</th>
          </tr>
        </thead>

        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  `;
}

function publicationPlanSortValue_(plan, month, year) {
  const monthOrder = {
    JANUARY: 1,
    MAY: 5,
    SEPTEMBER: 9
  };
  const planText = String(plan || '').trim();
  const parsedYear = Number(
    String(year || '') || ((planText.match(/\b(20\d{2})\b/) || [])[1] || 0)
  );
  const parsedMonth = String(month || planText.split(/\s+/)[0] || '')
    .trim().toUpperCase();
  return (parsedYear * 100) + (monthOrder[parsedMonth] || 0);
}

function groupEditionPlanRecords_(records) {
  const groups = new Map();
  (records || []).forEach(function (record) {
    const label = String(record.publicationPlan || '').trim() ||
      [record.publicationMonth, record.publicationYear].filter(Boolean).join(' ') ||
      'Edisi Belum Lengkap';
    if (!groups.has(label)) {
      groups.set(label, {
        label: label,
        month: record.publicationMonth || '',
        year: record.publicationYear || '',
        records: []
      });
    }
    groups.get(label).records.push(record);
  });

  return Array.from(groups.values()).sort(function (a, b) {
    return publicationPlanSortValue_(a.label, a.month, a.year) -
      publicationPlanSortValue_(b.label, b.month, b.year);
  });
}

function countEditionPlanGroups_(records) {
  return groupEditionPlanRecords_(records).length;
}

function getEditionCategoryDistribution_(month, year) {
  const normalizedMonth = String(month || '').trim().toUpperCase();
  const normalizedYear = String(year || '').trim();

  return editionCategoryDistributionCache_.find(function (distribution) {
    return String(distribution.publicationMonth || '').trim().toUpperCase() ===
        normalizedMonth &&
      String(distribution.publicationYear || '').trim() === normalizedYear;
  }) || null;
}

function buildEmptyEditionDistribution_(month, year, capacity) {
  const categories = {};
  EDITION_CATEGORY_NAMES_.forEach(function (categoryName) {
    categories[categoryName] = 0;
  });

  return {
    publicationMonth: month || '',
    publicationYear: year || '',
    publicationPlan: [month, year].filter(Boolean).join(' '),
    total: 0,
    capacity: Number(capacity || editionPlanCapacity_ || 30),
    remaining: Number(capacity || editionPlanCapacity_ || 30),
    categories: categories,
    legacyCategories: {}
  };
}

function renderEditionCategoryDistributionCard_(distribution, compact) {
  const capacity = Number(
    distribution.capacity || editionPlanCapacity_ || 30
  );
  const total = Number(distribution.total || 0);
  const remaining = capacity - total;
  const categoryCounts = distribution.categories || {};
  const legacyCounts = distribution.legacyCategories || {};

  const standardRows = EDITION_CATEGORY_NAMES_.map(function (categoryName) {
    return `
      <div class="edition-category-stat-row">
        <span>${escapeHtml(categoryName)}</span>
        <strong>${escapeHtml(Number(categoryCounts[categoryName] || 0))}</strong>
      </div>
    `;
  }).join('');

  const legacyRows = Object.keys(legacyCounts)
    .filter(function (categoryName) {
      return Number(legacyCounts[categoryName] || 0) > 0;
    })
    .map(function (categoryName) {
      return `
        <div class="edition-category-stat-row legacy-category-row">
          <span>${escapeHtml(categoryName)} <small>(data lama)</small></span>
          <strong>${escapeHtml(Number(legacyCounts[categoryName] || 0))}</strong>
        </div>
      `;
    })
    .join('');

  return `
    <section class="edition-category-distribution-card${compact ? ' compact' : ''}">
      <div class="edition-category-distribution-heading">
        <h5>${escapeHtml(distribution.publicationPlan || '')}</h5>
        <span>${escapeHtml(total)} / ${escapeHtml(capacity)} artikel</span>
      </div>
      <div class="edition-category-stat-list">
        ${standardRows}
        ${legacyRows}
      </div>
      <div class="edition-category-capacity-summary${remaining < 0 ? ' over-capacity' : ''}">
        <span>Total dipetakan: <strong>${escapeHtml(total)} / ${escapeHtml(capacity)}</strong></span>
        <span>
          ${remaining < 0 ? 'Melebihi kapasitas' : 'Sisa kapasitas'}:
          <strong>${escapeHtml(Math.abs(remaining))}</strong>
        </span>
      </div>
    </section>
  `;
}

function renderEditionDistributionOverview_(distributions, capacity) {
  const items = (distributions || []).slice().sort(function (first, second) {
    return publicationPlanSortValue_(
      first.publicationPlan,
      first.publicationMonth,
      first.publicationYear
    ) - publicationPlanSortValue_(
      second.publicationPlan,
      second.publicationMonth,
      second.publicationYear
    );
  });

  if (!items.length) {
    return `
      <p class="empty-state compact-empty-state">
        Belum ada artikel aktif yang dipetakan pada pilihan edisi ini.
      </p>
    `;
  }

  return `
    <div class="edition-category-distribution-grid">
      ${items.map(function (distribution) {
        const safeDistribution = Object.assign(
          buildEmptyEditionDistribution_(
            distribution.publicationMonth,
            distribution.publicationYear,
            capacity
          ),
          distribution
        );
        return renderEditionCategoryDistributionCard_(safeDistribution, true);
      }).join('')}
    </div>
  `;
}

function refreshEditionCategoryOptions_() {
  const categorySelect = document.getElementById('editionCategory');
  const distributionHost = document.getElementById(
    'editionCategoryDistributionForm'
  );
  const month = getInputValue_('editionPublicationMonth');
  const year = getInputValue_('editionPublicationYear');

  if (!categorySelect) {
    return;
  }

  const selectedCategory = String(categorySelect.value || '').trim();
  const editionReady = Boolean(month && year);
  const distribution = getEditionCategoryDistribution_(month, year) ||
    buildEmptyEditionDistribution_(month, year, editionPlanCapacity_);

  categorySelect.innerHTML = '';
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = editionReady
    ? 'Pilih Category'
    : 'Pilih tahun dan bulan terlebih dahulu';
  categorySelect.appendChild(placeholder);

  if (editionReady) {
    EDITION_CATEGORY_NAMES_.forEach(function (categoryName) {
      const option = document.createElement('option');
      option.value = categoryName;
      option.textContent = categoryName + ' — ' +
        Number((distribution.categories || {})[categoryName] || 0) +
        ' artikel';
      categorySelect.appendChild(option);
    });

    if (selectedCategory &&
        EDITION_CATEGORY_NAMES_.indexOf(selectedCategory) === -1) {
      const legacyOption = document.createElement('option');
      legacyOption.value = selectedCategory;
      legacyOption.textContent = selectedCategory + ' (data lama)';
      categorySelect.appendChild(legacyOption);
    }

    categorySelect.value = selectedCategory;
  }

  categorySelect.disabled = editionPlanLocked || !editionReady;

  if (distributionHost) {
    distributionHost.style.display = editionReady ? '' : 'none';
    distributionHost.innerHTML = editionReady
      ? renderEditionCategoryDistributionCard_(distribution, false)
      : '';
  }
}

function renderEditionPlanGroups_(records, capacity) {
  const groups = groupEditionPlanRecords_(records);
  if (!groups.length) {
    return `
      <p class="empty-state">
        Belum ada artikel yang dipetakan ke edisi penerbitan.
      </p>
    `;
  }

  return groups.map(function (group) {
    return `
      <section class="edition-plan-group">
        <div class="edition-plan-group-heading">
          <h4>${escapeHtml(group.label)}</h4>
          <span>
            ${escapeHtml(group.records.length)} / ${escapeHtml(capacity)} Artikel
          </span>
        </div>
        ${renderEditionPlanRecords_(group.records)}
      </section>
    `;
  }).join('');
}

function filterEditionPlanRecords() {
  const selectedMonth =
    getInputValue_(
      'editionFilterMonth'
    );

  const selectedYear =
    getInputValue_(
      'editionFilterYear'
    );

  const filteredRecords =
    editionPlanRecordsCache.filter(
      function (record) {
        const recordMonth =
          String(
            record.publicationMonth || ''
          ).trim();

        const recordYear =
          String(
            record.publicationYear || ''
          ).trim();

        const monthMatches =
          !selectedMonth ||
          recordMonth === selectedMonth;

        const yearMatches =
          !selectedYear ||
          recordYear === selectedYear;

        return (
          monthMatches &&
          yearMatches
        );
      }
    );

  const container =
    document.getElementById(
      'editionPlanRecords'
    );

  const summary =
    document.getElementById(
      'editionFilterSummary'
    );

  const distributionContainer =
    document.getElementById(
      'editionCategoryDistributionList'
    );

  const filteredDistributions =
    editionCategoryDistributionCache_.filter(function (distribution) {
      const distributionMonth = String(
        distribution.publicationMonth || ''
      ).trim();
      const distributionYear = String(
        distribution.publicationYear || ''
      ).trim();

      return (!selectedMonth || distributionMonth === selectedMonth) &&
        (!selectedYear || distributionYear === selectedYear);
    });

  if (container) {
    container.innerHTML =
      filteredRecords.length
        ? renderEditionPlanGroups_(
            filteredRecords,
            editionPlanCapacity_
          )
        : `
          <p class="empty-state">
            Tidak ada artikel pada edisi
            dan tahun yang dipilih.
          </p>
        `;
  }

  if (summary) {
    summary.textContent =
      'Menampilkan ' +
      filteredRecords.length +
      ' dari ' +
      editionPlanRecordsCache.length +
      ' artikel dalam ' +
      countEditionPlanGroups_(filteredRecords) +
      ' grup edisi.';
  }

  if (distributionContainer) {
    distributionContainer.innerHTML =
      renderEditionDistributionOverview_(
        filteredDistributions,
        editionPlanCapacity_
      );
  }

  scheduleManagedTableSizing_();
}

function updateEditionPublicationPlanPreview() {
  const month =
    getInputValue_(
      'editionPublicationMonth'
    );

  const year =
    getInputValue_(
      'editionPublicationYear'
    );

  setInputValue_(
    'editionPublicationPlan',
    month && year
      ? month + ' ' + year
      : ''
  );

  refreshEditionCategoryOptions_();
}

async function findEditionPlan() {
  const articleId =
    getInputValue_('editionArticleId');

  if (!articleId) {
    showToast(
      'Masukkan Article ID terlebih dahulu.',
      'error'
    );

    document
      .getElementById('editionArticleId')
      .focus();

    return;
  }

  await loadEditionPlan(articleId);
}

async function loadEditionPlan(articleId) {
  showLoading(
    'Mengambil data Edition Plan Mapping...'
  );

  try {
    const result = await callServer(
      'getEditionPlanById',
      articleId
    );

    const article =
      result.editionPlan;

    editionPlanEditMode =
      result.exists === true;

    editionPlanLocked =
      result.locked === true;

    editionPlanLoadedArticleId =
      String(article.articleId || '')
        .trim();

    setInputValue_(
      'editionArticleId',
      article.articleId
    );

    setInputValue_(
      'editionTitle',
      article.title
    );

    setInputValue_(
      'editionAuthors',
      article.authors
    );

    setInputValue_(
      'editionAffiliation',
      article.affiliation
    );

    setInputValue_(
      'editionCountry',
      article.country
    );

    setInputValue_(
      'editionReceivedDate',
      article.receivedOnDate
    );

    setInputValue_(
      'editionFocusScope',
      article.focusScope
    );

    setInputValue_(
      'editionSubjectArea',
      article.subjectArea
    );

    setInputValue_(
      'editionDiscipline',
      article.discipline
    );

    setInputValue_(
      'editionArticleScheme',
      article.articleScheme
    );

    setInputValue_(
      'editionArticleSchemeNotes',
      article.articleSchemeNotes
    );

    setInputValue_(
      'editionProgressStatus',
      article.progressStatus
    );

    setInputValue_(
      'editionStatusOnDate',
      article.statusOnDate
    );

    setInputValue_(
      'editionFinalStatus',
      article.finalStatus
    );

    const categorySelect = document.getElementById('editionCategory');
    const storedCategory = String(article.category || '').trim();
    if (storedCategory && categorySelect &&
        !Array.from(categorySelect.options).some(function (option) {
          return option.value === storedCategory;
        })) {
      const legacyOption = document.createElement('option');
      legacyOption.value = storedCategory;
      legacyOption.textContent = storedCategory + ' (Kategori tersimpan)';
      categorySelect.appendChild(legacyOption);
    }
    setInputValue_('editionCategory', storedCategory);

    const monthSelect = document.getElementById('editionPublicationMonth');
    const storedMonth = String(article.publicationMonth || '').trim();
    if (
      storedMonth && monthSelect &&
      !Array.from(monthSelect.options).some(function (option) {
        return option.value === storedMonth;
      })
    ) {
      const storedMonthOption = document.createElement('option');
      storedMonthOption.value = storedMonth;
      storedMonthOption.textContent = storedMonth + ' (Tersimpan/Tidak Aktif)';
      monthSelect.appendChild(storedMonthOption);
    }
    setInputValue_('editionPublicationMonth', storedMonth);

    const yearSelect =
      document.getElementById(
        'editionPublicationYear'
      );

    const storedYear =
      String(
        article.publicationYear || ''
      ).trim();

    if (
      storedYear &&
      yearSelect &&
      !Array.from(yearSelect.options)
        .some(function (option) {
          return option.value === storedYear;
        })
    ) {
      const storedOption =
        document.createElement('option');

      storedOption.value =
        storedYear;

      storedOption.textContent =
        storedYear + ' (Tersimpan)';

      yearSelect.appendChild(
        storedOption
      );
    }

    setInputValue_(
      'editionPublicationYear',
      storedYear
    );

    updateEditionPublicationPlanPreview();

    const articleIdInput =
      document.getElementById(
        'editionArticleId'
      );

    articleIdInput.readOnly = true;

    /* Detail baru dibuka setelah Article ID valid berhasil ditemukan. */
    setEditionPlanDetailVisible_(true);

    applyEditionPlanLock_();

    const form =
      document.getElementById(
        'editionPlanForm'
      );

    if (form) {
      form.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }

    showToast(
      result.exists
        ? 'Edition Plan Mapping berhasil ditampilkan.'
        : 'Data artikel ditemukan. Silakan tentukan Category dan edisi penerbitan.',
      'success'
    );
  } catch (error) {
    const cleanMessage =
      String(
        error && error.message
          ? error.message
          : error || ''
      )
        .replace(
          /^(?:Error|Exception):\s*/i,
          ''
        )
        .trim();

    showToast(
      cleanMessage ||
        'Data artikel tidak dapat ditampilkan.',
      'error'
    );
  } finally {
    hideLoading();
  }
}

function applyEditionPlanLock_() {
  const category =
    document.getElementById(
      'editionCategory'
    );

  const month =
    document.getElementById(
      'editionPublicationMonth'
    );

  const year =
    document.getElementById(
      'editionPublicationYear'
    );

  const saveButton =
    document.getElementById(
      'saveEditionPlanButton'
    );

  const notice =
    document.getElementById(
      'editionPlanLockNotice'
    );

  [month, year]
    .forEach(function (element) {
      if (element) {
        element.disabled =
          editionPlanLocked;
      }
    });

  refreshEditionCategoryOptions_();

  if (saveButton) {
    saveButton.disabled =
      editionPlanLocked;

    saveButton.textContent =
      editionPlanLocked
        ? 'Artikel Sudah PUBLISH'
        : editionPlanEditMode
          ? 'Perbarui Pemetaan'
          : 'Simpan Pemetaan';
  }

  if (notice) {
    if (editionPlanLocked) {
      notice.style.display =
        'block';

      notice.innerHTML = `
        <p class="empty-state">
          <strong>PERINGATAN:</strong>
          Artikel yang sudah PUBLISH tidak dapat
          diubah pada Edition Plan Mapping.
        </p>
      `;
    } else {
      notice.style.display =
        'none';

      notice.innerHTML = '';
    }
  }
}

async function submitEditionPlan(event) {
  event.preventDefault();

  const form =
    document.getElementById(
      'editionPlanForm'
    );

  if (editionPlanLocked) {
    showToast(
      'PERINGATAN: Artikel yang sudah PUBLISH tidak dapat diubah pada Edition Plan Mapping.',
      'error'
    );

    return;
  }

  const currentArticleId =
    getInputValue_(
      'editionArticleId'
    );

  if (
    !editionPlanLoadedArticleId ||
    currentArticleId.toUpperCase() !==
      editionPlanLoadedArticleId.toUpperCase()
  ) {
    showToast(
              'Klik Show Data terlebih dahulu untuk memeriksa Article ID.',
      'error'
    );

    return;
  }

  if (!form.reportValidity()) {
    return;
  }

  const payload = {
    articleId:
      currentArticleId,

    category:
      getInputValue_(
        'editionCategory'
      ),

    publicationMonth:
      getInputValue_(
        'editionPublicationMonth'
      ),

    publicationYear:
      getInputValue_(
        'editionPublicationYear'
      )
  };

  showLoading(
    editionPlanEditMode
      ? 'Memperbarui Edition Plan Mapping...'
      : 'Menyimpan Edition Plan Mapping...'
  );

  try {
    const result = await callServer(
      'saveEditionPlan',
      payload
    );

    showToast(
      result.message,
      'success'
    );

    await renderEditionPlanPage();

    pageRefreshNeeded_.dashboard = true;
    pageRefreshNeeded_.editorProcess = true;
    pageRefreshNeeded_.articleAccepted = true;
    financeManagementState_.honorariumLoaded = false;
  } catch (error) {
    const cleanMessage =
      String(
        error && error.message
          ? error.message
          : error || ''
      )
        .replace(
          /^(?:Error|Exception):\s*/i,
          ''
        )
        .trim();

    showToast(
      cleanMessage ||
        'Edition Plan Mapping gagal disimpan.',
      'error'
    );
  } finally {
    hideLoading();
  }
}

function resetEditionPlanForm() {
  const form =
    document.getElementById(
      'editionPlanForm'
    );

  if (!form) {
    return;
  }

  form.reset();

  editionPlanEditMode = false;
  editionPlanLocked = false;
  editionPlanLoadedArticleId = '';

  const articleIdInput =
    document.getElementById(
      'editionArticleId'
    );

  articleIdInput.readOnly = false;

  const editableFields = [
    'editionCategory',
    'editionPublicationMonth',
    'editionPublicationYear'
  ];

  editableFields.forEach(
    function (elementId) {
      const element =
        document.getElementById(
          elementId
        );

      if (element) {
        element.disabled = false;
      }
    }
  );

  const saveButton =
    document.getElementById(
      'saveEditionPlanButton'
    );

  saveButton.disabled = false;
  saveButton.textContent =
    'Simpan Pemetaan';

  const notice =
    document.getElementById(
      'editionPlanLockNotice'
    );

  notice.style.display = 'none';
  notice.innerHTML = '';

  updateEditionPublicationPlanPreview();

  /* Pemetaan Baru kembali ke tampilan ringkas tanpa mengubah daftar. */
  setEditionPlanDetailVisible_(false);

  articleIdInput.focus();
}

  function renderArticleSearchPage_() {
    const container = document.getElementById(
      'articleSearchContent'
    );

    if (!container) {
      return;
    }

    container.innerHTML = `
      <div class="content-card article-search-card">
        <div class="card-heading article-search-heading">
          <div>
            <h3>Pencarian Artikel</h3>
            <p>
              Cari seluruh database melalui Article ID, judul,
              penulis, afiliasi, negara, Reviewer, Editor,
              status, atau Publication Plan.
            </p>
          </div>
        </div>

        <form
          class="article-search-form"
          onsubmit="submitArticleDatabaseSearch_(event)">
          <input
            type="search"
            id="articleDatabaseSearchInput"
            placeholder="Masukkan kata kunci pencarian"
            autocomplete="off">
          <button type="submit" class="primary-button">
            Cari Artikel
          </button>
          <button
            type="button"
            class="secondary-button"
            onclick="clearArticleDatabaseSearch_()">
            Bersihkan
          </button>
        </form>

        <div class="article-search-result-heading">
          <p id="articleSearchResultSummary">
            Masukkan kata kunci untuk memulai pencarian.
          </p>
        </div>

        <div id="articleSearchResults">
          <p class="empty-state">
            Hasil pencarian akan ditampilkan di sini.
          </p>
        </div>
      </div>
    `;
  }

  async function submitArticleDatabaseSearch_(event) {
    event.preventDefault();
    await executeArticleDatabaseSearch_();
  }

  async function executeArticleDatabaseSearch_(keywordValue) {
    const input = document.getElementById(
      'articleDatabaseSearchInput'
    );

    const keyword = String(
      keywordValue != null
        ? keywordValue
        : input?.value || ''
    ).trim();

    if (!keyword) {
      showToast(
        'Masukkan kata kunci pencarian.',
        'error'
      );

      if (input) {
        input.focus();
      }
      return;
    }

    if (input) {
      input.value = keyword;
    }

    showLoading('Mencari artikel...');

    try {
      const result = await callServer(
        'searchArticlesDatabase',
        keyword
      );

      if (!result || !result.success) {
        throw new Error(
          'Pencarian artikel tidak dapat dijalankan.'
        );
      }

      renderArticleDatabaseSearchResults_(
        result.records || [],
        result.totalMatches || 0,
        keyword
      );
    } catch (error) {
      showToast(
        settingsErrorMessage_(error),
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  function renderArticleDatabaseSearchResults_(
    records,
    totalMatches,
    keyword
  ) {
    const container = document.getElementById(
      'articleSearchResults'
    );
    const summary = document.getElementById(
      'articleSearchResultSummary'
    );

    if (!container || !summary) {
      return;
    }

    summary.textContent = totalMatches
      ? 'Ditemukan ' + totalMatches +
        ' artikel untuk “' + keyword + '”.' +
        (totalMatches > records.length
          ? ' Menampilkan 200 hasil pertama.'
          : '')
      : 'Tidak ditemukan artikel untuk “' +
        keyword + '”.';

    if (!records.length) {
      container.innerHTML = `
        <p class="empty-state">
          Tidak ada artikel yang sesuai dengan kata kunci tersebut.
        </p>
      `;
      return;
    }

    const rows = records.map(function (record) {
      return `
        <tr>
          <td><strong>${escapeHtml(record.articleId)}</strong></td>
          <td>${escapeHtml(record.title)}</td>
          <td>${escapeHtml(record.authors)}</td>
          <td>${escapeHtml(record.affiliation)}</td>
          <td>${escapeHtml(record.country)}</td>
          <td>${escapeHtml(record.receivedOnDate)}</td>
          <td>${escapeHtml(record.recommendation)}</td>
          <td>${escapeHtml(record.progressStatus)}</td>
          <td>${escapeHtml(record.finalStatus)}</td>
          <td>${escapeHtml(record.publicationPlan)}</td>
          <td>${escapeHtml(record.reviewer)}</td>
          <td>${escapeHtml(record.editor)}</td>
          <td>
            <button
              type="button"
              class="secondary-button"
              data-article-id="${escapeHtml(record.articleId)}"
              onclick="openArticleSearchResult_(this.dataset.articleId)">
              Buka
            </button>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div class="table-wrapper article-search-table-wrapper sticky-id-table-wrapper">
        <table class="data-table article-search-table sticky-article-id-first">
          <thead>
            <tr>
              <th>Article ID</th>
              <th>Title</th>
              <th>Authors</th>
              <th>Affiliation</th>
              <th>Country</th>
              <th>Received on Date</th>
              <th>Recommendation</th>
              <th>Progress Status</th>
              <th>Final Status</th>
              <th>Publication Plan</th>
              <th>Reviewer</th>
              <th>Editor</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    scheduleManagedTableSizing_();
  }

  function clearArticleDatabaseSearch_() {
    renderArticleSearchPage_();

    const globalInput = document.getElementById(
      'globalSearchInput'
    );

    if (globalInput) {
      globalInput.value = '';
    }
  }

  async function openArticleSearchResult_(articleId) {
    showPageByName('article-intake');
    await loadArticleIntake(articleId);
  }

  async function runGlobalSearch() {
    const input = document.getElementById(
      'globalSearchInput'
    );
    const keyword = String(
      input?.value || ''
    ).trim();

    if (!keyword) {
      showToast(
        'Masukkan kata kunci pencarian.',
        'error'
      );

      if (input) {
        input.focus();
      }
      return;
    }

    showPageByName('article-search');

    const searchInput = document.getElementById(
      'articleDatabaseSearchInput'
    );

    if (searchInput) {
      searchInput.value = keyword;
    }

    await executeArticleDatabaseSearch_(keyword);
  }

  function showLoading(message) {
    const overlay = document.getElementById('loadingOverlay');

    if (!overlay) {
      return;
    }

    const text = overlay.querySelector('p');

    if (text && message) {
      text.textContent = message;
    }

    overlay.classList.remove('hidden');
  }

  function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');

    if (overlay) {
      overlay.classList.add('hidden');
    }
  }

  function showToast(message, type) {
    const toast = document.getElementById('toast');

    toast.textContent = message;
    toast.className = 'toast';

    if (type) {
      toast.classList.add(type);
    }

    toast.classList.remove('hidden');

    window.clearTimeout(window.toastTimer);

    window.toastTimer = window.setTimeout(function () {
      toast.classList.add('hidden');
    }, 4000);
  }

  function callServer(functionName, ...argumentsList) {
    if (!internalAuthState_.token) {
      return Promise.reject(new Error('Sesi login tidak ditemukan. Silakan login kembali.'));
    }
    const longOperation = /backup|restore|download|pdf|cleanup|send|confirmHonorariumBatchPaid/i
      .test(String(functionName || ''));
    const timeoutMs = longOperation ? 180000 : 60000;
    return window.JIP_API.call(
      functionName,
      argumentsList,
      internalAuthState_.token,
      timeoutMs
    ).catch(function (error) {
      const message = settingsErrorMessage_(error);
      if (/sesi login|akun tidak aktif/i.test(message)) {
        internalAuthState_.token = '';
        internalAuthState_.user = null;
        showInternalLogin_(message);
      }
      throw error;
    });
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
    async function loadDashboard() {
    if (loadDashboard.inFlight_) return;
    loadDashboard.inFlight_ = true;
    showLoading('Memuat data Dashboard...');

    try {
      const result = await callServer('getDashboardData');

      if (!result || !result.success) {
        throw new Error('Data Dashboard tidak dapat dimuat.');
      }

      applyPublicBranding_(result.branding);

      const statistics = result.statistics || {};

document.getElementById(
  'statTotal'
).textContent =
  statistics.totalArticles || 0;

  document.getElementById(
  'statSubmission'
).textContent =
  statistics.submissionStatus || 0;

document.getElementById(
  'statReview'
).textContent =
  statistics.inReview || 0;

document.getElementById(
  'statRequestRevision'
).textContent =
  statistics.requestRevision || 0;

document.getElementById(
  'statAccepted'
).textContent =
  statistics.accepted || 0;

document.getElementById(
  'statInPress'
).textContent =
  statistics.inPress || 0;

document.getElementById(
  'statPublished'
).textContent =
  statistics.published || 0;

  document.getElementById(
  'statClosed'
).textContent =
  statistics.closedArticles || 0;

      renderEditionCapacity(result.editionCapacity || []);
    } catch (error) {
      console.error(error);

      showToast(
        error && error.message
          ? error.message
          : 'Gagal memuat Dashboard.',
        'error'
      );
    } finally {
      loadDashboard.inFlight_ = false;
      hideLoading();
    }
  }

  function renderEditionCapacity(editionData) {
    const container = document.getElementById('editionCapacity');

    if (!container) {
      return;
    }

    if (!editionData.length) {
      container.innerHTML = `
        <p class="empty-state">
          Belum ada artikel yang dipetakan ke edisi penerbitan.
        </p>
      `;
      return;
    }

    const rows = editionData.map(function (edition) {
      let badgeClass = 'green';
      let capacityStatus = 'Tersedia';

      if (edition.count >= edition.capacity) {
        badgeClass = 'red';
        capacityStatus = 'Penuh';
      } else if (edition.capacity > 0 && edition.count / edition.capacity >= 0.8) {
        badgeClass = 'orange';
        capacityStatus = 'Hampir Penuh';
      }

      return `
        <tr>
          <td>
            <strong>${escapeHtml(edition.publicationPlan)}</strong>
          </td>
          <td>${escapeHtml(edition.count)}</td>
          <td>${escapeHtml(edition.remaining)}</td>
          <td>${escapeHtml(edition.capacity)}</td>
          <td>
            <span class="badge ${badgeClass}">
              ${escapeHtml(capacityStatus)}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>Publication Plan</th>
              <th>Artikel Terisi</th>
              <th>Sisa Kapasitas</th>
              <th>Maksimal</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }
  function normalizeArticleListPagination_(pagination) {
    const value = pagination || {};
    return {
      page: Math.max(1, Number(value.page) || 1),
      pages: Math.max(1, Number(value.pages) || 1),
      total: Math.max(0, Number(value.total) || 0),
      pageSize: Math.max(1, Number(value.pageSize) || 20),
      from: Math.max(0, Number(value.from) || 0),
      to: Math.max(0, Number(value.to) || 0),
      query: String(value.query || '')
    };
  }

  function renderArticleListPager_(handlerName, pagination) {
    const pageInfo = normalizeArticleListPagination_(pagination);
    const rangeText = pageInfo.total
      ? pageInfo.from + '–' + pageInfo.to + ' dari ' + pageInfo.total + ' data'
      : '0 data';
    return `
      <button type="button" class="secondary-button article-page-button"
        onclick="${handlerName}(${pageInfo.page - 1})"
        ${pageInfo.page <= 1 ? 'disabled' : ''}>
        Sebelumnya
      </button>
      <span class="article-page-summary">
        Halaman ${pageInfo.page} / ${pageInfo.pages} · ${rangeText}
      </span>
      <button type="button" class="secondary-button article-page-button"
        onclick="${handlerName}(${pageInfo.page + 1})"
        ${pageInfo.page >= pageInfo.pages ? 'disabled' : ''}>
        Berikutnya
      </button>
    `;
  }

    let articleIntakeEditMode = false;
    let articleIntakeOriginalCountry_ = '';
    let articleIntakeOriginalAuthors_ = '';
    let articleIntakePersistedRecommendation = '';
    let articleIntakePersistedProgressStatus = '';
    let articleIntakePersistedFinalStatus = '';
    let articleIntakePersistedClosureStatus = 'ACTIVE';
    let articleIntakeRecordAccess_ = null;
    let articleRemovalPreview_ = null;
    let articleIntakeListState_ = {page: 1, query: ''};

  async function renderArticleIntakePage() {
    const container = document.getElementById('articleIntakeContent');

    container.innerHTML = `
      <div class="content-card">
        <p class="empty-state">Memuat Form Artikel Masuk...</p>
      </div>
    `;

    try {
      const result = await callServer(
        'getArticleIntakePageData',
        articleIntakeListState_
      );
      const recommendations = result.recommendations || [];
      const articles = result.articles || [];
      const archivedArticles = result.archivedArticles || [];
      const intakePagination = normalizeArticleListPagination_(result.pagination);
      articleIntakeListState_.page = intakePagination.page;
      articleIntakeListState_.query = intakePagination.query;
      const isAdmin = Boolean(
        internalAuthState_.user && internalAuthState_.user.isAdmin
      );

      const recommendationOptions = recommendations
        .map(function (item) {
          return `
            <option value="${escapeHtml(item)}">
              ${escapeHtml(item)}
            </option>
          `;
        })
        .join('');

      container.innerHTML = `
        <div class="content-card">
          <div class="card-heading">
            <div>
              <h3>Input Artikel Masuk</h3>
              <p>
                Masukkan metadata awal artikel. Kolom bertanda bintang wajib diisi.
              </p>
            </div>

            <div class="intake-heading-actions">
              <button
                type="button"
                class="secondary-button"
                onclick="resetArticleIntakeForm()">
                Artikel Baru
              </button>

              <a
                class="article-intake-folder-button"
                href="https://drive.google.com/drive/folders/14I24cwJh2twOCGwwmxuAKGuEnDpkWVCK?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka folder Artikel Masuk-Pemetaan pada tab baru">
                <span aria-hidden="true">📁</span>
                Artikel Masuk-Pemetaan
              </a>
            </div>
          </div>

          <form id="articleIntakeForm"
                onsubmit="submitArticleIntake(event)"
                autocomplete="off">

            <div class="form-grid">
              <div class="form-group full-width article-id-lookup-group">
                <label>
                  Article ID<span class="required">*</span>
                </label>

                <div class="article-id-lookup-row">
                  <input
                    type="text"
                    id="intakeArticleId"
                    class="form-control article-id-input"
                    placeholder="Masukkan Article ID"
                    required>

                  <button
                    type="button"
                    class="primary-button article-id-show-button"
                    onclick="findArticleIntake()">
                    Show Data
                  </button>
                </div>
              </div>

              <div class="form-group full-width">
                <label>
                  Title<span class="required">*</span>
                </label>

                <textarea
                  id="intakeTitle"
                  class="form-control metadata-textarea"
                  placeholder="Masukkan judul artikel"
                  required></textarea>
              </div>

              <div class="form-group paired-metadata-field">
                <label>
                  Authors<span class="required">*</span>
                </label>

                <textarea
                  id="intakeAuthors"
                  class="form-control metadata-textarea"
                  placeholder="Contoh: Ahmad Fauzi; Siti Rahmah; Muhammad Yusuf"
                  oninput="updateAuthorAffiliationPreview_()"
                  required></textarea>
                <small class="field-help">Pisahkan setiap Author menggunakan titik koma (;). Maksimal 7 Author.</small>
              </div>

              <div class="form-group paired-metadata-field">
                <label>
                  Affiliation<span class="required">*</span>
                </label>

                <textarea
                  id="intakeAffiliation"
                  class="form-control metadata-textarea"
                  placeholder="Contoh: Universitas A; Universitas B; Universitas A"
                  oninput="updateAuthorAffiliationPreview_()"
                  required></textarea>
                <small class="field-help">Masukkan satu afiliasi utama sesuai urutan Author dan pisahkan menggunakan titik koma (;).</small>
              </div>

              <div id="authorAffiliationPreview" class="form-group full-width author-pair-preview"></div>

              <div class="form-group">
                <label>
                  Country<span class="required">*</span>
                </label>

                <textarea
                  id="intakeCountry"
                  class="form-control metadata-textarea"
                  rows="2"
                  oninput="updateAuthorAffiliationPreview_()"
                  placeholder="Contoh: Indonesia atau Indonesia; Malaysia; Indonesia"
                  required></textarea>
                <small class="field-help">Satu Country berlaku untuk semua Author. Jika negaranya berbeda, tulis satu Country per Author sesuai urutan, dipisahkan titik koma (;). Jumlah Country harus sesuai jumlah Author.</small>
              </div>

              <div class="form-group">
                <label>
                  Correspondence Email<span class="required">*</span>
                </label>

                <input
                  type="email"
                  id="intakeEmail"
                  class="form-control"
                  placeholder="author@example.com"
                  required>
              </div>

              <div class="form-group">
                <label>
                  Received on Date<span class="required">*</span>
                </label>

                <input
                  type="date"
                  id="intakeReceivedDate"
                  class="form-control"
                  required>
              </div>

              <div class="form-group">
                <label>Turnitin Score</label>

                <input
                  type="text"
                  id="intakeTurnitin"
                  class="form-control"
                  placeholder="Contoh: 12%">
              </div>

              <div class="form-group">
                <label>Article Scheme</label>
                <select
                  id="intakeArticleScheme"
                  class="form-control">
                  <option value="REGULAR" selected>REGULAR</option>
                  <option value="NON-REGULAR">NON-REGULAR</option>
                </select>
                <label class="article-scheme-notes-label" for="intakeArticleSchemeNotes">Notes</label>
                <textarea
                  id="intakeArticleSchemeNotes"
                  class="form-control compact-wrap-textarea"
                  rows="2"
                  wrap="soft"
                  placeholder="Masukkan catatan Article Scheme jika diperlukan"></textarea>
              </div>

              <div class="form-group">
              <label>Focus & Scope</label>
                <div class="article-multicheck-grid" role="group" aria-label="Focus & Scope">
                  <label><input type="checkbox" name="intakeFocusScopeOption" value="Education"> Education</label>
                  <label><input type="checkbox" name="intakeFocusScopeOption" value="Politics"> Politics</label>
                  <label><input type="checkbox" name="intakeFocusScopeOption" value="Law"> Law</label>
                  <label><input type="checkbox" name="intakeFocusScopeOption" value="Economics"> Economics</label>
                  <label><input type="checkbox" name="intakeFocusScopeOption" value="Humanities and Cultural Studies"> Humanities and Cultural Studies</label>
                </div>
              </div>

              <div class="form-group">
              <label>Subjects Area (Scopus)</label>
                <div class="article-multicheck-grid" role="group" aria-label="Subjects Area (Scopus)">
                  <label><input type="checkbox" name="intakeSubjectAreaOption" value="Religious Studies"> Religious Studies</label>
                  <label><input type="checkbox" name="intakeSubjectAreaOption" value="Language and Linguistics"> Language and Linguistics</label>
                  <label><input type="checkbox" name="intakeSubjectAreaOption" value="Law"> Law</label>
                  <label><input type="checkbox" name="intakeSubjectAreaOption" value="Education"> Education</label>
                  <label><input type="checkbox" name="intakeSubjectAreaOption" value="Arts and Humanities (miscellaneous)"> Arts and Humanities (miscellaneous)</label>
                  <label><input type="checkbox" name="intakeSubjectAreaOption" value="Social Sciences (miscellaneous)"> Social Sciences (miscellaneous)</label>
                </div>
              </div>

              <div class="form-group">
              <label>Discipline(s)</label>

                <textarea
                  id="intakeDiscipline"
                  class="form-control compact-wrap-textarea"
                  rows="2"
                  wrap="soft"
                  placeholder="Masukkan Discipline(s)"
                  ></textarea>
              </div>

              <div class="form-group">
                <label>
                  Recommendation<span class="required">*</span>
                </label>

                <select
                  id="intakeRecommendation"
                  class="form-control"
                  required>
                  <option value="">Pilih Recommendation</option>
                  ${recommendationOptions}
                </select>
              </div>

              <div class="form-group full-width">
                <label>General Notes</label>

                <textarea
                  id="intakeGeneralNotes"
                  class="form-control"
                  placeholder="Masukkan catatan umum jika diperlukan"></textarea>
              </div>
            </div>

            <div class="button-row">
            
              <button
                type="submit"
                id="saveIntakeButton"
                class="primary-button">
                Simpan Artikel
              </button>

              <button
                type="button"
                class="secondary-button"
                onclick="resetArticleIntakeForm()">
                Bersihkan Form
              </button>
            </div>
          </form>

          ${isAdmin ? `
            <section id="articleRemovalPanel" class="article-removal-panel hidden">
              <div class="article-removal-heading">
                <div>
                  <h4>Arsip dan Hapus Artikel</h4>
                  <p>
                    Hanya Admin. Muat Article ID terlebih dahulu untuk melihat data yang terdampak.
                  </p>
                </div>
                <span class="restricted-action-badge">ADMIN</span>
              </div>

              <div id="articleRemovalPreview" class="article-removal-preview"></div>

              <div class="form-grid three-columns article-removal-fields">
                <label>
                  Alasan<span class="required">*</span>
                  <select id="articleRemovalReason" class="form-control">
                    <option value="">Pilih alasan</option>
                    <option value="WRONG INPUT">Salah input</option>
                    <option value="DUPLICATE">Duplikat</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="CANCELLED/WITHDRAWN">Cancelled/Withdrawn</option>
                    <option value="OLD DATA">Data lama</option>
                    <option value="OTHER">Alasan lainnya</option>
                  </select>
                </label>

                <label>
                  Konfirmasi Article ID<span class="required">*</span>
                  <input
                    type="text"
                    id="articleRemovalConfirmation"
                    class="form-control"
                    placeholder="Ketik ulang Article ID">
                </label>

                <label>
                  Additional Notes
                  <textarea
                    id="articleRemovalNotes"
                    class="form-control"
                    rows="2"
                    placeholder="Wajib jika memilih alasan lainnya"></textarea>
                </label>
              </div>

              <div class="button-row article-removal-actions">
                <button
                  type="button"
                  id="archiveArticleButton"
                  class="secondary-button archive-action-button"
                  onclick="submitArticleRemoval_('ARCHIVE')">
                  Arsipkan Artikel
                </button>
                <button
                  type="button"
                  id="deleteArticleButton"
                  class="danger-button"
                  onclick="submitArticleRemoval_('DELETE')">
                  Hapus Permanen
                </button>
              </div>
            </section>
          ` : ''}
        </div>

        <div class="content-card">
          <div class="card-heading">
            <div>
              <h3>Artikel Terbaru</h3>
              <p>Menampilkan 20 artikel aktif per halaman. Jumlah artikel tidak dibatasi.</p>
            </div>
          </div>

          <div class="article-list-toolbar">
            <div class="article-list-search">
              <input type="search" id="intakeListSearch" class="form-control"
                value="${escapeHtml(articleIntakeListState_.query)}"
                placeholder="Cari Article ID, judul, penulis, atau status"
                onkeydown="if(event.key === 'Enter'){event.preventDefault();searchArticleIntakeList_();}">
              <button type="button" class="primary-button" onclick="searchArticleIntakeList_()">Cari</button>
              <button type="button" class="secondary-button" onclick="clearArticleIntakeListSearch_()">Bersihkan</button>
            </div>
            <div id="intakeListPager" class="article-list-pager">
              ${renderArticleListPager_('changeArticleIntakeListPage_', intakePagination)}
            </div>
          </div>

          <div id="recentIntakeArticles">
            ${renderRecentIntakeArticles(articles)}
          </div>
        </div>

        ${isAdmin ? `
          <div class="content-card">
            <div class="card-heading">
              <div>
                <h3>Arsip Artikel</h3>
                <p>Artikel yang diarsipkan dapat dipulihkan oleh Admin.</p>
              </div>
            </div>
            <div id="archivedIntakeArticles">
              ${renderArchivedIntakeArticles_(archivedArticles)}
            </div>
          </div>
        ` : ''}
      `;

      articleIntakeEditMode = false;

      setInputValue_(
  'intakeRecommendation',
  'SUBMISSION'
);
      setInputValue_('intakeArticleScheme', 'REGULAR');

      const intakeUser = internalAuthState_.user || {};
      const canCreateIntake = intakeUser.isAdmin || intakeUser.isJournalManager ||
        intakeUser.isJournalEditor || ['OPERATOR', 'EDITOR'].indexOf(String(intakeUser.role || '').toUpperCase()) !== -1;
      if (!canCreateIntake) {
        document.querySelectorAll('#articleIntakeForm input, #articleIntakeForm textarea, #articleIntakeForm select')
          .forEach(function (field) {
            if (field.id !== 'intakeArticleId') field.disabled = true;
          });
        const saveButton = document.getElementById('saveIntakeButton');
        if (saveButton) {
          saveButton.disabled = true;
          saveButton.textContent = 'Pilih Artikel untuk Dilihat';
        }
      }

    } catch (error) {
      container.innerHTML = `
        <div class="content-card">
          <p class="empty-state">
            Gagal memuat Form Artikel Masuk.
          </p>
        </div>
      `;

      showToast(
        error && error.message
          ? error.message
          : 'Gagal memuat Form Artikel Masuk.',
        'error'
      );
    }
  }

  function renderArchivedIntakeArticles_(articles) {
    if (!articles.length) {
      return '<p class="empty-state">Belum ada artikel yang diarsipkan.</p>';
    }
    const rows = articles.map(function (article) {
      return `
        <tr>
          <td><strong>${escapeHtml(article.articleId)}</strong></td>
          <td style="white-space:normal; min-width:280px;">${escapeHtml(article.title)}</td>
          <td>${escapeHtml(
            article.archiveMode === 'ADMINISTRATIVE'
              ? 'Arsip Administratif'
              : 'Arsip Operasional'
          )}</td>
          <td>${escapeHtml(article.reason)}</td>
          <td>${escapeHtml(article.archivedOnDate)}</td>
          <td style="white-space:normal;">${escapeHtml((article.sourceSheets || []).join(', '))}</td>
          <td>
            <button
              type="button"
              class="secondary-button"
              data-archive-id="${escapeHtml(article.archiveId)}"
              data-article-id="${escapeHtml(article.articleId)}"
              onclick="restoreArchivedArticle_(this.dataset.archiveId, this.dataset.articleId)">
              Pulihkan
            </button>
          </td>
        </tr>
      `;
    }).join('');
    return `
      <div class="table-wrapper sticky-id-table-wrapper">
        <table class="data-table sticky-article-id-first">
          <thead>
            <tr>
              <th>Article ID</th>
              <th>Title</th>
              <th>Jenis Arsip</th>
              <th>Alasan</th>
              <th>Diarsipkan</th>
              <th>Bagian Tersimpan</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function renderRecentIntakeArticles(articles) {
    if (!articles.length) {
      return `
        <p class="empty-state">
          Belum ada artikel yang dimasukkan.
        </p>
      `;
    }

    const rows = articles.map(function (article) {
      return `
        <tr>
          <td>
            <strong>${escapeHtml(article.articleId)}</strong>
          </td>
          <td style="white-space:normal; min-width:300px;">
            ${escapeHtml(article.title)}
          </td>
          <td style="white-space:normal; min-width:220px; max-width:260px;">
            ${escapeHtml(article.authors)}
          </td>
          <td>${escapeHtml(article.receivedOnDate)}</td>
          <td>${escapeHtml(article.recommendation)}</td>
          <td>
            <button
              type="button"
              class="secondary-button"
              data-article-id="${escapeHtml(article.articleId)}"
              onclick="loadArticleIntake(this.dataset.articleId)">
              Buka
            </button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="table-wrapper sticky-id-table-wrapper">
        <table class="data-table sticky-article-id-first">
          <thead>
            <tr>
              <th>Article ID</th>
              <th>Title</th>
              <th>Authors</th>
              <th>Received on Date</th>
              <th>Recommendation</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  async function refreshArticleIntakeList_() {
    const host = document.getElementById('recentIntakeArticles');
    const pager = document.getElementById('intakeListPager');
    if (!host || !pager) return;

    showLoading('Memuat halaman Artikel Masuk...');
    try {
      const result = await callServer(
        'getArticleIntakePageData',
        articleIntakeListState_
      );
      const pagination = normalizeArticleListPagination_(result.pagination);
      articleIntakeListState_.page = pagination.page;
      articleIntakeListState_.query = pagination.query;
      host.innerHTML = renderRecentIntakeArticles(result.articles || []);
      pager.innerHTML = renderArticleListPager_(
        'changeArticleIntakeListPage_',
        pagination
      );
      scheduleManagedTableSizing_();
    } catch (error) {
      showToast(
        error && error.message ? error.message : 'Daftar Artikel Masuk gagal dimuat.',
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  async function changeArticleIntakeListPage_(page) {
    articleIntakeListState_.page = Math.max(1, Number(page) || 1);
    await refreshArticleIntakeList_();
  }

  async function searchArticleIntakeList_() {
    articleIntakeListState_.query = getInputValue_('intakeListSearch');
    articleIntakeListState_.page = 1;
    await refreshArticleIntakeList_();
  }

  async function clearArticleIntakeListSearch_() {
    setInputValue_('intakeListSearch', '');
    articleIntakeListState_.query = '';
    articleIntakeListState_.page = 1;
    await refreshArticleIntakeList_();
  }

  function parseAuthorAffiliationPreview_() {
    const split = function (value) {
      return String(value || '').split(';').map(function (item) {
        return item.trim().replace(/\s+/g, ' ');
      });
    };
    const authors = split(getInputValue_('intakeAuthors'));
    const affiliations = split(getInputValue_('intakeAffiliation'));
    const countryText = getInputValue_('intakeCountry');
    const countries = split(countryText);
    const errors = [];
    if (authors.length > 7) errors.push('Jumlah Author maksimal 7 orang.');
    if (authors.length !== affiliations.length) {
      errors.push('Jumlah Author harus sama dengan jumlah Affiliation.');
    }
    if (authors.some(function (item) { return !item; }) ||
        affiliations.some(function (item) { return !item; })) {
      errors.push('Tidak boleh ada data kosong di antara tanda titik koma (;).');
    }
    if (countryText && countries.length > 1 && countries.length !== authors.length) {
      errors.push('Jika Country berisi beberapa negara, jumlahnya harus sama dengan jumlah Author sesuai urutan; lengkapi Country yang belum ditulis.');
    }
    if (countryText && countries.some(function (item) { return !item; })) {
      errors.push('Country tidak boleh kosong di antara tanda titik koma (;).');
    }
    const seen = {};
    const pairs = [];
    for (let index = 0; index < Math.min(authors.length, affiliations.length, 7); index += 1) {
      if (!authors[index] || !affiliations[index]) continue;
      const key = (authors[index] + '||' + affiliations[index]).toUpperCase();
      if (seen[key]) errors.push('Pasangan Author dan Affiliation yang sama tidak boleh diulang.');
      seen[key] = true;
      pairs.push({author: authors[index], affiliation: affiliations[index],
        country: countries.length === 1 && countries[0] ? countries[0] :
          countries.length === authors.length ? countries[index] : '',
        position: index + 1});
    }
    return {authors: authors, affiliations: affiliations, countries: countries, pairs: pairs,
      errors: Array.from(new Set(errors))};
  }

  function updateAuthorAffiliationPreview_() {
    const host = document.getElementById('authorAffiliationPreview');
    if (!host) return;
    const parsed = parseAuthorAffiliationPreview_();
    if (!getInputValue_('intakeAuthors') && !getInputValue_('intakeAffiliation')) {
      host.innerHTML = '';
      return;
    }
    const rows = parsed.pairs.map(function (pair) {
      return '<li><strong>Author ' + pair.position + ':</strong> ' +
        escapeHtml(pair.author) + ' — ' + escapeHtml(pair.affiliation) +
        (pair.country ? ' — ' + escapeHtml(pair.country) : '') + '</li>';
    }).join('');
    host.innerHTML = `
      <div class="author-preview-card ${parsed.errors.length ? 'has-error' : ''}">
        <strong>Pratinjau Pasangan Author–Affiliation–Country</strong>
        ${rows ? '<ol>' + rows + '</ol>' : ''}
        ${parsed.errors.map(function (error) {
          return '<p class="author-preview-error">' + escapeHtml(error) + '</p>';
        }).join('')}
      </div>`;
  }

  async function submitArticleIntake(event) {
    event.preventDefault();

    const form = document.getElementById('articleIntakeForm');

    if (!form.reportValidity()) {
      return;
    }

    const authorPreview = parseAuthorAffiliationPreview_();
    if (authorPreview.errors.length) {
      updateAuthorAffiliationPreview_();
      showToast(authorPreview.errors[0], 'error');
      return;
    }

    const payload = {
      articleId: getInputValue_('intakeArticleId'),
      title: getInputValue_('intakeTitle'),
      authors: getInputValue_('intakeAuthors'),
      affiliation: getInputValue_('intakeAffiliation'),
      country: getInputValue_('intakeCountry'),
      correspondenceEmail: getInputValue_('intakeEmail'),
      receivedOnDate: getInputValue_('intakeReceivedDate'),
      generalNotes: getInputValue_('intakeGeneralNotes'),
      articleScheme: getInputValue_('intakeArticleScheme'),
      articleSchemeNotes: getInputValue_('intakeArticleSchemeNotes'),
      focusScope: getCheckedArticleOptions_('intakeFocusScopeOption'),
      subjectArea: getCheckedArticleOptions_('intakeSubjectAreaOption'),
      discipline: getInputValue_('intakeDiscipline'),
      turnitinScore: getInputValue_('intakeTurnitin'),
      recommendation: getInputValue_('intakeRecommendation'),
      isUpdate: articleIntakeEditMode
    };

    showLoading(
      articleIntakeEditMode
        ? 'Memperbarui data artikel...'
        : 'Menyimpan artikel baru...'
    );

    try {
      const result = await callServer(
        'saveArticleIntake',
        payload
      );

      showToast(result.message, 'success');

      if (result.duplicateAuthorMatches && result.duplicateAuthorMatches.length) {
        const firstMatch = result.duplicateAuthorMatches[0];
        showToast(
          (firstMatch.possibleDuplicateArticle
            ? 'POTENSI ARTIKEL GANDA: ' : 'AUTHOR BERULANG: ') +
          firstMatch.author + ' — ' + firstMatch.affiliation +
          ' juga ditemukan pada ' + firstMatch.articleId + ' (' + firstMatch.title + ').',
          'warning'
        );
      }

      await renderArticleIntakePage();

      pageRefreshNeeded_.dashboard = true;
      pageRefreshNeeded_.editorProcess = true;
      pageRefreshNeeded_.articleAccepted = true;
      pageRefreshNeeded_.editionMapping = true;
      financeManagementState_.honorariumLoaded = false;
    } catch (error) {
      showToast(
        error && error.message
          ? error.message
          : 'Data artikel gagal disimpan.',
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  async function findArticleIntake() {
    const articleId = getInputValue_('intakeArticleId');

    if (!articleId) {
      showToast('Masukkan Article ID terlebih dahulu.', 'error');
      document.getElementById('intakeArticleId').focus();
      return;
    }

    await loadArticleIntake(articleId);
  }

  async function loadArticleIntake(articleId) {
    showLoading('Mengambil data artikel...');

    try {
      const result = await callServer(
        'getArticleIntakeById',
        articleId
      );

      const article = result.article;

      setInputValue_('intakeArticleId', article.articleId);
      setInputValue_('intakeTitle', article.title);
      setInputValue_('intakeAuthors', article.authors);
      setInputValue_('intakeAffiliation', article.affiliation);
      setInputValue_('intakeCountry', article.country);
      articleIntakeOriginalAuthors_ = String(article.authors || '').trim();
      articleIntakeOriginalCountry_ = String(article.country || '').trim();
      setInputValue_(
        'intakeEmail',
        article.correspondenceEmail
      );
      setInputValue_(
        'intakeReceivedDate',
        article.receivedOnDate
      );
      setInputValue_(
        'intakeGeneralNotes',
        article.generalNotes
      );
      setInputValue_(
        'intakeArticleScheme',
        article.articleScheme || 'REGULAR'
      );
      setInputValue_(
        'intakeArticleSchemeNotes',
        article.articleSchemeNotes
      );
      setCheckedArticleOptions_('intakeFocusScopeOption', article.focusScope);
      setCheckedArticleOptions_('intakeSubjectAreaOption', article.subjectArea);
      setInputValue_(
        'intakeDiscipline',
        article.discipline
      );
      setInputValue_(
        'intakeTurnitin',
        article.turnitinScore
      );
      setInputValue_(
        'intakeRecommendation',
        article.recommendation
      );

articleIntakePersistedRecommendation =
  String(article.recommendation || '')
    .trim()
    .toUpperCase();

articleIntakePersistedProgressStatus =
  String(article.progressStatus || '')
    .trim()
    .toUpperCase();

articleIntakePersistedFinalStatus =
  String(article.finalStatus || '')
    .trim()
    .toUpperCase();

articleIntakePersistedClosureStatus =
  String(
    article.articleClosureStatus || 'ACTIVE'
  )
    .trim()
    .toUpperCase();

      articleIntakeEditMode = true;
      articleIntakeRecordAccess_ = result.access || {canEdit: false};
      updateAuthorAffiliationPreview_();

      document.getElementById('intakeArticleId').readOnly = true;
      document.getElementById('saveIntakeButton').textContent =
        'Perbarui Artikel';
      
      updateArticleIntakePublishedLock_();

      if (!articleIntakeRecordAccess_.canEdit) {
        showToast(articleIntakeRecordAccess_.readOnlyMessage ||
          'Anda hanya memiliki akses untuk melihat artikel ini.', 'info');
      }

      if (internalAuthState_.user && internalAuthState_.user.isAdmin) {
        await loadArticleRemovalPreview_(article.articleId);
      }

      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });

      showToast('Data artikel berhasil ditampilkan.', 'success');
    } catch (error) {
      showToast(
        error && error.message
          ? error.message
          : 'Data artikel tidak ditemukan.',
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  async function loadArticleRemovalPreview_(articleId) {
    const panel = document.getElementById('articleRemovalPanel');
    const previewContainer = document.getElementById('articleRemovalPreview');
    if (!panel || !previewContainer) return;
    panel.classList.remove('hidden');
    previewContainer.innerHTML = '<p class="empty-state">Memeriksa data terkait...</p>';
    try {
      const preview = await callServer('getArticleRemovalPreview', articleId);
      articleRemovalPreview_ = preview;
      const protectedMessage = preview.alreadyAdministrativelyArchived
        ? `
          <div class="article-removal-warning">
            <strong>Artikel sudah berada dalam Arsip Administratif.</strong>
            <span>Pulihkan melalui daftar Arsip Artikel jika ingin mengaktifkannya kembali.</span>
          </div>
        `
        : preview.protected
        ? `
          <div class="article-removal-warning">
            <strong>Artikel dilindungi dan hanya dapat menggunakan Arsip Administratif.</strong>
            <span>${escapeHtml((preview.protectionReasons || []).join('; '))}. Data keuangan dan publikasi tetap disimpan.</span>
          </div>
        `
        : `
          <div class="article-removal-safe">
            Artikel dapat diarsipkan atau dihapus setelah konfirmasi Admin.
          </div>
        `;
      previewContainer.innerHTML = `
        <div class="article-removal-summary">
          <div><span>Article ID</span><strong>${escapeHtml(preview.articleId)}</strong></div>
          <div><span>Recommendation</span><strong>${escapeHtml(preview.recommendation || '-')}</strong></div>
          <div><span>Progress Status</span><strong>${escapeHtml(preview.progressStatus || '-')}</strong></div>
          <div><span>Final Status</span><strong>${escapeHtml(preview.finalStatus || '-')}</strong></div>
        </div>
        <p class="article-removal-locations">
          Data terkait: ${escapeHtml((preview.affectedSheets || []).join(', '))}
        </p>
        ${protectedMessage}
      `;
      const archiveButton = document.getElementById('archiveArticleButton');
      const deleteButton = document.getElementById('deleteArticleButton');
      if (archiveButton) {
        archiveButton.disabled = preview.canArchive === false;
        archiveButton.textContent = preview.archiveMode === 'ADMINISTRATIVE'
          ? 'Arsipkan Secara Administratif'
          : 'Arsipkan Artikel';
      }
      if (deleteButton) {
        deleteButton.disabled = preview.canDeletePermanently === false;
      }
    } catch (error) {
      articleRemovalPreview_ = null;
      previewContainer.innerHTML = `
        <div class="article-removal-warning">
          ${escapeHtml(settingsErrorMessage_(error))}
        </div>
      `;
      const archiveButton = document.getElementById('archiveArticleButton');
      const deleteButton = document.getElementById('deleteArticleButton');
      if (archiveButton) archiveButton.disabled = true;
      if (deleteButton) deleteButton.disabled = true;
    }
  }

  async function submitArticleRemoval_(actionType) {
    if (!(internalAuthState_.user && internalAuthState_.user.isAdmin)) {
      showToast('Fitur ini hanya dapat digunakan oleh Admin.', 'error');
      return;
    }
    if (!articleRemovalPreview_) {
      showToast('Artikel belum siap untuk tindakan ini.', 'error');
      return;
    }
    const reason = getInputValue_('articleRemovalReason');
    const confirmationArticleId = getInputValue_('articleRemovalConfirmation');
    const notes = getInputValue_('articleRemovalNotes');
    if (!reason) {
      showToast('Pilih alasan terlebih dahulu.', 'error');
      return;
    }
    if (reason === 'OTHER' && !notes) {
      showToast('Additional Notes wajib diisi untuk alasan lainnya.', 'error');
      return;
    }
    if (
      confirmationArticleId.toLowerCase() !==
      String(articleRemovalPreview_.articleId || '').toLowerCase()
    ) {
      showToast('Konfirmasi Article ID tidak sesuai.', 'error');
      return;
    }
    const permanentDelete = actionType === 'DELETE';
    if (permanentDelete && articleRemovalPreview_.canDeletePermanently === false) {
      showToast('Artikel terlindungi tidak dapat dihapus permanen. Gunakan Arsip Administratif.', 'error');
      return;
    }
    const confirmationMessage = permanentDelete
      ? 'Hapus permanen Article ID ' + articleRemovalPreview_.articleId +
        ' dari seluruh bagian operasional? Tindakan ini tidak dapat dipulihkan.'
      : articleRemovalPreview_.archiveMode === 'ADMINISTRATIVE'
        ? 'Arsipkan secara administratif Article ID ' + articleRemovalPreview_.articleId +
          '? Data keuangan dan publikasi tetap dipertahankan.'
        : 'Arsipkan Article ID ' + articleRemovalPreview_.articleId +
          ' dari seluruh bagian operasional? Artikel dapat dipulihkan kembali.';
    if (!await showApplicationConfirmation_({title: 'PERINGATAN!',
      message: confirmationMessage, confirmLabel: 'Ya, Lanjutkan', cancelLabel: 'Batal'})) return;

    showLoading(permanentDelete ? 'Menghapus artikel...' : 'Mengarsipkan artikel...');
    try {
      const payload = {
        articleId: articleRemovalPreview_.articleId,
        reason: reason,
        notes: notes,
        confirmationArticleId: confirmationArticleId
      };
      const result = await callServer(
        permanentDelete ? 'deleteArticlePermanently' : 'archiveArticle',
        payload
      );
      showToast(result.message, 'success');
      articleRemovalPreview_ = null;
      await renderArticleIntakePage();
      pageRefreshNeeded_.dashboard = true;
      pageRefreshNeeded_.editorProcess = true;
      pageRefreshNeeded_.articleAccepted = true;
      pageRefreshNeeded_.editionMapping = true;
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

  async function restoreArchivedArticle_(archiveId, articleId) {
    if (!(internalAuthState_.user && internalAuthState_.user.isAdmin)) {
      showToast('Fitur ini hanya dapat digunakan oleh Admin.', 'error');
      return;
    }
    if (!await showApplicationConfirmation_({title: 'PERINGATAN!',
      message: 'Pulihkan Article ID ' + articleId + ' ke seluruh bagian asal?',
      confirmLabel: 'Ya, Pulihkan', cancelLabel: 'Batal'})) {
      return;
    }
    showLoading('Memulihkan artikel...');
    try {
      const result = await callServer('restoreArchivedArticle', archiveId);
      showToast(result.message, 'success');
      await renderArticleIntakePage();
      pageRefreshNeeded_.dashboard = true;
      pageRefreshNeeded_.editorProcess = true;
      pageRefreshNeeded_.articleAccepted = true;
      pageRefreshNeeded_.editionMapping = true;
    } catch (error) {
      showToast(settingsErrorMessage_(error), 'error');
    } finally {
      hideLoading();
    }
  }

function updateArticleIntakePublishedLock_() {
  const recommendation =
    String(
      articleIntakePersistedRecommendation || ''
    )
      .trim()
      .toUpperCase();

  const progressStatus =
    String(
      articleIntakePersistedProgressStatus || ''
    )
      .trim()
      .toUpperCase();

  const finalStatus =
    String(
      articleIntakePersistedFinalStatus || ''
    )
      .trim()
      .toUpperCase();

  const closureStatus =
    String(
      articleIntakePersistedClosureStatus ||
      'ACTIVE'
    )
      .trim()
      .toUpperCase();

  const rejected =
    articleIntakeEditMode &&
    recommendation === 'REJECTED';

  const declineRejected =
    articleIntakeEditMode &&
    (
      progressStatus === 'DECLINE-REJECTED' ||
      progressStatus === 'DECLINED-REJECTED'
    );

  const published =
    articleIntakeEditMode &&
    finalStatus === 'PUBLISH';

  const articleClosed =
    articleIntakeEditMode &&
    (
      closureStatus === 'WITHDRAWN' ||
      closureStatus === 'CANCELLED'
    );

  const recordLocked =
    rejected ||
    declineRejected ||
    published ||
    articleClosed ||
    (articleIntakeEditMode && articleIntakeRecordAccess_ &&
      !articleIntakeRecordAccess_.canEdit);

  const metadataOnly =
    articleIntakeEditMode &&
    !recordLocked &&
    (
      progressStatus === 'ACCEPTED' ||
      finalStatus === 'ACCEPTED' ||
      finalStatus === 'IN PRESS'
    );

  const metadataFieldIds = [
    'intakeTitle',
    'intakeAuthors',
    'intakeAffiliation',
    'intakeArticleScheme',
    'intakeArticleSchemeNotes',
    'intakeDiscipline'
  ];
  if (internalAuthState_.user && internalAuthState_.user.isAdmin) {
    metadataFieldIds.push('intakeCountry');
  }

  const allEditableFieldIds = [
    'intakeTitle',
    'intakeAuthors',
    'intakeAffiliation',
    'intakeCountry',
    'intakeEmail',
    'intakeReceivedDate',
    'intakeGeneralNotes',
    'intakeArticleScheme',
    'intakeArticleSchemeNotes',
    'intakeDiscipline',
    'intakeTurnitin',
    'intakeRecommendation'
  ];

  allEditableFieldIds.forEach(
    function (fieldId) {
      const field =
        document.getElementById(fieldId);

      if (!field) {
        return;
      }

      const blockedByMetadataRule =
        metadataOnly &&
        metadataFieldIds.indexOf(fieldId) === -1;

      field.disabled =
        recordLocked ||
        blockedByMetadataRule;
    }
  );

  document.querySelectorAll(
    'input[name="intakeFocusScopeOption"], input[name="intakeSubjectAreaOption"]'
  ).forEach(function (checkbox) {
    checkbox.disabled = recordLocked;
  });

  const saveButton =
    document.getElementById(
      'saveIntakeButton'
    );

  if (!saveButton) {
    return;
  }

  saveButton.disabled = recordLocked;

  if (articleIntakeEditMode && articleIntakeRecordAccess_ &&
      !articleIntakeRecordAccess_.canEdit) {
    saveButton.textContent = 'Hanya Lihat';
  } else if (published) {
    saveButton.textContent =
      'Article Published';
  } else if (rejected) {
    saveButton.textContent =
      'Article Rejected';
  } else if (declineRejected) {
    saveButton.textContent =
      'Article Decline-Rejected';
  } else if (articleClosed) {
    saveButton.textContent =
      'Article Closed';
  } else if (metadataOnly) {
    saveButton.textContent =
      'Perbarui Metadata Artikel';
  } else if (articleIntakeEditMode) {
    saveButton.textContent =
      'Perbarui Artikel';
  } else {
    saveButton.textContent =
      'Simpan Artikel';
  }
}

  function resetArticleIntakeForm() {
    const form = document.getElementById('articleIntakeForm');

    if (!form) {
      return;
    }

    form.reset();
    updateAuthorAffiliationPreview_();
    articleIntakeEditMode = false;

    setInputValue_(
     'intakeRecommendation',
     'SUBMISSION'
    );
    setInputValue_('intakeArticleScheme', 'REGULAR');

    articleIntakePersistedRecommendation = '';
    articleIntakePersistedProgressStatus = '';
    articleIntakePersistedFinalStatus = '';
    articleIntakePersistedClosureStatus = 'ACTIVE';
    articleIntakeRecordAccess_ = null;
    articleRemovalPreview_ = null;

    const removalPanel = document.getElementById('articleRemovalPanel');
    if (removalPanel) removalPanel.classList.add('hidden');

    const articleIdInput =
      document.getElementById('intakeArticleId');

    articleIdInput.readOnly = false;
    articleIdInput.focus();

    document.getElementById('saveIntakeButton').textContent =
      'Simpan Artikel';

    updateArticleIntakePublishedLock_();
  }

  function getInputValue_(elementId) {
    const element = document.getElementById(elementId);
    return element ? element.value.trim() : '';
  }

  function setInputValue_(elementId, value) {
    const element = document.getElementById(elementId);

    if (element) {
      element.value = value == null ? '' : value;

      if (
        element.matches(
          'textarea.metadata-textarea'
        )
      ) {
        resizeMetadataTextarea_(element);
      }
    }
  }

  function updateReviewerCvOpenLink_() {
    const input = document.getElementById('reviewerMasterCvUrl');
    const link = document.getElementById('reviewerMasterCvOpenLink');
    if (!input || !link) return;
    const url = String(input.value || '').trim();
    const valid = /^https?:\/\/[^\s]+$/i.test(url);
    link.href = valid ? url : '#';
    link.classList.toggle('hidden', !valid);
  }

  function updateReviewerProtectedFields_() {
    const approvalStatus = getInputValue_('reviewerMasterApprovalStatus')
      .toUpperCase();
    const activeStatus = getInputValue_('reviewerMasterActiveStatus')
      .toUpperCase();
    const isExistingReviewer = Boolean(
      getInputValue_('reviewerMasterRowNumber')
    );
    const mustLock = isExistingReviewer &&
      approvalStatus === 'APPROVED' &&
      activeStatus === 'ACTIVE';
    const protectedFieldIds = [
      'reviewerMasterOrcid',
      'reviewerMasterScopusId',
      'reviewerMasterWosResearcherId',
      'reviewerMasterSintaId',
      'reviewerMasterGoogleScholarUrl',
      'reviewerMasterRgProfileUrl',
      'reviewerMasterNotes'
    ];

    protectedFieldIds.forEach(function (fieldId) {
      const field = document.getElementById(fieldId);
      if (!field) return;
      field.readOnly = mustLock;
      field.classList.toggle('reviewer-protected-field', mustLock);
      field.setAttribute('aria-readonly', mustLock ? 'true' : 'false');
    });

    const cvField = document.getElementById('reviewerMasterCvUrl');
    if (cvField) {
      cvField.readOnly = true;
      cvField.classList.add('reviewer-protected-field');
      cvField.setAttribute('aria-readonly', 'true');
    }
  }

  function resizeMetadataTextarea_(element) {
    if (!element) {
      return;
    }

    requestAnimationFrame(function () {
      element.style.height = 'auto';

      element.style.height =
        Math.max(
          element.scrollHeight,
          72
        ) + 'px';
    });
  }

  function resizeVisibleMetadataTextareas_() {
    requestAnimationFrame(function () {
      document
        .querySelectorAll(
          '.page.active ' +
          'textarea.metadata-textarea'
        )
        .forEach(
          resizeMetadataTextarea_
        );
    });
  }
    let editorProcessArticleLoaded = false;
  let editorProcessExists = false;
  let editorPersistedProgressStatus_ = '';
  let editorProcessRecordAccess_ = null;
  let editorProcessListState_ = {page: 1, query: ''};

  function handleEditorSectionSelection_() {
    const selected = getInputValue_('editorSectionEditor');
    const articleIdField = document.getElementById('editorArticleId');
    const showButton = document.querySelector('#editorProcessForm .article-id-show-button');
    if (articleIdField && !editorProcessArticleLoaded) {
      articleIdField.disabled = !selected;
      articleIdField.placeholder = selected
        ? 'Masukkan Article ID' : 'Pilih Section Editor terlebih dahulu';
    }
    if (showButton && !editorProcessArticleLoaded) showButton.disabled = !selected;
  }

  function applyEditorProcessRecordAccess_(access) {
    editorProcessRecordAccess_ = access || {};
    const canEditAll = Boolean(editorProcessRecordAccess_.canEditAll);
    const canChangeSection = Boolean(editorProcessRecordAccess_.canChangeSectionEditor);
    const canClaimUnassigned = Boolean(editorProcessRecordAccess_.canClaimUnassigned);
    const coreFields = [
      'editorProgressStatus', 'editorReviewer1', 'editorReviewer1CompleteDate',
      'editorReviewer1Cancelled', 'editorReviewer1HonorariumType',
      'editorReviewer2', 'editorReviewer2CompleteDate',
      'editorReviewer2Cancelled', 'editorReviewer2HonorariumType'
    ];
    coreFields.forEach(function (id) {
      const field = document.getElementById(id);
      if (field && field.dataset.publishLocked !== 'true') field.disabled = !canEditAll;
    });
    const sectionField = document.getElementById('editorSectionEditor');
    if (sectionField && sectionField.dataset.publishLocked !== 'true') {
      sectionField.disabled = !canChangeSection;
      if (canClaimUnassigned && !editorProcessRecordAccess_.assignedSectionEditor) {
        setEditorSelectValue_('editorSectionEditor', editorProcessRecordAccess_.editorName);
        sectionField.disabled = true;
      }
    }
    const notice = document.getElementById('editorProcessAccessNotice');
    if (notice) {
      const message = editorProcessRecordAccess_.readOnlyMessage ||
        (!canEditAll && editorProcessRecordAccess_.canEditAny
          ? 'Anda hanya dapat memilih nama Anda sendiri pada kolom peran operasional.' : '');
      notice.textContent = message ? '🔒 ' + message : '';
      notice.classList.toggle('hidden', !message);
    }
    if (!canEditAll) {
      [
        ['editorCopyeditor', 'copyeditor'],
        ['editorLayoutEditor', 'layoutEditor'],
        ['editorMetadataEditor', 'metadataEditor']
      ].forEach(function (item) {
        const field = document.getElementById(item[0]);
        if (!field) return;
        const mayEditThisRole = (editorProcessRecordAccess_.selfEditableFields || [])
          .indexOf(item[1]) !== -1;
        Array.from(field.options || []).forEach(function (option) {
          const value = String(option.value || '').trim();
          const isOwn = value && value.toLowerCase() ===
            String(editorProcessRecordAccess_.editorName || '').trim().toLowerCase();
          const isCurrent = value === String(field.value || '').trim();
          option.disabled = Boolean(value) && (!mayEditThisRole || (!isOwn && !isCurrent));
        });
      });
    }
    updateProductionEditorAvailability();
    const saveButton = document.getElementById('saveEditorProcessButton');
    if (saveButton && getInputValue_('editorFinalStatus').toUpperCase() !== 'PUBLISH') {
      saveButton.disabled = !editorProcessRecordAccess_.canEditAny;
    }
  }

  async function renderEditorProcessPage() {
    const container =
      document.getElementById('editorProcessContent');

    container.innerHTML = `
      <div class="content-card">
        <p class="empty-state">
          Memuat Form Editor Process...
        </p>
      </div>
    `;

    try {
      const result = await callServer(
        'getEditorProcessPageData',
        editorProcessListState_
      );

      const editorPagination = normalizeArticleListPagination_(result.pagination);
      editorProcessListState_.page = editorPagination.page;
      editorProcessListState_.query = editorPagination.query;

      const statusOptions = (
        result.progressStatuses || []
      ).map(function (status) {
        const automaticStatus =
          ['PUBLISH', 'IN PRESS'].indexOf(
            String(status || '').trim().toUpperCase()
          ) !== -1;

        return `
          <option
            value="${escapeHtml(status)}"
            ${automaticStatus ? 'disabled' : ''}
            ${automaticStatus
              ? 'title="Status otomatis mengikuti Final Article Status"'
              : ''}>
            ${escapeHtml(status)}
          </option>
        `;
      }).join('');

      const reviewerOptions =
        result.reviewers || [];

      const editorOptions =
        result.editors || [];

      const editorPageAccess = result.access || {};

      const reviewerDatalistOptions =
        reviewerOptions
          .map(function (reviewer) {
            return `
              <option
                value="${escapeHtml(
                  reviewer.name || ''
                )}"
                label="${escapeHtml(
                  reviewer.id || ''
                )}">
              </option>
            `;
          })
          .join('');

      const editorDatalistOptions =
        function (role) {
          const normalizedRole =
            String(role || '')
              .trim()
              .toLowerCase();

          return editorOptions
            .filter(function (editor) {
              return (editor.roles || [])
                .some(function (
                  editorRole
                ) {
                  return (
                    String(editorRole || '')
                      .trim()
                      .toLowerCase() ===
                    normalizedRole
                  );
                });
            })
            .map(function (editor) {
              return `
                <option
                  value="${escapeHtml(
                    editor.name || ''
                  )}"
                  label="${escapeHtml(
                    editor.id || ''
                  )}">
                </option>
              `;
            })
            .join('');
        };

      const editorSelectOptions = function (role) {
        const normalizedRole = String(role || '').trim().toLowerCase();
        return editorOptions.filter(function (editor) {
          return (editor.roles || []).some(function (editorRole) {
            return String(editorRole || '').trim().toLowerCase() === normalizedRole;
          });
        }).map(function (editor) {
          return '<option value="' + escapeHtml(editor.name || '') + '">' +
            escapeHtml((editor.name || '') + (editor.id ? ' — ' + editor.id : '')) +
            '</option>';
        }).join('');
      };

      container.innerHTML = `
        <div class="content-card">
          <div class="card-heading">
            <div>
              <h3>Article Editor Process</h3>
              <p>
                Masukkan Article ID, kemudian klik tombol Show Data.
              </p>
            </div>

            <button
              type="button"
              class="secondary-button"
              onclick="resetEditorProcessForm()">
              Proses Baru
            </button>
          </div>

          <form id="editorProcessForm"
                onsubmit="submitEditorProcess(event)"
                autocomplete="off">

            <datalist id="reviewerMasterOptions">
              ${reviewerDatalistOptions}
            </datalist>

            <datalist id="sectionEditorMasterOptions">
              ${editorDatalistOptions(
                'Section Editor'
              )}
            </datalist>

            <datalist id="copyeditorMasterOptions">
              ${editorDatalistOptions(
                'Copyeditor'
              )}
            </datalist>

            <datalist id="layoutEditorMasterOptions">
              ${editorDatalistOptions(
                'ProEd/Layout Editor'
              )}
            </datalist>

            <datalist id="metadataEditorMasterOptions">
              ${editorDatalistOptions(
                'Metadata Editor'
              )}
            </datalist>

            <div id="editorProcessAccessNotice" class="settings-readonly-notice hidden"></div>

            <div class="form-grid editor-process-top-grid">
              <div class="form-group">
                <label>Section Editor<span class="required">*</span></label>
                <select id="editorSectionEditor" class="form-control"
                  onchange="handleEditorSectionSelection_()" required>
                  <option value="">Pilih Section Editor</option>
                  ${editorSelectOptions('Section Editor')}
                </select>
              </div>

              <div class="form-group article-id-lookup-group">
                <label>
                  Article ID<span class="required">*</span>
                </label>

                <div class="article-id-lookup-row">
                  <input
                    type="text"
                    id="editorArticleId"
                    class="form-control article-id-input"
                    placeholder="Pilih Section Editor terlebih dahulu"
                    required disabled>

                  <button
                    type="button"
                    class="primary-button article-id-show-button"
                    onclick="inputEditorProcessArticle()" disabled>
                    Show Data
                  </button>
                </div>
              </div>

              <div class="form-group full-width">
                <label>Link Artikel di OJS</label>
                <a
                  id="editorOjsLink"
                  class="form-control readonly-link is-disabled"
                  aria-disabled="true"
                  target="_blank"
                  rel="noopener noreferrer">
                  Link otomatis tersedia setelah Article ID ditampilkan
                </a>
              </div>

              <div class="form-group full-width">
                <label>Title</label>
                <textarea
                  id="editorTitle"
                  class="form-control metadata-textarea"
                  readonly></textarea>
              </div>

              <div class="form-group">
                <label>Received on Date</label>
                <input
                  type="date"
                  id="editorReceivedDate"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group">
                <label>
                  Article Progress Status<span class="required">*</span>
                </label>

                <select
                  id="editorProgressStatus"
                  class="form-control"
                  onchange="handleEditorProgressChange()"
                  required>
                  <option value="">Pilih Progress Status</option>
                  ${statusOptions}
                </select>
              </div>

              <div class="form-group">
                <label>Status On Date</label>
                <input
                  type="text"
                  id="editorStatusOnDate"
                  class="form-control"
                  readonly>
                ${internalAuthState_.user && internalAuthState_.user.isAdmin ? `
                  <div class="accepted-date-editor">
                    <input type="datetime-local" id="editorAcceptedDateCorrection"
                      class="form-control" aria-label="Koreksi Status On Date khusus Accepted" disabled>
                    <button type="button" id="editorAcceptedDateSaveButton"
                      class="secondary-button" onclick="saveAcceptedDateCorrection_()" disabled>
                      Simpan Tanggal
                    </button>
                  </div>
                  <small class="field-help">Koreksi tanggal Accepted hanya dapat dilakukan oleh Admin.</small>
                ` : ''}
              </div>

              <div id="editorProgressCorrectionGroup" class="form-group full-width hidden">
                <label>Correction Reason<span class="required">*</span></label>
                <textarea id="editorProgressCorrectionReason" class="form-control" rows="3"
                  placeholder="Jelaskan alasan Admin mengembalikan status Accepted"></textarea>
                <small class="field-help">Wajib diisi dan dicatat pada Activity Log.</small>
              </div>

              <div class="form-group">
                <label>Article Scheme</label>
                <input
                  type="text"
                  id="editorArticleScheme"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group">
                <label>Reviewer 1</label>
                <input
                  type="text"
                  id="editorReviewer1"
                  class="form-control"
                  list="reviewerMasterOptions"
                  placeholder="Ketik untuk mencari Reviewer 1"
                  oninput="updateReviewerStatusPreview()">
              </div>

              <div class="form-group">
                <label>Reviewer 1 Status</label>
                <input
                  type="text"
                  id="editorReviewer1Status"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group">
                <label>Reviewer 1 Complete Date</label>
                <input
                  type="date"
                  id="editorReviewer1CompleteDate"
                  class="form-control"
                  onchange="updateReviewerStatusPreview()">
              </div>

              <div class="form-group">
                <label>Reviewer 1 Honorarium Type</label>
                <select id="editorReviewer1HonorariumType" class="form-control" disabled>
                  <option value="PENDING" selected>Pending</option>
                  <option value="WITH HONORARIUM">With Honorarium</option>
                  <option value="WITHOUT HONORARIUM">Without Honorarium</option>
                </select>
                <small class="field-help">Dapat ditentukan setelah Reviewer 1 berstatus Complete.</small>
              </div>

              <div class="form-group">
  <label>Reviewer 1 Assignment</label>

  <label style="display:flex; align-items:center; gap:9px; min-height:44px;">
    <input
      type="checkbox"
      id="editorReviewer1Cancelled"
      onchange="updateReviewerStatusPreview()">

    Cancel Reviewer 1
  </label>
</div>

              <div class="form-group">
                <label>Reviewer 2</label>
                <input
                  type="text"
                  id="editorReviewer2"
                  class="form-control"
                  list="reviewerMasterOptions"
                  placeholder="Ketik untuk mencari Reviewer 2"
                  oninput="updateReviewerStatusPreview()">
              </div>

              <div class="form-group">
                <label>Reviewer 2 Status</label>
                <input
                  type="text"
                  id="editorReviewer2Status"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group">
                <label>Reviewer 2 Complete Date</label>
                <input
                  type="date"
                  id="editorReviewer2CompleteDate"
                  class="form-control"
                  onchange="updateReviewerStatusPreview()">
              </div>

              <div class="form-group">
                <label>Reviewer 2 Honorarium Type</label>
                <select id="editorReviewer2HonorariumType" class="form-control" disabled>
                  <option value="PENDING" selected>Pending</option>
                  <option value="WITH HONORARIUM">With Honorarium</option>
                  <option value="WITHOUT HONORARIUM">Without Honorarium</option>
                </select>
                <small class="field-help">Dapat ditentukan setelah Reviewer 2 berstatus Complete.</small>
              </div>
            
            <div class="form-group">
  <label>Reviewer 2 Assignment</label>

  <label style="display:flex; align-items:center; gap:9px; min-height:44px;">
    <input
      type="checkbox"
      id="editorReviewer2Cancelled"
      onchange="updateReviewerStatusPreview()">

    Cancel Reviewer 2
  </label>
</div>

              <div class="form-group">
                <label>Reviewer Process Status</label>
                <input
                  type="text"
                  id="editorReviewerProcessStatus"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group">
                <label>Date of Complete Review</label>
                <input
                  type="date"
                  id="editorDateCompleteReview"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group moved-to-accepted-field">
                <label>Copyeditor</label>
                <select id="editorCopyeditor" class="form-control" disabled>
                  <option value="">Belum ditentukan</option>
                  ${editorSelectOptions('Copyeditor')}
                </select>
              </div>

              <div class="form-group moved-to-accepted-field">
                <label>ProEd/Layout Editor</label>
                <select id="editorLayoutEditor" class="form-control" disabled>
                  <option value="">Belum ditentukan</option>
                  ${editorSelectOptions('ProEd/Layout Editor')}
                </select>
              </div>

              <div class="form-group moved-to-accepted-field">
                <label>Metadata Editor</label>
                <select id="editorMetadataEditor" class="form-control" disabled>
                  <option value="">Belum ditentukan</option>
                  ${editorSelectOptions('Metadata Editor')}
                </select>
              </div>

              <div class="form-group">
                <label>Publication Plan</label>
                <input
                  type="text"
                  id="editorPublicationPlan"
                  class="form-control"
                  readonly>
              </div>

              <div class="form-group">
                <label>Final Article Status</label>
                <input
                  type="text"
                  id="editorFinalStatus"
                  class="form-control"
                  readonly>
              </div>
            </div>

            <div class="button-row">
              <button
                type="submit"
                id="saveEditorProcessButton"
                class="primary-button">
                Simpan Editor Process
              </button>

              <button
                type="button"
                class="secondary-button"
                onclick="resetEditorProcessForm()">
                Bersihkan Form
              </button>
            </div>
          </form>
        </div>

        <div class="content-card">
          <div class="card-heading">
            <div>
              <h3>Proses Editorial Terbaru</h3>
              <p>
                Menampilkan 20 proses aktif per halaman. Jumlah data tidak dibatasi.
              </p>
            </div>
          </div>

          <div class="article-list-toolbar">
            <div class="article-list-search">
              <input type="search" id="editorProcessListSearch" class="form-control"
                value="${escapeHtml(editorProcessListState_.query)}"
                placeholder="Cari Article ID, judul, editor, atau status"
                onkeydown="if(event.key === 'Enter'){event.preventDefault();searchEditorProcessList_();}">
              <button type="button" class="primary-button" onclick="searchEditorProcessList_()">Cari</button>
              <button type="button" class="secondary-button" onclick="clearEditorProcessListSearch_()">Bersihkan</button>
            </div>
            <div id="editorProcessListPager" class="article-list-pager">
              ${renderArticleListPager_('changeEditorProcessListPage_', editorPagination)}
            </div>
          </div>

          <div id="editorLatestRecordsHost">
            ${renderEditorProcessRecords(result.records || [])}
          </div>
        </div>
      `;

      editorProcessArticleLoaded = false;
      editorProcessExists = false;
      editorProcessRecordAccess_ = null;
      window.editorProcessPageAccess_ = editorPageAccess;
      if (editorPageAccess.isSectionEditor && editorPageAccess.editorName &&
          !editorPageAccess.canManageAll) {
        setInputValue_('editorSectionEditor', editorPageAccess.editorName);
        document.getElementById('editorSectionEditor').disabled = true;
      }
      handleEditorSectionSelection_();
    } catch (error) {
      container.innerHTML = `
        <div class="content-card">
          <p class="empty-state">
            Gagal memuat Form Editor Process.
          </p>
        </div>
      `;

      showToast(
        error && error.message
          ? error.message
          : 'Gagal memuat Editor Process.',
        'error'
      );
    }
  }

  function renderEditorProcessRecords(records) {
    if (!records.length) {
      return `
        <p class="empty-state">
          Belum ada artikel yang diproses.
        </p>
      `;
    }

    const rows = records.map(function (record) {
      return `
        <tr>
          <td><strong>${escapeHtml(record.articleId)}</strong></td>
          <td class="editor-latest-title">
            ${escapeHtml(record.title)}
          </td>
          <td>${escapeHtml(record.progressStatus)}</td>
          <td>${escapeHtml(record.statusOnDate)}</td>
          <td>${escapeHtml(record.reviewerProcessStatus)}</td>
          <td>${escapeHtml(record.sectionEditor)}</td>
          <td>${escapeHtml(record.finalStatus)}</td>
          <td>
            <a
              class="table-link"
              href="${escapeHtml(record.ojsLink)}"
              target="_blank"
              rel="noopener noreferrer">
              Buka OJS
            </a>
          </td>
          <td>
            <button
              type="button"
              class="secondary-button"
              data-article-id="${escapeHtml(record.articleId)}"
              onclick="loadEditorProcess(this.dataset.articleId)">
              Buka
            </button>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="table-wrapper sticky-id-table-wrapper">
        <table class="data-table sticky-article-id-first editor-latest-table">
          <thead>
            <tr>
              <th>Article ID</th>
              <th>Title</th>
              <th>Progress Status</th>
              <th>Status On Date</th>
              <th>Reviewer Status</th>
              <th>Section Editor</th>
              <th>Final Status</th>
              <th>Link Artikel di OJS</th>
              <th>Tindakan</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  async function refreshEditorProcessList_() {
    const host = document.getElementById('editorLatestRecordsHost');
    const pager = document.getElementById('editorProcessListPager');
    if (!host || !pager) return;

    showLoading('Memuat halaman Editor Process...');
    try {
      const result = await callServer(
        'getEditorProcessPageData',
        editorProcessListState_
      );
      const pagination = normalizeArticleListPagination_(result.pagination);
      editorProcessListState_.page = pagination.page;
      editorProcessListState_.query = pagination.query;
      host.innerHTML = renderEditorProcessRecords(result.records || []);
      pager.innerHTML = renderArticleListPager_(
        'changeEditorProcessListPage_',
        pagination
      );
      scheduleManagedTableSizing_();
    } catch (error) {
      showToast(
        error && error.message ? error.message : 'Daftar Editor Process gagal dimuat.',
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  async function changeEditorProcessListPage_(page) {
    editorProcessListState_.page = Math.max(1, Number(page) || 1);
    await refreshEditorProcessList_();
  }

  async function searchEditorProcessList_() {
    editorProcessListState_.query = getInputValue_('editorProcessListSearch');
    editorProcessListState_.page = 1;
    await refreshEditorProcessList_();
  }

  async function clearEditorProcessListSearch_() {
    setInputValue_('editorProcessListSearch', '');
    editorProcessListState_.query = '';
    editorProcessListState_.page = 1;
    await refreshEditorProcessList_();
  }

  async function inputEditorProcessArticle() {
    if (!getInputValue_('editorSectionEditor')) {
      showToast('Pilih Section Editor terlebih dahulu.', 'error');
      return;
    }
    const articleId = getInputValue_('editorArticleId');

    if (!articleId) {
      showToast('Masukkan Article ID terlebih dahulu.', 'error');
      return;
    }

    await loadEditorProcess(articleId);
  }

  function setEditorOjsLink_(url) {
    const link = document.getElementById(
      'editorOjsLink'
    );

    if (!link) {
      return;
    }

    const cleanUrl = String(url || '').trim();

    if (!cleanUrl) {
      link.removeAttribute('href');
      link.classList.add('is-disabled');
      link.setAttribute('aria-disabled', 'true');
      link.textContent =
        'Link otomatis tersedia setelah Article ID ditampilkan';
      return;
    }

    link.href = cleanUrl;
    link.classList.remove('is-disabled');
    link.setAttribute('aria-disabled', 'false');
    link.textContent = cleanUrl;
  }

  function setEditorSelectValue_(elementId, value) {
    const field = document.getElementById(elementId);
    const cleanValue = String(value || '').trim();
    if (!field) return;
    if (cleanValue && !Array.from(field.options || []).some(function (option) {
      return option.value === cleanValue;
    })) {
      const legacyOption = document.createElement('option');
      legacyOption.value = cleanValue;
      legacyOption.textContent = cleanValue + ' — Data Lama';
      legacyOption.dataset.legacy = 'true';
      field.appendChild(legacyOption);
    }
    field.value = cleanValue;
  }

  async function loadEditorProcess(articleId) {
    const selectedSectionEditorBeforeLoad =
      getInputValue_('editorSectionEditor');

    showLoading('Mengambil data Editor Process...');

    try {
      const result = await callServer(
        'getEditorProcessById',
        articleId
      );

      const data = result.editorProcess;

      setInputValue_('editorArticleId', data.articleId);
      setInputValue_('editorTitle', data.title);
      setInputValue_(
        'editorReceivedDate',
        data.receivedOnDate
      );
      setInputValue_(
        'editorProgressStatus',
        data.articleProgressStatus
      );
      editorPersistedProgressStatus_ = String(data.articleProgressStatus || '').trim().toUpperCase();
      setInputValue_(
        'editorStatusOnDate',
        data.statusOnDate
      );
      setInputValue_('editorAcceptedDateCorrection', data.acceptedStatusDateInput || '');
      setInputValue_('editorReviewer1', data.reviewer1);
      setInputValue_(
        'editorReviewer1Status',
        data.reviewer1Status
      );
      setInputValue_(
        'editorReviewer1CompleteDate',
        data.reviewer1CompleteDate
      );
      setInputValue_(
        'editorReviewer1HonorariumType',
        data.reviewer1HonorariumType || 'PENDING'
      );
      setInputValue_('editorReviewer2', data.reviewer2);
      setInputValue_(
        'editorReviewer2Status',
        data.reviewer2Status
      );
      setInputValue_(
        'editorReviewer2CompleteDate',
        data.reviewer2CompleteDate
      );
      setInputValue_(
        'editorReviewer2HonorariumType',
        data.reviewer2HonorariumType || 'PENDING'
      );
      document.getElementById(
  'editorReviewer1Cancelled'
).checked = data.reviewer1Status === 'Cancelled';

document.getElementById(
  'editorReviewer2Cancelled'
).checked = data.reviewer2Status === 'Cancelled';
      setInputValue_(
        'editorReviewerProcessStatus',
        data.reviewerProcessStatus
      );
      setInputValue_(
        'editorDateCompleteReview',
        data.dateOfCompleteReview
      );
      const resolvedSectionEditor =
        data.sectionEditor ||
        selectedSectionEditorBeforeLoad ||
        (result.access && result.access.canClaimUnassigned
          ? result.access.editorName
          : '');

      setEditorSelectValue_(
        'editorSectionEditor',
        resolvedSectionEditor
      );
      setEditorSelectValue_('editorCopyeditor', data.copyeditor);
      setEditorSelectValue_('editorLayoutEditor', data.layoutEditor);
      setEditorSelectValue_('editorMetadataEditor', data.metadataEditor);
      setInputValue_(
        'editorArticleScheme',
        data.articleScheme
      );
      setInputValue_(
        'editorPublicationPlan',
        data.publicationPlan
      );
      setInputValue_(
        'editorFinalStatus',
        data.finalArticleStatus
      );
      setEditorOjsLink_(data.ojsLink);

      editorProcessArticleLoaded = true;
      editorProcessExists = result.exists;
      editorProcessRecordAccess_ = result.access || {};

      document.getElementById('editorArticleId').readOnly = true;

      document.getElementById(
        'saveEditorProcessButton'
      ).textContent = result.exists
        ? 'Perbarui Editor Process'
        : 'Simpan Editor Process';

      updateReviewerStatusPreview();
      updateProductionEditorAvailability();
      updateEditorPublishedLock_();
      applyEditorProcessRecordAccess_(editorProcessRecordAccess_);
      updateEditorAutomaticProgressLock_();
      updateEditorProgressCorrectionAvailability_();
      updateAcceptedDateCorrectionAccess_();
      
      const editorForm =
  document.getElementById(
    'editorProcessForm'
  );

if (editorForm) {
  editorForm.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

      showToast(
        result.exists
          ? 'Data Editor Process berhasil ditampilkan.'
          : resolvedSectionEditor
            ? 'Data artikel berhasil ditampilkan. Section Editor telah ditetapkan.'
            : 'Data artikel berhasil ditampilkan. Silakan pilih Section Editor.',
        'success'
      );
    } catch (error) {
const cleanMessage =
  String(
    error && error.message
      ? error.message
      : error || ''
  )
    .replace(
      /^(?:Error|Exception):\s*/i,
      ''
    )
    .trim();

showToast(
  cleanMessage ||
    'Article ID tidak ditemukan.',
  'error'
);
    } finally {
      hideLoading();
    }
  }

  function updateReviewerStatusPreview() {
    const progressStatus =
      getInputValue_('editorProgressStatus');

    const reviewer1 =
      getInputValue_('editorReviewer1');

    const reviewer1Date =
      getInputValue_('editorReviewer1CompleteDate');

    const reviewer2 =
      getInputValue_('editorReviewer2');

    const reviewer2Date =
      getInputValue_('editorReviewer2CompleteDate');
const reviewer1Cancelled =
  document.getElementById(
    'editorReviewer1Cancelled'
  ).checked;

const reviewer2Cancelled =
  document.getElementById(
    'editorReviewer2Cancelled'
  ).checked;

const reviewer1DateField =
  document.getElementById(
    'editorReviewer1CompleteDate'
  );

const reviewer2DateField =
  document.getElementById(
    'editorReviewer2CompleteDate'
  );

reviewer1DateField.disabled = reviewer1Cancelled;
reviewer2DateField.disabled = reviewer2Cancelled;

if (reviewer1Cancelled) {
  reviewer1DateField.value = '';
}

if (reviewer2Cancelled) {
  reviewer2DateField.value = '';
}

const reviewer1Status = reviewer1
  ? reviewer1Cancelled
    ? 'Cancelled'
    : reviewer1Date
      ? 'Complete'
      : 'In Review'
  : '';

const reviewer2Status = reviewer2
  ? reviewer2Cancelled
    ? 'Cancelled'
    : reviewer2Date
      ? 'Complete'
      : 'In Review'
  : '';

    setInputValue_(
      'editorReviewer1Status',
      reviewer1Status
    );

    setInputValue_(
      'editorReviewer2Status',
      reviewer2Status
    );

const statuses = [
  reviewer1Status,
  reviewer2Status
].filter(function (status) {
  return status && status !== 'Cancelled';
});

    let overallStatus = '';
    let completeDate = '';

    if (
      statuses.length &&
      statuses.every(function (status) {
        return status === 'Complete';
      })
    ) {
      overallStatus = 'Complete';

      completeDate = [
        reviewer1Date,
        reviewer2Date
      ].filter(Boolean).sort().pop() || '';
    } else if (
      statuses.length ||
      progressStatus === 'In Review'
    ) {
      overallStatus = 'In Review';
    }

    setInputValue_(
      'editorReviewerProcessStatus',
      overallStatus
    );

    setInputValue_(
      'editorDateCompleteReview',
      completeDate
    );

    [
      ['editorReviewer1HonorariumType', reviewer1Status],
      ['editorReviewer2HonorariumType', reviewer2Status]
    ].forEach(function (item) {
      const field = document.getElementById(item[0]);
      if (!field) return;
      const isComplete = item[1] === 'Complete';
      if (!isComplete) field.value = 'PENDING';
      const canEditAll = !editorProcessRecordAccess_ ||
        Boolean(editorProcessRecordAccess_.canEditAll);
      field.disabled = !isComplete || !canEditAll ||
        field.dataset.publishLocked === 'true';
    });
  }

  function getCheckedArticleOptions_(fieldName) {
    return Array.from(
      document.querySelectorAll('input[name="' + fieldName + '"]:checked')
    ).map(function (checkbox) {
      return checkbox.value;
    }).join('; ');
  }

  function setCheckedArticleOptions_(fieldName, storedValue) {
    const selected = new Set(
      String(storedValue || '')
        .split(/\s*;\s*|\s*\|\s*|\s*,\s*/)
        .map(function (value) { return value.trim().toLowerCase(); })
        .filter(Boolean)
    );
    document.querySelectorAll('input[name="' + fieldName + '"]').forEach(
      function (checkbox) {
        checkbox.checked = selected.has(String(checkbox.value).toLowerCase());
      }
    );
  }

  async function submitEditorProcess(event) {
    event.preventDefault();

    if (!editorProcessArticleLoaded) {
      showToast(
        'Masukkan Article ID dan klik Show Data terlebih dahulu.',
        'error'
      );
      return;
    }

    const form = document.getElementById(
      'editorProcessForm'
    );

    if (!form.reportValidity()) {
      return;
    }

const payload = {
  articleId:
    getInputValue_('editorArticleId'),

  articleProgressStatus:
    getInputValue_('editorProgressStatus'),

  reviewer1:
    getInputValue_('editorReviewer1'),

  reviewer1CompleteDate:
    getInputValue_('editorReviewer1CompleteDate'),

  reviewer1HonorariumType:
    getInputValue_('editorReviewer1HonorariumType') || 'PENDING',

  reviewer1Cancelled:
    document.getElementById(
      'editorReviewer1Cancelled'
    ).checked,

  reviewer2:
    getInputValue_('editorReviewer2'),

  reviewer2CompleteDate:
    getInputValue_('editorReviewer2CompleteDate'),

  reviewer2HonorariumType:
    getInputValue_('editorReviewer2HonorariumType') || 'PENDING',

  reviewer2Cancelled:
    document.getElementById(
      'editorReviewer2Cancelled'
    ).checked,

  sectionEditor:
    getInputValue_('editorSectionEditor'),

  progressCorrectionReason:
    getInputValue_('editorProgressCorrectionReason'),

  copyeditor:
    getInputValue_('editorCopyeditor'),

  layoutEditor:
    getInputValue_('editorLayoutEditor'),

  metadataEditor:
    getInputValue_('editorMetadataEditor')
};

    showLoading('Menyimpan Editor Process...');

    try {
      const result = await callServer(
        'saveEditorProcess',
        payload
      );

      showToast(result.message, 'success');

      pageRefreshNeeded_.dashboard = true;
      pageRefreshNeeded_.articleIntake = true;
      pageRefreshNeeded_.articleAccepted = true;
      pageRefreshNeeded_.editionMapping = true;
      financeManagementState_.honorariumLoaded = false;

      if (String(payload.articleProgressStatus || '').trim().toUpperCase() === 'ACCEPTED') {
        pageRefreshNeeded_.articleAccepted = false;
        await renderAcceptedPage();
        showPageByName('article-accepted');
        await loadAcceptedArticle(payload.articleId);
      } else {
        await renderEditorProcessPage();
      }
    } catch (error) {
      showToast(
        error && error.message
          ? error.message
          : 'Editor Process gagal disimpan.',
        'error'
      );
    } finally {
      hideLoading();
    }
  }

  function resetEditorProcessForm() {
    const form = document.getElementById(
      'editorProcessForm'
    );

    if (!form) {
      return;
    }

    form.reset();
    setEditorOjsLink_('');
    editorProcessArticleLoaded = false;
    editorProcessExists = false;
    editorProcessRecordAccess_ = null;
    editorPersistedProgressStatus_ = '';

    const pageAccess = window.editorProcessPageAccess_ || {};
    if (pageAccess.isSectionEditor && pageAccess.editorName && !pageAccess.canManageAll) {
      setInputValue_('editorSectionEditor', pageAccess.editorName);
      document.getElementById('editorSectionEditor').disabled = true;
    }

    const articleIdInput =
      document.getElementById('editorArticleId');

    articleIdInput.readOnly = false;
    handleEditorSectionSelection_();
    if (!articleIdInput.disabled) articleIdInput.focus();

    document.getElementById(
      'saveEditorProcessButton'
    ).textContent = 'Simpan Editor Process';
    updateProductionEditorAvailability();
    updateEditorPublishedLock_();
  }

  function handleEditorProgressChange() {
    updateEditorAutomaticProgressLock_();
    updateReviewerStatusPreview();
    updateProductionEditorAvailability();
    updateEditorProgressCorrectionAvailability_();
    updateAcceptedDateCorrectionAccess_();
  }

  function updateAcceptedDateCorrectionAccess_() {
    const field = document.getElementById('editorAcceptedDateCorrection');
    const button = document.getElementById('editorAcceptedDateSaveButton');
    if (!field || !button) return;
    const allowed = Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin) &&
      editorProcessArticleLoaded && editorProcessExists &&
      editorPersistedProgressStatus_ === 'ACCEPTED' &&
      String(getInputValue_('editorProgressStatus') || '').trim().toUpperCase() === 'ACCEPTED';
    field.disabled = !allowed;
    button.disabled = !allowed;
  }

  async function saveAcceptedDateCorrection_() {
    updateAcceptedDateCorrectionAccess_();
    const button = document.getElementById('editorAcceptedDateSaveButton');
    const date = getInputValue_('editorAcceptedDateCorrection');
    if (!button || button.disabled || !date) {
      showToast('Pilih tanggal serta jam untuk artikel berstatus Accepted.', 'error');
      return;
    }
    button.disabled = true;
    showLoading('Menyinkronkan tanggal Accepted...');
    try {
      const result = await callServer('correctAcceptedStatusDate', {
        articleId: getInputValue_('editorArticleId'), statusOnDate: date
      });
      setInputValue_('editorStatusOnDate', result.statusOnDate);
      pageRefreshNeeded_.dashboard = true;
      pageRefreshNeeded_.editorProcess = true;
      pageRefreshNeeded_.articleAccepted = true;
      pageRefreshNeeded_.editionMapping = true;
      financeManagementState_.invoiceLoaded = false;
      reportsDashboardState_.loaded = false;
      showToast(result.message, 'success');
    } catch (error) {
      showToast(error && error.message ? error.message : 'Koreksi tanggal gagal.', 'error');
    } finally {
      updateAcceptedDateCorrectionAccess_();
      hideLoading();
    }
  }

  function updateEditorProgressCorrectionAvailability_() {
    const group = document.getElementById('editorProgressCorrectionGroup');
    const reason = document.getElementById('editorProgressCorrectionReason');
    if (!group || !reason) return;
    const selected = String(getInputValue_('editorProgressStatus') || '').trim().toUpperCase();
    const isAdmin = Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin);
    const needed = isAdmin && editorPersistedProgressStatus_ === 'ACCEPTED' && selected !== 'ACCEPTED';
    group.classList.toggle('hidden', !needed);
    reason.required = needed;
    if (!needed) reason.value = '';
  }

function updateProductionEditorAvailability() {
  const progressStatus =
    getInputValue_('editorProgressStatus');

  const finalStatus =
    getInputValue_('editorFinalStatus');

  const copyeditorAllowed =
    progressStatus === 'Accepted';

  const productionEditorAllowed =
    finalStatus === 'IN PRESS';

  const copyeditorField =
    document.getElementById(
      'editorCopyeditor'
    );

  const layoutEditorField =
    document.getElementById(
      'editorLayoutEditor'
    );

  const metadataEditorField =
    document.getElementById(
      'editorMetadataEditor'
    );

  const access = editorProcessRecordAccess_ || {};
  const canEditAll = Boolean(access.canEditAll);
  const selfFields = access.selfEditableFields || [];
  const ownName = String(access.editorName || '').trim().toLowerCase();
  const maySelfEdit = function (fieldName, field) {
    if (selfFields.indexOf(fieldName) === -1 || !field) return false;
    const currentName = String(field.value || '').trim().toLowerCase();
    return !currentName || currentName === ownName;
  };

  if (copyeditorField) {
    copyeditorField.disabled =
      !copyeditorAllowed || !(canEditAll || maySelfEdit('copyeditor', copyeditorField));
  }

  if (layoutEditorField) {
    layoutEditorField.disabled =
      !productionEditorAllowed || !(canEditAll || maySelfEdit('layoutEditor', layoutEditorField));
  }

  if (metadataEditorField) {
    metadataEditorField.disabled =
      !productionEditorAllowed || !(canEditAll || maySelfEdit('metadataEditor', metadataEditorField));
  }
}

function updateEditorPublishedLock_() {
  const finalStatus = String(
    getInputValue_('editorFinalStatus') || ''
  )
    .trim()
    .toUpperCase();

  const published =
    finalStatus === 'PUBLISH';

  const editableFieldIds = [
    'editorProgressStatus',
    'editorReviewer1',
    'editorReviewer1CompleteDate',
    'editorReviewer1Cancelled',
    'editorReviewer1HonorariumType',
    'editorReviewer2',
    'editorReviewer2CompleteDate',
    'editorReviewer2Cancelled',
    'editorReviewer2HonorariumType',
    'editorSectionEditor',
    'editorCopyeditor',
    'editorLayoutEditor',
    'editorMetadataEditor'
  ];

  editableFieldIds.forEach(function (fieldId) {
    const field =
      document.getElementById(fieldId);

    if (!field) {
      return;
    }

    if (published) {
      field.dataset.publishLocked = 'true';
      field.disabled = true;
    } else {
      delete field.dataset.publishLocked;
    }
  });

  if (!published) {
    const generalFieldIds = [
      'editorProgressStatus',
      'editorReviewer1',
      'editorReviewer1Cancelled',
      'editorReviewer1HonorariumType',
      'editorReviewer2',
      'editorReviewer2Cancelled',
      'editorReviewer2HonorariumType',
      'editorSectionEditor'
    ];

    generalFieldIds.forEach(function (fieldId) {
      const field =
        document.getElementById(fieldId);

      if (field) {
        field.disabled = false;
      }
    });

    updateReviewerStatusPreview();
    updateProductionEditorAvailability();
  }

  const saveButton =
    document.getElementById(
      'saveEditorProcessButton'
    );

  if (saveButton) {
    saveButton.disabled = published;

    saveButton.textContent = published
      ? 'Article Published'
      : editorProcessExists
        ? 'Perbarui Editor Process'
        : 'Simpan Editor Process';
  }
  if (!published && editorProcessRecordAccess_) {
    applyEditorProcessRecordAccess_(editorProcessRecordAccess_);
  }
}

  let acceptedArticleLoaded = false;
  let acceptedPersistedFinalStatus = '';
  let acceptedPersistedLaaReferenceNumber_ = '';
  let acceptedPersistedClosureStatus = '';
  let acceptedRecordAccess_ = null;
  let acceptedProductionEditorsPersisted_ = false;
  let acceptedListState_ = {page: 1, query: ''};

function updateEditorAutomaticProgressLock_() {
  const field = document.getElementById('editorProgressStatus');
  if (!field) return;

  const value = String(field.value || '').trim().toUpperCase();
  const automatic = value === 'PUBLISH' || value === 'IN PRESS';

  if (automatic) {
    field.disabled = true;
    field.title =
      'Status ini mengikuti Final Article Status secara otomatis.';
  }
}

function applyAcceptedRecordAccess_() {
  if (!acceptedArticleLoaded || !acceptedRecordAccess_) return;
  if (acceptedRecordAccess_.canEdit) return;
  const canEditLaa = Boolean(acceptedRecordAccess_.canEditLaa);
  [
    'acceptedApcPolicy', 'acceptedInvoiceNumber', 'acceptedTotalApc',
    'acceptedTaxAmount',
    'acceptedFinalStatus', 'acceptedArticleClosureStatus', 'acceptedClosureReason'
  ].forEach(function (id) {
    const field = document.getElementById(id);
    if (field) field.disabled = true;
  });
  const saveButton = document.getElementById('saveAcceptedArticleButton');
  if (saveButton) {
    saveButton.disabled = !canEditLaa;
    saveButton.textContent = canEditLaa ? 'Simpan Data LAA' : 'Hanya Lihat';
  }

  updateLaaStatusAvailability();
}

function showAcceptedLaaReminder_(records) {
  if (!acceptedLaaReminderPending_) return;
  acceptedLaaReminderPending_ = false;

  const acceptedPage = document.getElementById('page-article-accepted');
  if (!acceptedPage || !acceptedPage.classList.contains('active')) return;

  const reminders = (records || []).map(function (record) {
    const articleId = String(record.articleId || '').trim();
    const referenceNumber = String(record.laaReferenceNumber || '').trim();
    const laaLink = String(record.laaLink || '').trim();
    if (!articleId) return '';
    if (!referenceNumber || !laaLink) {
      return '• Article ID ' + articleId +
        ' — Data LAA belum lengkap. Silakan lengkapi LAA Reference Number dan Link LAA agar LAA dapat segera dikirim kepada penulis.';
    }
    return '• Article ID ' + articleId +
      ' — Data LAA sudah lengkap, tetapi belum dikirim kepada penulis. Silakan segera tindak lanjuti pengiriman LAA.';
  }).filter(Boolean);

  if (!reminders.length) return;
  showApplicationConfirmation_({
    title: 'PERINGATAN!',
    message: 'Terdapat LAA yang perlu segera ditindaklanjuti:\n\n' + reminders.join('\n\n'),
    confirmLabel: 'Tutup',
    notice: true
  });
}

function setAcceptedArticleView_(showDetail, options) {
  const container = document.getElementById('articleAcceptedContent');
  const form = document.getElementById('acceptedArticleForm');
  const recordsHost = document.getElementById('acceptedLatestRecordsHost');
  if (!container || !form || !recordsHost) return;

  const formCard = form.closest('.content-card');
  const listCard = recordsHost.closest('.content-card');
  if (!formCard || !listCard) return;

  if (showDetail) {
    container.insertBefore(formCard, listCard);
    formCard.style.display = '';
  } else {
    container.insertBefore(listCard, formCard);
    formCard.style.display = 'none';
  }

  container.dataset.acceptedView = showDetail ? 'detail' : 'list';

  if (options && options.scroll) {
    (showDetail ? formCard : listCard).scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  }
}

function returnAcceptedToList_() {
  resetAcceptedArticleForm();
  setAcceptedArticleView_(false, {scroll: true});
}

async function renderAcceptedPage() {
  const container =
    document.getElementById(
      'articleAcceptedContent'
    );

  container.innerHTML = `
    <div class="content-card">
      <p class="empty-state">
        Memuat Form Article Accepted...
      </p>
    </div>
  `;

  try {
    const result = await callServer(
      'getAcceptedPageData',
      acceptedListState_
    );
    const acceptedPagination = normalizeArticleListPagination_(result.pagination);
    acceptedListState_.page = acceptedPagination.page;
    acceptedListState_.query = acceptedPagination.query;

    const productionEditorOptions = function (role) {
      return (result.editors || []).filter(function (editor) {
        return (editor.roles || []).indexOf(role) !== -1;
      }).map(function (editor) {
        return '<option value="' + escapeHtml(editor.name) + '">' +
          escapeHtml(editor.name + (editor.id ? ' — ' + editor.id : '')) + '</option>';
      }).join('');
    };

    const apcOptions = (
      result.apcStatuses || []
    ).map(function (status) {
      return `
        <option value="${escapeHtml(status)}">
          ${escapeHtml(status)}
        </option>
      `;
    }).join('');

    const laaOptions = (
      result.laaStatuses || []
    ).map(function (status) {
      return `
        <option value="${escapeHtml(status)}">
          ${escapeHtml(status)}
        </option>
      `;
    }).join('');

    const finalOptions = (
      result.finalStatuses || []
    ).map(function (status) {
      return `
        <option value="${escapeHtml(status)}">
          ${escapeHtml(status)}
        </option>
      `;
    }).join('');

    const closureOptions =
  (result.closureStatuses || [])
    .map(function (status) {
      return `
        <option value="${escapeHtml(status)}">
          ${escapeHtml(status)}
        </option>
      `;
    })
    .join('');

    const canEditFinancial = Boolean(
      internalAuthState_.user && internalAuthState_.user.canEditFinancial
    );

    const canAccessFinancial = Boolean(
      result.canAccessFinancial &&
      internalAuthState_.user &&
      internalAuthState_.user.canAccessFinancial
    );

    const financialAmountFields = canAccessFinancial
      ? `
            <div class="form-group">
              <label>Total APC (IDR)</label>
              <input
                type="number"
                id="acceptedTotalApc"
                class="form-control"
                min="0"
                step="1"
                placeholder="Contoh: 3000000"
                oninput="updateAcceptedFinancialPreview()"
                disabled>
            </div>

            <div class="form-group">
              <label>Tax Amount (IDR)</label>
              <input
                type="number"
                id="acceptedTaxAmount"
                class="form-control"
                min="0"
                step="1"
                placeholder="Contoh: 330000"
                oninput="updateAcceptedFinancialPreview()"
                disabled>
            </div>

            <div class="form-group">
              <label>Total Amount (Otomatis)</label>
              <input
                type="number"
                id="acceptedTotalAmount"
                class="form-control"
                readonly>
            </div>
        `
      : '';

    container.innerHTML = `
      <div class="content-card">
        <div class="card-heading">
          <div>
            <h3>Form Article Accepted</h3>
            <p>
              Masukkan Article ID yang telah berstatus
              Accepted untuk menampilkan datanya.
            </p>
          </div>

          <button
            type="button"
            class="primary-button"
            onclick="returnAcceptedToList_()">
            Kembali ke Daftar
          </button>
        </div>

        <form
          id="acceptedArticleForm"
          onsubmit="submitAcceptedArticle(event)">

          <p class="permission-note">
            Total APC, Tax Amount, dan Total Amount hanya dapat dilihat oleh Admin, Finance, atau Journal Manager.
            Invoice Number, Total APC, dan Tax Amount diisi otomatis melalui Invoice Management.
            Data LAA baru dapat diisi setelah APCs Status LUNAS.
          </p>

          <div class="form-grid">
            <div class="form-group article-id-lookup-group accepted-ojs-lookup-group">
              <label>Article ID</label>

              <div class="article-id-lookup-row accepted-ojs-lookup-row">
                <input
                  type="text"
                  id="acceptedArticleId"
                  class="form-control article-id-input"
                  placeholder="Masukkan Article ID"
                  required>

                <button
                  type="button"
                  class="primary-button article-id-show-button"
                  onclick="inputAcceptedArticle()">
                  Show Data
                </button>

                <div
                  id="acceptedOjsWorkflowLinks"
                  class="accepted-ojs-workflow-links"
                  aria-live="polite"
                  hidden>
                  <span class="accepted-ojs-workflow-title">OJS Workflow:</span>
                  <span class="accepted-ojs-link-item">
                    <strong>Copyedit:</strong>
                    <a
                      id="acceptedOjsCopyeditLink"
                      href="#"
                      target="_blank"
                      rel="noopener noreferrer">
                      Open Copyedit
                    </a>
                  </span>
                  <span class="accepted-ojs-link-divider" aria-hidden="true">|</span>
                  <span class="accepted-ojs-link-item">
                    <strong>Production:</strong>
                    <a
                      id="acceptedOjsProductionLink"
                      href="#"
                      target="_blank"
                      rel="noopener noreferrer">
                      Open Production
                    </a>
                  </span>
                </div>
              </div>
            </div>

            <div class="form-group full-width">
              <label>Title</label>
              <textarea
                id="acceptedTitle"
                class="form-control metadata-textarea"
                rows="2"
                readonly></textarea>
            </div>

            <div class="form-group paired-metadata-field">
              <label>Authors</label>
              <textarea
                id="acceptedAuthors"
                class="form-control metadata-textarea"
                rows="2"
                readonly></textarea>
            </div>

            <div class="form-group paired-metadata-field">
              <label>Affiliation</label>
              <textarea
                id="acceptedAffiliation"
                class="form-control metadata-textarea"
                rows="2"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Country</label>
              <input
                type="text"
                id="acceptedCountry"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Correspondence Email</label>
              <input
                type="email"
                id="acceptedEmail"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Received on Date</label>
              <input
                type="date"
                id="acceptedReceivedDate"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Accepted on Date</label>
              <input
                type="date"
                id="acceptedAcceptedDate"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Article Scheme</label>
              <textarea
                id="acceptedArticleScheme"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Notes Article Scheme</label>
              <textarea
                id="acceptedArticleSchemeNotes"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Focus & Scope</label>
              <textarea
                id="acceptedFocusScope"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

            <div class="form-group">
              <label>Subjects Area (Scopus)</label>
              <textarea
                id="acceptedSubjectArea"
                class="form-control compact-wrap-textarea"
                rows="2"
                wrap="soft"
                readonly></textarea>
            </div>

<div class="form-group">
  <label>Discipline(s)</label>
  <textarea
    id="acceptedDiscipline"
    class="form-control compact-wrap-textarea"
    rows="2"
    wrap="soft"
    readonly></textarea>
</div>

            <div class="form-group">
              <label>APC Policy</label>
              <input
                type="text"
                id="acceptedApcPolicy"
                class="form-control"
                placeholder="Masukkan APC Policy">
            </div>

            <div class="form-group">
  <label>Invoice Number</label>
<input
  type="text"
  id="acceptedInvoiceNumber"
  class="form-control"
  placeholder="Masukkan nomor invoice"
  autocomplete="off"
  ${canEditFinancial ? '' : 'readonly'}
  oninput="handleAcceptedInvoiceChange()">
</div>

            ${financialAmountFields}

            <div class="form-group">
              <label>APCs Status</label>
              <input
  type="text"
  id="acceptedApcStatus"
  class="form-control"
  readonly>
            </div>
          
          <div class="form-group">
  <label>Payment Confirmation Status</label>
  <input
    type="text"
    id="acceptedPaymentConfirmationStatus"
    class="form-control"
    readonly>
</div>

            <div class="form-group">
              <label>Paid on Date</label>
              <input
                type="date"
                id="acceptedPaidOnDate"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>Publication Plan</label>
              <input
                type="text"
                id="acceptedPublicationPlan"
                class="form-control"
                readonly>
            </div>

            <div class="form-group">
              <label>LAA Reference Number</label>
              <input
                type="text"
                id="acceptedLaaReferenceNumber"
                class="form-control"
                oninput="updateLaaStatusAvailability()"
                placeholder="Tersedia setelah APCs Status LUNAS"
                disabled>
            </div>

            <div class="form-group">
              <label>LAA Status</label>
              <select
                id="acceptedLaaStatus"
                class="form-control"
                disabled>
                <option value="">Pilih LAA Status</option>
                ${laaOptions}
              </select>
            </div>

            <div class="form-group">
              <label>Link LAA</label>
              <div id="acceptedLaaControlHost" class="laa-link-send-row"></div>
              <small class="field-help">Hanya setelah APCs Status LUNAS dan LAA Reference Number tersimpan.</small>
            </div>

            <div class="form-group">
              <label>Copyeditor</label>
              <select id="acceptedCopyeditor" class="form-control production-editor-control"
                onchange="handleAcceptedProductionEditorChange_()" disabled>
                <option value="">Belum ditentukan</option>
                ${productionEditorOptions('Copyeditor')}
              </select>
            </div>

            <div class="form-group">
              <label>ProEd/Layout Editor</label>
              <select id="acceptedLayoutEditor" class="form-control production-editor-control"
                onchange="handleAcceptedProductionEditorChange_()" disabled>
                <option value="">Belum ditentukan</option>
                ${productionEditorOptions('ProEd/Layout Editor')}
              </select>
            </div>

            <div class="form-group">
              <label>Metadata Editor</label>
              <select id="acceptedMetadataEditor" class="form-control production-editor-control"
                onchange="handleAcceptedProductionEditorChange_()" disabled>
                <option value="">Belum ditentukan</option>
                ${productionEditorOptions('Metadata Editor')}
              </select>
            </div>

            <div class="form-group">
              <label>Final Article Status</label>
<select
  id="acceptedFinalStatus"
  class="form-control"
  onchange="updateFinalStatusCorrectionAvailability_()"
  disabled>
  <option value=""></option>
  ${finalOptions}
</select>
            </div>
            <div id="acceptedFinalStatusCorrectionGroup" class="form-group full-width hidden">
              <label>Final Status Correction Reason<span class="required">*</span></label>
              <textarea id="acceptedFinalStatusCorrectionReason" class="form-control" rows="3"
                placeholder="Jelaskan alasan Admin mengembalikan status PUBLISH"></textarea>
              <small class="field-help">Khusus Admin dan dicatat pada Activity Log.</small>
            </div>
        <div class="form-group">
  <label>Article Closure Status</label>

  <select
    id="acceptedArticleClosureStatus"
    class="form-control"
    onchange="handleAcceptedClosureStatusChange()"
    disabled>
    <option value="">
      Pilih Article Closure Status
    </option>
    ${closureOptions}
  </select>
</div>

<div class="form-group">
  <label>Closed on Date</label>

  <input
    type="date"
    id="acceptedClosedOnDate"
    class="form-control"
    readonly>
</div>

<div class="form-group">
  <label>Closure Reason</label>

  <textarea
    id="acceptedClosureReason"
    class="form-control"
    rows="3"
    placeholder="Jelaskan alasan penutupan artikel"
    disabled></textarea>
</div>

          </div>

          <div class="button-row">
            <button type="button" id="saveAcceptedProductionEditorsButton"
              class="secondary-button production-editor-control"
              onclick="saveAcceptedProductionEditors_()" disabled>
              Simpan Penugasan Editor
            </button>
            <button
              type="submit"
              id="saveAcceptedArticleButton"
              class="primary-button">
              Simpan Article Accepted
            </button>

            <button
              type="button"
              class="secondary-button"
              onclick="resetAcceptedArticleForm()">
              Bersihkan Form
            </button>
          </div>
        </form>
      </div>

      <div class="content-card">
        <div class="card-heading">
          <div>
            <h3>Article Accepted Terbaru</h3>
            <p>
              Menampilkan 20 artikel aktif non-PUBLISH per halaman. Tabel menampilkan tujuh baris dan dapat digulir.
            </p>
          </div>
        </div>

        <div class="article-list-toolbar">
          <div class="article-list-search">
            <input type="search" id="acceptedListSearch" class="form-control"
              value="${escapeHtml(acceptedListState_.query)}"
              placeholder="Cari Article ID, judul, penulis, invoice, atau status"
              onkeydown="if(event.key === 'Enter'){event.preventDefault();searchAcceptedList_();}">
            <button type="button" class="primary-button" onclick="searchAcceptedList_()">Cari</button>
            <button type="button" class="secondary-button" onclick="clearAcceptedListSearch_()">Bersihkan</button>
          </div>
          <div id="acceptedListPager" class="article-list-pager">
            ${renderArticleListPager_('changeAcceptedListPage_', acceptedPagination)}
          </div>
        </div>

        <div id="acceptedLatestRecordsHost">
          ${renderAcceptedRecords(
            result.records || [],
            canAccessFinancial
          )}
        </div>
      </div>
    `;

    /* Bentuk input dan tombol sebagai node DOM: kode tombol tidak ikut terbaca
       sebagai isi/placeholder Link LAA saat halaman dibuat dari template. */
    const laaControlHost = container.querySelector('#acceptedLaaControlHost');
    if (!laaControlHost) throw new Error('Tempat input Link LAA tidak ditemukan.');
    const laaLinkInput = document.createElement('input');
    laaLinkInput.type = 'url';
    laaLinkInput.id = 'acceptedLaaLink';
    laaLinkInput.className = 'form-control';
    laaLinkInput.placeholder = 'Isi Link LAA yang valid dari system';
    laaLinkInput.autocomplete = 'off';
    laaLinkInput.disabled = true;
    laaLinkInput.addEventListener('input', updateLaaStatusAvailability);
    const laaSendButton = document.createElement('button');
    laaSendButton.type = 'button';
    laaSendButton.id = 'acceptedSendLaaButton';
    laaSendButton.className = 'primary-button laa-send-button';
    laaSendButton.textContent = 'Sent LAA';
    laaSendButton.disabled = true;
    laaSendButton.addEventListener('click', sendAcceptedLaa_);
    const adminLaaCorrectionButton = document.createElement('button');
    adminLaaCorrectionButton.type = 'button';
    adminLaaCorrectionButton.id = 'acceptedAdminSaveLaaCorrectionButton';
    adminLaaCorrectionButton.className = 'secondary-button laa-admin-correction-button';
    adminLaaCorrectionButton.textContent = 'Simpan Koreksi LAA (Admin)';
    adminLaaCorrectionButton.hidden = true;
    adminLaaCorrectionButton.disabled = true;
    adminLaaCorrectionButton.addEventListener('click', saveAdminSentLaaCorrection_);
    laaControlHost.append(laaLinkInput, laaSendButton, adminLaaCorrectionButton);

    acceptedArticleLoaded = false;
    acceptedProductionEditorsPersisted_ = false;
    /* Saat halaman pertama dibuka, daftar tampil di atas dan form disembunyikan. */
    setAcceptedArticleView_(false);
    showAcceptedLaaReminder_(result.laaReminders || []);
  } catch (error) {
    container.innerHTML = `
      <div class="content-card">
        <p class="empty-state">
          Gagal memuat Form Article Accepted.
        </p>
      </div>
    `;

    showToast(
      error && error.message
        ? error.message
        : 'Gagal memuat Article Accepted.',
      'error'
    );
  }
}

function renderAcceptedRecords(records, canAccessFinancial) {
  if (!records.length) {
    return `
      <p class="empty-state">
        Belum ada artikel berstatus Accepted.
      </p>
    `;
  }

  const rows = records.map(function (record) {
    const laaLink = String(record.laaLink || '').trim();
    const validLaaLink = /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:[/?#][^\s]*)?$/i
      .test(laaLink) && !/[<>"']/.test(laaLink);
    const laaLinkHtml = validLaaLink
      ? `<a class="accepted-latest-laa-anchor" href="${escapeHtml(laaLink)}"
          target="_blank" rel="noopener noreferrer">${escapeHtml(laaLink)}</a>`
      : '—';
    return `
      <tr>
        <td>
          <strong>
            ${escapeHtml(record.articleId)}
          </strong>
        </td>

      <td class="accepted-latest-title">${escapeHtml(record.title)}</td>
      <td class="accepted-latest-authors">${escapeHtml(record.authors || '')}</td>
      <td class="accepted-latest-affiliation">${escapeHtml(record.affiliation || '')}</td>
      <td class="accepted-latest-country">${escapeHtml(record.country || '')}</td>
      <td class="accepted-latest-invoice-number">${escapeHtml(record.invoiceNumber)}</td>
      ${canAccessFinancial ? '<td class="accepted-latest-amount">' +
        escapeHtml(record.totalAmount) + '</td>' : ''}
<td>${escapeHtml(record.apcStatus)}</td>

<td>
  ${escapeHtml(
    record.paymentConfirmationStatus || ''
  )}
</td>

<td>
  ${escapeHtml(
    record.laaReferenceNumber || ''
  )}
</td>

<td class="accepted-latest-laa-link">${laaLinkHtml}</td>

<td>
  ${escapeHtml(
    record.laaStatus || ''
  )}
</td>

<td>
  ${escapeHtml(
    record.publicationPlan || ''
  )}
</td>

<td>
  ${escapeHtml(
    record.finalStatus || ''
  )}
</td>

        <td>
          <button
            type="button"
            class="secondary-button"
            data-article-id="${escapeHtml(
              record.articleId
            )}"
            onclick="loadAcceptedArticle(
              this.dataset.articleId
            )">
            Buka
          </button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="table-wrapper sticky-id-table-wrapper accepted-latest-scroll">
      <table class="data-table sticky-article-id-first accepted-latest-table">
        <thead>
          <tr>
<th>Article ID</th>
<th class="accepted-latest-title-heading">Title</th>
<th class="accepted-latest-authors-heading">Authors</th>
<th class="accepted-latest-affiliation-heading">Affiliation</th>
<th class="accepted-latest-country-heading">Country</th>
<th>Invoice Number</th>
${canAccessFinancial ? '<th class="accepted-latest-amount-heading">Total Amount</th>' : ''}
            <th>APCs Status</th>
            <th>Payment Confirmation Status</th>
            <th>LAA Reference Number</th>
            <th class="accepted-latest-laa-link-heading">Link LAA</th>
            <th>LAA Status</th>
            <th>Publication Plan</th>
            <th>Final Status</th>
            <th>Tindakan</th>
          </tr>
        </thead>

        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

async function refreshAcceptedLatestRecords_() {
  const host = document.getElementById('acceptedLatestRecordsHost');
  const pager = document.getElementById('acceptedListPager');
  if (!host || !pager) return;

  showLoading('Memuat halaman Article Accepted...');
  try {
    const result = await callServer(
      'getAcceptedPageData',
      acceptedListState_
    );
    const pagination = normalizeArticleListPagination_(result.pagination);
    acceptedListState_.page = pagination.page;
    acceptedListState_.query = pagination.query;
    const canAccessFinancial = Boolean(
      result.canAccessFinancial && internalAuthState_.user &&
      internalAuthState_.user.canAccessFinancial
    );
    host.innerHTML = renderAcceptedRecords(result.records || [], canAccessFinancial);
    pager.innerHTML = renderArticleListPager_(
      'changeAcceptedListPage_',
      pagination
    );
    scheduleManagedTableSizing_();
  } catch (error) {
    showToast(
      error && error.message
        ? error.message
        : 'Daftar Article Accepted belum berhasil dimuat.',
      'error'
    );
  } finally {
    hideLoading();
  }
}

async function changeAcceptedListPage_(page) {
  acceptedListState_.page = Math.max(1, Number(page) || 1);
  await refreshAcceptedLatestRecords_();
}

async function searchAcceptedList_() {
  acceptedListState_.query = getInputValue_('acceptedListSearch');
  acceptedListState_.page = 1;
  await refreshAcceptedLatestRecords_();
}

async function clearAcceptedListSearch_() {
  setInputValue_('acceptedListSearch', '');
  acceptedListState_.query = '';
  acceptedListState_.page = 1;
  await refreshAcceptedLatestRecords_();
}

async function inputAcceptedArticle() {
  const articleId =
    getInputValue_('acceptedArticleId');

  if (!articleId) {
    showToast(
      'Masukkan Article ID terlebih dahulu.',
      'error'
    );
    return;
  }

  await loadAcceptedArticle(articleId);
}

async function loadAcceptedArticle(articleId) {
  updateAcceptedOjsWorkflowLinks_('');

  showLoading(
    'Mengambil data Article Accepted...'
  );

  try {
    const result = await callServer(
      'getAcceptedArticleById',
      articleId
    );

    const data = result.acceptedArticle;

    setInputValue_(
      'acceptedArticleId',
      data.articleId
    );

    updateAcceptedOjsWorkflowLinks_(data.articleId);

    setInputValue_(
      'acceptedTitle',
      data.title
    );

    setInputValue_(
      'acceptedAuthors',
      data.authors
    );

    setInputValue_(
      'acceptedAffiliation',
      data.affiliation
    );

    setInputValue_(
      'acceptedCountry',
      data.country
    );

    setInputValue_(
      'acceptedEmail',
      data.correspondenceEmail
    );

    setInputValue_(
      'acceptedReceivedDate',
      data.receivedOnDate
    );

    setInputValue_(
      'acceptedAcceptedDate',
      data.acceptedOnDate
    );

    setInputValue_(
      'acceptedArticleScheme',
      data.articleScheme
    );

    setInputValue_(
      'acceptedArticleSchemeNotes',
      data.articleSchemeNotes
    );

    setInputValue_(
      'acceptedFocusScope',
      data.focusScope
    );

    setInputValue_(
      'acceptedSubjectArea',
      data.subjectArea
    );

    setInputValue_(
      'acceptedDiscipline',
      data.discipline
    );

    setInputValue_(
      'acceptedApcPolicy',
      data.apcPolicy
    );

    setInputValue_(
  'acceptedInvoiceNumber',
  data.invoiceNumber
);

    setInputValue_(
      'acceptedTotalApc',
      data.totalApc
    );

    setInputValue_(
      'acceptedTaxAmount',
      data.taxAmount
    );

    setInputValue_(
      'acceptedTotalAmount',
      data.totalAmount
    );

    setInputValue_(
      'acceptedApcStatus',
      data.apcStatus
    );

    setInputValue_(
  'acceptedPaymentConfirmationStatus',
  data.paymentConfirmationStatus
);

    setInputValue_(
      'acceptedPaidOnDate',
      data.paidOnDate
    );

    setInputValue_(
      'acceptedPublicationPlan',
      data.publicationPlan
    );

    setInputValue_(
      'acceptedLaaReferenceNumber',
      data.laaReferenceNumber
    );
    acceptedPersistedLaaReferenceNumber_ = String(data.laaReferenceNumber || '').trim();

    const laaStatusSelect = document.getElementById('acceptedLaaStatus');
    if (laaStatusSelect && String(data.laaStatus || '').toUpperCase() === 'LAA SENT' &&
        !Array.from(laaStatusSelect.options).some(function (option) {
          return option.value.toUpperCase() === 'LAA SENT';
        })) {
      laaStatusSelect.add(new Option('LAA SENT', 'LAA SENT'));
    }
    setInputValue_(
      'acceptedLaaStatus',
      data.laaStatus
    );
    const storedLaaLink = String(data.laaLink || '').trim();
    const safeStoredLaaLink = /^https:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:[/?#][^\s]*)?$/i
      .test(storedLaaLink) && !/[<>"']/.test(storedLaaLink);
    setInputValue_('acceptedLaaLink', safeStoredLaaLink ? storedLaaLink : '');
    if (storedLaaLink && !safeStoredLaaLink) {
      showToast('Link LAA yang tersimpan tidak valid. Isi kembali tautan HTTPS yang benar.', 'error');
    }

setInputValue_(
  'acceptedFinalStatus',
  data.finalArticleStatus
);

setEditorSelectValue_('acceptedCopyeditor', data.copyeditor);
setEditorSelectValue_('acceptedLayoutEditor', data.layoutEditor);
setEditorSelectValue_('acceptedMetadataEditor', data.metadataEditor);
acceptedProductionEditorsPersisted_ = Boolean(
  data.copyeditor && data.layoutEditor && data.metadataEditor
);

setInputValue_(
  'acceptedArticleClosureStatus',
  data.articleClosureStatus || 'ACTIVE'
);

setInputValue_(
  'acceptedClosureReason',
  data.closureReason
);

setInputValue_(
  'acceptedClosedOnDate',
  data.closedOnDate
);

acceptedPersistedClosureStatus =
  data.articleClosureStatus || 'ACTIVE';

acceptedPersistedFinalStatus =
  data.finalArticleStatus || '';

    acceptedArticleLoaded = true;
    acceptedRecordAccess_ = result.access || {canEdit: false};

    /* Tombol Buka menampilkan detail dan memindahkan daftar ke bawah. */
    setAcceptedArticleView_(true);

    updateAcceptedInvoiceAvailability();
updateFinalStatusAvailability();

    document.getElementById(
      'acceptedArticleId'
    ).readOnly = true;

    document.getElementById(
      'saveAcceptedArticleButton'
    ).textContent =
      'Perbarui Article Accepted';

    updateAcceptedFinancialPreview();
    updateLaaStatusAvailability();

const acceptedForm =
  document.getElementById(
    'acceptedArticleForm'
  );

if (acceptedForm) {
  acceptedForm.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

updateAcceptedPublishedLock_();
updateAcceptedClosureAvailability_();
applyAcceptedRecordAccess_();

const acceptedIsPublished = String(data.finalArticleStatus || '').toUpperCase() === 'PUBLISH';
const acceptedIsAdmin = Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin);
[
  ['acceptedCopyeditor', data.copyeditor],
  ['acceptedLayoutEditor', data.layoutEditor],
  ['acceptedMetadataEditor', data.metadataEditor]
].forEach(function (item) {
  const field = document.getElementById(item[0]);
  if (!field) return;
  field.disabled = acceptedIsPublished ? !(acceptedIsAdmin && !item[1]) : false;
});
const productionSaveButton = document.getElementById('saveAcceptedProductionEditorsButton');
if (productionSaveButton) {
  productionSaveButton.disabled = acceptedIsPublished
    ? !(acceptedIsAdmin && !acceptedProductionEditorsPersisted_)
    : false;
}
if (acceptedIsPublished && !acceptedProductionEditorsPersisted_) {
  showToast(
    acceptedIsAdmin
      ? 'Data editor produksi artikel PUBLISH belum lengkap. Lengkapi seluruh editor lalu simpan penugasan.'
      : 'Data editor produksi artikel PUBLISH belum lengkap dan perlu diperbaiki oleh Admin.',
    'error'
  );
}

    showToast(
      (acceptedRecordAccess_.canEdit || acceptedRecordAccess_.canEditLaa)
        ? 'Data Article Accepted berhasil ditampilkan.'
        : (acceptedRecordAccess_.readOnlyMessage || 'Data ditampilkan dalam mode baca.'),
      (acceptedRecordAccess_.canEdit || acceptedRecordAccess_.canEditLaa) ? 'success' : 'info'
    );
  } catch (error) {
    showToast(
      error && error.message
        ? error.message
        : 'Article ID tidak ditemukan.',
      'error'
    );
  } finally {
    hideLoading();
  }
}

function updateAcceptedOjsWorkflowLinks_(articleId) {
  const host = document.getElementById('acceptedOjsWorkflowLinks');
  const copyeditLink = document.getElementById('acceptedOjsCopyeditLink');
  const productionLink = document.getElementById('acceptedOjsProductionLink');

  if (!host || !copyeditLink || !productionLink) return;

  const normalizedArticleId = String(articleId || '').trim();
  if (!normalizedArticleId) {
    copyeditLink.removeAttribute('href');
    productionLink.removeAttribute('href');
    host.hidden = true;
    return;
  }

  const encodedArticleId = encodeURIComponent(normalizedArticleId);
  const workflowBase =
    'https://journal.scadindependent.org/index.php/jipeuradeun/workflow/index/' +
    encodedArticleId + '/';

  copyeditLink.href = workflowBase + '4';
  productionLink.href = workflowBase + '5';
  host.hidden = false;
}

function handleAcceptedProductionEditorChange_() {
  acceptedProductionEditorsPersisted_ = false;
  updateFinalStatusAvailability();
}

async function saveAcceptedProductionEditors_() {
  if (!acceptedArticleLoaded) {
    showToast('Tampilkan Article ID terlebih dahulu.', 'error');
    return;
  }
  showLoading('Menyimpan penugasan editor...');
  try {
    const result = await callServer('saveAcceptedProductionEditors', {
      articleId: getInputValue_('acceptedArticleId'),
      copyeditor: getInputValue_('acceptedCopyeditor'),
      layoutEditor: getInputValue_('acceptedLayoutEditor'),
      metadataEditor: getInputValue_('acceptedMetadataEditor')
    });
    acceptedProductionEditorsPersisted_ = Boolean(
      getInputValue_('acceptedCopyeditor') &&
      getInputValue_('acceptedLayoutEditor') &&
      getInputValue_('acceptedMetadataEditor')
    );
    updateFinalStatusAvailability();
    showToast(result.message, 'success');
    financeManagementState_.honorariumLoaded = false;
  } catch (error) {
    showToast(error && error.message ? error.message : 'Penugasan editor gagal disimpan.', 'error');
  } finally {
    hideLoading();
  }
}

function updateAcceptedFinancialPreview() {
  const totalApcText =
    getInputValue_('acceptedTotalApc');

  const taxAmountText =
    getInputValue_('acceptedTaxAmount');

  if (!totalApcText && !taxAmountText) {
    setInputValue_(
      'acceptedTotalAmount',
      ''
    );
    return;
  }

  const totalApc =
    Number(totalApcText || 0);

  const taxAmount =
    Number(taxAmountText || 0);

  setInputValue_(
    'acceptedTotalAmount',
    totalApc + taxAmount
  );
}

function updateLaaStatusAvailability() {
  const referenceNumber =
    getInputValue_(
      'acceptedLaaReferenceNumber'
    );

  const statusField =
    document.getElementById(
      'acceptedLaaStatus'
    );

  if (!statusField) {
    return;
  }

  const referenceField = document.getElementById(
    'acceptedLaaReferenceNumber'
  );
  const linkField = document.getElementById('acceptedLaaLink');
  const sendButton = document.getElementById('acceptedSendLaaButton');
  const adminCorrectionButton = document.getElementById('acceptedAdminSaveLaaCorrectionButton');
  const apcStatus = String(
    getInputValue_('acceptedApcStatus') || ''
  ).trim().toUpperCase();
  const canEditLaa = Boolean(
    internalAuthState_.user && internalAuthState_.user.canEditLaa &&
    acceptedRecordAccess_ && acceptedRecordAccess_.canEditLaa
  );
  const finalStatus = String(getInputValue_('acceptedFinalStatus') || '').toUpperCase();
  const closure = String(getInputValue_('acceptedArticleClosureStatus') || '').toUpperCase();
  const laaAllowed = acceptedArticleLoaded && apcStatus === 'LUNAS' &&
    canEditLaa && finalStatus !== 'PUBLISH' &&
    closure !== 'WITHDRAWN' && closure !== 'CANCELLED';
  const sent = String(statusField.value || '').toUpperCase() === 'LAA SENT';
  const adminCanCorrectSentLaa = sent && acceptedArticleLoaded &&
    apcStatus === 'LUNAS' && Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin);

  if (referenceField) {
    const referenceLocked = !(adminCanCorrectSentLaa || (laaAllowed && !sent));
    referenceField.disabled = referenceLocked;
    referenceField.classList.toggle('financial-field-locked', referenceLocked);
  }
  statusField.disabled = true;
  statusField.classList.add('financial-field-locked');
  if (linkField) linkField.disabled = !(adminCanCorrectSentLaa || (laaAllowed && !sent));
  if (sendButton) sendButton.disabled = !laaAllowed || !referenceNumber ||
    referenceNumber !== acceptedPersistedLaaReferenceNumber_ ||
    !String(linkField && linkField.value || '').trim() ||
    sent;
  if (adminCorrectionButton) {
    adminCorrectionButton.hidden = !adminCanCorrectSentLaa;
    adminCorrectionButton.disabled = !adminCanCorrectSentLaa || !referenceNumber ||
      !String(linkField && linkField.value || '').trim();
  }

  const sentOption = Array.from(
    statusField.options
  ).find(function (option) {
    return option.value === 'LAA SENT';
  });

  if (sentOption) {
    sentOption.disabled = true;
  }

  /* LAA SENT yang sudah tersimpan tidak boleh diubah dari antarmuka. */
}

async function sendAcceptedLaa_() {
  if (!acceptedArticleLoaded) {
    showToast('Pilih Article ID dan klik Show Data terlebih dahulu.', 'error');
    return;
  }
  updateLaaStatusAvailability();
  const button = document.getElementById('acceptedSendLaaButton');
  if (!button || button.disabled) {
    showToast('APCs Status LUNAS, nomor LAA tersimpan, dan Link LAA wajib tersedia.', 'error');
    return;
  }
  const articleId = getInputValue_('acceptedArticleId');
  const email = getInputValue_('acceptedEmail');
  const link = getInputValue_('acceptedLaaLink');
  if (!await showApplicationConfirmation_({title: 'PERINGATAN!',
    message: 'Kirim LAA ke ' + email + '?\n\nLink LAA: ' + link,
    confirmLabel: 'Ya, Kirim LAA', cancelLabel: 'Batal'})) return;
  button.disabled = true;
  showLoading('Mengirim LAA dari akun utama...');
  try {
    const result = await callServer('sendAcceptedLaa', {articleId: articleId, laaLink: link});
    setInputValue_('acceptedLaaStatus', result.laaStatus);
    setInputValue_('acceptedLaaLink', result.laaLink);
    updateLaaStatusAvailability();
    pageRefreshNeeded_.articleAccepted = true;
    pageRefreshNeeded_.editorProcess = true;
    pageRefreshNeeded_.dashboard = true;
    reportsDashboardState_.loaded = false;
    showToast(result.message, 'success');
  } catch (error) {
    showToast(error && error.message ? error.message : 'LAA gagal dikirim.', 'error');
  } finally {
    updateLaaStatusAvailability();
    hideLoading();
  }
}

async function saveAdminSentLaaCorrection_() {
  const articleId = getInputValue_('acceptedArticleId');
  const reference = getInputValue_('acceptedLaaReferenceNumber');
  const link = getInputValue_('acceptedLaaLink');
  if (!(internalAuthState_.user && internalAuthState_.user.isAdmin) ||
      getInputValue_('acceptedLaaStatus').toUpperCase() !== 'LAA SENT') {
    showToast('Koreksi LAA terkirim hanya tersedia untuk Admin.', 'error');
    return;
  }
  if (!reference || !/^https:\/\//i.test(link)) {
    showToast('Nomor LAA dan Link LAA HTTPS yang valid wajib diisi.', 'error');
    return;
  }
  if (!await showApplicationConfirmation_({title: 'PERINGATAN!',
    message: 'Simpan koreksi LAA? Status tetap LAA SENT. ' +
      'Email yang sudah diterima penulis tidak akan berubah atau dikirim ulang.',
    confirmLabel: 'Ya, Simpan Koreksi', cancelLabel: 'Batal'})) return;
  showLoading('Menyimpan koreksi LAA oleh Admin...');
  try {
    const result = await callServer('correctSentLaaMetadata', {
      articleId: articleId, laaReferenceNumber: reference, laaLink: link
    });
    pageRefreshNeeded_.articleAccepted = true;
    pageRefreshNeeded_.dashboard = true;
    reportsDashboardState_.loaded = false;
    showToast(result.message, 'success');
  } catch (error) {
    showToast(error && error.message ? error.message : 'Koreksi LAA gagal.', 'error');
  } finally {
    updateLaaStatusAvailability();
    hideLoading();
  }
}

async function submitAcceptedArticle(event) {
  event.preventDefault();

  if (!acceptedArticleLoaded) {
    showToast(
      'Masukkan Article ID dan klik Show Data terlebih dahulu.',
      'error'
    );
    return;
  }

  const form =
    document.getElementById(
      'acceptedArticleForm'
    );

  if (!form.reportValidity()) {
    return;
  }

  const persistedFinalStatus =
  String(
    acceptedPersistedFinalStatus || ''
  )
    .trim()
    .toUpperCase();

const requestedFinalStatus =
  String(
    getInputValue_(
      'acceptedFinalStatus'
    ) || ''
  )
    .trim()
    .toUpperCase();

if (requestedFinalStatus === 'PUBLISH' && !acceptedProductionEditorsPersisted_) {
  showToast(
    'Artikel belum dapat dipublikasikan. Simpan penugasan Copyeditor, ProEd/Layout Editor, dan Metadata Editor terlebih dahulu.',
    'error'
  );
  return;
}

if (
  persistedFinalStatus === 'IN PRESS' &&
  requestedFinalStatus === 'ACCEPTED' &&
  !(internalAuthState_.user && internalAuthState_.user.isAdmin)
) {
  showToast(
    'PERINGATAN: Article yang sudah IN PRESS tidak dapat dikembalikan ke status sebelumnya.',
    'error'
  );

  setInputValue_(
    'acceptedFinalStatus',
    'IN PRESS'
  );

  return;
}

const finalStatusCorrectionReason = getInputValue_('acceptedFinalStatusCorrectionReason');
if (persistedFinalStatus === 'PUBLISH' && requestedFinalStatus !== 'PUBLISH' &&
    !finalStatusCorrectionReason) {
  showToast('Final Status Correction Reason wajib diisi oleh Admin.', 'error');
  return;
}

  const laaReferenceNumber =
    getInputValue_(
      'acceptedLaaReferenceNumber'
    );

  const laaStatus =
    getInputValue_('acceptedLaaStatus');

  if (
    laaStatus === 'LAA SENT' &&
    !laaReferenceNumber
  ) {
    showToast(
      'LAA Reference Number wajib diisi untuk LAA SENT.',
      'error'
    );
    return;
  }

  const articleClosureStatus =
  getInputValue_(
    'acceptedArticleClosureStatus'
  ) || 'ACTIVE';

const closureReason =
  getInputValue_(
    'acceptedClosureReason'
  );

if (
  (
    articleClosureStatus === 'WITHDRAWN' ||
    articleClosureStatus === 'CANCELLED'
  ) &&
  !closureReason
) {
  showToast(
    'Closure Reason wajib diisi untuk status WITHDRAWN atau CANCELLED.',
    'error'
  );

  document.getElementById(
    'acceptedClosureReason'
  ).focus();

  return;
}

  const payload = {
    articleId:
      getInputValue_('acceptedArticleId'),

    apcPolicy:
      getInputValue_('acceptedApcPolicy'),

      invoiceNumber:
  getInputValue_(
    'acceptedInvoiceNumber'
  ),

    totalApc:
      getInputValue_('acceptedTotalApc'),

    taxAmount:
      getInputValue_('acceptedTaxAmount'),

    laaReferenceNumber:
      laaReferenceNumber,

    laaStatus:
      laaStatus,
    laaLink:
      getInputValue_('acceptedLaaLink'),

    finalArticleStatus:
      getInputValue_('acceptedFinalStatus'),

    finalStatusCorrectionReason:
      finalStatusCorrectionReason,

    articleClosureStatus:
      articleClosureStatus,

    closureReason:
    closureReason
  };

  if (!(internalAuthState_.user && internalAuthState_.user.canAccessFinancial)) {
    delete payload.totalApc;
    delete payload.taxAmount;
  }

  showLoading(
    'Menyimpan Article Accepted...'
  );

  try {
    const result = await callServer(
      'saveAcceptedArticle',
      payload
    );

    showToast(
      result.message,
      'success'
    );

    acceptedPersistedFinalStatus = String(result.finalArticleStatus || requestedFinalStatus);
    acceptedPersistedLaaReferenceNumber_ = String(laaReferenceNumber || '').trim();
    acceptedPersistedClosureStatus = articleClosureStatus;
    setInputValue_('acceptedApcStatus', result.apcStatus || getInputValue_('acceptedApcStatus'));
    setInputValue_('acceptedFinalStatus', result.finalArticleStatus || requestedFinalStatus);
    if (result.totalAmount !== undefined) setInputValue_('acceptedTotalAmount', result.totalAmount);
    if (result.paidOnDate !== undefined) setInputValue_('acceptedPaidOnDate', result.paidOnDate);
    updateAcceptedInvoiceAvailability();
    updateLaaStatusAvailability();
    updateAcceptedPublishedLock_();
    updateAcceptedClosureAvailability_();
    applyAcceptedRecordAccess_();
    await refreshAcceptedLatestRecords_();

    pageRefreshNeeded_.dashboard = true;
    pageRefreshNeeded_.editorProcess = true;
    pageRefreshNeeded_.editionMapping = true;
    financeManagementState_.honorariumLoaded = false;
  } catch (error) {
    showToast(
      error && error.message
        ? error.message
        : 'Article Accepted gagal disimpan.',
      'error'
    );
  } finally {
    hideLoading();
  }
}

function resetAcceptedArticleForm() {
  const form = document.getElementById(
    'acceptedArticleForm'
  );

  if (!form) {
    return;
  }

  form.reset();
  acceptedArticleLoaded = false;
  acceptedPersistedFinalStatus = '';
  acceptedPersistedLaaReferenceNumber_ = '';
  acceptedPersistedClosureStatus = '';
  acceptedProductionEditorsPersisted_ = false;
  updateAcceptedOjsWorkflowLinks_('');

  const articleIdInput =
    document.getElementById(
      'acceptedArticleId'
    );

  if (articleIdInput) {
    articleIdInput.readOnly = false;
    articleIdInput.focus();
  }

  const saveButton =
    document.getElementById(
      'saveAcceptedArticleButton'
    );

  if (saveButton) {
    saveButton.textContent =
      'Simpan Article Accepted';
  }

  setInputValue_(
    'acceptedApcStatus',
    'BELUM INVOICE'
  );

  setInputValue_(
    'acceptedPaymentConfirmationStatus',
    ''
  );

setInputValue_(
  'acceptedFinalStatus',
  ''
);

  updateAcceptedFinancialPreview();
  updateAcceptedInvoiceAvailability();
  updateFinalStatusAvailability();
  updateAcceptedPublishedLock_();
  updateAcceptedClosureAvailability_();
}

function handleAcceptedInvoiceChange() {
  updateAcceptedInvoiceAvailability();
  updateAcceptedFinancialPreview();
  updateFinalStatusAvailability();
}

function updateAcceptedInvoiceAvailability() {
  const invoiceNumber =
    getInputValue_('acceptedInvoiceNumber');

  const apcStatus =
    getInputValue_('acceptedApcStatus');

  const paymentStatus =
    getInputValue_(
      'acceptedPaymentConfirmationStatus'
    );

  const paymentLocked =
    apcStatus === 'LUNAS' ||
    paymentStatus === 'VERIFIED';

  const canEditFinancial = Boolean(
    internalAuthState_.user && internalAuthState_.user.canEditFinancial
  );

  const invoiceField =
    document.getElementById(
      'acceptedInvoiceNumber'
    );

  const totalApcField =
    document.getElementById(
      'acceptedTotalApc'
    );

  const taxAmountField =
    document.getElementById(
      'acceptedTaxAmount'
    );

  const totalAmountField =
    document.getElementById(
      'acceptedTotalAmount'
    );

  if (invoiceField) {
    invoiceField.readOnly = paymentLocked || !canEditFinancial;
    invoiceField.classList.toggle(
      'financial-field-locked',
      paymentLocked || !canEditFinancial
    );
  }

  const amountsAllowed =
    Boolean(invoiceNumber) && !paymentLocked && canEditFinancial;

  if (totalApcField) {
    totalApcField.disabled = !amountsAllowed;
  }

  if (taxAmountField) {
    taxAmountField.disabled = !amountsAllowed;
  }

  if (!invoiceNumber && !paymentLocked) {
    if (totalApcField) {
      totalApcField.value = '';
    }

    if (taxAmountField) {
      taxAmountField.value = '';
    }

    if (totalAmountField) {
      totalAmountField.value = '';
    }

    setInputValue_(
      'acceptedApcStatus',
      'BELUM INVOICE'
    );

    setInputValue_(
      'acceptedFinalStatus',
      'ACCEPTED'
    );
  } else if (!paymentLocked) {
    setInputValue_(
      'acceptedApcStatus',
      'BELUM BAYAR'
    );

    setInputValue_(
      'acceptedFinalStatus',
      'ACCEPTED'
    );
  }
}

function updateAcceptedPublishedLock_() {
  const persistedFinalStatus = String(
    acceptedPersistedFinalStatus || ''
  )
    .trim()
    .toUpperCase();

  const persistedClosureStatus = String(
    acceptedPersistedClosureStatus || ''
  )
    .trim()
    .toUpperCase();

  const published =
    acceptedArticleLoaded &&
    persistedFinalStatus === 'PUBLISH';

  const isAdmin = Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin);

  const articleClosed =
    acceptedArticleLoaded &&
    (
      persistedClosureStatus === 'WITHDRAWN' ||
      persistedClosureStatus === 'CANCELLED'
    );

  const recordLocked =
    (published && !isAdmin) || articleClosed;

  const editableFieldIds = [
    'acceptedApcPolicy',
    'acceptedInvoiceNumber',
    'acceptedTotalApc',
    'acceptedTaxAmount',
    'acceptedLaaReferenceNumber',
    'acceptedLaaStatus',
    'acceptedFinalStatus',
    'acceptedArticleClosureStatus',
    'acceptedClosureReason'
  ];

  editableFieldIds.forEach(function (fieldId) {
    const field =
      document.getElementById(fieldId);

    if (!field) {
      return;
    }

    if (published && isAdmin && fieldId !== 'acceptedFinalStatus') {
      field.disabled = true;
      field.dataset.articleLocked = 'true';
      return;
    }

    if (recordLocked) {
      field.dataset.articleLocked = 'true';
      field.disabled = true;
    } else if (
      field.dataset.articleLocked === 'true'
    ) {
      field.disabled = false;
      delete field.dataset.articleLocked;
    }
  });

  const saveButton =
    document.getElementById(
      'saveAcceptedArticleButton'
    );

  if (saveButton) {
    saveButton.disabled = recordLocked;

    saveButton.textContent = published && !isAdmin
      ? 'Article Published'
      : published && isAdmin
        ? 'Simpan Koreksi Admin'
      : articleClosed
        ? 'Article Closed'
        : 'Perbarui Article Accepted';
  }

  if (!recordLocked && !published) {
    updateAcceptedInvoiceAvailability();
    updateFinalStatusAvailability();
    updateLaaStatusAvailability();
    updateAcceptedClosureAvailability_();
  }
  updateFinalStatusCorrectionAvailability_();
  updateLaaStatusAvailability();
}

function updateFinalStatusAvailability() {
  const finalStatusField =
    document.getElementById(
      'acceptedFinalStatus'
    );

  if (!finalStatusField) {
    return;
  }

  if (!acceptedArticleLoaded) {
    finalStatusField.value = '';
    finalStatusField.disabled = true;
    return;
  }

  const apcStatus =
    getInputValue_('acceptedApcStatus');

  const publicationPlan = getInputValue_('acceptedPublicationPlan');
  const isAdmin = Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin);
  const persistedPublished = String(acceptedPersistedFinalStatus || '').trim().toUpperCase() === 'PUBLISH';
  const publishOption = Array.from(finalStatusField.options || []).find(function (option) {
    return String(option.value || '').trim().toUpperCase() === 'PUBLISH';
  });
  if (publishOption) {
    const productionEditorsComplete = Boolean(
      getInputValue_('acceptedCopyeditor') &&
      getInputValue_('acceptedLayoutEditor') &&
      getInputValue_('acceptedMetadataEditor') &&
      acceptedProductionEditorsPersisted_
    );
    publishOption.disabled =
      (!publicationPlan || !productionEditorsComplete) && !persistedPublished;
    publishOption.title = publishOption.disabled
      ? (!publicationPlan
          ? 'Tentukan Publication Plan terlebih dahulu.'
          : 'Simpan penugasan Copyeditor, ProEd/Layout Editor, dan Metadata Editor terlebih dahulu.')
      : '';
  }

  if (persistedPublished) {
    finalStatusField.disabled = !isAdmin;
    updateFinalStatusCorrectionAvailability_();
    return;
  }

  if (apcStatus === 'LUNAS') {
    finalStatusField.disabled = false;

    if (
      finalStatusField.value !== 'PUBLISH'
    ) {
      finalStatusField.value = 'IN PRESS';
    }
  } else {
    finalStatusField.value = 'ACCEPTED';
    finalStatusField.disabled = true;
  }
}

function handleAcceptedClosureStatusChange() {
  updateAcceptedClosureAvailability_();
}

function updateAcceptedClosureAvailability_() {
  const closureStatusField =
    document.getElementById(
      'acceptedArticleClosureStatus'
    );

  const closureReasonField =
    document.getElementById(
      'acceptedClosureReason'
    );

  const closedOnDateField =
    document.getElementById(
      'acceptedClosedOnDate'
    );

  if (
    !closureStatusField ||
    !closureReasonField ||
    !closedOnDateField
  ) {
    return;
  }

  const apcStatus = String(
    getInputValue_('acceptedApcStatus') || ''
  )
    .trim()
    .toUpperCase();

  const finalStatus = String(
    getInputValue_('acceptedFinalStatus') || ''
  )
    .trim()
    .toUpperCase();

  const selectedClosureStatus = String(
    closureStatusField.value || ''
  )
    .trim()
    .toUpperCase();

  const persistedClosureStatus = String(
    acceptedPersistedClosureStatus || ''
  )
    .trim()
    .toUpperCase();

  const persistedTerminal =
    persistedClosureStatus === 'WITHDRAWN' ||
    persistedClosureStatus === 'CANCELLED';

  const closureLocked =
    !acceptedArticleLoaded ||
    apcStatus === 'LUNAS' ||
    finalStatus === 'PUBLISH' ||
    persistedTerminal;

  const closureReasonRequired =
    selectedClosureStatus === 'WITHDRAWN' ||
    selectedClosureStatus === 'CANCELLED';

  closureStatusField.disabled =
    closureLocked;

  closureReasonField.disabled =
    closureLocked ||
    !closureReasonRequired;

  closureReasonField.required =
    !closureLocked &&
    closureReasonRequired;

  if (
    !closureReasonRequired &&
    !closureLocked
  ) {
    closureReasonField.value = '';
    closedOnDateField.value = '';
  }
}

let paymentVerificationRecords = [];

async function renderPaymentVerificationPage(force) {
  const container = document.getElementById(
    'paymentVerificationContent'
  );

  if (!container) {
    return;
  }

  if (
    !(internalAuthState_.user && internalAuthState_.user.canAccessPaymentVerification)
  ) {
    container.innerHTML = '';
    paymentVerificationRecords = [];
    return;
  }

  if (financeManagementState_.paymentLoaded && !force) {
    return;
  }

  container.innerHTML = `
    <div class="content-card">
      <p class="empty-state">
        Memuat data Payment Verification...
      </p>
    </div>
  `;

  try {
    const result = await callServer(
      'getPaymentVerificationPageData',
      Boolean(force), financeManagementState_.paymentFilters
    );

    financeManagementState_.paymentData = result;
    paymentVerificationRecords = (result.records || []).concat(result.verifiedRecords || []);
    financeManagementState_.paymentLoaded = true;
    
    const verificationOptions = (
  result.verificationStatuses || []
)
  .filter(function (status) {
    return status !== 'SUBMITTED';
  })
  .map(function (status) {
    return `
      <option value="${escapeHtml(status)}">
        ${escapeHtml(status)}
      </option>
    `;
  })
  .join('');

    container.innerHTML = `
      <div
        id="paymentVerificationDetailCard"
        class="content-card" hidden>

        <div class="card-heading">
          <div>
            <h3>Detail Payment Confirmation</h3>
            <p>
              Klik Periksa pada tabel untuk menampilkan
              rincian pembayaran.
            </p>
          </div>
          <button type="button" class="primary-button" onclick="returnToPaymentVerificationList_()">Kembali ke Daftar</button>
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label>Payment Confirmation Code</label>
            <input
              type="text"
              id="paymentVerificationCode"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Verification Status Saat Ini</label>
            <input
              type="text"
              id="paymentCurrentStatus"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Article ID</label>
            <input
              type="text"
              id="paymentVerificationArticleId"
              class="form-control"
              readonly>
          </div>

          <div class="form-group full-width">
            <label>Title</label>
            <textarea
              id="paymentVerificationTitle"
              class="form-control metadata-textarea"
              rows="2"
              readonly></textarea>
          </div>

          <div class="form-group">
            <label>Submitted Invoice Number</label>
            <input
              type="text"
              id="paymentSubmittedInvoice"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Expected Invoice Number</label>
            <input
              type="text"
              id="paymentExpectedInvoice"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Payer Name</label>
            <input
              type="text"
              id="paymentPayerName"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Payment Date</label>
            <input
              type="text"
              id="paymentDateDisplay"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Amount Paid</label>
            <input
              type="text"
              id="paymentAmountPaid"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Expected Total Amount</label>
            <input
              type="text"
              id="paymentExpectedAmount"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Payment Via</label>
            <input
              type="text"
              id="paymentVia"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Bank Name/Pay App</label>
            <input
              type="text"
              id="paymentBankName"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Article ID Validation</label>
            <input
              type="text"
              id="paymentArticleFound"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Invoice Validation</label>
            <input
              type="text"
              id="paymentInvoiceMatch"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Amount Validation</label>
            <input
              type="text"
              id="paymentAmountMatch"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Submitted on Date</label>
            <input
              type="text"
              id="paymentSubmittedOnDate"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Current APCs Status</label>
            <input
              type="text"
              id="paymentCurrentApcStatus"
              class="form-control"
              readonly>
          </div>

          <div class="form-group">
            <label>Current Final Article Status</label>
            <input
              type="text"
              id="paymentCurrentFinalStatus"
              class="form-control"
              readonly>
          </div>
        </div>

        <div class="form-group">
          <label>Verification Notes Sebelumnya</label>
          <textarea
            id="paymentExistingNotes"
            class="form-control"
            rows="3"
            readonly></textarea>
        </div>

        <div class="form-grid">
  <div class="form-group">
    <label>New Verification Status</label>
    <select
      id="paymentNewVerificationStatus"
      class="form-control">
      <option value="">
        Pilih Verification Status
      </option>
      ${verificationOptions}
    </select>
  </div>

  <div class="form-group">
    <label>Verification Notes</label>
    <textarea
      id="paymentVerificationNotes"
      class="form-control"
      rows="3"
      placeholder="Masukkan catatan verifikasi"></textarea>
  </div>
</div>

        <div class="button-row">
        <button
         type="button"
         class="primary-button"
         onclick="submitPaymentVerification()">
         Simpan Verifikasi
        </button>

          <a
            id="paymentProofLink"
            class="secondary-button"
            href="#"
            target="_blank"
            rel="noopener noreferrer"
            style="display:none;">
            Buka Bukti Pembayaran
          </a>

          <button
            type="button"
            class="secondary-button"
            onclick="resetPaymentVerificationDetails()">
            Bersihkan Detail
          </button>
        </div>
      </div>

      <div id="paymentLatestListCard" class="content-card">
        <div class="card-heading">
          <div><h3>Daftar Payment Confirmation Terbaru</h3>
            <p>Kiriman yang masih perlu diperiksa atau direvisi.</p></div>
          <button type="button" class="secondary-button" onclick="renderPaymentVerificationPage(true)">Muat Ulang</button>
        </div>
        <div id="paymentLatestListHost">${renderFinancePaymentList_('latest', result)}</div>
      </div>
      <div id="paymentVerifiedListCard" class="content-card">
        <div class="card-heading"><div><h3>Daftar Payment Verified</h3>
          <p>Pembayaran VERIFIED untuk artikel yang belum PUBLISH.</p></div></div>
        <div id="paymentVerifiedListHost">${renderFinancePaymentList_('verified', result)}</div>
      </div>
    `;
    const detailCard = document.getElementById('paymentVerificationDetailCard');
    const latestCard = document.getElementById('paymentLatestListCard');
    if (detailCard && latestCard) container.insertBefore(latestCard, detailCard);

    if (!(internalAuthState_.user && internalAuthState_.user.canEditPaymentVerification)) {
      ['paymentNewVerificationStatus', 'paymentVerificationNotes'].forEach(function (id) {
        const field = document.getElementById(id);
        if (field) field.disabled = true;
      });
      const saveButton = container.querySelector(
        'button[onclick="submitPaymentVerification()"]'
      );
      if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = 'Hanya Lihat';
      }
    }
  } catch (error) {
    financeManagementState_.paymentLoaded = false;
    container.innerHTML = `
      <div class="content-card">
        <p class="empty-state">
          Gagal memuat data Payment Verification.
        </p>
      </div>
    `;

    showToast(
      error && error.message
        ? error.message
        : 'Data Payment Verification gagal dimuat.',
      'error'
    );
  }
}
function renderPaymentVerificationRecords(records, emptyMessage) {
  if (!records.length) return '<p class="empty-state">' +
    escapeHtml(emptyMessage || 'Belum ada Payment Confirmation yang dikirim.') + '</p>';

  const rows = records.map(function (record) {
    let validationStatus = 'Sesuai';

    if (!record.articleFound) {
      validationStatus =
        'Article ID tidak ditemukan';
    } else if (!record.invoiceMatches) {
      validationStatus =
        'Invoice tidak sesuai';
    } else if (!record.amountMatches) {
      validationStatus =
        'Nominal tidak sesuai';
    }

    return `
      <tr>
        <td>
          <strong>
            ${escapeHtml(record.confirmationCode)}
          </strong>
        </td>

        <td>
          ${escapeHtml(record.articleId)}
        </td>

        <td>
          ${escapeHtml(record.invoiceNumber)}
        </td>

        <td>
          ${escapeHtml(record.amountPaidDisplay)}
        </td>

        <td>
          ${escapeHtml(record.submittedOnDate)}
        </td>

        <td>
          ${escapeHtml(record.verificationStatus)}
          ${record.needsReview ? '<span class="finance-status-alert">Perlu Pemeriksaan</span>' : ''}
        </td>

        <td>
          ${escapeHtml(validationStatus)}
        </td>

        <td>
          <button
            type="button"
            class="secondary-button"
            data-confirmation-code="${
              escapeHtml(record.confirmationCode)
            }"
            onclick="openPaymentVerification(
              this.dataset.confirmationCode
            )">
            Periksa
          </button>
          ${record.receiptAvailable ? `<button type="button" class="primary-button compact-action-button"
            data-confirmation-code="${escapeHtml(record.confirmationCode)}"
            onclick="downloadPaymentReceipt_(this.dataset.confirmationCode)">Download Receipt</button>` : ''}
          ${record.receiptAvailable && String(record.verificationStatus || '').toUpperCase() === 'VERIFIED' &&
            internalAuthState_.user && internalAuthState_.user.canEditPaymentVerification ?
            `<button type="button" class="secondary-button compact-action-button"
              data-confirmation-code="${escapeHtml(record.confirmationCode)}"
              onclick="regeneratePaymentReceipt_(this.dataset.confirmationCode)">Regenerate Receipt</button>` : ''}
          ${!record.receiptAvailable && String(record.verificationStatus || '').toUpperCase() === 'VERIFIED' &&
            internalAuthState_.user && internalAuthState_.user.canEditPaymentVerification ?
            `<button type="button" class="secondary-button compact-action-button"
              data-confirmation-code="${escapeHtml(record.confirmationCode)}"
              onclick="generatePaymentReceipt_(this.dataset.confirmationCode)">Generate Receipt</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="table-wrapper sticky-id-table-wrapper finance-seven-row-table">
      <table class="data-table sticky-article-id-second">
        <thead>
          <tr>
            <th>Confirmation Code</th>
            <th>Article ID</th>
            <th>Invoice Number</th>
            <th>Amount Paid</th>
            <th>Submitted on Date</th>
            <th>Status</th>
            <th>Validasi</th>
            <th>Tindakan</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

async function downloadPaymentReceipt_(confirmationCode) {
  showLoading('Menyiapkan Payment Receipt...');
  try {
    const result = await callServer('downloadPaymentReceipt', confirmationCode);
    if (!result || !result.base64) throw new Error('Payment Receipt tidak berhasil disiapkan.');
    const blob = base64ToDownloadBlob_(result.base64, result.mimeType || 'application/pdf');
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = result.fileName || 'JIP-Payment-Receipt.pdf';
    anchor.style.display = 'none'; document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function generatePaymentReceipt_(confirmationCode) {
  const confirmed = await showInvoiceWarningDialog_(
    'Buat Payment Receipt untuk pembayaran VERIFIED ini?', 'Generate Receipt');
  if (!confirmed) return;
  showLoading('Membuat Payment Receipt...');
  try {
    const result = await callServer('generatePaymentReceipt', confirmationCode, false);
    showToast(result.message, 'success');
    financeManagementState_.paymentLoaded = false;
    await renderPaymentVerificationPage(true);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function regeneratePaymentReceipt_(confirmationCode) {
  const confirmed = await showInvoiceWarningDialog_(
    'Buat ulang PDF Payment Receipt dengan desain terbaru? Nomor receipt dan kode verifikasi tetap dipertahankan.',
    'Regenerate Receipt');
  if (!confirmed) return;
  showLoading('Membuat ulang Payment Receipt...');
  try {
    const result = await callServer('generatePaymentReceipt', confirmationCode, true);
    showToast(result.message, 'success');
    financeManagementState_.paymentLoaded = false;
    await renderPaymentVerificationPage(true);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}
function openPaymentVerification(
  confirmationCode
) {
  const record = paymentVerificationRecords
    .find(function (item) {
      return (
        item.confirmationCode ===
        confirmationCode
      );
    });

  if (!record) {
    showToast(
      'Data Payment Confirmation tidak ditemukan.',
      'error'
    );
    return;
  }

  setInputValue_(
    'paymentVerificationCode',
    record.confirmationCode
  );

  setInputValue_(
    'paymentCurrentStatus',
    record.verificationStatus
  );

  updatePaymentVerificationLock_(
  record.verificationStatus
  );

  setInputValue_(
    'paymentVerificationArticleId',
    record.articleId
  );

  setInputValue_(
    'paymentVerificationTitle',
    record.title
  );

  setInputValue_(
    'paymentSubmittedInvoice',
    record.invoiceNumber
  );

  setInputValue_(
    'paymentExpectedInvoice',
    record.expectedInvoiceNumber
  );

  setInputValue_(
    'paymentPayerName',
    record.payerName
  );

  setInputValue_(
    'paymentDateDisplay',
    record.paymentDateDisplay
  );

  setInputValue_(
    'paymentAmountPaid',
    record.amountPaidDisplay
  );

  setInputValue_(
    'paymentExpectedAmount',
    record.expectedTotalAmountDisplay
  );

  setInputValue_(
    'paymentVia',
    record.paymentVia
  );

  setInputValue_(
    'paymentBankName',
    record.bankName
  );

  setInputValue_(
    'paymentArticleFound',
    record.articleFound
      ? 'DITEMUKAN'
      : 'TIDAK DITEMUKAN'
  );

  setInputValue_(
    'paymentInvoiceMatch',
    record.invoiceMatches
      ? 'SESUAI'
      : 'TIDAK SESUAI'
  );

  setInputValue_(
    'paymentAmountMatch',
    record.amountMatches
      ? 'SESUAI'
      : 'TIDAK SESUAI'
  );

  setInputValue_(
    'paymentSubmittedOnDate',
    record.submittedOnDate
  );

  setInputValue_(
    'paymentCurrentApcStatus',
    record.currentApcStatus
  );

  setInputValue_(
    'paymentCurrentFinalStatus',
    record.currentFinalStatus
  );

  setInputValue_(
    'paymentExistingNotes',
    record.verificationNotes
  );

  setInputValue_(
  'paymentNewVerificationStatus',
  record.verificationStatus === 'SUBMITTED'
    ? ''
    : record.verificationStatus
);

setInputValue_(
  'paymentVerificationNotes',
  record.verificationNotes
);

  const proofLink =
    document.getElementById(
      'paymentProofLink'
    );

  if (proofLink) {
    if (record.proofFileUrl) {
      proofLink.href = record.proofFileUrl;
      proofLink.style.display =
        'inline-flex';
    } else {
      proofLink.href = '#';
      proofLink.style.display = 'none';
    }
  }

  const detailCard =
    document.getElementById(
      'paymentVerificationDetailCard'
    );

  if (detailCard) {
    const container = document.getElementById('paymentVerificationContent');
    const listCard = document.getElementById('paymentLatestListCard');
    if (container && listCard) container.insertBefore(detailCard, listCard);
    detailCard.hidden = false;
    detailCard.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
}

async function returnToPaymentVerificationList_() {
  const detailCard = document.getElementById('paymentVerificationDetailCard');
  const latestCard = document.getElementById('paymentLatestListCard');
  const container = document.getElementById('paymentVerificationContent');
  if (!detailCard || !latestCard || !container || detailCard.hidden) return;
  const confirmed = await showApplicationConfirmation_({
    title: 'PERINGATAN!',
    message: 'Kembali ke daftar? Perubahan verifikasi yang belum disimpan akan dibuang.',
    confirmLabel: 'Ya, Kembali ke Daftar', cancelLabel: 'Batal'
  });
  if (!confirmed || !detailCard.isConnected || detailCard.hidden) return;
  resetPaymentVerificationDetails();
  detailCard.hidden = true;
  container.insertBefore(latestCard, detailCard);
  latestCard.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function updatePaymentVerificationLock_(
  currentStatus
) {
  const status = String(currentStatus || '')
    .trim()
    .toUpperCase();

  const locked = status === 'VERIFIED' ||
    !(internalAuthState_.user && internalAuthState_.user.canEditPaymentVerification);

  const statusField =
    document.getElementById(
      'paymentNewVerificationStatus'
    );

  const notesField =
    document.getElementById(
      'paymentVerificationNotes'
    );

  const saveButton =
    document.querySelector(
      'button[onclick*="submitPaymentVerification"]'
    );

  if (statusField) {
    statusField.disabled = locked;
    if (status === 'VERIFIED') statusField.value = 'VERIFIED';
  }

  if (notesField) {
    notesField.disabled = locked;
  }

  if (saveButton) {
    saveButton.disabled = locked;
    saveButton.textContent = status === 'VERIFIED' ? 'Payment Verified' :
      locked ? 'Hanya Lihat' : 'Simpan Verifikasi';
  }
}

function resetPaymentVerificationDetails() {
  const fieldIds = [
    'paymentVerificationCode',
    'paymentCurrentStatus',
    'paymentVerificationArticleId',
    'paymentVerificationTitle',
    'paymentSubmittedInvoice',
    'paymentExpectedInvoice',
    'paymentPayerName',
    'paymentDateDisplay',
    'paymentAmountPaid',
    'paymentExpectedAmount',
    'paymentVia',
    'paymentBankName',
    'paymentArticleFound',
    'paymentInvoiceMatch',
    'paymentAmountMatch',
    'paymentSubmittedOnDate',
    'paymentCurrentApcStatus',
    'paymentCurrentFinalStatus',
    'paymentExistingNotes',
    'paymentNewVerificationStatus',
    'paymentVerificationNotes'
  ];

  fieldIds.forEach(function (fieldId) {
    setInputValue_(fieldId, '');
  });

  const proofLink =
    document.getElementById(
      'paymentProofLink'
    );

  if (proofLink) {
    proofLink.href = '#';
    proofLink.style.display = 'none';
  }
  updatePaymentVerificationLock_('');
}

function showPaymentVerifiedWarning_() {
  return new Promise(function (resolve) {
    const overlay = document.createElement('div');

    overlay.style.cssText = [
      'position:fixed',
      'inset:0',
      'z-index:99999',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'padding:20px',
      'background:rgba(15, 42, 67, 0.55)'
    ].join(';');

    const dialog = document.createElement('div');

    dialog.style.cssText = [
      'width:min(520px, 100%)',
      'background:#ffffff',
      'border-radius:18px',
      'padding:26px',
      'box-shadow:0 20px 50px rgba(0,0,0,0.25)'
    ].join(';');

    dialog.innerHTML = `
      <h3 style="
        margin:0 0 14px;
        color:#c83f3f;
        font-size:22px;">
        PERINGATAN
      </h3>

      <p style="
        margin:0;
        color:#12263a;
        font-size:17px;
        line-height:1.6;">
        Tetapkan pembayaran sebagai
        <strong>VERIFIED</strong>?
        APCs Status akan menjadi
        <strong>LUNAS</strong> dan Final Article Status
        akan menjadi <strong>IN PRESS</strong>.
      </p>

      <div style="
        display:flex;
        justify-content:flex-end;
        gap:12px;
        margin-top:24px;">

        <button
          type="button"
          id="cancelPaymentVerifiedWarning"
          class="secondary-button">
          Batal
        </button>

        <button
          type="button"
          id="confirmPaymentVerifiedWarning"
          class="primary-button">
          Tetapkan VERIFIED
        </button>
      </div>
    `;

    overlay.appendChild(dialog);
    document.body.appendChild(overlay);

    const finish = function (confirmed) {
      document.removeEventListener(
        'keydown',
        handleEscape
      );

      overlay.remove();
      resolve(confirmed);
    };

    const handleEscape = function (event) {
      if (event.key === 'Escape') {
        finish(false);
      }
    };

    document
      .getElementById(
        'cancelPaymentVerifiedWarning'
      )
      .onclick = function () {
        finish(false);
      };

    document
      .getElementById(
        'confirmPaymentVerifiedWarning'
      )
      .onclick = function () {
        finish(true);
      };

    document.addEventListener(
      'keydown',
      handleEscape
    );
  });
}

async function submitPaymentVerification() {
  const confirmationCode =
    getInputValue_(
      'paymentVerificationCode'
    );

  const verificationStatus =
    getInputValue_(
      'paymentNewVerificationStatus'
    );

  const verificationNotes =
    getInputValue_(
      'paymentVerificationNotes'
    );

  if (!confirmationCode) {
    showToast(
      'Pilih Payment Confirmation yang akan diperiksa.',
      'error'
    );
    return;
  }

  if (!verificationStatus) {
    showToast(
      'Pilih New Verification Status.',
      'error'
    );
    return;
  }

  if (
    (
      verificationStatus ===
        'REVISION REQUIRED' ||
      verificationStatus === 'REJECTED'
    ) &&
    !verificationNotes
  ) {
    showToast(
      'Verification Notes wajib diisi untuk status tersebut.',
      'error'
    );
    return;
  }

if (verificationStatus === 'VERIFIED') {
  const confirmed =
    await showPaymentVerifiedWarning_();

  if (!confirmed) {
    return;
  }
}

  const payload = {
    confirmationCode: confirmationCode,
    verificationStatus:
      verificationStatus,
    verificationNotes:
      verificationNotes
  };

  showLoading(
    'Menyimpan verifikasi pembayaran...'
  );

  try {
    const result = await callServer(
      'savePaymentVerification',
      payload
    );

    showToast(
      result.message,
      'success'
    );

    financeManagementState_.paymentLoaded = false;
    financeManagementState_.invoiceLoaded = false;
    financeManagementState_.archiveLoaded = false;
    reportsDashboardState_.loaded = false;
    await renderPaymentVerificationPage(true);

    pageRefreshNeeded_.dashboard = true;
    pageRefreshNeeded_.articleAccepted = true;
  } catch (error) {
    showToast(
      error && error.message
        ? error.message
        : 'Verifikasi pembayaran gagal disimpan.',
      'error'
    );
  } finally {
    hideLoading();
  }
}

/* ================================================================
 * FINANCE MANAGEMENT — INVOICE, PAYMENT, FINANCIAL REPORT
 * ================================================================ */

const financeManagementState_ = {
  activeTab: 'invoice',
  invoiceLoaded: false,
  invoiceRecords: [],
  uninvoicedArticles: [],
  currentInvoiceId: '',
  currentArticle: null,
  canEdit: false,
  paymentLoaded: false,
  paymentData: null,
  paymentFilters: {latestPage: 1, verifiedPage: 1, archivePage: 1},
  invoiceFilters: {activePage: 1, paidPage: 1, archivePage: 1},
  archiveLoaded: false,
  archiveData: null,
  archiveFilters: {invoicePage: 1, paymentPage: 1},
  financialLoaded: false,
  financialInitialized: false,
  honorariumLoaded: false,
  honorariumData: null,
  honorariumEdition: '',
  honorariumSubTab: 'work-recap',
  historicalMigrationCycle: '',
  generalPaymentLoaded: false,
  generalPaymentData: null,
  generalPaymentEditingId: ''
};

let testDataCleanupPreview_ = null;

function renderFinanceManagementPage_() {
  if (!(internalAuthState_.user && internalAuthState_.user.canAccessFinancial)) return;
  switchFinanceManagementTab_(financeManagementState_.activeTab || 'invoice');
}

async function switchFinanceManagementTab_(tabName, button) {
  financeManagementState_.activeTab = tabName;
  document.querySelectorAll('.finance-tab-button').forEach(function (item) {
    item.classList.toggle('active', item.dataset.financeTab === tabName);
  });
  const panels = {
    invoice: 'financeInvoicePanel',
    payment: 'financePaymentPanel',
    archive: 'financeArchivePanel',
    'financial-report': 'financeReportPanel',
    honorarium: 'financeHonorariumPanel',
    'general-payment': 'financeGeneralPaymentPanel'
  };
  Object.keys(panels).forEach(function (key) {
    const panel = document.getElementById(panels[key]);
    if (panel) panel.classList.toggle('active', key === tabName);
  });
  if (tabName === 'invoice') await renderInvoiceManagementPage_(true);
  if (tabName === 'payment') await renderPaymentVerificationPage(true);
  if (tabName === 'archive') await renderFinanceArchivePage_(true);
  if (tabName === 'financial-report') renderFinanceFinancialReportControls_();
  if (tabName === 'honorarium') renderHonorariumWorkRecap_(false);
  if (tabName === 'general-payment') renderGeneralPaymentPage_(false);
  if (button) button.focus();
}

function updateFinalStatusCorrectionAvailability_() {
  const group = document.getElementById('acceptedFinalStatusCorrectionGroup');
  const reason = document.getElementById('acceptedFinalStatusCorrectionReason');
  if (!group || !reason) return;
  const persisted = String(acceptedPersistedFinalStatus || '').trim().toUpperCase();
  const selected = String(getInputValue_('acceptedFinalStatus') || '').trim().toUpperCase();
  const isAdmin = Boolean(internalAuthState_.user && internalAuthState_.user.isAdmin);
  const needed = isAdmin && persisted === 'PUBLISH' && selected !== 'PUBLISH';
  group.classList.toggle('hidden', !needed);
  reason.required = needed;
  if (!needed) reason.value = '';
}

async function renderHonorariumWorkRecap_(force) {
  const container = document.getElementById('financeHonorariumContent');
  if (!container) return;
  if (financeManagementState_.honorariumLoaded && !force) {
    renderHonorariumWorkRecapContent_();
    return;
  }
  container.innerHTML = '<div class="content-card"><p class="empty-state">Memuat Rekap Pekerjaan Honorarium...</p></div>';
  try {
    const result = await callServer(
      'getHonorariumWorkRecap', financeManagementState_.honorariumEdition || ''
    );
    financeManagementState_.honorariumLoaded = true;
    financeManagementState_.honorariumData = result;
    financeManagementState_.honorariumEdition = result.selectedEdition || '';
    renderHonorariumWorkRecapContent_();
  } catch (error) {
    container.innerHTML = '<div class="content-card"><p class="empty-state">Rekap Pekerjaan Honorarium gagal dimuat.</p></div>';
    showToast(settingsErrorMessage_(error), 'error');
  }
}

async function changeHonorariumEdition_(value) {
  financeManagementState_.honorariumEdition = String(value || '');
  financeManagementState_.honorariumLoaded = false;
  await renderHonorariumWorkRecap_(true);
}

function honorariumBadge_(value) {
  const text = String(value || '-');
  const normalized = text.toUpperCase();
  let badgeClass = 'honorarium-badge neutral';
  if (normalized === 'PUBLISHED' || normalized === 'ELIGIBLE' ||
      normalized === 'WITH HONORARIUM' || normalized === 'PAID' ||
      normalized === 'ACTIVE' || normalized === 'CALCULATED' ||
      normalized === 'READY FOR BATCH' || normalized === 'COMPLETED') {
    badgeClass = 'honorarium-badge success';
  } else if (normalized === 'UNPAID' || normalized === 'PENDING' ||
      normalized.indexOf('WAITING') === 0 || normalized === 'NOT YET PUBLISHED' ||
      normalized === 'NOT YET ELIGIBLE' || normalized === 'BATCH IN PROCESS') {
    badgeClass = 'honorarium-badge warning';
  } else if (normalized === 'WITHOUT HONORARIUM' || normalized === 'DATA CONFLICT' ||
      normalized === 'INACTIVE' || normalized === 'MISSING RATE' ||
      normalized === 'RATE INCOMPLETE') {
    badgeClass = 'honorarium-badge danger';
  }
  return '<span class="' + badgeClass + '">' + escapeHtml(text) + '</span>';
}

function renderHonorariumUnassignedWarnings_(unassignedByRole) {
  const labels = {
    'SECTION EDITOR': 'Section Editor',
    'COPYEDITOR': 'Copyeditor',
    'PROED/LAYOUT EDITOR': 'ProEd/Layout Editor',
    'METADATA EDITOR': 'Metadata Editor'
  };
  const messages = Object.keys(labels).filter(function (role) {
    return Number(unassignedByRole[role] || 0) > 0;
  }).map(function (role) {
    return escapeHtml(unassignedByRole[role]) + ' artikel belum memiliki ' + labels[role];
  });
  return messages.length
    ? '<div class="permission-note warning-note">⚠️ ' + messages.join('; ') + '.</div>'
    : '';
}

function formatHonorariumIdr_(value) {
  return 'Rp ' + new Intl.NumberFormat('id-ID').format(Number(value) || 0);
}

function renderHistoricalReviewerMigration_(data, access) {
  const migration = data || {};
  const groups = migration.groups || [];
  const canMigrate = Boolean(access && access.canMigrateHistorical);
  let selectedGroup = groups.find(function (group) {
    return String(group.key) === String(financeManagementState_.historicalMigrationCycle || '');
  });
  if (!selectedGroup && groups.length) selectedGroup = groups[0];
  financeManagementState_.historicalMigrationCycle = selectedGroup ? selectedGroup.key : '';
  const cycleOptions = groups.map(function (group) {
    return '<option value="' + escapeHtml(group.key) + '"' +
      (selectedGroup && group.key === selectedGroup.key ? ' selected' : '') + '>' +
      escapeHtml(group.label + ' — ' + group.candidates.length + ' pekerjaan') + '</option>';
  }).join('');
  const candidateRows = selectedGroup ? (selectedGroup.candidates || []).map(function (item, index) {
    return '<tr><td><input type="checkbox" id="historicalReviewerCheck-' + index +
      '" data-historical-reviewer-index="' + index + '"></td>' +
      '<td><strong>' + escapeHtml(item.articleId) + '</strong></td>' +
      '<td>' + escapeHtml(item.reviewerId || '-') + '</td>' +
      '<td class="wrap-cell">' + escapeHtml(item.reviewerName) + '</td>' +
      '<td>' + escapeHtml(item.completeDate || '-') + '</td>' +
      '<td>' + honorariumBadge_(item.honorariumType) + '</td>' +
      '<td>' + honorariumBadge_(item.paymentStatus) + '</td>' +
      '<td><input class="form-control honorarium-inline-number" type="number" min="1" step="1" ' +
      'id="historicalReviewerAmount-' + index + '" placeholder="Nominal aktual"></td></tr>';
  }).join('') : '';
  const historyRows = (migration.history || []).map(function (item) {
    return '<tr><td><strong>' + escapeHtml(item.batchId) + '</strong></td>' +
      '<td>' + escapeHtml(item.cycle || '-') + '</td>' +
      '<td>' + escapeHtml(item.paymentDate || '-') + '</td>' +
      '<td>' + escapeHtml(item.paymentMethod || '-') + '</td>' +
      '<td>' + escapeHtml(item.paymentReference || '-') + '</td>' +
      '<td class="number-cell">' + escapeHtml(item.totalWorkUnits || 0) + '</td>' +
      '<td class="money-cell"><strong>' + escapeHtml(formatHonorariumIdr_(item.totalAmount)) + '</strong></td>' +
      '<td>' + (item.paymentProofUrl
        ? '<a href="' + escapeHtml(item.paymentProofUrl) + '" target="_blank" rel="noopener">Lihat Bukti</a>'
        : '-') + '</td></tr>';
  }).join('');
  return `<div class="honorarium-historical-panel">
    <div class="content-card">
      <div class="card-heading"><div><h3>Migrasi Pembayaran Reviewer Historis</h3>
        <p>Catat pekerjaan Reviewer yang telah dibayar sebelum aplikasi digunakan. Data tersimpan langsung sebagai PAID dan tidak akan masuk kembali ke batch pembayaran berikutnya.</p></div></div>
      <div class="permission-note warning-note">⚠️ Centang hanya pekerjaan yang benar-benar sudah dibayar. Migrasi ini bukan perintah pembayaran baru.</div>
      ${!canMigrate ? '<p class="settings-readonly-notice">🔒 Migrasi hanya dapat dilakukan oleh Admin atau Finance.</p>' : ''}
      ${groups.length ? `<div class="honorarium-filter-row">
        <label>Siklus Pembayaran Historis
          <select class="form-control" onchange="changeHistoricalReviewerCycle_(this.value)">${cycleOptions}</select>
        </label>
      </div>
      <div class="table-wrapper"><table class="data-table honorarium-table">
        <thead><tr><th><input type="checkbox" id="historicalReviewerSelectAll" onchange="toggleHistoricalReviewerSelection_(this.checked)"></th><th>Article ID</th><th>Reviewer ID</th><th>Reviewer</th><th>Complete Date</th><th>Honorarium Type</th><th>Status</th><th>Nominal Aktual (IDR)*</th></tr></thead>
        <tbody>${candidateRows}</tbody>
      </table></div>
      ${canMigrate ? `<div class="honorarium-payment-form">
        <label>Tanggal Pembayaran Aktual*<input class="form-control" type="date" id="historicalReviewerPaymentDate" required></label>
        <label>Metode Pembayaran*<select class="form-control" id="historicalReviewerPaymentMethod" required><option value="">Pilih Metode</option><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash</option><option value="Other">Other</option></select></label>
        <label>Nomor Referensi (Opsional)<input class="form-control" id="historicalReviewerPaymentReference" placeholder="Jika tersedia"></label>
        <label>Bukti Pembayaran (Opsional)<input class="form-control" type="file" id="historicalReviewerPaymentProof" accept="application/pdf,image/jpeg,image/png"></label>
        <label class="full-width">Catatan Migrasi (Opsional)<textarea class="form-control" id="historicalReviewerMigrationNotes" rows="3" placeholder="Keterangan tambahan jika diperlukan"></textarea></label>
        <div class="button-row full-width"><button type="button" class="primary-button" onclick="saveHistoricalReviewerMigration_()">Simpan sebagai PAID</button></div>
      </div>` : ''}` : '<p class="empty-state">Tidak ada pekerjaan Reviewer COMPLETE dengan WITH HONORARIUM yang belum tercatat.</p>'}
    </div>
    <div class="content-card">
      <div class="card-heading"><div><h3>Riwayat Migrasi Reviewer</h3><p>Daftar pembayaran lama yang sudah dicatat melalui migrasi.</p></div></div>
      <div class="table-wrapper"><table class="data-table honorarium-table"><thead><tr><th>Batch ID</th><th>Siklus</th><th>Tanggal Bayar</th><th>Metode</th><th>Referensi</th><th>Unit</th><th>Total</th><th>Bukti</th></tr></thead><tbody>${historyRows || '<tr><td colspan="8" class="empty-state">Belum ada riwayat migrasi.</td></tr>'}</tbody></table></div>
    </div>
  </div>`;
}

function renderHonorariumWorkRecapContent_() {
  const container = document.getElementById('financeHonorariumContent');
  const data = financeManagementState_.honorariumData;
  if (!container || !data) return;
  const edition = data.edition || {};
  const honorariumAccess = data.access || {};
  const summary = data.summary || {};
  const reviewerSummary = summary.reviewer || {};
  const calculation = summary.calculation || {};
  const rateData = data.rateData || {};
  const rateRecords = rateData.records || [];
  const canConfigureRates = Boolean(rateData.canEdit);
  const honorariumSubTab = financeManagementState_.honorariumSubTab || 'work-recap';
  const rateRoleOptions = (rateData.definitions || []).map(function (item) {
    return '<option value="' + escapeHtml(item.role) + '">' +
      escapeHtml(item.role) + '</option>';
  }).join('');
  const rateRows = rateRecords.map(function (item, index) {
    return '<tr><td><strong>' + escapeHtml(item.recipientRole) + '</strong></td>' +
      '<td>' + escapeHtml(item.articleScheme) + '</td>' +
      '<td class="number-cell"><strong>Rp ' +
        escapeHtml(new Intl.NumberFormat('id-ID').format(item.ratePerUnit || 0)) +
      '</strong></td><td>' + honorariumBadge_(item.activeStatus) + '</td>' +
      '<td>' + escapeHtml(item.updatedOnDate || '-') + '</td>' +
      '<td class="wrap-cell">' + escapeHtml(item.updatedBy || '-') + '</td>' +
      '<td class="wrap-cell">' + escapeHtml(item.notes || '-') + '</td>' +
      '<td>' + (rateData.canEdit && String(item.activeStatus).toUpperCase() === 'ACTIVE'
        ? '<button type="button" class="secondary-button compact-action-button" onclick="editHonorariumRate_(' + index + ')">Ubah</button>'
        : '-') + '</td></tr>';
  }).join('');
  const sortedHonorariumEditionOptions = (data.editionOptions || []).slice()
    .sort(function (a, b) {
      return publicationPlanSortValue_(a.edition, a.month, a.year) -
        publicationPlanSortValue_(b.edition, b.month, b.year);
    });
  const editionOptions = sortedHonorariumEditionOptions.map(function (item) {
    const selected = item.edition === data.selectedEdition ? ' selected' : '';
    return '<option value="' + escapeHtml(item.edition) + '"' + selected + '>' +
      escapeHtml(item.edition + ' — ' + item.articleCount + ' artikel dipetakan') + '</option>';
  }).join('');
  const fixedRows = (data.fixedRoleRecap || []).map(function (item) {
    return '<tr><td><strong>' + escapeHtml(item.role) + '</strong></td>' +
      '<td class="wrap-cell">' + escapeHtml(item.recipient) + '</td>' +
      '<td class="number-cell">' + escapeHtml(item.workUnits) + '</td>' +
      '<td class="number-cell">' + escapeHtml(item.eligibleUnits) + '</td>' +
      '<td class="money-cell">' + escapeHtml(formatHonorariumIdr_(item.ratePerUnit)) + '</td>' +
      '<td class="money-cell"><strong>' + escapeHtml(formatHonorariumIdr_(item.grossAmount)) + '</strong></td>' +
      '<td>' + honorariumBadge_(item.calculationStatus) + '</td></tr>';
  }).join('');
  const editorRows = (data.editorRecap || []).map(function (item) {
    const isSectionEditor = String(item.editorRole || '').toUpperCase() === 'SECTION EDITOR';
    const rateLabel = isSectionEditor
      ? 'R: ' + formatHonorariumIdr_(item.regularRate) + '<br>NR: ' + formatHonorariumIdr_(item.nonRegularRate)
      : formatHonorariumIdr_(item.ratePerUnit);
    const finalStatusLabel = ['PUBLISH', 'REJECTED', 'BELUM DITENTUKAN']
      .filter(function (status) { return Number((item.finalStatusCounts || {})[status] || 0) > 0; })
      .map(function (status) {
        return escapeHtml(status === 'BELUM DITENTUKAN' ? 'Belum Ditentukan' : status) + ': ' +
          escapeHtml((item.finalStatusCounts || {})[status]);
      }).join('<br>') || '-';
    return '<tr><td>' + escapeHtml(item.editorId || '-') + '</td>' +
      '<td class="wrap-cell"><strong>' + escapeHtml(item.editorName) + '</strong></td>' +
      '<td class="wrap-cell">' + escapeHtml(item.editorRole) + '</td>' +
      '<td class="number-cell">' + (isSectionEditor ? escapeHtml(item.regular) : '-') + '</td>' +
      '<td class="number-cell">' + (isSectionEditor ? escapeHtml(item.nonRegular) : '-') + '</td>' +
      '<td class="number-cell">' + (!isSectionEditor ? escapeHtml(item.standard) : '-') + '</td>' +
      '<td class="number-cell"><strong>' + escapeHtml(item.total) + '</strong></td>' +
      '<td class="number-cell">' + escapeHtml(item.eligibleUnits) + '</td>' +
      '<td class="status-summary-cell">' + finalStatusLabel + '</td>' +
      '<td class="money-cell">' + rateLabel + '</td>' +
      '<td class="money-cell"><strong>' + escapeHtml(formatHonorariumIdr_(item.grossAmount)) + '</strong></td>' +
      '<td>' + honorariumBadge_(item.calculationStatus) + '</td></tr>';
  }).join('');
  const reviewerRows = (data.reviewerWork || []).map(function (item) {
    const typeLabel = item.conflict ? 'DATA CONFLICT' : item.honorariumType;
    return '<tr><td><strong>' + escapeHtml(item.articleId) + '</strong></td>' +
      '<td>' + escapeHtml(item.reviewerId || '-') + '</td>' +
      '<td class="wrap-cell">' + escapeHtml(item.reviewerName) + '</td>' +
      '<td>' + escapeHtml(item.completeDate || '-') + '</td>' +
      '<td>' + honorariumBadge_(typeLabel) + '</td>' +
      '<td>' + (item.paymentStatus ? honorariumBadge_(item.paymentStatus) : '-') + '</td>' +
      '<td class="money-cell">' + escapeHtml(formatHonorariumIdr_(item.ratePerUnit)) + '</td>' +
      '<td class="money-cell"><strong>' + escapeHtml(formatHonorariumIdr_(item.grossAmount)) + '</strong></td>' +
      '<td>' + honorariumBadge_(item.calculationStatus) + '</td>' +
      '<td>' + escapeHtml(item.batchId || '-') + '</td></tr>';
  }).join('');
  const batchRecords = (((data.batchData || {}).records) || []);
  const batchRows = batchRecords.map(function (batch) {
    const detailRows = (batch.details || []).map(function (item) {
      const editable = Boolean((batch.actions || {}).canEditDraft);
      return '<tr><td>' + (editable
        ? '<input class="form-control honorarium-inline-input" id="detailRecipientId-' + escapeHtml(item.batchDetailId) + '" value="' + escapeHtml(item.recipientId || '') + '">'
        : escapeHtml(item.recipientId || '-')) + '</td>' +
        '<td class="wrap-cell">' + (editable
          ? '<input class="form-control honorarium-inline-input" id="detailRecipientName-' + escapeHtml(item.batchDetailId) + '" value="' + escapeHtml(item.recipientName || '') + '">'
          : '<strong>' + escapeHtml(item.recipientName || 'Belum ditetapkan') + '</strong>') + '</td>' +
        '<td>' + escapeHtml(item.recipientRole) + '</td>' +
        '<td class="wrap-cell">' + escapeHtml(item.bankName || '—') + '</td>' +
        '<td class="wrap-cell">' + escapeHtml(item.accountNumber || '—') + '</td>' +
        '<td class="wrap-cell">' + escapeHtml(item.accountHolderName || '—') + '</td>' +
        '<td class="wrap-cell">' + escapeHtml(item.taxId || '—') + '</td>' +
        '<td>' + escapeHtml(item.articleId || '-') + '</td>' +
        '<td>' + escapeHtml(item.articleScheme || 'STANDARD') + '</td>' +
        '<td class="wrap-cell">' + escapeHtml(item.workType || '-') + '</td>' +
        '<td class="number-cell">' + (editable
          ? '<input class="form-control honorarium-inline-number" type="number" min="0.01" step="0.01" id="detailQuantity-' + escapeHtml(item.batchDetailId) + '" value="' + escapeHtml(item.quantity) + '">'
          : escapeHtml(item.quantity)) + '</td>' +
        '<td class="number-cell">' + (editable
          ? '<input class="form-control honorarium-inline-number" type="number" min="0" step="1" id="detailRate-' + escapeHtml(item.batchDetailId) + '" value="' + escapeHtml(item.ratePerUnit) + '">'
          : escapeHtml(formatHonorariumIdr_(item.ratePerUnit))) + '</td>' +
        '<td class="number-cell"><strong>' + escapeHtml(formatHonorariumIdr_(item.grossAmount)) + '</strong></td>' +
        '<td>' + honorariumBadge_(item.paymentStatus) + '</td><td>' + (editable
          ? '<button type="button" class="secondary-button compact-action-button" data-batch-id="' + escapeHtml(batch.batchId) + '" data-detail-id="' + escapeHtml(item.batchDetailId) + '" onclick="saveHonorariumDraftDetail_(this.dataset.batchId,this.dataset.detailId)">Simpan</button>'
          : '-') + '</td></tr>';
    }).join('');
    const actions = batch.actions || {};
    const historyRows = (batch.history || []).map(function (item) {
      return '<tr><td>' + escapeHtml(item.actionOnDate || '-') + '</td><td><strong>' +
        escapeHtml(item.action) + '</strong></td><td>' + escapeHtml(item.previousStatus || '-') +
        ' → ' + escapeHtml(item.newStatus || '-') + '</td><td class="wrap-cell">' +
        escapeHtml(item.actionBy || '-') + '<br><small>' + escapeHtml(item.actionRole || '-') +
        '</small></td><td class="wrap-cell">' + escapeHtml(item.correctionNotes || '-') + '</td></tr>';
    }).join('');
    const workflowSteps = [
      ['Finance Submitted', batch.submittedBy, batch.submittedOnDate, batch.submittedCode],
      ['Journal Editor Reviewed', batch.reviewedBy, batch.reviewedOnDate, batch.reviewedCode],
      ['Journal Manager Approved', batch.approvedBy, batch.approvedOnDate, batch.approvedCode],
      ['Finance Confirmed Payment', batch.paidBy, batch.paidOnDate, batch.paidCode]
    ].map(function (step) {
      return '<div class="honorarium-workflow-step ' + (step[1] ? 'complete' : '') + '"><span>' +
        escapeHtml(step[0]) + '</span><strong>' + escapeHtml(step[1] || 'Pending') +
        '</strong><small>' + escapeHtml(step[2] || '-') + (step[3] ? ' · ' + escapeHtml(step[3]) : '') + '</small></div>';
    }).join('');
    return `<div class="content-card honorarium-batch-card">
      <div class="honorarium-batch-header">
        <div><span>Batch ID</span><strong>${escapeHtml(batch.batchId)}</strong>
          <small>${escapeHtml(batch.createdOnDate || '-')} · ${escapeHtml(batch.createdBy || '-')}</small>
          ${batch.isTestBatch ? '<span class="honorarium-badge warning">TEST BATCH</span>' : ''}</div>
        <div>${honorariumBadge_(batch.batchStatus)}</div>
      </div>
      <div class="honorarium-batch-summary">
        <div><span>Edisi</span><strong>${escapeHtml(batch.edition)}</strong></div>
        <div><span>Penerima</span><strong>${escapeHtml(batch.totalRecipients)}</strong></div>
        <div><span>Unit</span><strong>${escapeHtml(batch.totalWorkUnits)}</strong></div>
        <div><span>Total</span><strong>${escapeHtml(formatHonorariumIdr_(batch.totalAmount))}</strong></div>
      </div>
      ${batch.incompleteRecipients ? '<div class="permission-note warning-note">⚠️ ' + escapeHtml(batch.incompleteRecipients) + ' rincian penerima belum lengkap. Dapat dilengkapi pada tahap persetujuan.</div>' : ''}
      ${batch.lastCorrectionNotes ? '<div class="honorarium-correction-note"><strong>Correction Notes terakhir</strong><p>' + escapeHtml(batch.lastCorrectionNotes) + '</p></div>' : ''}
      <div class="honorarium-workflow-timeline">${workflowSteps}</div>
      ${batch.paymentStatus === 'PAID' ? `<div class="honorarium-paid-summary">
        <span><b>Payment Date:</b> ${escapeHtml(batch.paymentDate || '-')}</span>
        <span><b>Method:</b> ${escapeHtml(batch.paymentMethod || '-')}</span>
        <span><b>Reference:</b> ${escapeHtml(batch.paymentReference || '-')}</span>
        ${batch.paymentProofUrl ? '<a href="' + escapeHtml(batch.paymentProofUrl) + '" target="_blank" rel="noopener">View Payment Proof</a>' : ''}
      </div>` : ''}
      <label class="honorarium-batch-notes-label">Catatan Batch
        <textarea id="batchNotes-${escapeHtml(batch.batchId)}" class="form-control" rows="2"${actions.canEditDraft ? '' : ' disabled'}>${escapeHtml(batch.notes || '')}</textarea>
      </label>
      ${actions.canEditDraft
        ? '<button type="button" class="secondary-button compact-action-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="saveHonorariumBatchNotes_(this.dataset.batchId)">Simpan Catatan</button>' : ''}
      <div class="honorarium-workflow-actions">
        ${actions.canSubmit ? '<button type="button" class="primary-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="submitHonorariumForReview_(this.dataset.batchId)">Submit for Review</button>' : ''}
        ${actions.canReview ? '<button type="button" class="primary-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="reviewHonorariumBatch_(this.dataset.batchId)">Review &amp; Approve</button>' : ''}
        ${actions.canApprove ? '<button type="button" class="primary-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="approveHonorariumForPayment_(this.dataset.batchId)">Approve for Payment</button>' : ''}
        ${actions.canReturn ? '<button type="button" class="danger-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="returnHonorariumForCorrection_(this.dataset.batchId)">Return for Correction</button>' : ''}
        ${actions.canCancelDraft ? '<button type="button" class="danger-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="cancelHonorariumDraft_(this.dataset.batchId)">Cancel DRAFT</button>' : ''}
        ${actions.canDownloadAuthorization ? '<button type="button" class="secondary-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="downloadHonorariumReport_(this.dataset.batchId,\'authorization\')">Payment Authorization PDF</button>' : ''}
        ${actions.canDownloadFinal ? '<button type="button" class="secondary-button" data-batch-id="' + escapeHtml(batch.batchId) + '" onclick="downloadHonorariumReport_(this.dataset.batchId,\'final\')">Final Payment PDF</button>' : ''}
      </div>
      ${actions.canPay ? `<div class="honorarium-payment-form">
        <h4>Konfirmasi Pembayaran</h4><div class="honorarium-payment-grid">
          <label>Payment Date<input type="date" class="form-control" id="batchPaymentDate-${escapeHtml(batch.batchId)}" value="${escapeHtml(financeToday_())}"></label>
          <label>Payment Method<select class="form-control" id="batchPaymentMethod-${escapeHtml(batch.batchId)}"><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash</option><option value="Other">Other</option></select></label>
          <label>Payment Reference<input class="form-control" id="batchPaymentReference-${escapeHtml(batch.batchId)}" placeholder="Nomor referensi transaksi"></label>
          <label>Payment Proof (PDF/JPG/PNG, maks. 5 MB)<input type="file" class="form-control" id="batchPaymentProof-${escapeHtml(batch.batchId)}" accept="application/pdf,image/jpeg,image/png"></label>
        </div><button type="button" class="primary-button" data-batch-id="${escapeHtml(batch.batchId)}" onclick="confirmHonorariumPaid_(this.dataset.batchId)">Confirm as Paid</button>
      </div>` : ''}
      ${actions.canCorrectPaid ? `<div class="honorarium-payment-form">
        <h4>Administrative Correction — Admin Only</h4>
        <p class="permission-note warning-note">Transaksi asli tidak dihapus. Koreksi ini ditautkan ke Batch PAID dan tercatat pada Activity Log.</p>
        <div class="honorarium-payment-grid">
          <label>Correction Type<select class="form-control" id="batchCorrectionType-${escapeHtml(batch.batchId)}" onchange="toggleHonorariumCorrectionPaymentFields_('${escapeHtml(batch.batchId)}')"><option value="UNDERPAYMENT">Underpayment — Additional Payment</option><option value="OVERPAYMENT REFUND">Overpayment — Piutang Pengembalian Honorarium</option></select></label>
          <label>Amount (IDR)<input type="number" min="1" step="1" class="form-control" id="batchCorrectionAmount-${escapeHtml(batch.batchId)}"></label>
          <label class="full-width">Reason<input class="form-control" id="batchCorrectionReason-${escapeHtml(batch.batchId)}" placeholder="Alasan koreksi wajib diisi"></label>
          <label>Payment Date<input type="date" class="form-control" id="batchCorrectionDate-${escapeHtml(batch.batchId)}" value="${escapeHtml(financeToday_())}"></label>
          <label>Payment Method<select class="form-control" id="batchCorrectionMethod-${escapeHtml(batch.batchId)}"><option value="Bank Transfer">Bank Transfer</option><option value="Cash">Cash</option><option value="Other">Other</option></select></label>
          <label>Payment Reference<input class="form-control" id="batchCorrectionReference-${escapeHtml(batch.batchId)}"></label>
          <label>Payment Proof<input type="file" class="form-control" id="batchCorrectionProof-${escapeHtml(batch.batchId)}" accept="application/pdf,image/jpeg,image/png"></label>
          <label class="full-width">Notes<textarea class="form-control" rows="2" id="batchCorrectionNotes-${escapeHtml(batch.batchId)}"></textarea></label>
        </div>
        <button type="button" class="danger-button" data-batch-id="${escapeHtml(batch.batchId)}" onclick="submitHonorariumAdministrativeCorrection_(this.dataset.batchId)">Record Administrative Correction</button>
      </div>` : ''}
      <details class="honorarium-batch-details"><summary>Lihat Rincian Snapshot (${escapeHtml((batch.details || []).length)})</summary>
        <div class="table-wrapper"><table class="data-table honorarium-table honorarium-batch-detail-table">
          <thead><tr><th>Recipient ID</th><th>Penerima</th><th>Role</th><th>Nama Bank</th><th>Nomor Rekening</th><th>Nama Pemilik Rekening</th><th>NPWP/TIN</th><th>Article/Edisi</th><th>Scheme</th><th>Jenis Pekerjaan</th><th>Qty</th><th>Tarif/Unit</th><th>Gross</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>${detailRows || '<tr><td colspan="15" class="empty-state">Belum ada rincian batch.</td></tr>'}</tbody>
        </table></div>
      </details>
      <details class="honorarium-batch-details"><summary>Riwayat Workflow dan Koreksi (${escapeHtml((batch.history || []).length)})</summary>
        <div class="table-wrapper"><table class="data-table honorarium-table"><thead><tr><th>Tanggal</th><th>Tindakan</th><th>Perubahan Status</th><th>Pelaksana</th><th>Correction Notes</th></tr></thead><tbody>${historyRows || '<tr><td colspan="5" class="empty-state">Belum ada riwayat workflow.</td></tr>'}</tbody></table></div>
      </details>
    </div>`;
  }).join('');
  const canCreateBatch = Boolean(honorariumAccess.canCreateBatch && edition.canCreateBatchNow);
  const activeBatchExists = batchRecords.some(function (batch) {
    return String(batch.batchStatus || '').toUpperCase() !== 'CANCELLED';
  });
  const historicalMigrationHtml = renderHistoricalReviewerMigration_(
    data.historicalMigration || {}, honorariumAccess
  );

  container.innerHTML = `
    <div class="content-card honorarium-heading-card">
      <div class="card-heading">
        <div><h3>Manajemen Honorarium</h3>
          <p>Kelola rekap pekerjaan dan Master Tarif Honorarium dalam bagian yang terpisah.</p></div>
        <button type="button" class="secondary-button" onclick="renderHonorariumWorkRecap_(true)">Muat Ulang</button>
      </div>
      <div class="honorarium-subtabs" role="tablist">
        <button type="button" class="honorarium-subtab-button ${honorariumSubTab === 'work-recap' ? 'active' : ''}" onclick="switchHonorariumSubTab_('work-recap')">Rekap Pekerjaan</button>
        <button type="button" class="honorarium-subtab-button ${honorariumSubTab === 'master-rates' ? 'active' : ''}" onclick="switchHonorariumSubTab_('master-rates')">Master Tarif Honorarium</button>
        <button type="button" class="honorarium-subtab-button ${honorariumSubTab === 'payment-batches' ? 'active' : ''}" onclick="switchHonorariumSubTab_('payment-batches')">Batch Pembayaran</button>
        <button type="button" class="honorarium-subtab-button ${honorariumSubTab === 'historical-migration' ? 'active' : ''}" onclick="switchHonorariumSubTab_('historical-migration')">Migrasi Historis</button>
      </div>
      <div class="honorarium-filter-row ${['master-rates', 'historical-migration'].indexOf(honorariumSubTab) !== -1 ? 'hidden' : ''}">
        <label>Siklus Pembayaran (Edisi Penerbitan)
          <select class="form-control" onchange="changeHonorariumEdition_(this.value)">
            ${editionOptions || '<option value="">Belum ada edisi</option>'}
          </select>
        </label>
        <div class="honorarium-edition-status"><span>Status Siklus</span>${honorariumBadge_(edition.status)}</div>
      </div>
      <p class="permission-note ${honorariumSubTab === 'work-recap' ? '' : 'hidden'}">Periode siklus: ${escapeHtml(edition.cycleStart || '-')} s.d. ${escapeHtml(edition.cutoffDate || '-')}. Reviewer dihitung dari pekerjaan Complete dalam periode ini dan tidak bergantung pada edisi terbit artikel.</p>
      ${honorariumAccess.isReadOnly ? '<p class="settings-readonly-notice">🔒 Mode hanya lihat — Journal Editor tidak dapat mengubah data atau tarif Honorarium.</p>' : ''}
    </div>

    <div class="${honorariumSubTab === 'historical-migration' ? '' : 'hidden'}">
      ${historicalMigrationHtml}
    </div>

    <div class="honorarium-batch-panel ${honorariumSubTab === 'payment-batches' ? '' : 'hidden'}">
      ${honorariumAccess.canCreateBatch ? `<div class="content-card honorarium-batch-create-card">
        <div class="card-heading"><div><h3>Batch Pembayaran Honorarium</h3>
          <p>Batch DRAFT menyimpan snapshot penerima, jumlah unit, tarif, dan gross Honorarium. Perubahan Master Tarif setelah batch dibuat tidak mengubah snapshot.</p></div></div>
        ${!edition.cutoffReached ? '<div class="permission-note warning-note">⚠️ Batch baru dapat dibuat pada atau setelah tanggal batas ' + escapeHtml(edition.cutoffDate || '-') + '.</div>' : ''}
        ${Number(edition.batchGateArticleCount || 0) < 1 ? '<div class="permission-note warning-note">⚠️ Batch baru dapat dibuat setelah terdapat artikel IN PRESS atau PUBLISH pada edisi ini.</div>' : ''}
        ${(calculation.missingRates || []).length ? '<div class="permission-note warning-note">⚠️ Lengkapi tarif: ' + escapeHtml(calculation.missingRates.join(', ')) + '.</div>' : ''}
        ${activeBatchExists ? '<div class="permission-note">Siklus ini sudah memiliki Batch Honorarium aktif.</div>' : ''}
        <label>Catatan Batch DRAFT
          <textarea id="newHonorariumBatchNotes" class="form-control" rows="3" placeholder="Catatan pemeriksaan batch sebelum persetujuan"${honorariumAccess.canEdit ? '' : ' disabled'}></textarea>
        </label>
        <label class="permission-note"><input type="checkbox" id="newHonorariumBatchIsTest"${honorariumAccess.canEdit ? '' : ' disabled'}> Test Batch — dapat dibersihkan permanen melalui Pengaturan</label>
        <div class="button-row"><button type="button" class="primary-button" onclick="createHonorariumDraftBatch_()"${canCreateBatch ? '' : ' disabled'}>Buat Batch DRAFT</button></div>
      </div>` : ''}
      <div class="honorarium-batch-list">
        ${batchRows || '<div class="content-card"><p class="empty-state">Belum ada Batch Honorarium untuk edisi ini.</p></div>'}
      </div>
    </div>

    <div class="content-card honorarium-rate-card ${honorariumSubTab === 'master-rates' ? '' : 'hidden'}">
      <div class="card-heading"><div><h3>Master Tarif Honorarium</h3>
        <p>Tarif global dalam IDR per unit. Perubahan tarif tidak mengubah batch yang sudah dibuat atau dibayar.</p></div></div>
      ${canConfigureRates ? `
        <div class="honorarium-rejected-rate-setting">
          <div><strong>Honorarium Editor — Artikel Ditolak Final</strong>
            <p>Persentase dari tarif editor normal untuk pekerjaan yang benar-benar sudah ditangani.</p></div>
          <label>Persentase (%)
            <input id="rejectedEditorHonorariumPercentage" class="form-control" type="number" min="0" max="100" step="1" value="${escapeHtml(calculation.rejectedWorkPercentage || 40)}">
          </label>
          <button type="button" class="secondary-button" onclick="saveRejectedEditorHonorariumPercentage_()">Simpan Persentase</button>
        </div>
        <form id="honorariumRateForm" onsubmit="submitHonorariumRate_(event)">
          <input type="hidden" id="honorariumRateId">
          <div class="honorarium-rate-form-grid">
            <div class="form-group"><label>Recipient Role</label>
              <select id="honorariumRateRole" class="form-control" required onchange="changeHonorariumRateRole_()">
                <option value="">Pilih Role</option>${rateRoleOptions}
              </select></div>
            <div class="form-group"><label>Article Scheme</label>
              <select id="honorariumRateScheme" class="form-control" required disabled>
                <option value="STANDARD">STANDARD</option>
              </select></div>
            <div class="form-group"><label>Rate Per Unit (IDR)</label>
              <input id="honorariumRateAmount" class="form-control" type="number" min="0" step="1" required placeholder="Contoh: 250000"></div>
            <div class="form-group full-width"><label>Notes</label>
              <textarea id="honorariumRateNotes" class="form-control" rows="2" placeholder="Catatan tarif jika diperlukan"></textarea></div>
          </div>
          <div class="button-row"><button type="submit" class="primary-button" id="saveHonorariumRateButton">Simpan Tarif</button>
            <button type="button" class="secondary-button" onclick="resetHonorariumRateForm_()">Bersihkan</button></div>
        </form>` : '<p class="settings-readonly-notice">🔒 Tarif hanya dapat diubah oleh Admin, Finance, atau Journal Manager.</p>'}
      <div class="table-wrapper"><table class="data-table honorarium-table">
        <thead><tr><th>Recipient Role</th><th>Article Scheme</th><th>Rate Per Unit</th><th>Status</th><th>Updated On</th><th>Updated By</th><th>Notes</th><th>Aksi</th></tr></thead>
        <tbody>${rateRows || '<tr><td colspan="8" class="empty-state">Belum ada Master Tarif Honorarium.</td></tr>'}</tbody>
      </table></div>
    </div>

    <div class="honorarium-work-recap-panel ${honorariumSubTab === 'work-recap' ? '' : 'hidden'}">
    <div class="honorarium-calculation-banner">
      <div><span>Total Perhitungan Honorarium</span><strong>${escapeHtml(formatHonorariumIdr_(calculation.totalGrossAmount))}</strong></div>
      <p>Perhitungan sementara berdasarkan unit layak dan Master Tarif ACTIVE. Nilai belum menjadi transaksi pembayaran.</p>
    </div>
    ${(calculation.missingRates || []).length
      ? '<div class="permission-note warning-note">⚠️ Tarif belum tersedia: ' + escapeHtml(calculation.missingRates.join(', ')) + '.</div>'
      : ''}
    <div class="honorarium-summary-grid">
      <div class="summary-card"><span>Honorarium Role Tetap</span><strong>${escapeHtml(formatHonorariumIdr_(calculation.fixedGrossAmount))}</strong></div>
      <div class="summary-card"><span>Honorarium Editor</span><strong>${escapeHtml(formatHonorariumIdr_(calculation.editorGrossAmount))}</strong></div>
      <div class="summary-card"><span>Honorarium Reviewer</span><strong>${escapeHtml(formatHonorariumIdr_(calculation.reviewerGrossAmount))}</strong></div>
      <div class="summary-card"><span>Tarif Belum Lengkap</span><strong>${escapeHtml(calculation.missingRateCount || 0)}</strong></div>
      <div class="summary-card"><span>Artikel dalam Edisi</span><strong>${escapeHtml(summary.articleCount || 0)}</strong></div>
      <div class="summary-card"><span>Artikel IN PRESS/PUBLISH (Syarat Batch)</span><strong>${escapeHtml(edition.batchGateArticleCount || 0)}</strong></div>
      <div class="summary-card"><span>Artikel PUBLISH Layak Editor 100%</span><strong>${escapeHtml(edition.eligibleArticleCount || 0)}</strong></div>
      <div class="summary-card"><span>Artikel Ditolak Layak Editor ${escapeHtml(calculation.rejectedWorkPercentage || 40)}%</span><strong>${escapeHtml(edition.rejectedEditorialArticleCount || 0)}</strong></div>
      <div class="summary-card"><span>Artikel Regular</span><strong>${escapeHtml(summary.regularArticleCount || 0)}</strong></div>
      <div class="summary-card"><span>Artikel Non-Regular</span><strong>${escapeHtml(summary.nonRegularArticleCount || 0)}</strong></div>
      <div class="summary-card"><span>Unit Pekerjaan Editor</span><strong>${escapeHtml(summary.editorWorkUnits || 0)}</strong></div>
      <div class="summary-card"><span>Reviewer Complete</span><strong>${escapeHtml(reviewerSummary.complete || 0)}</strong></div>
      <div class="summary-card"><span>With Honorarium</span><strong>${escapeHtml(reviewerSummary.withHonorarium || 0)}</strong></div>
      <div class="summary-card"><span>Without Honorarium</span><strong>${escapeHtml(reviewerSummary.withoutHonorarium || 0)}</strong></div>
      <div class="summary-card"><span>Reviewer UNPAID</span><strong>${escapeHtml(reviewerSummary.unpaid || 0)}</strong></div>
    </div>

    <div class="content-card">
      <div class="card-heading"><div><h3>Rekap Penuh per Edisi</h3>
        <p>Role tetap dihitung setelah siklus memiliki artikel IN PRESS/PUBLISH. Status ini merupakan syarat pembukaan batch.</p></div></div>
      <div class="table-wrapper"><table class="data-table honorarium-table">
        <thead><tr><th>Peran</th><th>Penerima</th><th>Unit Edisi</th><th>Unit Layak</th><th>Tarif/Unit</th><th>Gross Honorarium</th><th>Status Hitung</th></tr></thead>
        <tbody>${fixedRows || '<tr><td colspan="7" class="empty-state">Belum ada data edisi.</td></tr>'}</tbody>
      </table></div>
    </div>

    <div class="content-card">
      <div class="card-heading"><div><h3>Rekap Pekerjaan Editor</h3>
        <p>Artikel PUBLISH/PUBLISHED dibayar 100%. Artikel ditolak final dibayar ${escapeHtml(calculation.rejectedWorkPercentage || 40)}% jika editor benar-benar ditugaskan. Artikel IN PRESS belum menjadi unit honorarium editor.</p></div></div>
      ${renderHonorariumUnassignedWarnings_(summary.unassignedByRole || {})}
      <div class="table-wrapper"><table class="data-table honorarium-table">
        <thead><tr><th>Editor ID</th><th>Editor</th><th>Role</th><th>Regular</th><th>Non-Regular</th><th>Unit Standar</th><th>Total</th><th>Unit Layak</th><th>Status Final Artikel</th><th>Tarif/Unit</th><th>Gross Honorarium</th><th>Status Hitung</th></tr></thead>
        <tbody>${editorRows || '<tr><td colspan="12" class="empty-state">Belum ada pekerjaan Editor pada edisi ini.</td></tr>'}</tbody>
      </table></div>
    </div>

    <div class="content-card">
      <div class="card-heading"><div><h3>Rekap Pekerjaan Reviewer</h3>
        <p>Hanya review Complete dalam periode ${escapeHtml(edition.cycleStart || '-')} s.d. ${escapeHtml(edition.cutoffDate || '-')}. With Honorarium berstatus UNPAID sampai masuk proses pembayaran; tidak bergantung pada Publication Plan atau status publikasi artikel.</p></div></div>
      ${reviewerSummary.pending ? '<div class="permission-note warning-note">⚠️ ' + escapeHtml(reviewerSummary.pending) + ' pekerjaan Reviewer masih Pending.</div>' : ''}
      ${reviewerSummary.conflicts ? '<div class="permission-note warning-note">⚠️ Ditemukan ' + escapeHtml(reviewerSummary.conflicts) + ' konflik penugasan ganda yang perlu diperiksa.</div>' : ''}
      <div class="table-wrapper reviewer-recap-seven-rows" id="reviewerRecapScroll"><table class="data-table honorarium-table honorarium-reviewer-table">
        <thead><tr><th>Article ID</th><th>Reviewer ID</th><th>Reviewer</th><th>Complete Date</th><th>Honorarium Type</th><th>Payment Status</th><th>Tarif/Unit</th><th>Gross Honorarium</th><th>Status Hitung</th><th>Batch ID</th></tr></thead>
        <tbody>${reviewerRows || '<tr><td colspan="10" class="empty-state">Belum ada pekerjaan Reviewer Complete.</td></tr>'}</tbody>
      </table></div>
    </div>
    </div>`;
  setupReviewerRecapScroll_();
}

function setupReviewerRecapScroll_() {
  if (setupReviewerRecapScroll_.observer) setupReviewerRecapScroll_.observer.disconnect();
  const wrapper = document.getElementById('reviewerRecapScroll');
  if (!wrapper) return;
  const fit = function () {
    if (!wrapper.isConnected || !wrapper.clientWidth) return;
    const table = wrapper.querySelector('table');
    const header = table && table.querySelector('thead');
    if (!header) return;
    const rows = Array.from(table.querySelectorAll('tbody tr')).slice(0, 7);
    const height = header.getBoundingClientRect().height + rows.reduce(function (sum, row) {
      return sum + row.getBoundingClientRect().height;
    }, 0);
    // Include the actual horizontal scrollbar and borders on this browser.
    const chrome = wrapper.offsetHeight - wrapper.clientHeight;
    wrapper.style.maxHeight = Math.ceil(height + chrome + 1) + 'px';
  };
  requestAnimationFrame(fit);
  if (typeof ResizeObserver !== 'undefined') {
    setupReviewerRecapScroll_.observer = new ResizeObserver(fit);
    setupReviewerRecapScroll_.observer.observe(wrapper);
  }
}

function switchHonorariumSubTab_(tabName) {
  financeManagementState_.honorariumSubTab = ['master-rates', 'payment-batches', 'historical-migration'].indexOf(tabName) !== -1
    ? tabName : 'work-recap';
  renderHonorariumWorkRecapContent_();
}

function changeHistoricalReviewerCycle_(cycleKey) {
  financeManagementState_.historicalMigrationCycle = String(cycleKey || '');
  renderHonorariumWorkRecapContent_();
}

function toggleHistoricalReviewerSelection_(checked) {
  document.querySelectorAll('[data-historical-reviewer-index]').forEach(function (input) {
    input.checked = Boolean(checked);
  });
}

async function saveHistoricalReviewerMigration_() {
  const data = financeManagementState_.honorariumData || {};
  const migration = data.historicalMigration || {};
  const cycleKey = String(financeManagementState_.historicalMigrationCycle || '');
  const group = (migration.groups || []).find(function (item) {
    return String(item.key) === cycleKey;
  });
  if (!group) return showToast('Pilih siklus migrasi terlebih dahulu.', 'error');
  const items = [];
  (group.candidates || []).forEach(function (candidate, index) {
    const checkbox = document.getElementById('historicalReviewerCheck-' + index);
    if (!checkbox || !checkbox.checked) return;
    const amount = Number(getInputValue_('historicalReviewerAmount-' + index));
    items.push({candidateKey: candidate.candidateKey, amount: amount});
  });
  const paymentDate = getInputValue_('historicalReviewerPaymentDate');
  const paymentMethod = getInputValue_('historicalReviewerPaymentMethod');
  if (!items.length) return showToast('Centang sekurang-kurangnya satu pekerjaan Reviewer.', 'error');
  if (items.some(function (item) { return !Number.isFinite(item.amount) || item.amount <= 0; })) {
    return showToast('Isi nominal aktual untuk setiap pekerjaan Reviewer yang dipilih.', 'error');
  }
  if (!paymentDate || !paymentMethod) {
    return showToast('Tanggal dan metode pembayaran wajib diisi.', 'error');
  }
  const confirmed = await showInvoiceWarningDialog_(
    'Catat ' + items.length + ' pekerjaan Reviewer pada siklus ' + group.label +
      ' sebagai pembayaran historis PAID? Data ini akan mencegah pembayaran ulang.',
    'Simpan Migrasi PAID'
  );
  if (!confirmed) return;
  showLoading('Menyimpan migrasi pembayaran Reviewer...');
  try {
    const proofInput = document.getElementById('historicalReviewerPaymentProof');
    let proof = null;
    if (proofInput && proofInput.files && proofInput.files[0]) {
      proof = await readHonorariumProofFile_(proofInput.files[0]);
    }
    const result = await callServer('saveHistoricalReviewerMigration', {
      cycleKey: cycleKey,
      paymentDate: paymentDate,
      paymentMethod: paymentMethod,
      paymentReference: getInputValue_('historicalReviewerPaymentReference'),
      notes: getInputValue_('historicalReviewerMigrationNotes'),
      proof: proof,
      items: items
    });
    showToast(result.message, 'success');
    financeManagementState_.honorariumSubTab = 'historical-migration';
    financeManagementState_.honorariumLoaded = false;
    await renderHonorariumWorkRecap_(true);
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally {
    hideLoading();
  }
}

async function createHonorariumDraftBatch_() {
  const data = financeManagementState_.honorariumData || {};
  const edition = String(data.selectedEdition || '');
  if (!edition) return showToast('Pilih edisi pembayaran terlebih dahulu.', 'error');
  const confirmed = await showInvoiceWarningDialog_(
    'Buat Batch Honorarium DRAFT untuk ' + edition + '? Tarif dan unit akan disimpan sebagai snapshot.',
    'Buat Batch DRAFT'
  );
  if (!confirmed) return;
  showLoading('Membuat Batch Honorarium DRAFT...');
  try {
    const result = await callServer('createHonorariumDraftBatch', {
      edition: edition,
      notes: getInputValue_('newHonorariumBatchNotes'),
      isTestBatch: Boolean(document.getElementById('newHonorariumBatchIsTest') && document.getElementById('newHonorariumBatchIsTest').checked)
    });
    showToast(result.message, 'success');
    financeManagementState_.honorariumSubTab = 'payment-batches';
    financeManagementState_.honorariumLoaded = false;
    await renderHonorariumWorkRecap_(true);
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally { hideLoading(); }
}

async function saveHonorariumBatchNotes_(batchId) {
  const field = document.getElementById('batchNotes-' + batchId);
  showLoading('Menyimpan catatan Batch DRAFT...');
  try {
    const result = await callServer('updateHonorariumDraftBatchNotes', {
      batchId: batchId, notes: field ? field.value : ''
    });
    showToast(result.message, 'success');
    financeManagementState_.honorariumSubTab = 'payment-batches';
    financeManagementState_.honorariumLoaded = false;
    await renderHonorariumWorkRecap_(true);
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally { hideLoading(); }
}

async function refreshHonorariumBatchWorkflow_(message) {
  if (message) showToast(message, 'success');
  financeManagementState_.honorariumSubTab = 'payment-batches';
  financeManagementState_.honorariumLoaded = false;
  await renderHonorariumWorkRecap_(true);
}

async function saveHonorariumDraftDetail_(batchId, detailId) {
  const payload = {
    batchId: batchId,
    batchDetailId: detailId,
    recipientId: getInputValue_('detailRecipientId-' + detailId),
    recipientName: getInputValue_('detailRecipientName-' + detailId),
    quantity: getInputValue_('detailQuantity-' + detailId),
    ratePerUnit: getInputValue_('detailRate-' + detailId)
  };
  showLoading('Menyimpan koreksi rincian Batch DRAFT...');
  try {
    const result = await callServer('updateHonorariumDraftDetail', payload);
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function submitHonorariumForReview_(batchId) {
  const confirmed = await showInvoiceWarningDialog_(
    'Ajukan Batch Honorarium kepada Journal Editor? Semua rincian DRAFT harus sudah benar dan lengkap.',
    'Submit for Review'
  );
  if (!confirmed) return;
  showLoading('Mengajukan Batch Honorarium...');
  try {
    const result = await callServer('submitHonorariumBatchForReview', batchId);
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function reviewHonorariumBatch_(batchId) {
  const confirmed = await showInvoiceWarningDialog_(
    'Nyatakan bahwa rincian pekerjaan, penerima, unit, tarif, dan total batch telah diperiksa dan disetujui?',
    'Review & Approve'
  );
  if (!confirmed) return;
  showLoading('Menyimpan persetujuan Journal Editor...');
  try {
    const result = await callServer('reviewHonorariumBatch', batchId);
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function approveHonorariumForPayment_(batchId) {
  const confirmed = await showInvoiceWarningDialog_(
    'Setujui Batch Honorarium ini untuk dibayarkan oleh Finance?',
    'Approve for Payment'
  );
  if (!confirmed) return;
  showLoading('Menyimpan persetujuan Journal Manager...');
  try {
    const result = await callServer('approveHonorariumBatchForPayment', batchId);
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function showHonorariumCorrectionDialog_() {
  return new Promise(function (resolve) {
    const overlay = document.createElement('div');
    overlay.className = 'invoice-warning-overlay';
    overlay.innerHTML = `<div class="invoice-warning-dialog" role="dialog" aria-modal="true" aria-labelledby="honorariumCorrectionTitle">
      <h3 id="honorariumCorrectionTitle">PERINGATAN!</h3>
      <p>Jelaskan bagian yang harus diperbaiki oleh Finance:</p>
      <textarea class="form-control" data-correction-notes rows="4" placeholder="Correction Notes wajib diisi"></textarea>
      <p data-correction-error class="honorarium-dialog-error hidden">Correction Notes wajib diisi.</p>
      <div class="invoice-warning-actions"><button type="button" class="secondary-button" data-choice="cancel">Cancel</button>
        <button type="button" class="danger-button" data-choice="confirm">Return for Correction</button></div>
    </div>`;
    const input = overlay.querySelector('[data-correction-notes]');
    const error = overlay.querySelector('[data-correction-error]');
    function close_(value) {
      document.removeEventListener('keydown', keyHandler_);
      overlay.remove();
      resolve(value);
    }
    function keyHandler_(event) { if (event.key === 'Escape') close_(''); }
    overlay.addEventListener('click', function (event) {
      const choice = event.target && event.target.dataset.choice;
      if (choice === 'cancel' || event.target === overlay) close_('');
      if (choice === 'confirm') {
        const notes = String(input.value || '').trim();
        if (!notes) { error.classList.remove('hidden'); input.focus(); return; }
        close_(notes);
      }
    });
    document.addEventListener('keydown', keyHandler_);
    document.body.appendChild(overlay);
    input.focus();
  });
}

async function returnHonorariumForCorrection_(batchId) {
  const correctionNotes = await showHonorariumCorrectionDialog_();
  if (!correctionNotes) return;
  showLoading('Mengembalikan batch untuk koreksi...');
  try {
    const result = await callServer('returnHonorariumBatchForCorrection', {
      batchId: batchId, correctionNotes: correctionNotes
    });
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function readHonorariumProofFile_(file) {
  return new Promise(function (resolve, reject) {
    if (!file) return reject(new Error('Bukti pembayaran wajib dipilih.'));
    if (file.size > 5 * 1024 * 1024) return reject(new Error('Ukuran bukti pembayaran maksimal 5 MB.'));
    if (['application/pdf', 'image/jpeg', 'image/png'].indexOf(file.type) === -1) {
      return reject(new Error('Bukti pembayaran wajib berupa PDF, JPG, atau PNG.'));
    }
    const reader = new FileReader();
    reader.onload = function () { resolve({base64: reader.result, mimeType: file.type, fileName: file.name}); };
    reader.onerror = function () { reject(new Error('Bukti pembayaran gagal dibaca.')); };
    reader.readAsDataURL(file);
  });
}

async function confirmHonorariumPaid_(batchId) {
  const paymentDate = getInputValue_('batchPaymentDate-' + batchId);
  const paymentMethod = getInputValue_('batchPaymentMethod-' + batchId);
  const paymentReference = getInputValue_('batchPaymentReference-' + batchId);
  const proofInput = document.getElementById('batchPaymentProof-' + batchId);
  if (!paymentDate || !paymentMethod || !paymentReference || !proofInput || !proofInput.files[0]) {
    return showToast('Tanggal, metode, referensi, dan bukti pembayaran wajib diisi.', 'error');
  }
  const confirmed = await showInvoiceWarningDialog_(
    'Konfirmasikan hanya jika seluruh Honorarium dalam batch sudah benar-benar dibayarkan. Setelah PAID, data akan dikunci permanen.',
    'Confirm as Paid'
  );
  if (!confirmed) return;
  showLoading('Mengunggah bukti dan mengonfirmasi pembayaran...');
  try {
    const proof = await readHonorariumProofFile_(proofInput.files[0]);
    const result = await callServer('confirmHonorariumBatchPaid', {
      batchId: batchId, paymentDate: paymentDate, paymentMethod: paymentMethod,
      paymentReference: paymentReference, proof: proof
    });
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function cancelHonorariumDraft_(batchId) {
  const reason = await showHonorariumCorrectionDialog_();
  if (!reason) return;
  showLoading('Membatalkan Batch DRAFT...');
  try {
    const result = await callServer('cancelHonorariumDraftBatch', {batchId: batchId, reason: reason});
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function toggleHonorariumCorrectionPaymentFields_(batchId) {
  const isUnderpayment = getInputValue_('batchCorrectionType-' + batchId) === 'UNDERPAYMENT';
  ['batchCorrectionDate-', 'batchCorrectionMethod-', 'batchCorrectionReference-', 'batchCorrectionProof-']
    .forEach(function (prefix) {
      const field = document.getElementById(prefix + batchId);
      if (field) field.disabled = !isUnderpayment;
    });
}

async function submitHonorariumAdministrativeCorrection_(batchId) {
  const correctionType = getInputValue_('batchCorrectionType-' + batchId);
  const amount = Number(getInputValue_('batchCorrectionAmount-' + batchId) || 0);
  const reason = getInputValue_('batchCorrectionReason-' + batchId);
  if (!(amount > 0) || !reason) return showToast('Nilai dan alasan koreksi wajib diisi.', 'error');
  const payload = {batchId: batchId, correctionType: correctionType, amount: amount,
    reason: reason, notes: getInputValue_('batchCorrectionNotes-' + batchId),
    paymentDate: getInputValue_('batchCorrectionDate-' + batchId),
    paymentMethod: getInputValue_('batchCorrectionMethod-' + batchId),
    paymentReference: getInputValue_('batchCorrectionReference-' + batchId)};
  if (correctionType === 'UNDERPAYMENT') {
    const proofInput = document.getElementById('batchCorrectionProof-' + batchId);
    if (!payload.paymentDate || !payload.paymentMethod || !payload.paymentReference ||
        !proofInput || !proofInput.files[0]) {
      return showToast('Pembayaran tambahan memerlukan tanggal, metode, referensi, dan bukti.', 'error');
    }
    payload.proof = await readHonorariumProofFile_(proofInput.files[0]);
  }
  const confirmed = await showInvoiceWarningDialog_(
    'Catat koreksi administratif untuk batch PAID? Transaksi asli tetap tersimpan dan ditandai PAID - CORRECTED.',
    'Record Correction'
  );
  if (!confirmed) return;
  showLoading('Mencatat koreksi administratif...');
  try {
    const result = await callServer('createHonorariumAdministrativeCorrection', payload);
    await refreshHonorariumBatchWorkflow_(result.message);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function downloadHonorariumReport_(batchId, reportType) {
  showLoading(reportType === 'final' ? 'Menyiapkan Final Payment Report...' : 'Menyiapkan Payment Authorization Report...');
  try {
    const result = await callServer('downloadHonorariumBatchReport', batchId, reportType);
    if (!result || !result.base64) throw new Error('File laporan tidak berhasil dibuat.');
    const blob = base64ToDownloadBlob_(result.base64, result.mimeType);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = result.fileName; anchor.style.display = 'none';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function changeHonorariumRateRole_() {
  const role = getInputValue_('honorariumRateRole').toUpperCase();
  const scheme = document.getElementById('honorariumRateScheme');
  if (!scheme) return;
  if (role === 'SECTION EDITOR') {
    scheme.disabled = false;
    scheme.innerHTML = '<option value="REGULAR">REGULAR</option><option value="NON-REGULAR">NON-REGULAR</option>';
  } else {
    scheme.innerHTML = '<option value="STANDARD">STANDARD</option>';
    scheme.value = 'STANDARD';
    scheme.disabled = true;
  }
}

function editHonorariumRate_(index) {
  const data = financeManagementState_.honorariumData || {};
  const record = (((data.rateData || {}).records) || [])[Number(index)];
  if (!record) return;
  setInputValue_('honorariumRateId', record.rateId);
  setInputValue_('honorariumRateRole', record.recipientRole);
  changeHonorariumRateRole_();
  setInputValue_('honorariumRateScheme', record.articleScheme);
  setInputValue_('honorariumRateAmount', record.ratePerUnit);
  setInputValue_('honorariumRateNotes', record.notes);
  const button = document.getElementById('saveHonorariumRateButton');
  if (button) button.textContent = 'Perbarui Tarif';
  document.getElementById('honorariumRateRole')?.scrollIntoView({behavior: 'smooth', block: 'center'});
}

function resetHonorariumRateForm_() {
  const form = document.getElementById('honorariumRateForm');
  if (form) form.reset();
  setInputValue_('honorariumRateId', '');
  changeHonorariumRateRole_();
  const button = document.getElementById('saveHonorariumRateButton');
  if (button) button.textContent = 'Simpan Tarif';
}

async function submitHonorariumRate_(event) {
  event.preventDefault();
  const form = document.getElementById('honorariumRateForm');
  if (!form || !form.reportValidity()) return;
  const role = getInputValue_('honorariumRateRole');
  const schemeElement = document.getElementById('honorariumRateScheme');
  const payload = {
    rateId: getInputValue_('honorariumRateId'),
    recipientRole: role,
    articleScheme: schemeElement ? schemeElement.value : 'STANDARD',
    ratePerUnit: getInputValue_('honorariumRateAmount'),
    activeStatus: 'ACTIVE',
    notes: getInputValue_('honorariumRateNotes')
  };
  showLoading(payload.rateId ? 'Memperbarui tarif Honorarium...' : 'Menyimpan tarif Honorarium...');
  try {
    const result = await callServer('saveHonorariumRate', payload);
    showToast(result.message, 'success');
    financeManagementState_.honorariumSubTab = 'master-rates';
    financeManagementState_.honorariumData =
      financeManagementState_.honorariumData || {};
    financeManagementState_.honorariumData.rateData = result;
    financeManagementState_.honorariumLoaded = true;
    renderHonorariumWorkRecapContent_();
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally {
    hideLoading();
  }
}

async function saveRejectedEditorHonorariumPercentage_() {
  const field = document.getElementById('rejectedEditorHonorariumPercentage');
  const percentage = Number(field ? field.value : NaN);
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
    return showToast('Persentase harus berada antara 0 sampai 100.', 'error');
  }
  const confirmed = await showInvoiceWarningDialog_(
    'Simpan honorarium editor untuk artikel ditolak final sebesar ' + percentage + '%?',
    'Simpan Persentase'
  );
  if (!confirmed) return;
  showLoading('Menyimpan persentase honorarium artikel ditolak...');
  try {
    const result = await callServer('saveRejectedEditorHonorariumPercentage', percentage);
    showToast(result.message, 'success');
    financeManagementState_.honorariumSubTab = 'master-rates';
    financeManagementState_.honorariumLoaded = false;
    await renderHonorariumWorkRecap_(true);
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally {
    hideLoading();
  }
}

function financeToday_() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function financeAddDays_(isoDate, days) {
  const date = new Date(String(isoDate || financeToday_()) + 'T00:00:00');
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

async function renderInvoiceManagementPage_(force) {
  const container = document.getElementById('invoiceManagementContent');
  if (!container) return;
  if (financeManagementState_.invoiceLoaded && !force &&
      container.querySelector('#uninvoicedArticleCard')) return;
  container.innerHTML = '<div class="content-card"><p class="empty-state">Memuat Invoice Management...</p></div>';
  try {
    const result = await callServer('getInvoiceManagementPageData', financeManagementState_.invoiceFilters);
    financeManagementState_.invoiceLoaded = true;
    financeManagementState_.invoiceRecords = (result.records || []).concat(result.paidRecords || []);
    financeManagementState_.invoiceData = result;
    financeManagementState_.uninvoicedArticles = result.uninvoicedArticles || [];
    financeManagementState_.canEdit = Boolean(result.canEdit);
    const readonly = result.canEdit ? '' : 'disabled';
    const today = financeToday_();
    container.innerHTML = `
      <div id="invoiceFormCard" class="content-card invoice-form-card">
        <div class="card-heading">
          <div>
            <h3>Invoice Management</h3>
            <p>Buat Invoice dari artikel Accepted. Nomor resmi dibuat otomatis ketika Issue Invoice.</p>
          </div>
          <button type="button" class="primary-button" onclick="returnToInvoiceList_()">Kembali ke Daftar</button>
        </div>
        ${result.canEdit ? '' : '<p class="permission-note">Mode hanya lihat. Invoice hanya dapat dikelola oleh Admin atau Tim Finance.</p>'}
        <form id="invoiceManagementForm" onsubmit="saveInvoiceDraftFromForm_(event)">
          <input type="hidden" id="invoiceRecordId">
          <input type="hidden" id="invoiceReissuedFrom">
          <div class="form-grid">
            <div class="form-group article-id-lookup-group">
              <label>Article ID</label>
              <div class="article-id-lookup-row">
                <input id="invoiceArticleId" class="form-control article-id-input" required ${readonly}
                       placeholder="Masukkan Article ID">
                <button type="button" class="primary-button article-id-show-button" ${readonly}
                        onclick="loadInvoiceArticle_()">Show Data</button>
              </div>
            </div>
            <div class="form-group invoice-apc-policy-group"><label>APC Policy</label>
              <input id="invoiceApcPolicy" class="form-control calculated-field" readonly
                     title="Diambil otomatis dari Article Accepted dan hanya menjadi pedoman Finance."></div>
            <div class="form-group full-width"><label>Article Title</label>
              <textarea id="invoiceArticleTitle" class="form-control" rows="2" readonly></textarea></div>
            <div class="form-group"><label>Corresponding Author</label>
              <input id="invoiceCorrespondingAuthor" class="form-control" required ${readonly}></div>
            <div class="form-group"><label>Correspondence Email</label>
              <input id="invoiceCorrespondenceEmail" type="email" class="form-control" readonly></div>
            <div class="form-group"><label>Alternative Email (Optional)</label>
              <input id="invoiceAlternativeEmail" type="email" class="form-control" ${readonly}
                     placeholder="Penerima utama kedua"></div>
            <div class="form-group"><label>Accepted Date</label>
              <input id="invoiceAcceptedDate" type="date" class="form-control" readonly></div>
            <div class="form-group full-width"><label>Affiliation</label>
              <textarea id="invoiceAffiliation" class="form-control" rows="2" readonly></textarea></div>
            <div class="form-group"><label>Country</label>
              <input id="invoiceCountry" class="form-control" readonly></div>
            <div class="form-group"><label>Invoice Date</label>
              <input id="invoiceDate" type="date" class="form-control" value="${today}" ${readonly}
                     onchange="updateInvoiceDueLimit_()" required></div>
            <div class="form-group"><label>Due Date (Maksimal 14 Hari)</label>
              <input id="invoiceDueDate" type="date" class="form-control" value="${financeAddDays_(today, 14)}" ${readonly} required></div>
          </div>
          <section class="invoice-currency-card">
            <h4>Payment Details</h4>
            <p>Nilai USD dan kurs diisi oleh Finance. Nilai IDR dan seluruh total dihitung otomatis.</p>
            <div class="invoice-rate-grid">
              <div class="form-group"><label>Exchange Rate (USD/IDR)</label>
                <input id="invoiceExchangeRate" type="number" min="1" step="1" class="form-control numeric-field" ${readonly} oninput="updateInvoiceCalculation_()" required></div>
              <div class="form-group"><label>Exchange Rate Date</label>
                <input id="invoiceExchangeRateDate" type="date" class="form-control numeric-field" ${readonly} required></div>
              <div class="form-group"><label>Source</label>
                <input id="invoiceExchangeRateSource" class="form-control" ${readonly} placeholder="Contoh: Bank Indonesia" required></div>
            </div>
            <div class="invoice-calculation-table">
              <div class="invoice-calc-head"><span>Description</span><span>USD</span><span>IDR</span></div>
              <div class="invoice-calc-row"><label>APC (Article Publishing Charge)</label>
                <input id="invoiceApcUsd" type="number" min="0.01" step="0.01" class="form-control numeric-field" ${readonly} oninput="updateInvoiceCalculation_()" required>
                <input id="invoiceApcIdr" class="form-control numeric-field calculated-field" readonly></div>
              <div class="invoice-calc-row"><label>Expedited Review</label>
                <input id="invoiceExpeditedUsd" type="number" min="0" step="0.01" value="0" class="form-control numeric-field" ${readonly} oninput="updateInvoiceCalculation_()">
                <input id="invoiceExpeditedIdr" class="form-control numeric-field calculated-field" readonly></div>
              <div class="invoice-calc-row"><label>Additional Editorial Services</label>
                <input id="invoiceOtherUsd" type="number" min="0" step="0.01" value="0" class="form-control numeric-field" ${readonly} oninput="updateInvoiceCalculation_()">
                <input id="invoiceOtherIdr" class="form-control numeric-field calculated-field" readonly></div>
              <div class="invoice-calc-row invoice-subtotal-row"><label>Subtotal</label>
                <input id="invoiceSubtotalUsd" class="form-control numeric-field calculated-field" readonly>
                <input id="invoiceSubtotalIdr" class="form-control numeric-field calculated-field" readonly></div>
              <div class="invoice-calc-row"><label>Tax Rate (%)</label>
                <input id="invoiceTaxRate" type="number" min="0" max="100" step="0.01" class="form-control numeric-field" ${readonly} oninput="updateInvoiceCalculation_()" required>
                <input class="form-control numeric-field calculated-field" value="—" readonly></div>
              <div class="invoice-calc-row"><label>Tax Amount</label>
                <input id="invoiceTaxUsd" class="form-control numeric-field calculated-field" readonly>
                <input id="invoiceTaxIdr" class="form-control numeric-field calculated-field" readonly></div>
              <div class="invoice-calc-row invoice-grand-total-row"><label>TOTAL AMOUNT</label>
                <input id="invoiceTotalUsd" class="form-control numeric-field calculated-field" readonly>
                <input id="invoiceTotalIdr" class="form-control numeric-field calculated-field" readonly></div>
            </div>
          </section>
          <div class="form-grid">
            <div class="form-group full-width"><label>Notes</label>
              <textarea id="invoiceNotes" class="form-control" rows="3" ${readonly}></textarea></div>
          </div>
          <div class="button-row">
            <button type="submit" class="primary-button" ${readonly}>Save Draft</button>
            <button type="button" class="secondary-button" onclick="resetInvoiceForm_()">Clear Form</button>
          </div>
        </form>
      </div>
      <div id="uninvoicedArticleCard" class="content-card">
        <div class="card-heading">
          <div>
            <h3>Artikel Belum Invoice</h3>
            <p>Daftar otomatis artikel dengan status ACCEPTED dan BELUM INVOICE.</p>
          </div>
          <button type="button" class="secondary-button" onclick="renderInvoiceManagementPage_(true)">Muat Ulang</button>
        </div>
        <div class="finance-list-controls">
          <div class="finance-search-group">
            <input type="search" class="form-control" placeholder="Article ID atau Title"
              aria-label="Cari artikel belum Invoice" data-uninvoiced-search
              onkeydown="if(event.key==='Enter'){event.preventDefault();filterUninvoicedInvoiceArticles_(this.value)}">
            <button type="button" class="primary-button"
              onclick="filterUninvoicedInvoiceArticles_(this.previousElementSibling.value)">Cari</button>
            <button type="button" class="secondary-button"
              onclick="const input=this.parentElement.querySelector('[data-uninvoiced-search]');input.value='';filterUninvoicedInvoiceArticles_('')">Bersihkan</button>
          </div>
        </div>
        <div id="uninvoicedAcceptedTable">${renderUninvoicedAcceptedTable_()}</div>
      </div>
      <div class="content-card">
        <div class="card-heading"><div><h3>Daftar Invoice</h3>
          <p>Invoice yang belum lunas dan perlu tindak lanjut.</p></div></div>
        <div id="invoiceManagementTable">${renderFinanceInvoiceList_('active', result)}</div>
      </div>
      <div class="content-card">
        <div class="card-heading"><div><h3>Daftar Invoice Lunas</h3>
          <p>Invoice PAID untuk artikel yang belum PUBLISH.</p></div></div>
        <div id="paidInvoiceManagementTable">${renderFinanceInvoiceList_('paid', result)}</div>
      </div>
      `;
    /* Tampilan awal memprioritaskan daftar pekerjaan Finance.
       Form dibuat tetapi belum terlihat, supaya tombol Edit Draft tetap bekerja. */
    const formCard = document.getElementById('invoiceFormCard');
    const listCard = document.getElementById('uninvoicedArticleCard');
    if (formCard && listCard) {
      container.insertBefore(listCard, formCard);
      formCard.hidden = true;
    }
    updateInvoiceDueLimit_();
  } catch (error) {
    container.innerHTML = '<div class="content-card"><p class="empty-state">Invoice Management gagal dimuat.</p></div>';
    showToast(settingsErrorMessage_(error), 'error');
  }
}

function showInvoiceForm_() {
  const container = document.getElementById('invoiceManagementContent');
  const formCard = document.getElementById('invoiceFormCard');
  const listCard = document.getElementById('uninvoicedArticleCard');
  if (!container || !formCard || !listCard) return;
  container.insertBefore(formCard, listCard);
  formCard.hidden = false;
  formCard.scrollIntoView({behavior: 'smooth', block: 'start'});
}

async function returnToInvoiceList_() {
  const container = document.getElementById('invoiceManagementContent');
  const formCard = document.getElementById('invoiceFormCard');
  const listCard = document.getElementById('uninvoicedArticleCard');
  if (!container || !formCard || !listCard) return;
  if (formCard.hidden) return;
  const confirmed = await showApplicationConfirmation_({
    title: 'PERINGATAN!',
    message: 'Kembali ke daftar? Perubahan form yang belum disimpan akan dibuang.',
    confirmLabel: 'Ya, Kembali ke Daftar',
    cancelLabel: 'Batal'
  });
  if (!confirmed || !formCard.isConnected || formCard.hidden) return;
  resetInvoiceForm_();
  container.insertBefore(listCard, formCard);
  formCard.hidden = true;
  listCard.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function changeMasterTestCleanupType_() {
  const type = getInputValue_('testCleanupType');
  const isBatch = type === 'HONORARIUM_BATCH';
  const isFinancial = type === 'FINANCIAL_TRANSACTION';
  const label = document.getElementById('testCleanupTargetLabel');
  const input = document.getElementById('testCleanupTargetId');
  if (label) label.textContent = isBatch ? 'Test Honorarium Batch ID' : isFinancial ? 'Test Financial Transaction ID' : 'Test Article ID';
  if (input) { input.value = ''; input.placeholder = isBatch ? 'Contoh: HB-JIP-20260908-ABC123' : isFinancial ? 'Contoh: TRX-JIP-20260908-A1B2C3D' : 'Contoh: TEST-INV-001'; }
  testDataCleanupPreview_ = null;
  const host = document.getElementById('testCleanupPreview');
  if (host) host.innerHTML = '';
}

async function previewMasterTestDataCleanup_() {
  const cleanupType = getInputValue_('testCleanupType') || 'ARTICLE';
  const targetId = getInputValue_('testCleanupTargetId').toUpperCase();
  if (cleanupType === 'ARTICLE' && !targetId.startsWith('TEST-')) {
    return showToast('Article ID pengujian wajib diawali TEST-.', 'error');
  }
  if (!targetId) return showToast('ID data uji wajib diisi.', 'error');
  showLoading('Memeriksa data pengujian...');
  try {
    const result = cleanupType === 'HONORARIUM_BATCH'
      ? await callServer('getHonorariumTestCleanupPreview', targetId)
      : cleanupType === 'FINANCIAL_TRANSACTION'
        ? await callServer('getFinancialTestCleanupPreview', targetId)
        : await callServer('getTestDataCleanupPreview', targetId);
    testDataCleanupPreview_ = Object.assign({cleanupType: cleanupType, targetId: targetId}, result);
    const host = document.getElementById('testCleanupPreview');
    const rows = (result.affectedSheets || []).map(function (item) {
      return `<tr><td>${escapeHtml(item.sheetName)}</td><td>${escapeHtml(item.rowCount)}</td></tr>`;
    }).join('');
    host.innerHTML = `
      <div class="permission-note test-cleanup-warning">⚠️ Penghapusan hanya untuk data uji dan tidak dapat dibatalkan dari aplikasi.</div>
      <div class="table-wrapper"><table class="data-table">
        <thead><tr><th>Lokasi Data</th><th>Jumlah Baris</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="2">Tidak ditemukan data.</td></tr>'}</tbody>
      </table></div>
      <p><strong>Total baris:</strong> ${escapeHtml(result.totalRows)} &nbsp; | &nbsp;
        ${cleanupType === 'ARTICLE' ? '<strong>PDF Invoice:</strong> ' + escapeHtml(result.invoicePdfCount) + ' &nbsp; | &nbsp;' :
          cleanupType === 'HONORARIUM_BATCH' ? '<strong>Status Batch:</strong> ' + escapeHtml(result.batchStatus || '-') + ' &nbsp; | &nbsp;' :
          '<strong>Status Transaksi:</strong> ' + escapeHtml(result.transactionStatus || '-') + ' &nbsp; | &nbsp;'}
        <strong>Bukti Pembayaran:</strong> ${escapeHtml(result.paymentProofCount)}</p>
      ${result.invoiceNumbers && result.invoiceNumbers.length
        ? '<p><strong>Invoice:</strong> ' + result.invoiceNumbers.map(escapeHtml).join(', ') + '</p>' : ''}
      ${result.totalRows ? `
        <label>Ketik kembali <strong>${escapeHtml(targetId)}</strong> untuk konfirmasi
          <input id="testCleanupConfirmationId" class="form-control" autocomplete="off">
        </label>
        <button type="button" class="danger-button" onclick="executeMasterTestDataCleanup_()">Delete Test Data</button>` : ''}`;
  } catch (error) {
    testDataCleanupPreview_ = null;
    showToast(settingsErrorMessage_(error), 'error');
  } finally {
    hideLoading();
  }
}

async function executeMasterTestDataCleanup_() {
  if (!testDataCleanupPreview_) return;
  const confirmation = getInputValue_('testCleanupConfirmationId').toUpperCase();
  if (confirmation !== String(testDataCleanupPreview_.targetId || '').toUpperCase()) {
    showToast('Konfirmasi ID tidak sesuai.', 'error');
    return;
  }
  const confirmed = await showInvoiceWarningDialog_(
    'Hapus permanen seluruh data uji ' + confirmation + '? Activity Log tetap disimpan.',
    'Hapus Data'
  );
  if (!confirmed) return;
  showLoading('Membersihkan data pengujian...');
  try {
    const cleanupType = testDataCleanupPreview_.cleanupType;
    const result = cleanupType === 'HONORARIUM_BATCH'
      ? await callServer('cleanupTestHonorariumBatch', {batchId: testDataCleanupPreview_.targetId, confirmationBatchId: confirmation})
      : cleanupType === 'FINANCIAL_TRANSACTION'
        ? await callServer('cleanupTestFinancialTransaction', {transactionId: testDataCleanupPreview_.targetId, confirmationTransactionId: confirmation})
        : await callServer('cleanupTestArticleData', {articleId: testDataCleanupPreview_.targetId, confirmationArticleId: confirmation});
    showToast(result.message, 'success');
    testDataCleanupPreview_ = null;
    financeManagementState_.invoiceLoaded = false;
    financeManagementState_.paymentLoaded = false;
    financeManagementState_.financialLoaded = false;
    reportsDashboardState_.loaded = false;
    pageRefreshNeeded_.dashboard = true;
    pageRefreshNeeded_.editorProcess = true;
    pageRefreshNeeded_.articleAccepted = true;
    financeManagementState_.honorariumLoaded = false;
    const cleanupArticleInput = document.getElementById('testCleanupTargetId');
    const cleanupPreviewHost = document.getElementById('testCleanupPreview');
    if (cleanupArticleInput) cleanupArticleInput.value = '';
    if (cleanupPreviewHost) cleanupPreviewHost.innerHTML = '';
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally {
    hideLoading();
  }
}

function renderUninvoicedAcceptedTable_(items) {
  const records = items || financeManagementState_.uninvoicedArticles || [];
  if (!records.length) {
    return '<p class="empty-state">Tidak ada artikel ACCEPTED yang menunggu pembuatan Invoice.</p>';
  }
  const rows = records.map(function (record) {
    return `<tr>
      <td><strong>${escapeHtml(record.articleId)}</strong></td>
      <td class="invoice-title-cell">${escapeHtml(record.title || '-')}</td>
      <td>${escapeHtml(record.correspondingAuthor || '-')}</td>
      <td>${escapeHtml(record.acceptedDate || '-')}</td>
      <td><span class="invoice-status">${escapeHtml(record.apcStatus || 'BELUM INVOICE')}</span></td>
      <td>
        <button type="button" class="primary-button" ${financeManagementState_.canEdit ? '' : 'disabled'}
          data-article-id="${escapeHtml(record.articleId)}"
          onclick="selectUninvoicedArticle_(this.dataset.articleId)">Buat Invoice</button>
      </td>
    </tr>`;
  }).join('');
  return `<div class="table-wrapper uninvoiced-invoice-table-wrapper finance-seven-row-table">
    <table class="data-table uninvoiced-invoice-table">
      <thead><tr><th>Article ID</th><th>Article Title</th><th>Corresponding Author</th><th>Accepted Date</th><th>APCs Status</th><th>Tindakan</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

async function selectUninvoicedArticle_(articleId) {
  if (!financeManagementState_.canEdit) return;
  resetInvoiceForm_();
  showInvoiceForm_();
  setInvoiceFormValue_('invoiceArticleId', articleId);
  await loadInvoiceArticle_();
  const form = document.getElementById('invoiceManagementForm');
  if (form) form.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function renderInvoiceManagementTable_(records, paidView) {
  records = records || financeManagementState_.invoiceRecords || [];
  if (!records.length) return '<p class="empty-state">Belum ada Invoice.</p>';
  const canEdit = financeManagementState_.canEdit;
  const rows = records.map(function (record) {
    const status = String(record.status || '').toUpperCase();
    const issueDisabled = !canEdit || status !== 'DRAFT';
    const sendDisabled = !canEdit || ['ISSUED', 'SENT'].indexOf(status) === -1;
    const cancelDisabled = !canEdit || ['ISSUED', 'SENT'].indexOf(status) === -1;
    const reissueDisabled = !canEdit || status !== 'CANCELLED';
    return `<tr>
      <td><strong>${escapeHtml(record.invoiceNumber || 'DRAFT')}</strong></td>
      <td>${escapeHtml(record.articleId)}</td>
      <td class="invoice-title-cell">${escapeHtml(record.title)}</td>
      <td class="invoice-author-cell">${escapeHtml(record.correspondingAuthor)}</td>
      <td>${escapeHtml(record.totalUsd.toFixed(2))}</td>
      <td>${escapeHtml(new Intl.NumberFormat('id-ID').format(record.totalIdr))}</td>
      <td><span class="invoice-status invoice-status-${escapeHtml(status.toLowerCase())}">${escapeHtml(status)}</span>
        ${record.needsReview ? '<span class="finance-status-alert">Perlu Pemeriksaan</span>' : ''}</td>
      <td>${escapeHtml(record.dueDate)}</td>
      <td class="invoice-actions${paidView ? ' paid-invoice-actions' : ''}">
        ${paidView ? `<button class="secondary-button" onclick="viewInvoice_('${escapeHtml(record.invoiceId)}')">View Invoice</button>
          <button class="secondary-button" onclick="downloadInvoiceAction_('${escapeHtml(record.invoiceId)}')">Download PDF</button>` : `
          ${status === 'DRAFT' && canEdit ? `<button class="secondary-button" onclick="openInvoiceDraft_('${escapeHtml(record.invoiceId)}')">Edit Draft</button>` : ''}
          <button class="secondary-button" onclick="viewInvoice_('${escapeHtml(record.invoiceId)}')">View Invoice</button>
          <button class="primary-button" ${issueDisabled ? 'disabled' : ''} onclick="issueInvoiceAction_('${escapeHtml(record.invoiceId)}')">Issue Invoice</button>
          <button class="secondary-button" ${sendDisabled ? 'disabled' : ''} onclick="sendInvoiceAction_('${escapeHtml(record.invoiceId)}')">Send Invoice</button>
          <button class="secondary-button" onclick="downloadInvoiceAction_('${escapeHtml(record.invoiceId)}')">Download PDF</button>
          <button class="danger-button" ${cancelDisabled ? 'disabled' : ''} onclick="cancelInvoiceAction_('${escapeHtml(record.invoiceId)}')">Cancel Invoice</button>
          <button class="secondary-button" ${reissueDisabled ? 'disabled' : ''} onclick="reissueInvoiceAction_('${escapeHtml(record.invoiceId)}')">Reissue Invoice</button>`}
      </td>
    </tr>`;
  }).join('');
  return `<div class="table-wrapper invoice-table-wrapper finance-seven-row-table"><table class="data-table invoice-management-table${paidView ? ' paid-invoice-management-table' : ''}">
    <thead><tr><th>Invoice Number</th><th>Article ID</th><th>Article Title</th><th>Corresponding Author</th>
    <th>Total USD</th><th>Total IDR</th><th>Status</th><th>Due Date</th><th>Tindakan</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function invoiceRecordById_(invoiceId) {
  return (financeManagementState_.invoiceRecords || []).find(function (record) {
    return record.invoiceId === invoiceId;
  });
}

function setInvoiceFormValue_(id, value) {
  const field = document.getElementById(id);
  if (field) field.value = value == null ? '' : value;
}

async function loadInvoiceArticle_() {
  const articleId = getInputValue_('invoiceArticleId');
  if (!articleId) return showToast('Masukkan Article ID terlebih dahulu.', 'error');
  showLoading('Mengambil data Article Accepted...');
  try {
    const result = await callServer('getInvoiceArticleById', articleId);
    if (result.existingInvoice) {
      await openInvoiceDraft_(result.existingInvoice.invoiceId, result.article);
      showToast('Artikel ini sudah memiliki Invoice aktif.', 'info');
      return;
    }
    const data = result.article;
    financeManagementState_.currentArticle = data;
    setInvoiceFormValue_('invoiceArticleId', data.articleId);
    setInvoiceFormValue_('invoiceArticleTitle', data.title);
    setInvoiceFormValue_('invoiceCorrespondingAuthor', data.correspondingAuthor);
    setInvoiceFormValue_('invoiceCorrespondenceEmail', data.correspondenceEmail);
    setInvoiceFormValue_('invoiceAcceptedDate', data.acceptedDate);
    setInvoiceFormValue_('invoiceApcPolicy', data.apcPolicy);
    setInvoiceFormValue_('invoiceAffiliation', data.affiliation);
    setInvoiceFormValue_('invoiceCountry', data.country);
    document.getElementById('invoiceArticleId').readOnly = true;
    if (!getInputValue_('invoiceExchangeRateDate')) setInvoiceFormValue_('invoiceExchangeRateDate', financeToday_());
    if (!getInputValue_('invoiceExchangeRateSource')) setInvoiceFormValue_('invoiceExchangeRateSource', 'Bank Indonesia');
    showToast('Data artikel berhasil ditampilkan.', 'success');
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally { hideLoading(); }
}

async function openInvoiceDraft_(invoiceId, articleData) {
  const record = invoiceRecordById_(invoiceId);
  if (!record) return;
  showInvoiceForm_();
  financeManagementState_.currentInvoiceId = invoiceId;
  setInvoiceFormValue_('invoiceRecordId', invoiceId);
  setInvoiceFormValue_('invoiceArticleId', record.articleId);
  setInvoiceFormValue_('invoiceArticleTitle', record.title);
  setInvoiceFormValue_('invoiceCorrespondingAuthor', record.correspondingAuthor);
  setInvoiceFormValue_('invoiceCorrespondenceEmail', record.correspondenceEmail);
  setInvoiceFormValue_('invoiceAlternativeEmail', record.alternativeEmail);
  setInvoiceFormValue_('invoiceApcUsd', record.apcUsd);
  setInvoiceFormValue_('invoiceExpeditedUsd', record.expeditedUsd || 0);
  setInvoiceFormValue_('invoiceOtherUsd', record.otherUsd || 0);
  setInvoiceFormValue_('invoiceTaxRate', record.taxRate);
  setInvoiceFormValue_('invoiceExchangeRate', record.exchangeRate);
  setInvoiceFormValue_('invoiceExchangeRateDate', record.exchangeRateDate);
  setInvoiceFormValue_('invoiceExchangeRateSource', record.exchangeRateSource || 'Bank Indonesia');
  setInvoiceFormValue_('invoiceDate', record.invoiceDate);
  setInvoiceFormValue_('invoiceDueDate', record.dueDate);
  setInvoiceFormValue_('invoiceReissuedFrom', record.reissuedFrom);
  setInvoiceFormValue_('invoiceNotes', record.notes);
  if (!articleData) {
    try {
      const sourceResult = await callServer('getInvoiceArticleById', record.articleId);
      articleData = sourceResult.article;
    } catch (error) {
      articleData = null;
    }
  }
  setInvoiceFormValue_('invoiceApcPolicy', articleData && articleData.apcPolicy || '');
  document.getElementById('invoiceArticleId').readOnly = true;
  updateInvoiceDueLimit_();
  updateInvoiceCalculation_();
  document.getElementById('invoiceManagementForm')?.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function updateInvoiceDueLimit_() {
  const date = getInputValue_('invoiceDate') || financeToday_();
  const due = document.getElementById('invoiceDueDate');
  if (!due) return;
  due.min = date;
  due.max = financeAddDays_(date, 14);
  if (!due.value || due.value < due.min || due.value > due.max) due.value = due.max;
}

function updateInvoiceCalculation_() {
  const apc = Number(getInputValue_('invoiceApcUsd') || 0);
  const expedited = Number(getInputValue_('invoiceExpeditedUsd') || 0);
  const other = Number(getInputValue_('invoiceOtherUsd') || 0);
  const taxRate = Number(getInputValue_('invoiceTaxRate') || 0);
  const rate = Number(getInputValue_('invoiceExchangeRate') || 0);
  const subtotal = Math.round((apc + expedited + other) * 100) / 100;
  const tax = Math.round(subtotal * taxRate) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const apcIdr = Math.round(apc * rate);
  const expeditedIdr = Math.round(expedited * rate);
  const otherIdr = Math.round(other * rate);
  const subtotalIdr = apcIdr + expeditedIdr + otherIdr;
  const taxIdr = Math.round(tax * rate);
  setInvoiceFormValue_('invoiceSubtotalUsd', subtotal.toFixed(2));
  setInvoiceFormValue_('invoiceTaxUsd', tax.toFixed(2));
  setInvoiceFormValue_('invoiceTotalUsd', total.toFixed(2));
  setInvoiceFormValue_('invoiceApcIdr', apcIdr ? new Intl.NumberFormat('id-ID').format(apcIdr) : '');
  setInvoiceFormValue_('invoiceExpeditedIdr', new Intl.NumberFormat('id-ID').format(expeditedIdr));
  setInvoiceFormValue_('invoiceOtherIdr', new Intl.NumberFormat('id-ID').format(otherIdr));
  setInvoiceFormValue_('invoiceSubtotalIdr', new Intl.NumberFormat('id-ID').format(subtotalIdr));
  setInvoiceFormValue_('invoiceTaxIdr', taxIdr ? new Intl.NumberFormat('id-ID').format(taxIdr) : '');
  setInvoiceFormValue_('invoiceTotalIdr', rate ? new Intl.NumberFormat('id-ID').format(subtotalIdr + taxIdr) : '');
}

async function saveInvoiceDraftFromForm_(event) {
  event.preventDefault();
  if (!financeManagementState_.canEdit) return;
  const form = document.getElementById('invoiceManagementForm');
  if (!form.reportValidity()) return;
  const payload = {
    invoiceId: getInputValue_('invoiceRecordId'),
    articleId: getInputValue_('invoiceArticleId'),
    correspondingAuthor: getInputValue_('invoiceCorrespondingAuthor'),
    alternativeEmail: getInputValue_('invoiceAlternativeEmail'),
    invoiceDate: getInputValue_('invoiceDate'),
    dueDate: getInputValue_('invoiceDueDate'),
    apcUsd: getInputValue_('invoiceApcUsd'),
    expeditedUsd: getInputValue_('invoiceExpeditedUsd'),
    otherUsd: getInputValue_('invoiceOtherUsd'),
    taxRate: getInputValue_('invoiceTaxRate'),
    exchangeRate: getInputValue_('invoiceExchangeRate'),
    exchangeRateDate: getInputValue_('invoiceExchangeRateDate'),
    exchangeRateSource: getInputValue_('invoiceExchangeRateSource'),
    reissuedFrom: getInputValue_('invoiceReissuedFrom'),
    notes: getInputValue_('invoiceNotes')
  };
  showLoading('Menyimpan Draft Invoice...');
  try {
    const result = await callServer('saveInvoiceDraft', payload);
    showToast(result.message, 'success');
    financeManagementState_.invoiceLoaded = false;
    await renderInvoiceManagementPage_(true);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function resetInvoiceForm_() {
  const form = document.getElementById('invoiceManagementForm');
  if (form) form.reset();
  financeManagementState_.currentInvoiceId = '';
  financeManagementState_.currentArticle = null;
  setInvoiceFormValue_('invoiceRecordId', '');
  setInvoiceFormValue_('invoiceReissuedFrom', '');
  setInvoiceFormValue_('invoiceDate', financeToday_());
  setInvoiceFormValue_('invoiceDueDate', financeAddDays_(financeToday_(), 14));
  setInvoiceFormValue_('invoiceExchangeRateDate', financeToday_());
  setInvoiceFormValue_('invoiceExchangeRateSource', 'Bank Indonesia');
  setInvoiceFormValue_('invoiceExpeditedUsd', '0');
  setInvoiceFormValue_('invoiceOtherUsd', '0');
  const article = document.getElementById('invoiceArticleId');
  if (article) article.readOnly = false;
  updateInvoiceDueLimit_();
  updateInvoiceCalculation_();
}

async function refreshInvoicesAfterAction_(message) {
  showToast(message, 'success');
  financeManagementState_.invoiceLoaded = false;
  reportsDashboardState_.loaded = false;
  financeManagementState_.financialLoaded = false;
  pageRefreshNeeded_.articleAccepted = true;
  await renderInvoiceManagementPage_(true);
}

function showInvoiceWarningDialog_(message, confirmLabel) {
  return new Promise(function (resolve) {
    const actionLabel = confirmLabel || 'Continue';
    const overlay = document.createElement('div');
    overlay.className = 'invoice-warning-overlay';
    overlay.innerHTML = `<div class="invoice-warning-dialog" role="dialog" aria-modal="true" aria-labelledby="invoiceWarningTitle">
      <h3 id="invoiceWarningTitle">PERINGATAN!</h3>
      <p>${escapeHtml(message)}</p>
      <div class="invoice-warning-actions">
        <button type="button" class="secondary-button" data-choice="cancel">Cancel</button>
        <button type="button" class="primary-button" data-choice="confirm">${escapeHtml(actionLabel)}</button>
      </div>
    </div>`;
    function closeDialog_(choice) {
      document.removeEventListener('keydown', handleKey_);
      overlay.remove();
      resolve(choice);
    }
    function handleKey_(event) {
      if (event.key === 'Escape') closeDialog_(false);
    }
    overlay.addEventListener('click', function (event) {
      const choice = event.target && event.target.dataset.choice;
      if (choice === 'confirm') closeDialog_(true);
      if (choice === 'cancel' || event.target === overlay) closeDialog_(false);
    });
    document.addEventListener('keydown', handleKey_);
    document.body.appendChild(overlay);
    const cancelButton = overlay.querySelector('[data-choice="cancel"]');
    if (cancelButton) cancelButton.focus();
  });
}

function showInvoiceCancellationDialog_() {
  return new Promise(function (resolve) {
    const overlay = document.createElement('div');
    overlay.className = 'invoice-warning-overlay';
    overlay.innerHTML = `<div class="invoice-warning-dialog" role="dialog" aria-modal="true" aria-labelledby="invoiceCancelTitle">
      <h3 id="invoiceCancelTitle">PERINGATAN!</h3>
      <p>Masukkan alasan pembatalan Invoice:</p>
      <textarea class="form-control" data-cancel-reason rows="3" placeholder="Alasan pembatalan Invoice" style="width:100%;box-sizing:border-box;resize:vertical"></textarea>
      <p data-cancel-error style="display:none;margin:8px 0 0;color:#b42318;font-weight:700">Alasan pembatalan wajib diisi.</p>
      <div class="invoice-warning-actions">
        <button type="button" class="secondary-button" data-choice="cancel">Cancel</button>
        <button type="button" class="danger-button" data-choice="confirm">Cancel Invoice</button>
      </div>
    </div>`;
    const reasonInput = overlay.querySelector('[data-cancel-reason]');
    const errorText = overlay.querySelector('[data-cancel-error]');
    function closeDialog_(value) {
      document.removeEventListener('keydown', handleKey_);
      overlay.remove();
      resolve(value);
    }
    function submitDialog_() {
      const reason = String(reasonInput ? reasonInput.value : '').trim();
      if (!reason) {
        if (errorText) errorText.style.display = 'block';
        if (reasonInput) reasonInput.focus();
        return;
      }
      closeDialog_(reason);
    }
    function handleKey_(event) {
      if (event.key === 'Escape') closeDialog_(null);
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) submitDialog_();
    }
    overlay.addEventListener('click', function (event) {
      const choice = event.target && event.target.dataset.choice;
      if (choice === 'confirm') submitDialog_();
      if (choice === 'cancel' || event.target === overlay) closeDialog_(null);
    });
    if (reasonInput) {
      reasonInput.addEventListener('input', function () {
        if (errorText) errorText.style.display = 'none';
      });
    }
    document.addEventListener('keydown', handleKey_);
    document.body.appendChild(overlay);
    if (reasonInput) reasonInput.focus();
  });
}

async function issueInvoiceAction_(invoiceId) {
  const approved = await showInvoiceWarningDialog_(
    'Terbitkan Invoice ini? Setelah diterbitkan, data nominal tidak dapat diubah.',
    'Issue Invoice'
  );
  if (!approved) return;
  showLoading('Menerbitkan Invoice...');
  try { const result = await callServer('issueInvoice', invoiceId); await refreshInvoicesAfterAction_(result.message); }
  catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function sendInvoiceAction_(invoiceId) {
  const approved = await showInvoiceWarningDialog_(
    'Kirim Invoice kepada Correspondence Email dan Alternative Email?',
    'Send Invoice'
  );
  if (!approved) return;
  showLoading('Mengirim Invoice...');
  try { const result = await callServer('sendInvoice', invoiceId); await refreshInvoicesAfterAction_(result.message); }
  catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function viewInvoice_(invoiceId) {
  const previewWindow = window.open('', '_blank');
  if (!previewWindow) {
    showToast('Browser memblokir tab Invoice. Izinkan pop-up untuk aplikasi ini lalu coba kembali.', 'error');
    return;
  }
  previewWindow.document.write('<!DOCTYPE html><html><head><title>Opening Invoice...</title></head><body style="font-family:Arial,sans-serif;padding:32px;color:#334155">Opening Invoice...</body></html>');
  previewWindow.document.close();
  try {
    const result = await callServer('getInvoiceInternalView', invoiceId);
    previewWindow.opener = null;
    previewWindow.location.replace(result.publicUrl);
  } catch (error) {
    previewWindow.close();
    showToast(settingsErrorMessage_(error), 'error');
  }
}

async function downloadInvoiceAction_(invoiceId) {
  showLoading('Menyiapkan PDF Invoice...');
  try {
    const result = await callServer('downloadInvoicePdf', invoiceId);
    const blob = base64ToDownloadBlob_(result.base64, result.mimeType);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = result.fileName; anchor.style.display = 'none';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function cancelInvoiceAction_(invoiceId) {
  const reason = await showInvoiceCancellationDialog_();
  if (reason === null) return;
  showLoading('Membatalkan Invoice...');
  try { const result = await callServer('cancelInvoice', invoiceId, reason); await refreshInvoicesAfterAction_(result.message); }
  catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function reissueInvoiceAction_(invoiceId) {
  const approved = await showInvoiceWarningDialog_(
    'Buat Draft baru dari Invoice yang dibatalkan ini?',
    'Reissue Invoice'
  );
  if (!approved) return;
  showLoading('Membuat Draft Reissue...');
  try { const result = await callServer('reissueInvoice', invoiceId); await refreshInvoicesAfterAction_(result.message); }
  catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function renderFinanceFinancialReportControls_() {
  const controls = document.getElementById('financeFinancialReportControls');
  if (!controls) return;
  if (!controls.innerHTML) {
    controls.innerHTML = `<div class="content-card reports-control-card"><div class="card-heading reports-heading">
      <div><h3>Laporan Keuangan</h3><p>Laporan keuangan berdasarkan Invoice dan Payment Verification.</p></div>
      <div class="reports-filter-controls">
        <select id="financeReportEditionFilter"><option value="">Semua Edisi</option><option>January</option><option>May</option><option>September</option></select>
        <select id="financeReportYearFilter"><option value="${escapeHtml(financeToday_().slice(0, 4))}">${escapeHtml(financeToday_().slice(0, 4))}</option></select>
        <select id="financeReportMonthFilter"><option value="">Semua Bulan Transaksi</option><option value="01">January</option><option value="02">February</option><option value="03">March</option><option value="04">April</option><option value="05">May</option><option value="06">June</option><option value="07">July</option><option value="08">August</option><option value="09">September</option><option value="10">October</option><option value="11">November</option><option value="12">December</option></select>
        <button class="secondary-button" onclick="loadFinanceFinancialReport_(true)">Muat Ulang</button>
        <button class="primary-button" onclick="downloadFinanceFinancialReport_('pdf')">Unduh PDF</button>
        <button class="secondary-button" onclick="downloadFinanceFinancialReport_('xlsx')">Unduh Excel</button>
      </div></div></div>`;
  }
  loadFinanceFinancialReport_(false);
}

async function loadFinanceFinancialReport_(force) {
  if (financeManagementState_.financialLoaded && !force) {
    renderFinancialReport_(document.getElementById('financeFinancialReportContent'));
    return;
  }
  const reportHost = document.getElementById('financeFinancialReportContent');
  if (reportHost) {
    reportHost.innerHTML = '<div class="content-card"><p class="empty-state">Memuat Laporan Keuangan...</p></div>';
  }
  try {
    const currentYear = financeToday_().slice(0, 4);
    const year = getInputValue_('financeReportYearFilter') || currentYear;
    const edition = getInputValue_('financeReportEditionFilter');
    const result = await callServer(
      'getReportsDashboardData', year, edition, Boolean(force)
    );
    const integratedResult = await callServer('getIntegratedFinancialData',
      year, edition, getInputValue_('financeReportMonthFilter'));
    result.financial = result.financial || {summary: {}};
    result.financial.integrated = integratedResult.data || {};
    const monthFilter = getInputValue_('financeReportMonthFilter');
    const periodReceipts = (result.financial.receipts || []).filter(function (item) {
      return !monthFilter || item.settlementMonth === monthFilter;
    });
    if (monthFilter) result.financial.receipts = periodReceipts;
    const invoiceIncome = periodReceipts.reduce(function (sum, item) {
      return sum + Number(item.amountPaid || item.totalAmount || 0);
    }, 0);
    const integratedSummary = (result.financial.integrated || {}).summary || {};
    result.financial.summary.totalIncome = invoiceIncome + Number(integratedSummary.manualIncome || 0);
    result.financial.summary.totalExpense = Number(integratedSummary.totalExpense || 0);
    result.financial.summary.netBalance = result.financial.summary.totalIncome - result.financial.summary.totalExpense;
    result.financial.summary.honorariumLiability = Number(integratedSummary.honorariumLiability || 0);
    result.financial.summary.refundReceivable = Number(integratedSummary.refundReceivable || 0);
    reportsDashboardState_.financial = result.financial || {summary: {}};
    reportsDashboardState_.years = result.years || [];
    reportsDashboardState_.editions = result.editions || [];
    reportsDashboardState_.selectedYear = result.selectedYear || '';
    reportsDashboardState_.selectedEdition = result.selectedEdition || '';
    financeManagementState_.financialLoaded = true;
    financeManagementState_.financialInitialized = true;
    const yearSelect = document.getElementById('financeReportYearFilter');
    if (yearSelect) {
      const availableYears = Array.from(new Set(
        [currentYear].concat(reportsDashboardState_.years || [])
      )).sort(function (a, b) { return Number(b) - Number(a); });
      yearSelect.innerHTML = availableYears.map(function (item) {
        return '<option value="' + escapeHtml(item) + '">' + escapeHtml(item) + '</option>';
      }).join('');
      yearSelect.value = reportsDashboardState_.selectedYear;
      yearSelect.onchange = function () { financeManagementState_.financialLoaded = false; loadFinanceFinancialReport_(true); };
    }
    const editionSelect = document.getElementById('financeReportEditionFilter');
    if (editionSelect) {
      editionSelect.value = reportsDashboardState_.selectedEdition;
      editionSelect.onchange = function () { financeManagementState_.financialLoaded = false; loadFinanceFinancialReport_(true); };
    }
    const monthSelect = document.getElementById('financeReportMonthFilter');
    if (monthSelect) monthSelect.onchange = function () {
      financeManagementState_.financialLoaded = false; loadFinanceFinancialReport_(true);
    };
    renderFinancialReport_(document.getElementById('financeFinancialReportContent'));
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
}

async function downloadFinanceFinancialReport_(format) {
  showLoading('Menyiapkan Laporan Keuangan...');
  try {
    const result = await callServer('downloadReportsDashboard', format,
      getInputValue_('financeReportYearFilter'), getInputValue_('financeReportEditionFilter'), 'financial',
      getInputValue_('financeReportMonthFilter'));
    const blob = base64ToDownloadBlob_(result.base64, result.mimeType);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = result.fileName;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function saveManualFinancialTransaction_(event) {
  event.preventDefault();
  const proofInput = document.getElementById('manualFinanceProof');
  const payload = {
    transactionType: getInputValue_('manualFinanceType'),
    transactionDate: getInputValue_('manualFinanceDate'),
    category: getInputValue_('manualFinanceCategory'),
    counterparty: getInputValue_('manualFinanceCounterparty'),
    description: getInputValue_('manualFinanceDescription'),
    amount: getInputValue_('manualFinanceAmount'),
    referenceNumber: getInputValue_('manualFinanceReference'),
    notes: getInputValue_('manualFinanceNotes'),
    isTest: Boolean(document.getElementById('manualFinanceIsTest') && document.getElementById('manualFinanceIsTest').checked)
  };
  if (proofInput && proofInput.files[0]) payload.proof = await readHonorariumProofFile_(proofInput.files[0]);
  showLoading('Menyimpan transaksi keuangan...');
  try {
    const result = await callServer('saveManualFinancialTransaction', payload);
    showToast(result.message, 'success');
    financeManagementState_.financialLoaded = false;
    await loadFinanceFinancialReport_(true);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function cancelManualFinancialTransaction_(transactionId) {
  const reason = await showHonorariumCorrectionDialog_();
  if (!reason) return;
  showLoading('Membatalkan transaksi...');
  try {
    const result = await callServer('cancelManualFinancialTransaction', {transactionId: transactionId, reason: reason});
    showToast(result.message, 'success');
    financeManagementState_.financialLoaded = false;
    await loadFinanceFinancialReport_(true);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function showRefundSettlementDialog_(correctionId) {
  return new Promise(function (resolve) {
    const overlay = document.createElement('div');
    overlay.className = 'invoice-warning-overlay';
    overlay.innerHTML = `<div class="invoice-warning-dialog" role="dialog" aria-modal="true">
      <h3>PERINGATAN!</h3>
      <p>Selesaikan Piutang Pengembalian Honorarium <strong>${escapeHtml(correctionId)}</strong>.</p>
      <div class="form-grid">
        <label>Tanggal Pengembalian<input type="date" class="form-control" data-return-date value="${escapeHtml(financeToday_())}" required></label>
        <label>Metode<select class="form-control" data-return-method><option>Bank Transfer</option><option>Cash</option><option>Other</option></select></label>
        <label class="full-width">Nomor Referensi<input class="form-control" data-return-reference required></label>
        <label class="full-width">Bukti Pengembalian<input type="file" class="form-control" data-return-proof accept="application/pdf,image/jpeg,image/png" required></label>
        <label class="full-width">Catatan<textarea class="form-control" data-return-notes rows="2"></textarea></label>
      </div>
      <p data-return-error style="display:none;margin:8px 0 0;color:#b42318;font-weight:700"></p>
      <div class="invoice-warning-actions">
        <button type="button" class="secondary-button" data-choice="cancel">Cancel</button>
        <button type="button" class="primary-button" data-choice="confirm">Simpan Pengembalian</button>
      </div>
    </div>`;
    const errorText = overlay.querySelector('[data-return-error]');
    function close_(value) {
      document.removeEventListener('keydown', onKey_);
      overlay.remove();
      resolve(value);
    }
    function submit_() {
      const returnDate = overlay.querySelector('[data-return-date]').value;
      const paymentMethod = overlay.querySelector('[data-return-method]').value;
      const paymentReference = overlay.querySelector('[data-return-reference]').value.trim();
      const proofInput = overlay.querySelector('[data-return-proof]');
      if (!returnDate || !paymentReference || !proofInput.files[0]) {
        errorText.textContent = 'Tanggal, nomor referensi, dan bukti pengembalian wajib diisi.';
        errorText.style.display = 'block';
        return;
      }
      close_({
        correctionId: correctionId,
        returnDate: returnDate,
        paymentMethod: paymentMethod,
        paymentReference: paymentReference,
        proofFile: proofInput.files[0],
        notes: overlay.querySelector('[data-return-notes]').value.trim()
      });
    }
    function onKey_(event) {
      if (event.key === 'Escape') close_(null);
    }
    overlay.addEventListener('click', function (event) {
      const choice = event.target && event.target.dataset.choice;
      if (choice === 'confirm') submit_();
      if (choice === 'cancel' || event.target === overlay) close_(null);
    });
    document.addEventListener('keydown', onKey_);
    document.body.appendChild(overlay);
    overlay.querySelector('[data-return-reference]').focus();
  });
}

async function settleHonorariumRefundReceivableAction_(correctionId) {
  const payload = await showRefundSettlementDialog_(correctionId);
  if (!payload) return;
  showLoading('Menyimpan pengembalian honorarium...');
  try {
    payload.proof = await readHonorariumProofFile_(payload.proofFile);
    delete payload.proofFile;
    const result = await callServer('settleHonorariumRefundReceivable', payload);
    showToast(result.message, 'success');
    financeManagementState_.financialLoaded = false;
    reportsDashboardState_.loaded = false;
    await loadFinanceFinancialReport_(true);
  } catch (error) {
    showToast(settingsErrorMessage_(error), 'error');
  } finally {
    hideLoading();
  }
}

function integratedFinancialPeriodPayload_() {
  return {year: getInputValue_('financeReportYearFilter'), month: getInputValue_('financeReportMonthFilter'),
    edition: getInputValue_('financeReportEditionFilter')};
}

async function runIntegratedFinancialWorkflow_(handler, message, confirmation) {
  if (confirmation) {
    const approved = await showInvoiceWarningDialog_(confirmation, message);
    if (!approved) return;
  }
  showLoading(message + '...');
  try {
    const result = await callServer(handler, integratedFinancialPeriodPayload_());
    showToast(result.message, 'success');
    reportsDashboardState_.financial = reportsDashboardState_.financial || {summary: {}};
    reportsDashboardState_.financial.integrated = reportsDashboardState_.financial.integrated || {};
    if (result.approval) reportsDashboardState_.financial.integrated.approval = result.approval;
    renderFinancialReport_(document.getElementById('financeFinancialReportContent'));
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

function submitIntegratedFinancialReport_() {
  return runIntegratedFinancialWorkflow_('submitFinancialReportForReview', 'Submit for Review',
    'Ajukan laporan periode yang sedang dipilih kepada Journal Editor?');
}
function reviewIntegratedFinancialReport_() {
  return runIntegratedFinancialWorkflow_('reviewFinancialReport', 'Review Report',
    'Nyatakan laporan periode ini telah diperiksa oleh Journal Editor?');
}
function approveIntegratedFinancialReport_() {
  return runIntegratedFinancialWorkflow_('approveFinancialReport', 'Approve Report',
    'Setujui laporan keuangan periode ini sebagai Journal Manager?');
}
async function returnIntegratedFinancialReport_() {
  const notes = await showHonorariumCorrectionDialog_();
  if (!notes) return;
  const payload = integratedFinancialPeriodPayload_();
  payload.notes = notes;
  showLoading('Mengembalikan laporan untuk koreksi...');
  try {
    const result = await callServer('returnFinancialReportForCorrection', payload);
    showToast(result.message, 'success');
    reportsDashboardState_.financial = reportsDashboardState_.financial || {summary: {}};
    reportsDashboardState_.financial.integrated = reportsDashboardState_.financial.integrated || {};
    if (result.approval) reportsDashboardState_.financial.integrated.approval = result.approval;
    renderFinancialReport_(document.getElementById('financeFinancialReportContent'));
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

/* Nilai Invoice pada Article Accepted sekarang berasal otomatis dari Invoice Management. */
function updateAcceptedInvoiceAvailability() {
  const invoiceField = document.getElementById('acceptedInvoiceNumber');
  const totalApcField = document.getElementById('acceptedTotalApc');
  const taxAmountField = document.getElementById('acceptedTaxAmount');
  const totalAmountField = document.getElementById('acceptedTotalAmount');
  if (invoiceField) {
    invoiceField.readOnly = true;
    invoiceField.placeholder = 'Otomatis dari Invoice Management';
    invoiceField.classList.add('financial-field-locked');
  }
  [totalApcField, taxAmountField].forEach(function (field) {
    if (field) {
      field.disabled = true;
      field.classList.add('financial-field-locked');
    }
  });
  if (totalAmountField) totalAmountField.readOnly = true;
}

function renderPublishedArticlesPage_() {
  const container = document.getElementById('publishedArticlesContent');
  if (!container) return;
  container.innerHTML = '<div class="content-card"><p class="empty-state">Memuat artikel yang sudah publish...</p></div>';
}

function sortPublicationPlansDescending_(plans) {
  return (plans || []).slice().sort(function (a, b) {
    return publicationPlanSortValue_(b, '', '') -
      publicationPlanSortValue_(a, '', '');
  });
}

function groupPublishedRecords_(records) {
  const groups = new Map();
  (records || []).forEach(function (record) {
    const label = String(record.publicationPlan || '').trim() ||
      'Edisi Belum Ditentukan';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(record);
  });

  return sortPublicationPlansDescending_(Array.from(groups.keys()))
    .map(function (label) {
      return {label: label, records: groups.get(label)};
    });
}

function renderPublishedTable_(records) {
  const rows = (records || []).map(function (row) {
    return '<tr><td><strong>' + escapeHtml(row.articleId) + '</strong></td>' +
      '<td class="wrap-cell">' + escapeHtml(row.title) + '</td><td class="wrap-cell">' + escapeHtml(row.authors) + '</td>' +
      '<td class="wrap-cell">' + escapeHtml(row.affiliation) + '</td><td>' + escapeHtml(row.country) + '</td>' +
      '<td>' + escapeHtml(row.correspondenceEmail) + '</td><td>' + escapeHtml(row.receivedOnDate) + '</td>' +
      '<td>' + escapeHtml(row.acceptedOnDate) + '</td><td class="published-scheme-cell">' + escapeHtml(row.articleScheme) + '</td>' +
      '<td class="wrap-cell">' + escapeHtml(row.focusScope) + '</td><td class="wrap-cell">' + escapeHtml(row.subjectArea) + '</td>' +
      '<td>' + escapeHtml(row.discipline) + '</td><td>' + escapeHtml(row.publicationPlan) + '</td>' +
      '<td>' + escapeHtml(row.laaReferenceNumber) + '</td>' +
      '<td>' + escapeHtml(row.laaStatus) + '</td><td class="status-cell">' + escapeHtml(row.finalStatus) + '</td>' +
      '<td class="wrap-cell" title="' + escapeHtml(row.sectionEditor || '') + '">' + escapeHtml(row.sectionEditor || '-') + '</td>' +
      '<td class="wrap-cell" title="' + escapeHtml(row.copyeditor || '') + '">' + escapeHtml(row.copyeditor || '-') + '</td>' +
      '<td class="wrap-cell" title="' + escapeHtml(row.layoutEditor || '') + '">' + escapeHtml(row.layoutEditor || '-') + '</td>' +
      '<td class="wrap-cell" title="' + escapeHtml(row.metadataEditor || '') + '">' + escapeHtml(row.metadataEditor || '-') + '</td>' +
      '<td class="wrap-cell" title="' + escapeHtml([row.reviewer1, row.reviewer2].filter(Boolean).join(' | ')) + '">' +
        (row.reviewer1 ? '<b>R1:</b> ' + escapeHtml(row.reviewer1) : '') +
        (row.reviewer1 && row.reviewer2 ? '<br>' : '') +
        (row.reviewer2 ? '<b>R2:</b> ' + escapeHtml(row.reviewer2) : '') +
        (!row.reviewer1 && !row.reviewer2 ? '-' : '') + '</td></tr>';
  }).join('');

  return '<div class="table-wrapper published-table-wrapper sticky-id-table-wrapper">' +
    '<table class="data-table published-table sticky-article-id-first"><thead><tr>' +
    '<th>Article ID</th><th>Title</th><th>Authors</th><th>Affiliation</th><th>Country</th><th>Correspondence Email</th>' +
    '<th>Received on Date</th><th>Accepted on Date</th><th>Article Scheme</th><th>Focus & Scope</th>' +
    '<th>Subjects Area (Scopus)</th><th>Discipline(s)</th><th>Publication Plan</th>' +
    '<th>LAA Reference Number</th><th>LAA Status</th><th>Final Status</th>' +
    '<th>Section Editor</th><th>Copyeditor</th><th>ProEd/Layout Editor</th>' +
    '<th>Metadata Editor</th><th>Reviewer</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>';
}

function renderPublishedGroups_(records) {
  const groups = groupPublishedRecords_(records);
  if (!groups.length) {
    return '<p class="empty-state">Belum ada artikel PUBLISH yang sesuai filter.</p>';
  }

  return groups.map(function (group, index) {
    const open = index === 0;
    const bodyId = 'publishedEditionGroupBody' + index;
    return '<section class="published-edition-group">' +
      '<div class="published-edition-group-heading"><div>' +
      '<h4>' + escapeHtml(group.label) + '</h4>' +
      '<span>' + escapeHtml(group.records.length) + ' Artikel</span></div>' +
      '<button type="button" class="secondary-button" aria-expanded="' + (open ? 'true' : 'false') + '" ' +
      'aria-controls="' + bodyId + '" onclick="togglePublishedEditionGroup_(this)">' +
      (open ? 'Tutup Daftar' : 'Buka Daftar') + '</button></div>' +
      '<div id="' + bodyId + '" class="published-edition-group-body"' + (open ? '' : ' hidden') + '>' +
      renderPublishedTable_(group.records) + '</div></section>';
  }).join('');
}

function togglePublishedEditionGroup_(button) {
  if (!button) return;
  const bodyId = button.getAttribute('aria-controls');
  const body = document.getElementById(bodyId);
  if (!body) return;
  const willOpen = body.hidden;
  body.hidden = !willOpen;
  button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  button.textContent = willOpen ? 'Tutup Daftar' : 'Buka Daftar';
  if (willOpen) scheduleManagedTableSizing_();
}

async function loadPublishedArticles_() {
  const container = document.getElementById('publishedArticlesContent');
  if (!container) return;
  const filters = {
    edition: getInputValue_('publishedEditionFilter'),
    year: getInputValue_('publishedYearFilter'),
    query: getInputValue_('publishedSearchInput')
  };
  try {
    const result = await callServer('getPublishedArticlesPageData', filters);
    const option = function (value, selected) {
      return '<option value="' + escapeHtml(value) + '"' + (value === selected ? ' selected' : '') + '>' + escapeHtml(value) + '</option>';
    };
    const sortedEditions = sortPublicationPlansDescending_(result.editions || []);
    const groups = groupPublishedRecords_(result.records || []);
    container.innerHTML = '<div class="content-card"><div class="card-heading"><div><h3>Artikel Sudah Publish</h3>' +
      '<p>Daftar final artikel berstatus PUBLISH yang dikelompokkan berdasarkan edisi penerbitan.</p></div>' +
      '<div class="published-total-summary"><span>Total Artikel PUBLISH</span><strong>' +
      escapeHtml(result.totalPublishedCount || 0) + ' Artikel</strong></div></div><div class="published-filter-row">' +
      '<select id="publishedEditionFilter" class="form-control"><option value="">Semua Edisi</option>' +
      sortedEditions.map(function (v) { return option(v, filters.edition); }).join('') + '</select>' +
      '<select id="publishedYearFilter" class="form-control"><option value="">Semua Tahun</option>' +
      (result.years || []).map(function (v) { return option(v, filters.year); }).join('') + '</select>' +
      '<input id="publishedSearchInput" class="form-control" value="' + escapeHtml(filters.query) + '" ' +
      'placeholder="Cari Article ID, judul, atau penulis" onkeydown="if(event.key===\'Enter\'){loadPublishedArticles_();}">' +
      '<button class="primary-button" onclick="loadPublishedArticles_()">Cari</button>' +
      '<button class="secondary-button" onclick="downloadPublishedArticlesPdf_()">Download PDF</button></div>' +
      '<div class="published-filter-summary">Menampilkan ' + escapeHtml(result.filteredPublishedCount || 0) +
      ' artikel dalam ' + escapeHtml(groups.length) + ' grup edisi.</div>' +
      renderPublishedGroups_(result.records || []) + '</div>';
    scheduleManagedTableSizing_();
  } catch (error) {
    container.innerHTML = '<div class="content-card"><p class="empty-state">Data artikel publish gagal dimuat.</p></div>';
    showToast(error && error.message ? error.message : 'Data artikel publish gagal dimuat.', 'error');
  }
}

async function downloadPublishedArticlesPdf_() {
  const filters = {
    edition: getInputValue_('publishedEditionFilter'),
    year: getInputValue_('publishedYearFilter'),
    query: getInputValue_('publishedSearchInput')
  };
  showLoading('Menyiapkan PDF Artikel Sudah Publish...');
  try {
    const result = await callServer('downloadPublishedArticlesPdf', filters);
    if (!result || !result.base64) throw new Error('File PDF tidak berhasil dibuat.');
    const blob = base64ToDownloadBlob_(result.base64, result.mimeType || 'application/pdf');
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = result.fileName || 'Daftar_Artikel_Sudah_Publish.pdf';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('PDF Artikel Sudah Publish berhasil diunduh.', 'success');
  } catch (error) {
    showToast(error && error.message ? error.message : 'PDF gagal dibuat.', 'error');
  } finally {
    hideLoading();
  }
}

/* ================================================================
 * PEMBAYARAN UMUM
 * ================================================================ */
async function renderGeneralPaymentPage_(force) {
  const host = document.getElementById('financeGeneralPaymentContent');
  if (!host) return;
  if (financeManagementState_.generalPaymentLoaded && !force) {
    renderGeneralPaymentContent_();
    return;
  }
  host.innerHTML = '<div class="content-card"><p class="empty-state">Memuat Pembayaran Umum...</p></div>';
  try {
    const result = await callServer('getGeneralPaymentData');
    financeManagementState_.generalPaymentData = result;
    financeManagementState_.generalPaymentLoaded = true;
    renderGeneralPaymentContent_();
  } catch (error) {
    host.innerHTML = '<div class="content-card"><p class="empty-state">Data Pembayaran Umum gagal dimuat.</p></div>';
    showToast(settingsErrorMessage_(error), 'error');
  }
}

function generalPaymentStatusBadge_(status) {
  return honorariumBadge_(status || 'DRAFT');
}

function renderGeneralPaymentContent_() {
  const host = document.getElementById('financeGeneralPaymentContent');
  const data = financeManagementState_.generalPaymentData || {access: {}, records: []};
  if (!host) return;
  const access = data.access || {};
  const records = data.records || [];
  const draftForm = access.canCreate ? `
    <section class="content-card general-payment-form-card" id="generalPaymentDraftCard">
      <div class="card-heading"><div><h3>Pengajuan Pembayaran Umum</h3>
        <p>Digunakan untuk seluruh pengeluaran selain Honorarium. Data baru masuk ke Daftar Uang Keluar setelah PAID.</p></div></div>
      <form id="generalPaymentForm" onsubmit="saveGeneralPaymentDraft_(event)">
        <input type="hidden" id="generalPaymentRequestId">
        <div class="form-grid">
          <label>Tanggal Pengajuan<input type="date" id="generalPaymentRequestDate" class="form-control" value="${escapeHtml(financeToday_())}" required></label>
          <label>Kategori<select id="generalPaymentCategory" class="form-control" required>
            <option value="">Pilih Kategori</option><option>Operasional Jurnal</option><option>Website dan Server</option>
            <option>DOI</option><option>Similarity Checking</option><option>Editing dan Layout</option>
            <option>Publikasi/Promosi</option><option>Administrasi</option><option>Pajak</option><option>Other</option>
          </select></label>
          <label>Penerima/Pihak Dibayar<input id="generalPaymentPayee" class="form-control" required></label>
          <label>Nominal IDR<input type="number" min="1" step="1" id="generalPaymentAmount" class="form-control" required></label>
          <label class="full-width">Keperluan Pembayaran<input id="generalPaymentPurpose" class="form-control" required></label>
          <label>Metode Pembayaran<input id="generalPaymentMethod" class="form-control" placeholder="Transfer Bank / Tunai / Lainnya"></label>
          <label>Nomor Referensi<input id="generalPaymentReference" class="form-control"></label>
          <label>Dokumen Pendukung<input type="file" id="generalPaymentSupportingFile" class="form-control" accept="application/pdf,image/jpeg,image/png"></label>
          <label class="full-width">Catatan<textarea id="generalPaymentNotes" class="form-control" rows="3"></textarea></label>
          <label class="permission-note"><input type="checkbox" id="generalPaymentIsTest"> TEST — dapat dikenali sebagai data pengujian</label>
        </div>
        <div class="button-row"><button type="submit" class="primary-button" id="generalPaymentSaveButton">Simpan DRAFT</button>
          <button type="button" class="secondary-button" onclick="resetGeneralPaymentForm_()">Bersihkan</button></div>
      </form>
    </section>` : '';

  const rows = records.map(function (record) {
    const id = escapeHtml(record.requestId);
    const actions = record.actions || {};
    const buttons = [
      `<button class="secondary-button compact-action-button" data-id="${id}" onclick="toggleGeneralPaymentDetail_(this.dataset.id)">Detail</button>`,
      actions.canEdit ? `<button class="secondary-button compact-action-button" data-id="${id}" onclick="editGeneralPayment_(this.dataset.id)">Edit</button>` : '',
      actions.canSubmit ? `<button class="primary-button compact-action-button" data-id="${id}" onclick="submitGeneralPayment_(this.dataset.id)">Submit for Review</button>` : '',
      actions.canReview ? `<button class="primary-button compact-action-button" data-id="${id}" onclick="reviewGeneralPayment_(this.dataset.id)">Review &amp; Submit</button>` : '',
      actions.canApprove ? `<button class="primary-button compact-action-button" data-id="${id}" onclick="approveGeneralPayment_(this.dataset.id)">Approve for Payment</button>` : '',
      actions.canReturn ? `<button class="danger-button compact-action-button" data-id="${id}" onclick="returnGeneralPayment_(this.dataset.id)">Return for Correction</button>` : '',
      actions.canCancel ? `<button class="danger-button compact-action-button" data-id="${id}" onclick="cancelGeneralPayment_(this.dataset.id)">Cancel</button>` : ''
    ].filter(Boolean).join(' ');
    const paymentBox = actions.canPay ? `<div class="general-payment-paid-box">
      <label>Tanggal Bayar<input type="date" id="generalPayDate-${id}" class="form-control" value="${escapeHtml(financeToday_())}"></label>
      <label>Metode<input id="generalPayMethod-${id}" class="form-control" value="${escapeHtml(record.paymentMethod || '')}"></label>
      <label>Referensi<input id="generalPayReference-${id}" class="form-control" value="${escapeHtml(record.referenceNumber || '')}"></label>
      <label>Bukti Pembayaran<input type="file" id="generalPayProof-${id}" class="form-control" accept="application/pdf,image/jpeg,image/png"></label>
      <button class="primary-button" data-id="${id}" onclick="confirmGeneralPaymentPaid_(this.dataset.id)">Confirm as Paid</button>
    </div>` : '';
    const documentLinks = [
      record.paymentProofUrl
        ? `<a class="document-action-link" href="${escapeHtml(record.paymentProofUrl)}" target="_blank" rel="noopener">Lihat Bukti Bayar</a>`
        : '',
      record.supportingUrl
        ? `<a class="document-action-link secondary" href="${escapeHtml(record.supportingUrl)}" target="_blank" rel="noopener">Dokumen Pendukung</a>`
        : ''
    ].filter(Boolean).join('<br>');
    const documentCell = documentLinks ||
      (String(record.status || '').toUpperCase() === 'PAID'
        ? '<span class="document-missing-warning">Bukti pembayaran tidak tersedia</span>'
        : '-');
    const detailId = 'generalPaymentDetail-' + String(record.requestId || '').replace(/[^A-Za-z0-9_-]/g, '-');
    const reviewerAudit = [
      '<b>Dibuat:</b> ' + escapeHtml(record.createdBy || '-') + ' · ' + escapeHtml(record.createdOnDate || '-'),
      '<b>Diajukan:</b> ' + escapeHtml(record.submittedBy || '-') + ' · ' + escapeHtml(record.submittedOnDate || '-'),
      '<b>Diperiksa:</b> ' + escapeHtml(record.reviewedBy || '-') + ' · ' + escapeHtml(record.reviewedOnDate || '-'),
      '<b>Disetujui:</b> ' + escapeHtml(record.approvedBy || '-') + ' · ' + escapeHtml(record.approvedOnDate || '-'),
      '<b>Dibayar:</b> ' + escapeHtml(record.paidBy || '-') + ' · ' + escapeHtml(record.paidOnDate || '-')
    ].join('<br>');
    return `<tr><td><strong>${id}</strong>${record.isTest ? '<br><span class="honorarium-test-badge">TEST</span>' : ''}</td>
      <td>${escapeHtml(record.requestDate || '-')}</td><td>${escapeHtml(record.category || '-')}</td>
      <td>${escapeHtml(record.payee || '-')}</td><td>${escapeHtml(record.purpose || '-')}</td>
      <td class="money-cell">${escapeHtml(formatReportCurrency_(record.amount))}</td><td class="status-cell">${generalPaymentStatusBadge_(record.status)}</td>
      <td class="document-cell">${documentCell}</td>
      <td><div class="general-payment-signers"><small><b>Diajukan:</b> ${escapeHtml(record.submittedBy || '-')}</small>
        <small><b>Diperiksa:</b> ${escapeHtml(record.reviewedBy || '-')}</small>
        <small><b>Disetujui:</b> ${escapeHtml(record.approvedBy || '-')}</small></div>
        ${record.correctionNotes ? `<div class="honorarium-correction-note"><b>Koreksi:</b> ${escapeHtml(record.correctionNotes)}</div>` : ''}</td>
      <td><div class="button-row">${buttons}</div>${paymentBox}</td></tr>
      <tr id="${detailId}" class="general-payment-detail-row hidden"><td colspan="10">
        <div class="general-payment-audit-detail">
          <div><b>Payment Request ID</b><span>${id}</span></div>
          <div><b>Transaction ID</b><span>${escapeHtml(record.transactionId || '-')}</span></div>
          <div><b>Tanggal Pembayaran</b><span>${escapeHtml(record.paymentDate || '-')}</span></div>
          <div><b>Metode/Referensi</b><span>${escapeHtml(record.paymentMethod || '-')} / ${escapeHtml(record.referenceNumber || '-')}</span></div>
          <div class="full-width"><b>Jejak Persetujuan</b><span>${reviewerAudit}</span></div>
          <div class="full-width"><b>Dokumen Audit</b><span>${documentCell}</span></div>
          ${record.correctionNotes ? `<div class="full-width"><b>Catatan Koreksi</b><span>${escapeHtml(record.correctionNotes)}</span></div>` : ''}
        </div>
      </td></tr>`;
  }).join('');

  host.innerHTML = `<div class="content-card"><div class="card-heading"><div><h3>Pembayaran Umum</h3>
    <p>Finance mengajukan, Journal Editor memeriksa, Journal Manager menyetujui, lalu Finance membayar.</p></div>
    <button class="secondary-button" onclick="renderGeneralPaymentPage_(true)">Muat Ulang</button></div></div>
    ${draftForm}
    <section class="content-card"><div class="card-heading"><div><h3>Daftar Pengajuan Pembayaran</h3>
      <p>Pengajuan PAID otomatis dibukukan pada Daftar Uang Keluar.</p></div></div>
      <div class="table-wrapper general-payment-table-wrapper"><table class="data-table"><thead><tr>
        <th>Request ID</th><th>Tanggal</th><th>Kategori</th><th>Penerima</th><th>Keperluan</th>
        <th>Nominal</th><th>Status</th><th>Dokumen</th><th>Workflow</th><th>Aksi</th>
      </tr></thead><tbody>${rows || '<tr><td colspan="10" class="empty-state">Belum ada pengajuan Pembayaran Umum.</td></tr>'}</tbody></table></div>
    </section>`;
}

function toggleGeneralPaymentDetail_(requestId) {
  const detailId = 'generalPaymentDetail-' +
    String(requestId || '').replace(/[^A-Za-z0-9_-]/g, '-');
  const row = document.getElementById(detailId);
  if (row) row.classList.toggle('hidden');
}

function resetGeneralPaymentForm_() {
  financeManagementState_.generalPaymentEditingId = '';
  const form = document.getElementById('generalPaymentForm');
  if (form) form.reset();
  setInputValue_('generalPaymentRequestId', '');
  setInputValue_('generalPaymentRequestDate', financeToday_());
  const button = document.getElementById('generalPaymentSaveButton');
  if (button) button.textContent = 'Simpan DRAFT';
}

function editGeneralPayment_(requestId) {
  const records = (financeManagementState_.generalPaymentData || {}).records || [];
  const record = records.find(function (item) { return item.requestId === requestId; });
  if (!record) return;
  financeManagementState_.generalPaymentEditingId = requestId;
  setInputValue_('generalPaymentRequestId', requestId);
  setInputValue_('generalPaymentRequestDate', record.requestDate);
  setInputValue_('generalPaymentCategory', record.category);
  setInputValue_('generalPaymentPayee', record.payee);
  setInputValue_('generalPaymentPurpose', record.purpose);
  setInputValue_('generalPaymentAmount', record.amount);
  setInputValue_('generalPaymentMethod', record.paymentMethod);
  setInputValue_('generalPaymentReference', record.referenceNumber);
  setInputValue_('generalPaymentNotes', record.notes);
  const test = document.getElementById('generalPaymentIsTest'); if (test) test.checked = record.isTest;
  const button = document.getElementById('generalPaymentSaveButton'); if (button) button.textContent = 'Perbarui DRAFT';
  document.getElementById('generalPaymentDraftCard')?.scrollIntoView({behavior: 'smooth', block: 'start'});
}

async function saveGeneralPaymentDraft_(event) {
  event.preventDefault();
  const fileInput = document.getElementById('generalPaymentSupportingFile');
  const payload = {requestId: getInputValue_('generalPaymentRequestId'),
    requestDate: getInputValue_('generalPaymentRequestDate'), category: getInputValue_('generalPaymentCategory'),
    payee: getInputValue_('generalPaymentPayee'), purpose: getInputValue_('generalPaymentPurpose'),
    amount: getInputValue_('generalPaymentAmount'), paymentMethod: getInputValue_('generalPaymentMethod'),
    referenceNumber: getInputValue_('generalPaymentReference'), notes: getInputValue_('generalPaymentNotes'),
    isTest: Boolean(document.getElementById('generalPaymentIsTest')?.checked)};
  if (fileInput && fileInput.files[0]) payload.supportingProof = await readHonorariumProofFile_(fileInput.files[0]);
  await runGeneralPaymentAction_('saveGeneralPaymentDraft', payload, 'Menyimpan pengajuan...');
}

async function runGeneralPaymentAction_(handler, payload, loadingText) {
  showLoading(loadingText);
  try {
    const result = await callServer(handler, payload);
    showToast(result.message, 'success');
    financeManagementState_.generalPaymentLoaded = false;
    await renderGeneralPaymentPage_(true);
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
  finally { hideLoading(); }
}

async function submitGeneralPayment_(id) {
  const ok = await showInvoiceWarningDialog_('Ajukan Pembayaran Umum ini kepada Journal Editor?', 'Submit for Review');
  if (ok) await runGeneralPaymentAction_('submitGeneralPaymentForReview', id, 'Mengajukan pembayaran...');
}
async function reviewGeneralPayment_(id) {
  const ok = await showInvoiceWarningDialog_('Nyatakan pengajuan sudah diperiksa dan kirim kepada Journal Manager?', 'Review Pembayaran');
  if (ok) await runGeneralPaymentAction_('reviewGeneralPayment', id, 'Menyimpan hasil pemeriksaan...');
}
async function approveGeneralPayment_(id) {
  const ok = await showInvoiceWarningDialog_('Setujui pengajuan ini untuk dibayarkan oleh Finance?', 'Approve for Payment');
  if (ok) await runGeneralPaymentAction_('approveGeneralPayment', id, 'Menyimpan persetujuan...');
}
async function returnGeneralPayment_(id) {
  const notes = await showHonorariumCorrectionDialog_();
  if (notes) await runGeneralPaymentAction_('returnGeneralPaymentForCorrection', {requestId: id, notes: notes}, 'Mengembalikan pengajuan...');
}
async function cancelGeneralPayment_(id) {
  const reason = await showHonorariumCorrectionDialog_();
  if (reason) await runGeneralPaymentAction_('cancelGeneralPaymentDraft', {requestId: id, reason: reason}, 'Membatalkan pengajuan...');
}
async function confirmGeneralPaymentPaid_(id) {
  const proofInput = document.getElementById('generalPayProof-' + id);
  if (!proofInput || !proofInput.files[0]) { showToast('Bukti pembayaran wajib diunggah.', 'error'); return; }
  const payload = {requestId: id, paymentDate: getInputValue_('generalPayDate-' + id),
    paymentMethod: getInputValue_('generalPayMethod-' + id),
    referenceNumber: getInputValue_('generalPayReference-' + id),
    paymentProof: await readHonorariumProofFile_(proofInput.files[0])};
  const ok = await showInvoiceWarningDialog_('Konfirmasikan hanya jika pembayaran benar-benar sudah dilakukan. Setelah PAID, pengajuan dikunci dan masuk Daftar Uang Keluar.', 'Confirm as Paid');
  if (ok) await runGeneralPaymentAction_('confirmGeneralPaymentPaid', payload, 'Mengonfirmasi pembayaran...');
}

/* Finance lists retain filters while a detail form is open. */
function filterUninvoicedInvoiceArticles_(query) {
  const host = document.getElementById('uninvoicedAcceptedTable');
  if (!host) return;
  const term = String(query || '').trim().toUpperCase();
  const records = (financeManagementState_.uninvoicedArticles || []).filter(function (item) {
    return [item.articleId, item.title, item.correspondingAuthor].some(function (value) {
      return String(value || '').toUpperCase().indexOf(term) !== -1;
    });
  });
  host.innerHTML = renderUninvoicedAcceptedTable_(records);
}

function renderFinanceListControls_(kind, bucket, info, query) {
  const page = info && info.page || 1;
  const pages = info && info.pages || 1;
  const total = info && info.total || 0;
  const value = escapeHtml(query || '');
  return `<div class="finance-list-controls">
    <div class="finance-search-group">
      <input class="form-control" type="search" value="${value}" data-finance-search
        aria-label="Cari Article ID, Invoice Number, atau Confirmation Code"
        placeholder="Article ID, Invoice, atau Code"
        onkeydown="if(event.key==='Enter'){event.preventDefault();changeFinanceListPage_('${kind}','${bucket}',this.value,1)}">
      <button type="button" class="primary-button"
        onclick="changeFinanceListPage_('${kind}','${bucket}',this.previousElementSibling.value,1)">Cari</button>
      <button type="button" class="secondary-button"
        onclick="changeFinanceListPage_('${kind}','${bucket}','',1)">Bersihkan</button>
    </div>
    <div class="finance-page-nav">
      <button type="button" class="secondary-button" ${page <= 1 ? 'disabled' : ''}
        onclick="changeFinanceListPage_('${kind}','${bucket}',null,${page - 1})">Sebelumnya</button>
      <span>Halaman ${page} / ${pages} · ${total} data</span>
      <button type="button" class="secondary-button" ${page >= pages ? 'disabled' : ''}
        onclick="changeFinanceListPage_('${kind}','${bucket}',null,${page + 1})">Berikutnya</button>
    </div>
  </div>`;
}

function renderFinancePaymentList_(bucket, data) {
  const info = bucket === 'latest' ? data.latestPage : data.verifiedPage;
  const rows = bucket === 'latest' ? data.records : data.verifiedRecords;
  const filters = financeManagementState_.paymentFilters;
  return renderFinanceListControls_('payment', bucket, info, filters[bucket + 'Search']) +
    renderPaymentVerificationRecords(rows || [], bucket === 'latest'
      ? 'Tidak ada Payment Confirmation yang perlu diperiksa.'
      : 'Belum ada Payment Confirmation VERIFIED.');
}

function renderFinanceInvoiceList_(bucket, data) {
  const info = bucket === 'active' ? data.activePage : data.paidPage;
  const rows = bucket === 'active' ? data.records : data.paidRecords;
  const filters = financeManagementState_.invoiceFilters;
  return renderFinanceListControls_('invoice', bucket, info, filters[bucket + 'Search']) +
    (rows && rows.length ? renderInvoiceManagementTable_(rows, bucket === 'paid') :
      '<p class="empty-state">Tidak ada Invoice dalam daftar ini.</p>');
}

async function changeFinanceListPage_(kind, bucket, query, page) {
  if (kind === 'archive') {
    const filters = financeManagementState_.archiveFilters;
    const key = bucket === 'invoice' ? 'invoice' : 'payment';
    if (query !== null) filters[key + 'Search'] = String(query || '').trim();
    filters[key + 'Page'] = Number(page) || 1;
    financeManagementState_.archiveLoaded = false;
    await renderFinanceArchivePage_(true);
    return;
  }
  const payment = kind === 'payment';
  const filters = payment ? financeManagementState_.paymentFilters : financeManagementState_.invoiceFilters;
  const valid = payment ? ['latest', 'verified'] : ['active', 'paid'];
  if (valid.indexOf(bucket) < 0) return;
  if (query !== null) filters[bucket + 'Search'] = String(query || '').trim();
  filters[bucket + 'Page'] = Number(page) || 1;
  try {
    const data = payment
      ? await callServer('getPaymentVerificationPageData', true, filters)
      : await callServer('getInvoiceManagementPageData', filters);
    if (payment) {
      financeManagementState_.paymentData = data;
      paymentVerificationRecords = (data.records || []).concat(data.verifiedRecords || []);
      const latestHost = document.getElementById('paymentLatestListHost');
      const verifiedHost = document.getElementById('paymentVerifiedListHost');
      if (latestHost) latestHost.innerHTML = renderFinancePaymentList_('latest', data);
      if (verifiedHost) verifiedHost.innerHTML = renderFinancePaymentList_('verified', data);
    } else {
      financeManagementState_.invoiceData = data;
      financeManagementState_.invoiceRecords = (data.records || []).concat(data.paidRecords || []);
      const activeHost = document.getElementById('invoiceManagementTable');
      const paidHost = document.getElementById('paidInvoiceManagementTable');
      if (activeHost) activeHost.innerHTML = renderFinanceInvoiceList_('active', data);
      if (paidHost) paidHost.innerHTML = renderFinanceInvoiceList_('paid', data);
    }
  } catch (error) { showToast(settingsErrorMessage_(error), 'error'); }
}

function renderFinanceArchiveInvoiceTable_(rows) {
  if (!rows.length) return '<p class="empty-state">Belum ada Invoice dalam arsip.</p>';
  const body = rows.map(function (item) {
    const id = escapeHtml(item.invoiceId);
    return `<tr><td>${escapeHtml(item.invoiceNumber || 'DRAFT')}</td>
      <td>${escapeHtml(item.articleId)}</td><td>${escapeHtml(item.title)}</td>
      <td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.totalIdr)}</td>
      <td>${item.needsReview ? '<span class="finance-status-alert">Perlu Pemeriksaan</span>' : 'Selaras'}</td>
      <td><button type="button" class="secondary-button" data-invoice-id="${id}"
        onclick="showFinanceArchiveInvoiceDetail_(this.dataset.invoiceId)">Buka Detail</button>
        ${item.pdfUrl ? `<button type="button" class="secondary-button" data-invoice-id="${id}"
          onclick="downloadInvoiceAction_(this.dataset.invoiceId)">Unduh PDF</button>` : ''}</td></tr>`;
  }).join('');
  return `<div class="table-wrapper finance-seven-row-table finance-archive-table-wrapper"><table class="data-table finance-archive-invoice-table">
    <thead><tr><th>Invoice Number</th><th>Article ID</th><th>Title</th><th>Status</th>
      <th>Total IDR</th><th>Validasi</th><th>Tindakan</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderFinanceArchivePaymentTable_(rows) {
  if (!rows.length) return '<p class="empty-state">Belum ada Payment Confirmation dalam arsip.</p>';
  const body = rows.map(function (item) {
    const code = escapeHtml(item.confirmationCode);
    return `<tr><td>${code}</td><td>${escapeHtml(item.articleId)}</td>
      <td>${escapeHtml(item.invoiceNumber)}</td><td>${escapeHtml(item.amountPaidDisplay)}</td>
      <td>${escapeHtml(item.verificationStatus)}</td>
      <td>${item.needsReview ? '<span class="finance-status-alert">Perlu Pemeriksaan</span>' :
        item.superseded ? 'Riwayat Digantikan' : 'Selaras'}</td>
      <td><button type="button" class="secondary-button" data-code="${code}"
        onclick="showFinanceArchivePaymentDetail_(this.dataset.code)">Buka Detail</button></td></tr>`;
  }).join('');
  return `<div class="table-wrapper finance-seven-row-table finance-archive-table-wrapper"><table class="data-table finance-archive-payment-table">
    <thead><tr><th>Confirmation Code</th><th>Article ID</th><th>Invoice Number</th>
      <th>Amount Paid</th><th>Status</th><th>Validasi</th><th>Tindakan</th></tr></thead>
    <tbody>${body}</tbody></table></div>`;
}

async function renderFinanceArchivePage_(force) {
  const host = document.getElementById('financeArchiveContent');
  if (!host || !internalAuthState_.user || !internalAuthState_.user.canAccessFinancial) return;
  if (financeManagementState_.archiveLoaded && !force) return;
  host.innerHTML = '<div class="content-card"><p class="empty-state">Memuat Invoice & Payment Archive...</p></div>';
  const filters = financeManagementState_.archiveFilters;
  try {
    const invoiceOptions = {archivePage: filters.invoicePage, archiveSearch: filters.invoiceSearch};
    const paymentOptions = {archivePage: filters.paymentPage, archiveSearch: filters.paymentSearch};
    const results = await Promise.all([
      callServer('getInvoiceManagementPageData', invoiceOptions),
      callServer('getPaymentVerificationPageData', true, paymentOptions)
    ]);
    const invoices = results[0], payments = results[1];
    financeManagementState_.archiveData = {invoices: invoices, payments: payments};
    financeManagementState_.archiveLoaded = true;
    const invoiceRows = invoices.archivedInvoices || [];
    const paymentRows = payments.archivedRecords || [];
    host.innerHTML = `<div class="content-card"><h3>Invoice & Payment Archive</h3>
      <p>Riwayat artikel berstatus PUBLISH. Data hanya dapat dibuka dan diunduh; tanda
      Perlu Pemeriksaan menunjukkan status invoice atau pembayaran yang belum selaras.</p></div>
      <div class="content-card"><h3>Invoice Arsip</h3>
        ${renderFinanceListControls_('archive','invoice',invoices.archivePage,filters.invoiceSearch)}
        ${renderFinanceArchiveInvoiceTable_(invoiceRows)}</div>
      <div class="content-card"><h3>Payment Confirmation Arsip</h3>
        ${renderFinanceListControls_('archive','payment',payments.archivePage,filters.paymentSearch)}
        ${renderFinanceArchivePaymentTable_(paymentRows)}</div>`;
  } catch (error) {
    financeManagementState_.archiveLoaded = false;
    host.innerHTML = '<div class="content-card"><p class="empty-state">Arsip gagal dimuat.</p></div>';
    showToast(settingsErrorMessage_(error), 'error');
  }
}

function showFinanceArchivePaymentDetail_(confirmationCode) {
  const records = financeManagementState_.archiveData?.payments?.archivedRecords || [];
  const item = records.find(function (record) { return record.confirmationCode === confirmationCode; });
  if (!item) { showToast('Payment Confirmation tidak ditemukan di halaman arsip ini.', 'error'); return; }
  const fields = [['Confirmation Code',item.confirmationCode], ['Article ID',item.articleId],
    ['Invoice Number',item.invoiceNumber], ['Payer',item.payerName],
    ['Submitted on Date',item.submittedOnDate], ['Payment Date',item.paymentDateDisplay],
    ['Amount Paid',item.amountPaidDisplay], ['Expected Amount',item.expectedTotalAmountDisplay],
    ['Verification Status',item.verificationStatus], ['Verified on Date',item.verifiedOnDate],
    ['Verified By',item.verifiedBy], ['Notes',item.verificationNotes],
    ['Receipt Number',item.receiptNumber], ['Article Status',item.currentFinalStatus]];
  const overlay = document.createElement('div');
  overlay.className = 'application-confirm-overlay';
  overlay.innerHTML = `<div class="application-confirm-dialog finance-archive-modal"
      role="dialog" aria-modal="true" aria-label="Detail arsip pembayaran">
      <h3>Detail Payment Confirmation</h3><dl>${fields.map(function (field) {
        return `<dt>${escapeHtml(field[0])}</dt><dd>${escapeHtml(field[1] || '-')}</dd>`;
      }).join('')}</dl>
      ${item.needsReview ? '<p class="finance-status-alert">Perlu Pemeriksaan: status pembayaran belum selaras.</p>' : ''}
      <div class="application-confirm-actions">
        ${item.proofFileUrl ? `<a class="secondary-button" href="${escapeHtml(item.proofFileUrl)}"
          target="_blank" rel="noopener noreferrer">Buka Bukti Pembayaran</a>` : ''}
        ${item.receiptAvailable ? '<button type="button" class="secondary-button" data-receipt>Download Receipt</button>' : ''}
        <button type="button" class="primary-button" data-close>Tutup</button>
      </div></div>`;
  const close = function () { document.removeEventListener('keydown', onKey); overlay.remove(); };
  const onKey = function (event) { if (event.key === 'Escape') close(); };
  overlay.addEventListener('click', function (event) {
    if (event.target === overlay || event.target.closest('[data-close]')) close();
    if (event.target.closest('[data-receipt]')) downloadPaymentReceipt_(confirmationCode);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  overlay.querySelector('[data-close]').focus();
}

function showFinanceArchiveInvoiceDetail_(invoiceId) {
  const records = financeManagementState_.archiveData?.invoices?.archivedInvoices || [];
  const item = records.find(function (record) { return record.invoiceId === invoiceId; });
  if (!item) { showToast('Invoice tidak ditemukan di halaman arsip ini.', 'error'); return; }
  const fields = [['Invoice Number',item.invoiceNumber || 'DRAFT'], ['Article ID',item.articleId],
    ['Article Title',item.title], ['Corresponding Author',item.correspondingAuthor],
    ['Invoice Status',item.status], ['Invoice Date',item.invoiceDate],
    ['Due Date',item.dueDate], ['Total USD',item.totalUsd], ['Total IDR',item.totalIdr],
    ['Final Article Status',item.finalStatus], ['Notes',item.notes]];
  const overlay = document.createElement('div');
  overlay.className = 'application-confirm-overlay';
  overlay.innerHTML = `<div class="application-confirm-dialog finance-archive-modal"
    role="dialog" aria-modal="true" aria-label="Detail Invoice arsip">
    <h3>Detail Invoice Arsip</h3><dl>${fields.map(function (field) {
      return `<dt>${escapeHtml(field[0])}</dt><dd>${escapeHtml(field[1] || '-')}</dd>`;
    }).join('')}</dl>
    ${item.needsReview ? '<p class="finance-status-alert">Perlu Pemeriksaan: status Invoice atau APC belum selaras.</p>' : ''}
    <div class="application-confirm-actions">
      ${item.publicUrl ? '<button type="button" class="secondary-button" data-open>View Invoice</button>' : ''}
      ${item.pdfUrl ? '<button type="button" class="secondary-button" data-pdf>Unduh PDF</button>' : ''}
      <button type="button" class="primary-button" data-close>Tutup</button>
    </div></div>`;
  const close = function () { document.removeEventListener('keydown', onKey); overlay.remove(); };
  const onKey = function (event) { if (event.key === 'Escape') close(); };
  overlay.addEventListener('click', function (event) {
    if (event.target === overlay || event.target.closest('[data-close]')) close();
    if (event.target.closest('[data-open]')) viewInvoice_(invoiceId);
    if (event.target.closest('[data-pdf]')) downloadInvoiceAction_(invoiceId);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  overlay.querySelector('[data-close]').focus();
}
/* Align table values by column header, including tables added after a page refresh. */
function alignEditorialTable_(table) {
  const headers = Array.from(table.querySelectorAll('thead tr:last-child th'));
  if (!headers.length || headers.some(function (cell) { return cell.colSpan !== 1; })) return;
  const textColumns = headers.map(function (cell, index) {
    const label = cell.textContent.trim().replace(/\s+/g, ' ').toLowerCase();
    return /^(article title|title|judul artikel|corresponding author|penulis korespondensi)$/.test(label)
      ? index : -1;
  }).filter(function (index) { return index >= 0; });
  if (!textColumns.length) return;
  table.querySelectorAll('tbody tr').forEach(function (row) {
    const cells = row.querySelectorAll(':scope > td');
    if (cells.length !== headers.length) return;
    textColumns.forEach(function (index) { cells[index].classList.add('editorial-text-cell'); });
  });
}

function initEditorialTableAlignment_() {
  const pending = new Set();
  let scheduled = false;
  const flush = function () {
    scheduled = false;
    pending.forEach(alignEditorialTable_);
    pending.clear();
  };
  const collect = function (node) {
    if (node.nodeType !== 1) return;
    if (node.matches('table.data-table')) pending.add(node);
    node.querySelectorAll('table.data-table').forEach(function (table) { pending.add(table); });
    const ancestor = node.closest('table.data-table');
    if (ancestor) pending.add(ancestor);
  };
  document.querySelectorAll('table.data-table').forEach(function (table) { pending.add(table); });
  flush();
  const observer = new MutationObserver(function (records) {
    records.forEach(function (record) {
      record.addedNodes.forEach(collect);
    });
    if (!scheduled && pending.size) {
      scheduled = true;
      queueMicrotask(flush);
    }
  });
  observer.observe(document.body, {childList: true, subtree: true});
}
if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', initEditorialTableAlignment_, {once: true});
else initEditorialTableAlignment_();
