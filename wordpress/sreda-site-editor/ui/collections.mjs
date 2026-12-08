const archivedReviews = [
  {
    "archiveId": "original-1",
    "title": "Анна Морозова",
    "context": "Основатель РеЖим",
    "text": "Команда СРЕДЫ сделала не просто красивый сайт, а рабочий инструмент для привлечения клиентов."
  },
  {
    "archiveId": "original-2",
    "title": "Илья Кравцов",
    "context": "Директор СтройГрупп",
    "text": "Сайт получился современным, удобным и действительно приносит заявки. Рекомендую!"
  },
  {
    "archiveId": "original-3",
    "title": "Елена Соколова",
    "context": "Маркетолог ГудВуд",
    "text": "Учитывают все пожелания, предлагают сильные решения и всегда на связи. Работаем уже над вторым проектом."
  }
];

const collections = [
  {id: 'projects', title: 'Проекты', one: 'проект', fields: [
    ['title', 'Название проекта', 110, true],
    ['kind', 'Статус', 0, true, ['Дизайн-концепция', 'Запущенный проект']],
    ['text', 'Задача и решение', 700, true],
    ['url', 'Ссылка на проект (необязательно)', 300, false]
  ]},
  {id: 'reviews', title: 'Отзывы', one: 'отзыв', fields: [
    ['title', 'Имя клиента', 100, true],
    ['context', 'Компания или проект (необязательно)', 150, false],
    ['text', 'Текст отзыва', 900, true]
  ]}
];

function element(doc, tag, value) {
  const item = doc.createElement(tag);
  if (value) item.textContent = value;
  return item;
}

function read(doc, spec) {
  return Array.from(doc.querySelectorAll('#published-' + spec.id + ' .content-card'), card => {
    const values = Object.fromEntries(spec.fields.map(([key]) => {
      const field = card.querySelector('[data-content="' + key + '"]');
      return [key, key === 'url' ? field?.getAttribute('href') || '' : field?.textContent || ''];
    }));
    if (spec.id === 'reviews' && card.dataset.archiveId) values.archiveId = card.dataset.archiveId;
    if (spec.id === 'projects') values.image = card.querySelector('img')?.getAttribute('src') || '';
    return values;
  });
}

function link(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {}
  throw new Error('В ссылке проекта укажите полный адрес, начинающийся с https:// или http://.');
}

async function compress(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Выберите PNG, JPEG или WebP размером до 12 МБ.');
  }
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally { image.close(); }
}

function addRow(spec, mount, value = {}, legacy = false) {
  const row = element(document, 'fieldset');
  row.className = 'collection-row';
  row.append(element(document, 'legend', spec.id === 'projects' ? 'Карточка проекта' : 'Карточка отзыва'));
  const inputs = {};
  for (const [key, caption, max, required, choices] of spec.fields) {
    const label = element(document, 'label', caption);
    const input = element(document, choices ? 'select' : key === 'text' ? 'textarea' : 'input');
    if (choices) {
      const options = value[key] && !choices.includes(value[key]) ? [...choices, value[key]] : choices;
      for (const choice of options) input.append(element(document, 'option', choice));
    } else {
      input.maxLength = max;
      if (key === 'url') input.type = 'url';
    }
    input.required = required;
    if (value[key] !== undefined) input.value = value[key];
    label.append(input);
    row.append(label);
    inputs[key] = input;
  }
  let image = value.image || '';
  let upload = null;
  let loading = false;
  let selection = 0;
  if (spec.id === 'projects') {
    const label = element(document, 'label', 'Скриншот проекта (необязательно)');
    const file = element(document, 'input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp';
    const preview = element(document, 'img');
    preview.className = 'collection-preview';
    preview.alt = 'Предпросмотр скриншота';
    const removeImage = element(document, 'button', 'Убрать скриншот');
    removeImage.type = 'button';
    removeImage.className = 'secondary';
    function showImage() {
      const src = upload?.data || image;
      preview.hidden = !src;
      removeImage.hidden = !src || legacy;
      if (src) preview.src = upload ? src : new URL(src, 'https://sreda-web.ru/').href;
      else preview.removeAttribute('src');
    }
    const status = element(document, 'p');
    status.setAttribute('role', 'status');
    file.onchange = async () => {
      if (!file.files.length) return;
      const current = ++selection;
      const selected = file.files[0];
      loading = true;
      status.textContent = 'Готовим скриншот…';
      try {
        const data = await compress(selected);
        if (current !== selection) return;
        upload = {data, path: 'assets/portfolio/' + crypto.randomUUID() + '.jpg'};
        status.textContent = 'Скриншот готов.';
        showImage();
      } catch (error) {
        if (current === selection) status.textContent = error.message || 'Не удалось прочитать изображение.';
      } finally {
        if (current === selection) {
          loading = false;
          file.value = '';
        }
      }
    };
    removeImage.onclick = () => {
      selection++;
      loading = false;
      upload = null;
      image = '';
      file.value = '';
      status.textContent = '';
      showImage();
    };
    label.append(file);
    row.append(label, preview, removeImage, status);
    showImage();
  }
  const remove = element(document, 'button', 'Удалить ' + spec.one);
  remove.type = 'button';
  remove.className = 'secondary';
  remove.onclick = () => row.remove();
  if (!legacy) row.append(remove);
  mount.append(row);
  return {row, get() {
    if (loading) throw new Error('Дождитесь загрузки скриншота.');
    const values = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value.trim()]));
    for (const [key, caption, , required] of spec.fields) {
      if (required && !values[key]) throw new Error('Заполните поле «' + caption + '».');
    }
    if (spec.id === 'projects') {
      if (Object.hasOwn(values, 'url')) values.url = link(values.url);
      values.image = upload ? '/' + upload.path : image;
    }
    if (value.archiveId) values.archiveId = value.archiveId;
    return {values, upload};
  }};
}

