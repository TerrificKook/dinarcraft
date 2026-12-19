(function () {
  const quick = document.querySelector('.catalog-quick');
  const sections = Array.from(document.querySelectorAll('.catalog-section[id]'));
  const sourceCards = document.querySelectorAll('.catalog-product-card');
  if (!quick || !sourceCards.length || typeof normalizeDinarSearch !== 'function') return;

  const groups = [
    ['stropa', 'Багажные ремни и стяжки', '032 wb9f5hz1w 046 065 050 055 068 074 060 064 066 070 072'],
    ['pledy', 'Переноски и стяжки для пледа', '071 078'],
    ['ezhednevniki', 'Ежедневники и блокноты', '034 041 044 054 061 057'],
    ['ochechniki', 'Очечники', '039 048 053 056'],
    ['kapholdery', 'Для кофе и напитков', '047 063 069 073 079'],
    ['podstavki', 'Подставки под кружки', '076 077'],
    ['propuska', 'Держатели карт и пропусков', '082 084'],
    ['chehly', 'Чехлы, кошельки и органайзеры', '049 058 085'],
    ['breloki', 'Брелоки', '075 086 087'],
    ['ruchki', 'Ручки для сумок', '059 062 067'],
    ['birki', 'Бирки и хлястики', '081'],
    ['bagazhnye-birki', 'Багажные бирки', '083']
  ];
  const synonyms = {
    '073': 'капхолдер для стакана',
    '071': 'плед переноска ремень стяжка',
    '078': 'плед стяжка ремень',
    '063': 'термос напитки чехол',
    '081': 'бирка бирки хлястик шильд бирки для сумок одежда упаковка',
    '082': 'держатель бейджа бейдж ID-холдер карта доступа',
    '083': 'бирка для багажа бирка на чемодан багажная бирка адресник для чемодана',
    '084': 'держатель для пропуска на шнурке карта доступа лента на шею',
    '086': 'доступ метка ключ'
  };
  const groupBySku = new Map();
  const labels = new Map();
  groups.forEach(([key, label, skus]) => {
    labels.set(key, label);
    skus.split(' ').forEach(sku => groupBySku.set(sku, key));
  });

  // Published fragment links refer to whole HTML sections or to the grid after a subheading.
  const sourceTargets = document.querySelectorAll('.catalog-section[id], .catalog-subheading[id]');
  sourceTargets.forEach(element => {
    const heading = element.querySelector('h2') || element;
    if (!labels.has(element.id)) labels.set(element.id, heading.textContent.trim());
  });

  const cards = Array.from(sourceCards, card => {
    const sku = card.querySelector('.catalog-product-meta span').textContent.replace('Артикул:', '').trim();
    const group = groupBySku.get(sku) || 'drugie';
    if (!labels.has(group)) {
      labels.set(group, 'Другие изделия');
      groups.push([group, labels.get(group)]);
    }
    const sectionId = card.closest('.catalog-section').id;
    const subheading = card.closest('.catalog-grid').previousElementSibling;
    const filters = [group, sectionId];
    if (subheading && subheading.matches('.catalog-subheading[id]')) filters.push(subheading.id);
    const image = card.querySelector('img');
    const title = card.querySelector('h3').textContent.trim();
    const details = Array.from(card.querySelectorAll('.catalog-product-meta span, .catalog-product-body > p, .catalog-product-price span, .catalog-product-price strong, .catalog-product-terms li'), node => node.textContent);
    const searchText = normalizeDinarSearch([title, image.alt, ...details, labels.get(group), synonyms[sku], group === 'stropa' && /багажн/i.test(title) ? 'чемодан багаж' : ''].join(' '));

    const tile = document.createElement('a');
    tile.className = 'mini-product';
    tile.href = card.querySelector('.catalog-product-actions a').getAttribute('href');
    const photo = document.createElement('div');
    photo.className = 'mini-photo';
    // Move the responsive thumbnail once. Filtering only moves the existing tile.
    photo.append(image);
    const text = document.createElement('div');
    text.className = 'mini-text';
    const badge = document.createElement('span');
    badge.className = 'mini-sku';
    badge.textContent = sku;
    const name = document.createElement('span');
    name.className = 'mini-name';
    name.textContent = title;
    text.append(badge, name);
    const price = card.querySelector('.catalog-product-price strong');
    if (price) {
      const amount = document.createElement('strong');
      amount.className = 'mini-price';
      amount.textContent = price.textContent.trim();
      text.append(amount);
    }
    tile.append(photo, text);
    return { sku, group, filters, searchText, tile };
  });

  const container = document.createElement('section');
  container.className = 'catalog-enhanced';
  container.innerHTML = [
    '<div class="preview-controls">',
    '<div><label for="enhanced-search">Поиск по названию или артикулу</label><input id="enhanced-search" class="ym-disable-keys ym-hide-content" type="search" autocomplete="off" placeholder="Например, плед или 071"></div>',
    '<div><label for="category">Вид изделия</label><select id="category" autocomplete="off"><option value="">Все изделия</option></select></div>',
    '<div><label for="order">Порядок</label><select id="order" autocomplete="off"><option value="category">По видам</option><option value="sku">По артикулам</option></select></div>',
    '<button id="reset" type="button">Сбросить</button></div>',
    '<p id="enhanced-status" role="status"></p>',
    '<a class="card-link" id="parts-details" href="/catalog/kozhanaya-furnitura-optom/" hidden>Изготовление кожаных деталей по ТЗ</a>',
    '<div id="results"></div>',
    '<a id="single-enquiry" class="btn" href="/#contacts" hidden>Запросить расчёт</a>',
    '<div id="catalog-empty" hidden><p>Если нужной модели нет, обсудим изготовление по вашему ТЗ.</p><a class="btn" href="/#contacts">Запросить расчёт по ТЗ</a> <a class="card-link" href="/catalog/">Все изделия</a></div>'
  ].join('');
  const search = container.querySelector('#enhanced-search');
  const category = container.querySelector('#category');
  const order = container.querySelector('#order');
  const results = container.querySelector('#results');
  const status = container.querySelector('#enhanced-status');
  const empty = container.querySelector('#catalog-empty');
  const single = container.querySelector('#single-enquiry');
  const directions = document.querySelector('.catalog-category-grid')?.closest('section');
  const partsDetails = container.querySelector('#parts-details');
  const sectionKeys = sections.map(section => section.id);
  const catalogWords = new Set(cards.flatMap(item => item.searchText.split(' ')));

  function addOptions(label, keys) {
    const list = document.createElement('optgroup');
    list.label = label;
    keys.forEach(key => list.append(new Option(labels.get(key), key)));
    category.append(list);
  }
  addOptions('Разделы каталога', sectionKeys);
  const added = new Set(sectionKeys);
  sectionKeys.forEach(sectionKey => {
    const keys = groups.map(group => group[0]).filter(key => !added.has(key) &&
      cards.some(item => item.group === key && item.filters.includes(sectionKey)));
    if (keys.length) addOptions(labels.get(sectionKey) + ' — виды', keys);
    keys.forEach(key => added.add(key));
  });
  const otherKeys = Array.from(labels.keys()).filter(key => !added.has(key));
  if (otherKeys.length) addOptions('Другие подборки', otherKeys);

  // Keep the static catalogue usable without JS and give native fragment navigation
  // a visible destination after its original sections are hidden.
  const anchors = document.createElement('div');
  anchors.className = 'catalog-filter-anchors';
  anchors.setAttribute('aria-hidden', 'true');
  sourceTargets.forEach(node => node.removeAttribute('id'));
  labels.forEach((label, key) => {
    const anchor = document.createElement('span');
    anchor.id = key;
    anchors.append(anchor);
  });
  container.prepend(anchors);
  quick.hidden = true;
  sections.forEach(section => { section.hidden = true; });
  quick.after(container);
  document.body.classList.add('catalog-thumbnails');

  function appendGroup(fragment, title, items) {
    if (!items.length) return;
    const section = document.createElement('section');
    section.className = 'preview-group';
    const heading = document.createElement('h2');
    heading.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'mini-grid';
    items.forEach(item => grid.append(item.tile));
    section.append(heading, grid);
    fragment.append(section);
  }

  let lastView;
  function render() {
    const query = normalizeDinarSearch(search.value);
    const view = JSON.stringify([query, category.value, order.value]);
    if (view === lastView) return;
    lastView = view;
    const words = dinarSearchTerms(query);
    const visible = cards.filter(item =>
      (!category.value || item.filters.includes(category.value)) &&
      !(item.group === "bagazhnye-birki" && words.some(w => dinarSearchWord(w) === "ручк")) &&
      dinarSearchMatches(item.searchText, words)
    );
    const fragment = document.createDocumentFragment();
    if (order.value === 'sku') {
      visible.sort((a, b) => a.sku.localeCompare(b.sku, 'ru', { numeric: true }));
      appendGroup(fragment, 'Все изделия по артикулам', visible);
    } else {
      groups.forEach(([key, label]) => appendGroup(fragment, label, visible.filter(item => item.group === key)));
    }
    results.replaceChildren(fragment);
    partsDetails.hidden = category.value !== 'furnitura';
    status.textContent = visible.length
      ? 'Показано моделей: ' + visible.length + ' из ' + cards.length
      : 'Ничего не найдено. Попробуйте сократить запрос или сбросить фильтры.';
    empty.hidden = visible.length > 0;
    single.hidden = visible.length !== 1;
    if (!single.hidden) {
      const item = visible[0];
      single.dataset.modelSku = item.sku;
      single.dataset.modelUrl = item.tile.pathname;
      single.dataset.modelName = item.tile.querySelector('.mini-name').textContent;
      single.textContent = 'Запросить расчёт ' + item.sku;
    }
    container.querySelector('#reset').disabled = !query && !category.value && order.value === 'category';
    results.classList.toggle('is-filtered', visible.length > 0 && visible.length < 6);
    if (directions) directions.hidden = Boolean(query) || Boolean(category.value);
  }

  function restoreFromUrl() {
    const [key, options] = location.hash.slice(1).split('?');
    const params = new URLSearchParams(options);
    category.value = labels.has(key) ? key : '';
    const saved = history.state && history.state.dinarCatalog;
    search.value = saved && saved.hash === location.hash ? saved.query : params.get('q') || '';
    order.value = new URLSearchParams(location.search).get('order') === 'sku' ? 'sku' : 'category';
    render();
  }

  function updateUrl(pushEntry) {
    const url = new URL(location.href);
    const opts = new URLSearchParams();
    const normalized = normalizeDinarSearch(search.value);
    // Only public catalogue words can appear in a shared fragment. Other input
    // stays in this tab's history entry, outside requests and referrers.
    if (normalized && normalized.length <= 80 && normalized.split(' ').every(word => catalogWords.has(word))) {
      opts.set('q', normalized);
    }
    if (order.value === 'sku') url.searchParams.set('order', 'sku');
    else url.searchParams.delete('order');
    const suffix = opts.toString();
    const currentKey = url.hash.slice(1).split('?')[0];
    if (category.value || suffix || !currentKey || labels.has(currentKey)) {
      url.hash = category.value + (suffix ? '?' + suffix : '');
    }
    const state = { ...history.state, dinarCatalog: { hash: url.hash, query: search.value } };
    if (pushEntry && url.href !== location.href) history.pushState(state, '', url);
    else history.replaceState(state, '', url);
    render();
  }

  search.addEventListener('input', () => updateUrl(false));
  category.addEventListener('change', () => updateUrl(true));
  order.addEventListener('change', () => updateUrl(false));
  empty.querySelector('a[href="/catalog/"]').addEventListener('click', event => {
    event.preventDefault();
    container.querySelector('#reset').click();
  });
  container.querySelector('#reset').addEventListener('click', () => {
    search.value = '';
    category.value = '';
    order.value = 'category';
    updateUrl(true);
    search.focus();
  });
  window.addEventListener('pageshow', restoreFromUrl);
  window.addEventListener('popstate', restoreFromUrl);
  window.addEventListener('hashchange', restoreFromUrl);
  restoreFromUrl();
})();
