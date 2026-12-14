/* CleanYourDroid — Modular Zero-Build Frontend Controller */
const ICONS = window.OPLUS_ICONS;
const I18N = window.OPLUS_I18N;

const appState = {
  lang: localStorage.getItem("oplus-lang") === "en" ? "en" : "zh",
  actualMode: "static",
  csrfToken: "",
  activeSerial: "",
  catalog: null,
  device: null,
  currentView: "overview",
  scanning: false,
  activePreset: "balanced",
  moduleActions: {},
  pkgSelected: {},
  expandedMods: {},
  pkgSearch: "",
  pkgFilter: "all",
  tpSearch: "",
  selectedTweaks: new Set(),
  maintain: true,
  maintainDexopt: false,
  cleanApks: false,
  cleanQuickApp: true,
  cleanOpenDrawer: "",
  boostAdvOpen: false,
  appsSubTab: "installed",
  dpi: "",
  gms: "",
  dns: "",
  installApps: new Set(),
  screenSynced: false,
  screenAsleep: false,
  chassisOrient: "",
  liveAspect: null,
  lastReport: null
};

const BOOST_PACKS = [
  { id: "speed", icon: "zap", titleKey: "boostPackSpeed", tipKey: "boostPackSpeedTip", tweakIds: ["anim", "tablet-multitask"] },
  { id: "privacy", icon: "eye-off", titleKey: "boostPackPrivacy", tipKey: "boostPackPrivacyTip", tweakIds: ["privacy-scan", "ad-quiet"] },
  { id: "battery", icon: "snowflake", titleKey: "boostPackBattery", tipKey: "boostPackBatteryTip", tweakIds: ["freezer", "mobile-standby", "aggressive-doze"] }
];

function formatRamEst(mb) {
  if (!mb || mb <= 0) return "0 MB";
  return mb >= 1000 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

function isPkgAlreadyCleaned(pkg) {
  const d = appState.device;
  if (appState.actualMode !== "local" || !d || !d.connected) return false;
  if ((d.disabledPackages || []).includes(pkg)) return true;
  return String((d.protectedAppops || {})[pkg] || "").includes("ignore");
}

function pendingQuickAppsCount() {
  const d = appState.device;
  if (appState.actualMode !== "local" || !d || !d.connected) return 0;
  const qas = Array.isArray(d.quickApps) ? d.quickApps : [];
  return qas.filter(q => q.safeDefault !== false && !q.suspended && !q.disabled).length;
}

const VIEW_META = {
  overview: { navId: "navLabelOverview", h1Id: "h1Overview", icon: "radar", titleKey: "modOverview" },
  clean: { navId: "navLabelClean", h1Id: "h1Clean", icon: "broom", titleKey: "modClean" },
  boost: { navId: "navLabelBoost", h1Id: "h1Boost", icon: "zap", titleKey: "modBoost" },
  apps: { navId: "navLabelApps", h1Id: "h1Apps", icon: "package", titleKey: "modApps" },
  tools: { navId: "navLabelTools", h1Id: "h1Tools", icon: "shield-check", titleKey: "modTools" }
};

function t(key, vars = null) {
  const dict = I18N[appState.lang] || I18N.zh;
  let s = (key in dict) ? dict[key] : ((key in I18N.zh) ? I18N.zh[key] : key);
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  }
  return s;
}

function pick(obj, zhKey, enKey) {
  if (!obj) return "";
  if (appState.lang === "en" && obj[enKey]) return obj[enKey];
  return obj[zhKey] || obj[enKey] || "";
}

function iconSvg(name, cls = "svg-ico") {
  return `<svg class="${cls}" viewBox="0 0 24 24">${ICONS[name] || ICONS["sliders"]}</svg>`;
}

function escAttr(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escHtml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function tipIcon(text) {
  if (!text) return "";
  return `<span class="tip-trigger tone-focus" tabindex="0" role="button" aria-label="Info" data-tip="${escAttr(text)}" onclick="event.stopPropagation()">${iconSvg("alert-circle", "svg-ico svg-ico-xs")}</span>`;
}

function apiHeaders(extra = {}) {
  const h = { ...extra };
  if (appState.csrfToken) h["X-CleanYourDroid-Token"] = appState.csrfToken;
  if (appState.activeSerial) h["X-Device-Serial"] = appState.activeSerial;
  return h;
}

// =========================================================================
// Universal Pure Front-Facing Adaptive Device Chassis
// =========================================================================
const DEMO_PROFILES = {
  phone: { short: 1080, long: 2400, kind: "phone", model: "Android Phone", os: "Android 16", hasCellular: true },
  fold: { short: 2248, long: 2480, kind: "fold", model: "Android Foldable", os: "Android 16", hasCellular: true },
  tablet: { short: 1680, long: 2520, kind: "tablet", model: "OPPO Pad Mini", os: "ColorOS V17.0.0", hasCellular: false }
};

function getPreviewOverride() {
  try {
    const p = new URLSearchParams(window.location.search).get("preview");
    if (p && DEMO_PROFILES[p]) return p;
  } catch (_) {}
  return "";
}

function parseDeviceGeometry() {
  const preview = getPreviewOverride();
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected && !preview;
  if (!connected) {
    const mode = preview || appState.demoForm || "tablet";
    return { ...DEMO_PROFILES[mode], isPreview: true, demoMode: mode };
  }
  const raw = (d.display && d.display.size) ? d.display.size : "1680x2520";
  const m = raw.match(/(\d+)\s*[x×]\s*(\d+)/);
  const a = m ? parseInt(m[1], 10) : 1680;
  const b = m ? parseInt(m[2], 10) : 2520;
  const short = Math.min(a, b);
  const long = Math.max(a, b);
  const ff = d.formFactor || "tablet";
  const kind = ff === "phone" ? "phone" : (ff === "foldable" ? "fold" : "tablet");
  return {
    short,
    long,
    kind,
    hasCellular: Boolean(d.hasCellular),
    isPreview: false,
    demoMode: ""
  };
}

function cycleDemoFormFactor() {
  const order = ["tablet", "phone", "fold"];
  const cur = getPreviewOverride() || appState.demoForm || "tablet";
  const next = order[(order.indexOf(cur) + 1) % order.length];
  appState.demoForm = next;
  appState.chassisOrient = "";
  renderHeroStageFrame();
  renderSidebarDevice();
}

function updateChassisClock() {
  const now = new Date();
  const s = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const el1 = document.getElementById("screenSbTime");
  const el2 = document.getElementById("screenClockTime");
  if (el1) el1.textContent = s;
  if (el2) el2.textContent = s;
}

function toggleChassisOrientation() {
  if (appState.screenSynced) return;
  const { kind } = parseDeviceGeometry();
  const cur = appState.chassisOrient || (kind === "tablet" ? "land" : "port");
  appState.chassisOrient = cur === "land" ? "port" : "land";
  renderHeroStageFrame();
}

function isImageMostlyBlack(imgEl) {
  try {
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext("2d");
    ctx.drawImage(imgEl, 0, 0, 16, 16);
    const data = ctx.getImageData(0, 0, 16, 16).data;
    let maxLum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      if (lum > maxLum) maxLum = lum;
    }
    return maxLum < 10;
  } catch (_) {
    return false;
  }
}

async function fetchLiveScreencap() {
  const btn = document.getElementById("screenSyncBtn");
  const screen = document.getElementById("deviceScreen");
  const img = document.getElementById("deviceLiveImg");
  const asleepEl = document.getElementById("screenAsleepOverlay");
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) {
    showToast(t("noConnToast"));
    return;
  }
  btn.disabled = true;
  btn.innerHTML = `${iconSvg("camera", "svg-ico svg-ico-xs")} ${t("syncingScreen")}`;
  try {
    const qs = appState.activeSerial ? `&serial=${encodeURIComponent(appState.activeSerial)}` : "";
    const res = await fetch(`/api/screencap?t=${Date.now()}${qs}`, { cache: "no-store" });
    if (!res.ok) throw new Error("screencap failed");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const nw = img.naturalWidth || 1680;
      const nh = img.naturalHeight || 2520;
      appState.liveAspect = nw / nh;
      appState.screenSynced = true;
      appState.screenAsleep = isImageMostlyBlack(img);
      screen.setAttribute("data-synced", "true");
      if (asleepEl) {
        asleepEl.classList.toggle("hidden", !appState.screenAsleep);
        document.getElementById("screenAsleepText").innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("screenAsleepTip")}`;
      }
      btn.disabled = false;
      renderHeroStageFrame();
    };
    img.src = url;
  } catch (_) {
    btn.disabled = false;
    renderScreenSyncBtn();
    showToast("Screencap failed");
  }
}

async function toggleScreenSync() {
  if (appState.screenSynced) {
    appState.screenSynced = false;
    appState.screenAsleep = false;
    appState.liveAspect = null;
    const screen = document.getElementById("deviceScreen");
    const asleepEl = document.getElementById("screenAsleepOverlay");
    if (screen) screen.setAttribute("data-synced", "false");
    if (asleepEl) asleepEl.classList.add("hidden");
    renderHeroStageFrame();
    return;
  }
  await fetchLiveScreencap();
}

async function refreshSyncedScreen() {
  if (!appState.screenSynced) return;
  await fetchLiveScreencap();
}

function renderScreenSyncBtn() {
  const btn = document.getElementById("screenSyncBtn");
  const rotBtn = document.getElementById("rotateChassisBtn");
  const demoBtn = document.getElementById("demoFormBtn");
  const preview = getPreviewOverride();
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected && !preview;
  if (demoBtn) {
    demoBtn.classList.toggle("hidden", connected || Boolean(preview));
    const cur = appState.demoForm || "tablet";
    const nextLbl = cur === "tablet" ? t("demoFormPhone") : (cur === "phone" ? t("demoFormFold") : t("demoFormTablet"));
    demoBtn.innerHTML = `${iconSvg("sliders", "svg-ico svg-ico-xs")} ${nextLbl}`;
  }
  if (rotBtn) {
    rotBtn.classList.toggle("hidden", appState.screenSynced);
    rotBtn.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("rotateScreen")}`;
  }
  btn.classList.toggle("hidden", !connected);
  if (!connected) return;
  btn.innerHTML = appState.screenSynced
    ? `${iconSvg("rotate-ccw", "svg-ico svg-ico-xs")} ${t("resetScreen")}`
    : `${iconSvg("camera", "svg-ico svg-ico-xs")} ${t("syncScreen")}`;
}

function renderHeroStageFrame() {
  const chassis = document.getElementById("deviceChassis");
  const screen = document.getElementById("deviceScreen");
  if (!chassis || !screen) return;
  const d = appState.device;
  const fw = (appState.catalog && appState.catalog.baselineFirmware) || {};
  const geo = parseDeviceGeometry();
  const connected = !geo.isPreview && appState.actualMode === "local" && d && d.connected;

  let kind = geo.kind;
  let orient = appState.chassisOrient || (kind === "tablet" ? "land" : "port");
  let ratio = orient === "land" ? (geo.long / geo.short) : (geo.short / geo.long);

  if (connected && appState.screenSynced && appState.liveAspect) {
    ratio = appState.liveAspect;
    orient = ratio >= 1 ? "land" : "port";
    if (ratio >= 0.78 && ratio <= 1.28 && kind !== "tablet") {
      kind = "fold";
    }
  }

  // Compact exact inner-screen envelope math inside flat score hero
  const bounds = {
    "phone-port": [108, 204],
    "phone-land": [232, 114],
    "fold-port": [164, 178],
    "fold-land": [184, 162],
    "tablet-land": [232, 160],
    "tablet-port": [128, 192]
  };
  const formKey = `${kind}-${orient}`;
  const [maxW, maxH] = bounds[formKey] || [232, 160];
  const screenW = Math.max(92, Math.round(Math.min(maxW, maxH * ratio)));

  chassis.setAttribute("data-form", formKey);
  screen.style.setProperty("--dev-ratio", ratio.toFixed(4));
  screen.style.setProperty("--screen-w", `${screenW}px`);

  const sigEl = document.getElementById("screenSbSignal");
  if (sigEl) sigEl.classList.toggle("hidden", !geo.hasCellular);

  const bat = document.getElementById("screenSbBat");
  if (bat) bat.textContent = (connected && d.battery && d.battery.level != null) ? `${d.battery.level}%` : "100%";

  const asleepTxt = document.getElementById("screenAsleepText");
  if (asleepTxt && appState.screenAsleep) {
    asleepTxt.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("screenAsleepTip")}`;
  }

  updateChassisClock();
  renderScreenSyncBtn();
}

// =========================================================================
// Global Tooltip, Parallax, Scroll Spy & Sliding Tabs
// =========================================================================
let activeTipTrigger = null;
function showTip(trigger) {
  const text = trigger && trigger.getAttribute("data-tip");
  if (!text) return;
  activeTipTrigger = trigger;
  const pop = document.getElementById("tipPopover");
  pop.textContent = text;
  pop.setAttribute("data-visible", "true");
  const rect = trigger.getBoundingClientRect();
  const pw = pop.offsetWidth || 260;
  const ph = pop.offsetHeight || 64;
  let left = rect.left + rect.width / 2 - pw / 2;
  left = Math.max(12, Math.min(window.innerWidth - pw - 12, left));
  let top = rect.top - ph - 10;
  if (top < 84) top = rect.bottom + 10;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function hideTip() {
  activeTipTrigger = null;
  const pop = document.getElementById("tipPopover");
  if (pop) pop.setAttribute("data-visible", "false");
}

document.addEventListener("pointerover", ev => {
  const trg = ev.target.closest && ev.target.closest("[data-tip]");
  if (trg) showTip(trg);
});
document.addEventListener("pointerout", ev => {
  const trg = ev.target.closest && ev.target.closest("[data-tip]");
  if (trg && trg === activeTipTrigger) hideTip();
});
document.addEventListener("focusin", ev => {
  const trg = ev.target.closest && ev.target.closest("[data-tip]");
  if (trg) showTip(trg);
});
document.addEventListener("focusout", ev => {
  const trg = ev.target.closest && ev.target.closest("[data-tip]");
  if (trg && trg === activeTipTrigger) hideTip();
});
document.addEventListener("click", ev => {
  const trg = ev.target.closest && ev.target.closest(".tip-trigger[data-tip]");
  if (trg) {
    ev.stopPropagation();
    if (activeTipTrigger === trg) hideTip();
    else showTip(trg);
  } else if (activeTipTrigger) {
    hideTip();
  }
});
window.addEventListener("scroll", hideTip, { passive: true });

function initParallax() {
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return;
  const stage = document.getElementById("heroStage");
  const tilt = document.getElementById("mockupTilt");
  if (!stage || !tilt) return;
  stage.addEventListener("pointermove", ev => {
    const r = stage.getBoundingClientRect();
    const nx = (ev.clientX - r.left) / r.width - 0.5;
    const ny = (ev.clientY - r.top) / r.height - 0.5;
    tilt.style.transform = `rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
  });
  stage.addEventListener("pointerleave", () => {
    tilt.style.transform = "rotateX(0deg) rotateY(0deg)";
  });
}

function heroCtaMode() {
  const d = appState.device;
  if (appState.actualMode !== "local") return "demo";
  if (!d || !d.connected) return "connect";
  const permOk = d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false");
  if (!permOk) return "unlock";
  return "ready";
}

