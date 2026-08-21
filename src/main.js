import { fetchJobsByDate, fetchDateSummary, fetchOverallStats, fetchDistinctSites } from './supabaseClient.js';

// Application State
const state = {
  selectedDate: 'ALL', // 'ALL' or 'YYYY-MM-DD'
  siteFilter: 'ALL',
  searchQuery: '',
  viewMode: 'grid', // 'grid' | 'table'
  currentPage: 1,
  pageSize: 24,
  totalCount: 0,
  dateSummaries: [],
  availableSites: ['saramin', 'wanted', 'jobkorea']
};

// DOM Elements
const statToday = document.getElementById('statToday');
const statSelected = document.getElementById('statSelected');
const statTotal = document.getElementById('statTotal');
const datePicker = document.getElementById('datePicker');
const searchInput = document.getElementById('searchInput');
const siteSelect = document.getElementById('siteSelect');
const dateCarousel = document.getElementById('dateCarousel');
const viewTitle = document.getElementById('viewTitle');
const resultsCount = document.getElementById('resultsCount');

const loadingState = document.getElementById('loadingState');
const emptyState = document.getElementById('emptyState');
const jobsGrid = document.getElementById('jobsGrid');
const jobsTableContainer = document.getElementById('jobsTableContainer');
const jobsTableBody = document.getElementById('jobsTableBody');

const btnViewGrid = document.getElementById('btnViewGrid');
const btnViewTable = document.getElementById('btnViewTable');
const btnPrevPage = document.getElementById('btnPrevPage');
const btnNextPage = document.getElementById('btnNextPage');
const pageInfo = document.getElementById('pageInfo');

// Initialize Feather Icons helper
function updateIcons() {
  if (window.feather) {
    window.feather.replace();
  }
}

