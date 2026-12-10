const origin = 'https://api.webmaster.yandex.net/v4';
const host = 'https:sreda-web.ru:443';
const dayMs = 86400000;
const indicators = ['TOTAL_SHOWS', 'TOTAL_CLICKS', 'AVG_SHOW_POSITION'];

function day(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return NaN;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

async function request(path, token) {
  const response = await fetch(origin + path, {
    headers: {Authorization: 'OAuth ' + token, Accept: 'application/json'},
    redirect: 'manual', signal: AbortSignal.timeout(10000)
  });
  if (response.status >= 300 && response.status < 400) throw new Error('Вебмастер вернул неожиданное перенаправление.');
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error('Вебмастер временно недоступен.');
    if (response.status === 401 || result?.error_code === 'INVALID_OAUTH_TOKEN') {
      error.message = 'Яндекс отклонил OAuth-токен (401). Сохраните действующий токен приложения Вебмастера.';
    } else if (result?.error_code === 'HOST_NOT_VERIFIED') {
      error.message = 'Для аккаунта токена не подтверждены права на https://sreda-web.ru/.';
    } else if (response.status === 403) {
      error.message = 'Яндекс отказал в доступе (403). Проверьте разрешения OAuth-приложения и права аккаунта.';
    } else if (['HOST_NOT_INDEXED', 'HOST_NOT_LOADED'].includes(result?.error_code)) {
      error.message = 'Яндекс Вебмастер ещё не предоставил данные по сайту.';
    } else if (response.status === 429) {
      error.message = 'Достигнут лимит запросов Яндекс Вебмастера. Повторите позже.';
    }
    throw error;
  }
  return result;
}

function series(history, field, from, to) {
  return new Map((history[field] || []).flatMap(({date, value}) => {
    const key = typeof date === 'string' ? date.slice(0, 10) : '';
    return key >= from && key <= to && Number.isFinite(day(key)) && Number.isFinite(value) && value >= 0
      ? [[key, value]] : [];
  }));
}

export async function webmaster(env, params) {
  const token = env.YANDEX_WEBMASTER_TOKEN?.trim();
  if (!token) return {status: 'not_connected'};
  const from = params.get('from');
  const to = params.get('to');
  const days = (day(to) - day(from)) / dayMs + 1;
  if (!Number.isInteger(days) || days < 1 || days > 90) return {status: 'invalid_period'};
  try {
    const {user_id: id} = await request('/user', token);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Не удалось определить аккаунт Яндекс Вебмастера.');
    const base = '/user/' + id + '/hosts/' + host;
    const query = new URLSearchParams({date_from: from + 'T00:00:00+03:00', date_to: to + 'T23:59:59+03:00'});
    for (const indicator of indicators) query.append('query_indicator', indicator);
    const [summary, history] = await Promise.allSettled([
      request(base + '/summary', token),
      request(base + '/search-queries/all/history?' + query, token)
    ]);
    const result = {status: 'connected', index: null, analytics: null, issues: []};
    if (summary.status === 'fulfilled') {
      const {searchable_pages_count, excluded_pages_count} = summary.value;
      if ([searchable_pages_count, excluded_pages_count].every(count => Number.isSafeInteger(count) && count >= 0)) {
        result.index = {searchable: searchable_pages_count, excluded: excluded_pages_count};
      }
    } else result.issues.push(summary.reason.message);
    if (history.status === 'fulfilled' && history.value.indicators) {
      const [shows, clicks, positions] = indicators.map(field => series(history.value.indicators, field, from, to));
      const sum = values => values.size ? [...values.values()].reduce((a, b) => a + b, 0) : null;
      const impressions = sum(shows);
      const visits = sum(clicks);
      const weighted = [...shows].filter(([date, count]) => count > 0 && positions.get(date) > 0);
      const coverage = weighted.reduce((total, [, count]) => total + count, 0);
      result.analytics = {
        impressions, clicks: visits,
        ctr: impressions > 0 && visits !== null ? visits / impressions : null,
        position: coverage > 0 && coverage === impressions
          ? weighted.reduce((total, [date, count]) => total + count * positions.get(date), 0) / coverage : null
      };
    } else if (history.status === 'rejected') result.issues.push(history.reason.message);
    if (!result.index && !result.analytics) result.status = 'unavailable';
    return result;
  } catch (error) {
    return {status: 'unavailable', issues: [error.message]};
  }
}