function updateTopbarMeta() {
  const statusEl = document.getElementById("topbarStatus");
  if (!statusEl || !appState.catalog) return;

  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const permUnlocked = connected ? (d.permUnlocked != null ? Boolean(d.permUnlocked) : d.props.perm_monitor === "false") : true;
  let txt = "";
  if (appState.currentView === "overview") {
    const shieldCnt = (appState.catalog.redline || []).length + (connected ? (d.dynamicGuards || []).length + (d.cellularGuards || []).length : 0);
    txt = t("metaRedlines", { n: shieldCnt });
  } else if (appState.currentView === "clean") {
    let pkgCnt = 0;
    for (const mod of appState.catalog.modules || []) pkgCnt += visiblePackagesFor(mod).length;
    txt = t("metaModules", { n: pkgCnt });
  } else if (appState.currentView === "boost") {
    txt = t("metaTweaks", { n: (appState.catalog.tweaks || []).length });
  } else if (appState.currentView === "apps") {
    txt = connected
      ? t("metaAppsLive", { n: (d.thirdPartyApps || []).length })
      : t("metaAppsCurated", { n: (appState.catalog.recommendedApps || []).length });
  } else if (appState.currentView === "tools") {
    const snaps = (d && Array.isArray(d.snapshots)) ? d.snapshots.length : 0;
    txt = t("metaSnapshots", { n: snaps });
  }

  if (connected && !permUnlocked) {
    statusEl.innerHTML = `<span>${escHtml(txt)}</span><button type="button" class="topbar-status-link tone-focus" onclick="openGuideModal()">${escHtml(t("permLockedAction"))}</button>`;
  } else {
    statusEl.textContent = txt;
  }
}

