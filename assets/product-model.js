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
      await import("./vendor/model-viewer-4.4.0.min.js");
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
