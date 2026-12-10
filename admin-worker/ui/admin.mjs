import {mountSeo, applySeo, sitemap, mountWebmaster} from './seo.mjs';
import {accountRequest, mountAccount} from './account.mjs';
import {mountCollections, applyCollections} from './collections.mjs';

const services = [
  ['landing', 'Лендинг', 'lending-pod-klyuch/index.html'],
  ['business', 'Сайт компании', 'sait-kompanii/index.html'],
  ['shop', 'Интернет-магазин', 'internet-magazin/index.html']
];
const paths = ['index.html', ...services.map(service => service[2])];
const home = 'index.html';
const seoNames = {[home]: 'Главная', ...Object.fromEntries(services.map(([, title, path]) => [path, title]))};
const parser = new DOMParser();
const $ = selector => document.querySelector(selector);
const form = $('#editor');
const publishForm = $('#publish');
const dialog = $('#review');
let snapshot;
let pending;
let activeUser;

function node(doc, selector) {
  const match = doc.querySelector(selector);
  if (!match) throw new Error('В исходнике не найден блок ' + selector + '. Публикация остановлена.');
  return match;
}

const binding = (path, selector, attribute) => ({path, selector, attribute});
const onHome = (selector, attribute) => binding(home, selector, attribute);
const field = (label, bindings, options = {}) => ({label, bindings, ...options});
const groups = [
  ['Главная', [
    field('Заголовок в поиске', [onHome('title'), onHome('meta[property="og:title"]', 'content')], {max: 100}),
    field('Описание в поиске', [onHome('meta[name=description]', 'content'), onHome('meta[property="og:description"]', 'content')], {long: true, max: 250}),
    field('Главный заголовок — первая строка', [onHome('.hero h1 span:nth-child(1) em')]),
    field('Главный заголовок — вторая строка', [onHome('.hero h1 span:nth-child(2)')]),
    field('Главный заголовок — третья строка', [onHome('.hero h1 span:nth-child(3)')]),
    field('Текст первого экрана', [onHome('.hero p')], {long: true}),
    field('Текст жёлтой кнопки', [onHome('.hero-actions .btn')], {max: 50})
  ]],
  ...services.map(([key, title, path], index) => {
    const card = '#formats .grid article:nth-child(' + (index + 1) + ')';
    const page = (selector, attribute) => binding(path, selector, attribute);
    return [title, [
      field('Краткое описание на главной', [onHome(card + ' > p')], {long: true}),
      field('Цена от, ₽', [onHome(card + ' .price'), page('.service-price')], {price: key}),
      field('Заголовок страницы', [page('h1')]),
      field('Заголовок в поиске', [page('title')], {max: 100}),
      field('Описание в поиске', [page('meta[name=description]', 'content')], {long: true, max: 250}),
      field('Введение', [page('main > p:first-of-type')], {long: true}),
      ...[1, 2, 3].map(n => field('Что входит — пункт ' + n, [page('main > ul > li:nth-child(' + n + ')')], {long: true})),
      field('Что поможет оценить проект', [page('main > ul + h2 + p')], {long: true})
    ]];
  }),
  ['Услуги для действующего сайта', [
    ...['SEO-продвижение', 'Ведение сайта', 'Редизайн сайта', 'Генерация контента'].flatMap((title, index) => {
      const card = '#site-services .service-menu article:nth-child(' + (index + 1) + ')';
      return [
        field(title + ' · название', [
          onHome(card + ' h3'), onHome(card + ' [data-service]', 'data-service'),
          onHome('#brief select[name="format"] option:nth-child(' + (index + 5) + ')')
        ], {max: 100}),
        field(title + ' · описание', [onHome(card + ' > p')], {long: true}),
        field(title + ' · цена от, ₽', [onHome(card + ' .price')], {serviceRate: card + ' [data-rate]'})
      ];
    })
  ]],
  ['Контакты и форма', [
    field('Email для заявок', [
      onHome('footer a[href^="mailto:"]'), 
      onHome('#brief a[href^="mailto:"]', 'href'),
      ...services.map(service => binding(service[2], 'footer a[href^="mailto:"]'))
    ], {email: true, max: 180}),
    field('Текст над формой', [onHome('#brief > div > p:first-of-type')], {long: true})
  ]]
];