function switchView(viewId, scrollTargetId = "") {
  if (!VIEW_META[viewId]) viewId = "overview";
  appState.currentView = viewId;
  for (const id of Object.keys(VIEW_META)) {
    const active = id === viewId;
    const navBtn = document.getElementById(`nav-${id}`);
    const panel = document.getElementById(`view-${id}`);
    if (navBtn) {
      navBtn.setAttribute("aria-selected", String(active));
      navBtn.setAttribute("data-active", String(active));
    }
    if (panel) {
      panel.classList.toggle("hidden", !active);
      if (active) {
        panel.classList.remove("tab-panel-anim");
        void panel.offsetWidth;
        panel.classList.add("tab-panel-anim");
      }
    }
  }
  updateTopbarMeta();
  hideTip();
  if (viewId === "clean" && scrollTargetId === "quickapp") {
    appState.cleanOpenDrawer = "quickapp";
    renderCleanView();
    setTimeout(() => {
      const target = document.getElementById("cleanDrawerQuickApp");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  } else if (scrollTargetId) {
    setTimeout(() => {
      const target = document.getElementById(scrollTargetId);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  } else {
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

async function runSmartScan() {
  if (appState.scanning) return;
  appState.scanning = true;
  const ringBox = document.querySelector(".score-ring-box");
  const hl = document.getElementById("healthHeadline");
  const num = document.getElementById("healthScoreNum");
  if (ringBox) ringBox.setAttribute("data-scanning", "true");
  if (hl) hl.textContent = t("scoreScanning");
  if (num) num.textContent = "…";
  const t0 = Date.now();
  await loadState(true, true);
  const elapsed = Date.now() - t0;
  if (elapsed < 340) await new Promise(r => setTimeout(r, 340 - elapsed));
  appState.scanning = false;
  if (ringBox) ringBox.setAttribute("data-scanning", "false");
  renderOverview();
  renderModuleBars();
  showToast(t("stateRefreshed"));
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.setAttribute("data-visible", "true");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.setAttribute("data-visible", "false"), 2200);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-tone-mode", theme);
  document.documentElement.classList.toggle("dark", theme === "dark");
  const toggleBtn = document.getElementById("themeToggleBtn");
  const lbl = theme === "dark" ? t("light") : t("dark");
  if (toggleBtn) {
    toggleBtn.setAttribute("aria-label", lbl);
    toggleBtn.setAttribute("title", lbl);
  }
  const iconEl = document.getElementById("themeIcon");
  if (iconEl) {
    iconEl.innerHTML = theme === "dark"
      ? '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"></path>'
      : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
  }
}

function toggleTheme() {
  const next = (document.documentElement.getAttribute("data-theme") || "light") === "dark" ? "light" : "dark";
  localStorage.setItem("opd-tone-theme", next);
  applyTheme(next);
}

function setLang(lang) {
  const next = lang === "en" ? "en" : "zh";
  if (appState.lang === next) return;
  appState.lang = next;
  localStorage.setItem("oplus-lang", appState.lang);
  document.documentElement.lang = appState.lang === "en" ? "en" : "zh-CN";
  applyTheme(document.documentElement.getAttribute("data-theme") || "light");
  renderAll();
}

function toggleLang() {
  setLang(appState.lang === "zh" ? "en" : "zh");
}

async function switchDeviceSerial(serial) {
  appState.activeSerial = serial || "";
  appState.screenSynced = false;
  appState.screenAsleep = false;
  appState.liveAspect = null;
  appState.chassisOrient = "";
  const screen = document.getElementById("deviceScreen");
  const asleepEl = document.getElementById("screenAsleepOverlay");
  if (screen) screen.setAttribute("data-synced", "false");
  if (asleepEl) asleepEl.classList.add("hidden");
  await loadState(true);
}

async function loadState(forceRefresh = false, silent = false) {
  const btn = document.getElementById("refreshBtn");
  if (btn && !silent) btn.disabled = true;
  let isLocal = false;
  let loadedLocal = false;

  try {
    const hCtrl = new AbortController();
    const tm = setTimeout(() => hCtrl.abort(), 1400);
    const hRes = await fetch("/api/health", { signal: hCtrl.signal, cache: "no-store" });
    clearTimeout(tm);
    if (hRes.ok) {
      const hd = await hRes.json();
      if (hd.mode === "local") {
        isLocal = true;
        appState.csrfToken = hd.csrfToken || "";
      }
    }
  } catch (_) {}

  if (isLocal) {
    try {
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 15000);
      const q = [];
      if (forceRefresh) q.push("refresh=1");
      if (appState.activeSerial) q.push(`serial=${encodeURIComponent(appState.activeSerial)}`);
      const res = await fetch(`/api/state${q.length ? "?" + q.join("&") : ""}`, { signal: ctrl.signal, cache: "no-store" });
      clearTimeout(tm);
      if (res.ok) {
        const data = await res.json();
        if (data && data.catalog) {
          appState.actualMode = "local";
          appState.catalog = data.catalog;
          appState.device = data.device;
          if (data.device && data.device.activeSerial) {
            appState.activeSerial = data.device.activeSerial;
          }
          loadedLocal = true;
        }
      }
    } catch (_) {}
  }

  if (!loadedLocal) {
    const res = await fetch("./catalog.json", { cache: "no-store" });
    appState.catalog = await res.json();
    appState.actualMode = "static";
    appState.device = null;
  }

  if (!forceRefresh) applyPreset("balanced", false);
  renderAll();
  if (btn && !silent) btn.disabled = false;
  if (forceRefresh && !silent) showToast(t("stateRefreshed"));
}

function lockedReasonFor(pkg) {
  const d = appState.device;
  if (!d || !d.connected) return "";
  if ((d.cellularGuards || []).includes(pkg)) return t("lockedCellular");
  if ((d.dynamicGuards || []).includes(pkg)) return t("lockedRole");
  return "";
}

function isInstalledOnDevice(pkg) {
  const d = appState.device;
  if (!d || !d.connected || !Array.isArray(d.installedPackages) || d.installedPackages.length === 0) return true;
  return d.installedPackages.includes(pkg);
}

function visiblePackagesFor(mod) {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  if (!connected) {
    if (mod.vendorScope && mod.vendorScope !== "oplus") return [];
    return mod.packages;
  }
  return mod.packages.filter(p => isInstalledOnDevice(p.pkg));
}

function applyPreset(presetId, rerender = true) {
  const preset = appState.catalog.presets[presetId];
  if (!preset) return;
  appState.activePreset = presetId;
  for (const mod of appState.catalog.modules) {
    const act = preset.modules[mod.id] || "skip";
    appState.moduleActions[mod.id] = act;
    for (const p of mod.packages) {
      const locked = Boolean(lockedReasonFor(p.pkg));
      const installed = isInstalledOnDevice(p.pkg);
      appState.pkgSelected[p.pkg] = !locked && installed && act !== "skip" && p.defaultSelected;
    }
  }
  appState.selectedTweaks = new Set(preset.tweaks || []);
  appState.maintain = Boolean(preset.maintain);
  appState.maintainDexopt = false;
  if (rerender) {
    renderAll();
    showToast(pick(preset, "name", "nameEn"));
  }
}

function clearCleanSelection() {
  appState.activePreset = "custom";
  for (const mod of appState.catalog.modules) {
    appState.moduleActions[mod.id] = "skip";
    for (const p of mod.packages) appState.pkgSelected[p.pkg] = false;
  }
  appState.maintain = false;
  appState.maintainDexopt = false;
  appState.cleanApks = false;
  appState.cleanQuickApp = false;
  renderCleanView();
  renderModuleBars();
  showToast(t("clearModule"));
}

function clearBoostSelection() {
  appState.activePreset = "custom";
  appState.selectedTweaks.clear();
  appState.dpi = "";
  appState.gms = "";
  appState.dns = "";
  renderBoostView();
  renderModuleBars();
  showToast(t("clearModule"));
}

function selectRecommendedTweaks() {
  const preset = appState.catalog.presets && appState.catalog.presets.balanced;
  appState.selectedTweaks = new Set((preset && preset.tweaks) || []);
  renderBoostView();
  renderModuleBars();
  showToast(t("selectRecTweaks"));
}

function clearAll() {
  appState.activePreset = "custom";
  for (const mod of appState.catalog.modules) {
    appState.moduleActions[mod.id] = "skip";
    for (const p of mod.packages) appState.pkgSelected[p.pkg] = false;
  }
  appState.selectedTweaks.clear();
  appState.maintain = false;
  appState.maintainDexopt = false;
  appState.cleanApks = false;
  appState.dpi = "";
  appState.gms = "";
  appState.dns = "";
  appState.installApps.clear();
  renderAll();
}

function setPkgQuery(v) {
  appState.pkgSearch = (v || "").trim().toLowerCase();
  renderModules();
}

function setPkgFilter(f) {
  appState.pkgFilter = f;
  renderPkgFilters();
  renderModules();
}

function setTpQuery(v) {
  appState.tpSearch = (v || "").trim().toLowerCase();
  renderThirdPartyApps();
}

function exportProfileJson() {
  const plan = buildCurrentPlan();
  const blob = new Blob([JSON.stringify(plan, null, 2) + "\n"], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `cleanyourdroid-profile-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(t("exportedToast"));
}

function handleImportProfile(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ""));
      if (!data || typeof data !== "object") throw new Error("bad");
      clearAll();
      for (const op of data.packageOps || []) {
        if (!op.pkg || lockedReasonFor(op.pkg) || !isInstalledOnDevice(op.pkg)) continue;
        const mod = appState.catalog.modules.find(m => m.packages.some(p => p.pkg === op.pkg));
        if (mod) {
          appState.moduleActions[mod.id] = op.action || mod.defaultAction;
          appState.pkgSelected[op.pkg] = true;
        }
      }
      appState.selectedTweaks = new Set(data.tweaks || []);
      appState.maintain = Boolean(data.maintain);
      appState.maintainDexopt = Boolean(data.maintainDexopt);
      appState.cleanApks = Boolean(data.cleanApks);
      appState.dpi = data.dpi || "";
      appState.gms = data.gms || "";
      appState.dns = data.dns || "";
      appState.installApps = new Set(data.installApps || []);
      renderAll();
      showToast(t("importedToast"));
    } catch (_) {
      showToast(t("invalidJsonToast"));
    } finally {
      input.value = "";
    }
  };
  reader.readAsText(file);
}

function toggleModuleSwitch(modId, ev) {
  if (ev) ev.stopPropagation();
  appState.activePreset = "custom";
  const mod = appState.catalog.modules.find(m => m.id === modId);
  const turningOn = (appState.moduleActions[modId] || "skip") === "skip";
  appState.moduleActions[modId] = turningOn ? mod.defaultAction : "skip";
  for (const p of visiblePackagesFor(mod)) {
    const locked = Boolean(lockedReasonFor(p.pkg));
    appState.pkgSelected[p.pkg] = turningOn ? (!locked && p.defaultSelected) : false;
  }
  renderCleanView();
  renderSummary();
}

function togglePackage(modId, pkg) {
  if (lockedReasonFor(pkg)) return;
  appState.activePreset = "custom";
  const next = !appState.pkgSelected[pkg];
  appState.pkgSelected[pkg] = next;
  const mod = appState.catalog.modules.find(m => m.id === modId);
  if (next && (appState.moduleActions[modId] || "skip") === "skip") {
    appState.moduleActions[modId] = mod.defaultAction;
  } else if (!next && !mod.packages.some(p => appState.pkgSelected[p.pkg])) {
    appState.moduleActions[modId] = "skip";
  }
  renderCleanView();
  renderSummary();
}

function toggleDrawer(modId) {
  appState.expandedMods[modId] = !appState.expandedMods[modId];
  renderModules();
}

function toggleCleanup(kind) {
  if (kind === "quick") {
    appState.maintain = !appState.maintain;
    if (!appState.maintain) appState.maintainDexopt = false;
  } else if (kind === "apks") {
    appState.cleanApks = !appState.cleanApks;
  } else if (kind === "dexopt") {
    appState.maintainDexopt = !appState.maintainDexopt;
    if (appState.maintainDexopt) appState.maintain = true;
  }
  renderCleanView();
  renderSummary();
}

function calcRelativeDpi(phys, mode) {
  if (mode === "compact") return Math.round((phys * 0.905) / 10) * 10;
  if (mode === "large") return Math.round((phys * 1.095) / 10) * 10;
  return phys;
}

function toggleTweak(id) {
  appState.activePreset = "custom";
  if (appState.selectedTweaks.has(id)) appState.selectedTweaks.delete(id);
  else appState.selectedTweaks.add(id);
  renderBoostView();
  renderSummary();
}

function selectRecommendedRemovable() {
  const mod = appState.catalog.modules.find(m => m.id === "09");
  if (!mod) return;
  appState.activePreset = "custom";
  appState.moduleActions["09"] = "uninstall";
  for (const p of visiblePackagesFor(mod)) appState.pkgSelected[p.pkg] = Boolean(p.recommended);
  renderCleanView();
  renderSummary();
  showToast(t("selectRec"));
}

// =========================================================================
// Render Chrome & Views
// =========================================================================
function renderChromeLabels() {
  document.title = t("brand");
  document.getElementById("brandTitle").textContent = t("brand");

  const enBtn = document.getElementById("langEnBtn");
  const zhBtn = document.getElementById("langZhBtn");
  if (enBtn) enBtn.setAttribute("data-active", String(appState.lang === "en"));
  if (zhBtn) zhBtn.setAttribute("data-active", String(appState.lang !== "en"));

  const refreshBtn = document.getElementById("refreshBtn");
  if (refreshBtn) {
    refreshBtn.setAttribute("aria-label", t("refresh"));
    refreshBtn.setAttribute("title", t("refresh"));
  }

  const aiTopBtn = document.getElementById("topbarAiBtn");
  if (aiTopBtn) aiTopBtn.innerHTML = `${iconSvg("sparkles", "svg-ico svg-ico-sm")} ${t("smartAiFix")}`;

  for (const [, meta] of Object.entries(VIEW_META)) {
    const el = document.getElementById(meta.navId);
    if (el) el.innerHTML = `${iconSvg(meta.icon, "svg-ico svg-ico-sm")} <span>${t(meta.titleKey)}</span>`;
    const h1 = document.getElementById(meta.h1Id);
    if (h1) h1.textContent = t(meta.titleKey);
  }
  updateTopbarMeta();

  document.getElementById("healthScoreUnit").textContent = t("scoreUnit");
  document.getElementById("hAuditItems").textContent = t("hAuditItems");
  document.getElementById("hHardwareMetrics").textContent = t("hHardwareMetrics");

  document.getElementById("importProfileBtn").textContent = t("importJson");
  document.getElementById("exportProfileBtn").textContent = t("exportJson");
  document.getElementById("hModules").textContent = t("hModules");
  document.getElementById("pkgSearchInput").placeholder = t("searchPkg");
  document.getElementById("hRemovable").textContent = t("hRemovable");
  document.getElementById("selectRecRemovableBtn").textContent = t("selectRec");
  const hQa = document.getElementById("hQuickApp");
  if (hQa) {
    hQa.textContent = t("hQuickApp");
    document.getElementById("qaSafeBtn").textContent = t("qaSafeBtn");
    document.getElementById("qaAllBtn").textContent = t("qaAllBtn");
    document.getElementById("qaRestoreBtn").textContent = t("qaRestoreBtn");
  }
  document.getElementById("hCleanup").textContent = t("hCleanup");

  document.getElementById("hPrefs").textContent = t("hPrefs");
  document.getElementById("hTweaks").textContent = t("hTweaks");
  document.getElementById("selectRecTweaksBtn").textContent = t("selectRecTweaks");
  document.getElementById("applyCustomTweaksBtn").textContent = t("applyCustomTweaks");

  document.getElementById("apkDropTitle").textContent = t("apkDropTitle");
  if (!apkUploading) document.getElementById("apkDropStatus").textContent = t("apkDropIdle");
  document.getElementById("apkChooseBtn").textContent = t("apkChoose");
  document.getElementById("tpSearchInput").placeholder = t("searchTp");

  document.getElementById("hMaintTools").textContent = t("hMaintTools");
  document.getElementById("hSnapshots").textContent = t("hSnapshots");
  document.getElementById("exportReportBtn").textContent = t("exportReport");
  document.getElementById("newSnapBtn").textContent = t("newSnap");
  document.getElementById("toolsRestoreBtn").textContent = t("tRestore");

  document.getElementById("modalCopyBtn").textContent = t("copy");
  document.getElementById("modalCloseBtn").textContent = t("done");
  document.querySelectorAll('[data-dialog-close="true"]').forEach(btn => {
    btn.setAttribute("aria-label", t("closeModal"));
    btn.setAttribute("title", t("closeModal"));
  });
}

function renderPkgFilters() {
  const el = document.getElementById("pkgFilterPills");
  const items = [["all", t("fAll")], ["running", t("fRunning")], ["disabled", t("fDisabled")], ["rec", t("fRec")]];
  el.innerHTML = items.map(([id, label]) => {
    const active = appState.pkgFilter === id;
    return `
      <button type="button" class="tone-segmented-item" role="radio" aria-checked="${active}" data-state="${active ? "active" : "inactive"}" onclick="setPkgFilter('${id}')">${label}</button>
    `;
  }).join("");
}

function renderAll() {
  renderChromeLabels();
  renderPkgFilters();
  renderSidebarDevice();
  renderOverview();
  renderCleanView();
  renderBoostView();
  renderAppsView();
  renderSnapshots();
  renderTools();
  renderModuleBars();
}

function renderSidebarDevice() {
  const dot = document.getElementById("modeDot");
  const batEl = document.getElementById("sidebarBat");
  const modelEl = document.getElementById("sidebarModel");
  const osEl = document.getElementById("sidebarOs");
  const refreshBtn = document.getElementById("refreshBtn");
  const devSel = document.getElementById("deviceSelect");
  const guideBtn = document.getElementById("setupGuideBtn");
  const topGuideBtn = document.getElementById("topbarGuideBtn");
  const d = appState.device;
  const fw = (appState.catalog && appState.catalog.baselineFirmware) || {};
  const connected = appState.actualMode === "local" && d && d.connected;
  const connStatus = (d && d.connectionStatus) || (connected ? "connected" : "no-device");
  const permUnlocked = connected ? (d.permUnlocked != null ? Boolean(d.permUnlocked) : d.props.perm_monitor === "false") : false;

  const devList = (d && Array.isArray(d.devices)) ? d.devices : [];
  if (devList.length > 1) {
    devSel.classList.remove("hidden");
    devSel.innerHTML = devList.map(item => {
      const lbl = `${item.model} (${item.transport === "wifi" ? "Wi-Fi" : "USB"})`;
      return `<option value="${escAttr(item.serial)}" ${item.serial === appState.activeSerial ? "selected" : ""}>${escHtml(lbl)}</option>`;
    }).join("");
  } else {
    devSel.classList.add("hidden");
  }

  const needsSetup = !connected || !permUnlocked;
  if (guideBtn) {
    guideBtn.classList.toggle("hidden", !needsSetup);
    guideBtn.textContent = t("setupGuideBtn");
  }
  if (topGuideBtn) {
    topGuideBtn.classList.toggle("hidden", !needsSetup);
    topGuideBtn.innerHTML = `${iconSvg("link", "svg-ico svg-ico-xs")} ${t("setupGuideBtn")}`;
  }

  const geo = parseDeviceGeometry();
  const model = connected
    ? (d.props.market_name || `${d.props.brand || ""} ${d.props.model || ""}`.trim())
    : (geo.model || fw.market_name || "OPPO Pad Mini");
  const osVer = connected
    ? (d.osDisplay || (d.props.coloros ? `ColorOS ${d.props.coloros}` : `Android ${d.props.android}`))
    : (appState.actualMode === "local"
      ? (connStatus === "unauthorized" ? t("unauthShort") : (connStatus === "adb-missing" ? t("adbMissingShort") : t("disconnectedShort")))
      : t("onlineShort"));

  if (modelEl) modelEl.textContent = model;
  if (osEl) osEl.textContent = osVer;
  if (batEl) {
    batEl.textContent = (connected && d.battery && d.battery.level != null) ? `${d.battery.level}%` : "";
  }

  if (connected) {
    if (dot) dot.setAttribute("data-tone", "success");
    if (refreshBtn) refreshBtn.classList.remove("hidden");
  } else if (appState.actualMode === "local") {
    if (dot) dot.setAttribute("data-tone", connStatus === "adb-missing" ? "danger" : "warning");
    if (refreshBtn) refreshBtn.classList.remove("hidden");
  } else {
    if (dot) dot.setAttribute("data-tone", "neutral");
    if (refreshBtn) refreshBtn.classList.add("hidden");
  }

  const cleanCmdBtn = document.getElementById("cleanCmdBtn");
  const cleanRunBtn = document.getElementById("cleanRunBtn");
  if (cleanCmdBtn) cleanCmdBtn.innerHTML = `${iconSvg("terminal", "svg-ico svg-ico-sm")} ${t("dockCmd")}`;
  if (cleanRunBtn) {
    cleanRunBtn.innerHTML = connected
      ? `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("cleanRunBtn")}`
      : `${iconSvg("check", "svg-ico svg-ico-sm")} ${appState.actualMode === "local" ? t("dockSave") : t("dockCopyCmd")}`;
  }

  const boostCmdBtn = document.getElementById("boostCmdBtn");
  const boostRunBtn = document.getElementById("boostRunBtn");
  if (boostCmdBtn) boostCmdBtn.innerHTML = `${iconSvg("terminal", "svg-ico svg-ico-sm")} ${t("dockCmd")}`;
  if (boostRunBtn) {
    boostRunBtn.innerHTML = connected
      ? `${iconSvg("zap", "svg-ico svg-ico-sm")} ${t("boostRunBtn")}`
      : `${iconSvg("check", "svg-ico svg-ico-sm")} ${appState.actualMode === "local" ? t("dockSave") : t("dockCopyCmd")}`;
  }
}

function animateRing(id, pct, radius = 58) {
  const el = document.getElementById(id);
  if (!el) return;
  const c = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  requestAnimationFrame(() => {
    el.style.strokeDashoffset = (c * (1 - clamped / 100)).toFixed(1);
  });
}

function computeHealthScore() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const balanced = (appState.catalog && appState.catalog.presets && appState.catalog.presets.balanced) || { modules: {}, tweaks: [] };
  const coreTweaks = balanced.tweaks || [];

  if (!connected) {
    let demoBloat = 0;
    for (const mod of (appState.catalog && appState.catalog.modules) || []) {
      if (mod.id === "09") continue;
      if ((balanced.modules || {})[mod.id] && balanced.modules[mod.id] !== "skip") {
        demoBloat += visiblePackagesFor(mod).filter(p => p.defaultSelected).length;
      }
    }
    const pendingBloat = demoBloat || 12;
    const pendingTweaks = coreTweaks.length || 5;
    const pendingQa = 1;
    const leftoverApks = 0;
    const score = 72;
    const targetScore = 96;
    return {
      isDemo: true,
      score,
      targetScore,
      gradeTone: "warning",
      issueCount: pendingBloat + pendingTweaks + pendingQa,
      pendingBloat,
      pendingTweaks,
      pendingQa,
      leftoverApks,
      apkSizeMb: 0,
      tpCount: 0,
      hasQuickApps: false
    };
  }

  const disSet = new Set(d.disabledPackages || []);
  const opMap = d.protectedAppops || {};
  let totalRecBloat = 0;
  let pendingBloat = 0;
  for (const mod of appState.catalog.modules || []) {
    if (mod.id === "09") continue;
    const act = (balanced.modules || {})[mod.id] || "skip";
    if (act === "skip") continue;
    for (const p of visiblePackagesFor(mod)) {
      if (!p.defaultSelected || lockedReasonFor(p.pkg)) continue;
      totalRecBloat += 1;
      const done = disSet.has(p.pkg) || String(opMap[p.pkg] || "").includes("ignore");
      if (!done) pendingBloat += 1;
    }
  }
  const bloatPts = totalRecBloat > 0 ? Math.round(35 * ((totalRecBloat - pendingBloat) / totalRecBloat)) : 35;

  const activeSet = new Set(d.activeTweaks || []);
  const pendingTweaks = coreTweaks.filter(id => !activeSet.has(id)).length;
  const tweakPts = coreTweaks.length > 0 ? Math.round(30 * ((coreTweaks.length - pendingTweaks) / coreTweaks.length)) : 30;

  const qas = Array.isArray(d.quickApps) ? d.quickApps : [];
  const safeQas = qas.filter(q => q.safeDefault !== false);
  const pendingQa = safeQas.filter(q => !q.suspended && !q.disabled).length;
  const qaPts = safeQas.length > 0 ? Math.round(15 * ((safeQas.length - pendingQa) / safeQas.length)) : 15;

  const apks = d.downloadApks || { count: 0, sizeMb: 0 };
  const leftoverApks = apks.count || 0;
  const apkSizeMb = apks.sizeMb || 0;
  const memPct = d.memory && d.memory.totalMb ? Math.round((d.memory.availableMb / d.memory.totalMb) * 100) : 35;
  const diskUsedPct = d.disk && d.disk.pct ? parseInt(d.disk.pct, 10) : 24;
  const diskFreePct = Math.max(0, 100 - (isNaN(diskUsedPct) ? 24 : diskUsedPct));

  let storagePts = 20;
  if (leftoverApks > 0) storagePts -= Math.min(8, leftoverApks * 2 + (apkSizeMb > 100 ? 3 : 0));
  if (memPct < 20) storagePts -= 6;
  else if (memPct < 30) storagePts -= 3;
  if (diskFreePct < 15) storagePts -= 6;
  else if (diskFreePct < 25) storagePts -= 2;
  storagePts = Math.max(4, storagePts);

  const score = Math.max(20, Math.min(100, bloatPts + tweakPts + qaPts + storagePts));
  const targetStoragePts = Math.min(20, storagePts + (leftoverApks > 0 ? Math.min(8, leftoverApks * 2 + (apkSizeMb > 100 ? 3 : 0)) : 2));
  const targetScore = Math.min(100, Math.max(score, 35 + 30 + 15 + targetStoragePts));
  const gradeTone = score >= 88 ? "ok" : (score >= 65 ? "warning" : "danger");
  const issueCount = pendingBloat + pendingTweaks + pendingQa + (leftoverApks > 0 ? 1 : 0);

  return {
    isDemo: false,
    score,
    targetScore,
    gradeTone,
    issueCount,
    pendingBloat,
    pendingTweaks,
    pendingQa,
    leftoverApks,
    apkSizeMb,
    tpCount: (d.thirdPartyApps || []).length,
    hasQuickApps: qas.length > 0
  };
}

function buildSmartFixPlan() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const balanced = (appState.catalog && appState.catalog.presets && appState.catalog.presets.balanced) || { modules: {}, tweaks: [] };
  const disSet = new Set((connected && d.disabledPackages) || []);
  const opMap = (connected && d.protectedAppops) || {};
  const activeSet = new Set((connected && d.activeTweaks) || []);

  const packageOps = [];
  let estRam = 0;
  for (const mod of (appState.catalog && appState.catalog.modules) || []) {
    if (mod.id === "09") continue;
    const act = (balanced.modules || {})[mod.id] || "skip";
    if (act === "skip") continue;
    const avail = visiblePackagesFor(mod);
    const pending = avail.filter(p => {
      if (!p.defaultSelected || lockedReasonFor(p.pkg)) return false;
      if (!connected) return true;
      return !disSet.has(p.pkg) && !String(opMap[p.pkg] || "").includes("ignore");
    });
    if (pending.length > 0) {
      estRam += Math.round(mod.estRamMb * (pending.length / Math.max(1, avail.length)));
      for (const p of pending) packageOps.push({ module: mod.id, pkg: p.pkg, action: act });
    }
  }
  const tweaks = (balanced.tweaks || []).filter(id => !connected || !activeSet.has(id));
  const cleanApks = Boolean(connected && d.downloadApks && d.downloadApks.count > 0);
  const quickAppMode = pendingQuickAppsCount() > 0 ? "safe" : "";
  return {
    serial: appState.activeSerial || "",
    preset: "balanced",
    packageOps,
    estRamMb: estRam,
    tweaks,
    maintain: true,
    maintainDexopt: false,
    cleanApks,
    quickAppMode,
    dpi: "",
    gms: "",
    dns: "",
    installApps: [],
    toolAction: ""
  };
}

function handleSmartPrimaryAction() {
  const mode = heroCtaMode();
  if (mode === "connect" || mode === "unlock") {
    openGuideModal();
    return;
  }
  if (mode === "demo") {
    switchView("clean");
    return;
  }
  const health = computeHealthScore();
  if (health.issueCount === 0 && health.score >= 95) {
    runSmartScan();
    return;
  }
  const plan = buildSmartFixPlan();
  if (countPlanItems(plan) === 0) {
    runSmartScan();
    return;
  }
  openExecConfirm(plan);
}

function handleSmartSecondaryAction() {
  const mode = heroCtaMode();
  if (mode === "demo") {
    openGuideModal();
    return;
  }
  if (mode === "connect" || mode === "unlock") {
    switchView("clean");
    return;
  }
  const health = computeHealthScore();
  if (health.issueCount === 0 && health.score >= 95) {
    switchView("clean");
    return;
  }
  runSmartScan();
}

function handleSmartAiAction() {
  handleAiHandoff(buildSmartFixPlan());
}

function formatDiskSize(raw) {
  if (!raw) return "256 GB";
  return String(raw).replace(/^(\d+(?:\.\d+)?)\s*([GMKT])i?$/i, "$1 $2B");
}

function renderOverview() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const health = computeHealthScore();
  const disabledCnt = connected ? (d.counts.disabled ?? 0) : 0;
  const shieldCnt = (appState.catalog.redline || []).length + (connected ? (d.dynamicGuards || []).length + (d.cellularGuards || []).length : 0);

  // Score Ring & Headline
  const ringEl = document.getElementById("healthScoreRing");
  const numEl = document.getElementById("healthScoreNum");
  const hlEl = document.getElementById("healthHeadline");
  if (ringEl) ringEl.setAttribute("data-tone", health.gradeTone);
  if (numEl && !appState.scanning) numEl.textContent = String(health.score);
  if (!appState.scanning) animateRing("healthScoreRing", health.score, 58);

  if (hlEl && !appState.scanning) {
    if (health.isDemo) {
      hlEl.textContent = t("scoreDemoHeadline", { n: health.issueCount });
    } else if (health.issueCount === 0 && health.score >= 92) {
      hlEl.textContent = t("scoreOptimal");
    } else {
      hlEl.textContent = health.score >= 78
        ? t("scoreGood", { n: health.issueCount })
        : t("scoreNeedsFix", { n: health.issueCount });
    }
  }

  // Primary & Secondary CTAs (AI action lives in Topbar just like ToneNote)
  const ctaMode = heroCtaMode();
  const fixBtn = document.getElementById("smartFixBtn");
  const scanBtn = document.getElementById("smartScanBtn");
  if (fixBtn && scanBtn) {
    if (ctaMode === "connect") {
      fixBtn.innerHTML = `${iconSvg("link", "svg-ico svg-ico-sm")} ${t("heroConnectCta")}`;
      scanBtn.innerHTML = `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("smartBrowseClean")}`;
    } else if (ctaMode === "unlock") {
      fixBtn.innerHTML = `${iconSvg("shield-check", "svg-ico svg-ico-sm")} ${t("heroUnlockCta")}`;
      scanBtn.innerHTML = `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("smartBrowseClean")}`;
    } else if (ctaMode === "demo") {
      fixBtn.innerHTML = `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("smartBrowseClean")}`;
      scanBtn.innerHTML = `${iconSvg("link", "svg-ico svg-ico-sm")} ${t("setupGuideBtn")}`;
    } else if (health.issueCount === 0 && health.score >= 95) {
      fixBtn.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-sm")} ${t("smartFixAllGood")}`;
      scanBtn.innerHTML = `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("modClean")}`;
    } else {
      fixBtn.innerHTML = `${iconSvg("zap", "svg-ico svg-ico-sm")} ${t("smartFixBtn", { s: health.targetScore })}`;
      scanBtn.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-sm")} ${t("smartRescan")}`;
    }
  }

  // 4 Flat ToneNote Checkup Tiles (Zero boxed badges, zero .icon-box squares)
  const auditCards = [
    {
      view: "clean",
      scroll: "",
      icon: "broom",
      title: t("auditCleanTitle"),
      tone: health.pendingBloat > 0 ? "warning" : "ok",
      val: health.pendingBloat > 0 ? t("auditCleanBadgeIssue", { n: health.pendingBloat }) : t("auditCleanBadgeOk")
    },
    {
      view: "boost",
      scroll: "",
      icon: "zap",
      title: t("auditBoostTitle"),
      tone: health.pendingTweaks > 0 ? "warning" : "ok",
      val: health.pendingTweaks > 0 ? t("auditBoostBadgeIssue", { n: health.pendingTweaks }) : t("auditBoostBadgeOk")
    },
    {
      view: "clean",
      scroll: health.hasQuickApps ? "quickapp" : "",
      icon: "shield-ban",
      title: t("auditQaTitle"),
      tone: health.pendingQa > 0 ? "warning" : "ok",
      val: health.pendingQa > 0 ? t("auditQaBadgeIssue", { n: health.pendingQa }) : t("auditQaBadgeOk")
    },
    {
      view: "apps",
      scroll: "",
      icon: "package",
      title: t("auditAppsTitle"),
      tone: health.leftoverApks > 0 ? "warning" : "muted",
      val: health.leftoverApks > 0
        ? t("auditAppsBadgeApks", { n: health.leftoverApks })
        : (health.isDemo ? t("modApps") : t("auditAppsBadgeCount", { n: health.tpCount }))
    }
  ];

  const auditGrid = document.getElementById("auditGrid");
  if (auditGrid) {
    auditGrid.innerHTML = auditCards.map(c => `
      <button type="button" class="audit-tile tone-focus" onclick="switchView('${c.view}', '${c.scroll}')">
        <span class="audit-tile-left">
          ${iconSvg(c.icon)}
          <span class="audit-tile-title">${escHtml(c.title)}</span>
        </span>
        <span class="audit-tile-right">
          <span class="audit-tile-val tone-tabular" data-tone="${c.tone}">${escHtml(c.val)}</span>
          <span class="audit-tile-arrow" aria-hidden="true">${iconSvg("chevron-right", "svg-ico svg-ico-xs")}</span>
        </span>
      </button>
    `).join("");
  }

  // 4 Flat Hardware KPI Tiles (Clean label + figure + 4px hairline bar, zero cramped donuts)
  const memPct = connected && d.memory.totalMb ? Math.round((d.memory.availableMb / d.memory.totalMb) * 100) : 35;
  const memGb = connected ? `${(d.memory.availableMb / 1024).toFixed(1)} GB` : "8 GB";
  const diskUsedPct = connected && d.disk.pct ? parseInt(d.disk.pct, 10) : 24;
  const diskFreePct = Math.max(0, 100 - (isNaN(diskUsedPct) ? 24 : diskUsedPct));
  const diskAvail = connected && d.disk.avail ? formatDiskSize(d.disk.avail) : "256 GB";

  const bat = connected && d.battery ? d.battery : { level: null, tempC: null, charging: false, powerW: null };
  const batPct = bat.level != null ? bat.level : 0;
  const batVal = bat.level != null ? `${bat.level}%` : t("pendingConn");
  const batLbl = bat.level != null
    ? (bat.charging
      ? `${t("batCharging")}${bat.powerW != null && bat.powerW >= 0.5 ? ` · ${bat.powerW}W` : ""}`
      : (bat.tempC != null ? `${t("batLabel")} · ${bat.tempC}°C` : t("batLive")))
    : t("batLive");

  const unit = t("unitItem");
  const disabledVal = connected ? `${disabledCnt}${unit ? " " + unit : ""}` : t("readyWord");
  document.getElementById("heroMetrics").innerHTML = `
    <div class="kpi-tile">
      <div class="kpi-lbl">${connected ? t("memAvail") : t("memDemo")}</div>
      <div class="kpi-val tone-tabular">${escHtml(memGb)}</div>
      <div class="kpi-bar" aria-hidden="true"><span class="kpi-bar-fill" data-tone="ok" style="width:${memPct}%;"></span></div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-lbl">${t("diskAvail")}</div>
      <div class="kpi-val tone-tabular">${escHtml(diskAvail)}</div>
      <div class="kpi-bar" aria-hidden="true"><span class="kpi-bar-fill" style="width:${diskFreePct}%;"></span></div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-lbl">${escHtml(batLbl)}</div>
      <div class="kpi-val tone-tabular">${escHtml(batVal)}</div>
      <div class="kpi-bar" aria-hidden="true"><span class="kpi-bar-fill" data-tone="${bat.charging ? "ok" : ""}" style="width:${batPct}%;"></span></div>
    </div>
    <div class="kpi-tile">
      <div class="kpi-lbl">${t("disabledBloat")}</div>
      <div class="kpi-val tone-tabular">${escHtml(disabledVal)}</div>
      <div class="kpi-sub">${escHtml(t("kpiShieldSub", { n: shieldCnt }))}</div>
    </div>
  `;

  renderHeroStageFrame();
}

