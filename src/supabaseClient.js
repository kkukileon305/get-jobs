import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';

// Supabase URL & Anon Key
const SUPABASE_URL = 'https://yhxajzqngzbgvkeuirvo.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InloeGFqenFuZ3piZ3ZrZXVpcnZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkwOTI4NDMsImV4cCI6MjA4NDY2ODg0M30.4LTyQoJiUCgClC_cZx_zrRy4Xm7-NVewU6vtxNy5Z14';

// Vite env override가 존재하는 경우에만 적용
let finalUrl = SUPABASE_URL;
let finalKey = SUPABASE_ANON_KEY;

try {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    if (import.meta.env.VITE_SUPABASE_URL) finalUrl = import.meta.env.VITE_SUPABASE_URL;
    if (import.meta.env.VITE_SUPABASE_ANON_KEY) finalKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  }
} catch (e) {
  // Ignore fallback to defaults
}

// createClient 옵션에 global apikey header를 명시적으로 부여하여 'No API key found in request' 방지
export const supabase = createClient(finalUrl, finalKey, {
  auth: {
    persistSession: false
  },
  global: {
    headers: {
      apikey: finalKey,
      Authorization: `Bearer ${finalKey}`
    }
  }
});

/**
 * 특정 날짜(YYYY-MM-DD) 범위의 공고 목록을 조회합니다.
 */
export async function fetchJobsByDate({
  selectedDate,
  siteFilter = 'ALL',
  searchQuery = '',
  page = 1,
  pageSize = 24
}) {
  let query = supabase
    .from('sent_jobs')
    .select('id, job_id, title, created_at, site, link', { count: 'exact' });

  // 날짜 범위 설정 (로컬/KST 일자 기준 00:00:00 ~ 23:59:59.999)
  if (selectedDate) {
    const startOfDay = new Date(`${selectedDate}T00:00:00`).toISOString();
    const endOfDay = new Date(`${selectedDate}T23:59:59.999`).toISOString();
    query = query.gte('created_at', startOfDay).lte('created_at', endOfDay);
  }

  // 사이트 필터
  if (siteFilter && siteFilter !== 'ALL') {
    query = query.eq('site', siteFilter.toLowerCase());
  }

  // 검색어 필터
  if (searchQuery.trim()) {
    const term = `%${searchQuery.trim()}%`;
    query = query.or(`title.ilike.${term},job_id.ilike.${term}`);
  }

  // 최신순 정렬 & 페이지네이션
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  query = query.order('created_at', { ascending: false }).range(from, to);

  const { data, count, error } = await query;

  if (error) {
    console.error('Error fetching jobs:', error);
    throw error;
  }

  return { data: data || [], count: count || 0 };
}

/**
 * 수집된 모든 사이트 목록을 동적으로 가져옵니다 (기본 사이트 + DB에 저장된 신규 사이트).
 */
export async function fetchDistinctSites() {
  const defaultSites = ['saramin', 'wanted', 'jobkorea'];
  
  const { data, error } = await supabase
    .from('sent_jobs')
    .select('site')
    .not('site', 'is', null)
    .limit(1000);

  if (error) {
    console.error('Error fetching distinct sites:', error);
    return defaultSites;
  }

  const siteSet = new Set(defaultSites);
  (data || []).forEach(item => {
    if (item.site) siteSet.add(item.site.toLowerCase());
  });

  return Array.from(siteSet);
}

/**
 * 최근 수집된 날짜들의 공고 수 통계를 가져옵니다.
 */
export async function fetchDateSummary(limitDays = 30) {
  const { data, error } = await supabase
    .from('sent_jobs')
    .select('created_at, site')
    .order('created_at', { ascending: false })
    .limit(3000);

  if (error) {
    console.error('Error fetching date summary:', error);
    return [];
  }

  const dateMap = {};

  (data || []).forEach(row => {
    if (!row.created_at) return;
    const d = new Date(row.created_at);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    
    if (!dateMap[dateStr]) {
      dateMap[dateStr] = { date: dateStr, count: 0, sites: {} };
    }
    dateMap[dateStr].count += 1;
    const site = (row.site || 'saramin').toLowerCase();
    dateMap[dateStr].sites[site] = (dateMap[dateStr].sites[site] || 0) + 1;
  });

  const summaryList = Object.values(dateMap).sort((a, b) => b.date.localeCompare(a.date));
  return summaryList.slice(0, limitDays);
}

/**
 * 전체 등록 현황 및 통계 정보
 */
export async function fetchOverallStats() {
  const { count: totalCount } = await supabase
    .from('sent_jobs')
    .select('*', { count: 'exact', head: true });

  const todayStr = new Date().toISOString().split('T')[0];
  const startOfToday = new Date(`${todayStr}T00:00:00`).toISOString();
  
  const { count: todayCount } = await supabase
    .from('sent_jobs')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', startOfToday);

  return {
    total: totalCount || 0,
    today: todayCount || 0
  };
}