export function mountCollections(doc, nav, container) {
  return collections.map(spec => {
    const id = 'edit-' + spec.id;
    const jump = element(document, 'a', spec.title);
    jump.href = '#' + id;
    nav.append(jump);
    const section = element(document, 'section');
    section.id = id;
    section.append(element(document, 'h2', spec.title), element(document, 'p',
      spec.id === 'projects'
        ? 'Новые карточки появятся под существующим портфолио.'
        : 'Добавляйте отзывы клиентов, которые разрешили публикацию. Первый отзыв откроет раздел на главной.'));
    const mount = element(document, 'div');
    const existing = spec.id === 'projects'
      ? Array.from(doc.querySelectorAll('#portfolio .mosaic .case'), card => ({
          title: card.querySelector('h3')?.textContent || '',
          kind: card.querySelector('.project-status')?.textContent || '',
          text: card.querySelector('p:last-child')?.textContent || '',
          url: '', image: card.querySelector('img')?.getAttribute('src') || ''
        }))
      : [];
    const legacyMount = element(document, 'div');
    if (existing.length) {
      section.append(element(document, 'h3', 'Проекты в карусели'), legacyMount,
        element(document, 'h3', 'Дополнительные проекты'));
    }
    const legacySpec = {...spec, fields: spec.fields.filter(([key]) => key !== 'url')};
    const legacyRows = existing.map(value => addRow(legacySpec, legacyMount, value, true));
    const before = read(doc, spec);
    let rows = before.map(value => addRow(spec, mount, value));
    const add = element(document, 'button', 'Добавить ' + spec.one);
    add.type = 'button';
    add.className = 'secondary';
    add.onclick = () => {
      rows = rows.filter(item => item.row.isConnected);
      const next = addRow(spec, mount);
      rows.push(next);
      next.row.querySelector('input').focus();
    };
    section.append(mount, add);
    if (spec.id === 'reviews') {
      const archive = element(document, 'details');
      archive.append(element(document, 'summary', 'Отзывы из старой версии сайта'),
        element(document, 'p', 'Эти отзывы сняты с сайта. Если клиент разрешил публикацию, перенесите отзыв в редактор и проверьте текст.'));
      for (const archived of archivedReviews) {
        if (before.some(item => item.archiveId === archived.archiveId ||
          (item.title === archived.title && item.text === archived.text))) continue;
        const card = element(document, 'div');
        card.className = 'collection-row';
        card.append(element(document, 'strong', archived.title), element(document, 'p', archived.context),
          element(document, 'blockquote', archived.text));
        const restore = element(document, 'button', 'Перенести в редактор');
        restore.type = 'button';
        restore.className = 'secondary';
        restore.onclick = () => {
          if (rows.some(item => item.row.isConnected && item.archiveId === archived.archiveId)) return;
          const next = addRow(spec, mount, archived);
          next.archiveId = archived.archiveId;
          rows.push(next);
          next.row.querySelector('input').focus();
        };
        card.append(restore);
        archive.append(card);
      }
      if (archive.childElementCount > 2) section.append(archive);
    }
    container.append(section);
    return {spec, before, existing, readLegacy:() => legacyRows.map(item=>item.get()), read: () => rows.filter(item => item.row.isConnected).map(item => item.get())};
  });
}

