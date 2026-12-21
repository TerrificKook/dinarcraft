function normalizeDinarSearch(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/(^|[^a-zа-я0-9])[aа][\s‐‑–-]*([56])(?=$|[^a-zа-я0-9])/g, '$1а$2')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .trim();
}

// The same query vocabulary is used by the global search and both directories.
function dinarSearchTerms(value) {
  var text = normalizeDinarSearch(value);
  // Keep standalone model numbers and dimensions. Ignore a batch size beside a product name.
  if (/(бир|брел|ремн|ремень|хляст|шильд|ежеднев|ручк|капхол|очеч|стяж|блокнот|кошел|чехол|держател|переноск)/.test(text)) {
    text = text.replace(/(^| )\d{1,6} *(?:шт(?:ук[аи]?)?|экз)(?= |$)/g, ' ')
      .replace(/(^| )[1-9]\d{2,5}(?= |$)/g, ' ');
  }
  return text.split(' ').filter(function(word){
    return word && !/^(?:в|на|для|с|по|из|и|к|от|арт|артикул)$/.test(word);
  });
}

function dinarSearchWord(word) {
  if (/^брел(ок|к|оч)/.test(word)) return 'брелок';
  if (/^шильд/.test(word)) return 'шильд';
  if (/^стакан/.test(word)) return 'стакан';
  if (/^чемодан/.test(word)) return 'чемодан';
  if (/^(бирк|бирок|бироч)/.test(word)) return 'бирк';
  if (/^(сумк|сумоч|сумок)/.test(word)) return 'сумк';
  if (/^(цен|стоимост|дорог|дороже)/.test(word)) return 'стоимост';
  if (/^тиснен/.test(word)) return 'тиснен';
  if (/^логотип/.test(word)) return 'логотип';
  if (/^ежедневник/.test(word)) return 'ежедневник';
  if (/^очечник/.test(word)) return 'очечник';
  if (/^капхолдер/.test(word)) return 'капхолдер';
  if (/^рем(ень|н)/.test(word)) return 'ремн';
  if (/^руч(к|ек)/.test(word)) return 'ручк';
  if (/^кожан/.test(word)) return 'кожан';
  return word;
}

function productSearchText(sku, text) {
  const aliases = {
    '081':'бирка бирки хлястик шильд бирки для сумок одежда упаковка натуральная кожа кожаные логотип тиснение брендирование люверс шнурок',
    '073':'капхолдер для стакана',
    '071':'плед переноска ремень стяжка',
    '078':'плед стяжка ремень',
    '063':'термос напитки чехол',
    '082':'держатель бейджа бейдж ID-холдер карта доступа',
    '083':'бирка для багажа бирка на чемодан багажная бирка адресник для чемодана',
    '084':'держатель для пропуска на шнурке карта доступа лента на шею',
    '086':'доступ метка ключ'
  };
  return normalizeDinarSearch([sku, text, aliases[sku], /багажн.*ремень/.test(text) ? 'чемодан багаж' : ''].join(' '));
}

function productMatches(sku, text, terms) {
  if (sku === '083' && terms.some(w => dinarSearchWord(w) === 'ручк')) return false;
  return dinarSearchMatches(text, terms);
}

function dinarSearchMatches(text, terms) {
  var words = normalizeDinarSearch(text).split(' ').map(dinarSearchWord);
  return terms.every(function(term){
    var normalized = dinarSearchWord(term);
    return words.some(function(word){ return word.indexOf(normalized) !== -1; });
  });
}

// Share the public search index between consumers on the same page. Retry after a failure.
var dinarIndexRequest;
function loadDinarSearchIndex() {
  if (!dinarIndexRequest) {
    dinarIndexRequest = fetch('/assets/search-index.json', {credentials:'same-origin'})
      .then(function(response){
        if (!response.ok) throw new Error('Search index request failed');
        return response.json();
      }).then(function(data){
        if (!Array.isArray(data)) throw new Error('Invalid search index');
        return data;
      }).catch(function(error){ dinarIndexRequest = null; throw error; });
  }
  return dinarIndexRequest;
}

