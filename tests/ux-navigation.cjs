"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(__dirname, "..");
const origin = process.env.UX_LIVE === "1" ? "https://dinarcraft.ru" : "https://www.dinarcraft.ru";
const articles = JSON.parse(fs.readFileSync(path.join(root,"assets/search-index.json"),"utf8"));
const products = articles.filter(entry => entry.type === "product");
async function setup(browser,width){
  const context = await browser.newContext({viewport:{width,height:844},serviceWorkers:"block"});
  await context.route("**/*",route=>{
    const url = new URL(route.request().url());
    if(url.origin !== origin || route.request().method() !== "GET") return route.abort();
    if(process.env.UX_LIVE === "1") return route.continue();
    let relative = url.pathname.endsWith("/") ? url.pathname+"index.html" : url.pathname;
    const file = path.resolve(root,"."+relative);
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)) return route.fulfill({status:404,body:"Not found"});
    return route.fulfill({path:file});
  });
  return context;
}
async function checkPrivacy(page){
  await page.waitForSelector(".analytics-settings",{state:"attached"});
  const deny = page.locator('.analytics-choice button[data-choice="deny"]');
  if(await deny.isVisible()) await deny.click();
  assert.equal(await page.locator('script[src*="mc.yandex"]').count(),0);
  assert.deepEqual(await page.evaluate(()=>[Object.keys(localStorage).filter(k=>!k.startsWith('site_analytics_')),Object.keys(sessionStorage).filter(k=>k!=='site_analytics_optout_v2'),typeof window.ym]),[[],[],"undefined"]);
}
async function checkProducts(browser){
  const context = await setup(browser,1440);
  let page = await context.newPage();
  const errors = [];
  page.on("pageerror",error=>errors.push(String(error)));
  for (const product of products) {
    await page.goto(origin+product.url,{waitUntil:"domcontentloaded"});
    await checkPrivacy(page);
    const hero = await page.locator('.product-hero').innerText();
    assert.equal((hero.match(/30\s*000/g) || []).length,product.sku === '087' ? 0 : 1,product.sku);
    const button = page.locator('a[href="/#contacts"],a[href="#contacts"]').filter({hasText:/расч[её]т|рассчитать|обсудить/i}).first();
    await button.click();
    const dialog = page.locator("dialog.enquiry-dialog");
    assert.ok(await dialog.isVisible(),product.sku);
    assert.ok((await dialog.locator(".enquiry-context").textContent()).includes(product.sku),product.sku);
    const mail = decodeURIComponent(await dialog.locator(".enquiry-email").getAttribute("href"));
    assert.ok(mail.includes(product.url) && mail.includes(product.sku==="066" ? "Количество комплектов:" : "Количество:"),product.sku);
    assert.ok((await dialog.locator(".enquiry-copy").textContent()).includes("запрос"));
    const telegram = new URL(await dialog.locator('a[href^="https://t.me/"]').getAttribute("href"));
    assert.ok(telegram.searchParams.get("text").includes(product.sku));
    await dialog.locator(".enquiry-close").click();
    assert.ok(await page.locator('.nav-links a[href="/reviews/"]').count());
  }
  await checkPrivacy(page);
  assert.deepEqual(errors,[]);
  console.log("PASS all",products.length,"product enquiry flows and menus");
  await context.close();
}
async function checkNavigation(browser,width){
  const context = await setup(browser,width);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror",error=>errors.push(String(error)));
  await page.goto(origin+"/");
  await page.locator('.analytics-choice').waitFor();
  await checkPrivacy(page);
  assert.ok(await page.locator('.enquiry-dock').isVisible());
  const header = page.locator(".nav");
  assert.ok(await header.locator(".site-search-button").isVisible());
  await header.locator(".site-search-button").click();
  await page.locator("#site-search-input").fill("бирки для сумок");
  await page.locator('.site-search-result[href*="/081-"]').waitFor();
  await page.keyboard.press("Escape");
  if(width<820){
    await header.locator(".nav-toggle").click();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    assert.equal(await header.locator(".nav-toggle").evaluate(el=>document.activeElement===el),true);
  }
  await page.goto(origin+"/catalog/");
  const q = page.locator("#enhanced-search");
  await page.evaluate(()=>loadDinarSearchIndex());
  for (const [word,expected] of [["брелки",["075","086","087"]],["брелоки",["075","086","087"]],["ручки для сумок",["059","062","067"]],["шильды",["081"]],["капхолдер для стакана",["047","069","073"]],["200 кожаных бирок с логотипом",["081"]],["бирки с тиснением",["081"]]]) {
    await q.fill(word);
    assert.deepEqual(await page.locator(".mini-sku").allTextContents(),expected,word);
  }
  await q.fill("081");
  await page.locator("#single-enquiry").click();
  assert.match(await page.locator(".enquiry-preview p").textContent(),/Артикул 081/);
  await page.keyboard.press("Escape");
  await q.fill("бирки для сумок");
  assert.ok(await page.locator('.mini-product[href*="/081-"]').count());
  await q.fill("неизвестныйтовар");
  assert.ok(await page.locator("#catalog-empty").isVisible());
  assert.equal(await page.locator(".catalog-category-card:visible").count(),0);
  await page.locator('#catalog-empty a[href="/catalog/"]').click();
  assert.equal(await page.locator('.mini-product').count(),products.length);
  assert.equal(await page.locator('.mini-price').count(),44);
  await page.locator("#category").selectOption("birki");
  await page.locator('.mini-product[href*="/081-"]').click();
  await page.locator(".page-hero a").filter({hasText:"К разделу каталога"}).click();
  await page.waitForURL("**/catalog/#birki");
  assert.equal(await page.locator("#category").inputValue(),"birki");
  const cols=await page.locator(".mini-grid").first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
  if(width<701) assert.equal(cols,1); // The only matching card uses the whole row.
  await page.goto(origin+"/articles/");
  const search = page.locator("#article-search");
  await search.fill("стоимость");
  assert.ok((await page.locator(".article-card:visible").count())>=2);
  await search.fill("тиснение");
  assert.ok(await page.locator('.article-card[href*="brendirovanie-izdeliy"]:visible').count());
  await search.fill("бирки");
  await page.locator('.article-card[href*="birki-dlya-sumok"]:visible').click();
  const contents = page.locator(".article-toc-disclosure");
  if (!await contents.evaluate(el=>el.open)) await contents.locator("summary").click();
  await contents.locator('a[href^="#"]').last().click();
  await page.waitForURL(/#brief$/);
  await page.locator(".article-directory-return a").click();
  await page.waitForURL("**/articles/");
  assert.equal(await page.locator("#article-search").inputValue(),"");
  assert.equal(await page.locator(".article-card:visible").count(),17);
  await page.goto(origin+"/articles/brendirovanie-izdeliy-iz-naturalnoy-kozhi/");
  if(width<1001){
    const jump = page.locator(".article-contents-return").first();
    await jump.click();
    assert.equal(await page.locator(".article-toc-disclosure").evaluate(el=>el.open),true);
    await page.locator('.article-toc a[href="#kozha"]').click();
    await page.waitForTimeout(500);
    assert.equal(new URL(page.url()).hash,"#kozha");
  }
  for(const route of ["/","/catalog/","/catalog/081-hlyastiki-birki-kozha/","/articles/","/services/","/cooperation/"]){
    await page.goto(origin+route);
    await checkPrivacy(page);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),route+" at "+width);
  }
  await checkPrivacy(page);
  assert.deepEqual(errors,[]);
  console.log("PASS search, history, mobile catalog/TOC and no overflow",width);
  await context.close();
}
(async()=>{
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try {
    await Promise.all([checkProducts(browser),...([320,390,820,1024,1440].map(width=>checkNavigation(browser,width)))]);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
