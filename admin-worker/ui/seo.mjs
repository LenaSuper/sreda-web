import {accountRequest} from './account.mjs';

const origin = 'https://sreda-web.ru';
const fields = [
  ['title', 'SEO Title', doc => doc.title, 100],
  ['description', 'Meta Description', doc => meta(doc, 'name', 'description'), 250],
  ['canonical', 'Canonical', doc => doc.head.querySelector('link[rel=canonical]')?.getAttribute('href') || '', 240],
  ['robots', 'Индексация', doc => /\bnoindex\b/i.test(meta(doc, 'name', 'robots')) ? 'noindex' : 'index'],
  ['og:title', 'Open Graph · заголовок', doc => meta(doc, 'property', 'og:title'), 100],
  ['og:description', 'Open Graph · описание', doc => meta(doc, 'property', 'og:description'), 250],
  ['og:image', 'Open Graph · URL изображения', doc => meta(doc, 'property', 'og:image'), 300]
];

function meta(doc, attr, key) {
  return doc.head.querySelector('meta[' + attr + '="' + key + '"]')?.content || '';
}
function setMeta(doc, attr, key, value) {
  const tags = [...doc.head.querySelectorAll('meta[' + attr + '="' + key + '"]')];
  let tag = tags.shift();
  tags.forEach(extra => extra.remove());
  if (!value) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = doc.createElement('meta');
    tag.setAttribute(attr, key);
    doc.head.append(tag);
  }
  tag.content = value;
}
function control(label, input, parent) {
  const wrapper = document.createElement('label');
  wrapper.className = 'field';
  wrapper.append(label, input);
  parent.append(wrapper);
}
function rowText(doc, selector) {
  return doc.querySelector(selector)?.textContent.trim() || '';
}

export function mountSeo(docs, names, container) {
  const panel = document.createElement('section');
  panel.id = 'seo';
  const all = [];
  for (const [path, doc] of Object.entries(docs)) {
    const section = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = names[path];
    section.append(legend);
    const snippet = document.createElement('p');
    snippet.className = 'secondary';
    const inputs = new Map();
    const h1 = path === 'index.html'
      ? ['.hero h1 span:nth-child(1) em', '.hero h1 span:nth-child(2)', '.hero h1 span:nth-child(3)']
      : ['h1'];
    const specs = [...fields, ...h1.map((selector, index) => [
      selector, h1.length === 1 ? 'H1' : 'H1 · строка ' + (index + 1), d => rowText(d, selector), 160
    ])];
    [...doc.querySelectorAll('img')].forEach((img, index) => {
      if (img.closest('[data-project-id], #portfolio')) return;
      specs.push(['img:' + index, 'Alt изображения ' + (index + 1), () => img.getAttribute('alt') || '', 250]);
    });
    for (const [key, label, read, max] of specs) {
      const input = document.createElement(key === 'robots' ? 'select' : 'input');
      if (key === 'robots') {
        input.append(new Option('Разрешена', 'index'), new Option('Запрещена', 'noindex'));
      } else input.maxLength = max;
      input.value = read(doc);
      control(label, input, section);
      inputs.set(key, input);
      all.push({path, key, label, value: input, before: input.value});
    }
    const preview = () => {
      snippet.textContent = [inputs.get('title').value, inputs.get('canonical').value, inputs.get('description').value].join(' · ');
    };
    section.addEventListener('input', preview);
    preview();
    section.append(snippet);
    panel.append(section);
  }
  const audit = document.createElement('p');
  const issues = [];
  for (const [key, label] of [['title', 'Title'], ['description', 'Description']]) {
    const seen = new Map();
    for (const item of all.filter(entry => entry.key === key)) {
      const normalized = item.before.trim().toLowerCase();
      if (!normalized) issues.push(names[item.path] + ' — пустой ' + label);
      else if (seen.has(normalized)) issues.push(names[item.path] + ' и ' + seen.get(normalized) + ' — одинаковый ' + label);
      else seen.set(normalized, names[item.path]);
    }
  }
  audit.textContent = issues.length ? issues.join('. ') : 'У загруженных страниц заполнены и различаются Title и Description.';
  panel.prepend(audit);
  container.append(panel);
  return all;
}

