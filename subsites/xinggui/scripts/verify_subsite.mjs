import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { loadPlaywright } from "../../../scripts/resolve-playwright.mjs";

const { chromium } = loadPlaywright();

const ORIGIN = process.env.XINGGUI_ORIGIN || "http://127.0.0.1:4393";
const SHOTS_DIR = process.env.XINGGUI_SHOTS_DIR || "";
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 800 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
];

const ALL_PAGES = [
  { id: "atlas", path: "/xinggui/?from=paper", testId: "atlas-page", titlePart: "星轨手记" },
  { id: "signal", path: "/xinggui/?target=mars-avg&from=desk#signal", testId: "signal-lab", titlePart: "光速通信" },
  { id: "scale", path: "/xinggui/?page=scale&from=desk", testId: "scale-lab", titlePart: "尺度" },
  { id: "catalog", path: "/xinggui/?page=catalog&from=desk", testId: "catalog-page", titlePart: "标本灯箱" },
  { id: "colophon", path: "/xinggui/?page=colophon&from=paper", testId: "colophon-page", titlePart: "观测口径" },
];

function srgbToLin(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function relLum([r, g, b]) {
  return 0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b);
}
function contrastRatio(rgb1, rgb2) {
  const l1 = relLum(rgb1);
  const l2 = relLum(rgb2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function shot(page, filename) {
  if (!SHOTS_DIR) return;
  await page.screenshot({ path: resolve(SHOTS_DIR, filename) });
}

function attachAuditors(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];
  const externalReqs = [];
  const nonSubpathReqs = [];
  const assetSizes = [];
  const imageReqs = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("response", async (res) => {
    const url = res.url();
    if (res.status() >= 400) httpErrors.push(`${res.status()} ${url}`);
    try {
      const u = new URL(url);
      if (u.protocol === "http:" || u.protocol === "https:") {
        if (u.origin !== ORIGIN) {
          externalReqs.push(url);
        } else if (
          page.url().includes("/xinggui/") &&
          !u.pathname.startsWith("/xinggui/") &&
          u.pathname !== "/" &&
          !u.pathname.startsWith("/@") &&
          !u.pathname.startsWith("/src/") &&
          !u.pathname.startsWith("/node_modules/")
        ) {
          if (/^\/(fonts|images|assets)\//.test(u.pathname)) {
            nonSubpathReqs.push(u.pathname);
          }
        }
        const len = Number(res.headers()["content-length"] || 0);
        if (u.pathname.startsWith("/xinggui/")) {
          assetSizes.push({ path: u.pathname, status: res.status(), bytes: len });
          if (
            u.pathname.startsWith("/xinggui/images/") &&
            !u.pathname.startsWith("/xinggui/images/planets/") &&
            !u.pathname.startsWith("/xinggui/images/terrain/") &&
            !u.pathname.startsWith("/xinggui/images/scale/")
          ) {
            imageReqs.push(u.pathname);
          }
        }
      }
    } catch {
      // ignore data: URLs
    }
  });

  return {
    consoleErrors,
    pageErrors,
    httpErrors,
    externalReqs,
    nonSubpathReqs,
    assetSizes,
    imageReqs,
  };
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-gl=angle",
    "--use-angle=d3d11",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
  ],
});