// =========================================================================
// VIEW 2: 垃圾清理 (One-Click Cleaner + On-Demand Progressive Disclosure)
// =========================================================================
function toggleCleanDrawer(kind) {
  const opening = appState.cleanOpenDrawer !== kind;
  appState.cleanOpenDrawer = opening ? kind : "";
  renderCleanView();
  if (opening) {
    const map = { system: "cleanDrawerSystem", removable: "cleanDrawerRemovable", quickapp: "cleanDrawerQuickApp", storage: "cleanDrawerStorage" };
    const el = document.getElementById(map[kind]);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "nearest" }), 40);
  }
}

function toggleCleanCategory(kind, ev) {
  if (ev) ev.stopPropagation();
  const preset = appState.catalog.presets[appState.activePreset] || appState.catalog.presets.balanced;
  if (kind === "system") {
    const sysMods = appState.catalog.modules.filter(m => m.id !== "09");
    const anyOn = sysMods.some(m => (appState.moduleActions[m.id] || "skip") !== "skip" && visiblePackagesFor(m).some(p => appState.pkgSelected[p.pkg]));
    for (const mod of sysMods) {
      const act = anyOn ? "skip" : ((preset && preset.modules[mod.id]) || "skip");
      appState.moduleActions[mod.id] = act;
      for (const p of visiblePackagesFor(mod)) {
        appState.pkgSelected[p.pkg] = !anyOn && act !== "skip" && !lockedReasonFor(p.pkg) && p.defaultSelected;
      }
    }
  } else if (kind === "removable") {
    const mod = appState.catalog.modules.find(m => m.id === "09");
    if (mod) {
      const pkgs = visiblePackagesFor(mod);
      const anyOn = pkgs.some(p => appState.pkgSelected[p.pkg]);
      appState.moduleActions["09"] = anyOn ? "skip" : "uninstall";
      for (const p of pkgs) appState.pkgSelected[p.pkg] = !anyOn && Boolean(p.recommended);
    }
  } else if (kind === "quickapp") {
    appState.cleanQuickApp = !appState.cleanQuickApp;
  } else if (kind === "storage") {
    const turningOn = !(appState.maintain || appState.cleanApks);
    appState.maintain = turningOn;
    const apks = (appState.device && appState.device.connected && appState.device.downloadApks) ? appState.device.downloadApks.count : 0;
    appState.cleanApks = turningOn && apks > 0;
    if (!turningOn) appState.maintainDexopt = false;
  }
  renderCleanView();
  renderModuleBars();
}

