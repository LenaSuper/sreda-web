import {webmaster} from './webmaster.mjs';

const ttl = 8 * 60 * 60;
const cookie = '__Host-sreda-admin';
const encoder = new TextEncoder();
const repo = 'https://api.github.com/repos/LenaSuper/sreda-web';
const files = new Set([
  'index.html', 'lending-pod-klyuch/index.html',
  'sait-kompanii/index.html', 'internet-magazin/index.html'
]);
const assets = new Set(['/editor.html', '/admin.mjs', '/admin.css', '/collections.mjs', '/account.mjs', '/seo.mjs']);
const cmsIcons = new Set(["/cms/brand.svg","/cms/overview.svg","/cms/pages.svg","/cms/projects.svg","/cms/reviews.svg","/cms/users.svg","/cms/settings.svg"]);
const names = /^(?!owner$)[a-z0-9][a-z0-9._-]{2,39}$/;
const sha = /^[a-f0-9]{40}$/;
const responseHeaders = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: https://sreda-web.ru; connect-src 'self' https://api.github.com; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'X-Frame-Options': 'DENY'
};

function json(value, status = 200, extra = {}) {
  return Response.json(value, {status, headers: {...responseHeaders, ...extra}});
}
function fail(status, message) { return json({error: message}, status); }
function secure(response) {
  const headers = new Headers(response.headers);
  for (const [k,v] of Object.entries(responseHeaders)) headers.set(k,v);
  return new Response(response.body, {status: response.status, headers});
}
function cookieValue(value, age) {
  return cookie + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + age;
}
function hex(bytes) { return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join(''); }
function random() { return hex(crypto.getRandomValues(new Uint8Array(32))); }
async function digest(value) { return hex(await crypto.subtle.digest('SHA-256', encoder.encode(value))); }
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function hashPassword(password, salt, pepper) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(pepper + '\0' + password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:encoder.encode(salt), iterations:100000}, key, 256));
}
function validPassword(password) {
  return typeof password === 'string' && password.length >= 14 && password.length <= 160;
}
function statement(env, sql, ...args) { return env.DB.prepare(sql).bind(...args); }
async function session(request, env) {
  const candidate = request.headers.get('Cookie')?.split(';').map(x => x.trim())
    .find(x => x.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (!candidate || !/^[a-f0-9]{64}$/.test(candidate)) return null;
  const tokenHash = await digest(candidate);
  const user = await statement(env, `SELECT u.username, u.role,
      CASE WHEN u.role='owner' THEN 1 ELSE r.edit END AS edit,
      CASE WHEN u.role='owner' THEN 1 ELSE r.publish END AS publish
    FROM sessions s JOIN users u ON u.username=s.username LEFT JOIN roles r ON r.name=u.role
    WHERE s.token_hash=? AND s.expires>? AND u.enabled=1`, tokenHash, Date.now()).first();
  return user && {user, tokenHash};
}
async function includeSession(env, user) {
  const value = random();
  const hash = await digest(value);
  // A concurrent password reset or disable must not create an authenticated session.
  const result = await statement(env, `INSERT INTO sessions
    SELECT ?,username,? FROM users WHERE username=? AND password_hash=? AND enabled=1`,
    hash, Date.now() + ttl * 1000, user.username, user.password_hash).run();
  if (!result.meta.changes) return fail(401, 'Войдите снова.');
  return json({ok:true}, 200, {'Set-Cookie':cookieValue(value, ttl)});
}
async function readBody(request, max) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decode = new TextDecoder('utf-8', {fatal:true});
  try {
    let count = 0;
    let text = '';
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > max) { await reader.cancel(); return null; }
      text += decode.decode(value, {stream:true});
    }
    return text + decode.decode();
  } catch { return null; }
}
async function body(request, max) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return null;
  try {
    const value = JSON.parse(await readBody(request, max));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

function recoveryPage(message = '', status = 200) {
  const page = `<!doctype html><html lang="ru"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Восстановление пароля — СРЕДА</title><link rel="stylesheet" href="/admin.css">
    <main><h1>Восстановление пароля владельца</h1>
    <p role="status">${message}</p>
    <form method="post" action="/owner-recovery">
      <p><label>Одноразовый код <input type="password" name="key" autocomplete="off" required maxlength="64"></label></p>
      <p><label>Новый пароль <input type="password" name="password" autocomplete="new-password" required minlength="14" maxlength="160"></label></p>
      <p><label>Повтори пароль <input type="password" name="confirm" autocomplete="new-password" required minlength="14" maxlength="160"></label></p>
      <button type="submit">Задать новый пароль</button>
    </form><p><a href="/login.html">Вернуться ко входу</a></p></main></html>`;
  return new Response(page, {status, headers: {
    ...responseHeaders,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': responseHeaders['Content-Security-Policy'].replace("form-action 'none'", "form-action 'self'")
  }});
}

async function recoverOwner(request, env) {
  const secret = /^(\d{13}):([a-f0-9]{64})$/.exec(env.OWNER_RECOVERY_KEY || '');
  const now = Date.now();
  if (!secret || +secret[1] <= now || +secret[1] > now + 30 * 60000) {
    return fail(404, 'Восстановление пароля не включено.');
  }
  if (request.method === 'GET') return recoveryPage();

  const ip = await digest(request.headers.get('CF-Connecting-IP') || 'local');
  if (!await limit(env, 'owner-recovery-ip:' + ip, 8)) {
    return recoveryPage('Слишком много попыток. Попробуй через 15 минут.', 429);
  }
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return recoveryPage('Открой форму и попробуй снова.', 400);
  }
  const input = new URLSearchParams(await readBody(request, 8192) || '');
  const key = input.get('key') || '';
  if (!same(await digest(key), await digest(secret[2]))) {
    return recoveryPage('Неверный код восстановления.', 403);
  }
  const password = input.get('password');
  if (!validPassword(password) || password !== input.get('confirm')) {
    return recoveryPage('Пароли должны совпадать. Используй от 14 до 160 символов.', 400);
  }

  const salt = random();
  const next = await hashPassword(password, salt, env.PASSWORD_PEPPER);
  const marker = 'owner-recovery-used:' + await digest(key);
  if (+secret[1] <= Date.now()) return recoveryPage('Срок действия кода истёк.', 403);

  // The token marker, password update and session revocation commit together.
  const result = await env.DB.batch([
    statement(env, `UPDATE users SET salt=?,password_hash=?
      WHERE username='owner' AND role='owner' AND enabled=1
      AND NOT EXISTS (SELECT 1 FROM login_limits WHERE bucket=?)`, salt, next, marker),
    statement(env, `INSERT INTO login_limits
      SELECT ?,1,? WHERE EXISTS (SELECT 1 FROM users WHERE username='owner' AND password_hash=?)`, marker, +secret[1] + 86400000, next),
    statement(env, `DELETE FROM sessions WHERE username='owner'
      AND EXISTS (SELECT 1 FROM users WHERE username='owner' AND password_hash=?)`, next)
  ]);
  if (!result[0].meta.changes) return recoveryPage('Код уже использован или аккаунт недоступен.', 409);
  return new Response(null, {status: 303, headers: {
    ...responseHeaders, Location: '/login.html', 'Set-Cookie': cookieValue('', 0)
  }});
}