try {
  const report = {
    viewports: {},
    allPagesOverflowFree: {},
    navigation: {},
    signalLab: {},
    roverLab: {},
    hohmannSandbox: {},
    scaleLab: {},
    catalogAndSheets: {},
    colophon: {},
    fonts: [],
    images: { total: 0, loaded: 0, dimMatches: 0 },
    contrast: {},
    perf: {},
  };

  // =========================================================================
  // 1. MULTI-VIEWPORT ENTRY, RELOAD & ALL-5-PAGES OVERFLOW AUDIT
  // =========================================================================
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    const audit = attachAuditors(page);

    const entryUrl = `${ORIGIN}/xinggui/?target=mars-avg&from=desk#signal`;
    await page.goto(entryUrl, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="signal-send-btn"]');
    await page.waitForTimeout(250);

    // Zero catalog images fetched on `#signal` entry!
    assert.equal(
      audit.imageReqs.length,
      0,
      `[${vp.name} signal] unexpectedly loaded images on signal entry: ${audit.imageReqs.join(", ")}`
    );

    const checkSignalLanding = async (stage) => {
      const state = await page.evaluate(() => {
        const header = document.querySelector("header");
        const signal = document.getElementById("signal");
        const sendBtn = document.querySelector('[data-testid="signal-send-btn"]');
        const returnLink = document.querySelector('[data-testid="return-cabinet-link"]');
        const readoutBox = document.querySelector('[data-testid="signal-readout-box"]');
        const oneWayEl = document.querySelector('[data-testid="signal-oneway-value"]');
        const rtEl = document.querySelector('[data-testid="signal-roundtrip-value"]');
        const navItems = [...document.querySelectorAll("header nav[aria-label='主导航'] a")];
        const headerRect = header?.getBoundingClientRect();
        const sigRect = signal?.getBoundingClientRect();
        const btnRect = sendBtn?.getBoundingClientRect();
        const retRect = returnLink?.getBoundingClientRect();
        const boxRect = readoutBox?.getBoundingClientRect();
        const owRect = oneWayEl?.getBoundingClientRect();
        const rtRect = rtEl?.getBoundingClientRect();
        const navNoWrap = navItems.every((a) => {
          const r = a.getBoundingClientRect();
          return r.width === 0 || (r.height <= 60 && r.right <= (headerRect?.right ?? window.innerWidth) + 1);
        });
        return {
          href: window.location.href,
          title: document.title,
          scrollY: window.scrollY,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          headerH: headerRect ? Math.round(headerRect.height) : 56,
          sigTop: sigRect ? Math.round(sigRect.top) : null,
          btnTop: btnRect ? Math.round(btnRect.top) : null,
          btnBottom: btnRect ? Math.round(btnRect.bottom) : null,
          viewportH: window.innerHeight,
          returnHref: returnLink?.getAttribute("href"),
          returnVisible: Boolean(retRect && retRect.width > 20 && retRect.right <= window.innerWidth),
          navNoWrap,
          readoutContained: Boolean(
            boxRect &&
              owRect &&
              rtRect &&
              owRect.right <= boxRect.right + 1 &&
              rtRect.right <= boxRect.right + 1 &&
              Math.abs(owRect.top - rtRect.top) <= 2
          ),
        };
      });

      assert.equal(state.overflowX, 0, `[${vp.name} ${stage}] horizontal overflow: ${state.overflowX}px`);
      assert.ok(state.scrollY <= 4, `[${vp.name} ${stage}] scrollY should be 0, got ${state.scrollY}`);
      assert.ok(state.href.includes("target=mars-avg"), `[${vp.name} ${stage}] lost target=mars-avg`);
      assert.ok(state.href.includes("from=desk"), `[${vp.name} ${stage}] lost from=desk`);
      assert.ok(state.href.endsWith("#signal"), `[${vp.name} ${stage}] lost #signal`);
      assert.ok(state.navNoWrap, `[${vp.name} ${stage}] header nav wrapped or clipped`);
      assert.ok(
        state.btnTop !== null &&
          state.btnBottom !== null &&
          state.btnTop >= state.headerH &&
          state.btnBottom <= state.viewportH,
        `[${vp.name} ${stage}] Send CTA (${state.btnTop}..${state.btnBottom}) NOT fully visible in viewport (${state.headerH}..${state.viewportH})`
      );
      assert.equal(state.returnHref, "/?return=cabinet");
      assert.ok(state.returnVisible);
      assert.ok(state.readoutContained, `[${vp.name} ${stage}] readout overflowed/misaligned`);
      return state;
    };

    const initialLanding = await checkSignalLanding("initial");
    await shot(page, `signal-${vp.name}.png`);

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="signal-send-btn"]');
    await page.waitForTimeout(200);
    const reloadLanding = await checkSignalLanding("reload");

    if (vp.name === "390") {
      await page.click('[data-testid="mobile-menu-btn"]');
      await page.waitForTimeout(150);
      await shot(page, "mobile-menu-390.png");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(120);
      assert.equal(
        await page.getAttribute('[data-testid="mobile-menu-btn"]', "aria-expanded"),
        "false"
      );
    }

    const pageChecks = {};
    for (const pg of ALL_PAGES) {
      await page.goto(`${ORIGIN}${pg.path}`, { waitUntil: "networkidle" });
      await page.waitForSelector(`[data-testid="${pg.testId}"]`);
      await page.waitForTimeout(250);
      const st = await page.evaluate((id) => {
        const activeNav = document.querySelector(`[data-testid="nav-${id}"]`);
        return {
          scrollY: window.scrollY,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          title: document.title,
          ariaCurrent: activeNav?.getAttribute("aria-current") ?? null,
          docHeight: document.documentElement.scrollHeight,
        };
      }, pg.id);
      assert.equal(st.overflowX, 0, `[${vp.name} ${pg.id}] overflowX=${st.overflowX}`);
      assert.ok(st.scrollY <= 4, `[${vp.name} ${pg.id}] scrollY=${st.scrollY}`);
      assert.ok(st.title.includes(pg.titlePart), `[${vp.name} ${pg.id}] title=${st.title}`);
      assert.equal(st.ariaCurrent, "page", `[${vp.name} ${pg.id}] aria-current missing`);
      pageChecks[pg.id] = { docHeight: st.docHeight, overflowX: 0 };

      if (pg.id === "atlas" && (vp.name === "1440" || vp.name === "1280" || vp.name === "768" || vp.name === "390")) {
        await shot(page, `atlas-${vp.name}.png`);
        if (vp.name === "1440") {
          await page.setViewportSize({ width: 1920, height: 1000 });
          await page.waitForTimeout(250);
          await shot(page, "atlas-1920.png");
          await page.setViewportSize({ width: 1440, height: 900 });
          await page.waitForTimeout(150);
        }
      }
      if (pg.id === "scale" && (vp.name === "1440" || vp.name === "390")) {
        await shot(page, `scale-${vp.name}.png`);
      }
      if (pg.id === "catalog" && (vp.name === "1440" || vp.name === "390")) {
        await shot(page, `catalog-${vp.name}.png`);
      }
      if (pg.id === "colophon" && vp.name === "1440") {
        await shot(page, `colophon-${vp.name}.png`);
      }
    }

    assert.equal(audit.consoleErrors.length, 0, `[${vp.name}] console errors: ${audit.consoleErrors.join("; ")}`);
    assert.equal(audit.pageErrors.length, 0, `[${vp.name}] page errors: ${audit.pageErrors.join("; ")}`);
    assert.equal(audit.httpErrors.length, 0, `[${vp.name}] HTTP errors: ${audit.httpErrors.join("; ")}`);
    assert.equal(audit.externalReqs.length, 0, `[${vp.name}] external reqs: ${audit.externalReqs.join("; ")}`);
    assert.equal(audit.nonSubpathReqs.length, 0, `[${vp.name}] non-/xinggui/ reqs: ${audit.nonSubpathReqs.join("; ")}`);

    report.viewports[vp.name] = {
      initialSendRect: `${initialLanding.btnTop}..${initialLanding.btnBottom} / ${vp.height}`,
      reloadSendRect: `${reloadLanding.btnTop}..${reloadLanding.btnBottom} / ${vp.height}`,
      signalEntryImages: 0,
      overflowX: 0,
      errors: 0,
    };
    report.allPagesOverflowFree[vp.name] = pageChecks;
    await ctx.close();
  }

  // =========================================================================
  // 2. END-TO-END MAIN SITE <-> 5-PAGE SUBSITE NAVIGATION & RETURN CONTRACT
  // =========================================================================
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    const audit = attachAuditors(page);

    // 2A. Paper (/cabinet/) -> #signal -> Moon -> reload -> 返回藏录 (single-step history.back!)
    await page.goto(`${ORIGIN}/cabinet/`, { waitUntil: "networkidle" });
    await page.waitForSelector("#paper-signal");
    await page.click("#paper-signal");
    await page.waitForURL(/\/xinggui\/\?target=mars-avg&from=paper#signal/);
    await page.waitForSelector('[data-testid="signal-quick-contrast-btn"]');
    await page.click('[data-testid="signal-quick-contrast-btn"]');
    await page.waitForTimeout(100);
    assert.ok(page.url().includes("target=moon") && page.url().includes("from=paper") && page.url().endsWith("#signal"));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="return-cabinet-link"]');
    assert.equal(await page.getAttribute('[data-testid="return-cabinet-link"]', "href"), "/cabinet/");
    const paperHistoryLen = await page.evaluate(() => window.history.length);
    await page.click('[data-testid="return-cabinet-link"]');
    await page.waitForURL((u) => u.pathname === "/cabinet/" && u.search === "");
    assert.equal(await page.evaluate(() => window.history.length), paperHistoryLen);
    report.navigation.paperSignalBackAfterReload = "PASS";

    // 2B. Desk (/?return=cabinet -> /) -> #signal -> 返回藏录 (single-step history.back!)
    await page.goto(`${ORIGIN}/?return=cabinet`, { waitUntil: "domcontentloaded" });
    await page.locator(".writing-desk:not([inert]) #desk-signal").waitFor({ state: "visible", timeout: 25000 });
    await page.waitForFunction(() => window.location.pathname === "/" && window.location.search === "");
    await page.click(".writing-desk:not([inert]) #desk-signal");
    await page.waitForURL(/\/xinggui\/\?target=mars-avg&from=desk#signal/);
    await page.waitForSelector('[data-testid="return-cabinet-link"]');
    assert.equal(await page.getAttribute('[data-testid="return-cabinet-link"]', "href"), "/?return=cabinet");
    const deskHistoryLen = await page.evaluate(() => window.history.length);
    await page.click('[data-testid="return-cabinet-link"]');
    await page.waitForURL((u) => u.pathname === "/" && u.search === "");
    await page.locator(".writing-desk:not([inert]) #desk-signal").waitFor({ state: "visible", timeout: 25000 });
    assert.equal(await page.evaluate(() => window.history.length), deskHistoryLen);
    report.navigation.deskSignalBack = "PASS";

    // 2C. Multi-page browsing + Browser Back filter restore
    await page.goto(`${ORIGIN}/cabinet/`, { waitUntil: "networkidle" });
    await page.click("#paper-signal");
    await page.waitForSelector('[data-testid="signal-lab"]');
    await page.click('[data-testid="nav-catalog"]');
    await page.waitForSelector("#specimen-search");
    await page.fill("#specimen-search", "天问");
    await page.waitForTimeout(120);
    assert.equal(await page.locator("#catalog article").count(), 2);
    await page.click('[data-testid="nav-scale"]');
    await page.waitForSelector('[data-testid="scale-lab"]');
    await page.goBack();
    await page.waitForSelector("#specimen-search");
    await page.waitForTimeout(150);
    assert.equal(await page.inputValue("#specimen-search"), "天问");
    await page.goBack();
    await page.waitForSelector('[data-testid="signal-lab"]');
    report.navigation.multiPageBrowserBackRestore = "PASS";

    // 2D. Multi-page one-click Return to Desk Cabinet (via /?return=cabinet -> cleaned /)
    await page.goto(`${ORIGIN}/?return=cabinet`, { waitUntil: "domcontentloaded" });
    await page.locator(".writing-desk:not([inert]) #desk-signal").waitFor({ state: "visible", timeout: 25000 });
    await page.click(".writing-desk:not([inert]) #desk-signal");
    await page.waitForSelector('[data-testid="signal-lab"]');
    await page.click('[data-testid="nav-catalog"]');
    await page.waitForSelector('[data-testid="catalog-page"]');
    assert.equal(await page.getAttribute('[data-testid="return-cabinet-link"]', "href"), "/?return=cabinet");
    await page.click('[data-testid="return-cabinet-link"]');
    await page.waitForURL((u) => u.pathname === "/");
    await page.locator(".writing-desk:not([inert]) #desk-signal").waitFor({ state: "visible", timeout: 25000 });
    await page.waitForFunction(() => window.location.pathname === "/" && window.location.search === "");
    report.navigation.multiPageDirectReturnToDesk = "PASS";

    // 2E-2H: standalone, from=desk, malicious URL, new tab
    const soloPage = await ctx.newPage();
    await soloPage.goto(`${ORIGIN}/xinggui/`, { waitUntil: "networkidle" });
    await soloPage.waitForSelector('[data-testid="atlas-page"]');
    assert.equal(await soloPage.getAttribute('[data-testid="return-cabinet-link"]', "href"), "/cabinet/");
    await soloPage.close();

    const evilPage = await ctx.newPage();
    await evilPage.goto(`${ORIGIN}/xinggui/?from=https://evil.example`, { waitUntil: "networkidle" });
    assert.equal(await evilPage.getAttribute('[data-testid="return-cabinet-link"]', "href"), "/cabinet/");
    await evilPage.close();

    await page.goto(`${ORIGIN}/cabinet/`, { waitUntil: "networkidle" });
    const [newTab] = await Promise.all([
      ctx.waitForEvent("page"),
      page.click("#paper-signal", { modifiers: ["Control"] }),
    ]);
    await newTab.waitForLoadState("networkidle");
    assert.equal(await newTab.evaluate(() => window.history.length), 1);
    assert.equal(await newTab.getAttribute('[data-testid="return-cabinet-link"]', "href"), "/cabinet/");
    await newTab.click('[data-testid="return-cabinet-link"]');
    await newTab.waitForURL((u) => u.pathname === "/cabinet/" && u.search === "");
    await newTab.close();
    report.navigation.standaloneEvilAndNewTab = "PASS";

    assert.equal(audit.consoleErrors.length, 0);
    await ctx.close();
  }

  // =========================================================================
  // 3. ALL 3 PLAYABLE INSTRUMENTS: SIGNAL + SOLAR CONJUNCTION + ROVER + HOHMANN + BLUEPRINT SCALE
  // =========================================================================
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    const audit = attachAuditors(page);

    await page.goto(`${ORIGIN}/xinggui/?target=mars-avg&from=desk#signal`, {
      waitUntil: "networkidle",
    });
    await page.waitForSelector('[data-testid="signal-send-btn"]');

    // Custom message + Mars round-trip + mid-flight resend
    const rtMars = await page.textContent('[data-testid="signal-roundtrip-value"]');
    const owMars = await page.textContent('[data-testid="signal-oneway-value"]');
    assert.ok(rtMars?.includes("25") && rtMars?.includes("01.0"));
    assert.ok(owMars?.includes("12") && owMars?.includes("30.5"));

    await page.fill('[data-testid="signal-message-input"]', "火星今天起风了吗");
    await page.click('[data-testid="signal-send-btn"]');
    await page.waitForTimeout(250);
    const outStatus = await page.textContent('[data-testid="signal-status"]');
    assert.ok(outStatus?.includes("火星今天起风了吗"), `Custom msg not reflected: ${outStatus}`);

    // Mid-flight resend
    await page.click('[data-testid="signal-send-btn"]');
    await page.waitForFunction(
      () => document.querySelector('[data-testid="signal-status"]')?.textContent?.includes("收到秒回"),
      { timeout: 6000 }
    );
    await shot(page, "signal-completed-1440.png");

    // Solar Conjunction Blackout Test!
    await page.click('[data-testid="signal-conjunction-btn"]');
    await page.waitForTimeout(150);
    await page.click('[data-testid="signal-send-btn"]');
    await page.waitForFunction(
      () => document.querySelector('[data-testid="signal-status"]')?.textContent?.includes("日凌中断"),
      { timeout: 4000 }
    );
    await shot(page, "signal-conjunction-1440.png");
    report.signalLab.customMessageAndSolarConjunction = "PASS";

    // Moon 1x Real-Time ~2.56s
    await page.click('[data-testid="signal-quick-contrast-btn"]');
    const t0 = Date.now();
    await page.click('[data-testid="signal-send-btn"]');
    await page.waitForFunction(
      () => document.querySelector('[data-testid="signal-status"]')?.textContent?.includes("收到秒回"),
      { timeout: 5000 }
    );
    const moonElapsedMs = Date.now() - t0;
    assert.ok(moonElapsedMs >= 2100 && moonElapsedMs <= 3600, `Moon realtime out of range: ${moonElapsedMs}ms`);
    report.signalLab.moonRealTimeMs = moonElapsedMs;

    // Live reduced-motion instant result
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.click('[data-testid="target-btn-voyager"]');
    const tR0 = Date.now();
    await page.click('[data-testid="signal-send-btn"]');
    await page.waitForFunction(
      () => document.querySelector('[data-testid="signal-status"]')?.textContent?.includes("收到秒回"),
      { timeout: 1000 }
    );
    report.signalLab.reducedMotionInstantMs = Date.now() - tR0;
    assert.ok(report.signalLab.reducedMotionInstantMs < 400);
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // Contrast check on SignalLabPage
    const pairs = await page.evaluate(() => {
      const parseRgb = (s) => {
        const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [4, 7, 16];
      };
      const samples = [
        ["primaryBtn", '[data-testid="signal-send-btn"]', "#B8321A"],
        ["returnLink", '[data-testid="return-cabinet-link"]', "#08090C"],
        ["signalQuestion", '[data-testid="signal-question"]', "#08090C"],
        ["roundTripNum", '[data-testid="signal-roundtrip-value"]', "#08090C"],
        ["oneWayNum", '[data-testid="signal-oneway-value"]', "#08090C"],
        ["playbackBadge", '[data-testid="signal-playback-badge"]', "#08090C"],
      ];
      const hexToRgb = (hex) => [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16),
      ];
      return samples.map(([name, sel, fallbackBg]) => {
        const el = document.querySelector(sel);
        const cs = getComputedStyle(el);
        const fg = parseRgb(cs.color);
        const bgRaw = cs.backgroundColor;
        const bg =
          bgRaw && !bgRaw.includes("rgba(0, 0, 0, 0)")
            ? parseRgb(bgRaw)
            : hexToRgb(fallbackBg);
        return { name, fg, bg };
      });
    });
    for (const p of pairs) {
      const ratio = Number(contrastRatio(p.fg, p.bg).toFixed(2));
      report.contrast[p.name] = ratio;
      assert.ok(ratio >= 4.5, `Contrast fail on ${p.name}: ${ratio}:1`);
    }

    // Playable Delayed Rover Lab (Moon 2.56s + Mars Command Queue)!
    await page.click('[data-testid="signal-mode-rover"]');
    await page.waitForSelector('[data-testid="rover-delay-lab"]');
    await page.click('[data-testid="rover-regime-moon"]');
    await page.waitForSelector('[data-testid="rover-cmd-forward"]');
    await page.click('[data-testid="rover-cmd-forward"]');
    await page.waitForTimeout(350);
    await shot(page, "rover-moon-1440.png");
    await page.click('[data-testid="rover-regime-mars"]');
    await page.waitForSelector('[data-testid="mars-queue-uplink-btn"]');
    await page.waitForTimeout(200);
    await shot(page, "rover-mars-plan-1440.png");
    await page.click('[data-testid="mars-queue-uplink-btn"]');
    // Prove Mars rover ACTUALLY executes the full autonomous sequence smoothly without freezing and collects S-01!
    await page.waitForFunction(
      () =>
        document.querySelector('[data-testid="rover-collected-count"]')?.textContent?.includes("1 / 3") &&
        document.querySelector('[data-testid="mars-status-text"]')?.textContent?.includes("指令队列执行完毕"),
      { timeout: 10000 }
    );
    await page.waitForTimeout(200);
    await shot(page, "rover-mars-1440.png");
    report.roverLab = { moonDelayedUplink: "PASS", marsQueueSequencer: "PASS", marsCollectedS01: true };

    // Playable Hohmann Transfer Launch Window Sandbox (Golden Window Mars Capture + Zero Premature Spoiler!)
    await page.click('[data-testid="nav-atlas"]');
    await page.waitForSelector('[data-testid="atlas-mode-hohmann"]');
    await page.click('[data-testid="atlas-mode-hohmann"]');
    await page.waitForSelector('[data-testid="hohmann-sandbox-hud"]');
    await page.click('[data-testid="hohmann-golden-window-btn"]');
    await page.click('[data-testid="hohmann-launch-btn"]');
    const earlyVerdictCount = await page.locator('[data-testid="hohmann-verdict"]').count();
    assert.equal(earlyVerdictCount, 0, "Hohmann verdict spoiled prematurely during cruise!");
    await page.waitForFunction(
      () => document.querySelector('[data-testid="hohmann-verdict"]')?.textContent?.includes("火星引力捕获成功"),
      { timeout: 12000 }
    );
    const verdictText = (await page.textContent('[data-testid="hohmann-verdict"]')) ?? "";
    const kmMatch = verdictText.match(/最近距火星：([\d,]+)\s*万\s*km/);
    const closestWanKm = kmMatch ? Number(kmMatch[1].replace(/,/g, "")) : 99999;
    assert.ok(closestWanKm < 150, `Hohmann golden capture too loose: ${closestWanKm} 万 km`);
    await page.waitForTimeout(250);
    await shot(page, "hohmann-capture-1440.png");
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(250);
    await shot(page, "hohmann-capture-1280.png");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);
    report.hohmannSandbox = { goldenWindowRk4Capture: "PASS", zeroPrematureSpoiler: true, closestApproachWanKm: closestWanKm };

    // 3D True-Scale Studio Chamber: verify real 3D WebP plates loaded, ZERO floor overflow, AND strict 1:1 metric math!
    await page.click('[data-testid="nav-scale"]');
    await page.waitForSelector('[data-testid="scale-height-stage"]');
    await page.waitForTimeout(300);
    const scaleCheck = await page.evaluate(() => {
      const stage = document.querySelector('[data-testid="scale-height-stage"]');
      const stageRect = stage?.getBoundingClientRect();
      const imgs = [...document.querySelectorAll('[data-testid="scale-lab"] .studio-chamber img')];
      return {
        count: imgs.length,
        allLoaded: imgs.every((i) => i.complete && i.naturalWidth > 0),
        anyFloorOverflow: imgs.some((i) => i.getBoundingClientRect().bottom > (stageRect?.bottom ?? 9999) + 3),
        svgCountInChamber: document.querySelectorAll('[data-testid="scale-lab"] .studio-chamber svg').length,
      };
    });
    assert.ok(scaleCheck.count >= 3 && scaleCheck.allLoaded, `Scale 3D plates failed: ${JSON.stringify(scaleCheck)}`);
    assert.equal(scaleCheck.anyFloorOverflow, false, `Scale 3D plate overflowed below 0m baseline!`);
    assert.equal(scaleCheck.svgCountInChamber, 0, `Stick-figure SVG leaked into Scale Chamber!`);
    await page.click('[data-testid="scale-preset-rovers"]');
    await page.waitForTimeout(350);
    const roversScale = await page.evaluate(() => {
      const h = (sel) => Math.round((document.querySelector(sel)?.getBoundingClientRect().height ?? 0) * 10) / 10;
      return {
        tianwen1H: h('[data-scale-item="tianwen1"]'),
        curiosityH: h('[data-scale-item="curiosity"]'),
        perseveranceH: h('[data-scale-item="perseverance"]'),
        astronautH: h('[data-scale-ref="astronaut"]'),
      };
    });
    assert.ok(roversScale.tianwen1H > roversScale.curiosityH, `Expected Tianwen-1 > Curiosity: ${JSON.stringify(roversScale)}`);
    assert.ok(Math.abs(roversScale.curiosityH - roversScale.perseveranceH) <= 1.5, `Expected Curiosity == Perseverance: ${JSON.stringify(roversScale)}`);
    assert.ok(roversScale.curiosityH > roversScale.astronautH, `Expected Curiosity (2.2m) > Astronaut (1.75m): ${JSON.stringify(roversScale)}`);
    assert.ok(roversScale.perseveranceH > roversScale.astronautH, `Expected Perseverance (2.2m) > Astronaut (1.75m): ${JSON.stringify(roversScale)}`);
    await shot(page, "scale-rovers-1440.png");
    assert.ok((await page.textContent('[data-testid="scale-lab"]'))?.includes("1.75 m 宇航员身高参考线"));

    await page.click('[data-testid="scale-preset-observatories"]');
    await page.click('[data-testid="scale-axis-span"]');
    await page.waitForSelector('[data-testid="scale-span-stage"]');
    await page.waitForTimeout(350);
    const wingspanScale = await page.evaluate(() => {
      const w = (sel) => Math.round((document.querySelector(sel)?.getBoundingClientRect().width ?? 0) * 10) / 10;
      return {
        tiangongW: w('[data-scale-span-item="tiangong"]'),
        jetW: w('[data-scale-span-item="ref-jet"]'),
        rosettaW: w('[data-scale-span-item="rosetta"]'),
        jwstW: w('[data-scale-span-item="jwst"]'),
      };
    });
    assert.ok(
      wingspanScale.tiangongW > wingspanScale.jetW &&
        wingspanScale.jetW > wingspanScale.rosettaW &&
        wingspanScale.rosettaW > wingspanScale.jwstW &&
        wingspanScale.jwstW > 40,
      `Expected Tiangong(55.6m) > 737(39.5m) > Rosetta(32m) > JWST(14.2m): ${JSON.stringify(wingspanScale)}`
    );
    await shot(page, "scale-wingspan-1440.png");
    assert.ok((await page.textContent('[data-testid="scale-lab"]'))?.includes("55.6"));
    report.scaleLab = {
      studio3dPlatesCount: scaleCheck.count,
      zeroFloorOverflow: true,
      zeroStickSvgs: true,
      roversTrueScalePx: roversScale,
      wingspanTrueScalePx: wingspanScale,
    };

    // Darkroom Specimen Light-Table: 18/18 images + fonts + sheets + "星盘" focus jump!
    await page.click('[data-testid="nav-catalog"]');
    await page.waitForSelector("#catalog article");
    await page.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 500) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 80));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(500);

    const imgAudit = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll("#catalog article img")];
      return imgs.map((img) => ({
        src: img.getAttribute("src"),
        currentSrc: img.currentSrc,
        hasSrcset: Boolean(img.getAttribute("srcset")),
        complete: img.complete,
        natW: img.naturalWidth,
        natH: img.naturalHeight,
        attrW: Number(img.getAttribute("width")),
        attrH: Number(img.getAttribute("height")),
      }));
    });
    assert.equal(imgAudit.length, 18);
    for (const im of imgAudit) {
      assert.ok(im.src?.startsWith("/xinggui/images/"));
      assert.ok(im.complete && im.natW > 0 && im.natH > 0);
      assert.ok(im.attrW > 0 && im.attrH > 0);
      // Responsive srcset+sizes reports density-corrected naturalWidth/naturalHeight in Chromium
      // (e.g. 427x279 for a 1080x706 plate in a 427px slot).
      if (im.hasSrcset || im.currentSrc.includes("/images/preview/")) {
        assert.ok(im.natW <= im.attrW, `Decoded image wider than attrW: ${im.currentSrc} (${im.natW} > ${im.attrW})`);
        const natRatio = im.natW / im.natH;
        const attrRatio = im.attrW / im.attrH;
        assert.ok(
          Math.abs(natRatio - attrRatio) < 0.05,
          `Aspect ratio mismatch: ${im.currentSrc} (${natRatio.toFixed(3)} vs ${attrRatio.toFixed(3)})`,
        );
      } else {
        assert.equal(im.natW, im.attrW);
        assert.equal(im.natH, im.attrH);
      }
    }
    report.images = { total: 18, loaded: 18, dimMatches: 18 };

    const loadedFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, "")))];
    });
    for (const fam of ["Cormorant Garamond", "Noto Serif SC", "Noto Sans SC", "JetBrains Mono"]) {
      assert.ok(loadedFonts.includes(fam), `Missing font: ${fam}`);
    }
    report.fonts = loadedFonts;

    // Open SpecimenSheet drawer to verify darkroom drawer craft
    await page.locator('[data-testid="inspect-craft-btn"]').first().click();
    await page.waitForTimeout(300);
    await shot(page, "specimen-sheet-1440.png");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);

    // Test "星盘" button jumps to Atlas focused on that craft
    await page.fill("#specimen-search", "祝融号");
    await page.waitForTimeout(120);
    assert.equal(await page.locator("#catalog article").count(), 1);
    await page.locator("#catalog article").first().getByRole("button", { name: /太阳系活星历/ }).click();
    await page.waitForSelector('[data-testid="atlas-page"]');
    assert.ok(page.url().includes("focus=tianwen1"), `Expected focus=tianwen1: ${page.url()}`);

    // Audio toggle button works cleanly with 0 console errors
    await page.click('[data-testid="audio-toggle-btn"]');
    assert.equal(await page.getAttribute('[data-testid="audio-toggle-btn"]', "aria-pressed"), "true");
    await page.click('[data-testid="audio-toggle-btn"]');
    assert.equal(await page.getAttribute('[data-testid="audio-toggle-btn"]', "aria-pressed"), "false");

    // Colophon 18 rows
    await page.click('[data-testid="nav-colophon"]');
    await page.waitForSelector('[data-testid="colophon-page"]');
    const rowCount = await page.locator('[data-testid="colophon-page"] tbody tr').count();
    assert.equal(rowCount, 18);
    report.colophon = { rows: rowCount };

    // Fresh `#signal` initial transfer perf check
    const perfPage = await ctx.newPage();
    const perfAudit = attachAuditors(perfPage);
    await perfPage.goto(`${ORIGIN}/xinggui/?target=mars-avg&from=desk#signal`, {
      waitUntil: "networkidle",
    });
    await perfPage.waitForSelector('[data-testid="signal-send-btn"]');
    report.perf = await perfPage.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return {
        domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
        loadMs: Math.round(nav.loadEventEnd),
      };
    });
    const initBytes = perfAudit.assetSizes.reduce((s, x) => s + x.bytes, 0);
    report.perf.initialSignalTransferKB = Number((initBytes / 1024).toFixed(1));
    report.perf.initialSignalImageCount = perfAudit.imageReqs.length;
    assert.equal(perfAudit.imageReqs.length, 0);
    await perfPage.close();

    assert.equal(audit.consoleErrors.length, 0, `Errors: ${audit.consoleErrors.join("; ")}`);
    assert.equal(audit.pageErrors.length, 0, `PageErrors: ${audit.pageErrors.join("; ")}`);
    assert.equal(audit.httpErrors.length, 0, `HTTP errors: ${audit.httpErrors.join("; ")}`);
    assert.equal(audit.externalReqs.length, 0, `External reqs: ${audit.externalReqs.join("; ")}`);
    assert.equal(audit.nonSubpathReqs.length, 0);

    report.catalogAndSheets = { lightTableAtlasLocate: "PASS", audioToggleZeroErrors: "PASS" };
    await ctx.close();
  }

  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
