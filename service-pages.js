// Карусель проектов. Публичный адаптер принимает только опубликованные CMS-проекты;
 // при отсутствии источника или подходящих тегов показывается честное пустое состояние.
(() => {
  const section = document.querySelector('.works');
  const grid = section.querySelector('.work-grid');
  const controls = section.querySelector('.controls');
  const counter = controls.querySelector('.work-counter');
  const [prev,next] = controls.querySelectorAll('button');
  const empty = section.querySelector('.work-empty');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let projects = [], cursor = 0, busy = false, queued = 0, timer = null;
  let cards = new Map();
  function tagText(tag) {
    return typeof tag === 'string' ? tag.trim() : String(tag?.name ?? tag?.label ?? tag?.title ?? '').trim();
  }
  const allowedTags = new Set({
    landing: ['лендинг'],
    company: ['многостраничный сайт','сайт компании'],
    shop: ['интернет-магазин']
  }[section.dataset.service] || []);
  const matchesTag = tag => allowedTags.has(tagText(tag).toLocaleLowerCase("ru-RU").replace(/[–—−]/g,"-"));
  function isService(project) {
    return !project?.preview && Array.isArray(project?.tags) && project.tags.some(matchesTag);
  }
  const wrap = (i,n) => ((i % n) + n) % n;
  function makeCard(project, logical) {
    const card = document.createElement('article');
    card.className = 'work-card' + (project.preview ? ' placeholder' : '');
    card.dataset.logical = String(logical);
    const tags = document.createElement('div');
    tags.className = 'work-tags';
    project.tags.map(tagText).filter(Boolean).sort((a,b)=>Number(matchesTag(b))-Number(matchesTag(a))).forEach(tag => {
      const pill = document.createElement('span');
      pill.className = 'work-tag';
      pill.textContent = tag;
      tags.append(pill);
    });
    card.append(tags);
    const src = project.image || project.cover || project.imageUrl;
    if (!project.preview && typeof src === 'string' && src) {
      // Только безопасные относительные пути и HTTPS-адреса изображений.
      try {
        const url = new URL(src, 'https://sreda-web.ru/');
        if (url.protocol === 'https:') {
          const image = document.createElement('img');
          image.alt = '';
          image.src = url.href;
          image.decoding = 'async';
          card.append(image);
        }
      } catch {}
    }
    if (project.preview || !card.querySelector('img')) {
      card.classList.add('placeholder');
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns,'svg');
      svg.setAttribute('class','placeholder-icon');
      svg.setAttribute('viewBox','0 0 64 64');
      svg.setAttribute('aria-hidden','true');
      svg.setAttribute('fill','none');
      svg.setAttribute('stroke','currentColor');
      svg.setAttribute('stroke-width','6');
      svg.setAttribute('stroke-linecap','round');
      svg.setAttribute('stroke-linejoin','round');
      const frame = document.createElementNS(ns,'rect');
      frame.setAttribute('x','5');frame.setAttribute('y','5');
      frame.setAttribute('width','54');frame.setAttribute('height','54');frame.setAttribute('rx','4');
      const mountain = document.createElementNS(ns,'path');
      mountain.setAttribute('d','M7 47l16-16 11 11 10-10 14 14');
      const sun = document.createElementNS(ns,'circle');
      sun.setAttribute('cx','43');sun.setAttribute('cy','21');sun.setAttribute('r','3');
      svg.append(frame,mountain,sun);
      card.append(svg);
    }
    if (!project.preview && (project.title || project.name || project.description)) {
      const info = document.createElement('div');
      info.className = 'work-info';
      const title = document.createElement('h3');
      title.textContent = String(project.title || project.name || '');
      const description = document.createElement('p');
      description.textContent = String(project.description || '');
      if (title.textContent) info.append(title);
      if (description.textContent) info.append(description);
      card.append(info);
    }
    card.setAttribute('role','group');
    card.setAttribute('aria-roledescription','слайд');
    card.setAttribute('aria-label',project.preview ? 'Место для кейса: '+project.tags.map(tagText).join(', ') : String(project.title || project.name || project.tags.map(tagText).join(', ')));
    return card;
  }
  function needed(centre) {
    if (projects.length < 3) return projects.map((_,i)=>i);
    return [centre-2,centre-1,centre,centre+1,centre+2];
  }
  function place(card, logical, centre) {
    const slot = logical - centre;
    card.style.setProperty('--slot',slot);
    card.classList.toggle('active',slot === 0);
    card.classList.toggle('neighbor',Math.abs(slot) === 1);
    // Вне активной карточки копии недоступны для клавиатуры и скринридера.
    card.setAttribute('aria-hidden',String(slot !== 0));
    card.inert = slot !== 0;
  }
  function ensure(centre, initialCentre) {
    needed(centre).forEach(logical => {
      if (!cards.has(logical)) {
        const card = makeCard(projects[wrap(logical,projects.length)],logical);
        place(card,logical,initialCentre);
        cards.set(logical,card);
        grid.append(card);
      }
    });
  }
  function updateControls() {
    const count = projects.length;
    counter.textContent = count ? (wrap(cursor,count)+1)+' / '+count : '0 / 0';
    controls.hidden = count < 2;
    prev.disabled = count < 2 || (count === 2 && cursor === 0);
    next.disabled = count < 2 || (count === 2 && cursor === 1);
  }
  function finish() {
    clearTimeout(timer);
    const keep = new Set(needed(cursor));
    for (const [logical,card] of cards) {
      if (!keep.has(logical)) { card.remove();cards.delete(logical); }
    }
    busy=false;
    if (queued) {
      const dir = queued;
      queued=0;
      move(dir);
    }
  }
  function move(direction) {
    if (projects.length < 2) return;
    if (busy) { queued=direction;return; }
    const nextCursor = cursor + direction;
    if (projects.length === 2 && (nextCursor < 0 || nextCursor > 1)) return;
    busy=true;
    ensure(nextCursor,cursor);
    // Зафиксировать стартовые координаты нового слайда до запуска transition.
    void grid.offsetWidth;
    cursor=nextCursor;
    for (const [logical,card] of cards) place(card,logical,cursor);
    updateControls();
    if (reduced.matches) finish();
    else timer=setTimeout(finish,650);
  }
  function setProjects(allProjects) {
    clearTimeout(timer);
    busy=false;queued=0;cursor=0;
    projects=Array.isArray(allProjects) ? allProjects.filter(isService) : [];
    grid.replaceChildren();
    cards=new Map();
    grid.hidden=projects.length===0;
    empty.hidden=projects.length>0;
    if (projects.length) ensure(0,0);
    updateControls();
  }
  prev.addEventListener('click',()=>move(-1));
  next.addEventListener('click',()=>move(1));
  controls.addEventListener('keydown',event=>{
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();move(event.key==='ArrowLeft'?-1:1);
    }
  });
  // Публичный адаптер. При публикации нужно передавать полученный из CMS список.
  window.SredaServicePortfolio={setProjects};
  setProjects([]);
})();