// Date Format Helpers
function getTodayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getYesterdayString() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${month}월 ${day}일 ${hours}:${minutes}`;
}

// Site Badge Styling Helper
function getSiteBadgeClass(site) {
  const normalized = (site || '').toLowerCase();
  if (normalized === 'saramin') return 'site-badge site-saramin';
  if (normalized === 'wanted') return 'site-badge site-wanted';
  if (normalized === 'jobkorea') return 'site-badge site-jobkorea';
  return 'site-badge site-default';
}

function formatSiteName(site) {
  if (!site) return 'SARAMIN';
  const lower = site.toLowerCase();
  if (lower === 'saramin') return 'Saramin';
  if (lower === 'wanted') return 'Wanted';
  if (lower === 'jobkorea') return 'JobKorea';
  return site.toUpperCase();
}

// Init Application
async function init() {
  setupEventListeners();
  
  // 오늘 날짜로 datePicker 기본값 지정
  datePicker.value = getTodayString();

  // 동적 사이트 목록 로드
  await loadSites();

  // 통계 및 날짜 요약 로드
  await loadSummaryAndStats();

  // 기본 목록 로드
  await loadJobs();
}

// Load Sites Dynamically into Selector
async function loadSites() {
  try {
    const sites = await fetchDistinctSites();
    state.availableSites = sites;

    siteSelect.innerHTML = '<option value="ALL">모든 사이트</option>';
    sites.forEach(site => {
      const option = document.createElement('option');
      option.value = site;
      option.textContent = formatSiteName(site);
      siteSelect.appendChild(option);
    });
  } catch (err) {
    console.error('Failed to load sites:', err);
  }
}

// Load Stats & Summary Bar
async function loadSummaryAndStats() {
  try {
    const stats = await fetchOverallStats();
    statTotal.textContent = stats.total.toLocaleString();
    statToday.textContent = stats.today.toLocaleString();

    state.dateSummaries = await fetchDateSummary(30);
    renderDateCarousel();
  } catch (err) {
    console.error('Failed to load stats:', err);
  }
}

// Render Horizontal Date Carousel
function renderDateCarousel() {
  dateCarousel.innerHTML = '';

  state.dateSummaries.forEach(item => {
    const chip = document.createElement('div');
    chip.className = `date-chip ${state.selectedDate === item.date ? 'active' : ''}`;
    chip.dataset.date = item.date;

    const formatted = item.date.slice(5).replace('-', '/'); // MM/DD
    chip.innerHTML = `
      <div class="chip-date">${formatted}</div>
      <div class="chip-count">${item.count}건</div>
    `;

    chip.addEventListener('click', () => {
      setSelectedDate(item.date);
    });

    dateCarousel.appendChild(chip);
  });
}

// Set Selected Date
function setSelectedDate(dateVal) {
  state.selectedDate = dateVal;
  state.currentPage = 1;

  // Quick button active UI update
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.date === dateVal);
  });

  if (dateVal === 'TODAY') {
    state.selectedDate = getTodayString();
    datePicker.value = state.selectedDate;
  } else if (dateVal === 'YESTERDAY') {
    state.selectedDate = getYesterdayString();
    datePicker.value = state.selectedDate;
  } else if (dateVal === 'ALL') {
    state.selectedDate = 'ALL';
  } else {
    datePicker.value = dateVal;
  }

  renderDateCarousel();
  loadJobs();
}

// Main Load Jobs Function
async function loadJobs() {
  showLoading(true);

  try {
    const targetDate = state.selectedDate === 'ALL' ? null : state.selectedDate;
    const { data, count } = await fetchJobsByDate({
      selectedDate: targetDate,
      siteFilter: state.siteFilter,
      searchQuery: state.searchQuery,
      page: state.currentPage,
      pageSize: state.pageSize
    });

    state.totalCount = count;
    statSelected.textContent = count.toLocaleString();
    resultsCount.textContent = `${count.toLocaleString()} 건의 공고`;

    // Title label update
    if (state.selectedDate === 'ALL') {
      viewTitle.innerHTML = `<span>전체 수집 공고 목록</span>`;
    } else {
      viewTitle.innerHTML = `<span>${state.selectedDate} 수집 공고</span>`;
    }

    if (data.length === 0) {
      showEmptyState(true);
    } else {
      showEmptyState(false);
      if (state.viewMode === 'grid') {
        renderGridView(data);
      } else {
        renderTableView(data);
      }
    }

    updatePagination();
  } catch (err) {
    console.error('Jobs load error:', err);
    showEmptyState(true);
  } finally {
    showLoading(false);
    updateIcons();
  }
}

// Render Card Grid View
function renderGridView(jobs) {
  jobsGrid.innerHTML = '';
  jobsGrid.classList.remove('hidden');
  jobsTableContainer.classList.add('hidden');

  jobs.forEach(job => {
    const card = document.createElement('div');
    card.className = 'job-card';

    const siteLabel = formatSiteName(job.site);
    const badgeClass = getSiteBadgeClass(job.site);
    const formattedTime = formatDateTime(job.created_at);

    card.innerHTML = `
      <div>
        <div class="job-card-header">
          <span class="${badgeClass}">${siteLabel}</span>
          <span class="job-id-badge">ID: ${job.job_id}</span>
        </div>
        <h3 class="job-title" title="${escapeHtml(job.title || '')}">${escapeHtml(job.title || '제목 없음')}</h3>
      </div>
      <div class="job-card-footer">
        <span class="job-time"><i data-feather="clock" style="width:14px;height:14px;"></i> ${formattedTime}</span>
        ${job.link ? `<a href="${job.link}" target="_blank" rel="noopener noreferrer" class="link-btn">상세보기 <i data-feather="external-link" style="width:14px;height:14px;"></i></a>` : ''}
      </div>
    `;

    jobsGrid.appendChild(card);
  });
}

// Render Table View
function renderTableView(jobs) {
  jobsTableBody.innerHTML = '';
  jobsGrid.classList.add('hidden');
  jobsTableContainer.classList.remove('hidden');

  jobs.forEach(job => {
    const tr = document.createElement('tr');
    const siteLabel = formatSiteName(job.site);
    const badgeClass = getSiteBadgeClass(job.site);
    const formattedTime = formatDateTime(job.created_at);

    tr.innerHTML = `
      <td><span class="${badgeClass}">${siteLabel}</span></td>
      <td><code class="job-id-badge">${job.job_id}</code></td>
      <td style="font-weight: 500;">${escapeHtml(job.title || '제목 없음')}</td>
      <td style="color: var(--text-secondary); font-size:0.85rem;">${formattedTime}</td>
      <td>
        ${job.link ? `<a href="${job.link}" target="_blank" rel="noopener noreferrer" class="link-btn" style="padding: 4px 10px; font-size:0.75rem;">바로가기 <i data-feather="external-link" style="width:12px;height:12px;"></i></a>` : '-'}
      </td>
    `;

    jobsTableBody.appendChild(tr);
  });
}

// Helper: Escape HTML
function escapeHtml(str) {
  return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Update Pagination Controls
function updatePagination() {
  const totalPages = Math.ceil(state.totalCount / state.pageSize) || 1;
  pageInfo.textContent = `${state.currentPage} / ${totalPages}`;

  btnPrevPage.disabled = state.currentPage <= 1;
  btnNextPage.disabled = state.currentPage >= totalPages;
}

// Loading & Empty UI Toggles
function showLoading(isLoading) {
  if (isLoading) {
    loadingState.classList.remove('hidden');
    emptyState.classList.add('hidden');
    jobsGrid.classList.add('hidden');
    jobsTableContainer.classList.add('hidden');
  } else {
    loadingState.classList.add('hidden');
  }
}

function showEmptyState(isEmpty) {
  if (isEmpty) {
    emptyState.classList.remove('hidden');
    jobsGrid.classList.add('hidden');
    jobsTableContainer.classList.add('hidden');
  } else {
    emptyState.classList.add('hidden');
  }
}

// Setup Event Listeners
function setupEventListeners() {
  // Quick date buttons
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const dateVal = e.target.dataset.date;
      setSelectedDate(dateVal);
    });
  });

  // Date picker
  datePicker.addEventListener('change', (e) => {
    if (e.target.value) {
      setSelectedDate(e.target.value);
    }
  });

  // Site select
  siteSelect.addEventListener('change', (e) => {
    state.siteFilter = e.target.value;
    state.currentPage = 1;
    loadJobs();
  });

  // Debounced search input
  let searchTimer;
  searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value;
      state.currentPage = 1;
      loadJobs();
    }, 300);
  });

  // View Mode Switches
  btnViewGrid.addEventListener('click', () => {
    state.viewMode = 'grid';
    btnViewGrid.classList.add('active');
    btnViewTable.classList.remove('active');
    loadJobs();
  });

  btnViewTable.addEventListener('click', () => {
    state.viewMode = 'table';
    btnViewTable.classList.add('active');
    btnViewGrid.classList.remove('active');
    loadJobs();
  });

  // Pagination buttons
  btnPrevPage.addEventListener('click', () => {
    if (state.currentPage > 1) {
      state.currentPage--;
      loadJobs();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  btnNextPage.addEventListener('click', () => {
    const totalPages = Math.ceil(state.totalCount / state.pageSize);
    if (state.currentPage < totalPages) {
      state.currentPage++;
      loadJobs();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
}

// Launch application on DOMContentLoaded
document.addEventListener('DOMContentLoaded', init);
