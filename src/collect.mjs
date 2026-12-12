import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";
import { buildGoogleHotelsUrl, buildPriceDetailUrl } from "./google-hotels-url.mjs";
import { parseGoogleHotelPrices } from "./parse-google-hotels.mjs";
import { collectMarriottRate } from "./marriott.mjs";
import { launchMarriottSession } from "./marriott-browser.mjs";
import { sanitizeDiagnosticUrl } from "./marriott-artifacts.mjs";
import { readGoogleSearchEvidence, validateSearchEvidence } from './google-search-evidence.mjs';
import { collectOtaChecks } from './ota.mjs';
import {mergeOtaAttempts} from './ota-status.mjs';
import {inspectMarriottPrecision} from './marriott-precision.mjs';
import {verifyStay} from './brg-verifier.mjs';

const root = path.resolve(import.meta.dirname, "..");
const config = JSON.parse(await fs.readFile(path.join(root, "config/stays.json"), "utf8"));
const officialOnly = process.env.MARRIOTT_ONLY === "1" || config.monitoringMode === "official-rebooking";
const requestedIds = new Set((process.env.STAY_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean));
const stays = requestedIds.size
  ? config.stays.filter((stay) => requestedIds.has(stay.id))
  : config.stays;
if (!stays.length) throw new Error("STAY_IDS와 일치하는 호텔이 없습니다.");
const dataDir = process.env.MARRIOTT_COLLECTION_DATA_DIR ? path.resolve(process.env.MARRIOTT_COLLECTION_DATA_DIR) : path.join(root, "data");
const historyPath = path.join(dataDir, "history.json");
const marriottStatusPath = path.join(dataDir, "marriott-status.json");
const googleStatusPath = path.join(dataDir, "google-status.json");
const otaStatusPath = path.join(dataDir, "ota-status.json");
const artifactRoot = path.join(root, "artifacts", new Date().toISOString().slice(0, 10));
let otaBrowser = null;
let otaContext = null;
if (process.env.OTA_CDP_URL && process.env.SKIP_OTA !== '1' && !officialOnly) {
  try {
    otaBrowser = await chromium.connectOverCDP(process.env.OTA_CDP_URL, {timeout:15000,noDefaults:true});
    // Owned tabs only; each offer must independently prove guest-public access.
    otaContext = otaBrowser.contexts()[0] ?? null;
    console.log(`OTA browser: dedicated Chrome CDP · ${otaBrowser.version()}`);
  } catch { console.log('OTA dedicated Chrome connection failed; using isolated Google context instead.'); }
}

function marriottArtifactDir(stayId, attempt) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  return path.join(root, "artifacts", "marriott", timestamp, stayId);
}

async function krwRates() {
  const currencies = [...new Set(stays.map((stay) => stay.booked.currency))];
  const rates = {};
  const dates = {};
  const errors = {};
  await Promise.all(currencies.map(async (currency) => {
    if (currency === "KRW") {
      rates[currency] = 1;
      return;
    }
    try {
      const response = await fetch(`https://api.frankfurter.app/latest?from=${currency}&to=KRW`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`FX HTTP ${response.status}`);
      const data = await response.json();
      rates[currency] = data.rates.KRW;
      dates[currency] = data.date;
    } catch (error) {
      rates[currency] = config.fallbackKrwPerUnit[currency];
      errors[currency] = error.message;
    }
  }));
  return { rates, dates, source: Object.keys(errors).length ? "frankfurter.app+fallback" : "frankfurter.app", errors };
}

async function selectDisplayCurrency(page, currency) {
  const labels = {
    EUR: /^EuroEUR$/,
    JPY: /^Japanese YenJPY$/,
    KRW: /^South Korean WonKRW$/
  };
  const currencyButton = page.locator("button:visible").filter({ hasText: /Currency/ }).first();
  await currencyButton.waitFor({ timeout: 30000 });
  if ((await currencyButton.innerText()).includes(currency)) return;
  await currencyButton.click();
  await page.getByText(labels[currency]).first().click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.waitForFunction((targetCurrency) => {
    const text = document.body.innerText.replaceAll("\u200b", "");
    return text.includes(`Currency${targetCurrency}`);
  }, currency, { timeout: 15000 });
}