(function(){
  var nav = document.querySelector('.nav');
  if (!nav || nav.querySelector('.nav-toggle')) return;

  var links = [
    ['Каталог', '/catalog/'],
    ['Главная', '/'],
    ['Услуги', '/services/'],
    ['Сотрудничество', '/cooperation/'],
    ['Статьи', '/articles/'],
    ['Отзывы', '/reviews/'],
    ['Контакты', '/#contacts'],
    ['Telegram', 'https://t.me/mrdinar'],
    ['MAX', 'https://max.ru/u/f9LHodD0cOKdKxpZWRTf6opqWFE4_FBbFln83YGEvx6yfmukrq7u5bdn0Wg'],
    ['+7 (995) 881-50-95', 'tel:+79958815095'],
    ['Email', 'mailto:b2b@dinarcraft.ru']
  ];
  var panelId = 'mobile-nav-panel';
  var button = document.createElement('button');
  var panel = document.createElement('div');
  var openLabel = 'Открыть меню';
  var closeLabel = 'Закрыть меню';
  var menuTimer;
  var nextFrame = window.requestAnimationFrame || function(callback){
    return window.setTimeout(callback, 0);
  };

  button.className = 'nav-toggle';
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', openLabel);
  button.setAttribute('aria-controls', panelId);
  button.innerHTML = '<span></span><span></span><span></span>';

  panel.className = 'nav-mobile-panel';
  panel.id = panelId;
  panel.hidden = true;
  panel.innerHTML = '<ul>' + links.map(function(item){
    var external = item[1].indexOf('http') === 0 ? ' target="_blank" rel="noopener"' : '';
    return '<li><a href="' + item[1] + '"' + external + '>' + item[0] + '</a></li>';
  }).join('') + '</ul>';

  function getMenuDelay(){
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 0;
    return 220;
  }

  function openMenu(){
    window.clearTimeout(menuTimer);
    panel.hidden = false;
    panel.inert = false;
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-label', closeLabel);
    nextFrame(function(){
      panel.classList.add('is-open');
    });
  }

  function closeMenu(){
    window.clearTimeout(menuTimer);
    panel.classList.remove('is-open');
    panel.inert = true;
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', openLabel);
    menuTimer = window.setTimeout(function(){
      if (!panel.classList.contains('is-open')) panel.hidden = true;
    }, getMenuDelay());
  }

  nav.addEventListener('focusout', function(e){
    if (!panel.hidden && e.relatedTarget && !nav.contains(e.relatedTarget)) closeMenu();
  });
  function toggleMenu(){
    if (panel.hidden || !panel.classList.contains('is-open')) {
      openMenu();
      return;
    }
    closeMenu();
  }

  button.addEventListener('click', function(event){
    event.stopPropagation();
    toggleMenu();
  });
  panel.addEventListener('click', function(event){
    if (event.target.tagName === 'A') closeMenu();
  });
  document.addEventListener('click', function(event){
    if (!panel.hidden && !nav.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', function(event){
    if (event.key === 'Escape' && !panel.hidden) { closeMenu(); button.focus(); }
  });

  var catalogLink = nav.querySelector('.nav-links a[href="/catalog/"]');
  if (catalogLink) {
    var shortcut = document.createElement('a');
    shortcut.className = 'nav-catalog-shortcut';
    shortcut.href = catalogLink.href;
    shortcut.textContent = 'Каталог';
    if (location.pathname === '/catalog/') shortcut.setAttribute('aria-current', 'page');
    nav.appendChild(shortcut);
  }
  nav.appendChild(button);
  nav.appendChild(panel);
})();

(function(){
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  if (!items.length) return;

  var reducedMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || !('IntersectionObserver' in window)) {
    items.forEach(function(item){
      item.classList.add('is-visible');
    });
    return;
  }

  document.documentElement.classList.add('reveal-ready');
  var observer = new IntersectionObserver(function(entries){
    entries.forEach(function(entry){
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -6% 0px'
  });

  items.forEach(function(item){
    observer.observe(item);
  });
})();

(function(){
  var nav = document.querySelector('.nav');
  if (!nav || nav.querySelector('.site-search-button')) return;

  var resultLimit = 12;
  var searchIndex = null;
  var indexPromise = null;
  var activeTrigger = null;
  var previousBodyOverflow = '';
  var typeLabels = {
    product: 'Товар',
    catalog: 'Каталог',
    page: 'Страница',
    article: 'Статья'
  };
  var typePriority = {
    product: 4,
    catalog: 3,
    page: 2,
    article: 1
  };

  var desktopButton = document.createElement('button');
  desktopButton.className = 'site-search-button';
  desktopButton.type = 'button';
  desktopButton.setAttribute('aria-label', 'Поиск по сайту');
  desktopButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4.25 4.25"></path></svg>';

  var phone = nav.querySelector('.nav-phone');
  nav.insertBefore(desktopButton, phone || null);

  var mobilePanel = nav.querySelector('.nav-mobile-panel ul');
  var mobileButton = null;
  if (mobilePanel) {
    var mobileItem = document.createElement('li');
    mobileButton = document.createElement('button');
    mobileButton.className = 'site-search-mobile-button';
    mobileButton.type = 'button';
    mobileButton.setAttribute('aria-label', 'Поиск по сайту');
    mobileButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5"></circle><path d="m16 16 4.25 4.25"></path></svg><span>Поиск</span>';
    mobileItem.appendChild(mobileButton);
    mobilePanel.firstElementChild.after(mobileItem);
  }

  var overlay = document.createElement('div');
  overlay.className = 'site-search-overlay';
  overlay.hidden = true;
  overlay.innerHTML = [
    '<section class="site-search-dialog" role="dialog" aria-modal="true" aria-labelledby="site-search-title">',
    '<div class="site-search-header">',
    '<h2 id="site-search-title">Поиск</h2>',
    '<button class="site-search-close" type="button" aria-label="Закрыть поиск">&times;</button>',
    '</div>',
    '<label class="site-search-label" for="site-search-input">Поиск по сайту</label>',
    '<input class="site-search-input ym-disable-keys ym-hide-content" id="site-search-input" type="search" autocomplete="off" placeholder="Например: капхолдер, ежедневник А5, 032">',
    '<div class="site-search-results ym-hide-content" aria-live="polite"></div>',
    '</section>'
  ].join('');
  document.body.appendChild(overlay);

  var dialog = overlay.querySelector('.site-search-dialog');
  var closeButton = overlay.querySelector('.site-search-close');
  var input = overlay.querySelector('.site-search-input');
  var results = overlay.querySelector('.site-search-results');

  function prepareEntry(entry){
    entry._search = {
      title: normalizeDinarSearch(entry.title),
      sku: normalizeDinarSearch(entry.sku),
      category: normalizeDinarSearch(entry.category),
      description: normalizeDinarSearch(entry.description),
      keywords: normalizeDinarSearch(entry.keywords)
    };
    entry._all = [
      entry._search.title,
      entry._search.sku,
      entry._search.category,
      entry._search.description,
      entry._search.keywords
    ].join(' ');
    if (entry.type === 'product') entry._all = productSearchText(entry.sku, entry._all);
    return entry;
  }

  function loadIndex(){
    if (searchIndex) return Promise.resolve(searchIndex);
    if (indexPromise) return indexPromise;

    indexPromise = loadDinarSearchIndex()
      .then(function(data){
        if (!Array.isArray(data)) throw new Error('Search index format is invalid');
        searchIndex = data.map(prepareEntry);
        return searchIndex;
      }).catch(function(error){ indexPromise = null; throw error; });

    return indexPromise;
  }

  function wordScore(text, token, weights){
    if (!text || !token) return 0;
    var words = text.split(' ');
    if (words.indexOf(token) !== -1) return weights[0];
    if (words.some(function(word){ return word.indexOf(token) === 0; })) return weights[1];
    if (text.indexOf(token) !== -1) return weights[2];
    return 0;
  }

  function scoreEntry(entry, query, tokens){
    if (!productMatches(entry.sku, entry._all, tokens)) return 0;

    var fields = entry._search;
    var score = entry.sku === '081' && tokens.some(t => dinarSearchWord(t) === 'бирк') ? 140 : 1;
    if (fields.sku && fields.sku === query) score += 400;
    else if (fields.sku && fields.sku.indexOf(query) === 0) score += 150;
    else if (fields.sku && fields.sku.indexOf(query) !== -1) score += 80;

    if (fields.title === query) score += 220;
    else if (fields.title.indexOf(query) === 0) score += 145;
    else if (fields.title.indexOf(query) !== -1) score += 100;

    if (fields.category === query) score += 70;
    else if (fields.category.indexOf(query) !== -1) score += 45;
    if (fields.keywords.indexOf(query) !== -1) score += 34;
    if (fields.description.indexOf(query) !== -1) score += 24;

    tokens.forEach(function(token){
      score += wordScore(fields.title, token, [38, 25, 16]);
      score += wordScore(fields.sku, token, [100, 65, 35]);
      score += wordScore(fields.category, token, [16, 11, 7]);
      score += wordScore(fields.keywords, token, [12, 8, 5]);
      score += wordScore(fields.description, token, [9, 6, 4]);
    });
    return score;
  }

  function makeMessage(message, includeCatalogLink){
    results.replaceChildren();
    var text = document.createElement('p');
    text.className = 'site-search-message';
    text.appendChild(document.createTextNode(message));
    if (includeCatalogLink) {
      text.appendChild(document.createTextNode(' '));
      var link = document.createElement('a');
      link.href = '/catalog/';
      link.textContent = 'Посмотрите весь каталог.';
      text.appendChild(link);
    }
    results.appendChild(text);
  }

  function renderResults(query){
    var normalizedQuery = normalizeDinarSearch(query);
    if (normalizedQuery.length < 2) {
      makeMessage('Введите название изделия, категорию или артикул.', false);
      return;
    }
    if (!searchIndex) {
      makeMessage('Загрузка поиска...', false);
      return;
    }

    var tokens = dinarSearchTerms(normalizedQuery);
    if (!tokens.length) { makeMessage('Уточните название изделия или артикул.', false); return; }
    var matches = searchIndex.map(function(entry){
      return {
        entry: entry,
        score: scoreEntry(entry, normalizedQuery, tokens)
      };
    }).filter(function(item){
      return item.score > 0;
    }).sort(function(a, b){
      return b.score - a.score ||
        (typePriority[b.entry.type] || 0) - (typePriority[a.entry.type] || 0) ||
        a.entry.title.localeCompare(b.entry.title, 'ru');
    }).slice(0, resultLimit);

    if (!matches.length) {
      makeMessage('Ничего не найдено. Попробуйте сократить запрос или уточнить название изделия.', true);
      return;
    }

    results.replaceChildren();
    var list = document.createElement('ul');
    list.className = 'site-search-list';
    matches.forEach(function(item){
      var entry = item.entry;
      var listItem = document.createElement('li');
      var link = document.createElement('a');
      var meta = document.createElement('span');
      var title = document.createElement('strong');
      var description = document.createElement('span');

      link.className = 'site-search-result';
      link.href = entry.url;
      meta.className = 'site-search-result-meta';
      meta.textContent = typeLabels[entry.type] || 'Страница';
      if (entry.type === 'product' && entry.sku) meta.textContent += ' - артикул ' + entry.sku;
      if (entry.type === 'product' && entry.category) meta.textContent += ' - ' + entry.category;
      title.className = 'site-search-result-title';
      title.textContent = entry.title;
      description.className = 'site-search-result-description';
      description.textContent = entry.description || '';

      link.appendChild(meta);
      link.appendChild(title);
      if (entry.description) link.appendChild(description);
      listItem.appendChild(link);
      list.appendChild(listItem);
    });
    results.appendChild(list);
  }

  function closeSearch(){
    if (overlay.hidden) return;
    overlay.hidden = true;
    input.value = '';
    results.replaceChildren();
    document.body.classList.remove('site-search-open');
    document.body.style.overflow = previousBodyOverflow;
    if (activeTrigger && document.contains(activeTrigger)) {
      if (activeTrigger === mobileButton) {
        var mobileFocusTarget = activeTrigger;
        var closedMenuButton = nav.querySelector('.nav-toggle[aria-expanded="false"]');
        if (closedMenuButton) closedMenuButton.click();
        window.requestAnimationFrame(function(){ mobileFocusTarget.focus(); });
      } else {
        activeTrigger.focus();
      }
    }
    activeTrigger = null;
  }

  function openSearch(trigger){
    var menuButton = nav.querySelector('.nav-toggle[aria-expanded="true"]');
    if (menuButton) menuButton.click();

    activeTrigger = trigger;
    previousBodyOverflow = document.body.style.overflow;
    overlay.hidden = false;
    document.body.classList.add('site-search-open');
    document.body.style.overflow = 'hidden';
    renderResults(input.value);
    window.requestAnimationFrame(function(){ input.focus(); });

    loadIndex().then(function(){
      renderResults(input.value);
    }).catch(function(){
      makeMessage('Поиск временно недоступен.', true);
    });
  }

  function trapFocus(event){
    if (event.key !== 'Tab') return;
    var focusable = Array.prototype.slice.call(dialog.querySelectorAll('button, input, a[href]'))
      .filter(function(element){ return !element.disabled && element.offsetParent !== null; });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  desktopButton.addEventListener('click', function(){ openSearch(desktopButton); });
  if (mobileButton) mobileButton.addEventListener('click', function(){ openSearch(mobileButton); });
  closeButton.addEventListener('click', closeSearch);
  input.addEventListener('input', function(){ renderResults(input.value); });
  overlay.addEventListener('click', function(event){
    if (event.target === overlay) closeSearch();
  });
  overlay.addEventListener('keydown', trapFocus);
  document.addEventListener('keydown', function(event){
    if (event.key === 'Escape' && !overlay.hidden) closeSearch();
  });
})();

// Keep an enquiry on the selected page; native links remain the fallback.
(function(){
  if (!document.querySelector('.nav') || typeof HTMLDialogElement === 'undefined') return;
  var dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return;
  dialog.className = 'enquiry-dialog';
  dialog.setAttribute('data-analytics-private','');
  dialog.setAttribute('aria-labelledby', 'enquiry-title');
  dialog.innerHTML = '<button type="button" class="enquiry-close" aria-label="Закрыть контакты">×</button>' +
    '<h2 id="enquiry-title">Обсудить заказ</h2><p class="enquiry-context"></p>' +
    '<p class="enquiry-instructions">Укажите количество, пожелания к материалу и логотипу, город доставки и желаемый срок.</p>' +
    '<div class="enquiry-links"><a href="https://t.me/mrdinar" target="_blank" rel="noopener">Написать в Telegram</a>' +
    '<a href="https://max.ru/u/f9LHodD0cOKdKxpZWRTf6opqWFE4_FBbFln83YGEvx6yfmukrq7u5bdn0Wg" target="_blank" rel="noopener">Написать в MAX</a>' +
    '<a class="enquiry-email" href="mailto:b2b@dinarcraft.ru">Написать на email</a>' +
    '<a href="tel:+79958815095">Позвонить: +7 (995) 881-50-95</a></div>' +
    '<button type="button" class="enquiry-copy">Скопировать товар и ссылку</button><p class="enquiry-status ym-hide-content" role="status"></p>';
  document.body.appendChild(dialog);
  var dock = document.createElement('div');
  dock.className = 'enquiry-dock';
  dock.setAttribute('role', 'group');
  dock.setAttribute('aria-label', 'Быстрая связь');
  dock.innerHTML = '<a href="tel:+79958815095">Позвонить</a><button type="button">Контакты и расчёт</button>';
  document.body.appendChild(dock);
  document.body.classList.add('has-enquiry-dock');
  var telegram = dialog.querySelector('a[href^="https://t.me/"]');
  var telegramUrl = telegram.href;
  var copyButton = dialog.querySelector('.enquiry-copy');
  var preview = document.createElement('details');
  preview.className = 'enquiry-preview ym-hide-content';
  preview.innerHTML = '<summary>Посмотреть текст запроса</summary><p></p>';
  var maxLink = dialog.querySelector('a[href^="https://max.ru/"]');
  maxLink.before(preview, copyButton, dialog.querySelector('.enquiry-status'));
  maxLink.textContent = 'Открыть MAX и вставить запрос';
  var choices = document.createElement('div');
  choices.className = 'enquiry-options';
  choices.innerHTML = '<label>Тираж<input type="text" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Например, 200"></label>' +
    '<label>Исполнение<select autocomplete="off"><option value="">Нужен совет</option><option>Без отверстий</option><option>С отверстиями</option><option>С люверсом</option><option>С люверсом и кожаным шнурком</option></select></label>' +
    '<label>Нанесение<select autocomplete="off"><option>Тиснение логотипа</option><option>Без логотипа</option><option>Уточню позже</option></select></label>';
  var qty = choices.querySelector('input');
  var variant = choices.querySelector('select');
  var branding = choices.querySelectorAll('select')[1];
  var guidance = document.createElement('p');
  guidance.className = 'enquiry-guidance';
  dialog.querySelector('.enquiry-instructions').before(choices, guidance);
  var trigger, brief, updateDraft;
  choices.addEventListener('input', function(){
    qty.value = qty.value.replace(/[^0-9]/g, '').replace(/^0+/, '');
    if (updateDraft) updateDraft();
  });
  function clearDraft(){
    qty.value = '';
    variant.selectedIndex = branding.selectedIndex = 0;
    preview.querySelector('p').textContent = '';
    dialog.querySelector('.enquiry-status').replaceChildren();
    brief = '';
    updateDraft = null;
    telegram.href = telegramUrl;
    dialog.querySelector('.enquiry-email').href = 'mailto:b2b@dinarcraft.ru';
  }

  function open(source){
    trigger = source;
    var card = source.closest('.catalog-product-card');
    var heading = document.querySelector('h1');
    var title = card ? card.querySelector('h3').textContent.trim() : heading ? heading.textContent.trim() : 'Заказ DINAR handmade';
    var link = card ? card.querySelector('a[href^="/catalog/"]') : null;
    var canonical = document.querySelector('link[rel="canonical"]');
    var url = link ? 'https://dinarcraft.ru' + link.getAttribute('href') : (canonical ? canonical.href : location.href.split('#')[0]);
    var service = source.closest('.article-card') && location.pathname === '/services/' ?
      source.closest('.article-card').querySelector('h2') : null;
    if (service) title = service.textContent.trim();
    if (source.dataset.customBrief) title = 'Изготовление бирок по моему ТЗ';
    if (source.closest('#catalog-empty')) title = 'Изготовление по моему ТЗ';
    if (source.dataset.modelUrl) {
      url = new URL(source.dataset.modelUrl, location.origin).href;
      title = source.dataset.modelName;
    }
    var skuLabel = card && card.querySelector('.catalog-product-meta span');
    var productPath = new URL(url, location.origin).pathname.match(/^\/catalog\/([0-9]{3}|wb[a-z0-9]+)-/i);
    var factLabel = Array.from(document.querySelectorAll('.product-facts span')).find(function(label){
      return label.textContent.trim() === 'Артикул';
    });
    var sku = source.dataset.modelSku || (skuLabel ? skuLabel.textContent.trim().replace(/^Артикул:?\s*/i, '') :
      factLabel && factLabel.nextElementSibling ? factLabel.nextElementSibling.textContent.trim() : productPath && productPath[1]);
    if (sku) title += ' · Артикул ' + sku;
    var item = title + '\n' + url;
    clearDraft();
    var tags = sku === '081' || location.pathname === '/catalog/shildy-birdekel-kozha/' ||
      location.pathname === '/articles/kozhanye-birki-dlya-sumok-kak-podgotovit-tz/';
    variant.parentElement.hidden = !tags;
    branding.parentElement.hidden = !!service;
    branding.selectedIndex = tags ? 0 : 2;
    if (source.id === 'single-enquiry') {
      var batch = document.querySelector('#enhanced-search').value.match(/(?:^|\s)([1-9]\d{2,5})(?=\s|$)/);
      if (batch && batch[1] !== sku) qty.value = batch[1];
    }
    guidance.textContent = tags ? 'Общий заказ от 30 000 ₽ без логистики. Возможность изготовления и цену тиража уточним по размерам, креплению и тиснению.' :
      'Можно запросить предварительную стоимость без готового ТЗ.';
    updateDraft = function(){
      var amount = qty.value ? qty.value + (sku === '066' ? ' компл.' : ' шт.') : 'уточню позже';
      var message = 'Здравствуйте! Прошу рассчитать стоимость и срок изготовления.\n' + item +
        '\n' + (sku === '066' ? 'Количество комплектов: ' : 'Количество: ') + amount;
      if (tags) message += '\nИсполнение: ' + (variant.value || 'помогите выбрать');
      if (!service) message += '\nНанесение: ' + branding.value;
      message += '\nПодскажите, какие данные нужны для точного расчёта.';
      brief = message;
      preview.querySelector('p').textContent = message;
      telegram.href = telegramUrl + '?text=' + encodeURIComponent(message);
      dialog.querySelector('.enquiry-email').href = 'mailto:b2b@dinarcraft.ru?subject=' + encodeURIComponent('Расчёт: ' + title) + '&body=' + encodeURIComponent(message);
      dialog.querySelector('.enquiry-status').replaceChildren();
    };
    updateDraft();
    preview.open = false;
    dialog.querySelector('.enquiry-instructions').textContent = 'Telegram и почта откроют черновик. Для MAX скопируйте текст и вставьте в чат.';
    copyButton.textContent = 'Скопировать запрос для мессенджера';
    dialog.querySelector('.enquiry-context').textContent = title;
    dialog.showModal();
    dialog.dispatchEvent(new Event("dinar:contacts-open", { bubbles: true }));
    dialog.scrollTop = 0;
    dialog.querySelector('.enquiry-close').focus();
  }
  dock.querySelector('button').addEventListener('click', function(){ open(this); });
  document.addEventListener('click', function(event){
    var a = event.target.closest('a[href]');
    if (!a || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    if (!/^\/?#contacts$/.test(a.getAttribute('href')) || !/расч[её]т|рассчитать|обсудить/i.test(a.textContent)) return;
    event.preventDefault(); open(a);
  });
  dialog.querySelector('.enquiry-close').addEventListener('click', function(){dialog.close();});
  dialog.addEventListener('click', function(e){if(e.target === dialog){var r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close', function(){if(!dialog.open){clearDraft();if(trigger)trigger.focus();}});
  copyButton.addEventListener('click', function(){
    var status=dialog.querySelector('.enquiry-status');
    function manualCopy(){
      var field = document.createElement('textarea');
      field.className = 'enquiry-manual-copy ym-disable-keys ym-hide-content';
      field.readOnly = true;
      field.setAttribute('aria-label', 'Текст запроса');
      field.value = brief;
      status.replaceChildren(document.createTextNode('Выделите и скопируйте запрос вручную.'), field);
      field.focus(); field.select();
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { manualCopy(); return; }
    navigator.clipboard.writeText(brief).then(function(){status.textContent='Текст скопирован. Вставьте его в сообщение.';},manualCopy);
  });
})();

// Progressive enhancement: all catalog products and links remain in the HTML.
(function(){
  var field=document.querySelector('#catalog-find');
  if(!field)return;
  var controls=document.querySelector('.catalog-find'); controls.hidden=false;
  var cards=Array.prototype.slice.call(document.querySelectorAll('.catalog-product-card'));
  var sections=Array.prototype.slice.call(document.querySelectorAll('.catalog-section[id]'));
  var status=document.querySelector('#catalog-find-status');
  function filter(){
    var words=normalizeDinarSearch(field.value).split(/\s+/).filter(Boolean),count=0;
    cards.forEach(function(card){var text=normalizeDinarSearch(card.textContent);card.hidden=!words.every(function(w){return text.indexOf(w)!==-1;});if(!card.hidden)count++;});
    sections.forEach(function(section){section.hidden=!section.querySelector('.catalog-product-card:not([hidden])');
      section.querySelectorAll('.catalog-subheading').forEach(function(h){var grid=h.nextElementSibling;h.hidden=!!grid && !grid.querySelector('.catalog-product-card:not([hidden])');});});
    status.textContent=count ? 'Показано моделей: '+count+' из '+cards.length : 'Ничего не найдено. Измените запрос или сбросьте поиск.';
  }
  field.addEventListener('input',filter);
  document.querySelector('.catalog-find-reset').addEventListener('click',function(){field.value='';filter();field.focus();});
  document.querySelectorAll('.catalog-quick-links a[href^="#"]').forEach(function(a){a.addEventListener('click',function(){field.value='';filter();});});
  filter();
})();

(function(){if(document.querySelector('script[data-dinar-consent]'))return;var s=document.createElement("script");s.dataset.dinarConsent="1";s.src="/assets/consent-metrika.js?v=20261221-consent";document.head.appendChild(s);})();

// Input stays in the current document only, including when leaving via Back.
window.addEventListener('pagehide', function(){
  document.querySelectorAll('input, textarea').forEach(function(field){ field.value = ''; });
  const dialog = document.querySelector('.enquiry-dialog[open]');
  if (dialog) dialog.close();
  document.querySelector('.site-search-results')?.replaceChildren();
});

// Keep keyboard-focused controls clear of the sticky header and bottom panels.
document.addEventListener('focusin', function(event){
  var target = event.target;
  if (!target.matches(':focus-visible') || target.closest('.nav, .analytics-choice, .enquiry-dock, dialog, .site-search-overlay')) return;
  requestAnimationFrame(function(){
    var rect = target.getBoundingClientRect();
    var header = document.querySelector('.nav');
    var top = header ? header.getBoundingClientRect().bottom + 8 : 8;
    var bottom = window.innerHeight - 8;
    document.querySelectorAll('.analytics-choice:not([hidden]), .enquiry-dock').forEach(function(panel){
      var bounds = panel.getBoundingClientRect();
      if (bounds.height && rect.right > bounds.left && rect.left < bounds.right) bottom = Math.min(bottom, bounds.top - 8);
    });
    if (rect.bottom > bottom) window.scrollBy({top:rect.bottom-bottom, behavior:'instant'});
    else if (rect.top < top) window.scrollBy({top:rect.top-top, behavior:'instant'});
  });
});