function renderCleanView() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const plan = buildScopedPlan("clean");

  // 1. Tier Segmented Control (轻度净化 / 日常推荐 / 极客纯净)
  const tierEl = document.getElementById("cleanTierSeg");
  if (tierEl) {
    tierEl.innerHTML = Object.entries(appState.catalog.presets).map(([id, p]) => {
      const active = appState.activePreset === id;
      return `<button type="button" class="tone-segmented-item" role="radio" aria-checked="${active}" data-state="${active ? "active" : "inactive"}" onclick="applyPreset('${id}')">${escHtml(pick(p, "name", "nameEn"))}</button>`;
    }).join("");
  }

  // 2. Clean Hero Summary Headline
  const totalCleanItems = plan.packageOps.length + (plan.quickAppMode ? pendingQuickAppsCount() : 0) + (plan.maintain ? 1 : 0) + (plan.cleanApks ? 1 : 0);
  const hlEl = document.getElementById("cleanHeroHeadline");
  if (hlEl) {
    if (totalCleanItems === 0) {
      hlEl.textContent = t("cleanHeroDone");
    } else if (plan.estRamMb > 0) {
      hlEl.textContent = t("cleanHeroFound", { n: totalCleanItems, ram: formatRamEst(plan.estRamMb) });
    } else {
      hlEl.textContent = t("cleanHeroSimple", { n: totalCleanItems });
    }
  }

  // 3. Four Crisp Category Rows (Toggle Whole Category OR Expand Details)
  const sysOps = plan.packageOps.filter(op => op.module !== "09");
  const remOps = plan.packageOps.filter(op => op.module === "09");
  const remMod = appState.catalog.modules.find(m => m.id === "09");
  const remAvail = remMod ? visiblePackagesFor(remMod).length : 0;

  const qas = (connected && Array.isArray(d.quickApps)) ? d.quickApps : [];
  const qaPending = pendingQuickAppsCount();
  const apks = (connected && d.downloadApks) ? d.downloadApks : { count: 0, sizeMb: 0 };

  const sysOn = appState.catalog.modules.some(m => m.id !== "09" && (appState.moduleActions[m.id] || "skip") !== "skip" && visiblePackagesFor(m).some(p => appState.pkgSelected[p.pkg]));
  const remOn = remOps.length > 0;
  const qaOn = Boolean(appState.cleanQuickApp && qaPending > 0);
  const storageOn = Boolean(appState.maintain || appState.cleanApks);

  const cats = [
    {
      id: "system",
      icon: "snowflake",
      title: t("cleanCatSystem"),
      stat: sysOps.length > 0 ? t("cleanCatSysStat", { n: sysOps.length, ram: formatRamEst(plan.estRamMb) }) : (sysOn ? t("auditCleanBadgeOk") : t("cleanCatOff")),
      tone: sysOps.length > 0 ? "warning" : (sysOn ? "ok" : ""),
      on: sysOn
    }
  ];

  if (remAvail > 0) {
    cats.push({
      id: "removable",
      icon: "trash",
      title: t("cleanCatRemovable"),
      stat: remOn ? t("cleanCatRemStat", { n: remOps.length }) : t("cleanCatRemAvail", { n: remAvail }),
      tone: remOn ? "warning" : "",
      on: remOn
    });
  }

  if (qas.length > 0) {
    cats.push({
      id: "quickapp",
      icon: "shield-ban",
      title: t("cleanCatQuickApp"),
      stat: qaPending > 0 ? t("auditQaBadgeIssue", { n: qaPending }) : t("auditQaBadgeOk"),
      tone: qaPending > 0 ? "warning" : "ok",
      on: qaOn
    });
  }

  cats.push({
    id: "storage",
    icon: "broom",
    title: t("cleanCatStorage"),
    stat: storageOn
      ? (apks.count > 0 ? `${t("cleanCatStorageStat")} · ${t("cleanCatStorageApks", { n: apks.count, mb: apks.sizeMb })}` : t("cleanCatStorageStat"))
      : t("cleanCatOff"),
    tone: "",
    on: storageOn
  });

  const listEl = document.getElementById("cleanCategoryList");
  if (listEl) {
    listEl.innerHTML = cats.map(c => {
      const open = appState.cleanOpenDrawer === c.id;
      return `
        <div class="cat-row" data-open="${open}">
          <div class="cat-row-left">
            ${iconSvg(c.icon)}
            <span class="cat-row-title">${escHtml(c.title)}</span>
          </div>
          <div class="cat-row-right">
            <span class="plain-status tone-tabular" data-tone="${c.tone}">${escHtml(c.stat)}</span>
            <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="toggleCleanDrawer('${c.id}')">
              ${open ? t("collapse") : t("detailBtn")}
              <svg class="svg-ico svg-ico-xs chevron-rot" data-open="${open}" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
            <button type="button" class="tone-switch" role="switch" aria-checked="${c.on}"
              data-checked="${c.on}" data-state="${c.on ? "checked" : "unchecked"}" data-tone="primary"
              aria-label="${escAttr(c.title)}" onclick="toggleCleanCategory('${c.id}', event)">
              <span class="tone-switch-thumb"></span>
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  // 4. Collapsible Power-User Drawers (Hidden Unless Clicked)
  const drawers = {
    system: "cleanDrawerSystem",
    removable: "cleanDrawerRemovable",
    quickapp: "cleanDrawerQuickApp",
    storage: "cleanDrawerStorage"
  };
  for (const [key, domId] of Object.entries(drawers)) {
    const el = document.getElementById(domId);
    if (el) el.classList.toggle("hidden", appState.cleanOpenDrawer !== key);
  }
  if (appState.cleanOpenDrawer === "system") renderModules();
  if (appState.cleanOpenDrawer === "removable") renderRemovable();
  if (appState.cleanOpenDrawer === "quickapp") renderQuickApps();
  if (appState.cleanOpenDrawer === "storage") renderCleanup();
}

function renderModules() {
  const grid = document.getElementById("moduleGrid");
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const q = appState.pkgSearch;
  const flt = appState.pkgFilter;

  const sysMods = appState.catalog.modules.filter(m => m.id !== "09");
  const cardsHtml = sysMods.map(mod => {
    const availPkgs = visiblePackagesFor(mod);
    if (availPkgs.length === 0) return "";

    const act = appState.moduleActions[mod.id] || "skip";
    const filteredPkgs = availPkgs.filter(p => {
      const lbl = `${p.label} ${p.labelEn || ""} ${p.pkg}`.toLowerCase();
      if (q && !lbl.includes(q)) return false;
      if (flt === "running") return connected && ((d.runningMb || {})[p.pkg] || 0) > 0;
      if (flt === "disabled") {
        const isF = connected && (d.disabledPackages || []).includes(p.pkg);
        const isL = connected && ((d.protectedAppops || {})[p.pkg] || "").includes("ignore");
        return isF || isL;
      }
      if (flt === "rec") return mod.recommended && p.defaultSelected;
      return true;
    });

    if ((q || flt !== "all") && filteredPkgs.length === 0) return "";

    const selCount = availPkgs.filter(p => appState.pkgSelected[p.pkg] && !lockedReasonFor(p.pkg)).length;
    const doneCount = connected
      ? availPkgs.filter(p => (d.disabledPackages || []).includes(p.pkg) || ((d.protectedAppops || {})[p.pkg] || "").includes("ignore")).length
      : 0;
    const isOn = act !== "skip" && selCount > 0;
    const isOpen = Boolean(appState.expandedMods[mod.id]) || Boolean(q) || flt === "running" || flt === "disabled";

    const chips = filteredPkgs.map(p => {
      const lockReason = lockedReasonFor(p.pkg);
      const locked = Boolean(lockReason);
      const selected = !locked && Boolean(appState.pkgSelected[p.pkg]);
      const isFrozen = connected && (d.disabledPackages || []).includes(p.pkg);
      const isLimited = connected && ((d.protectedAppops || {})[p.pkg] || "").includes("ignore");
      const runMb = connected ? (d.runningMb || {})[p.pkg] : 0;

      let statusHtml = "";
      if (locked) statusHtml = `${iconSvg("lock", "svg-ico svg-ico-xs")}`;
      else if (isFrozen) statusHtml = '<span class="status-dot" data-kind="frozen"></span>';
      else if (isLimited) statusHtml = '<span class="status-dot" data-kind="limited"></span>';
      else if (runMb > 0) statusHtml = `<span class="chip-ram tone-tabular">${runMb}M</span><span class="status-dot" data-kind="running"></span>`;

      return `
        <button type="button" class="app-chip tone-focus" data-selected="${selected}" ${locked ? "disabled" : ""}
          data-tip="${escAttr(locked ? lockReason : p.note)}"
          onclick="togglePackage('${mod.id}', '${p.pkg}')">
          <span class="chip-left">
            <span class="chip-check">${iconSvg("check", "svg-ico svg-ico-xs")}</span>
            <span class="chip-label">${escHtml(pick(p, "label", "labelEn"))}</span>
          </span>
          <span class="chip-status">${statusHtml}</span>
        </button>
      `;
    }).join("");

    const countText = (connected && doneCount > 0)
      ? t("modStatusLine", { d: doneCount, s: selCount, t: availPkgs.length })
      : `${selCount} / ${availPkgs.length}`;

    return `
      <article class="mod-tile" data-on="${isOn}" data-expanded="${isOpen}">
        <div class="mod-main">
          <div class="mod-row-top">
            <div class="mod-identity">
              <button type="button" class="mod-identity-btn tone-focus" aria-expanded="${isOpen}" onclick="toggleDrawer('${mod.id}')">
                ${iconSvg(mod.icon)}
                <span class="mod-name">${escHtml(pick(mod, "title", "titleEn"))}</span>
              </button>
              ${tipIcon(pick(mod, "tip", "tipEn"))}
            </div>
            <button type="button" class="tone-switch" role="switch" aria-checked="${isOn}"
              data-checked="${isOn}" data-state="${isOn ? "checked" : "unchecked"}" data-tone="primary"
              aria-label="${escAttr(pick(mod, "title", "titleEn"))}" onclick="toggleModuleSwitch('${mod.id}', event)">
              <span class="tone-switch-thumb"></span>
            </button>
          </div>
          <div class="mod-footer-row">
            <span class="mod-meta-group tone-tabular">
              <span>${escHtml(countText)}</span>
              <span>${t("estRam", { n: mod.estRamMb })}</span>
            </span>
            <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="toggleDrawer('${mod.id}')">
              ${isOpen ? t("collapse") : t("pickApps")}
              <svg class="svg-ico svg-ico-xs chevron-rot" data-open="${isOpen}" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </button>
          </div>
        </div>
        ${isOpen ? `<div class="chip-drawer"><div class="chip-grid">${chips}</div></div>` : ""}
      </article>
    `;
  }).filter(Boolean).join("");

  grid.innerHTML = cardsHtml || `<div class="list-empty list-empty-span">${appState.lang === "en" ? "No matching apps" : "没有匹配的系统应用"}</div>`;
}

function renderRemovable() {
  const grid = document.getElementById("removableChipGrid");
  const mod = appState.catalog.modules.find(m => m.id === "09");
  if (!mod) return;
  const pkgs = visiblePackagesFor(mod);
  if (!pkgs.length) {
    grid.innerHTML = `<div class="list-empty list-empty-span">${appState.lang === "en" ? "No removable vendor apps present on this ROM" : "当前设备未检测到对应用户分区预装软件"}</div>`;
    return;
  }
  grid.innerHTML = pkgs.map(p => {
    const selected = Boolean(appState.pkgSelected[p.pkg]);
    return `
      <button type="button" class="app-chip tone-focus" data-selected="${selected}"
        data-tip="${escAttr(p.note)}"
        onclick="togglePackage('09', '${p.pkg}')">
        <span class="chip-left">
          <span class="chip-check">${iconSvg("check", "svg-ico svg-ico-xs")}</span>
          <span class="chip-label">${escHtml(pick(p, "label", "labelEn"))}</span>
        </span>
      </button>
    `;
  }).join("");
}

function renderQuickApps() {
  const box = document.getElementById("quickAppList");
  if (!box) return;
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const qas = (connected && Array.isArray(d.quickApps)) ? d.quickApps : [];
  if (!qas.length) {
    box.innerHTML = `<div class="list-empty">${t("auditQaOk")}</div>`;
    return;
  }
  box.innerHTML = qas.map(qa => {
    const tone = (qa.suspended || qa.disabled) ? "ok" : (qa.runningMb > 0 ? "warning" : "");
    const stTxt = qa.suspended ? t("qaSuspended") : (qa.disabled ? t("qaDisabled") : (qa.runningMb > 0 ? `${qa.runningMb} MB` : t("qaActive")));
    return `
      <div class="list-row">
        <div class="list-row-left">
          ${iconSvg("shield-ban")}
          <div class="row-text-col">
            <div class="list-row-title">
              <span>${escHtml(pick(qa, "name", "nameEn"))}</span>
              ${tipIcon(pick(qa, "note", "noteEn"))}
              ${!qa.safeDefault ? `<span class="plain-meta">${t("qaKeptParcel")}</span>` : ""}
            </div>
            <div class="list-row-sub tone-mono">${escHtml(qa.pkg)}</div>
          </div>
        </div>
        <div class="list-row-actions">
          <span class="plain-status tone-tabular" data-tone="${tone}">${escHtml(stTxt)}</span>
        </div>
      </div>
    `;
  }).join("");
}

function renderCleanup() {
  const grid = document.getElementById("cleanupGrid");
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const apks = connected && d.downloadApks ? d.downloadApks : { count: 0, sizeMb: 0 };
  const items = [
    { id: "quick", icon: "broom", title: t("cQuick"), meta: "", tip: t("cQuickTip"), on: appState.maintain },
    { id: "apks", icon: "trash", title: t("cApks"), meta: connected && apks.count > 0 ? `${apks.count} · ${apks.sizeMb} MB` : "", tip: t("cApksTip"), on: appState.cleanApks },
    { id: "dexopt", icon: "rocket", title: t("cDexopt"), meta: t("cDexoptMeta"), tip: t("cDexoptTip"), on: appState.maintainDexopt }
  ];
  grid.innerHTML = items.map(it => `
    <div class="switch-tile" data-on="${it.on}" onclick="toggleCleanup('${it.id}')">
      <div class="switch-left">
        ${iconSvg(it.icon)}
        <div class="row-text-col">
          <div class="tile-title">${escHtml(it.title)}${tipIcon(it.tip)}</div>
          ${it.meta ? `<div class="tile-meta tone-tabular">${escHtml(it.meta)}</div>` : ""}
        </div>
      </div>
      <button type="button" class="tone-switch" role="switch" aria-checked="${it.on}"
        data-checked="${it.on}" data-state="${it.on ? "checked" : "unchecked"}" data-tone="primary" aria-label="${escAttr(it.title)}">
        <span class="tone-switch-thumb"></span>
      </button>
    </div>
  `).join("");
}

// =========================================================================
// VIEW 3: 提速与隐私 (One-Click Booster + Instant Preferences)
// =========================================================================
function buildEmptyPlan(overrides = {}) {
  return {
    serial: appState.activeSerial || "",
    preset: "custom",
    packageOps: [],
    estRamMb: 0,
    tweaks: [],
    maintain: false,
    maintainDexopt: false,
    cleanApks: false,
    quickAppMode: "",
    dpi: "",
    gms: "",
    dns: "",
    installApps: [],
    toolAction: "",
    ...overrides
  };
}

function runImmediatePlan(plan) {
  if (!plan.toolAction && countPlanItems(plan) === 0) {
    showToast(t("noSelectToast"));
    return;
  }
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) {
    if (appState.actualMode === "local") handleAiHandoff(plan);
    else openExportModal("commands", plan);
    return;
  }
  openExecConfirm(plan);
}

function handleBoostOneClick() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const activeSet = new Set((connected && d.activeTweaks) || []);
  const allCore = BOOST_PACKS.flatMap(p => p.tweakIds);
  const pending = allCore.filter(id => !activeSet.has(id));
  const tweaksToRun = pending.length > 0 ? pending : allCore;
  runImmediatePlan(buildEmptyPlan({ preset: "balanced", tweaks: tweaksToRun }));
}

function runBoostPack(packId) {
  const pack = BOOST_PACKS.find(p => p.id === packId);
  if (!pack) return;
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const activeSet = new Set((connected && d.activeTweaks) || []);
  const pending = pack.tweakIds.filter(id => !activeSet.has(id));
  runImmediatePlan(buildEmptyPlan({ tweaks: pending.length > 0 ? pending : pack.tweakIds }));
}

function quickApplyDpi(mode) {
  runImmediatePlan(buildEmptyPlan({ dpi: mode }));
}

function quickApplyDns(val) {
  runImmediatePlan(buildEmptyPlan({ dns: val }));
}

function quickApplyGms() {
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  const curOn = connected ? Boolean(appState.device.gmsEnabled) : false;
  runImmediatePlan(buildEmptyPlan({ gms: curOn ? "off" : "on" }));
}

function toggleBoostAdvanced() {
  appState.boostAdvOpen = !appState.boostAdvOpen;
  renderBoostView();
  if (appState.boostAdvOpen) {
    const el = document.getElementById("boostAdvDrawer");
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "nearest" }), 40);
  }
}

function renderBoostView() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const activeSet = new Set((connected && d.activeTweaks) || []);

  // 1. Boost Hero Headline
  const allCore = BOOST_PACKS.flatMap(p => p.tweakIds);
  const pendingTotal = allCore.filter(id => !activeSet.has(id)).length;
  const hlEl = document.getElementById("boostHeroHeadline");
  if (hlEl) {
    hlEl.textContent = pendingTotal > 0 ? t("boostHeroFound", { n: pendingTotal }) : t("boostHeroDone");
  }

  // 2. Three One-Click Booster Packs
  const packEl = document.getElementById("boostPackList");
  if (packEl) {
    packEl.innerHTML = BOOST_PACKS.map(pack => {
      const pending = pack.tweakIds.filter(id => !activeSet.has(id)).length;
      const done = connected && pending === 0;
      const stat = done ? t("boostEnabledBtn") : t("boostPendingCount", { n: pending });
      return `
        <div class="cat-row">
          <div class="cat-row-left">
            ${iconSvg(pack.icon)}
            <span class="cat-row-title">${escHtml(t(pack.titleKey))}${tipIcon(t(pack.tipKey))}</span>
          </div>
          <div class="cat-row-right">
            <span class="plain-status tone-tabular" data-tone="${done ? "ok" : "warning"}">${escHtml(stat)}</span>
            <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" ${done ? "disabled" : ""} onclick="runBoostPack('${pack.id}')">
              ${done ? t("boostEnabledBtn") : t("boostEnableBtn")}
            </button>
          </div>
        </div>
      `;
    }).join("");
  }

  // 3. Instant Quick Preferences (DPI / DNS / GMS — 3 Clean Single Rows)
  const phys = (connected && d.physicalDpi) ? d.physicalDpi : 420;
  const curDpi = (connected && d.currentDpi) ? d.currentDpi : phys;
  const cDpi = calcRelativeDpi(phys, "compact");
  const lDpi = calcRelativeDpi(phys, "large");
  let curDpiMode = "default";
  if (curDpi <= cDpi + 10 && curDpi < phys) curDpiMode = "compact";
  else if (curDpi >= lDpi - 10 && curDpi > phys) curDpiMode = "large";

  const curSpec = connected ? (d.privateDnsSpecifier || "") : "";
  const curDns = curSpec.includes("adguard") ? "dns.adguard-dns.com" : (curSpec.includes("alidns") ? "dns.alidns.com" : "auto");
  const gmsOn = connected ? Boolean(d.gmsEnabled) : false;

  const prefEl = document.getElementById("boostPrefList");
  if (prefEl) {
    const dpiOpts = [["compact", t("dpiCompact")], ["default", t("dpiDefault")], ["large", t("dpiLarge")]];
    const dnsOpts = [["auto", t("dnsAuto")], ["dns.alidns.com", t("dnsAli")], ["dns.adguard-dns.com", t("dnsAdguard")]];
    prefEl.innerHTML = `
      <div class="cat-row">
        <div class="cat-row-left">
          ${iconSvg("grid-normal")}
          <span class="cat-row-title">${escHtml(t("hDpi"))}${tipIcon(t("dpiDefaultTip", { d: phys }))}</span>
        </div>
        <div class="cat-row-right">
          <div class="tone-segmented" role="radiogroup" aria-label="${escAttr(t("hDpi"))}">
            ${dpiOpts.map(([val, lbl]) => {
              const active = curDpiMode === val;
              return `<button type="button" class="tone-segmented-item" role="radio" aria-checked="${active}" data-state="${active ? "active" : "inactive"}" onclick="quickApplyDpi('${val}')">${escHtml(lbl)}</button>`;
            }).join("")}
          </div>
        </div>
      </div>

      <div class="cat-row">
        <div class="cat-row-left">
          ${iconSvg("wifi")}
          <span class="cat-row-title">${escHtml(t("hDns"))}${tipIcon(t("dnsAutoTip"))}</span>
        </div>
        <div class="cat-row-right">
          <div class="tone-segmented" role="radiogroup" aria-label="${escAttr(t("hDns"))}">
            ${dnsOpts.map(([val, lbl]) => {
              const active = curDns === val;
              return `<button type="button" class="tone-segmented-item" role="radio" aria-checked="${active}" data-state="${active ? "active" : "inactive"}" onclick="quickApplyDns('${val}')">${escHtml(lbl)}</button>`;
            }).join("")}
          </div>
        </div>
      </div>

      <div class="cat-row">
        <div class="cat-row-left">
          ${iconSvg("globe")}
          <span class="cat-row-title">${escHtml(t("hGms"))}${tipIcon(t("gmsTip"))}</span>
        </div>
        <div class="cat-row-right">
          <span class="plain-status" data-tone="${gmsOn ? "ok" : ""}">${gmsOn ? t("stateOn") : t("stateOff")}</span>
          <button type="button" class="tone-switch" role="switch" aria-checked="${gmsOn}"
            data-checked="${gmsOn}" data-state="${gmsOn ? "checked" : "unchecked"}" data-tone="primary"
            aria-label="${escAttr(t("hGms"))}" onclick="quickApplyGms()">
            <span class="tone-switch-thumb"></span>
          </button>
        </div>
      </div>
    `;
  }

  // 4. Folded Advanced 11-Tweak Drawer
  const advBtn = document.getElementById("boostAdvToggleBtn");
  const advDrawer = document.getElementById("boostAdvDrawer");
  const totalTw = (appState.catalog.tweaks || []).length;
  if (advBtn) {
    advBtn.innerHTML = `${appState.boostAdvOpen ? t("boostAdvCollapse") : t("boostAdvExpand", { n: totalTw })} <svg class="svg-ico svg-ico-xs chevron-rot" data-open="${appState.boostAdvOpen}" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
  }
  if (advDrawer) advDrawer.classList.toggle("hidden", !appState.boostAdvOpen);
  if (appState.boostAdvOpen) renderTweaks();
}

function renderTweaks() {
  const grid = document.getElementById("tweakGrid");
  const d = appState.device;
  const activeSet = new Set((d && d.connected && d.activeTweaks) ? d.activeTweaks : []);
  grid.innerHTML = appState.catalog.tweaks.map(tw => {
    const on = appState.selectedTweaks.has(tw.id);
    const isLive = activeSet.has(tw.id);
    return `
      <div class="switch-tile" data-on="${on}" onclick="toggleTweak('${tw.id}')">
        <div class="switch-left">
          ${iconSvg(tw.icon)}
          <span class="tile-title">${escHtml(pick(tw, "title", "titleEn"))}${tipIcon(pick(tw, "tip", "tipEn"))}</span>
        </div>
        <div class="switch-right">
          ${isLive ? `<span class="live-txt">${t("activeLive")}</span>` : ""}
          <button type="button" class="tone-switch" role="switch" aria-checked="${on}"
            data-checked="${on}" data-state="${on ? "checked" : "unchecked"}" data-tone="primary" aria-label="${escAttr(pick(tw, "title", "titleEn"))}">
            <span class="tone-switch-thumb"></span>
          </button>
        </div>
      </div>
    `;
  }).join("");
}

// =========================================================================
// VIEW 4: 应用管理 (2-Tab One-Click App Manager)
// =========================================================================
function setAppsSubTab(tab) {
  appState.appsSubTab = tab === "curated" ? "curated" : "installed";
  renderAppsView();
}

function installSingleApp(appId) {
  runImmediatePlan(buildEmptyPlan({ installApps: [appId] }));
}

function installAllRecommendedApps() {
  const installed = (appState.device && appState.device.connected) ? (appState.device.installedRecommended || []) : [];
  const ids = (appState.catalog.recommendedApps || []).filter(a => a.recommended && !installed.includes(a.pkg)).map(a => a.id);
  if (!ids.length) {
    showToast(t("installAllRecDone"));
    return;
  }
  runImmediatePlan(buildEmptyPlan({ installApps: ids }));
}

function renderAppsView() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const tpCount = connected ? (d.thirdPartyApps || []).length : 0;
  const curatedList = appState.catalog.recommendedApps || [];
  const installedRec = connected ? (d.installedRecommended || []) : [];
  const pendingRec = curatedList.filter(a => a.recommended && !installedRec.includes(a.pkg));

  const segEl = document.getElementById("appsTabSeg");
  if (segEl) {
    const tabs = [
      ["installed", t("appsTabInstalled", { n: tpCount })],
      ["curated", t("appsTabCurated", { n: curatedList.length })]
    ];
    segEl.innerHTML = tabs.map(([id, lbl]) => {
      const active = appState.appsSubTab === id;
      return `<button type="button" class="tone-segmented-item" role="tab" aria-selected="${active}" data-state="${active ? "active" : "inactive"}" onclick="setAppsSubTab('${id}')">${escHtml(lbl)}</button>`;
    }).join("");
  }

  const isCurated = appState.appsSubTab === "curated";
  const searchWrap = document.getElementById("tpSearchWrap");
  const recBtn = document.getElementById("installAllRecBtn");
  const panelInst = document.getElementById("appsPanelInstalled");
  const panelCur = document.getElementById("appsPanelCurated");

  if (searchWrap) searchWrap.classList.toggle("hidden", isCurated);
  if (panelInst) panelInst.classList.toggle("hidden", isCurated);
  if (panelCur) panelCur.classList.toggle("hidden", !isCurated);
  if (recBtn) {
    recBtn.classList.toggle("hidden", !isCurated);
    recBtn.disabled = pendingRec.length === 0;
    recBtn.innerHTML = pendingRec.length > 0
      ? `${iconSvg("download", "svg-ico svg-ico-xs")} ${t("installAllRec", { n: pendingRec.length })}`
      : t("installAllRecDone");
  }

  if (isCurated) renderApps();
  else renderThirdPartyApps();
}