async function selectTaxIncludedStayTotal(page, nights) {
  const priceButton = page.locator('button[aria-label^="Price displayed"]:visible').first();
  await priceButton.waitFor({ timeout: 30000 });
  await priceButton.click();
  const dialog = page.locator('[role="dialog"]:visible').filter({ hasText: /Price displayed/ }).last();
  await dialog.waitFor({ timeout: 10000 });
  const option = dialog.getByRole("radio").filter({ hasText: /^Stay total/ }).first();
  await option.click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('button[aria-label^="Price displayed"]')]
      .find((element) => element.getBoundingClientRect().width > 0);
    return /Stay total/i.test(`${button?.getAttribute("aria-label")} ${button?.textContent}`);
  }, null, { timeout: 10000 });
  return {
    mode: "stay-total",
    amountBasis: "tax-included",
    taxEvidence: `Google Hotels Stay total · Price for ${nights} night${nights === 1 ? "" : "s"} with taxes + fees`
  };
}

async function inspectGooglePage(page, stay) {
  const title = await page.title().catch(() => "");
  const body = await page.locator("body").innerText().catch(() => "");
  const normalized = body.replace(/\\s+/g, " ").trim();
  const lower = normalized.toLowerCase();
  let state = "unknown";
  if (/before you continue|consent|accept all|동의/.test(lower)) state = "consent";
  else if (/unusual traffic|captcha|access denied|our systems have detected unusual/.test(lower)) state = "blocked";
  else if (normalized.includes(stay.hotel)) state = "hotel-result";
  else if (/no results|did not match|찾을 수 없습니다|결과가 없습니다/.test(lower)) state = "empty";
  return {
    state,
    title,
    url: page.url(),
    bodySample: normalized.slice(0, 500)
  };
}

