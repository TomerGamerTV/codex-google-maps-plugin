import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { spawn } from "node:child_process";

const DEFAULT_PROFILE_DIR = path.join(os.homedir(), ".codex-google-maps-profile");
const MAPS_HOME = "https://www.google.com/maps";
const MAPS_SAVED = "https://www.google.com/maps/saved";
const DEFAULT_CDP_PORT = 9223;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitBrieflyForNetwork(page) {
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
}

function mapsSearchUrl(query) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function findChromeExecutable() {
  const candidates = [
    process.env.GOOGLE_CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(os.homedir(), "AppData\\Local\\Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
  ].filter(Boolean);

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error("Could not find Chrome or Edge. Install Google Chrome, or set GOOGLE_CHROME_PATH to chrome.exe.");
  }
  return found;
}

async function waitForCdp(port, timeout = 15000) {
  const endpoint = `http://127.0.0.1:${port}/json/version`;
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(endpoint);
      if (response.ok) return endpoint;
    } catch (error) {
      lastError = error;
    }
    await delay(300);
  }
  throw new Error(`Chrome remote debugging did not start on port ${port}. ${lastError?.message || ""}`.trim());
}

function launchRealChrome({ profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT, url = MAPS_HOME } = {}) {
  const chrome = findChromeExecutable();
  fs.mkdirSync(profileDir, { recursive: true });
  const args = [
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    url
  ];
  const child = spawn(chrome, args, {
    detached: true,
    stdio: "ignore"
  });
  child.unref();
  return { chrome, profileDir, cdpPort };
}