// Реальная доставка в существующий обработчик заявок СРЕДА.
const leadForm = document.querySelector('#brief form');
leadForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const button=leadForm.querySelector('button[type=submit]');
  if(button.disabled || !leadForm.reportValidity())return;
  const status=leadForm.querySelector('[role=status]');
  const data=Object.fromEntries(new FormData(leadForm));
  data.task=data.task.trim() || "Уточнить задачу при ответе";
  data.estimate='';
  button.disabled=true;
  status.textContent='Отправляем заявку…';
  try {
    const response=await fetch('https://sreda-leads.lenasuper9.workers.dev/',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
    });
    if(response.status!==204)throw Error('delivery');
    status.textContent='Заявка отправлена! Мы свяжемся с вами по указанному контакту.';
    leadForm.reset();
    if(typeof window.ym==='function')window.ym(114335816,'reachGoal','lead_success');
  } catch {
    status.textContent='Не удалось подтвердить доставку. Попробуйте позже. Введённые данные сохранены. Можно также написать на hello@sreda-web.ru.';
  } finally {button.disabled=false;}
});
const bar=document.querySelector('.reading');
function updateProgress(){const length=document.documentElement.scrollHeight-innerHeight;bar.style.transform='scaleX('+(length>0?Math.max(0,Math.min(1,scrollY/length)):0)+')'}
addEventListener('scroll',updateProgress,{passive:true});addEventListener('resize',updateProgress);updateProgress();
// Настройки cookies и согласие на аналитику обслуживает существующий site-consent.js.
// Тот же одноразовый scroll-reveal, что на главной странице: используется
// .arrive и оригинальная @keyframes soft-arrival из общего sreda.css.
if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('arrive');
        reveal.unobserve(entry.target);
      }
    }
  });
  document.querySelectorAll('.landing .facts .fact,.landing .trait,.landing .other-formats>div,.landing h2,.landing .included-visual img,.landing .scope-list li,.landing .work-grid,.landing .landing-faq details,.landing .brief form').forEach(item => reveal.observe(item));
}