function appendContent(card, doc, tag, key, value) {
  if (!value) return;
  const item = element(doc, tag, value);
  item.dataset.content = key;
  card.append(item);
}

function render(doc, spec, records) {
  doc.getElementById('published-' + spec.id)?.remove();
  if (!records.length) return;
  const projects = spec.id === 'projects';
  const area = element(doc, projects ? 'div' : 'section');
  area.id = 'published-' + spec.id;
  area.className = projects ? 'content-grid' : 'section';
  const grid = projects ? area : element(doc, 'div');
  if (!projects) {
    grid.className = 'content-grid';
    area.append(element(doc, 'h2', 'Отзывы клиентов'), grid);
  }
  for (const value of records) {
    const card = element(doc, 'article');
    card.className = 'content-card';
    if (!projects && value.archiveId) card.dataset.archiveId = value.archiveId;
    if (projects && value.image) {
      const img = element(doc, 'img');
      img.src = value.image;
      img.alt = 'Скриншот проекта «' + value.title + '»';
      img.loading = 'lazy';
      card.append(img);
    }
    appendContent(card, doc, 'h3', 'title', value.title);
    appendContent(card, doc, 'p', 'kind', value.kind);
    appendContent(card, doc, 'p', 'context', value.context);
    appendContent(card, doc, projects ? 'p' : 'blockquote', 'text', value.text);
    if (projects && value.url) {
      const url = element(doc, 'a', 'Открыть проект ↗');
      url.href = link(value.url);
      url.dataset.content = 'url';
      card.append(url);
    }
    grid.append(card);
  }
  if (projects) {
    const portfolio = doc.getElementById('portfolio');
    if (!portfolio) throw new Error('На главной не найден раздел портфолио.');
    portfolio.append(area);
  } else {
    const faq = doc.getElementById('faq');
    if (!faq) throw new Error('На главной не найдено место для отзывов.');
    faq.before(area);
  }
}

function summary(values) {
  return values.map(item => [item.title, item.kind, item.context, item.text, item.url, item.image ? 'Скриншот: ' + item.image.split('/').pop() : ''].filter(Boolean).join(' · ')).join('\n') || 'Нет карточек';
}

export function applyCollections(doc, editors, changes) {
  const uploads = [];
  let changed = false;
  for (const {spec, before, read, existing, readLegacy} of editors) {
    if (existing.length) {
      const records = readLegacy();
      const cards = Array.from(doc.querySelectorAll('#portfolio .mosaic .case'));
      records.forEach(({values, upload}, index) => {
        const old = existing[index];
        const fields = ['title', 'kind', 'text', 'image'];
        if (!fields.some(key => old[key] !== values[key])) return;
        changed = true;
        const card = cards[index];
        card.querySelector('h3').textContent = values.title;
        card.querySelector('.project-status').textContent = values.kind;
        card.querySelector('p:last-child').textContent = values.text;
        if (upload) {
          card.querySelector('img').setAttribute('src', values.image);
          uploads.push(upload);
        }
        changes.push({group: spec.title, label: old.title, before: summary([{...old,image:''}]),
          value: summary([{...values,image:''}]) + (upload ? ' · Новый скриншот' : '')});
      });
    }
    const result = read();
    const after = result.map(item => item.values);
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    changed = true;
    render(doc, spec, after);
    for (const {upload} of result) if (upload) uploads.push(upload);
    changes.push({group: spec.title, label: 'Карточки', before: summary(before), value: summary(after)});
  }
  return {changed, uploads};
}