function renderApps() {
  const grid = document.getElementById("appsGrid");
  const installed = (appState.device && appState.device.connected) ? (appState.device.installedRecommended || []) : [];
  grid.innerHTML = (appState.catalog.recommendedApps || []).map(app => {
    const isInstalled = installed.includes(app.pkg);
    return `
      <div class="tool-tile">
        <div class="tool-left">
          ${iconSvg(app.icon)}
          <span class="tile-title">${escHtml(pick(app, "name", "nameEn"))}${tipIcon(pick(app, "tip", "tipEn"))}</span>
        </div>
        ${isInstalled
          ? `<span class="live-txt">${t("installed")}</span>`
          : `<button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="installSingleApp('${app.id}')">${t("installOne")}</button>`
        }
      </div>
    `;
  }).join("");
}

function renderThirdPartyApps() {
  const box = document.getElementById("thirdPartyList");
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  if (!connected) {
    box.innerHTML = `<div class="list-empty">${t("tpEmpty")}</div>`;
    return;
  }
  const q = appState.tpSearch;
  const list = (d.thirdPartyApps || []).filter(a => !q || a.name.toLowerCase().includes(q) || a.pkg.toLowerCase().includes(q));
  if (!list.length) {
    box.innerHTML = `<div class="list-empty">${appState.lang === "en" ? "No matching installed apps" : "没有匹配的第三方应用"}</div>`;
    return;
  }
  box.innerHTML = list.slice(0, 60).map(a => `
    <div class="list-row">
      <div class="list-row-left">
        <div class="row-text-col">
          <div class="list-row-title">
            <span>${escHtml(a.name)}</span>
            ${a.runningMb > 0 ? `<span class="plain-meta tone-tabular">${a.runningMb} MB</span>` : ""}
            ${a.protected ? `<span class="plain-status" data-tone="ok">${t("tpProtected")}</span>` : ""}
          </div>
          <div class="list-row-sub tone-mono">${escHtml(a.pkg)}</div>
        </div>
      </div>
      <div class="list-row-actions">
        <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="runThirdPartyAction('${a.pkg}','force-stop','${escAttr(a.name)}')">${t("tpStop")}</button>
        <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="runThirdPartyAction('${a.pkg}','clear-cache','${escAttr(a.name)}')">${t("tpCache")}</button>
        <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="runThirdPartyAction('${a.pkg}','backup-apk','${escAttr(a.name)}')">${t("tpBackup")}</button>
        <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" ${a.protected ? "disabled" : ""} onclick="confirmThirdPartyUninstall('${a.pkg}','${escAttr(a.name)}')">${t("tpUninstall")}</button>
      </div>
    </div>
  `).join("");
}

function renderSnapshots() {
  const box = document.getElementById("snapshotTimeline");
  const snaps = (appState.device && appState.device.snapshots) ? appState.device.snapshots : [];
  if (!snaps.length) {
    box.innerHTML = `<div class="list-empty">${t("snapEmpty")}</div>`;
    return;
  }
  box.innerHTML = snaps.map(s => `
    <div class="list-row">
      <div class="list-row-left">
        ${iconSvg(s.canRollback ? "rotate-ccw" : "clock")}
        <div class="row-text-col">
          <div class="list-row-title">
            <span class="tone-tabular">${escHtml(s.createdAt)}</span>
            <span class="plain-meta">${s.canRollback ? t("snapCmds", { n: s.commands }) : `${t("snapBaseline")} · ${t("snapDis", { n: s.commands })}`}</span>
          </div>
          <div class="list-row-sub tone-mono">${escHtml(s.file)}</div>
        </div>
      </div>
      <div class="list-row-actions">
        ${s.canRollback
          ? `<button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="confirmRollback('${escAttr(s.file)}')">${t("snapRollback")}</button>`
          : ""
        }
      </div>
    </div>
  `).join("");
}

function renderTools() {
  const d = appState.device;
  const connected = appState.actualMode === "local" && d && d.connected;
  const total = (appState.catalog.redline || []).length + (connected ? (d.dynamicGuards || []).length + (d.cellularGuards || []).length : 0);
  const hlEl = document.getElementById("toolsHeroHeadline");
  if (hlEl) hlEl.textContent = t("toolsHeroTitle", { n: total });

  const grid = document.getElementById("toolsGrid");
  const wifiIp = (connected && d.wifiIp) ? d.wifiIp : "";
  const tools = [
    { id: "reapply", icon: "refresh", title: t("tReapply"), meta: "", tip: t("tReapplyTip"), btn: t("tReapplyBtn"), fn: `runToolDirect('reapply','${escAttr(t("tReapply"))}')` },
    { id: "wireless", icon: "wifi", title: t("tWireless"), meta: wifiIp, tip: t("tWirelessTip"), btn: t("tWirelessBtn"), fn: `runToolDirect('wireless','${escAttr(t("tWireless"))}')` },
    { id: "match", icon: "radar", title: t("matchAudit"), meta: "", tip: t("matchAuditDesc"), btn: t("matchAuditBtn"), fn: `openMatchAuditModal()` },
    { id: "guide", icon: "key", title: t("tGuide"), meta: "", tip: t("tGuideTip"), btn: t("tGuideBtn"), fn: `openGuideModal()` }
  ];
  grid.innerHTML = tools.map(it => `
    <div class="tool-tile">
      <div class="tool-left">
        ${iconSvg(it.icon)}
        <div>
          <div class="tile-title">${escHtml(it.title)}${tipIcon(it.tip)}</div>
          ${it.meta ? `<div class="tile-meta tone-mono">${escHtml(it.meta)}</div>` : ""}
        </div>
      </div>
      <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="${it.fn}">${escHtml(it.btn)}</button>
    </div>
  `).join("");
}

// =========================================================================
// Plan Construction, Export, Execution Engine & Modals
// =========================================================================
function buildCurrentPlan() {
  const packageOps = [];
  let estRam = 0;
  for (const mod of appState.catalog.modules) {
    const act = appState.moduleActions[mod.id] || "skip";
    if (act === "skip") continue;
    const avail = visiblePackagesFor(mod);
    const chosen = avail.filter(p => appState.pkgSelected[p.pkg] && !lockedReasonFor(p.pkg) && (mod.id === "09" || !isPkgAlreadyCleaned(p.pkg)));
    if (chosen.length > 0 && act !== "restore") {
      estRam += Math.round(mod.estRamMb * (chosen.length / Math.max(1, avail.length)));
    }
    for (const p of chosen) packageOps.push({ module: mod.id, pkg: p.pkg, action: act });
  }
  const quickAppMode = (appState.cleanQuickApp && pendingQuickAppsCount() > 0) ? "safe" : "";
  return {
    serial: appState.activeSerial || "",
    preset: appState.activePreset,
    packageOps,
    estRamMb: estRam,
    tweaks: Array.from(appState.selectedTweaks),
    maintain: appState.maintain,
    maintainDexopt: appState.maintainDexopt,
    cleanApks: appState.cleanApks,
    quickAppMode,
    dpi: appState.dpi,
    gms: appState.gms,
    dns: appState.dns,
    installApps: Array.from(appState.installApps),
    toolAction: ""
  };
}

function countPlanItems(plan) {
  return plan.packageOps.length + plan.tweaks.length + plan.installApps.length
    + (plan.maintain ? 1 : 0) + (plan.cleanApks ? 1 : 0) + (plan.quickAppMode ? 1 : 0)
    + (plan.dpi ? 1 : 0) + (plan.gms ? 1 : 0) + (plan.dns ? 1 : 0);
}

function buildScopedPlan(scope) {
  const full = buildCurrentPlan();
  if (scope === "clean") {
    return {
      ...full,
      tweaks: [],
      dpi: "",
      gms: "",
      dns: "",
      installApps: []
    };
  }
  if (scope === "boost") {
    return {
      ...full,
      packageOps: [],
      estRamMb: 0,
      maintain: false,
      maintainDexopt: false,
      cleanApks: false,
      quickAppMode: "",
      installApps: []
    };
  }
  if (scope === "apps") {
    return {
      ...full,
      packageOps: [],
      estRamMb: 0,
      tweaks: [],
      maintain: false,
      maintainDexopt: false,
      cleanApks: false,
      quickAppMode: "",
      dpi: "",
      gms: "",
      dns: ""
    };
  }
  return full;
}

function renderSummary() {
  renderModuleBars();
}