async function connectToChrome({ profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT, launch = true } = {}) {
  if (launch) {
    launchRealChrome({ profileDir, cdpPort });
  }
  await waitForCdp(cdpPort);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`);
  const context = browser.contexts()[0] ?? await browser.newContext();
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(15000);
  return { browser, context, page, profileDir, cdpPort, remote: true };
}

async function launchBrowser({ headless = false, profileDir = DEFAULT_PROFILE_DIR, useRealChrome = true, cdpPort = DEFAULT_CDP_PORT } = {}) {
  if (useRealChrome && !headless) {
    return connectToChrome({ profileDir, cdpPort, launch: true });
  }
  const context = await chromium.launchPersistentContext(profileDir, {
    headless,
    viewport: { width: 1440, height: 950 },
    locale: "en-US"
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(15000);
  return { context, page, profileDir, remote: false };
}

async function closeAutomationSession(session) {
  if (!session) return;
  await session.browser?.close?.().catch(() => {});
  if (!session.remote) {
    await session.context?.close?.().catch(() => {});
  }
}

async function clickFirst(page, candidates, timeout = 6000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    for (const locator of candidates) {
      try {
        const count = await locator.count();
        if (count > 0) {
          const first = locator.first();
          if (await first.isVisible().catch(() => false)) {
            await first.click();
            return true;
          }
        }
      } catch (error) {
        lastError = error;
      }
    }
    await delay(300);
  }
  if (lastError) {
    throw lastError;
  }
  return false;
}

async function openMaps(options = {}) {
  const session = await launchBrowser(options);
  const { page, profileDir } = session;
  await page.goto(MAPS_HOME, { waitUntil: "domcontentloaded" });
  await waitBrieflyForNetwork(page);
  return { ...session, page, profileDir };
}

async function searchPlace(page, queryOrUrl) {
  await closeSidePanelIfOpen(page);
  if (/^https?:\/\//i.test(queryOrUrl)) {
    await page.goto(queryOrUrl, { waitUntil: "domcontentloaded" });
  } else {
    await page.goto(MAPS_HOME, { waitUntil: "domcontentloaded" });
    await waitBrieflyForNetwork(page);
    const searchBox = page.locator("#searchboxinput").first();
    if (await searchBox.isVisible().catch(() => false)) {
      await searchBox.click();
      await searchBox.fill(queryOrUrl);
      const searchButton = page.locator("#searchbox-searchbutton").first();
      if (await searchButton.isVisible().catch(() => false)) {
        await searchButton.click();
      } else {
        await page.keyboard.press("Enter");
      }
    } else {
      await page.goto(mapsSearchUrl(queryOrUrl), { waitUntil: "domcontentloaded" });
    }
  }
  await waitBrieflyForNetwork(page);
  await delay(1000);
  const primaryName = queryOrUrl.split(",")[0].trim();
  const matchingResult = page.getByText(primaryName, { exact: false }).first();
  if (await matchingResult.isVisible().catch(() => false)) {
    const box = await matchingResult.boundingBox().catch(() => undefined);
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2).catch(() => {});
    } else {
      await matchingResult.click().catch(() => {});
    }
    await waitBrieflyForNetwork(page);
    await delay(700);
  }
}

async function closeSidePanelIfOpen(page) {
  const closeButtons = page.locator("button[aria-label='Close']");
  for (let index = 0; index < await closeButtons.count(); index += 1) {
    const closeButton = closeButtons.nth(index);
    const box = await closeButton.boundingBox().catch(() => undefined);
    if (box && box.x < 480 && box.y < 90 && await closeButton.isVisible().catch(() => false)) {
      await closeButton.click().catch(() => {});
      await delay(700);
      return;
    }
  }
  const fallback = closeButtons.first();
  if (await fallback.isVisible().catch(() => false)) {
    await fallback.click().catch(() => {});
    await delay(500);
  }
}

async function ensureSignedIn(page) {
  const signIn = page.getByRole("link", { name: /sign in/i }).first();
  if (await signIn.isVisible().catch(() => false)) {
    throw new Error("Google Maps is not signed in. Open the browser profile, sign in to Google Maps, then retry.");
  }
}

async function clickSave(page) {
  const clicked = await clickFirst(page, [
    page.getByRole("button", { name: /^save$/i }),
    page.locator("[aria-label='Save']").first(),
    page.locator("button:has-text('Save')").first()
  ], 8000);
  if (!clicked) {
    throw new Error("Could not find the Save button. The place may not be selected, or Google Maps UI changed.");
  }
  await delay(1200);
}

async function getPlaceSummary(page) {
  const title = await page.locator("h1").first().innerText().catch(() => "");
  const address = await page.locator("[data-item-id='address'], button[data-item-id='address']").first().innerText().catch(() => "");
  return {
    title: title.trim(),
    address: address.trim(),
    url: page.url()
  };
}

async function captureFailure(page, { captureError = false, screenshotDir } = {}) {
  if (!captureError) return undefined;
  const dir = screenshotDir || path.join(os.tmpdir(), "codex-google-maps-plugin");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `google-maps-error-${Date.now()}.png`);
  await page.screenshot({ path: file, fullPage: true }).catch(() => undefined);
  return file;
}

async function setExistingListSelection(page, listName, { createOnly = false } = {}) {
  const namedCheckboxes = page.getByRole("checkbox", { name: new RegExp(`^${escapeRegExp(listName)}$`, "i") });
  const visibleCheckboxes = [];
  for (let index = 0; index < await namedCheckboxes.count(); index += 1) {
    const checkbox = namedCheckboxes.nth(index);
    if (await checkbox.isVisible().catch(() => false)) {
      visibleCheckboxes.push(checkbox);
    }
  }
  if (visibleCheckboxes.length > 1) {
    throw new Error(`Multiple visible lists named "${listName}" were found. Clean up duplicate list names or use a unique list name before running automation.`);
  }
  if (visibleCheckboxes.length === 1) {
    const namedCheckbox = visibleCheckboxes[0];
    if (createOnly) {
      return { found: true, changed: false };
    }
    const checked = await namedCheckbox.isChecked().catch(() => false);
    if (!checked) {
      await namedCheckbox.check();
      await delay(1200);
      return { found: true, changed: true };
    }
    return { found: true, changed: false };
  }

  const exactTextMatches = page.getByText(listName, { exact: true });
  const visibleTextMatches = [];
  for (let index = 0; index < await exactTextMatches.count(); index += 1) {
    const match = exactTextMatches.nth(index);
    if (await match.isVisible().catch(() => false)) {
      visibleTextMatches.push(match);
    }
  }
  if (visibleTextMatches.length > 1) {
    throw new Error(`Multiple visible lists named "${listName}" were found. Clean up duplicate list names or use a unique list name before running automation.`);
  }
  if (visibleTextMatches.length === 1) {
    const existing = visibleTextMatches[0];
    if (createOnly) {
      return { found: true, changed: false };
    }
    const row = existing.locator("xpath=ancestor::*[@role='menuitemradio' or @role='menuitemcheckbox'][1]");
    const target = await row.count() > 0 ? row.first() : existing;
    const checked = await target.getAttribute("aria-checked").catch(() => undefined);
    if (checked === "true") {
      return { found: true, changed: false };
    }
    await target.click();
    await delay(1200);
    return { found: true, changed: true };
  }

  return { found: false, changed: false };
}

async function clearExistingListSelection(page, listName) {
  const namedCheckbox = page.getByRole("checkbox", { name: new RegExp(`^${escapeRegExp(listName)}$`, "i") }).first();
  if (await namedCheckbox.isVisible().catch(() => false)) {
    const checked = await namedCheckbox.isChecked().catch(() => false);
    if (checked) {
      await namedCheckbox.uncheck();
      await delay(1200);
      return { found: true, changed: true };
    }
    return { found: true, changed: false };
  }

  const existing = page.getByText(listName, { exact: true }).first();
  if (await existing.isVisible().catch(() => false)) {
    await existing.click();
    await delay(1200);
    return { found: true, changed: true };
  }
  return { found: false, changed: false };
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function selectOrCreateList(page, listName, { createOnly = false, allowCreate = true } = {}) {
  const existing = await setExistingListSelection(page, listName, { createOnly });
  if (existing.found) {
    return { created: false, changed: existing.changed, existed: true };
  }
  if (!allowCreate) {
    throw new Error(`List "${listName}" was not found. Refusing to create a new list because allowCreate is false.`);
  }

  const newListClicked = await clickFirst(page, [
    page.getByRole("button", { name: /new list/i }),
    page.getByText(/new list/i).first(),
    page.getByRole("button", { name: /create.*list/i })
  ], 5000);

  if (!newListClicked) {
    throw new Error(`Could not find existing list "${listName}" or a New list control.`);
  }

  await delay(800);
  const nameInput = page.getByRole("textbox").first();
  await nameInput.fill(listName);

  const createClicked = await clickFirst(page, [
    page.getByRole("button", { name: /^create$/i }),
    page.getByRole("button", { name: /^save$/i }),
    page.getByRole("button", { name: /done/i })
  ], 6000);

  if (!createClicked) {
    throw new Error(`Entered list name "${listName}" but could not find a Create/Save button.`);
  }
  await delay(1500);
  return { created: true, changed: true, existed: false };
}

async function createList({ listName, seedPlace, headless = false, profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT, captureError = false, screenshotDir } = {}) {
  if (!listName) throw new Error("listName is required.");
  const session = await openMaps({ headless, profileDir, cdpPort });
  const { page, profileDir: usedProfileDir } = session;
  try {
    await ensureSignedIn(page);
    await searchPlace(page, seedPlace || "Googleplex");
    await ensureSignedIn(page);
    const placeSummary = await getPlaceSummary(page);
    await clickSave(page);
    const result = await selectOrCreateList(page, listName, { createOnly: true });
    return {
      ok: true,
      operation: "createList",
      listName,
      seedPlace: seedPlace || "Googleplex",
      placeSummary,
      profileDir: usedProfileDir,
      note: result.created ? "List was created by saving a seed place." : "List already existed; no list selection was toggled."
    };
  } catch (error) {
    error.screenshot = await captureFailure(page, { captureError, screenshotDir });
    throw error;
  } finally {
    await closeAutomationSession(session);
  }
}

async function addPlaceToList({ listName, place, headless = false, profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT, captureError = false, screenshotDir, allowCreateList = true } = {}) {
  if (!listName) throw new Error("listName is required.");
  if (!place) throw new Error("place is required.");
  const session = await openMaps({ headless, profileDir, cdpPort });
  const { page, profileDir: usedProfileDir } = session;
  try {
    const result = await addPlaceToListInSession(page, { listName, place, allowCreateList });
    return {
      ok: true,
      operation: "addPlaceToList",
      listName,
      place,
      placeSummary: result.placeSummary,
      profileDir: usedProfileDir,
      createdList: result.created,
      changed: result.changed
    };
  } catch (error) {
    error.screenshot = await captureFailure(page, { captureError, screenshotDir });
    throw error;
  } finally {
    await closeAutomationSession(session);
  }
}

async function addPlaceToListInSession(page, { listName, place, allowCreateList = true }) {
  await ensureSignedIn(page);
  await searchPlace(page, place);
  await ensureSignedIn(page);
  const placeSummary = await getPlaceSummary(page);
  await clickSave(page);
  const result = await selectOrCreateList(page, listName, { allowCreate: allowCreateList });
  return {
    placeSummary,
    created: result.created,
    changed: result.changed
  };
}

async function removePlaceFromList({ listName, place, headless = false, profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT, captureError = false, screenshotDir } = {}) {
  if (!listName) throw new Error("listName is required.");
  if (!place) throw new Error("place is required.");
  const session = await openMaps({ headless, profileDir, cdpPort });
  const { page, profileDir: usedProfileDir } = session;
  try {
    await ensureSignedIn(page);
    await searchPlace(page, place);
    await ensureSignedIn(page);
    const placeSummary = await getPlaceSummary(page);
    await clickSave(page);
    const result = await clearExistingListSelection(page, listName);
    if (!result.found) {
      throw new Error(`Could not find list "${listName}" in the Save dialog.`);
    }
    return {
      ok: true,
      operation: "removePlaceFromList",
      listName,
      place,
      placeSummary,
      profileDir: usedProfileDir,
      changed: result.changed
    };
  } catch (error) {
    error.screenshot = await captureFailure(page, { captureError, screenshotDir });
    throw error;
  } finally {
    await closeAutomationSession(session);
  }
}

async function batchAddPlacesToList({ listName, places, dryRun = true, headless = false, profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT, captureError = false, screenshotDir, allowCreateList = false, failFast = true } = {}) {
  if (!listName) throw new Error("listName is required.");
  if (!Array.isArray(places) || places.length === 0) throw new Error("places must be a non-empty array.");
  const results = [];
  if (dryRun) {
    for (const place of places) {
      results.push({
        place,
        planned: true,
        searchUrl: mapsSearchUrl(place)
      });
    }
  } else {
    const session = await openMaps({ headless, profileDir, cdpPort });
    const { page } = session;
    try {
      for (const place of places) {
        try {
          const result = await addPlaceToListInSession(page, { listName, place, allowCreateList });
          results.push({
            ok: true,
            operation: "addPlaceToList",
            listName,
            place,
            placeSummary: result.placeSummary,
            createdList: result.created,
            changed: result.changed
          });
        } catch (error) {
          error.screenshot = await captureFailure(page, { captureError, screenshotDir });
          results.push({
            ok: false,
            place,
            error: error.message,
            screenshot: error.screenshot
          });
          if (failFast) {
            break;
          }
        }
      }
    } finally {
      await closeAutomationSession(session);
    }
  }
  return {
    ok: results.every((result) => result.ok !== false),
    operation: "batchAddPlacesToList",
    listName,
    dryRun,
    failFast,
    count: places.length,
    results
  };
}

async function openSavedLists({ headless = false, profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT } = {}) {
  const session = await launchBrowser({ headless, profileDir, cdpPort });
  const { page, profileDir: usedProfileDir } = session;
  await page.goto(MAPS_SAVED, { waitUntil: "domcontentloaded" });
  await waitBrieflyForNetwork(page);
  await ensureSignedIn(page);
  return {
    ok: true,
    operation: "openSavedLists",
    title: await page.title(),
    url: page.url(),
    profileDir: usedProfileDir,
    note: "Saved lists page is open in the local browser. Use browser automation or the visible UI for destructive list management."
  };
}

async function auditVisibleSavedLists({ headless = false, profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT } = {}) {
  const session = await launchBrowser({ headless, profileDir, cdpPort });
  const { page, profileDir: usedProfileDir } = session;
  try {
    await page.goto(MAPS_SAVED, { waitUntil: "domcontentloaded" });
    await waitBrieflyForNetwork(page);
    await ensureSignedIn(page);
    await delay(1500);
    const text = await page.locator("body").innerText().catch(() => "");
    const lines = [...new Set(text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
    return {
      ok: true,
      operation: "auditVisibleSavedLists",
      title: await page.title(),
      url: page.url(),
      profileDir: usedProfileDir,
      visibleText: lines.slice(0, 80)
    };
  } finally {
    await closeAutomationSession(session);
  }
}

async function openForSignIn({ profileDir = DEFAULT_PROFILE_DIR, cdpPort = DEFAULT_CDP_PORT } = {}) {
  const { chrome } = launchRealChrome({ profileDir, cdpPort, url: MAPS_HOME });
  await waitForCdp(cdpPort);
  return {
    ok: true,
    operation: "openForSignIn",
    profileDir,
    cdpPort,
    browser: chrome,
    message: "A real Chrome/Edge profile is open with remote debugging enabled. Sign in to Google Maps in that window, then keep it open while running list actions."
  };
}

async function checkBrowser({ headless = true, profileDir = DEFAULT_PROFILE_DIR, useRealChrome = false, cdpPort = DEFAULT_CDP_PORT } = {}) {
  const session = await openMaps({ headless, profileDir, useRealChrome, cdpPort });
  const { page, profileDir: usedProfileDir } = session;
  try {
    return {
      ok: true,
      operation: "checkBrowser",
      title: await page.title(),
      url: page.url(),
      profileDir: usedProfileDir
    };
  } finally {
    await closeAutomationSession(session);
  }
}

export async function runGoogleMapsAutomation(action, params = {}) {
  switch (action) {
    case "checkBrowser":
      return checkBrowser(params);
    case "openForSignIn":
      return openForSignIn(params);
    case "createList":
      return createList(params);
    case "addPlaceToList":
      return addPlaceToList(params);
    case "removePlaceFromList":
      return removePlaceFromList(params);
    case "batchAddPlacesToList":
      return batchAddPlacesToList(params);
    case "openSavedLists":
      return openSavedLists(params);
    case "auditVisibleSavedLists":
      return auditVisibleSavedLists(params);
    case "openSearch": {
      const session = await openMaps(params);
      try {
        await searchPlace(session.page, params.query || params.place || MAPS_HOME);
        return { ok: true, operation: "openSearch", query: params.query || params.place, profileDir: session.profileDir };
      } finally {
        await closeAutomationSession(session);
      }
    }
    default:
      throw new Error(`Unknown action: ${action}`);
  }
}

async function main() {
  const [action, rawParams = "{}"] = process.argv.slice(2);
  if (!action) {
    throw new Error("Usage: node scripts/google-maps-automation.mjs <action> '{\"listName\":\"...\"}'");
  }
  const params = JSON.parse(rawParams);
  const result = await runGoogleMapsAutomation(action, params);
  console.log(JSON.stringify(result, null, 2));
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  main().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  });
}