function decode(content) {
  return new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(atob(content), c => c.charCodeAt(0)));
}

function documents(source) {
  return Object.fromEntries(paths.map(path => [path, parser.parseFromString(source[path], 'text/html')]));
}

function readValue(docs, spec) {
  const {path, selector, attribute} = spec.bindings[0];
  const element = node(docs[path], selector);
  const value = attribute ? element.getAttribute(attribute) : element.textContent.trim();
  return spec.price || spec.serviceRate ? value.replace(/[^0-9]/g, '') : value;
}

function changePrice(doc, key, amount) {
  const script = Array.from(doc.scripts).find(item => item.textContent.includes('const plans = {'));
  const pattern = new RegExp('(^[ \\t]*' + key + ': \\[[^,]+, )\\d+(,)', 'm');
  if (!script || !pattern.test(script.textContent)) throw new Error('Не удалось найти цену в калькуляторе.');
  script.textContent = script.textContent.replace(pattern, (_, prefix, comma) => prefix + amount + comma);
  if (key === 'landing') {
    const intro = node(doc, '.hero p');
    const old = /Лендинг — от [\d\s\u00a0\u202f]+ ₽/;
    if (old.test(intro.textContent)) intro.textContent = intro.textContent.replace(old, 'Лендинг — от ' + rubles(amount) + ' ₽');
    for (const selector of ['meta[name=description]', 'meta[property="og:description"]']) {
      const element = node(doc, selector);
      element.content = element.content.replace(/Лендинг от [\d\s\u00a0\u202f]+ ₽/, 'Лендинг от ' + rubles(amount) + ' ₽');
    }
  }
}

function rubles(value) { return Number(value).toLocaleString('ru-RU'); }

