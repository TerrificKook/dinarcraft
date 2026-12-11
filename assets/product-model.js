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
      script.addEventListener("error", () => {
        viewerReady = undefined;
        script.remove();
        reject(new Error("3D viewer unavailable"));
      }, { once: true });
      document.head.append(script);
    });
  }
  return viewerReady;
}

for (const toggle of document.querySelectorAll(".product-model-toggle[aria-controls]")) {
  const panel = document.getElementById(toggle.getAttribute("aria-controls"));
  if (!panel) continue;
  const previousLayout = panel.closest(".product-model[data-src]");
  const model = previousLayout || panel;
  const close = panel.querySelector(".product-model-close");
  const stage = panel.querySelector(".product-model-stage");
  const status = panel.querySelector(".product-model-status");
  let started = false;
  let failures = 0;

  function showError() {
    started = false;
    failures += 1;
    stage.querySelector("model-viewer")?.remove();
    status.hidden = false;
    status.textContent = "3D недоступно. Фотографии изделия есть в галерее.";
  }

  async function loadModel() {
    try {
      status.textContent = "Загружаем 3D-модель…";
      status.hidden = false;
      await loadViewer();
      if (!customElements.get("model-viewer")) throw new Error("3D viewer unavailable");
      const viewer = document.createElement("model-viewer");
      viewer.setAttribute("alt", model.dataset.label);
      viewer.setAttribute("camera-controls", "");
      viewer.setAttribute("camera-orbit", model.dataset.orbit || "35deg 62deg auto");
      viewer.setAttribute("interaction-prompt", "none");
      viewer.setAttribute("touch-action", "pan-y");
      viewer.setAttribute("shadow-intensity", "0.55");
      // The default pan marker can intercept a gesture that starts at the center.
      viewer.innerHTML = '<span slot="pan-target" hidden></span>';
      viewer.addEventListener("load", () => { status.hidden = true; }, { once: true });
      viewer.addEventListener("error", showError, { once: true });
      const source = new URL(model.dataset.src, document.baseURI);
      // model-viewer can keep a failed load for the same URL.
      if (failures) source.searchParams.set("retry", failures);
      viewer.setAttribute("src", source);
      stage.append(viewer);
    } catch {
      showError();
    }
  }

  function setOpen(opening) {
    panel.hidden = !opening;
    toggle.setAttribute("aria-expanded", String(opening));
    toggle.textContent = opening ? "Скрыть 3D" : "Посмотреть в 3D";
    if (!opening) {
      toggle.focus({ preventScroll: true });
      toggle.scrollIntoView({ block: "center" });
      return;
    }

    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
    if (!started) {
      started = true;
      loadModel();
    }
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  close?.addEventListener("click", () => setOpen(false));
  toggle.hidden = false;
  if (previousLayout) previousLayout.hidden = false;
}