async function limit(env, bucket, threshold) {
  const now = Date.now();
  const entry = await statement(env, `INSERT INTO login_limits VALUES (?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,
    expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING attempts`,
    bucket, now + 15*60000, now, now).first();
  return entry.attempts <= threshold;
}
async function login(request, env, context, setup) {
  const ip = await digest(request.headers.get('CF-Connecting-IP') || 'local');
  if (!await limit(env, 'ip:' + ip, 30)) return fail(429, 'Слишком много попыток. Попробуйте через 15 минут.');
  if (Math.random() < 0.1) context.waitUntil(env.DB.batch([
    statement(env, 'DELETE FROM login_limits WHERE expires<=?', Date.now()),
    statement(env, 'DELETE FROM sessions WHERE expires<=?', Date.now())
  ]));
  const input = await body(request, 4096);
  if (!input || !validPassword(input.password)) return fail(400, 'Введите логин и пароль длиной от 14 до 160 символов.');
  if (setup) {
    if (!env.SETUP_KEY || env.SETUP_KEY.length < 32 || !same(await digest(input.key || ''), await digest(env.SETUP_KEY))) return fail(403, 'Неверный код настройки.');
    const salt = random();
    const password_hash = await hashPassword(input.password, salt, env.PASSWORD_PEPPER);
    const result = await statement(env, "INSERT OR IGNORE INTO users (username,salt,password_hash,role) VALUES ('owner',?,?,'owner')", salt, password_hash).run();
    if (!result.meta.changes) return fail(409, 'Аккаунт владельца уже создан.');
    return includeSession(env, {username:'owner', password_hash});
  }
  const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  if (username !== 'owner' && !names.test(username)) return fail(401, 'Неверный логин или пароль.');
  if (!await limit(env, 'user:' + username, 12)) return fail(429, 'Слишком много попыток. Попробуйте через 15 минут.');
  const user = await statement(env, 'SELECT * FROM users WHERE username=?', username).first();
  const candidate = await hashPassword(input.password, user?.salt || '0'.repeat(64), env.PASSWORD_PEPPER);
  if (!user || !user.enabled || !same(candidate, user.password_hash)) return fail(401, 'Неверный логин или пароль.');
  await statement(env, 'DELETE FROM login_limits WHERE bucket=?', 'user:' + username).run();
  return includeSession(env, user);
}
async function staff(env, request, route) {
  if (request.method === 'GET') {
    const users = await statement(env, 'SELECT username, role, enabled FROM users ORDER BY username').all();
    const roles = await statement(env, 'SELECT name, edit, publish FROM roles ORDER BY name').all();
    return json({users:users.results, roles:roles.results});
  }
  const input = await body(request, 8192);
  if (!input) return fail(400, 'Проверьте поля.');
  if (route === '/api/roles') {
    if (!['editor','viewer'].includes(input.role) || typeof input.edit !== 'boolean'
      || typeof input.publish !== 'boolean' || (input.publish && !input.edit)) return fail(400,'Проверьте разрешения роли.');
    await statement(env, 'UPDATE roles SET edit=?,publish=? WHERE name=?', +input.edit, +input.publish, input.role).run();
    return json({ok:true});
  }
  const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  if (!names.test(username) || !['editor','viewer'].includes(input.role) || typeof input.enabled !== 'boolean') return fail(400, 'Логин должен содержать 3–40 латинских букв, цифр или знаков ._-');
  const current = await statement(env,'SELECT 1 FROM users WHERE username=?',username).first();
  if (input.create && current) return fail(409,'Логин уже занят.');
  if (!input.create && !current) return fail(404,'Пользователь не найден.');
  if (input.create || input.password) {
    if (!validPassword(input.password)) return fail(400,'Пароль должен содержать от 14 до 160 символов.');
    const salt = random();
    const hash = await hashPassword(input.password, salt, env.PASSWORD_PEPPER);
    if (input.create) await statement(env, 'INSERT INTO users VALUES (?,?,?,?,?)', username, salt, hash, input.role, +input.enabled).run();
    else await env.DB.batch([
      statement(env, 'UPDATE users SET salt=?,password_hash=?,role=?,enabled=? WHERE username=?', salt,hash,input.role,+input.enabled,username),
      statement(env, 'DELETE FROM sessions WHERE username=?',username)
    ]);
  } else {
    await env.DB.batch([
      statement(env, 'UPDATE users SET role=?,enabled=? WHERE username=?',input.role,+input.enabled,username),
      statement(env, 'DELETE FROM sessions WHERE username=? AND ?=0',username,+input.enabled)
    ]);
  }
  return json({ok:true});
}
async function github(env, path, method='GET', value) {
  const token = env.GITHUB_TOKEN?.trim() || '';
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(token)) {
    const error = new Error('Invalid configured token');
    error.configToken = true;
    throw error;
  }
  const headers = {
    Authorization: 'Bearer ' + token,
    'User-Agent': 'SREDA Admin',
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  const options = {method, headers, redirect: 'manual'};
  if (value !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(value);
  }
  let response;
  try {
    response = await fetch(repo + path, options);
  } catch (cause) {
    const error = new Error('GitHub unavailable');
    error.githubStatus = 503;
    const message = String(cause?.message || '');
    const kind = /redirect/i.test(message) ? 'недопустимое перенаправление' :
      /dns|resolve/i.test(message) ? 'ошибка DNS' :
      /network|fetch|connect/i.test(message) ? 'сетевая ошибка' : 'ошибка среды выполнения';
    error.githubStep = 'соединение с GitHub, ' + kind;
    throw error;
  }
    if (!response.ok) {
      const error = new Error('GitHub API ' + response.status);
      error.githubStatus = response.status;
      error.githubStep = method === 'PATCH' ? 'обновление главной ветки' : path.includes('trees') ? 'сохранение файлов' : path.includes('blobs') ? 'загрузка скриншота' : path.includes('commits') ? 'сохранение версии' : 'чтение главной ветки';
      throw error;
    }
    return response.json();
}