export function applySeo(docs, controls, names, changes, modified) {
  for (const item of controls) {
    const value = item.value.value.trim();
    if (value === item.before) continue;
    const {path, key} = item;
    const doc = docs[path];
    if (['title', 'description', 'canonical'].includes(key) || key === 'h1' || key.startsWith('.hero')) {
      if (!value) throw new Error('Заполните поле «' + item.label + '».');
    }
    if (key === 'title') doc.title = value;
    else if (key === 'description') setMeta(doc, 'name', key, value);
    else if (key === 'robots') {
      const directives = meta(doc, 'name', 'robots').split(',').map(part => part.trim())
        .filter(part => part && !/^(?:noindex|index)$/i.test(part));
      if (value === 'noindex') directives.unshift('noindex');
      setMeta(doc, 'name', 'robots', directives.join(', '));
    } else if (key === 'canonical') {
      const allowed = Object.keys(docs).map(file => origin + '/' + file.replace(/index\.html$/, ''));
      if (!allowed.includes(value)) throw new Error('Canonical должен вести на одну из опубликованных страниц СРЕДА.');
      const link = doc.head.querySelector('link[rel=canonical]') || doc.createElement('link');
      link.rel = 'canonical';
      link.href = value;
      doc.head.append(link);
      setMeta(doc, 'property', 'og:url', value);
    } else if (key.startsWith('og:')) {
      if (key === 'og:image' && value) {
        let url;
        try { url = new URL(value); } catch { throw new Error('Укажите полный HTTPS-адрес изображения.'); }
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Укажите полный HTTPS-адрес изображения.');
      }
      setMeta(doc, 'property', key, value);
    } else if (key.startsWith('img:')) {
      doc.querySelectorAll('img')[Number(key.slice(4))].alt = value;
    } else doc.querySelector(key).textContent = value;
    changes.push({group: names[path], label: item.label, before: item.before, value});
    modified.add(path);
  }

  for (const path of modified) {
    const doc = docs[path];
    const script = [...doc.head.querySelectorAll('script[type="application/ld+json"]')].find(item => {
      try { return JSON.parse(item.textContent)['@type'] === 'Service'; } catch { return false; }
    });
    if (!script) continue;
    const service = JSON.parse(script.textContent);
    Object.assign(service, {
      name: rowText(doc, 'h1'),
      description: meta(doc, 'name', 'description'),
      url: doc.head.querySelector('link[rel=canonical]').href
    });
    script.textContent = JSON.stringify(service, null, 2).replaceAll('<', '\\u003c');
  }
}

export function sitemap(docs) {
  const locations = Object.entries(docs).flatMap(([path, doc]) => {
    const url = origin + '/' + path.replace(/index\.html$/, '');
    const canonical = doc.head.querySelector('link[rel=canonical]')?.getAttribute('href');
    return canonical === url && !/\bnoindex\b/i.test(meta(doc, 'name', 'robots')) ? [url] : [];
  });
  if (!locations.length) throw new Error('Оставьте хотя бы одну индексируемую каноническую страницу.');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    locations.map(url => '  <url><loc>' + url + '</loc></url>').join('\n') + '\n</urlset>\n';
}

export function mountWebmaster() {
  const form = document.querySelector('#webmaster-period');
  const status = document.querySelector('#webmaster-status');
  const results = document.querySelector('#webmaster-results');
  const display = new Intl.NumberFormat('ru', {maximumFractionDigits: 2});
  const dates = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Moscow'});
  form.elements.to.value = dates.format(new Date(Date.now() - 86400000));
  form.elements.from.value = dates.format(new Date(Date.now() - 7 * 86400000));
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    results.replaceChildren();
    status.textContent = 'Загружаем данные…';
    try {
      const query = new URLSearchParams(new FormData(form));
      const data = await accountRequest('webmaster?' + query);
      const descriptions = {
        not_connected: 'Яндекс Вебмастер не подключён. Добавьте токен в секреты Worker.',
        invalid_period: 'Выберите период от 1 до 90 дней.',
        unavailable: 'Данных Вебмастера пока нет.',
        connected: 'Источник — Яндекс Вебмастер. Индексация показана на текущий момент.'
      };
      status.textContent = [descriptions[data.status], ...new Set(data.issues || [])].filter(Boolean).join(' ');
      if (data.status !== 'connected') return;
      const values = {
        'Страниц в поиске': data.index?.searchable,
        'Исключённых страниц': data.index?.excluded,
        'Показы': data.analytics?.impressions,
        'Клики': data.analytics?.clicks,
        'CTR, %': data.analytics?.ctr == null ? null : data.analytics.ctr * 100,
        'Средняя позиция показа': data.analytics?.position
      };
      for (const [label, value] of Object.entries(values)) {
        const name = document.createElement('dt');
        const number = document.createElement('dd');
        name.textContent = label;
        number.textContent = value == null ? 'Нет данных' : display.format(value);
        results.append(name, number);
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
  form.requestSubmit();
}
