(function () {
  'use strict';
  var directory = document.querySelector('.articles-directory');
  if (directory) {
    var tools = directory.querySelector('.article-directory-tools');
    var search = directory.querySelector('#article-search');
    var groups = Array.from(directory.querySelectorAll('.article-index-group'));
    var filters = Array.from(directory.querySelectorAll('[data-topic]'));
    var topic = 'all';
    try {
      var pending = sessionStorage.getItem('dinarArticleReturn');
      if (pending) {
        sessionStorage.removeItem('dinarArticleReturn');
        history.replaceState(Object.assign({}, history.state, {dinarArticles:JSON.parse(pending)}), '');
      }
    } catch (_) { /* The unfiltered directory remains available. */ }
    function saveDirectory() {
      history.replaceState(Object.assign({}, history.state, {dinarArticles:{topic:topic, query:search.value}}), '');
    }
    function restoreDirectory() {
      var saved = history.state && history.state.dinarArticles;
      if (saved && filters.some(function(button){return button.dataset.topic === saved.topic;})) {
        topic = saved.topic;
        search.value = saved.query;
      }
      filterArticles();
    }
    function filterArticles() {
      var terms = dinarSearchTerms(search.value);
      var count = 0;
      groups.forEach(function (group) {
        var visible = 0;
        group.querySelectorAll('.article-card').forEach(function (card) {
          var text = card.textContent + ' ' + (card.dataset.search || '') + ' ' + group.querySelector('h2').textContent;
          card.hidden = (topic !== 'all' && topic !== group.id) || !dinarSearchMatches(text, terms);
          if (!card.hidden) visible++;
        });
        group.hidden = !visible;
        count += visible;
      });
      filters.forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.topic === topic)); });
      directory.querySelector('#article-search-status').textContent = count ? 'Найдено статей: ' + count : 'Ничего не найдено. Попробуйте другое слово или сбросьте фильтры.';
    }
    tools.hidden = false;
    directory.classList.add('directory-ready');
    search.addEventListener('input', function(){saveDirectory(); filterArticles();});
    filters.forEach(function (button) { button.addEventListener('click', function () { topic = button.dataset.topic; saveDirectory(); filterArticles(); }); });
    directory.querySelector('#article-search-reset').addEventListener('click', function () { topic = 'all'; search.value = ''; saveDirectory(); filterArticles(); search.focus(); });
    window.addEventListener('pageshow', restoreDirectory);
    restoreDirectory();
  }
  var body = document.querySelector('.article-page .article-body');
  if (!body) return;
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var toc = document.querySelector('.article-toc');
  var links = toc ? Array.from(toc.querySelectorAll('a[href^="#"]')) : [];
  var headings = links.map(function (link) {
    return document.getElementById(link.hash.slice(1));
  }).filter(Boolean);
  var nav = document.querySelector('.nav');
  var meta = body.querySelector('.article-meta');
  if (meta) {
    var words = body.textContent.trim().split(/\s+/).length;
    var time = document.createElement('span');
    time.className = 'article-reading-time';
    time.textContent = 'Около ' + Math.max(1, Math.ceil(words / 180)) + ' мин чтения';
    meta.appendChild(time);
  }
  if (toc) {
    var list = toc.querySelector('ol, ul');
    if (list) {
      var disclosure = document.createElement('details');
      disclosure.className = 'article-toc-disclosure';
      var summary = document.createElement('summary');
      summary.textContent = 'Содержание статьи';
      disclosure.appendChild(summary);
      disclosure.appendChild(list);
      toc.appendChild(disclosure);
      disclosure.addEventListener('toggle', scheduleReading);
      var mobile = window.matchMedia('(max-width: 1000px)');
      function setDisclosure() { disclosure.open = !mobile.matches; }
      setDisclosure();
      if (mobile.addEventListener) mobile.addEventListener('change', setDisclosure);
      links.forEach(function (link) {
        link.addEventListener('click', function () {
          if (mobile.matches) disclosure.open = false;
        });
      });
    }
  }
  if (toc && headings.length >= 5) {
    toc.id = toc.id || 'article-contents';
    var summaryControl = toc.querySelector('summary');
    function returnToContents(){
      if (summaryControl) { summaryControl.parentElement.open = true; }
      toc.scrollIntoView({block:'start'});
      var focusTarget = summaryControl && summaryControl.offsetWidth ? summaryControl : links[0];
      if (focusTarget) focusTarget.focus({preventScroll:true});
    }
    headings.slice(2).forEach(function(heading, index){
      if (index % 2 !== 0 || !heading.parentNode) return;
      var jump = document.createElement('button');
      jump.type = 'button';
      jump.className = 'article-contents-return';
      jump.textContent = 'К содержанию';
      jump.addEventListener('click', returnToContents);
      heading.before(jump);
    });
  }
  var back = document.createElement('p');
  back.className = 'article-directory-return';
  back.innerHTML = '<a href="/articles/">Вернуться к статьям</a>';
  body.appendChild(back);
  var progress = document.createElement('div');
  progress.className = 'article-reading-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progress);
  var queued = false;
  function updateReading() {
    queued = false;
    var rect = body.getBoundingClientRect();
    if (toc && window.innerWidth > 1000) {
      var bounds = toc.getBoundingClientRect();
      var offset = bounds.bottom > innerHeight - 20 ? Math.min(innerHeight - 180, innerHeight - bounds.top + 10) : 20;
      document.body.style.setProperty('--article-dock-bottom', Math.max(20, offset) + 'px');
    }
    var distance = Math.max(1, rect.height - window.innerHeight + 100);
    var fraction = Math.min(1, Math.max(0, (100 - rect.top) / distance));
    progress.style.transform = 'scaleX(' + fraction + ')';
    var active = '';
    var readingTop = (nav ? nav.getBoundingClientRect().bottom : 0) + 32;
    headings.forEach(function (heading) {
      if (heading.getBoundingClientRect().top <= readingTop) active = heading.id;
    });
    links.forEach(function (link) {
      if (link.hash === '#' + active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  function scheduleReading() {
    if (!queued) { queued = true; window.requestAnimationFrame(updateReading); }
  }
  window.addEventListener('scroll', scheduleReading, { passive: true });
  window.addEventListener('hashchange', scheduleReading);
  window.addEventListener('resize', scheduleReading);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleReading).observe(body);
  updateReading();
  // Content is visible even if JavaScript/observers fail. Motion never gates reading.
  if (!reducedMotion.matches && 'IntersectionObserver' in window && Element.prototype.animate) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        if (!reducedMotion.matches) entry.target.animate([
          { opacity: 0.65, transform: 'translateY(12px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 460, easing: 'cubic-bezier(.2,.7,.2,1)' });
      });
    }, { threshold: 0.05 });
    body.querySelectorAll(':scope > figure').forEach(function (element) { observer.observe(element); });
  }
})();