async function recentChanges(env) {
  const commits = await github(env, '/commits?sha=main&per_page=6');
  return json({changes: commits.filter(item => sha.test(item.sha) &&
    Number.isFinite(Date.parse(item.commit?.committer?.date)) &&
    typeof item.commit?.message === 'string').map(item => ({
      sha: item.sha,
      title: item.commit.message.split('\n')[0].slice(0, 180),
      date: item.commit.committer.date
    }))});
}

function trafficDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN;
}

async function traffic(env, params) {
  const dayMs = 86400000;
  const custom = params.has('from') || params.has('to');
  let date1 = params.get('from');
  let date2 = params.get('to');
  let days;
  if (custom) {
    days = (trafficDay(date2) - trafficDay(date1)) / dayMs + 1;
    if (!Number.isInteger(days) || days < 1 || days > 366) {
      return fail(400, 'Укажите период от 1 до 366 дней.');
    }
  } else {
    days = Number(params.get('days') || '7');
    if (days !== 7 && days !== 30) return fail(400, 'Выберите период 7 или 30 дней.');
    date1 = days + 'daysAgo';
    date2 = 'yesterday';
  }
  const token = env.YANDEX_METRIKA_TOKEN?.trim();
  if (!token) return fail(503, 'Для графика нужно подключить токен Яндекс Метрики в Cloudflare.');

  const url = new URL('https://api-metrika.yandex.net/stat/v1/data/bytime');
  url.search = new URLSearchParams({
    ids: '114335816', metrics: 'ym:s:visits', group: 'day',
    date1, date2
  });
  const result = await fetch(url, {
    headers: {Authorization: 'OAuth ' + token, Accept: 'application/json'},
    redirect: 'manual', signal: AbortSignal.timeout(10000)
  }).catch(() => null);
  if (result?.status === 401 || result?.status === 403) {
    return fail(502, 'Метрика отклонила запрос. Проверьте токен и доступ к счётчику 114335816.');
  }
  if (!result?.ok) return fail(502, 'Метрика временно недоступна. Попробуйте позже.');

  const report = await result.json().catch(() => null);
  const start = report?.query?.date1;
  const end = report?.query?.date2;
  const visits = report?.totals?.[0];
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const firstDay = Date.parse(start + 'T00:00:00Z');
  const lastDay = Date.parse(end + 'T00:00:00Z');
  if ((custom && (start !== date1 || end !== date2)) || !datePattern.test(start) || !datePattern.test(end) || !Number.isFinite(firstDay) ||
      lastDay - firstDay !== (days - 1) * dayMs || !Array.isArray(visits) ||
      visits.length !== days || !visits.every(value => Number.isFinite(value) && value >= 0)) {
    return fail(502, 'Метрика вернула неполный отчёт. Попробуйте позже.');
  }
  return json({points: visits.map((value, index) => ({
    date: new Date(firstDay + index * dayMs).toISOString().slice(0, 10), visits: value
  })), sampled: report.sampled === true});
}