async function collectStay(browser, stay, fx) {
  const context = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const page = await context.newPage();
  const currency = stay.booked.currency;
  const searchUrl = buildGoogleHotelsUrl(stay, currency);
  try {
    await page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByText(stay.hotel, { exact: true }).first().waitFor({ timeout: 30000 });
    const hotelName = page.getByText(stay.hotel, { exact: true }).first();
    const href = await hotelName.evaluate((element) => {
      let current = element;
      while (current && current !== document.body) {
        const priceLink = current.querySelector?.('a[aria-label^="Prices starting"]');
        if (priceLink?.getAttribute("href")) return priceLink.getAttribute("href");
        current = current.parentElement;
      }
      return null;
    });
    const alreadyOnDetail = await page.getByText("Prices", { exact: true }).first().isVisible().catch(() => false);
    if (!href && !alreadyOnDetail) throw new Error("호텔 상세 링크를 찾지 못했습니다.");
    const detailUrl = buildPriceDetailUrl(searchUrl, href ?? page.url());
    await page.goto(detailUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByText("Prices", { exact: true }).first().waitFor({ timeout: 30000 });
    const searchEvidence = await readGoogleSearchEvidence(page);
    const conditionChecks = validateSearchEvidence(searchEvidence, stay);
    if (!conditionChecks.dateConfirmed || !conditionChecks.occupancyConfirmed) throw new Error('Google 검색조건 미확인/불일치: 날짜·연도·성인·아동 수를 확인하지 못했습니다.');
    await selectDisplayCurrency(page, currency);
    const display = await selectTaxIncludedStayTotal(page, Math.round((Date.parse(stay.checkOut) - Date.parse(stay.checkIn)) / 86400000));
    await page.waitForFunction((targetCurrency) => {
      const patterns = {
        KRW: /(?:₩|KRW\s?)[\d,]+/i,
        EUR: /(?:€|EUR\s?)[\d,]+/i,
        JPY: /(?:¥|￥|JPY\s?)[\d,]+/i
      };
      const lines = document.body.innerText.split(/\r?\n/);
      const start = lines.findIndex((line) => /Sponsored.*Featured options/i.test(line));
      const end = lines.findIndex((line, index) => index > start && /^All options$/i.test(line.trim()));
      const roomPrices = lines.slice(Math.max(0, start), end > start ? end : lines.length).join("\n");
      return start >= 0 && patterns[targetCurrency].test(roomPrices);
    }, currency, { timeout: 30000 });
    const text = await page.locator("body").innerText();
    const prices = parseGoogleHotelPrices(text, stay, currency, display);
    const bookedKrw = Math.round(stay.booked.total * fx.rates[stay.booked.currency]);
    const displayedCandidate = prices.exactCandidate ?? prices.freeCancellation ?? prices.lowestProvider;
    if (!displayedCandidate) throw new Error("가격 후보를 찾지 못했습니다.");
    const candidate = prices.exactCandidate ?? prices.freeCancellation;
    const otaChecks = process.env.SKIP_OTA === '1' ? [] : await collectOtaChecks(context, page, stay, otaContext ?? context);
    const addKrwReference = (rate) => rate ? { ...rate, totalKrw: Math.round(rate.totalAmount * fx.rates[currency]) } : rate;
    return {
      id: stay.id,
      status: "ok",
      hotel: stay.hotel,
      detailUrl,
      bookedKrw,
      bookedAmount: stay.booked.total,
      bookedRoomSubtotal: stay.booked.roomSubtotal,
      bookedCurrency: stay.booked.currency,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      adults: stay.adults,
      ...prices,
      ...conditionChecks,
      searchEvidence,
      otaChecks,
      capturedAt: new Date().toISOString(),
      providers: prices.providers.map(addKrwReference),
      roomRates: prices.roomRates.map(addKrwReference),
      lowestProvider: addKrwReference(prices.lowestProvider),
      freeCancellation: addKrwReference(prices.freeCancellation),
      exactCandidate: addKrwReference(prices.exactCandidate),
      candidateKind: prices.exactCandidate ? "exact" : prices.freeCancellation ? "free-cancel-review" : "headline-review",
      candidateSavingsAmount: candidate?.amountBasis === 'pre-tax' ? stay.booked.roomSubtotal - candidate.totalAmount : null,
      candidateSavingsKrw: candidate?.amountBasis === 'pre-tax' ? Math.round((stay.booked.roomSubtotal - candidate.totalAmount) * fx.rates[currency]) : null
    };
  } catch (error) {
    await fs.mkdir(artifactRoot, { recursive: true });
    await page.screenshot({ path: path.join(artifactRoot, `${stay.id}.png`), fullPage: true }).catch(() => {});
    const diagnostics = await inspectGooglePage(page, stay);
    if (/검색조건/.test(error.message)) diagnostics.state = 'search-conditions-unverified';
    return { id: stay.id, status: "error", hotel: stay.hotel, searchUrl, error: error.message, diagnostics };
  } finally {
    await context.close();
  }
}

await fs.mkdir(path.dirname(historyPath), { recursive: true });
const collectMarriott = process.env.SKIP_MARRIOTT !== "1";
const googleBrowser = officialOnly ? null : await chromium.launch({
  headless: process.env.PLAYWRIGHT_HEADFUL !== "1"
});
const fx = await krwRates();
const results = [];
for (const stay of stays) {
  console.log(`Checking ${stay.hotel}...`);
  let result = officialOnly
    ? { id: stay.id, hotel: stay.hotel, status: "not-collected", error: "공식가만 갱신한 실행입니다. Google은 최근 수집 시각을 참고하세요." }
    : await collectStay(googleBrowser, stay, fx);
  if (result.status === "error") {
    console.log(`Retrying ${stay.hotel} after: ${result.error.split("\n")[0]}`);
    result = await collectStay(googleBrowser, stay, fx);
  }
  results.push(result);
}
if (googleBrowser) await googleBrowser.close();

if (collectMarriott) {
  const marriottAuthStatePath = process.env.MARRIOTT_AUTH_STATE_B64
    ? path.join("/tmp", `marriott-auth-${process.pid}.json`)
    : process.env.MARRIOTT_AUTH_STATE;
  if (process.env.MARRIOTT_AUTH_STATE_B64) {
    await fs.writeFile(
      marriottAuthStatePath,
      Buffer.from(process.env.MARRIOTT_AUTH_STATE_B64, "base64")
    );
  }
  const marriottEnv = {
    ...process.env,
    ...(marriottAuthStatePath ? { MARRIOTT_AUTH_STATE: marriottAuthStatePath } : {})
  };
  for (let index = 0; index < stays.length; index += 1) {
    const stay = stays[index];
    if (stay.marriott?.autoCollect === false) {
      results[index].marriott = {
        status: "excluded",
        error: "설정에서 Marriott 자동조회 대상에서 제외했습니다.",
        diagnostics: { state: "excluded", stage: "checking collection policy" },
        capturedAt: new Date().toISOString()
      };
      continue;
    }
    console.log(`Checking Marriott official rate for ${stay.hotel}...`);
    let marriott;
    const attempts = process.env.MARRIOTT_DEBUG === "1" ? 1 : 2;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      let session;
      try {
        session = await launchMarriottSession({ env: marriottEnv, cwd: root });
        console.log(`Marriott browser attempt ${attempt}/${attempts}: ${JSON.stringify(session.diagnostics)}`);
        if (session.authImport.imported) {
          console.log(`Imported ${session.authImport.count} login cookies into the dedicated Marriott profile.`);
        }
        marriott = await collectMarriottRate(session.context, stay, fx, {
          browser: session.diagnostics,
          ownedPageOnly:true,
          ...(process.env.SKIP_PRECISION!=='1'&&process.env.MARRIOTT_CDP_URL?{inspectRate:inspectMarriottPrecision}:{}),
          artifactDir: marriottArtifactDir(stay.id, attempt)
        });
        if(process.env.SKIP_PRECISION!=='1'&&process.env.MARRIOTT_CDP_URL){
          results[index].verification=await verifyStay(session.context,stay,marriott,{officialOnly:officialOnly});
          delete marriott.precisionObservation;
        }
      } catch (error) {
        marriott = {
          status: "error",
          error: `launching Marriott browser: ${error.message.split("\n")[0]}`,
          diagnostics: { state: /profile/i.test(error.message) ? "profile-locked" : "browser-launch-failed", stage: "launching Marriott browser" },
          capturedAt: new Date().toISOString()
        };
      } finally {
        await session?.close().catch(() => {});
      }
      if (marriott.status === "ok" || attempt === 2) break;
      console.log(`Retrying Marriott for ${stay.hotel} after: ${marriott.error}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    results[index].marriott = marriott;
    if (marriott.status !== "ok" && results[index].officialReference) {
      results[index].marriott.reference = {
        ...results[index].officialReference,
        sourceUrl: results[index].detailUrl,
        capturedAt: new Date().toISOString(),
        note: "Google에 표시된 Marriott 판매가 · 객실/취소/세금 조건 미확인"
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  if (process.env.MARRIOTT_AUTH_STATE_B64) await fs.unlink(marriottAuthStatePath).catch(() => {});
} else {
  for (const result of results) result.marriott = {
      status: "error",
      error: "SKIP_MARRIOTT 설정으로 공식가 수집을 생략했습니다."
  };
}

let history = { schemaVersion: 1, runs: [] };
try { history = JSON.parse(await fs.readFile(historyPath, "utf8")); } catch {}
const statusRun = {
  capturedAt: new Date().toISOString(),
  results: results.map((result) => {
    const marriott = result.marriott ?? {};
    const diagnostics = marriott.diagnostics ?? {};
    return {
      id: result.id,
      ...(result.verification?{verification:result.verification}:{}),
      status: marriott.status ?? "error",
      state: marriott.status === "ok" ? "ok" : diagnostics.state ?? "dom-not-ready",
      error: marriott.status === "ok" ? null : marriott.error,
      capturedAt: marriott.capturedAt,
      sourceUrl: marriott.sourceUrl ? sanitizeDiagnosticUrl(marriott.sourceUrl) : null,
      diagnostics: {
        stage: diagnostics.stage,
        responseStatus: diagnostics.responseStatus,
        finalUrl: diagnostics.finalUrl ? sanitizeDiagnosticUrl(diagnostics.finalUrl) : null,
        title: diagnostics.title,
        bodyLength: diagnostics.bodyLength,
        selectors: diagnostics.selectors,
        browser: diagnostics.browser ? {
          platform: diagnostics.browser.platform,
          headless: diagnostics.browser.headless,
          channel: diagnostics.browser.channel,
          executable: diagnostics.browser.executable,
          persistent: diagnostics.browser.persistent,
          browserVersion: diagnostics.browser.browserVersion,
          authMethod: diagnostics.browser.authMethod
        } : null
      }
    };
  })
};
async function saveAttempts(file, next) {
  let previous = { results: [] };
  try { previous = JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
  if(file===otaStatusPath)next=mergeOtaAttempts(previous,next);
  else {
    const ids = new Set(next.results.map(x => x.id));
    next.results = [...(previous.results ?? []).filter(x => !ids.has(x.id)), ...next.results.map(r=>({...r,...(!r.verification&&previous.results?.find(p=>p.id===r.id)?.verification?{verification:previous.results.find(p=>p.id===r.id).verification}:{})}))];
  }
  await fs.writeFile(file, `${JSON.stringify(next, null, 2)}\n`);
}
if (collectMarriott) await saveAttempts(marriottStatusPath, statusRun);
if (!officialOnly && process.env.SKIP_OTA !== '1') await saveAttempts(otaStatusPath, {
  capturedAt: runTimestamp(), results: results.map(result => ({id:result.id, providers:result.otaChecks ?? [],
    state:result.status === 'ok' ? 'attempted' : 'google-unavailable'}))
});
if (!officialOnly) await saveAttempts(googleStatusPath, {
  capturedAt: runTimestamp(),
  results: results.map(result => ({ id: result.id, status: result.status,
    capturedAt: runTimestamp(), error: result.error ?? null,
    state: result.status === 'ok' ? 'ok' : result.diagnostics?.state ?? 'error',
    dateConfirmed: result.dateConfirmed === true, occupancyConfirmed: result.occupancyConfirmed === true }))
});
function runTimestamp() { return new Date().toISOString(); }
const persistedResults = results.map((result) => {
  const marriott = result.marriott?.status === "ok" ? result.marriott : null;
  if (result.status !== "ok" && !marriott) return null;
  const {verification:_verification,...priceResult}=result;
  return { ...priceResult, ...(marriott ? { marriott } : { marriott: undefined }) };
}).filter(Boolean);
const run = { capturedAt: new Date().toISOString(), fx, results: persistedResults };
if (persistedResults.length) {
  history.runs = [...history.runs, run].slice(-400);
  await fs.writeFile(historyPath, `${JSON.stringify(history, null, 2)}\n`);
  console.log(`Saved ${persistedResults.length} successful result(s) to history.`);
} else {
  console.log("No successful rate was collected; history.json was left unchanged.");
}
console.log(JSON.stringify({ ...run, attempts: results }, null, 2));

const marriottFailed = collectMarriott && results.some(result => result.marriott?.status !== "ok" && result.marriott?.status !== 'excluded');
const googleFailed = !officialOnly && results.some(result => result.status !== "ok");
if (marriottFailed || googleFailed) process.exitCode = 2;
// A Playwright CDP transport keeps Node's event loop alive. All files and logs
// are complete here, so terminate only this collector process and leave the
// user's external dedicated Chrome running.
if (process.env.MARRIOTT_CDP_URL || otaBrowser) process.exit(process.exitCode ?? 0);
