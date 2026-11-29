"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname, "..");
const origin = "http://dinar.test";

async function serveFiles(route) {
  const url = new URL(route.request().url());
  if (url.origin !== origin) return route.abort();
  let routePath = url.pathname;
  if (routePath.endsWith("/")) routePath += "index.html";
  if (!/^\/(?:catalog\/|assets\/|index\.html$|logo\.png$|favicon)/.test(routePath)) return route.abort();
  const file = path.resolve(root, "." + routePath);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "" });
  return route.fulfill({ path: file });
}

async function verify(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block" });
  await context.route("**/*", serveFiles);
  try {
    const page = await context.newPage();
    const category = page.locator("#category");
    const query = page.locator("#enhanced-search");
    const sort = page.locator("#order");
    const skus = () => page.locator(".mini-sku").allTextContents();

    // The static sections are the source of truth, including after new models are added.
    const raw = await context.newPage();
    await raw.route("**/assets/catalog-enhanced.js*", route => route.abort());
    await raw.goto(origin + "/catalog/");
    for (const group of ["aksessuary", "furnitura", "ezhednevniki", "perenoska", "styazhki"]) {
      const expected = await raw.locator("#" + group).evaluate(anchor => {
        const area = anchor.matches("section") ? anchor : anchor.nextElementSibling;
        return Array.from(area.querySelectorAll(".catalog-product-meta span:first-child"),
          span => span.textContent.replace("Артикул:", "").trim());
      });
      await page.goto(origin + "/catalog/#" + group);
      await page.waitForFunction(key => document.querySelector("#category")?.value === key, group);
      assert.deepEqual((await skus()).sort(), expected.sort(), group);
    }
    await raw.close();

    await page.goto(origin + "/catalog/?order=sku#ezhednevniki");
    assert.equal(await sort.inputValue(), "sku");
    const before = await skus();
    assert.ok(before.includes("054"));
    await page.locator(".mini-product[href*='/054-']").click();
    await page.goBack();
    assert.equal(await category.inputValue(), "ezhednevniki");
    assert.equal(await sort.inputValue(), "sku");
    assert.deepEqual(await skus(), before);

    await query.fill("А5");
    const matching = await skus();
    assert.ok(matching.includes("054") && !matching.includes("041"));
    for (const alias of ["A5", "A-5", "а 5"]) {
      await query.fill(alias);
      assert.deepEqual(await skus(), matching);
    }
    const shared = await context.newPage();
    await shared.goto(page.url());
    assert.deepEqual(await shared.locator(".mini-sku").allTextContents(), matching);
    await shared.close();
    await query.fill("private-input@example.test");
    assert.ok(!decodeURIComponent(page.url()).includes("private-input"));
    await page.reload();
    assert.equal(await query.inputValue(), "private-input@example.test");

    await page.locator("#reset").click();
    assert.equal(await category.inputValue(), "");
    assert.equal(await sort.inputValue(), "category");
    assert.ok(await page.locator(".mini-product img").evaluateAll(images =>
      images.length > 0 && images.every(img => img.loading === "lazy" && img.srcset.includes("/catalog-thumbs/"))));
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    for (const width of [390, 1440]) await verify(browser, width);
    console.log("PASS catalog links, native history, format aliases and thumbnails on phone and desktop");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
