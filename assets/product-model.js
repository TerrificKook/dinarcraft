let viewerReady;

function loadViewer() {
  if (!viewerReady) {
    viewerReady = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.type = "module";
      script.src = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js";
      script.integrity = "sha384-wjsPzEO+lXOf7d9csIDfAQpPt2OKuUU3m0K9qsdKIuzX4N8czSF6hdh23eAbZa3p";
      script.crossOrigin = "anonymous";
      script.referrerPolicy = "no-referrer";
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", reject, { once: true });
      document.head.append(script);
    });
  }
  return viewerReady;
}

for (const model of document.querySelectorAll(".product-model[data-src]")) {
  const toggle = model.querySelector(".product-model-toggle");
  const panel = model.querySelector(".product-model-panel");
  const stage = model.querySelector(".product-model-stage");
  const status = model.querySelector(".product-model-status");
  let started = false;

  function showError() {
    stage.querySelector("model-viewer")?.remove();
    status.hidden = false;
    status.textContent = "3D недоступно. Фотографии изделия есть в галерее.";
  }

  async function loadModel() {
    try {
      await loadViewer();
      if (!customElements.get("model-viewer")) throw new Error("3D viewer unavailable");
      const viewer = document.createElement("model-viewer");
      viewer.setAttribute("alt", model.dataset.label);
      viewer.setAttribute("camera-controls", "");
      viewer.setAttribute("camera-orbit", "35deg 62deg auto");
      viewer.setAttribute("interaction-prompt", "none");
      viewer.setAttribute("touch-action", "pan-y");
      viewer.setAttribute("shadow-intensity", "0.55");
      // The default pan marker can intercept a gesture that starts at the center.
      viewer.innerHTML = '<span slot="pan-target" hidden></span>';
      viewer.addEventListener("load", () => { status.hidden = true; }, { once: true });
      viewer.addEventListener("error", showError, { once: true });
      viewer.setAttribute("src", model.dataset.src);
      stage.append(viewer);
    } catch {
      showError();
    }
  }

  toggle.addEventListener("click", () => {
    const opening = panel.hidden;
    panel.hidden = !opening;
    toggle.setAttribute("aria-expanded", String(opening));
    toggle.textContent = opening ? "Скрыть 3D" : "Посмотреть в 3D";
    if (opening && !started) {
      started = true;
      loadModel();
    }
  });
  model.hidden = false;
}