function buildChanges(inputValues, editors, seoControls) {
  const docs = documents(snapshot.source);
  const changes = [];
  const modified = new Set();
  const prices = [];
  for (const {spec, value, group, before} of inputValues) {
    if (value === before) continue;
    if (spec.email && !/^[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+$/.test(value)) throw new Error('Проверьте адрес email.');
    if ((spec.price || spec.serviceRate) && !/^[1-9][0-9]{0,8}$/.test(value)) throw new Error('Введите цену целым числом.');
    changes.push({group, label: spec.label, before, value});
    for (const {path, selector, attribute} of spec.bindings) {
      const element = node(docs[path], selector);
      if (spec.email) {
        element.setAttribute('href', 'mailto:' + value);
        if (!attribute) element.textContent = value;
      } else if (attribute) element.setAttribute(attribute, value);
      else element.textContent = spec.price || spec.serviceRate ? 'от ' + rubles(value) + ' ₽' : value;
      modified.add(path);
    }
    if (spec.email) {
      const mainScript = Array.from(docs[home].scripts).find(item => item.textContent.includes('form.onsubmit'));
      if (!mainScript || !mainScript.textContent.includes(before)) throw new Error('Не удалось обновить запасной контакт в сообщении формы.');
      mainScript.textContent = mainScript.textContent.replace(before, () => value);
    }
    if (spec.price) prices.push({spec, value});
    if (spec.serviceRate) {
      const action = node(docs[home], spec.serviceRate);
      const old = action.getAttribute('data-rate');
      if (!old.includes(' / ')) throw new Error('В услуге не найден период оплаты.');
      action.setAttribute('data-rate', 'от ' + rubles(value) + ' ₽' + old.slice(old.indexOf(' / ')));
    }
  }
  for (const {spec, value} of prices) {
      changePrice(docs[home], spec.price, value);
      const page = docs[spec.bindings[1].path];
      const description = node(page, 'meta[name=description]');
      description.content = description.content.replace(/Стоимость от [\d\s\u00a0\u202f]+ ₽/, 'Стоимость от ' + rubles(value) + ' ₽');
  }
  const formats = Array.from(docs[home].querySelectorAll('#brief select[name="format"] option'), option => option.value.trim().toLowerCase());
  if (new Set(formats).size !== formats.length) throw new Error('Названия услуг в форме заявки должны различаться.');
  applySeo(docs, seoControls, seoNames, changes, modified);
  const collectionChanges = applyCollections(docs[home], editors, changes);
  if (collectionChanges.changed) modified.add(home);
  const files = Array.from(modified, path => ({
    path, mode: '100644', type: 'blob', content: '<!doctype html>\n' + docs[path].documentElement.outerHTML + '\n'
  }));
  if (seoControls.some(item => ['canonical', 'robots'].includes(item.key) && item.value.value.trim() !== item.before)) {
    files.push({path: 'sitemap.xml', content: sitemap(docs)});
  }
  return {changes, files, uploads: collectionChanges.uploads};
}

function render() {
  const docs = documents(snapshot.source);
  $('#sections').replaceChildren();
  $('#fields').replaceChildren();
  const inputs = [];
  groups.forEach(([group, specs], index) => {
    const section = document.createElement('section');
    section.id = 'section-' + index;
    const link = document.createElement('a');
    link.href = '#' + section.id;
    link.textContent = group;
    $('#sections').append(link);
    const heading = document.createElement('h2');
    heading.textContent = group;
    section.append(heading);
    specs.forEach(spec => {
      const wrapper = document.createElement('div');
      wrapper.className = 'field';
      const label = document.createElement('label');
      const input = document.createElement(spec.long ? 'textarea' : 'input');
      input.id = 'field-' + inputs.length;
      label.htmlFor = input.id;
      label.textContent = spec.label;
      input.required = true;
      input.maxLength = spec.max || 650;
      if (spec.price || spec.serviceRate) {
        input.inputMode = 'numeric';
        input.pattern = '[1-9][0-9]{0,8}';
      }
      if (spec.email) {
        input.type = 'email';
      }
      const before = readValue(docs, spec);
      input.value = before;
      wrapper.append(label, input);
      section.append(wrapper);
      inputs.push({input, spec, group, before});
    });
    $('#fields').append(section);
  });
  const seoControls = mountSeo(docs, seoNames, $('#fields'));
  const editors = mountCollections(docs[home], $('#sections'), $('#fields'));
  form.onsubmit = event => {
    event.preventDefault();
    try {
      const values = inputs.map(item => ({...item, value: item.input.value.trim()}));
      if (values.some(item => !item.value)) throw new Error('Заполните все поля, которые меняете.');
      pending = buildChanges(values, editors, seoControls);
      $('#status').textContent = pending.changes.length ? '' : 'Изменений пока нет.';
      if (!pending.changes.length) return;
      $('#diff').replaceChildren(...pending.changes.map(({group, label, before, value}) => {
        const row = document.createElement('p');
        const title = document.createElement('strong');
        const previous = document.createElement('del');
        const next = document.createElement('ins');
        title.textContent = group + ' · ' + label;
        previous.textContent = before;
        next.textContent = value;
        row.append(title, document.createElement('br'), previous, document.createElement('br'), next);
        return row;
      }));
      $('#publish-status').textContent = activeUser.publish ? '' : 'У вашей роли доступен предпросмотр. Для публикации обратитесь к владельцу.';
      publishForm.querySelector('button[type=submit]').disabled = !activeUser.publish;
      dialog.showModal();
    } catch (error) {
      $('#status').textContent = error.message;
    }
  };
  if (!activeUser.edit) {
    for (const control of form.querySelectorAll('input,textarea,select,button')) control.disabled = true;
  }
  updateView();
}

async function load() {
  const {head, files} = await accountRequest('content');
  snapshot = {head, source: Object.fromEntries(paths.map(path => [path, decode(files[path])]))};
  render();
  $('#status').textContent = '';
}

$('#back').onclick = () => dialog.close();

dialog.addEventListener('cancel', event => {
  if ($('#back').disabled) event.preventDefault();
});

publishForm.onsubmit = async event => {
  event.preventDefault();
  if (!activeUser.publish) return;
  const buttons = Array.from(publishForm.querySelectorAll('button'));
  buttons.forEach(button => { button.disabled = true; });
  $('#publish-status').textContent = 'Публикуем изменения…';
  let committed = false;
  try {
    await accountRequest('publish', {head:snapshot.head, files:pending.files, uploads:pending.uploads});
    committed = true;
    dialog.close();
    void loadRecentChanges();
    await load();
    $('#status').textContent = 'Правки сохранены в GitHub. GitHub Pages обновит сайт после сборки.';
  } catch (error) {
    if (committed) {
      $('#status').textContent = 'Правки сохранены. Перезагрузите редактор, чтобы увидеть актуальные данные.';
      form.hidden = true;
    } else {
      $('#publish-status').textContent = error.message;
    }
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
};

const cmsViews = {
  overview: ['Обзор', 'Управляйте контентом, пользователями и настройками сайта'],
  pages: ['Страницы', 'Редактируйте тексты, услуги и контакты'],
  seo: ['SEO', 'Настройки страниц и данные Яндекс Вебмастера'],
  'edit-projects': ['Кейсы', 'Управляйте проектами в портфолио'],
  'edit-reviews': ['Отзывы', 'Управляйте отзывами клиентов'],
  users: ['Пользователи', 'Управляйте пользователями и правами доступа'],
  settings: ['Настройки', 'Управляйте своим аккаунтом']
};
function updateView() {
  const fragment = location.hash.slice(1);
  const pageAnchor = /^section-[0-5]$/.test(fragment);
  let view = pageAnchor ? 'pages' : fragment;
  if (!Object.hasOwn(cmsViews, view) || (view === 'users' && activeUser?.role !== 'owner')) view = 'overview';
  const accountView = view === 'users' || view === 'settings';
  $('#cms-title').textContent = cmsViews[view][0];
  $('#cms-subtitle').textContent = cmsViews[view][1];
  $('#cms-overview').hidden = view !== 'overview';
  $('#account').hidden = !accountView;
  $('#webmaster-panel').hidden = view !== 'seo' || activeUser?.role !== 'owner';
  form.hidden = accountView || view === 'overview' || !snapshot || !$('#fields').children.length;
  $('#sections').hidden = view !== 'pages';
  for (const link of document.querySelectorAll('.cms-nav a')) {
    if (link.dataset.view === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const link of $('#sections').children) link.hidden = !link.hash.startsWith('#section-');
  for (const panel of $('#fields').children) {
    panel.hidden = view === 'pages' ? !panel.id.startsWith('section-') : panel.id !== view;
  }
  for (const details of $('#account').querySelectorAll('details')) {
    details.hidden = details.dataset.accountView !== view;
    details.open = !details.hidden;
  }
  if (pageAnchor) requestAnimationFrame(() => document.getElementById(fragment)?.scrollIntoView());
}
window.addEventListener('hashchange', updateView);
form.addEventListener('invalid', event => {
  const section = event.target.closest('#fields > section');
  if (section?.hidden) {
    history.replaceState(null, '', '#' + section.id);
    updateView();
  }
}, true);

function renderTraffic(points) {
  const ns = 'http://www.w3.org/2000/svg';
  function svg(tag, attributes) {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }
  const graph = svg('svg', {viewBox:'0 0 640 190', 'aria-hidden':'true'});
  const max = Math.max(1, ...points.map(point => point.visits));
  const coords = points.map((point, index) => [
    points.length === 1 ? 320 : 24 + index * 592 / (points.length - 1), 150 - 130 * point.visits / max
  ]);
  for (const y of [20, 85, 150]) {
    graph.append(svg('line', {x1:24, x2:616, y1:y, y2:y, class:'traffic-grid'}));
  }
  graph.append(svg('polygon', {class:'traffic-area', points:'24,150 ' + coords.join(' ') + ' 616,150'}));
  graph.append(svg('polyline', {class:'traffic-line', points:coords.join(' ')}));

  const rows = [];
  points.forEach(({date, visits}, index) => {
    const label = date.slice(8) + '.' + date.slice(5, 7);
    const [x,y] = coords[index];
    const dot = svg('circle', {cx:x, cy:y, r:points.length > 7 ? 3 : 5, class:'traffic-dot'});
    const title = svg('title', {});
    title.textContent = label + ' · ' + visits.toLocaleString('ru-RU') + ' виз.';
    dot.append(title);
    graph.append(dot);
    if (index === 0 || index === points.length - 1 || index === Math.floor(points.length / 2)) {
      const axis = svg('text', {x, y:178, 'text-anchor':index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'});
      axis.textContent = label;
      graph.append(axis);
    }
    const row = document.createElement('tr');
    row.insertCell().textContent = date.split('-').reverse().join('.');
    row.insertCell().textContent = visits.toLocaleString('ru-RU');
    rows.push(row);
  });
  $('#traffic-chart').replaceChildren(graph);
  $('#traffic-details tbody').replaceChildren(...rows);
  $('#traffic-details').hidden = false;
}

function mountTraffic() {
  const period = $('#traffic-period');
  const status = $('#traffic-status');
  const dates = $('#traffic-dates');
  const from = dates.elements.namedItem('from');
  const to = dates.elements.namedItem('to');
  const today = new Date();
  const localDate = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
  to.value = localDate(today);
  today.setDate(today.getDate() - 6);
  from.value = localDate(today);
  let request = 0;
  let previousPeriod;
  async function refresh() {
    const custom = period.value === 'custom';
    const query = new URLSearchParams(custom ? {from:from.value, to:to.value} : {days:period.value});
    const generation = ++request;
    $('#traffic-chart').replaceChildren();
    $('#traffic-details').hidden = true;
    status.textContent = 'Загружаем данные Метрики…';
    try {
      const report = await accountRequest('traffic?' + query);
      if (generation !== request) return;
      renderTraffic(report.points);
      const total = report.points.reduce((sum, point) => sum + point.visits, 0);
      status.textContent = 'Визиты за период · ' + total.toLocaleString('ru-RU') +
        (report.sampled ? ' (по выборке Метрики)' : '');
    } catch (error) {
      if (generation !== request) return;
      status.textContent = error.message || 'Не удалось получить статистику.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'secondary';
      retry.textContent = 'Повторить';
      retry.onclick = refresh;
      status.append(' ', retry);
    }
  }
  function show() {
    if ($('#cms-overview').hidden || period.value === previousPeriod) return;
    previousPeriod = period.value;
    dates.hidden = period.value !== 'custom';
    if (!dates.hidden) {
      ++request;
      $('#traffic-chart').replaceChildren();
      $('#traffic-details').hidden = true;
      status.textContent = 'Выберите даты и нажмите «Показать».';
      return;
    }
    refresh();
  }
  $('#traffic').hidden = false;
  dates.addEventListener('submit', event => { event.preventDefault(); refresh(); });
  period.addEventListener('change', show);
  window.addEventListener('hashchange', show);
  show();
}

async function loadRecentChanges() {
  const status = $('#recent-status');
  const list = $('#recent-changes');
  status.textContent = 'Загружаем историю публикаций…';
  try {
    const {changes} = await accountRequest('recent-changes');
    const format = new Intl.DateTimeFormat('ru-RU', {dateStyle:'medium', timeStyle:'short'});
    list.replaceChildren(...changes.map(change => {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = 'https://github.com/LenaSuper/sreda-web/commit/' + change.sha;
      link.textContent = change.title;
      link.target = '_blank';
      link.rel = 'noopener';
      const time = document.createElement('time');
      time.dateTime = change.date;
      time.textContent = format.format(new Date(change.date));
      row.append(link, time);
      return row;
    }));
    status.textContent = changes.length ? '' : 'История публикаций пока пуста.';
  } catch {
    status.textContent = 'Не удалось загрузить историю публикаций.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'secondary';
    retry.textContent = 'Повторить';
    retry.onclick = loadRecentChanges;
    status.append(' ', retry);
  }
}

async function start() {
  activeUser = await accountRequest('me');
  $('#profile-link').textContent = ({owner:'Владелец',editor:'Редактор',viewer:'Наблюдатель'})[activeUser.role] || activeUser.username;
  $('.cms-nav [data-view="users"]').hidden = activeUser.role !== 'owner';
  await mountAccount(activeUser);
  updateView();
  if (activeUser.role === 'owner') {
    mountTraffic();
    mountWebmaster();
  }
  void loadRecentChanges();
  await load();
}
start().catch(error => {
  $('#status').textContent = 'Не удалось загрузить редактор. ' + error.message;
});