function renderModuleBars() {
  const health = computeHealthScore();

  // Sidebar Plain Tabular Numerals (Zero colored pills, exact ToneNote calm rail)
  const setCount = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt || "";
  };
  setCount("navBadgeOverview", String(health.score));
  setCount("navBadgeClean", health.pendingBloat > 0 ? String(health.pendingBloat) : "");
  setCount("navBadgeBoost", health.pendingTweaks > 0 ? String(health.pendingTweaks) : "");
  setCount("navBadgeApps", health.tpCount > 0 ? String(health.tpCount) : "");
  const snapsCnt = (appState.device && Array.isArray(appState.device.snapshots)) ? appState.device.snapshots.length : 0;
  setCount("navBadgeTools", snapsCnt > 0 ? String(snapsCnt) : "");
  updateTopbarMeta();
}

function generateShellCommands(plan) {
  const py = "python3 scripts/ui_server.py";
  if (plan.toolAction === "restore-all") return `${py} --tool restore-all --execute`;
  if (plan.toolAction === "reapply") return `${py} --tool reapply --execute`;
  if (plan.toolAction === "wireless") return `${py} --tool wireless --execute`;
  if (plan.toolAction === "quickapp-off") return `${py} --quickapp off --execute`;
  if (plan.toolAction === "quickapp-off-all") return `${py} --quickapp off-all --execute`;
  if (plan.toolAction === "quickapp-on") return `${py} --quickapp on --execute`;
  return [
    "# Cross-platform (Windows / macOS / Linux):",
    `${py} --doctor`,
    `${py} --run-plan local-snapshots/approved-plan.json --execute`
  ].join("\n");
}

function generateAiPrompt(plan) {
  if (plan.toolAction) return `Run CleanYourDroid maintenance action: ${plan.toolAction}`;
  const segs = [`Preset=${plan.preset}`, `Apps=${plan.packageOps.length}`];
  if (plan.tweaks.length) segs.push(`Tweaks=[${plan.tweaks.join(",")}]`);
  if (plan.dpi) segs.push(`DPI=${plan.dpi}`);
  if (plan.gms) segs.push(`GMS=${plan.gms}`);
  if (plan.dns) segs.push(`DNS=${plan.dns}`);
  if (plan.maintain) segs.push(`Maintain=${plan.maintainDexopt ? "dexopt" : "quick"}`);
  if (plan.cleanApks) segs.push("CleanApks=yes");
  if (plan.installApps.length) segs.push(`Install=[${plan.installApps.join(",")}]`);
  return `Follow cleanyourdroid/SKILL.md to execute local-snapshots/approved-plan.json:\n${segs.join(" | ")}`;
}

const modalReturnFocus = new Map();

function openModal(id) {
  const bd = document.getElementById(id);
  if (!bd) return;
  if (bd.getAttribute("data-state") !== "open" && document.activeElement instanceof HTMLElement) {
    modalReturnFocus.set(id, document.activeElement);
  }
  bd.removeAttribute("inert");
  bd.setAttribute("aria-hidden", "false");
  bd.setAttribute("data-state", "open");
  const panel = bd.querySelector(".tone-dialog-content");
  if (panel) {
    panel.setAttribute("data-state", "open");
    requestAnimationFrame(() => panel.focus({ preventScroll: true }));
  }
}

function closeModal(id) {
  const bd = document.getElementById(id);
  if (!bd) return;
  bd.setAttribute("data-state", "closed");
  bd.setAttribute("aria-hidden", "true");
  bd.setAttribute("inert", "");
  const panel = bd.querySelector(".tone-dialog-content");
  if (panel) panel.setAttribute("data-state", "closed");
  if (id === "guideBackdrop") stopGuidePolling();
  const prev = modalReturnFocus.get(id);
  modalReturnFocus.delete(id);
  if (prev && prev.isConnected) prev.focus({ preventScroll: true });
}

document.addEventListener("keydown", ev => {
  if (ev.key !== "Escape") return;
  for (const id of ["confirmBackdrop", "guideBackdrop", "modalBackdrop", "execBackdrop"]) {
    const el = document.getElementById(id);
    if (el && el.getAttribute("data-state") === "open") {
      if (id === "execBackdrop" && execRunning) return;
      closeModal(id);
      return;
    }
  }
});

function openExportModal(kind, customPlan = null) {
  const plan = customPlan || buildCurrentPlan();
  document.getElementById("modalTitle").textContent = kind === "commands" ? t("dockCmd") : t("dockAi");
  document.getElementById("modalDesc").textContent = kind === "commands"
    ? (appState.lang === "en" ? "Windows / macOS / Linux CLI with atomic rollback." : "Windows / macOS / Linux 通用命令，支持原子回滚。")
    : (appState.lang === "en" ? "Copy to your AI assistant." : "复制给 AI 助手执行。");
  document.getElementById("modalCode").textContent = kind === "commands" ? generateShellCommands(plan) : generateAiPrompt(plan);
  openModal("modalBackdrop");
}

function copyModalCode() {
  navigator.clipboard.writeText(document.getElementById("modalCode").textContent).then(() => showToast(t("copied")));
}

async function handleAiHandoff(customPlan = null, customTitle = null) {
  const plan = customPlan || buildCurrentPlan();
  if (!plan.toolAction && countPlanItems(plan) === 0) {
    showToast(t("noSelectToast"));
    return;
  }
  if (appState.actualMode !== "local") {
    openExportModal("prompt", plan);
    return;
  }
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(plan)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "failed");
    document.getElementById("modalTitle").textContent = customTitle || (appState.lang === "en" ? "Plan Saved for AI" : "方案已提交给 AI");
    document.getElementById("modalDesc").textContent = appState.lang === "en"
      ? "Saved to local-snapshots/approved-plan.json."
      : "已保存至 local-snapshots/approved-plan.json。";
    document.getElementById("modalCode").textContent = generateAiPrompt(plan);
    openModal("modalBackdrop");
  } catch (_) {
    showToast("Failed to save plan");
  }
}

let execRunning = false;
let pendingExecPlan = null;

function handleScopedRun(scope) {
  const plan = buildScopedPlan(scope);
  if (countPlanItems(plan) === 0) {
    showToast(t("noSelectToast"));
    return;
  }
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) {
    if (appState.actualMode === "local") handleAiHandoff(plan);
    else openExportModal("commands", plan);
    return;
  }
  openExecConfirm(plan);
}

function openExecConfirm(plan) {
  pendingExecPlan = plan;
  document.getElementById("execTitle").textContent = t("execConfirmTitle");
  document.getElementById("execDesc").textContent = t("execConfirmDesc");
  document.getElementById("execProgressWrap").classList.add("hidden");
  document.getElementById("execScorecardWrap").classList.add("hidden");
  const logBox = document.getElementById("execLogBox");
  logBox.classList.remove("hidden");

  const summaryLines = [];
  if (plan.toolAction) {
    const toolLabels = {
      reapply: t("tReapply"),
      "restore-all": t("tRestore"),
      wireless: t("tWireless"),
      "quickapp-off": `${t("hQuickApp")} · ${t("qaSafeBtn")}`,
      "quickapp-off-all": `${t("hQuickApp")} · ${t("qaAllBtn")}`,
      "quickapp-on": `${t("hQuickApp")} · ${t("qaRestoreBtn")}`
    };
    summaryLines.push(`• ${toolLabels[plan.toolAction] || plan.toolAction}`);
  } else {
    const sep = appState.lang === "en" ? ", " : "、";
    if (plan.packageOps.length) summaryLines.push(`• ${t("dockClean")}: ${plan.packageOps.length}`);
    if (plan.quickAppMode) summaryLines.push(`• ${t("hQuickApp")} (${plan.quickAppMode === "all" ? t("qaAllBtn") : t("qaSafeBtn")})`);
    if (plan.tweaks.length) {
      const twNames = plan.tweaks.map(id => {
        const tw = (appState.catalog.tweaks || []).find(x => x.id === id);
        return tw ? pick(tw, "title", "titleEn") : id;
      });
      summaryLines.push(`• ${t("hTweaks")}: ${twNames.join(sep)}`);
    }
    if (plan.dpi) {
      const dpiLabels = { compact: t("dpiCompact"), default: t("dpiDefault"), large: t("dpiLarge") };
      summaryLines.push(`• ${t("hDpi")}: ${dpiLabels[plan.dpi] || plan.dpi}`);
    }
    if (plan.gms) summaryLines.push(`• ${t("hGms")}: ${plan.gms === "on" ? t("stateOn") : t("stateOff")}`);
    if (plan.dns) {
      const dnsLabels = { auto: t("dnsAuto"), "dns.alidns.com": t("dnsAli"), "dns.adguard-dns.com": t("dnsAdguard") };
      summaryLines.push(`• ${t("hDns")}: ${dnsLabels[plan.dns] || plan.dns}`);
    }
    if (plan.maintain) summaryLines.push(`• ${t("cQuick")}${plan.maintainDexopt ? " + " + t("cDexopt") : ""}`);
    if (plan.cleanApks) summaryLines.push(`• ${t("cApks")}`);
    if (plan.installApps.length) {
      const appNames = plan.installApps.map(id => {
        const a = (appState.catalog.recommendedApps || []).find(x => x.id === id);
        return a ? pick(a, "name", "nameEn") : id;
      });
      summaryLines.push(`• ${t("dockInstall")}: ${appNames.join(sep)}`);
    }
  }
  logBox.textContent = summaryLines.join("\n");
  const execCloseBtn = document.getElementById("execCloseBtn");
  if (execCloseBtn) {
    execCloseBtn.disabled = false;
    execCloseBtn.classList.remove("hidden");
  }
  document.getElementById("execFooter").innerHTML = `
    <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="closeModal('execBackdrop')">${t("cancel")}</button>
    <button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="startLiveExecution()">${t("startRun")}</button>
  `;
  openModal("execBackdrop");
}

function setExecProgress(pct) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const fill = document.getElementById("execProgressFill");
  const track = document.getElementById("execProgressTrack");
  if (fill) fill.style.width = `${clamped}%`;
  if (track) track.setAttribute("aria-valuenow", String(clamped));
}

function setExecClosable(closable) {
  const btn = document.getElementById("execCloseBtn");
  if (!btn) return;
  btn.disabled = !closable;
  btn.classList.toggle("hidden", !closable);
}

async function startLiveExecution(endpoint = "/api/execute", bodyPayload = null) {
  const payload = { ...(bodyPayload || pendingExecPlan), serial: appState.activeSerial || "" };
  if (!payload) return;
  execRunning = true;
  setExecClosable(false);
  document.getElementById("execTitle").textContent = t("execRunningTitle");
  document.getElementById("execDesc").textContent = t("execRunningDesc");
  document.getElementById("execProgressWrap").classList.remove("hidden");
  document.getElementById("execScorecardWrap").classList.add("hidden");
  setExecProgress(6);
  const logBox = document.getElementById("execLogBox");
  logBox.classList.remove("hidden");
  logBox.textContent = "";
  document.getElementById("execFooter").innerHTML = "";
  openModal("execBackdrop");

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.jobId) throw new Error(data.error || "Failed to start");
    streamJob(data.jobId);
  } catch (err) {
    execRunning = false;
    setExecClosable(true);
    logBox.textContent = String(err.message || err);
    document.getElementById("execFooter").innerHTML = `<button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('execBackdrop')">${t("done")}</button>`;
  }
}

function streamJob(jobId) {
  const logBox = document.getElementById("execLogBox");
  const es = new EventSource(`/api/jobs/${jobId}/stream`);
  es.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (typeof msg.pct === "number") setExecProgress(msg.pct);
    if (msg.type === "log" && msg.line) {
      logBox.textContent += (logBox.textContent ? "\n" : "") + msg.line;
      logBox.scrollTop = logBox.scrollHeight;
    } else if (msg.type === "done") {
      es.close();
      execRunning = false;
      setExecClosable(true);
      setExecProgress(100);
      renderScorecard(msg.report);
      loadState(true);
    }
  };
  es.onerror = () => {
    es.close();
    execRunning = false;
    setExecClosable(true);
    document.getElementById("execFooter").innerHTML = `<button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('execBackdrop')">${t("done")}</button>`;
  };
}

function renderScorecard(r) {
  appState.lastReport = r;
  document.getElementById("execTitle").textContent = r.ok ? t("execDoneTitle") : t("execFailTitle");
  document.getElementById("execDesc").textContent = t("execDoneDesc");
  const deltaMem = r.memDeltaMb >= 0 ? `+${r.memDeltaMb} MB` : `${r.memDeltaMb} MB`;
  const deltaDis = r.disabledDelta >= 0 ? `+${r.disabledDelta}` : `${r.disabledDelta}`;
  const rb = (r.rollbackFiles || [])[0] || "";
  const wrap = document.getElementById("execScorecardWrap");
  wrap.classList.remove("hidden");
  wrap.innerHTML = `
    <div class="scorecard-grid">
      <div class="score-tile">
        <span class="score-val" data-tone="${r.memDeltaMb >= 0 ? "ok" : ""}">${deltaMem}</span>
        <span class="score-lbl">${t("scMemDelta")} (${r.before.memAvailableMb} → ${r.after.memAvailableMb} MB)</span>
      </div>
      <div class="score-tile">
        <span class="score-val">${deltaDis}</span>
        <span class="score-lbl">${t("scDisabled")} (${r.before.disabledCount} → ${r.after.disabledCount})</span>
      </div>
      <div class="score-tile">
        <span class="score-val" data-tone="${r.crashesAfter === 0 ? "ok" : ""}">${r.crashesAfter}</span>
        <span class="score-lbl">${t("scCrash")} · ${r.durationSec}s</span>
      </div>
    </div>
    ${rb ? `<div class="tile-meta scorecard-rollback">${t("scRollback", { f: escHtml(rb) })}</div>` : ""}
  `;
  document.getElementById("execFooter").innerHTML = `
    <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="downloadScorecardPng()">${iconSvg("download", "svg-ico svg-ico-xs")} ${t("savePng")}</button>
    <button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('execBackdrop')">${t("done")}</button>
  `;
}

function resolveToneColor(cs, token, fallback) {
  const val = cs.getPropertyValue(token).trim();
  return val || fallback;
}

