(() => {
  const section = document.querySelector('#primerka-tisneniya');
  if (!section) return;
  const editor = section.querySelector('.imprint-editor');
  const input = section.querySelector('#imprint-name');
  const clear = section.querySelector('.imprint-clear');
  const area = section.querySelector('.imprint-area');
  const letters = section.querySelector('.imprint-letters');

  function fitText() {
    const width = letters.offsetWidth;
    const scale = width ? Math.min(1, area.clientWidth / width) : 1;
    letters.style.setProperty('--imprint-scale', scale);
  }

  function render() {
    letters.textContent = input.value.trim();
    clear.disabled = !input.value;
    fitText();
  }

  editor.hidden = false;
  input.addEventListener('input', render);
  clear.addEventListener('click', () => {
    input.value = '';
    render();
    input.focus();
  });
  window.addEventListener('pageshow', render);
  if ('ResizeObserver' in window) new ResizeObserver(fitText).observe(area);
  else window.addEventListener('resize', fitText);
  render();
})();