async function readContent(env) {
  const branch = await github(env, '/git/ref/heads/main');
  const head = branch.object.sha;
  const entries = await Promise.all(Array.from(files, async path => {
    const file = await github(env, '/contents/' + path + '?ref=' + head);
    if (file.encoding !== 'base64' || typeof file.content !== 'string') throw new Error('Unsupported file encoding');
    return [path, file.content];
  }));
  return json({head, files: Object.fromEntries(entries)});
}

async function publish(env, request) {
  const input = await body(request, 8*1024*1024);
  if (!input || !sha.test(input.head) || !Array.isArray(input.files) || input.files.length < 1 ||
    input.files.length > files.size + 1 || new Set(input.files.map(x=>x?.path)).size !== input.files.length ||
    !input.files.every(x=>x && (files.has(x.path) || x.path === 'sitemap.xml') && typeof x.content === 'string' && x.content.length < 800000) ||
    !Array.isArray(input.uploads) || input.uploads.length > 12 || !input.uploads.every(x=>x &&
      /^assets\/portfolio\/[a-f0-9-]{36}\.jpg$/.test(x.path) && typeof x.data === 'string' && x.data.length < 900000 &&
      /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(x.data))) return fail(400,'Проверьте размер и формат изменений. За раз можно загрузить до 12 изображений.');
  const gh = (path, method, value) => github(env, path, method, value);
  const branch = await gh('/git/ref/heads/main');
  if (branch.object.sha !== input.head) return fail(409,'Сайт уже изменился. Скопируйте правки и перезагрузите редактор.');
  const base = await gh('/git/commits/'+input.head);
  const tree = input.files.map(({path,content})=>({path,content,mode:'100644',type:'blob'}));
  for (const upload of input.uploads) {
    const blob = await gh('/git/blobs','POST',{encoding:'base64',content:upload.data.split(',')[1]});
    tree.push({path:upload.path,sha:blob.sha,mode:'100644',type:'blob'});
  }
  const next = await gh('/git/trees','POST',{base_tree:base.tree.sha,tree});
  const commit = await gh('/git/commits','POST',{message:'Обновление сайта из редактора СРЕДА',tree:next.sha,parents:[input.head]});
  await gh('/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
  return json({ok:true, commit:commit.sha});
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    try {
      if (!env.PASSWORD_PEPPER || env.PASSWORD_PEPPER.length < 32) return fail(503,'Админка ещё не настроена.');
      if (method !== 'GET' && (method !== 'POST' || request.headers.get('Origin') !== url.origin)) return fail(403,'Запрос отклонён.');
      const serve = asset => env.ASSETS.fetch(new Request(new URL(asset, url), {headers:{Accept:'*/*'}})).then(secure);
      if (method === 'GET' && ['/login.html','/login.mjs','/admin.css'].includes(path)) return serve(path);
      if (method === 'GET' && path === '/api/setup-status') return json({
        setup:!!env.SETUP_KEY && !await statement(env,"SELECT 1 FROM users WHERE username='owner'").first()
      });
      if (method === 'POST' && ['/api/login','/api/setup'].includes(path)) return await login(request,env,context,path==='/api/setup');
      if (path === '/owner-recovery') return await recoverOwner(request, env);
      const current = await session(request,env);
      if (!current) {
        if (method === 'GET' && ['/', '/editor.html'].includes(path)) return new Response(null,{status:303,headers:{...responseHeaders,Location:'/login.html'}});
        return fail(401,'Войдите в админку.');
      }
      const {user, tokenHash} = current;
      if (method === 'GET' && path === '/api/me') return json(user);
      if (method === 'GET' && path === '/api/recent-changes') return await recentChanges(env);
      if (method === 'GET' && path === '/api/traffic') {
        return user.role === 'owner' ? await traffic(env, url.searchParams) : fail(403, 'Статистика доступна владельцу.');
      }
      if (method === 'GET' && path === '/api/webmaster') {
        return user.role === 'owner' ? json(await webmaster(env, url.searchParams)) : fail(403, 'Статистика доступна владельцу.');
      }
      if (method === 'GET' && path === '/api/content') return await readContent(env);
      if (method === 'POST' && path === '/api/logout') {
        await statement(env,'DELETE FROM sessions WHERE token_hash=?',tokenHash).run();
        return json({ok:true},200,{'Set-Cookie':cookieValue('',0)});
      }
      if (method === 'POST' && path === '/api/password') {
        const input = await body(request,4096);
        if (!input || !validPassword(input.current) || !validPassword(input.password)) return fail(400,'Проверьте пароль. Минимум 14 символов.');
        const account = await statement(env,'SELECT * FROM users WHERE username=?',user.username).first();
        const old = await hashPassword(input.current,account.salt,env.PASSWORD_PEPPER);
        if (!same(old,account.password_hash)) return fail(403,'Текущий пароль неверен.');
        const salt = random();
        const next = await hashPassword(input.password,salt,env.PASSWORD_PEPPER);
        const result = await env.DB.batch([
          statement(env,'UPDATE users SET salt=?,password_hash=? WHERE username=? AND password_hash=?',salt,next,user.username,old),
          statement(env,'DELETE FROM sessions WHERE username=? AND EXISTS (SELECT 1 FROM users WHERE username=? AND password_hash=?)',user.username,user.username,next)
        ]);
        if (!result[0].meta.changes) return fail(409,'Пароль уже изменился. Войдите снова.');
        return json({ok:true},200,{'Set-Cookie':cookieValue('',0)});
      }
      if ((path === '/api/users' && (method === 'GET' || method === 'POST')) || (path === '/api/roles' && method === 'POST')) {
        return user.role === 'owner' ? await staff(env,request,path) : fail(403,'Этот раздел доступен владельцу.');
      }
      if (method === 'POST' && path === '/api/publish') {
        return user.edit && user.publish ? await publish(env,request) : fail(403,'У вашей роли нет права публикации.');
      }
      if (method === 'GET' && (path === '/' || assets.has(path) || cmsIcons.has(path))) return serve(path === '/' ? '/editor.html' : path);
      return fail(404,'Страница не найдена.');
    } catch (error) {
      if (error.configToken) return fail(503,'В GITHUB_TOKEN нужен Fine-grained ключ GitHub, начинающийся с github_pat_.');
      if (error.githubStatus) {
        const advice = error.githubStatus === 401 ? ' Проверьте значение и срок действия секрета GITHUB_TOKEN.' :
          error.githubStatus === 403 || error.githubStatus === 404 ? ' Проверьте доступ ключа к LenaSuper/sreda-web и право Contents: Read and write.' :
          error.githubStatus === 422 ? ' Проверьте, не изменилась ли главная ветка, и перезагрузите редактор.' : '';
        return fail(502,'GitHub отклонил публикацию (' + error.githubStatus + ', ' + error.githubStep + ').' + advice);
      }
      return fail(500,'Не удалось выполнить запрос. Попробуйте ещё раз.');
    }
  }
};
