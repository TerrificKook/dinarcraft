(function () {
  'use strict';
  const catalog = document.querySelector('.belt-palette');
  const filters = catalog.querySelector('.filters');
  const material = filters.querySelector('#material');
  const color = filters.querySelector('#color');

  function update() {
    let total = 0;
    for (const section of catalog.querySelectorAll('section')) {
      let count = 0;
      for (const card of section.querySelectorAll('.model')) {
        card.hidden = (material.value && card.dataset.material !== material.value) ||
          (color.value && card.dataset.color !== color.value);
        if (!card.hidden) count++;
      }
      section.hidden = count === 0;
      catalog.querySelector('.width-links a[href="#' + section.id + '"]').hidden = section.hidden;
      total += count;
    }
    catalog.querySelector('#empty').hidden = total > 0;
  }
  filters.hidden = false;
  filters.addEventListener('change', update);
  window.addEventListener('pageshow', update);
  update();
})();
