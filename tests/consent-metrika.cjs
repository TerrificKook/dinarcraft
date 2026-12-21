"use strict";

// Run: node tests/consent-metrika.cjs path/to/consent-metrika.js
// Requires playwright (or PLAYWRIGHT_MODULE pointing to its package directory).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const modulePath = path.resolve(process.argv[2] || "consent-metrika.js");
const source = fs.readFileSync(modulePath, "utf8");
const declaration = source.match(/const config = (\{[^\r\n]+\});/);
assert(declaration, "Site configuration is present");
const config = vm.runInNewContext(`(${declaration[1]})`);
assert.equal(config.enabled, true, "Consent controller must be available");
const testSource = source;
const origin = `https://${config.hosts[0]}`;
const indexUrl = `${origin}/`;
const goalPath = config.contentPaths[0] || "/site-final/gallery.html";
const fixture = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Проверка сайта</title><script src="/test-consent.js" defer></script></head><body><a id="contact" href="tel:+74950000000" onclick="event.preventDefault()"><span>Позвонить</span></a><a id="email" href="mailto:public@example.test" onclick="event.preventDefault()">Email</a><a id="telegram" href="https://t.me/mrdinar" onclick="event.preventDefault()">Telegram</a><a id="max" href="https://max.ru/u/public" onclick="event.preventDefault()">MAX</a><a id="section" href="#contacts" onclick="event.preventDefault()">Контакты</a><button id="copy">Копировать</button><a id="content" href="${goalPath}" ${config.contentPaths.length ? "" : "data-photo"} onclick="event.preventDefault()">Материал</a><input id="private" value="private-sentinel@example.test"><footer></footer></body></html>`;
const fakeTag = `(() => { const prior = window.ym; const queued = prior && prior.a || []; window.__ymCalls = window.__ymCalls || []; window.ym = (...args) => window.__ymCalls.push(args); for (const args of queued) window.ym(...args); })();`;
let passed = 0;
let failed = 0;
let browser;

function check(name, fn) {
  return Promise.resolve().then(fn).then(() => { passed++; console.log(`PASS ${name}`); }, error => {
    failed++; console.error(`FAIL ${name}: ${error.message}`);
  });
}

async function setup(options = {}) {
  const context = await browser.newContext({ serviceWorkers: "block", ...options });
  const requests = [];
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === "mc.yandex.ru") {
      requests.push(request.url());
      if (options.blockTag) return route.abort();
      if (options.delayTag) await new Promise(resolve => setTimeout(resolve, 500));
      return route.fulfill({ status: 200, contentType: "application/javascript", body: fakeTag });
    }
    if (url.hostname === config.hosts[0]) {
      if (url.pathname === "/test-consent.js") return route.fulfill({ status: 200, contentType: "application/javascript", body: testSource });
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fixture });
    }
    return route.abort();
  });
  const page = await context.newPage();
  return { context, page, requests };
}

async function calls(page, kind) {
  return page.evaluate(kind => (window.__ymCalls || []).filter(call => call[1] === kind), kind);
}

async function allow(page) {
  await page.getByRole("button", { name: "Разрешить аналитику" }).click();
  await page.waitForFunction(() => (window.__ymCalls || []).some(call => call[1] === "hit"));
}

(async () => {
  if (process.env.CHROMIUM_PATH) browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  else try { browser = await chromium.launch({ channel: "chrome", headless: true }); }
  catch { browser = await chromium.launch({ headless: true }); }

  await check("before choice and denial: zero tag requests", async () => {
    const { context, page, requests } = await setup();
    await page.goto(indexUrl);
    assert.equal(requests.length, 0);
    await page.getByRole("button", { name: "Без аналитики" }).click();
    assert.equal(requests.length, 0);
    assert.equal(await page.evaluate(id => window[`disableYaCounter${id}`], config.counterId), true);
    await context.close();
  });

  await check("allow: one init and hit, masked input, real goal IDs", async () => {
    const { context, page, requests } = await setup();
    await page.goto(indexUrl);
    await allow(page);
    assert.equal(requests.length, 1);
    assert.equal((await calls(page, "init")).length, 1);
    assert.equal((await calls(page, "hit")).length, 1);
    assert.equal((await calls(page, "init"))[0][0], config.counterId);
    const options = (await calls(page, "init"))[0][2];
    assert.equal(options.webvisor, false);
    assert.equal(options.clickmap, false);
    assert.equal(options.trackLinks, false);
    assert.equal(options.disableYtm, true);
    assert.equal(await page.locator("#private").evaluate(el => el.classList.contains("ym-disable-keys") && el.classList.contains("ym-hide-content")), true);
    await page.locator("#contact").click();
    if (config.contactGoal) assert.equal((await calls(page, "reachGoal"))[0][2], config.contactGoal);
    else assert.equal((await calls(page, "reachGoal")).length, 0);
    await page.locator("#content").click();
    assert.equal((await calls(page, "reachGoal")).at(-1)[2], config.contentGoal);
    await page.evaluate(() => {
      const input = document.createElement("textarea");
      input.id = "late-private";
      document.body.appendChild(input);
    });
    await page.waitForFunction(() => document.querySelector("#late-private")?.classList.contains("ym-disable-keys"));
    await context.close();
  });

  await check("allowed UTM and yclid survive sanitized hit", async () => {
    const { context, page } = await setup();
    await page.goto(`${indexUrl}?utm_source=%D1%8F%D0%BD%D0%B4%D0%B5%D0%BA%D1%81&utm_medium=cpc&yclid=abc-123`);
    await allow(page);
    const hit = (await calls(page, "hit"))[0];
    assert.match(hit[2], /utm_source=%D1%8F/);
    assert.match(hit[2], /yclid=abc-123/);
    await context.close();
  });

  await check("Direct metadata is removed after consent and yclid survives", async () => {
    const { context, page, requests } = await setup();
    await page.goto(`${indexUrl}?utm_medium=cpc&yclid=abc-123&etext=synthetic&utm_term=#contacts`);
    assert.equal(requests.length, 0);
    assert.equal(new URL(page.url()).searchParams.get("etext"), "synthetic");
    await allow(page);
    const address = new URL(page.url());
    const hit = new URL((await calls(page, "hit"))[0][2]);
    for (const url of [address, hit]) {
      assert.equal(url.searchParams.get("yclid"), "abc-123");
      assert.equal(url.searchParams.get("utm_medium"), "cpc");
      assert.equal(url.searchParams.has("etext"), false);
      assert.equal(url.searchParams.has("utm_term"), false);
    }
    assert.equal(address.hash, "#contacts");
    await page.locator("#contact").click();
    assert.deepEqual((await calls(page, "reachGoal")).map(call => [call[2], call[3].channel]), [[config.contactGoal, "phone"]]);
    await context.close();
  });

  await check("identical Direct tags are normalized after consent only", async () => {
    const { context, page, requests } = await setup();
    const query = "?utm_source=yandex&utm_medium=cpc&yclid=qa&yclid=qa&utm_source=yandex";
    await page.goto(indexUrl + query);
    assert.equal(page.url(), indexUrl + query);
    assert.equal(requests.length, 0);
    await allow(page);
    const clean = indexUrl + "?utm_source=yandex&utm_medium=cpc&yclid=qa";
    assert.equal(page.url(), clean);
    assert.deepEqual((await calls(page, "hit")).map(call => call[2]), [clean]);
    await context.close();
  });

  await check("open counts separately without draft data, only with consent", async () => {
    const { context, page, requests } = await setup();
    await page.goto(indexUrl);
    const open = () => page.evaluate(() => {
      const dialog = document.createElement("dialog");
      dialog.className = "enquiry-dialog";
      dialog.textContent = "private-sentinel";
      document.body.append(dialog);
      dialog.showModal();
      dialog.dispatchEvent(new Event("dinar:contacts-open", { bubbles: true }));
      dialog.close();
      dialog.remove();
    });
    await open();
    assert.equal(requests.length, 0);
    await allow(page);
    await open();
    assert.deepEqual(await calls(page, "reachGoal"), [[config.counterId, "reachGoal", "contact_open", { page: "/" }]]);
    await context.close();
  });

  await check("first consent on sample restores only validated same-site Direct parameters", async () => {
    const { context, page, requests } = await setup();
    const sample = origin + "/catalog/081-hlyastiki-birki-kozha/";
    const referer = origin + "/catalog/shildy-birdekel-kozha/?utm_source=yandex&utm_medium=cpc&utm_campaign=leather_tags_dec26&yclid=abc-123&etext=qa&utm_term=&utm_content=&match_type=";
    await page.goto(sample, { referer });
    assert.equal(requests.length, 0);
    await allow(page);
    assert.equal(page.url(), sample);
    assert.deepEqual((await calls(page, "hit")).map(call => call[2]), [
      sample + "?utm_source=yandex&utm_medium=cpc&utm_campaign=leather_tags_dec26&yclid=abc-123"
    ]);
    await page.goto(sample, { referer });
    await page.waitForFunction(() => window.__ymCalls?.length);
    assert.equal((await calls(page, "hit"))[0][2], sample);
    await context.close();
  });

  await check("foreign, duplicate and private referrers cannot supply campaign data", async () => {
    const query = "/catalog/?utm_source=yandex&utm_medium=cpc&yclid=test";
    for (const referer of ["https://example.org" + query, origin + query + "&yclid=two", origin + query + "&email=private"]) {
      const { context, page } = await setup();
      await page.goto(indexUrl, { referer });
      await allow(page);
      assert.equal((await calls(page, "hit"))[0][2], indexUrl);
      await context.close();
    }
  });

  await check("unknown or personal query: no tag request", async () => {
    const { context, page, requests } = await setup();
    await page.goto(`${indexUrl}?email=private-sentinel%40example.test`);
    await page.getByRole("button", { name: "Разрешить аналитику" }).click();
    assert.equal(requests.length, 0);
    await context.close();
  });

  await check("Direct metadata does not bypass rejection of unknown or duplicate URL parameters", async () => {
    const { context, page, requests } = await setup();
    for (const query of ["etext=synthetic&email=private-sentinel%40example.test", "etext=first&etext=second", "utm_term=&utm_term=leather"]) {
      await page.goto(`${indexUrl}?${query}`);
      if (await page.getByRole("button", { name: "Разрешить аналитику" }).isVisible()) {
        await page.getByRole("button", { name: "Разрешить аналитику" }).click();
      }
      assert.equal(requests.length, 0);
      assert.equal(new URL(page.url()).search.slice(1), query);
    }
    await context.close();
  });

  await check("failed localStorage write after allow stops live counter", async () => {
    const { context, page, requests } = await setup();
    await page.goto(indexUrl);
    await allow(page);
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "site_analytics_choice_v2") throw new Error("storage failed");
        return original.call(this, key, value);
      };
    });
    await page.getByRole("button", { name: "Настройки аналитики" }).click();
    await page.getByRole("button", { name: "Без аналитики" }).click();
    assert.equal(await page.evaluate(id => window[`disableYaCounter${id}`], config.counterId), true);
    assert.equal((await calls(page, "destruct")).length, 1);
    const count = (await calls(page, "reachGoal")).length;
    await page.locator("#contact").click();
    assert.equal((await calls(page, "reachGoal")).length, count);
    await page.reload();
    assert.equal(requests.length, 1);
    await context.close();
  });

  await check("cross-tab revoke calls destruct in both tabs", async () => {
    const { context, page } = await setup();
    await page.goto(indexUrl);
    await allow(page);
    const other = await context.newPage();
    await other.goto(indexUrl);
    await other.waitForFunction(() => (window.__ymCalls || []).some(call => call[1] === "hit"));
    await page.getByRole("button", { name: "Настройки аналитики" }).click();
    await page.getByRole("button", { name: "Без аналитики" }).click();
    await other.waitForFunction(id => window[`disableYaCounter${id}`] === true, config.counterId);
    assert.equal((await calls(other, "destruct")).length, 1);
    await context.close();
  });

  await check("expired or older consent requires a new choice", async () => {
    const { context, page, requests } = await setup();
    await page.addInitScript(() => localStorage.setItem("site_analytics_choice_v2", JSON.stringify({ status: "allow", version: 1, at: Date.now() - 1000, until: Date.now() + 100000 })));
    await page.goto(indexUrl);
    assert.equal(requests.length, 0);
    await page.getByRole("button", { name: "Разрешить аналитику" }).waitFor();
    await context.close();
  });

  await check("mobile consent and contact remain operable", async () => {
    const { context, page } = await setup({ viewport: { width: 390, height: 844 }, isMobile: true });
    await page.goto(indexUrl);
    assert.equal(await page.locator("#contact").isVisible(), true);
    await page.getByRole("button", { name: "Без аналитики" }).click();
    assert.equal(await page.locator("#contact").isVisible(), true);
    await context.close();
  });

  await check("without JavaScript, contact is still visible", async () => {
    const { context, page, requests } = await setup({ javaScriptEnabled: false });
    await page.goto(indexUrl);
    assert.equal(await page.locator("#contact").isVisible(), true);
    assert.equal(requests.length, 0);
    await context.close();
  });

  await check("all contact channels fire once; section and copy are not contacts", async () => {
    const { context, page } = await setup();
    await page.goto(indexUrl); await allow(page);
    for (const [id, channel] of [['contact','phone'],['email','email'],['telegram','telegram'],['max','max']]) {
      const before = (await calls(page,'reachGoal')).length;
      await page.locator(id === 'contact' ? '#contact span' : '#'+id).click();
      const list = await calls(page,'reachGoal');
      assert.equal(list.length,before+1);
      assert.equal(list.at(-1)[2],config.contactGoal);
      assert.deepEqual(list.at(-1)[3],{channel,page:'/'});
    }
    const before=(await calls(page,'reachGoal')).length;
    await page.locator('#section').click();await page.locator('#copy').click();
    assert.equal((await calls(page,'reachGoal')).length,before);
    await context.close();
  });

  await check("duplicate controller does not duplicate init, hit or contact", async () => {
    const {context,page,requests}=await setup();
    await page.goto(indexUrl);await allow(page);
    await page.addScriptTag({content:testSource});
    await page.locator('#contact span').click();
    assert.equal(requests.length,1);
    assert.equal((await calls(page,'init')).length,1);
    assert.equal((await calls(page,'hit')).length,1);
    assert.equal((await calls(page,'reachGoal')).length,1);
    await context.close();
  });

  await check("repeat visit retains valid choice and sends one visit",async()=>{
    const {context,page,requests}=await setup();
    await page.goto(indexUrl);await allow(page);await page.reload();
    await page.waitForFunction(()=>(window.__ymCalls||[]).some(c=>c[1]==='hit'));
    assert.equal(requests.length,2);
    assert.equal((await calls(page,'hit')).length,1);
    assert.equal(await page.locator('.analytics-choice').count(),0);
    await context.close();
  });

  await check("new advertising URL and native debug work",async()=>{
    const {context,page,requests}=await setup();
    await page.goto(indexUrl+'?utm_source=yandex&utm_medium=cpc&utm_campaign=dc_diaries_restart_2026-10-07&utm_content=1922012450670516086&yclid=123456789012345678901234567890&match_type=rm&_ym_debug=2');
    await allow(page);
    const hit=(await calls(page,'hit'))[0];const url=new URL(hit[2]);
    assert.equal(url.searchParams.get('utm_content'),'1922012450670516086');
    assert.equal(url.searchParams.get('yclid'),'123456789012345678901234567890');
    assert.equal(requests.length,1);
    await context.close();
  });

  await check("unavailable storage blocks collection even with a stale allow",async()=>{
    const {context,page,requests}=await setup();
    await page.addInitScript(()=>{
      localStorage.setItem('site_analytics_choice_v2',JSON.stringify({status:'allow',version:3,at:Date.now()-1000,until:Date.now()+100000}));
      Storage.prototype.setItem=function(){throw new Error('blocked writes');};
      Storage.prototype.removeItem=function(){throw new Error('blocked writes');};
    });
    await page.goto(indexUrl);
    await page.getByRole('button',{name:'Разрешить аналитику'}).waitFor();
    await page.getByRole('button',{name:'Разрешить аналитику'}).click();
    assert.equal(requests.length,0);
    assert.equal(await page.locator('.analytics-error').isVisible(),true);
    await context.close();
  });

  await check("expired current consent requires a new choice",async()=>{
    const {context,page,requests}=await setup();
    await page.addInitScript(()=>localStorage.setItem('site_analytics_choice_v2',JSON.stringify({status:'allow',version:3,at:Date.now()-10000,until:Date.now()-1})));
    await page.goto(indexUrl);await page.getByRole('button',{name:'Разрешить аналитику'}).waitFor();
    assert.equal(requests.length,0);await context.close();
  });

  await check("SDK blocker does not prevent contact access or trigger fallback delivery",async()=>{
    const {context,page,requests}=await setup({blockTag:true});
    await page.goto(indexUrl);await page.getByRole('button',{name:'Разрешить аналитику'}).click();
    await page.waitForFunction(id=>window[`disableYaCounter${id}`]===true,config.counterId);
    await page.locator('#contact').click();
    assert.equal(requests.length,1);
    assert.equal((await calls(page,'reachGoal')).length,0);
    assert.equal(await page.locator('#contact').isVisible(),true);
    await context.close();
  });

  await check("old refusal is preserved without initializing analytics",async()=>{
    const {context,page,requests}=await setup();
    await page.addInitScript(()=>localStorage.setItem('site_analytics_choice_v2',JSON.stringify({status:'deny',version:2,at:Date.now()-1000,until:Date.now()+100000})));
    await page.goto(indexUrl);
    assert.equal(requests.length,0);assert.equal(await page.locator('.analytics-choice').count(),0);
    await context.close();
  });

  await browser.close();
  console.log(`RESULT ${path.basename(modulePath)} ${passed} passed, ${failed} failed; transport mocked, no real delivery asserted`);
  if (failed) process.exitCode = 1;
})().catch(async error => {
  console.error(error);
  await browser?.close();
  process.exitCode = 1;
});