function downloadScorecardPng() {
  const r = appState.lastReport;
  if (!r) return;
  const cs = getComputedStyle(document.documentElement);
  const bodyCs = getComputedStyle(document.body);
  const bg = resolveToneColor(cs, "--tone-bg", bodyCs.backgroundColor);
  const surface = resolveToneColor(cs, "--tone-bg-surface", bg);
  const ink = resolveToneColor(cs, "--tone-ink", bodyCs.color);
  const muted = resolveToneColor(cs, "--tone-ink-muted", ink);
  const dangerCol = resolveToneColor(cs, "--tone-danger-ink", resolveToneColor(cs, "--tone-danger", ink));
  const okCol = resolveToneColor(cs, "--tone-success-ink", resolveToneColor(cs, "--tone-success", ink));
  const displayFont = cs.getPropertyValue("--tone-font-display").trim() || bodyCs.fontFamily;
  const sansFont = cs.getPropertyValue("--tone-font-sans").trim() || bodyCs.fontFamily;

  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 600;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = ink;
  ctx.font = `600 44px ${displayFont}`;
  ctx.fillText(r.deviceModel || "CleanYourDroid", 64, 118);

  ctx.fillStyle = muted;
  ctx.font = `500 22px ${sansFont}`;
  const osTxt = r.osDisplay || (r.osVersion ? `ColorOS ${r.osVersion}` : "Android");
  ctx.fillText(`CleanYourDroid · ${osTxt} · ${r.timestamp || ""}`, 64, 162);

  const cards = [
    [r.memDeltaMb >= 0 ? `+${r.memDeltaMb} MB` : `${r.memDeltaMb} MB`, t("scMemDelta"), `${r.before.memAvailableMb} -> ${r.after.memAvailableMb} MB`, r.memDeltaMb >= 0 ? okCol : ink],
    [r.disabledDelta >= 0 ? `+${r.disabledDelta}` : `${r.disabledDelta}`, t("scDisabled"), `${r.before.disabledCount} -> ${r.after.disabledCount}`, ink],
    [String(r.crashesAfter), t("scCrash"), `${r.durationSec}s`, r.crashesAfter === 0 ? okCol : dangerCol]
  ];

  cards.forEach(([val, lbl, sub, col], i) => {
    const x = 64 + i * 324;
    const y = 224;
    ctx.fillStyle = surface;
    ctx.beginPath();
    ctx.roundRect(x, y, 300, 230, 20);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = `600 50px ${displayFont}`;
    ctx.fillText(val, x + 28, y + 96);
    ctx.fillStyle = ink;
    ctx.font = `600 22px ${sansFont}`;
    ctx.fillText(lbl, x + 28, y + 148);
    ctx.fillStyle = muted;
    ctx.font = `400 18px ${sansFont}`;
    ctx.fillText(sub, x + 28, y + 184);
  });

  ctx.fillStyle = ink;
  ctx.fillRect(64, 514, 36, 4);
  ctx.fillStyle = muted;
  ctx.font = `500 18px ${sansFont}`;
  ctx.fillText("CleanYourDroid · 100% Reversible Cross-Platform Android Optimization", 114, 522);

  const a = document.createElement("a");
  a.href = c.toDataURL("image/png");
  a.download = `cleanyourdroid-report-${Date.now()}.png`;
  a.click();
}

let confirmCallback = null;
function openConfirm(title, desc, fn, destructive = false) {
  confirmCallback = fn;
  document.getElementById("confirmTitle").textContent = title;
  document.getElementById("confirmDesc").textContent = desc;
  document.getElementById("confirmFooter").innerHTML = `
    <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="closeModal('confirmBackdrop')">${t("cancel")}</button>
    <button type="button" class="tone-btn" data-variant="${destructive ? "destructive" : "primary"}" data-size="sm" onclick="runConfirmed()">${t("confirm")}</button>
  `;
  openModal("confirmBackdrop");
}

function runConfirmed() {
  closeModal("confirmBackdrop");
  if (confirmCallback) {
    const fn = confirmCallback;
    confirmCallback = null;
    fn();
  }
}

function runToolDirect(toolId) {
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  const plan = { serial: appState.activeSerial || "", preset: "tool", packageOps: [], tweaks: [], maintain: false, maintainDexopt: false, cleanApks: false, dpi: "", gms: "", dns: "", installApps: [], toolAction: toolId };
  if (!connected) { openExportModal("commands", plan); return; }
  openExecConfirm(plan);
}

function confirmToolAction(toolId, label) {
  openConfirm(label, t("tRestoreTip"), () => runToolDirect(toolId));
}

function confirmRollback(fname) {
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) { showToast(t("noConnToast")); return; }
  openConfirm(t("snapRollback"), fname, () => startLiveExecution("/api/rollback", { file: fname }));
}

async function createManualSnapshot() {
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) { showToast(t("noConnToast")); return; }
  const btn = document.getElementById("newSnapBtn");
  btn.disabled = true;
  try {
    const res = await fetch("/api/snapshot", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ serial: appState.activeSerial || "" })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      showToast(appState.lang === "en" ? "Snapshot saved" : "已保存当前状态快照");
      await loadState(true);
    } else {
      showToast(data.error || "Snapshot failed");
    }
  } catch (_) {
    showToast("Snapshot failed");
  } finally {
    btn.disabled = false;
  }
}

function copyInlineCmd(cmd) {
  navigator.clipboard.writeText(cmd).then(() => showToast(t("copied")));
}

let adbInstalling = false;
let guidePollTimer = null;
let guidePollBusy = false;
let guideWasAllReady = false;

async function openMatchAuditModal() {
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) { showToast(t("noConnToast")); return; }
  try {
    const q = appState.activeSerial ? `?serial=${encodeURIComponent(appState.activeSerial)}` : "";
    const res = await fetch(`/api/match${q}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "failed");
    document.getElementById("modalTitle").textContent = t("matchAudit");
    document.getElementById("modalDesc").textContent = t("matchAuditDesc");
    document.getElementById("modalCode").textContent = data.markdown;
    openModal("modalBackdrop");
  } catch (_) {
    showToast("Audit failed");
  }
}

async function openDeviceReportModal() {
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) { showToast(t("noConnToast")); return; }
  try {
    const q = appState.activeSerial ? `?serial=${encodeURIComponent(appState.activeSerial)}` : "";
    const res = await fetch(`/api/device-report${q}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "failed");
    document.getElementById("modalTitle").textContent = t("exportReport");
    document.getElementById("modalDesc").textContent = t("exportReportDesc");
    document.getElementById("modalCode").textContent = data.markdown;
    openModal("modalBackdrop");
  } catch (_) {
    showToast("Failed to generate report");
  }
}

function isGuideAllReady() {
  const d = appState.device || {};
  const connected = appState.actualMode === "local" && Boolean(d.connected);
  const adbReady = connected || d.adbReady !== false;
  const permUnlocked = connected && (d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false"));
  return Boolean(adbReady && connected && permUnlocked);
}

function stopGuidePolling() {
  if (guidePollTimer) {
    clearInterval(guidePollTimer);
    guidePollTimer = null;
  }
  guidePollBusy = false;
}

function startGuidePolling() {
  stopGuidePolling();
  if (appState.actualMode !== "local") return;
  guideWasAllReady = isGuideAllReady();
  if (guideWasAllReady) return;
  guidePollTimer = setInterval(async () => {
    const bd = document.getElementById("guideBackdrop");
    if (!bd || bd.getAttribute("data-state") !== "open") {
      stopGuidePolling();
      return;
    }
    if (guidePollBusy || adbInstalling) return;
    guidePollBusy = true;
    try {
      await loadState(true, true);
      renderGuideContent();
      const readyNow = isGuideAllReady();
      if (readyNow && !guideWasAllReady) {
        guideWasAllReady = true;
        showToast(t("guideAutoReadyToast"));
        stopGuidePolling();
        renderGuideContent();
      }
    } finally {
      guidePollBusy = false;
    }
  }, 2000);
}

async function installOfficialAdbFromUi() {
  if (adbInstalling || appState.actualMode !== "local") return;
  adbInstalling = true;
  renderGuideContent();
  try {
    const res = await fetch("/api/onboarding/install-adb", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: "{}"
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      showToast(`${t("guideInstallAdbOk")}${data.version ? ` · ${data.version}` : ""}`);
      await loadState(true, true);
    } else {
      showToast(data.error || "ADB install failed");
    }
  } catch (_) {
    showToast("ADB install failed");
  } finally {
    adbInstalling = false;
    renderGuideContent();
  }
}

function renderGuideContent() {
  const d = appState.device || {};
  const connected = appState.actualMode === "local" && Boolean(d.connected);
  const adbReady = connected || d.adbReady !== false;
  const unauth = !connected && d.connectionStatus === "unauthorized";
  const permUnlocked = connected && (d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false"));
  const hostOs = (d.hostOs || "").toLowerCase();

  const adbCmd = hostOs === "windows"
    ? "py -3 scripts\\ui_server.py --install-adb"
    : "python3 scripts/ui_server.py --install-adb";
  const osLabel = hostOs === "windows" ? "Windows" : (hostOs === "linux" ? "Linux" : "macOS");

  const statusHtml = (done, customPending = "") => done
    ? `<span class="plain-status" data-tone="ok">${t("guideDone")}</span>`
    : `<span class="plain-status" data-tone="${customPending ? "warning" : ""}">${customPending || t("guidePending")}</span>`;

  document.getElementById("guideTitle").textContent = t("guideTitle");
  document.getElementById("guideDesc").textContent = t("guideDesc");
  document.getElementById("guideSteps").innerHTML = `
    <div class="guide-step" data-done="${adbReady}">
      <div class="guide-step-head">
        <span class="guide-step-title"><span class="guide-step-num">1</span>${t("guideStep1Title")} (${osLabel})</span>
        ${statusHtml(adbReady)}
      </div>
      ${adbReady ? "" : `
        <div class="tile-meta">${t("guideStep1Note")}</div>
        ${appState.actualMode === "local" ? `
          <div class="guide-actions-row">
            <button type="button" class="tone-btn" data-variant="primary" data-size="sm" ${adbInstalling ? "disabled" : ""} onclick="installOfficialAdbFromUi()">
              ${iconSvg("download", "svg-ico svg-ico-xs")} ${adbInstalling ? t("guideInstallingAdb") : t("guideInstallAdbBtn")}
            </button>
          </div>
        ` : ""}
        <div class="guide-cmd-row">
          <code class="guide-cmd-code">${escHtml(adbCmd)}</code>
          <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="copyInlineCmd('${escAttr(adbCmd)}')">${t("copy")}</button>
        </div>
      `}
    </div>

    <div class="guide-step" data-done="${connected}">
      <div class="guide-step-head">
        <span class="guide-step-title"><span class="guide-step-num">2</span>${t("guideStep2Title")}</span>
        ${statusHtml(connected, unauth ? t("guideWaitTap") : "")}
      </div>
      <ul class="guide-bullets">
        <li>${t("guideStep2B1")}</li>
        <li>${t("guideStep2B2")}</li>
        <li>${t("guideStep2B3")}</li>
      </ul>
    </div>

    <div class="guide-step" data-done="${permUnlocked}">
      <div class="guide-step-head">
        <span class="guide-step-title"><span class="guide-step-num">3</span>${t("guideStep3Title")}</span>
        ${statusHtml(permUnlocked)}
      </div>
      <ul class="guide-bullets">
        <li>${t("guideStep3B1")}</li>
        <li>${t("guideStep3B2")}</li>
        <li>${t("guideStep3B3")}</li>
      </ul>
      ${connected ? `
        <div class="guide-actions-row">
          <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="openDeviceSettings('locale')">${t("guideS1Btn")}</button>
          <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="openDeviceSettings('developer')">${t("guideS2Btn")}</button>
        </div>
      ` : ""}
      <div class="guide-img-grid">
        <img class="guide-img" src="./assets/guides/coloros17-hidden-option-zh.png" alt="ColorOS 17 hidden option location" />
        <img class="guide-img" src="./assets/guides/coloros17-disable-system-optimization-en.png" alt="Disable system optimization toggle" />
      </div>
    </div>
  `;

  const allReady = adbReady && connected && permUnlocked;
  const pollingHtml = (appState.actualMode === "local" && !allReady)
    ? `<span class="plain-meta">${t("guideAutoPolling")}</span>`
    : `<span></span>`;
  document.getElementById("guideFooter").innerHTML = `
    <div class="guide-footer-bar">
      ${pollingHtml}
      <div class="guide-footer-actions">
        <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="recheckGuideStatus()">${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("guideRecheck")}</button>
        <button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('guideBackdrop')">${allReady ? t("guideAllReady") : t("done")}</button>
      </div>
    </div>
  `;
}

function openGuideModal() {
  renderGuideContent();
  openModal("guideBackdrop");
  startGuidePolling();
}

async function recheckGuideStatus() {
  await loadState(true);
  renderGuideContent();
  if (isGuideAllReady()) stopGuidePolling();
}

async function openDeviceSettings(target) {
  try {
    const res = await fetch("/api/onboarding/open", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ target, serial: appState.activeSerial || "" })
    });
    const data = await res.json();
    showToast(data.ok ? (appState.lang === "en" ? "Opened on device" : "已在设备上打开对应设置页") : (data.error || "Failed"));
  } catch (_) {
    showToast("Failed");
  }
}

let apkUploading = false;
function initApkDropzone() {
  const dz = document.getElementById("apkDropzone");
  if (!dz) return;
  ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.setAttribute("data-drag", "true"); }));
  ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.setAttribute("data-drag", "false"); }));
  dz.addEventListener("drop", e => {
    if (e.dataTransfer && e.dataTransfer.files) handleApkFiles(e.dataTransfer.files);
  });
}

async function handleApkFiles(files) {
  const file = files && files[0];
  if (!file) return;
  const connected = appState.actualMode === "local" && appState.device && appState.device.connected;
  if (!connected) { showToast(t("noConnToast")); return; }
  if (!file.name.toLowerCase().endsWith(".apk")) {
    showToast(appState.lang === "en" ? "Please drop a valid .apk file" : "请选择 .apk 格式的安装包");
    return;
  }
  apkUploading = true;
  document.getElementById("apkDropStatus").textContent = t("apkDropBusy", { name: file.name });
  try {
    const res = await fetch("/api/apk/install", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/octet-stream", "X-Filename": encodeURIComponent(file.name) }),
      body: file
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      showToast(appState.lang === "en" ? `Installed ${file.name}` : `已安装 ${file.name}`);
      await loadState(true);
    } else {
      showToast(data.output || data.error || "Install failed");
    }
  } catch (_) {
    showToast("Install failed");
  } finally {
    apkUploading = false;
    document.getElementById("apkDropStatus").textContent = t("apkDropIdle");
    document.getElementById("apkFileInput").value = "";
  }
}

function confirmThirdPartyUninstall(pkg, name) {
  openConfirm(
    `${t("tpUninstall")}: ${name}`,
    appState.lang === "en" ? `Uninstall ${pkg} for current user?` : `确定卸载「${name}」（${pkg}）？`,
    () => runThirdPartyAction(pkg, "uninstall", name),
    true
  );
}

async function runThirdPartyAction(pkg, action, name) {
  try {
    const res = await fetch("/api/third-party/action", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ pkg, action, serial: appState.activeSerial || "" })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      if (action === "backup-apk") {
        showToast(appState.lang === "en" ? `Backed up to ${data.savedTo} (${data.sizeMb} MB)` : `已备份至 ${data.savedTo}（${data.sizeMb} MB）`);
      } else {
        showToast(`${name} · ${t("done")}`);
        if (action === "force-stop" || action === "uninstall") loadState(true);
      }
    } else {
      showToast(data.error || data.output || "Action failed");
    }
  } catch (_) {
    showToast("Action failed");
  }
}

function bindImeSafeInput(id, onValue) {
  const el = document.getElementById(id);
  if (!el) return;
  let composing = false;
  el.addEventListener("compositionstart", () => { composing = true; });
  el.addEventListener("compositionend", ev => {
    composing = false;
    onValue(ev.target.value);
  });
  el.addEventListener("input", ev => {
    if (composing || ev.isComposing) return;
    onValue(ev.target.value);
  });
}

function initSearchInputs() {
  bindImeSafeInput("pkgSearchInput", setPkgQuery);
  bindImeSafeInput("tpSearchInput", setTpQuery);
}

document.documentElement.lang = appState.lang === "en" ? "en" : "zh-CN";
applyTheme(localStorage.getItem("opd-tone-theme") === "dark" ? "dark" : "light");
initParallax();
initApkDropzone();
initSearchInputs();
updateChassisClock();
setInterval(updateChassisClock, 30000);
loadState(false);
