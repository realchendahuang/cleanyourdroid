/* CleanYourDroid — Zero-Build Companion Studio & Interactive Multi-Brand Demo Controller */
const ICONS = window.CYD_ICONS || window.OPLUS_ICONS;
const I18N = window.CYD_I18N || window.OPLUS_I18N;

const IS_LOCAL_HOST = ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);

const appState = {
  lang: localStorage.getItem("oplus-lang") === "en" ? "en" : "zh",
  actualMode: "static",
  localDemoSandbox: false,
  csrfToken: "",
  capabilities: new Set(),
  activeSerial: "",
  catalog: null,
  device: null,
  demoDevicesOrder: [],
  demoDevicesMap: {},
  activeDemoId: "oppo-pad-mini",
  currentView: "overview",
  dirtyViews: new Set(["overview", "clean", "boost", "apps", "tools"]),
  scanning: false,
  activePreset: "balanced",
  moduleActions: {},
  pkgSelected: {},
  expandedMods: {},
  pkgSearch: "",
  pkgBrand: "all",
  pkgRisk: "all",
  pkgFilter: "all",
  tpSearch: "",
  tpLimit: 50,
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
  lastReport: null,
  activityLogs: [],
  activityDrawerOpen: false,
  activityLastRollback: "",
  cmdTab: "all",
  cmdQuery: "",
  cmdActiveIdx: 0,
  cmdVisibleItems: [],
  redlineQuery: "",
  redlineGroup: "all"
};

const catalogIndex = {
  pkgMap: new Map(),
  modMap: new Map(),
  tweakMap: new Map(),
  appMap: new Map(),
  redlineSet: new Set()
};

const BOOST_PACKS = [
  { id: "speed", icon: "zap", titleKey: "boostPackSpeed", tipKey: "boostPackSpeedTip", tweakIds: ["anim", "tablet-multitask"] },
  { id: "privacy", icon: "eye-off", titleKey: "boostPackPrivacy", tipKey: "boostPackPrivacyTip", tweakIds: ["privacy-scan", "ad-quiet"] },
  { id: "battery", icon: "snowflake", titleKey: "boostPackBattery", tipKey: "boostPackBatteryTip", tweakIds: ["freezer", "mobile-standby", "aggressive-doze"] }
];

const VIEW_META = {
  overview: { navId: "navLabelOverview", h1Id: "h1Overview", icon: "radar", titleKey: "modOverview" },
  clean: { navId: "navLabelClean", h1Id: "h1Clean", icon: "broom", titleKey: "modClean" },
  boost: { navId: "navLabelBoost", h1Id: "h1Boost", icon: "zap", titleKey: "modBoost" },
  apps: { navId: "navLabelApps", h1Id: "h1Apps", icon: "package", titleKey: "modApps" },
  tools: { navId: "navLabelTools", h1Id: "h1Tools", icon: "shield-check", titleKey: "modTools" }
};

const BRAND_I18N_KEYS = {
  oplus: "brandOplus",
  xiaomi: "brandXiaomi",
  samsung: "brandSamsung",
  vivo: "brandVivo",
  "honor-meizu": "brandHonor",
  universal: "brandUniversal",
  tv: "brandTv"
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

function formatRamEst(mb) {
  if (!mb || mb <= 0) return "0 MB";
  return mb >= 1000 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

function cloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function isLiveConnected() {
  return appState.actualMode === "local" && !appState.localDemoSandbox && Boolean(appState.device && appState.device.connected);
}

function isDemoMode() {
  return appState.actualMode === "static" || (appState.actualMode === "local" && appState.localDemoSandbox);
}

function activeDevice() {
  if (isDemoMode()) return appState.demoDevicesMap[appState.activeDemoId] || null;
  return appState.device;
}

function isDeviceReady() {
  const d = activeDevice();
  return Boolean(d && d.connected);
}

function pkgNote(p) {
  if (!p) return "";
  if (appState.lang === "en" && p.noteEn) return p.noteEn;
  return p.note || p.noteEn || p.pkg || "";
}

function pkgEstRamMb(p, mod = null) {
  if (p && typeof p.estRamMb === "number" && p.estRamMb > 0) return p.estRamMb;
  if (p && typeof p.ramEstMb === "number" && p.ramEstMb > 0) return p.ramEstMb;
  const note = String((p && p.note) || "");
  const m = note.match(/~?\s*(\d+)\s*MB/i);
  if (m) return parseInt(m[1], 10);
  if (mod && mod.estRamMb && mod.packages && mod.packages.length) {
    return Math.max(8, Math.round(mod.estRamMb / mod.packages.length));
  }
  return 0;
}

function moduleRisk(mod) {
  if (!mod) return "optional";
  if (mod.risk) return mod.risk;
  if (mod.recommended) return "safe";
  return "optional";
}

function moduleVendorLabel(mod) {
  const scope = (mod && mod.vendorScope) || "oplus";
  if (mod && (mod.vendorLabel || mod.vendorLabelEn)) {
    return pick(mod, "vendorLabel", "vendorLabelEn");
  }
  return BRAND_I18N_KEYS[scope] ? t(BRAND_I18N_KEYS[scope]) : scope;
}

function indexCatalog(cat) {
  catalogIndex.pkgMap.clear();
  catalogIndex.modMap.clear();
  catalogIndex.tweakMap.clear();
  catalogIndex.appMap.clear();
  catalogIndex.redlineSet.clear();
  if (!cat) return;
  for (const mod of cat.modules || []) {
    catalogIndex.modMap.set(mod.id, mod);
    for (const p of mod.packages || []) {
      catalogIndex.pkgMap.set(p.pkg, { mod, pkgObj: p });
    }
  }
  for (const tw of cat.tweaks || []) catalogIndex.tweakMap.set(tw.id, tw);
  for (const a of cat.recommendedApps || []) catalogIndex.appMap.set(a.id, a);
  for (const r of cat.redline || []) catalogIndex.redlineSet.add(r.pkg);
}

// =========================================================================
// Interactive Multi-Brand Demo Engine (6 Realistic Devices)
// =========================================================================
function buildFallbackDemoDevices(cat) {
  const modsByScope = scope => (cat.modules || []).filter(m => (m.vendorScope || "oplus") === scope);
  const pkgsForScopes = scopes => {
    const out = [];
    for (const sc of scopes) {
      for (const m of modsByScope(sc)) {
        for (const p of m.packages || []) out.push(p.pkg);
      }
    }
    return Array.from(new Set(out));
  };
  const runningFor = (pkgs, count = 7) => {
    const map = {};
    let idx = 0;
    for (const pkg of pkgs) {
      const entry = catalogIndex.pkgMap.get(pkg);
      if (entry && entry.pkgObj.defaultSelected && idx < count) {
        map[pkg] = pkgEstRamMb(entry.pkgObj, entry.mod) || (48 + idx * 24);
        idx += 1;
      }
    }
    return map;
  };
  const mkSnap = (modelSlug) => ([
    {
      file: `demo-baseline-${modelSlug}.json`,
      createdAt: "2026-12-22 10:00",
      commands: 0,
      canRollback: false,
      ops: []
    }
  ]);

  const specs = [
    {
      id: "oppo-pad-mini",
      scopes: ["oplus", "universal"],
      formFactor: "tablet",
      hasCellular: false,
      osDisplay: "ColorOS V17.0.0",
      props: { market_name: "OPPO Pad Mini", brand: "OPPO", model: "OPD2515", android: "17", coloros: "V17.0.0", perm_monitor: "false" },
      display: { size: "1680x2520" },
      physicalDpi: 420,
      currentDpi: 420,
      memory: { totalMb: 12288, availableMb: 4480 },
      disk: { total: "256G", avail: "184G", pct: "28%" },
      battery: { level: 88, tempC: 30.4, charging: false, powerW: null },
      quickApps: [
        { pkg: "com.nearme.instant.platform", name: "快应用中心", nameEn: "Quick App Center", note: "广告强跳主要载体", noteEn: "Primary ad-jump engine", safeDefault: true, suspended: false, disabled: false, runningMb: 92 },
        { pkg: "com.nearme.instant.card", name: "快应用卡片", nameEn: "Quick App Cards", note: "快递/出行卡片载体", noteEn: "Parcel & transit cards", safeDefault: false, suspended: false, disabled: false, runningMb: 28 }
      ],
      downloadApks: { count: 2, sizeMb: 146 },
      thirdPartyApps: [
        { pkg: "org.localsend.localsend_app", name: "LocalSend", runningMb: 36, protected: false },
        { pkg: "com.tencent.mm", name: "WeChat", runningMb: 342, protected: true },
        { pkg: "com.microsoft.emmx", name: "Microsoft Edge", runningMb: 215, protected: true },
        { pkg: "com.bilibili.app.in", name: "Bilibili", runningMb: 184, protected: false },
        { pkg: "com.termux", name: "Termux", runningMb: 64, protected: false }
      ],
      installedRecommended: ["localsend"],
      dynamicGuards: ["com.android.launcher", "com.microsoft.emmx", "com.sohu.inputmethod.sogou"],
      cellularGuards: [],
      wifiIp: "192.168.1.42"
    },
    {
      id: "xiaomi-15",
      scopes: ["xiaomi", "universal"],
      formFactor: "phone",
      hasCellular: true,
      osDisplay: "HyperOS 2.0",
      props: { market_name: "Xiaomi 15", brand: "Xiaomi", model: "24129PN74C", android: "15", coloros: "", perm_monitor: "false" },
      display: { size: "1200x2670" },
      physicalDpi: 480,
      currentDpi: 480,
      memory: { totalMb: 16384, availableMb: 5620 },
      disk: { total: "512G", avail: "362G", pct: "29%" },
      battery: { level: 74, tempC: 32.1, charging: true, powerW: 27.5 },
      quickApps: [
        { pkg: "com.miui.hybrid", name: "小米快应用服务框架", nameEn: "Xiaomi Quick App Engine", note: "开屏与信息流强跳载体", noteEn: "Ad-jump Quick App runtime", safeDefault: true, suspended: false, disabled: false, runningMb: 118 }
      ],
      downloadApks: { count: 3, sizeMb: 214 },
      thirdPartyApps: [
        { pkg: "com.tencent.mm", name: "WeChat", runningMb: 380, protected: true },
        { pkg: "com.eg.android.AlipayGphone", name: "Alipay", runningMb: 210, protected: true },
        { pkg: "com.android.chrome", name: "Chrome", runningMb: 248, protected: true },
        { pkg: "com.ss.android.ugc.aweme", name: "Douyin", runningMb: 290, protected: false }
      ],
      installedRecommended: [],
      dynamicGuards: ["com.miui.home", "com.android.chrome", "com.miui.securitycenter"],
      cellularGuards: ["com.android.phone", "com.android.mms"],
      wifiIp: "192.168.1.58"
    },
    {
      id: "galaxy-s25-ultra",
      scopes: ["samsung", "universal"],
      formFactor: "phone",
      hasCellular: true,
      osDisplay: "One UI 7.0",
      props: { market_name: "Galaxy S25 Ultra", brand: "Samsung", model: "SM-S9380", android: "15", coloros: "", perm_monitor: "false" },
      display: { size: "1440x3120" },
      physicalDpi: 540,
      currentDpi: 540,
      memory: { totalMb: 12288, availableMb: 4320 },
      disk: { total: "512G", avail: "390G", pct: "24%" },
      battery: { level: 92, tempC: 29.6, charging: false, powerW: null },
      quickApps: [],
      downloadApks: { count: 1, sizeMb: 68 },
      thirdPartyApps: [
        { pkg: "com.android.chrome", name: "Chrome", runningMb: 260, protected: true },
        { pkg: "com.spotify.music", name: "Spotify", runningMb: 145, protected: false },
        { pkg: "org.localsend.localsend_app", name: "LocalSend", runningMb: 32, protected: false },
        { pkg: "com.whatsapp", name: "WhatsApp", runningMb: 188, protected: false }
      ],
      installedRecommended: ["localsend"],
      dynamicGuards: ["com.sec.android.app.launcher", "com.android.chrome", "com.samsung.android.honeyboard"],
      cellularGuards: ["com.android.phone", "com.samsung.android.messaging"],
      wifiIp: "192.168.1.64"
    },
    {
      id: "vivo-x200-pro",
      scopes: ["vivo", "universal"],
      formFactor: "phone",
      hasCellular: true,
      osDisplay: "OriginOS 5",
      props: { market_name: "vivo X200 Pro", brand: "vivo", model: "V2405A", android: "15", coloros: "", perm_monitor: "false" },
      display: { size: "1260x2800" },
      physicalDpi: 480,
      currentDpi: 480,
      memory: { totalMb: 16384, availableMb: 6120 },
      disk: { total: "512G", avail: "412G", pct: "20%" },
      battery: { level: 81, tempC: 31.0, charging: false, powerW: null },
      quickApps: [
        { pkg: "com.vivo.hybrid", name: "vivo 快应用引擎", nameEn: "vivo Quick App Engine", note: "广告快应用强跳载体", noteEn: "vivo Quick App ad runtime", safeDefault: true, suspended: false, disabled: false, runningMb: 84 }
      ],
      downloadApks: { count: 2, sizeMb: 92 },
      thirdPartyApps: [
        { pkg: "com.tencent.mm", name: "WeChat", runningMb: 318, protected: true },
        { pkg: "com.microsoft.emmx", name: "Microsoft Edge", runningMb: 196, protected: true },
        { pkg: "com.xingin.xhs", name: "RedNote", runningMb: 204, protected: false }
      ],
      installedRecommended: [],
      dynamicGuards: ["com.bbk.launcher2", "com.microsoft.emmx", "com.vivo.pem"],
      cellularGuards: ["com.android.phone", "com.android.mms"],
      wifiIp: "192.168.1.73"
    },
    {
      id: "honor-magic7",
      scopes: ["honor-meizu", "universal"],
      formFactor: "phone",
      hasCellular: true,
      osDisplay: "MagicOS 9.0",
      props: { market_name: "Honor Magic7 Pro", brand: "HONOR", model: "PTP-AN10", android: "15", coloros: "", perm_monitor: "false" },
      display: { size: "1280x2800" },
      physicalDpi: 480,
      currentDpi: 480,
      memory: { totalMb: 16384, availableMb: 5890 },
      disk: { total: "512G", avail: "388G", pct: "24%" },
      battery: { level: 67, tempC: 30.8, charging: false, powerW: null },
      quickApps: [
        { pkg: "com.hihonor.fastapp", name: "荣耀快应用中心", nameEn: "Honor Quick App Center", note: "开屏快应用拦截目标", noteEn: "Honor Quick App ad target", safeDefault: true, suspended: false, disabled: false, runningMb: 78 }
      ],
      downloadApks: { count: 1, sizeMb: 54 },
      thirdPartyApps: [
        { pkg: "com.tencent.mm", name: "WeChat", runningMb: 310, protected: true },
        { pkg: "com.android.chrome", name: "Chrome", runningMb: 220, protected: true },
        { pkg: "com.netease.cloudmusic", name: "NetEase Music", runningMb: 132, protected: false }
      ],
      installedRecommended: [],
      dynamicGuards: ["com.hihonor.android.launcher", "com.android.chrome", "com.hihonor.systemmanager"],
      cellularGuards: ["com.android.phone", "com.android.mms"],
      wifiIp: "192.168.1.81"
    },
    {
      id: "android-tv",
      scopes: ["tv", "universal"],
      formFactor: "tv",
      hasCellular: false,
      osDisplay: "Android TV 14",
      props: { market_name: "Google TV Streamer", brand: "Google", model: "GTV-4K", android: "14", coloros: "", perm_monitor: "false" },
      display: { size: "1920x1080" },
      physicalDpi: 320,
      currentDpi: 320,
      memory: { totalMb: 4096, availableMb: 1180 },
      disk: { total: "32G", avail: "18G", pct: "44%" },
      battery: { level: null, tempC: null, charging: false, powerW: null },
      quickApps: [],
      downloadApks: { count: 2, sizeMb: 112 },
      thirdPartyApps: [
        { pkg: "com.teamsmart.videomanager.tv", name: "SmartTube", runningMb: 165, protected: false },
        { pkg: "org.xbmc.kodi", name: "Kodi", runningMb: 240, protected: false },
        { pkg: "com.netflix.ninja", name: "Netflix", runningMb: 190, protected: false }
      ],
      installedRecommended: [],
      dynamicGuards: ["com.google.android.apps.tv.launcherx", "com.android.tv.settings"],
      cellularGuards: [],
      wifiIp: "192.168.1.95"
    }
  ];

  return specs.map(sp => {
    const installed = pkgsForScopes(sp.scopes);
    return {
      id: sp.id,
      connected: true,
      connectionStatus: "connected",
      adbReady: true,
      permUnlocked: true,
      isDemo: true,
      vendorScope: sp.scopes[0],
      formFactor: sp.formFactor,
      hasCellular: sp.hasCellular,
      osDisplay: sp.osDisplay,
      props: sp.props,
      display: sp.display,
      physicalDpi: sp.physicalDpi,
      currentDpi: sp.currentDpi,
      gmsEnabled: true,
      privateDnsSpecifier: "",
      memory: sp.memory,
      disk: sp.disk,
      battery: sp.battery,
      installedPackages: installed,
      disabledPackages: [],
      protectedAppops: {},
      runningMb: runningFor(installed),
      activeTweaks: [],
      quickApps: sp.quickApps,
      downloadApks: sp.downloadApks,
      thirdPartyApps: sp.thirdPartyApps,
      installedRecommended: sp.installedRecommended,
      dynamicGuards: sp.dynamicGuards,
      cellularGuards: sp.cellularGuards,
      counts: { disabled: 0, installed: installed.length },
      snapshots: mkSnap(sp.id),
      wifiIp: sp.wifiIp,
      devices: []
    };
  });
}

function initDemoDevices(cat, forceReset = false) {
  if (!forceReset && appState.demoDevicesOrder.length > 0) return;
  const rawList = (cat && Array.isArray(cat.demoDevices) && cat.demoDevices.length > 0)
    ? cat.demoDevices
    : buildFallbackDemoDevices(cat);

  appState.demoDevicesOrder = [];
  appState.demoDevicesMap = {};
  rawList.forEach((raw, idx) => {
    const dev = cloneJson(raw);
    const id = dev.id || dev.demoId || `demo-${idx}`;
    dev.id = id;
    dev.connected = true;
    dev.connectionStatus = "connected";
    dev.adbReady = true;
    dev.permUnlocked = true;
    dev.isDemo = true;
    if (!dev.counts) dev.counts = { disabled: (dev.disabledPackages || []).length, installed: (dev.installedPackages || []).length };
    if (!Array.isArray(dev.snapshots)) dev.snapshots = [];
    if (!Array.isArray(dev.activeTweaks)) dev.activeTweaks = [];
    if (!Array.isArray(dev.disabledPackages)) dev.disabledPackages = [];
    if (!dev.protectedAppops) dev.protectedAppops = {};
    if (!dev.runningMb) dev.runningMb = {};
    if (!Array.isArray(dev.quickApps)) dev.quickApps = [];
    if (!Array.isArray(dev.thirdPartyApps)) dev.thirdPartyApps = [];
    if (!Array.isArray(dev.installedRecommended)) dev.installedRecommended = [];
    if (!Array.isArray(dev.dynamicGuards)) dev.dynamicGuards = [];
    if (!Array.isArray(dev.cellularGuards)) dev.cellularGuards = [];
    appState.demoDevicesOrder.push(id);
    appState.demoDevicesMap[id] = dev;
  });

  if (!appState.demoDevicesMap[appState.activeDemoId] && appState.demoDevicesOrder.length) {
    appState.activeDemoId = appState.demoDevicesOrder[0];
  }
}

function switchDemoDevice(demoId) {
  if (!appState.demoDevicesMap[demoId]) return;
  appState.activeDemoId = demoId;
  appState.chassisOrient = "";
  appState.pkgBrand = "all";
  appState.tpLimit = 50;
  applyPreset(appState.activePreset === "custom" ? "balanced" : appState.activePreset, false);
  renderAll();
}

function cycleDemoDevice() {
  if (!appState.demoDevicesOrder.length) return;
  const idx = appState.demoDevicesOrder.indexOf(appState.activeDemoId);
  const next = appState.demoDevicesOrder[(idx + 1) % appState.demoDevicesOrder.length];
  switchDemoDevice(next);
}

function resetDemoState() {
  initDemoDevices(appState.catalog, true);
  applyPreset("balanced", false);
  renderAll();
  showToast(t("demoResetToast"));
}

function toggleLocalDemoSandbox() {
  if (appState.actualMode !== "local") return;
  appState.localDemoSandbox = !appState.localDemoSandbox;
  if (appState.localDemoSandbox) {
    initDemoDevices(appState.catalog, false);
    applyPreset("balanced", false);
  }
  appState.chassisOrient = "";
  renderAll();
}

function handleMobileDeviceSelect(val) {
  if (isDemoMode()) switchDemoDevice(val);
  else switchDeviceSerial(val);
}

// =========================================================================
// Package Helpers & Guardrails
// =========================================================================
function isPkgAlreadyCleaned(pkg) {
  const d = activeDevice();
  if (!d || !d.connected) return false;
  if ((d.disabledPackages || []).includes(pkg)) return true;
  return String((d.protectedAppops || {})[pkg] || "").includes("ignore");
}

function pendingQuickAppsCount() {
  const d = activeDevice();
  if (!d || !d.connected) return 0;
  const qas = Array.isArray(d.quickApps) ? d.quickApps : [];
  return qas.filter(q => q.safeDefault !== false && !q.suspended && !q.disabled).length;
}

function lockedReasonFor(pkg) {
  const d = activeDevice();
  if (catalogIndex.redlineSet.has(pkg)) return t("dryRunStatusBlocked");
  if (!d || !d.connected) return "";
  if ((d.cellularGuards || []).includes(pkg)) return t("lockedCellular");
  if ((d.dynamicGuards || []).includes(pkg)) return t("lockedRole");
  return "";
}

function isInstalledOnDevice(pkg) {
  const d = activeDevice();
  if (!d || !d.connected || !Array.isArray(d.installedPackages) || d.installedPackages.length === 0) return true;
  return d.installedPackages.includes(pkg);
}

function visiblePackagesFor(mod, ignoreDeviceFilter = false) {
  if (ignoreDeviceFilter) return mod.packages || [];
  const d = activeDevice();
  if (!d || !d.connected) {
    return mod.packages || [];
  }
  return (mod.packages || []).filter(p => isInstalledOnDevice(p.pkg));
}

// =========================================================================
// Adaptive Front-Facing Device Chassis (Phone / Fold / Tablet / TV)
// =========================================================================
function parseDeviceGeometry() {
  const d = activeDevice();
  if (!d || !d.connected) {
    return { short: 1680, long: 2520, kind: "tablet", hasCellular: false, isPreview: true };
  }
  const raw = (d.display && d.display.size) ? d.display.size : "1680x2520";
  const m = raw.match(/(\d+)\s*[x×]\s*(\d+)/);
  const a = m ? parseInt(m[1], 10) : 1680;
  const b = m ? parseInt(m[2], 10) : 2520;
  const short = Math.min(a, b);
  const long = Math.max(a, b);
  const ff = String(d.formFactor || "tablet").toLowerCase();
  const kind = ff === "phone" ? "phone" : (ff === "foldable" || ff === "fold" ? "fold" : (ff === "tv" ? "tv" : "tablet"));
  return {
    short,
    long,
    kind,
    hasCellular: Boolean(d.hasCellular),
    isPreview: Boolean(d.isDemo)
  };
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
  if (kind === "tv") return;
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
  if (!isLiveConnected()) {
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
    showToast(t("screencapFailToast"));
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
  const live = isLiveConnected();
  const demo = isDemoMode();
  const geo = parseDeviceGeometry();

  if (demoBtn) {
    demoBtn.classList.toggle("hidden", !demo || appState.demoDevicesOrder.length < 2);
    if (demo && appState.demoDevicesOrder.length >= 2) {
      const idx = appState.demoDevicesOrder.indexOf(appState.activeDemoId);
      const nextDev = appState.demoDevicesMap[appState.demoDevicesOrder[(idx + 1) % appState.demoDevicesOrder.length]];
      const nextName = (nextDev && nextDev.props && nextDev.props.market_name) || (nextDev && pick(nextDev, "demoLabel", "demoLabelEn")) || t("demoDeviceLabel");
      demoBtn.innerHTML = `${iconSvg("smartphone", "svg-ico svg-ico-xs")} ${escHtml(nextName)}`;
    }
  }
  if (rotBtn) {
    rotBtn.classList.toggle("hidden", appState.screenSynced || geo.kind === "tv");
    rotBtn.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("rotateScreen")}`;
  }
  if (btn) {
    btn.classList.toggle("hidden", !live);
    if (live) {
      btn.innerHTML = appState.screenSynced
        ? `${iconSvg("rotate-ccw", "svg-ico svg-ico-xs")} ${t("resetScreen")}`
        : `${iconSvg("camera", "svg-ico svg-ico-xs")} ${t("syncScreen")}`;
    }
  }
}

function renderHeroStageFrame() {
  const chassis = document.getElementById("deviceChassis");
  const screen = document.getElementById("deviceScreen");
  if (!chassis || !screen) return;
  const d = activeDevice();
  const geo = parseDeviceGeometry();
  const live = isLiveConnected();

  let kind = geo.kind;
  let orient = kind === "tv" ? "land" : (appState.chassisOrient || (kind === "tablet" ? "land" : "port"));
  let ratio = orient === "land" ? (geo.long / geo.short) : (geo.short / geo.long);

  if (live && appState.screenSynced && appState.liveAspect) {
    ratio = appState.liveAspect;
    orient = ratio >= 1 ? "land" : "port";
    if (ratio >= 0.78 && ratio <= 1.28 && kind !== "tablet" && kind !== "tv") {
      kind = "fold";
    }
  }

  const bounds = {
    "phone-port": [108, 204],
    "phone-land": [232, 114],
    "fold-port": [164, 178],
    "fold-land": [184, 162],
    "tablet-land": [232, 160],
    "tablet-port": [128, 192],
    "tv-land": [248, 144]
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
  if (bat) {
    bat.textContent = (d && d.connected && d.battery && d.battery.level != null)
      ? `${d.battery.level}%`
      : (kind === "tv" ? "AC" : "100%");
  }

  const asleepTxt = document.getElementById("screenAsleepText");
  if (asleepTxt && appState.screenAsleep) {
    asleepTxt.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("screenAsleepTip")}`;
  }

  updateChassisClock();
  renderScreenSyncBtn();
}

// =========================================================================
// Global Tooltip, Parallax (P1-09 Pause on Controls), Toast & Theme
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
    if (ev.target.closest && ev.target.closest("button, .stage-mini-bar, .screen-asleep-overlay")) {
      tilt.style.transform = "rotateX(0deg) rotateY(0deg)";
      return;
    }
    const r = stage.getBoundingClientRect();
    const nx = (ev.clientX - r.left) / r.width - 0.5;
    const ny = (ev.clientY - r.top) / r.height - 0.5;
    tilt.style.transform = `rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
  });
  stage.addEventListener("pointerleave", () => {
    tilt.style.transform = "rotateX(0deg) rotateY(0deg)";
  });
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.setAttribute("data-visible", "true");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.setAttribute("data-visible", "false"), 2400);
}

function getInitialTheme() {
  const saved = localStorage.getItem("opd-tone-theme");
  if (saved === "dark" || saved === "light") return saved;
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
  return "light";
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

// =========================================================================
// State Loading & Fast Static Boot
// =========================================================================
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

  if (IS_LOCAL_HOST) {
    try {
      const hCtrl = new AbortController();
      const tm = setTimeout(() => hCtrl.abort(), 1200);
      const hRes = await fetch("/api/health", { signal: hCtrl.signal, cache: "no-store" });
      clearTimeout(tm);
      if (hRes.ok) {
        const hd = await hRes.json();
        if (hd.mode === "local") {
          isLocal = true;
          appState.csrfToken = hd.csrfToken || "";
          appState.capabilities = new Set(Array.isArray(hd.capabilities) ? hd.capabilities : []);
        }
      }
    } catch (_) {}
  }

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
          if (data.device && data.device.connected) {
            appState.localDemoSandbox = false;
          }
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

  indexCatalog(appState.catalog);
  if (isDemoMode() || (appState.actualMode === "local" && !(appState.device && appState.device.connected))) {
    initDemoDevices(appState.catalog, false);
  }

  if (!forceRefresh) applyPreset("balanced", false);
  renderAll();
  if (btn && !silent) btn.disabled = false;
  if (forceRefresh && !silent) showToast(isDemoMode() ? t("demoScanned") : t("stateRefreshed"));
}

// =========================================================================
// Presets, Filters & Lazy View Rendering
// =========================================================================
function markAllViewsDirty() {
  appState.dirtyViews.add("overview");
  appState.dirtyViews.add("clean");
  appState.dirtyViews.add("boost");
  appState.dirtyViews.add("apps");
  appState.dirtyViews.add("tools");
}

function renderActiveViewIfDirty(force = false) {
  const v = appState.currentView;
  if (!force && !appState.dirtyViews.has(v)) return;
  appState.dirtyViews.delete(v);
  if (v === "overview") renderOverview();
  else if (v === "clean") renderCleanView();
  else if (v === "boost") renderBoostView();
  else if (v === "apps") renderAppsView();
  else if (v === "tools") {
    renderTools();
    renderSnapshots();
  }
}

function renderAll() {
  if (!appState.catalog) return;
  markAllViewsDirty();
  renderChromeLabels();
  renderSidebarDevice();
  renderModuleBars();
  renderActiveViewIfDirty(true);
  renderActivityDrawer();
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
  renderActiveViewIfDirty(false);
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

function applyPreset(presetId, rerender = true) {
  const preset = appState.catalog && appState.catalog.presets && appState.catalog.presets[presetId];
  if (!preset) return;
  appState.activePreset = presetId;
  for (const mod of appState.catalog.modules || []) {
    const act = preset.modules[mod.id] || "skip";
    appState.moduleActions[mod.id] = act;
    for (const p of mod.packages || []) {
      const locked = Boolean(lockedReasonFor(p.pkg));
      const installed = isInstalledOnDevice(p.pkg);
      appState.pkgSelected[p.pkg] = !locked && installed && act !== "skip" && Boolean(p.defaultSelected) && !p.caution;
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

function clearAll() {
  appState.activePreset = "custom";
  for (const mod of (appState.catalog && appState.catalog.modules) || []) {
    appState.moduleActions[mod.id] = "skip";
    for (const p of mod.packages || []) appState.pkgSelected[p.pkg] = false;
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

function selectRecommendedTweaks() {
  const preset = appState.catalog.presets && appState.catalog.presets.balanced;
  appState.selectedTweaks = new Set((preset && preset.tweaks) || []);
  renderBoostView();
  renderModuleBars();
  showToast(t("selectRecTweaks"));
}

function setPkgQuery(v) {
  appState.pkgSearch = (v || "").trim().toLowerCase();
  renderModules();
}

function setPkgBrand(v) {
  appState.pkgBrand = v || "all";
  renderModules();
}

function setPkgRisk(v) {
  appState.pkgRisk = v || "all";
  renderModules();
}

function setPkgFilter(f) {
  appState.pkgFilter = f;
  renderPkgFilters();
  renderModules();
}

function setTpQuery(v) {
  appState.tpSearch = (v || "").trim().toLowerCase();
  appState.tpLimit = 50;
  renderThirdPartyApps();
}

function showMoreThirdParty() {
  appState.tpLimit += 50;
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
        const entry = catalogIndex.pkgMap.get(op.pkg);
        if (entry) {
          appState.moduleActions[entry.mod.id] = op.action || entry.mod.defaultAction;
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
  const mod = catalogIndex.modMap.get(modId);
  if (!mod) return;
  const turningOn = (appState.moduleActions[modId] || "skip") === "skip";
  appState.moduleActions[modId] = turningOn ? mod.defaultAction : "skip";
  const ignoreFilter = isDemoMode() && appState.pkgBrand !== "all";
  for (const p of visiblePackagesFor(mod, ignoreFilter)) {
    const locked = Boolean(lockedReasonFor(p.pkg));
    appState.pkgSelected[p.pkg] = turningOn ? (!locked && p.defaultSelected && !p.caution) : false;
  }
  markAllViewsDirty();
  renderCleanView();
  renderModuleBars();
}

function togglePackage(modId, pkg) {
  if (lockedReasonFor(pkg)) return;
  appState.activePreset = "custom";
  const next = !appState.pkgSelected[pkg];
  appState.pkgSelected[pkg] = next;
  const mod = catalogIndex.modMap.get(modId);
  if (mod) {
    if (next && (appState.moduleActions[modId] || "skip") === "skip") {
      appState.moduleActions[modId] = mod.defaultAction;
    } else if (!next && !mod.packages.some(p => appState.pkgSelected[p.pkg])) {
      appState.moduleActions[modId] = "skip";
    }
  }
  markAllViewsDirty();
  renderCleanView();
  renderModuleBars();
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
  markAllViewsDirty();
  renderCleanView();
  renderModuleBars();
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
  markAllViewsDirty();
  renderBoostView();
  renderModuleBars();
}

function selectRecommendedRemovable() {
  const mod = catalogIndex.modMap.get("09");
  if (!mod) return;
  appState.activePreset = "custom";
  appState.moduleActions["09"] = "uninstall";
  for (const p of visiblePackagesFor(mod)) appState.pkgSelected[p.pkg] = Boolean(p.recommended);
  markAllViewsDirty();
  renderCleanView();
  renderModuleBars();
  showToast(t("selectRec"));
}

// =========================================================================
// Topbar, Sidebar & Overview
// =========================================================================
function heroCtaMode() {
  if (isDemoMode()) return "demo";
  const d = appState.device;
  if (!d || !d.connected) return "connect";
  const permOk = d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false");
  if (!permOk) return "unlock";
  return "ready";
}

function updateTopbarMeta() {
  const statusEl = document.getElementById("topbarStatus");
  if (!statusEl || !appState.catalog) return;

  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const live = isLiveConnected();
  const demo = isDemoMode();
  const permUnlocked = live ? (d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false")) : true;

  let txt = "";
  if (appState.currentView === "overview") {
    const shieldCnt = (appState.catalog.redline || []).length + (ready ? (d.dynamicGuards || []).length + (d.cellularGuards || []).length : 0);
    txt = t("metaRedlines", { n: shieldCnt });
  } else if (appState.currentView === "clean") {
    let pkgCnt = 0;
    for (const mod of appState.catalog.modules || []) pkgCnt += visiblePackagesFor(mod).length;
    txt = t("metaModules", { n: pkgCnt });
  } else if (appState.currentView === "boost") {
    txt = t("metaTweaks", { n: (appState.catalog.tweaks || []).length });
  } else if (appState.currentView === "apps") {
    txt = ready
      ? t("metaAppsLive", { n: (d.thirdPartyApps || []).length })
      : t("metaAppsCurated", { n: (appState.catalog.recommendedApps || []).length });
  } else if (appState.currentView === "tools") {
    const snaps = (d && Array.isArray(d.snapshots)) ? d.snapshots.length : 0;
    txt = t("metaSnapshots", { n: snaps });
  }

  if (demo) {
    statusEl.innerHTML = `<span class="demo-chip"><span class="status-dot-sm" data-tone="warning"></span>${escHtml(t("demoBadge"))}</span><span>${escHtml(txt)}</span><button type="button" class="topbar-status-link tone-focus" onclick="openGuideModal()">${escHtml(t("demoLocalHint"))}</button>`;
  } else if (live && !permUnlocked) {
    statusEl.innerHTML = `<span>${escHtml(txt)}</span><button type="button" class="topbar-status-link tone-focus" onclick="openGuideModal()">${escHtml(t("permLockedAction"))}</button>`;
  } else {
    statusEl.textContent = txt;
  }
}

function renderChromeLabels() {
  document.title = t("brand");
  document.getElementById("brandTitle").textContent = t("brand");

  const enBtn = document.getElementById("langEnBtn");
  const zhBtn = document.getElementById("langZhBtn");
  if (enBtn) enBtn.setAttribute("data-active", String(appState.lang === "en"));
  if (zhBtn) zhBtn.setAttribute("data-active", String(appState.lang !== "en"));

  const searchLbl = document.getElementById("topbarSearchLbl");
  if (searchLbl) searchLbl.textContent = t("cmdSearchBtn");
  const searchBtn = document.getElementById("topbarSearchBtn");
  if (searchBtn) searchBtn.setAttribute("title", `${t("cmdSearchBtn")} (⌘K / /)`);

  const logBtn = document.getElementById("topbarLogBtn");
  if (logBtn) {
    const hasLogs = appState.activityLogs.length > 0;
    logBtn.classList.toggle("hidden", !hasLogs);
    logBtn.innerHTML = `${iconSvg("activity", "svg-ico svg-ico-xs")} <span>${t("activityDrawerBtn")}</span>`;
    logBtn.setAttribute("aria-expanded", String(appState.activityDrawerOpen));
  }

  const refreshBtn = document.getElementById("refreshBtn");
  if (refreshBtn) {
    refreshBtn.setAttribute("aria-label", t("refresh"));
    refreshBtn.setAttribute("title", t("refresh"));
  }

  const aiTopBtn = document.getElementById("topbarAiBtn");
  if (aiTopBtn) aiTopBtn.innerHTML = `${iconSvg("sparkles", "svg-ico svg-ico-sm")} <span>${t("smartAiFix")}</span>`;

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

  document.getElementById("activityDrawerTitle").textContent = t("activityDrawerTitle");
  document.getElementById("activityCopyBtn").textContent = t("copyLogs");
  document.getElementById("activityClearBtn").textContent = t("activityClear");
  document.getElementById("activityRollbackBtn").textContent = t("quickRollbackBtn");

  document.getElementById("modalCopyBtn").textContent = t("copy");
  document.getElementById("modalCloseBtn").textContent = t("done");
  document.getElementById("cmdSearchInput").placeholder = t("cmdPlaceholder");
  document.getElementById("cmdHintText").textContent = t("cmdHintNav");
  document.getElementById("redlineSearchInput").placeholder = t("redlineSearchPh");
  document.getElementById("redlineCloseBtn").textContent = t("done");

  document.querySelectorAll('[data-dialog-close="true"]').forEach(btn => {
    btn.setAttribute("aria-label", t("closeModal"));
    btn.setAttribute("title", t("closeModal"));
  });

  renderPkgFilterSelects();
  renderPkgFilters();
}

function renderPkgFilterSelects() {
  const brandEl = document.getElementById("pkgBrandSelect");
  if (brandEl && appState.catalog) {
    const seen = new Map();
    for (const mod of appState.catalog.modules || []) {
      const sc = mod.vendorScope || "oplus";
      if (!seen.has(sc)) seen.set(sc, moduleVendorLabel(mod));
    }
    const opts = [["all", t("brandAll")], ...Array.from(seen.entries())];
    brandEl.innerHTML = opts.map(([val, lbl]) =>
      `<option value="${escAttr(val)}" ${appState.pkgBrand === val ? "selected" : ""}>${escHtml(lbl)}</option>`
    ).join("");
  }
  const riskEl = document.getElementById("pkgRiskSelect");
  if (riskEl) {
    const opts = [
      ["all", t("riskAll")],
      ["safe", t("riskSafe")],
      ["optional", t("riskOptional")],
      ["caution", t("riskCaution")]
    ];
    riskEl.innerHTML = opts.map(([val, lbl]) =>
      `<option value="${escAttr(val)}" ${appState.pkgRisk === val ? "selected" : ""}>${escHtml(lbl)}</option>`
    ).join("");
  }
}

function renderPkgFilters() {
  const el = document.getElementById("pkgFilterPills");
  if (!el) return;
  const items = [["all", t("fAll")], ["running", t("fRunning")], ["disabled", t("fDisabled")], ["rec", t("fRec")]];
  el.innerHTML = items.map(([id, label]) => {
    const active = appState.pkgFilter === id;
    return `<button type="button" class="tone-segmented-item" role="radio" aria-checked="${active}" data-state="${active ? "active" : "inactive"}" onclick="setPkgFilter('${id}')">${label}</button>`;
  }).join("");
}

function renderSidebarDevice() {
  const dot = document.getElementById("modeDot");
  const batEl = document.getElementById("sidebarBat");
  const modelEl = document.getElementById("sidebarModel");
  const osEl = document.getElementById("sidebarOs");
  const refreshBtn = document.getElementById("refreshBtn");
  const devSel = document.getElementById("deviceSelect");
  const demoSel = document.getElementById("demoDeviceSelect");
  const mobSel = document.getElementById("mobileDeviceSelect");
  const resetDemoBtn = document.getElementById("resetDemoBtn");
  const toggleDemoBtn = document.getElementById("toggleDemoBtn");
  const guideBtn = document.getElementById("setupGuideBtn");
  const topGuideBtn = document.getElementById("topbarGuideBtn");

  const d = activeDevice();
  const live = isLiveConnected();
  const demo = isDemoMode();
  const fw = (appState.catalog && appState.catalog.baselineFirmware) || {};
  const connStatus = (appState.device && appState.device.connectionStatus) || (live ? "connected" : "no-device");
  const permUnlocked = live ? (d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false")) : false;

  const devList = (live && Array.isArray(d.devices)) ? d.devices : [];
  if (devList.length > 1) {
    devSel.classList.remove("hidden");
    devSel.innerHTML = devList.map(item => {
      const lbl = `${item.model} (${item.transport === "wifi" ? "Wi-Fi" : "USB"})`;
      return `<option value="${escAttr(item.serial)}" ${item.serial === appState.activeSerial ? "selected" : ""}>${escHtml(lbl)}</option>`;
    }).join("");
  } else {
    devSel.classList.add("hidden");
  }

  if (demo && appState.demoDevicesOrder.length > 0) {
    demoSel.classList.remove("hidden");
    demoSel.innerHTML = appState.demoDevicesOrder.map(id => {
      const dd = appState.demoDevicesMap[id];
      const lbl = (dd && pick(dd, "demoLabel", "demoLabelEn")) || (dd && dd.props && dd.props.market_name) || id;
      return `<option value="${escAttr(id)}" ${id === appState.activeDemoId ? "selected" : ""}>${escHtml(lbl)}</option>`;
    }).join("");
  } else {
    demoSel.classList.add("hidden");
  }

  if (mobSel) {
    if (demo && appState.demoDevicesOrder.length > 0) {
      mobSel.classList.remove("hidden");
      mobSel.innerHTML = demoSel.innerHTML;
    } else if (devList.length > 1) {
      mobSel.classList.remove("hidden");
      mobSel.innerHTML = devSel.innerHTML;
    } else {
      mobSel.classList.add("hidden");
    }
  }

  if (resetDemoBtn) {
    resetDemoBtn.classList.toggle("hidden", !demo);
    resetDemoBtn.innerHTML = `${iconSvg("rotate-ccw", "svg-ico svg-ico-xs")} ${t("demoResetBtn")}`;
  }

  if (toggleDemoBtn) {
    const showLocalToggle = appState.actualMode === "local" && !(appState.device && appState.device.connected);
    toggleDemoBtn.classList.toggle("hidden", !showLocalToggle);
    toggleDemoBtn.textContent = appState.localDemoSandbox ? t("demoExitBtn") : t("demoTryBtn");
  }

  const needsSetup = !live || !permUnlocked;
  if (guideBtn) {
    guideBtn.classList.toggle("hidden", !needsSetup);
    guideBtn.textContent = t("setupGuideBtn");
  }
  if (topGuideBtn) {
    topGuideBtn.classList.toggle("hidden", !needsSetup);
    topGuideBtn.innerHTML = `${iconSvg("link", "svg-ico svg-ico-xs")} ${t("setupGuideBtn")}`;
  }

  const model = (d && d.connected)
    ? ((d.props && d.props.market_name) || `${(d.props && d.props.brand) || ""} ${(d.props && d.props.model) || ""}`.trim())
    : (fw.market_name || "OPPO Pad Mini");
  const osVer = (d && d.connected)
    ? (demo ? `${d.osDisplay || "Android"} · ${t("onlineShort")}` : (d.osDisplay || ((d.props && d.props.coloros) ? `ColorOS ${d.props.coloros}` : `Android ${(d.props && d.props.android) || ""}`)))
    : (connStatus === "unauthorized" ? t("unauthShort") : (connStatus === "adb-missing" ? t("adbMissingShort") : t("disconnectedShort")));

  if (modelEl) modelEl.textContent = model;
  if (osEl) osEl.textContent = osVer;
  if (batEl) {
    batEl.textContent = (d && d.connected && d.battery && d.battery.level != null) ? `${d.battery.level}%` : "";
  }

  if (live) {
    if (dot) dot.setAttribute("data-tone", "success");
    if (refreshBtn) refreshBtn.classList.remove("hidden");
  } else if (demo) {
    if (dot) dot.setAttribute("data-tone", "warning");
    if (refreshBtn) refreshBtn.classList.remove("hidden");
  } else {
    if (dot) dot.setAttribute("data-tone", connStatus === "adb-missing" ? "danger" : "warning");
    if (refreshBtn) refreshBtn.classList.remove("hidden");
  }

  const cleanCmdBtn = document.getElementById("cleanCmdBtn");
  const cleanRunBtn = document.getElementById("cleanRunBtn");
  if (cleanCmdBtn) cleanCmdBtn.innerHTML = `${iconSvg("terminal", "svg-ico svg-ico-sm")} ${t("dockCmd")}`;
  if (cleanRunBtn) {
    cleanRunBtn.innerHTML = live
      ? `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("cleanRunBtn")}`
      : (demo
        ? `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("cleanDemoRunBtn")}`
        : `${iconSvg("check", "svg-ico svg-ico-sm")} ${t("dockSave")}`);
  }

  const boostCmdBtn = document.getElementById("boostCmdBtn");
  const boostRunBtn = document.getElementById("boostRunBtn");
  if (boostCmdBtn) boostCmdBtn.innerHTML = `${iconSvg("terminal", "svg-ico svg-ico-sm")} ${t("dockCmd")}`;
  if (boostRunBtn) {
    boostRunBtn.innerHTML = live
      ? `${iconSvg("zap", "svg-ico svg-ico-sm")} ${t("boostRunBtn")}`
      : (demo
        ? `${iconSvg("zap", "svg-ico svg-ico-sm")} ${t("boostDemoRunBtn")}`
        : `${iconSvg("check", "svg-ico svg-ico-sm")} ${t("dockSave")}`);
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
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const balanced = (appState.catalog && appState.catalog.presets && appState.catalog.presets.balanced) || { modules: {}, tweaks: [] };
  const coreTweaks = balanced.tweaks || [];

  if (!ready) {
    return {
      isOffline: true,
      score: 72,
      targetScore: 96,
      gradeTone: "warning",
      issueCount: 18,
      pendingBloat: 12,
      pendingTweaks: coreTweaks.length || 5,
      pendingQa: 1,
      leftoverApks: 0,
      apkSizeMb: 0,
      tpCount: 0,
      hasQuickApps: false
    };
  }

  const disSet = new Set(d.disabledPackages || []);
  const opMap = d.protectedAppops || {};
  let totalRecBloat = 0;
  let pendingBloat = 0;
  for (const mod of (appState.catalog && appState.catalog.modules) || []) {
    if (mod.id === "09") continue;
    const act = (balanced.modules || {})[mod.id] || "skip";
    if (act === "skip") continue;
    for (const p of visiblePackagesFor(mod)) {
      if (!p.defaultSelected || p.caution || lockedReasonFor(p.pkg)) continue;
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
    isOffline: false,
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
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const balanced = (appState.catalog && appState.catalog.presets && appState.catalog.presets.balanced) || { modules: {}, tweaks: [] };
  const disSet = new Set((ready && d.disabledPackages) || []);
  const opMap = (ready && d.protectedAppops) || {};
  const activeSet = new Set((ready && d.activeTweaks) || []);

  const packageOps = [];
  let estRam = 0;
  for (const mod of (appState.catalog && appState.catalog.modules) || []) {
    if (mod.id === "09") continue;
    const act = (balanced.modules || {})[mod.id] || "skip";
    if (act === "skip") continue;
    const avail = visiblePackagesFor(mod);
    const pending = avail.filter(p => {
      if (!p.defaultSelected || p.caution || lockedReasonFor(p.pkg)) return false;
      if (!ready) return true;
      return !disSet.has(p.pkg) && !String(opMap[p.pkg] || "").includes("ignore");
    });
    if (pending.length > 0) {
      let modEst = 0;
      for (const p of pending) {
        modEst += pkgEstRamMb(p, mod);
        packageOps.push({ module: mod.id, pkg: p.pkg, action: act });
      }
      estRam += modEst || Math.round(mod.estRamMb * (pending.length / Math.max(1, avail.length)));
    }
  }
  const tweaks = (balanced.tweaks || []).filter(id => !ready || !activeSet.has(id));
  const cleanApks = Boolean(ready && d.downloadApks && d.downloadApks.count > 0);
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
  if (isLiveConnected() || appState.actualMode === "local") {
    if (!isDemoMode()) await loadState(true, true);
  }
  const elapsed = Date.now() - t0;
  if (elapsed < 420) await new Promise(r => setTimeout(r, 420 - elapsed));
  appState.scanning = false;
  if (ringBox) ringBox.setAttribute("data-scanning", "false");
  renderOverview();
  renderModuleBars();
  showToast(isDemoMode() ? t("demoScanned") : t("stateRefreshed"));
}

function handleSmartPrimaryAction() {
  const mode = heroCtaMode();
  if (mode === "connect" || mode === "unlock") {
    openGuideModal();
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
  if (mode === "connect") {
    toggleLocalDemoSandbox();
    return;
  }
  if (mode === "unlock") {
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
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const demo = isDemoMode();
  const health = computeHealthScore();
  const disabledCnt = ready ? ((d.counts && d.counts.disabled) ?? (d.disabledPackages || []).length) : 0;
  const shieldCnt = (appState.catalog.redline || []).length + (ready ? (d.dynamicGuards || []).length + (d.cellularGuards || []).length : 0);

  const ringEl = document.getElementById("healthScoreRing");
  const numEl = document.getElementById("healthScoreNum");
  const hlEl = document.getElementById("healthHeadline");
  if (ringEl) ringEl.setAttribute("data-tone", health.gradeTone);
  if (numEl && !appState.scanning) numEl.textContent = String(health.score);
  if (!appState.scanning) animateRing("healthScoreRing", health.score, 58);

  if (hlEl && !appState.scanning) {
    if (health.isOffline) {
      hlEl.textContent = t("scoreDemoHeadline", { n: health.issueCount });
    } else if (health.issueCount === 0 && health.score >= 92) {
      hlEl.textContent = t("scoreOptimal");
    } else {
      hlEl.textContent = health.score >= 78
        ? t("scoreGood", { n: health.issueCount })
        : t("scoreNeedsFix", { n: health.issueCount });
    }
  }

  const ctaMode = heroCtaMode();
  const fixBtn = document.getElementById("smartFixBtn");
  const scanBtn = document.getElementById("smartScanBtn");
  if (fixBtn && scanBtn) {
    if (ctaMode === "connect") {
      fixBtn.innerHTML = `${iconSvg("link", "svg-ico svg-ico-sm")} ${t("heroConnectCta")}`;
      scanBtn.innerHTML = `${iconSvg("play", "svg-ico svg-ico-sm")} ${t("demoTryBtn")}`;
    } else if (ctaMode === "unlock") {
      fixBtn.innerHTML = `${iconSvg("shield-check", "svg-ico svg-ico-sm")} ${t("heroUnlockCta")}`;
      scanBtn.innerHTML = `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("smartBrowseClean")}`;
    } else if (health.issueCount === 0 && health.score >= 95) {
      fixBtn.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-sm")} ${t("smartFixAllGood")}`;
      scanBtn.innerHTML = `${iconSvg("broom", "svg-ico svg-ico-sm")} ${t("modClean")}`;
    } else {
      const btnKey = demo ? "smartFixDemoBtn" : "smartFixBtn";
      fixBtn.innerHTML = `${iconSvg("zap", "svg-ico svg-ico-sm")} ${t(btnKey, { s: health.targetScore })}`;
      scanBtn.innerHTML = `${iconSvg("refresh", "svg-ico svg-ico-sm")} ${t("smartRescan")}`;
    }
  }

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
        : (ready ? t("auditAppsBadgeCount", { n: health.tpCount }) : t("modApps"))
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

  const memPct = ready && d.memory && d.memory.totalMb ? Math.round((d.memory.availableMb / d.memory.totalMb) * 100) : 35;
  const memGb = ready && d.memory ? `${(d.memory.availableMb / 1024).toFixed(1)} GB` : "8.0 GB";
  const diskUsedPct = ready && d.disk && d.disk.pct ? parseInt(d.disk.pct, 10) : 24;
  const diskFreePct = Math.max(0, 100 - (isNaN(diskUsedPct) ? 24 : diskUsedPct));
  const diskAvail = ready && d.disk && d.disk.avail ? formatDiskSize(d.disk.avail) : "256 GB";

  const bat = ready && d.battery ? d.battery : { level: null, tempC: null, charging: false, powerW: null };
  const batPct = bat.level != null ? bat.level : (ready && d.formFactor === "tv" ? 100 : 0);
  const batVal = bat.level != null ? `${bat.level}%` : (ready && d.formFactor === "tv" ? "AC" : t("pendingConn"));
  const batLbl = bat.level != null
    ? (bat.charging
      ? `${t("batCharging")}${bat.powerW != null && bat.powerW >= 0.5 ? ` · ${bat.powerW}W` : ""}`
      : (bat.tempC != null ? `${t("batLabel")} · ${bat.tempC}°C` : t("batLive")))
    : t("batLive");

  const unit = t("unitItem");
  const disabledVal = ready ? `${disabledCnt}${unit ? " " + unit : ""}` : t("readyWord");
  document.getElementById("heroMetrics").innerHTML = `
    <div class="kpi-tile">
      <div class="kpi-lbl">${demo ? t("memDemo") : t("memAvail")}</div>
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
// VIEW 2: 垃圾清理 (System Clean + Brand/Risk Filters)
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
        appState.pkgSelected[p.pkg] = !anyOn && act !== "skip" && !lockedReasonFor(p.pkg) && p.defaultSelected && !p.caution;
      }
    }
  } else if (kind === "removable") {
    const mod = catalogIndex.modMap.get("09");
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
    const d = activeDevice();
    const apks = (d && d.connected && d.downloadApks) ? d.downloadApks.count : 0;
    appState.cleanApks = turningOn && apks > 0;
    if (!turningOn) appState.maintainDexopt = false;
  }
  markAllViewsDirty();
  renderCleanView();
  renderModuleBars();
}

function renderCleanView() {
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const plan = buildScopedPlan("clean");

  const tierEl = document.getElementById("cleanTierSeg");
  if (tierEl) {
    tierEl.innerHTML = Object.entries(appState.catalog.presets).map(([id, p]) => {
      const active = appState.activePreset === id;
      return `<button type="button" class="tone-segmented-item" role="radio" aria-checked="${active}" data-state="${active ? "active" : "inactive"}" onclick="applyPreset('${id}')">${escHtml(pick(p, "name", "nameEn"))}</button>`;
    }).join("");
  }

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

  const sysOps = plan.packageOps.filter(op => op.module !== "09");
  const remOps = plan.packageOps.filter(op => op.module === "09");
  const remMod = catalogIndex.modMap.get("09");
  const remAvail = remMod ? visiblePackagesFor(remMod).length : 0;

  const qas = (ready && Array.isArray(d.quickApps)) ? d.quickApps : [];
  const qaPending = pendingQuickAppsCount();
  const apks = (ready && d.downloadApks) ? d.downloadApks : { count: 0, sizeMb: 0 };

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
  if (!grid || !appState.catalog) return;
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const q = appState.pkgSearch;
  const flt = appState.pkgFilter;
  const brand = appState.pkgBrand;
  const risk = appState.pkgRisk;
  const browsingAllCatalog = isDemoMode() && (brand !== "all" || Boolean(q) || risk === "caution");

  const sysMods = appState.catalog.modules.filter(m => m.id !== "09");
  const cardsHtml = sysMods.map(mod => {
    const modScope = mod.vendorScope || "oplus";
    if (brand !== "all" && modScope !== brand) return "";
    const mRisk = moduleRisk(mod);
    if (risk === "safe" && mRisk !== "safe") return "";
    if (risk === "optional" && mRisk !== "optional") return "";

    const availPkgs = visiblePackagesFor(mod, browsingAllCatalog);
    if (availPkgs.length === 0) return "";

    const act = appState.moduleActions[mod.id] || "skip";
    const filteredPkgs = availPkgs.filter(p => {
      if (risk === "caution" && !p.caution && mRisk !== "caution") return false;
      const lbl = `${p.label} ${p.labelEn || ""} ${p.pkg} ${p.note || ""} ${p.noteEn || ""}`.toLowerCase();
      if (q && !lbl.includes(q)) return false;
      if (flt === "running") return ready && ((d.runningMb || {})[p.pkg] || 0) > 0;
      if (flt === "disabled") {
        const isF = ready && (d.disabledPackages || []).includes(p.pkg);
        const isL = ready && ((d.protectedAppops || {})[p.pkg] || "").includes("ignore");
        return isF || isL;
      }
      if (flt === "rec") return mod.recommended && p.defaultSelected && !p.caution;
      return true;
    });

    if ((q || flt !== "all" || risk === "caution") && filteredPkgs.length === 0) return "";

    const selCount = availPkgs.filter(p => appState.pkgSelected[p.pkg] && !lockedReasonFor(p.pkg)).length;
    const doneCount = ready
      ? availPkgs.filter(p => (d.disabledPackages || []).includes(p.pkg) || ((d.protectedAppops || {})[p.pkg] || "").includes("ignore")).length
      : 0;
    const isOn = act !== "skip" && selCount > 0;
    const isOpen = Boolean(appState.expandedMods[mod.id]) || Boolean(q) || flt === "running" || flt === "disabled" || risk === "caution";

    const chips = filteredPkgs.map(p => {
      const lockReason = lockedReasonFor(p.pkg);
      const locked = Boolean(lockReason);
      const selected = !locked && Boolean(appState.pkgSelected[p.pkg]);
      const isFrozen = ready && (d.disabledPackages || []).includes(p.pkg);
      const isLimited = ready && ((d.protectedAppops || {})[p.pkg] || "").includes("ignore");
      const runMb = ready ? (d.runningMb || {})[p.pkg] : 0;

      let statusHtml = "";
      if (locked) statusHtml = `${iconSvg("lock", "svg-ico svg-ico-xs")}`;
      else if (isFrozen) statusHtml = '<span class="status-dot" data-kind="frozen"></span>';
      else if (isLimited) statusHtml = '<span class="status-dot" data-kind="limited"></span>';
      else if (runMb > 0) statusHtml = `<span class="chip-ram tone-tabular">${runMb}M</span><span class="status-dot" data-kind="running"></span>`;
      else if (p.caution) statusHtml = `<span class="chip-caution">${escHtml(t("cautionTag"))}</span>`;

      return `
        <button type="button" class="app-chip tone-focus" data-selected="${selected}" ${locked ? "disabled" : ""}
          data-tip="${escAttr(locked ? lockReason : pkgNote(p))}"
          onclick="togglePackage('${mod.id}', '${escAttr(p.pkg)}')">
          <span class="chip-left">
            <span class="chip-check">${iconSvg("check", "svg-ico svg-ico-xs")}</span>
            <span class="chip-label">${escHtml(pick(p, "label", "labelEn"))}</span>
          </span>
          <span class="chip-status">${statusHtml}</span>
        </button>
      `;
    }).join("");

    const countText = (ready && doneCount > 0)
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

  grid.innerHTML = cardsHtml || `<div class="list-empty list-empty-span">${escHtml(t("noMatchingApps"))}</div>`;
}

function renderRemovable() {
  const grid = document.getElementById("removableChipGrid");
  const mod = catalogIndex.modMap.get("09");
  if (!mod || !grid) return;
  const pkgs = visiblePackagesFor(mod);
  if (!pkgs.length) {
    grid.innerHTML = `<div class="list-empty list-empty-span">${escHtml(t("noRemovableApps"))}</div>`;
    return;
  }
  grid.innerHTML = pkgs.map(p => {
    const selected = Boolean(appState.pkgSelected[p.pkg]);
    return `
      <button type="button" class="app-chip tone-focus" data-selected="${selected}"
        data-tip="${escAttr(pkgNote(p))}"
        onclick="togglePackage('09', '${escAttr(p.pkg)}')">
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
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const qas = (ready && Array.isArray(d.quickApps)) ? d.quickApps : [];
  if (!qas.length) {
    box.innerHTML = `<div class="list-empty">${escHtml(t("auditQaOk"))}</div>`;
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
              ${qa.safeDefault === false ? `<span class="plain-meta">${t("qaKeptParcel")}</span>` : ""}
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
  if (!grid) return;
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const apks = ready && d.downloadApks ? d.downloadApks : { count: 0, sizeMb: 0 };
  const items = [
    { id: "quick", icon: "broom", title: t("cQuick"), meta: "", tip: t("cQuickTip"), on: appState.maintain },
    { id: "apks", icon: "trash", title: t("cApks"), meta: ready && apks.count > 0 ? `${apks.count} · ${apks.sizeMb} MB` : "", tip: t("cApksTip"), on: appState.cleanApks },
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
// VIEW 3: 提速与隐私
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
  if (!isDeviceReady()) {
    handleAiHandoff(plan);
    return;
  }
  openExecConfirm(plan);
}

function handleBoostOneClick() {
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const activeSet = new Set((ready && d.activeTweaks) || []);
  const allCore = BOOST_PACKS.flatMap(p => p.tweakIds);
  const pending = allCore.filter(id => !activeSet.has(id));
  const tweaksToRun = pending.length > 0 ? pending : allCore;
  runImmediatePlan(buildEmptyPlan({ preset: "balanced", tweaks: tweaksToRun }));
}

function runBoostPack(packId) {
  const pack = BOOST_PACKS.find(p => p.id === packId);
  if (!pack) return;
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const activeSet = new Set((ready && d.activeTweaks) || []);
  const pending = pack.tweakIds.filter(id => !activeSet.has(id));
  runImmediatePlan(buildEmptyPlan({ tweaks: pending.length > 0 ? pending : pack.tweakIds }));
}

function quickApplyDpi(mode) { runImmediatePlan(buildEmptyPlan({ dpi: mode })); }
function quickApplyDns(val) { runImmediatePlan(buildEmptyPlan({ dns: val })); }
function quickApplyGms() {
  const d = activeDevice();
  const curOn = Boolean(d && d.connected && d.gmsEnabled);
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
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const activeSet = new Set((ready && d.activeTweaks) || []);

  const allCore = BOOST_PACKS.flatMap(p => p.tweakIds);
  const pendingTotal = allCore.filter(id => !activeSet.has(id)).length;
  const hlEl = document.getElementById("boostHeroHeadline");
  if (hlEl) {
    hlEl.textContent = pendingTotal > 0 ? t("boostHeroFound", { n: pendingTotal }) : t("boostHeroDone");
  }

  const packEl = document.getElementById("boostPackList");
  if (packEl) {
    packEl.innerHTML = BOOST_PACKS.map(pack => {
      const pending = pack.tweakIds.filter(id => !activeSet.has(id)).length;
      const done = ready && pending === 0;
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

  const phys = (ready && d.physicalDpi) ? d.physicalDpi : 420;
  const curDpi = (ready && d.currentDpi) ? d.currentDpi : phys;
  const cDpi = calcRelativeDpi(phys, "compact");
  const lDpi = calcRelativeDpi(phys, "large");
  let curDpiMode = "default";
  if (curDpi <= cDpi + 10 && curDpi < phys) curDpiMode = "compact";
  else if (curDpi >= lDpi - 10 && curDpi > phys) curDpiMode = "large";

  const curSpec = ready ? (d.privateDnsSpecifier || "") : "";
  const curDns = curSpec.includes("adguard") ? "dns.adguard-dns.com" : (curSpec.includes("alidns") ? "dns.alidns.com" : "auto");
  const gmsOn = ready ? Boolean(d.gmsEnabled) : false;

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
  if (!grid) return;
  const d = activeDevice();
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
// VIEW 4: 应用管理
// =========================================================================
function setAppsSubTab(tab) {
  appState.appsSubTab = tab === "curated" ? "curated" : "installed";
  renderAppsView();
}

function installSingleApp(appId) {
  runImmediatePlan(buildEmptyPlan({ installApps: [appId] }));
}

function installAllRecommendedApps() {
  const d = activeDevice();
  const installed = (d && d.connected) ? (d.installedRecommended || []) : [];
  const ids = (appState.catalog.recommendedApps || []).filter(a => a.recommended && !installed.includes(a.pkg)).map(a => a.id);
  if (!ids.length) {
    showToast(t("installAllRecDone"));
    return;
  }
  runImmediatePlan(buildEmptyPlan({ installApps: ids }));
}

function renderAppsView() {
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const tpCount = ready ? (d.thirdPartyApps || []).length : 0;
  const curatedList = appState.catalog.recommendedApps || [];
  const installedRec = ready ? (d.installedRecommended || []) : [];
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
  if (!grid) return;
  const d = activeDevice();
  const installed = (d && d.connected) ? (d.installedRecommended || []) : [];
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
          : `<button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="installSingleApp('${escAttr(app.id)}')">${t("installOne")}</button>`
        }
      </div>
    `;
  }).join("");
}

function renderThirdPartyApps() {
  const box = document.getElementById("thirdPartyList");
  if (!box) return;
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  if (!ready) {
    box.innerHTML = `<div class="list-empty">${escHtml(t("tpEmpty"))}</div>`;
    return;
  }
  const q = appState.tpSearch;
  const list = (d.thirdPartyApps || []).filter(a => !q || a.name.toLowerCase().includes(q) || a.pkg.toLowerCase().includes(q));
  if (!list.length) {
    box.innerHTML = `<div class="list-empty">${escHtml(t("noMatchingTpApps"))}</div>`;
    return;
  }
  const visible = list.slice(0, appState.tpLimit);
  const rem = list.length - visible.length;
  box.innerHTML = visible.map(a => `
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
        <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="runThirdPartyAction('${escAttr(a.pkg)}','force-stop','${escAttr(a.name)}')">${t("tpStop")}</button>
        <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="runThirdPartyAction('${escAttr(a.pkg)}','clear-cache','${escAttr(a.name)}')">${t("tpCache")}</button>
        <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="runThirdPartyAction('${escAttr(a.pkg)}','backup-apk','${escAttr(a.name)}')">${t("tpBackup")}</button>
        <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" ${a.protected ? "disabled" : ""} onclick="confirmThirdPartyUninstall('${escAttr(a.pkg)}','${escAttr(a.name)}')">${t("tpUninstall")}</button>
      </div>
    </div>
  `).join("") + (rem > 0 ? `<div class="tp-more-wrap"><button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="showMoreThirdParty()">${escHtml(t("tpShowMore", { n: rem }))}</button></div>` : "");
}

// =========================================================================
// VIEW 5: 工具与恢复 + Snapshots + Redline Shield Inspector
// =========================================================================
function renderSnapshots() {
  const box = document.getElementById("snapshotTimeline");
  if (!box) return;
  const d = activeDevice();
  const snaps = (d && Array.isArray(d.snapshots)) ? d.snapshots : [];
  if (!snaps.length) {
    box.innerHTML = `<div class="list-empty">${escHtml(t("snapEmpty"))}</div>`;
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
        ${s.canRollback ? `<button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="inspectSnapshot('${escAttr(s.file)}')">${t("snapInspect")}</button>` : ""}
        ${s.canRollback ? `<button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="confirmRollback('${escAttr(s.file)}')">${t("snapRollback")}</button>` : ""}
      </div>
    </div>
  `).join("");
}

function renderTools() {
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const total = (appState.catalog.redline || []).length + (ready ? (d.dynamicGuards || []).length + (d.cellularGuards || []).length : 0);
  const hlEl = document.getElementById("toolsHeroHeadline");
  if (hlEl) hlEl.textContent = t("toolsHeroTitle", { n: total });

  const redBtn = document.getElementById("toolsRedlineBtn");
  if (redBtn) redBtn.innerHTML = `${iconSvg("shield-check", "svg-ico svg-ico-sm")} ${t("tRedlineBtn", { n: total })}`;

  const grid = document.getElementById("toolsGrid");
  if (!grid) return;
  const wifiIp = (ready && d.wifiIp) ? d.wifiIp : "";
  const tools = [
    { id: "reapply", icon: "refresh", title: t("tReapply"), meta: "", tip: t("tReapplyTip"), btn: t("tReapplyBtn"), fn: `runToolDirect('reapply')` },
    { id: "wireless", icon: "wifi", title: t("tWireless"), meta: wifiIp, tip: t("tWirelessTip"), btn: t("tWirelessBtn"), fn: `runToolDirect('wireless')` },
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

function openRedlineModal(initialQuery = "") {
  appState.redlineQuery = initialQuery || "";
  appState.redlineGroup = "all";
  const inp = document.getElementById("redlineSearchInput");
  if (inp) inp.value = appState.redlineQuery;
  renderRedlineModal();
  openModal("redlineBackdrop");
  if (inp) setTimeout(() => inp.focus(), 40);
}

function setRedlineQuery(v) {
  appState.redlineQuery = (v || "").trim().toLowerCase();
  renderRedlineModal();
}

function setRedlineGroup(v) {
  appState.redlineGroup = v || "all";
  renderRedlineModal();
}

function renderRedlineModal() {
  if (!appState.catalog) return;
  const d = activeDevice();
  const ready = Boolean(d && d.connected);
  const staticList = (appState.catalog.redline || []).map(r => ({
    pkg: r.pkg,
    group: pick(r, "group", "groupEn") || r.group || "Core",
    note: r.note || ""
  }));
  const dynamicList = [];
  if (ready) {
    for (const pkg of d.dynamicGuards || []) dynamicList.push({ pkg, group: t("redlineDynamicGroup"), note: t("lockedRole") });
    for (const pkg of d.cellularGuards || []) dynamicList.push({ pkg, group: t("redlineDynamicGroup"), note: t("lockedCellular") });
  }
  const all = [...dynamicList, ...staticList];
  document.getElementById("redlineTitle").textContent = t("redlineTitle", { n: all.length });
  document.getElementById("redlineDesc").textContent = t("redlineDesc");

  const groups = Array.from(new Set(all.map(x => x.group)));
  const sel = document.getElementById("redlineGroupSelect");
  if (sel) {
    sel.innerHTML = `<option value="all">${escHtml(t("redlineAllGroups"))}</option>` +
      groups.map(g => `<option value="${escAttr(g)}" ${appState.redlineGroup === g ? "selected" : ""}>${escHtml(g)}</option>`).join("");
  }

  const q = appState.redlineQuery;
  const filtered = all.filter(item => {
    if (appState.redlineGroup !== "all" && item.group !== appState.redlineGroup) return false;
    if (q && !`${item.pkg} ${item.group} ${item.note}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const box = document.getElementById("redlineList");
  if (!filtered.length) {
    box.innerHTML = `<div class="list-empty">${escHtml(t("redlineEmpty"))}</div>`;
    return;
  }
  const grouped = new Map();
  for (const it of filtered) {
    if (!grouped.has(it.group)) grouped.set(it.group, []);
    grouped.get(it.group).push(it);
  }
  let html = "";
  for (const [grp, rows] of grouped.entries()) {
    html += `<div class="redline-group-head"><span>${escHtml(grp)}</span><span class="tone-tabular">${rows.length}</span></div>`;
    for (const row of rows) {
      html += `<div class="redline-row"><span class="redline-pkg tone-mono">${escHtml(row.pkg)}</span>${row.note ? `<span class="redline-note">${escHtml(row.note)}</span>` : ""}</div>`;
    }
  }
  box.innerHTML = html;
}

// =========================================================================
// Plan Construction & Visual Dry-Run Diff Preview
// =========================================================================
function buildCurrentPlan() {
  const packageOps = [];
  let estRam = 0;
  for (const mod of appState.catalog.modules || []) {
    const act = appState.moduleActions[mod.id] || "skip";
    if (act === "skip") continue;
    const avail = visiblePackagesFor(mod);
    const chosen = avail.filter(p => appState.pkgSelected[p.pkg] && !lockedReasonFor(p.pkg) && (mod.id === "09" || !isPkgAlreadyCleaned(p.pkg)));
    if (chosen.length > 0 && act !== "restore") {
      let modEst = 0;
      for (const p of chosen) modEst += pkgEstRamMb(p, mod);
      estRam += modEst || Math.round(mod.estRamMb * (chosen.length / Math.max(1, avail.length)));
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
  return (plan.packageOps || []).length + (plan.tweaks || []).length + (plan.installApps || []).length
    + (plan.maintain ? 1 : 0) + (plan.cleanApks ? 1 : 0) + (plan.quickAppMode ? 1 : 0)
    + (plan.dpi ? 1 : 0) + (plan.gms ? 1 : 0) + (plan.dns ? 1 : 0);
}

function buildScopedPlan(scope) {
  const full = buildCurrentPlan();
  if (scope === "clean") return { ...full, tweaks: [], dpi: "", gms: "", dns: "", installApps: [] };
  if (scope === "boost") return { ...full, packageOps: [], estRamMb: 0, maintain: false, maintainDexopt: false, cleanApks: false, quickAppMode: "", installApps: [] };
  if (scope === "apps") return { ...full, packageOps: [], estRamMb: 0, tweaks: [], maintain: false, maintainDexopt: false, cleanApks: false, quickAppMode: "", dpi: "", gms: "", dns: "" };
  return full;
}

function renderModuleBars() {
  const health = computeHealthScore();
  const setCount = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt || "";
  };
  setCount("navBadgeOverview", String(health.score));
  setCount("navBadgeClean", health.pendingBloat > 0 ? String(health.pendingBloat) : "");
  setCount("navBadgeBoost", health.pendingTweaks > 0 ? String(health.pendingTweaks) : "");
  setCount("navBadgeApps", health.tpCount > 0 ? String(health.tpCount) : "");
  const d = activeDevice();
  const snapsCnt = (d && Array.isArray(d.snapshots)) ? d.snapshots.length : 0;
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

function buildClientDryRunPreview(plan) {
  const d = activeDevice();
  const disSet = new Set((d && d.disabledPackages) || []);
  const opMap = (d && d.protectedAppops) || {};
  const runMap = (d && d.runningMb) || {};
  const activeTw = new Set((d && d.activeTweaks) || []);
  const packageDiffs = [];
  const blockedRedline = [];
  let estRamMb = 0;
  let willRunCount = 0;
  let skippedCount = 0;

  for (const op of plan.packageOps || []) {
    const entry = catalogIndex.pkgMap.get(op.pkg);
    const label = entry ? pick(entry.pkgObj, "label", "labelEn") : op.pkg;
    const lock = lockedReasonFor(op.pkg);
    if (lock && op.action !== "restore") {
      blockedRedline.push({ pkg: op.pkg, reason: lock });
      packageDiffs.push({ pkg: op.pkg, label, action: op.action, status: "blocked", reason: lock, runningMb: 0 });
      continue;
    }
    const already = op.action !== "restore" && op.action !== "uninstall" && (disSet.has(op.pkg) || String(opMap[op.pkg] || "").includes("ignore"));
    const mb = runMap[op.pkg] || (entry ? pkgEstRamMb(entry.pkgObj, entry.mod) : 0);
    if (already) {
      skippedCount += 1;
      packageDiffs.push({ pkg: op.pkg, label, action: op.action, status: "already-done", runningMb: 0 });
    } else {
      willRunCount += 1;
      estRamMb += mb;
      packageDiffs.push({ pkg: op.pkg, label, action: op.action, status: "will-run", runningMb: mb });
    }
  }

  const settingDiffs = [];
  for (const twId of plan.tweaks || []) {
    const tw = catalogIndex.tweakMap.get(twId);
    const already = activeTw.has(twId);
    if (already) skippedCount += 1;
    else willRunCount += 1;
    settingDiffs.push({
      tweakId: twId,
      label: tw ? pick(tw, "title", "titleEn") : twId,
      changed: !already
    });
  }

  const quickAppDiffs = [];
  if (plan.quickAppMode && d && Array.isArray(d.quickApps)) {
    for (const qa of d.quickApps) {
      if (plan.quickAppMode === "safe" && qa.safeDefault === false) continue;
      if (!qa.suspended && !qa.disabled) {
        willRunCount += 1;
        estRamMb += qa.runningMb || 40;
        quickAppDiffs.push({ pkg: qa.pkg, label: pick(qa, "name", "nameEn"), action: "suspend", runningMb: qa.runningMb || 0 });
      }
    }
  }

  const miscDiffs = [];
  if (plan.dpi) { willRunCount += 1; miscDiffs.push({ kind: "dpi", label: `${t("hDpi")}: ${plan.dpi}` }); }
  if (plan.gms) { willRunCount += 1; miscDiffs.push({ kind: "gms", label: `${t("hGms")}: ${plan.gms === "on" ? t("stateOn") : t("stateOff")}` }); }
  if (plan.dns) { willRunCount += 1; miscDiffs.push({ kind: "dns", label: `${t("hDns")}: ${plan.dns}` }); }
  if (plan.maintain) { willRunCount += 1; miscDiffs.push({ kind: "maintain", label: t("cQuick") + (plan.maintainDexopt ? ` + ${t("cDexopt")}` : "") }); }
  if (plan.cleanApks) { willRunCount += 1; miscDiffs.push({ kind: "cleanApks", label: t("cApks") }); }
  for (const appId of plan.installApps || []) {
    const a = catalogIndex.appMap.get(appId);
    willRunCount += 1;
    miscDiffs.push({ kind: "install", label: `${t("installOne")}: ${a ? pick(a, "name", "nameEn") : appId}` });
  }
  if (plan.toolAction) {
    const toolLabels = {
      reapply: t("tReapply"),
      "restore-all": t("tRestore"),
      wireless: t("tWireless"),
      "quickapp-off": `${t("hQuickApp")} · ${t("qaSafeBtn")}`,
      "quickapp-off-all": `${t("hQuickApp")} · ${t("qaAllBtn")}`,
      "quickapp-on": `${t("hQuickApp")} · ${t("qaRestoreBtn")}`
    };
    willRunCount += 1;
    miscDiffs.push({ kind: "tool", label: toolLabels[plan.toolAction] || plan.toolAction });
  }

  return {
    ok: true,
    summary: {
      willRunCount,
      skippedCount,
      blockedCount: blockedRedline.length,
      totalSteps: willRunCount,
      estRamMb
    },
    packageDiffs,
    quickAppDiffs,
    settingDiffs,
    miscDiffs,
    blockedRedline,
    commandsPreview: generateShellCommands(plan)
  };
}

function actionLabel(act) {
  const map = {
    freeze: "dryRunActFreeze",
    limit: "dryRunActLimit",
    auto: "dryRunActAuto",
    suspend: "dryRunActSuspend",
    uninstall: "dryRunActUninstall",
    restore: "dryRunActRestore"
  };
  return t(map[act] || "dryRunActAuto");
}

function renderDryRunPreviewHtml(preview) {
  const s = preview.summary || {};
  const willRun = s.willRunCount != null ? s.willRunCount : (preview.totalSteps || 0);
  const estRam = s.estRamMb != null ? s.estRamMb : (preview.estimatedRamMb || 0);
  const skipped = s.skippedCount || 0;
  const blocked = s.blockedCount != null ? s.blockedCount : (preview.blockedRedline || []).length;

  const rows = [];
  for (const p of preview.packageDiffs || []) {
    const entry = catalogIndex.pkgMap.get(p.pkg);
    const lbl = p.label || (entry ? pick(entry.pkgObj, "label", "labelEn") : p.pkg);
    const isBlocked = p.status === "blocked" || p.status === "blocked-redline";
    const isAlready = p.status === "already-done" || p.status === "skipped";
    const kind = isBlocked ? "blocked" : (isAlready ? "already" : p.action);
    const actTxt = isBlocked ? t("dryRunStatusBlocked") : (isAlready ? t("dryRunStatusAlready") : actionLabel(p.action));
    rows.push(`
      <div class="dryrun-row">
        <div class="dryrun-row-main">
          <span class="dryrun-row-title">${escHtml(lbl)}</span>
          <span class="dryrun-row-sub tone-mono">${escHtml(p.pkg)}</span>
        </div>
        <div class="dryrun-row-right">
          ${p.runningMb > 0 ? `<span class="plain-meta tone-tabular">~${p.runningMb}M</span>` : ""}
          <span class="dryrun-action" data-kind="${escAttr(kind)}">${escHtml(actTxt)}</span>
        </div>
      </div>
    `);
  }
  for (const qa of preview.quickAppDiffs || []) {
    rows.push(`
      <div class="dryrun-row">
        <div class="dryrun-row-main">
          <span class="dryrun-row-title">${escHtml(qa.label || qa.name || qa.pkg)}</span>
          <span class="dryrun-row-sub tone-mono">${escHtml(qa.pkg)}</span>
        </div>
        <div class="dryrun-row-right">
          <span class="dryrun-action" data-kind="suspend">${escHtml(t("dryRunActQuickApp"))}</span>
        </div>
      </div>
    `);
  }
  const seenTw = new Set();
  for (const st of preview.settingDiffs || []) {
    const key = st.tweakId || `${st.ns}.${st.key}`;
    if (seenTw.has(key)) continue;
    seenTw.add(key);
    const tw = st.tweakId ? catalogIndex.tweakMap.get(st.tweakId) : null;
    const lbl = st.label || (tw ? pick(tw, "title", "titleEn") : key);
    rows.push(`
      <div class="dryrun-row">
        <div class="dryrun-row-main">
          <span class="dryrun-row-title">${escHtml(lbl)}</span>
          ${st.key ? `<span class="dryrun-row-sub tone-mono">${escHtml(`${st.ns || "global"} ${st.key} → ${st.target}`)}</span>` : ""}
        </div>
        <div class="dryrun-row-right">
          <span class="dryrun-action" data-kind="${st.changed === false ? "already" : "tweak"}">${escHtml(st.changed === false ? t("dryRunStatusAlready") : t("dryRunActTweak"))}</span>
        </div>
      </div>
    `);
  }
  for (const m of preview.miscDiffs || []) {
    const lbl = typeof m === "string" ? m : (m.label || m.detail || m.kind || "");
    rows.push(`
      <div class="dryrun-row">
        <div class="dryrun-row-main">
          <span class="dryrun-row-title">${escHtml(lbl)}</span>
        </div>
        <div class="dryrun-row-right">
          <span class="dryrun-action">${escHtml(m.kind === "install" ? t("dryRunActInstall") : (m.kind === "tool" ? t("dryRunActTool") : t("dryRunActMaintain")))}</span>
        </div>
      </div>
    `);
  }

  const cmdPreview = Array.isArray(preview.commandsPreview)
    ? preview.commandsPreview.join("\n")
    : (preview.commandsPreview || "");

  return `
    <div class="dryrun-kpis">
      <div class="dryrun-kpi">
        <span class="dryrun-kpi-val tone-tabular">${willRun}</span>
        <span class="dryrun-kpi-lbl">${escHtml(t("dryRunWillRun"))}</span>
      </div>
      <div class="dryrun-kpi">
        <span class="dryrun-kpi-val tone-tabular" data-tone="ok">${escHtml(formatRamEst(estRam))}</span>
        <span class="dryrun-kpi-lbl">${escHtml(t("dryRunEstRam"))}</span>
      </div>
      <div class="dryrun-kpi">
        <span class="dryrun-kpi-val tone-tabular">${skipped}</span>
        <span class="dryrun-kpi-lbl">${escHtml(t("dryRunSkipped"))}</span>
      </div>
      <div class="dryrun-kpi">
        <span class="dryrun-kpi-val tone-tabular" data-tone="${blocked > 0 ? "warning" : ""}">${blocked}</span>
        <span class="dryrun-kpi-lbl">${escHtml(t("dryRunBlocked"))}</span>
      </div>
    </div>
    ${blocked > 0 ? `<div class="dryrun-redline-note">${escHtml(t("dryRunRedlineWarn", { n: blocked }))}</div>` : ""}
    <div class="dryrun-list tone-scrollbar">
      ${rows.length ? rows.join("") : `<div class="list-empty">${escHtml(t("dryRunEmpty"))}</div>`}
    </div>
    ${cmdPreview ? `
      <details class="dryrun-cmd-details">
        <summary>${escHtml(t("dryRunCmdToggle"))}</summary>
        <pre class="dialog-code tone-mono tone-scrollbar">${escHtml(cmdPreview)}</pre>
      </details>
    ` : ""}
  `;
}

// =========================================================================
// Modals, Focus Trap & Global Keyboard Shortcuts (⌘K / / / 1-5 / Esc)
// =========================================================================
const modalReturnFocus = new Map();
const MODAL_IDS = ["confirmBackdrop", "cmdBackdrop", "redlineBackdrop", "guideBackdrop", "modalBackdrop", "execBackdrop"];

function getOpenModalId() {
  for (const id of MODAL_IDS) {
    const el = document.getElementById(id);
    if (el && el.getAttribute("data-state") === "open") return id;
  }
  return "";
}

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
  if (ev.isComposing) return;
  const openId = getOpenModalId();

  // Focus trap inside open modal
  if (ev.key === "Tab" && openId) {
    const bd = document.getElementById(openId);
    const focusables = Array.from(bd.querySelectorAll('button:not([disabled]):not(.hidden), input:not([disabled]), select:not([disabled]), [tabindex="0"], summary, a[href]'))
      .filter(el => el.offsetParent !== null);
    if (focusables.length > 0) {
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
    return;
  }

  // ⌘K / Ctrl+K -> Global Command & Package Palette
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
    ev.preventDefault();
    if (openId === "cmdBackdrop") closeModal("cmdBackdrop");
    else if (!openId) openCmdPalette();
    return;
  }

  if (ev.key === "Escape") {
    if (openId) {
      if (openId === "execBackdrop" && execRunning) return;
      closeModal(openId);
      return;
    }
    if (document.activeElement && document.activeElement.tagName === "INPUT") {
      if (document.activeElement.value) {
        document.activeElement.value = "";
        document.activeElement.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        document.activeElement.blur();
      }
      return;
    }
    if (appState.activityDrawerOpen) {
      toggleActivityDrawer(false);
    }
    return;
  }

  // Command palette arrow / Enter handling
  if (openId === "cmdBackdrop") {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      moveCmdSelection(1);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      moveCmdSelection(-1);
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      runActiveCmdItem();
    }
    return;
  }

  // Ignore shortcuts when typing or modal open
  if (openId) return;
  const tag = (document.activeElement && document.activeElement.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (document.activeElement && document.activeElement.isContentEditable)) {
    return;
  }

  if (ev.key === "/") {
    ev.preventDefault();
    openCmdPalette();
    return;
  }

  const numViews = { "1": "overview", "2": "clean", "3": "boost", "4": "apps", "5": "tools" };
  if (!ev.metaKey && !ev.ctrlKey && !ev.altKey && numViews[ev.key]) {
    switchView(numViews[ev.key]);
  }
});

// =========================================================================
// Global Search & Command Palette (⌘K / /)
// =========================================================================
function openCmdPalette() {
  appState.cmdQuery = "";
  appState.cmdTab = "all";
  appState.cmdActiveIdx = 0;
  const inp = document.getElementById("cmdSearchInput");
  if (inp) inp.value = "";
  renderCmdPalette();
  openModal("cmdBackdrop");
  if (inp) setTimeout(() => inp.focus(), 30);
}

function setCmdQuery(v) {
  appState.cmdQuery = (v || "").trim().toLowerCase();
  appState.cmdActiveIdx = 0;
  renderCmdPalette();
}

function setCmdTab(tab) {
  appState.cmdTab = tab;
  appState.cmdActiveIdx = 0;
  renderCmdPalette();
}

function buildCmdItems() {
  const items = [];
  if (!appState.catalog) return items;
  const q = appState.cmdQuery;

  // Quick actions + demo device switches
  const actions = [
    { id: "act-scan", icon: "radar", title: t("cmdActScan"), sub: t("modOverview"), right: "1", run: () => { switchView("overview"); runSmartScan(); } },
    { id: "act-opt", icon: "zap", title: t("cmdActOptimize"), sub: t("execConfirmTitle"), right: "", run: () => handleSmartPrimaryAction() },
    { id: "act-redline", icon: "shield-check", title: t("cmdActRedline"), sub: `${(appState.catalog.redline || []).length} guards`, right: "", run: () => openRedlineModal() },
    { id: "act-theme", icon: "sparkles", title: t("cmdActTheme"), sub: `${t("light")} / ${t("dark")}`, right: "", run: () => toggleTheme() },
    { id: "act-lang", icon: "globe", title: t("cmdActLang"), sub: "EN / 中文", right: "", run: () => toggleLang() },
    { id: "act-guide", icon: "link", title: t("cmdActGuide"), sub: "ADB / USB", right: "", run: () => openGuideModal() },
    { id: "act-log", icon: "activity", title: t("cmdActLog"), sub: t("activityDrawerTitle"), right: "", run: () => toggleActivityDrawer() }
  ];
  if (isDemoMode()) {
    actions.push({ id: "act-reset", icon: "rotate-ccw", title: t("cmdActResetDemo"), sub: t("demoBadge"), right: "", run: () => resetDemoState() });
    for (const id of appState.demoDevicesOrder) {
      const dd = appState.demoDevicesMap[id];
      const name = (dd && pick(dd, "demoLabel", "demoLabelEn")) || (dd && dd.props && dd.props.market_name) || id;
      actions.push({
        id: `demo-${id}`,
        icon: dd && dd.formFactor === "tv" ? "tv" : "smartphone",
        title: `${t("demoDeviceLabel")}: ${name}`,
        sub: (dd && dd.osDisplay) || "Android",
        right: t("demoBadge"),
        run: () => switchDemoDevice(id)
      });
    }
  }
  for (const a of actions) {
    if (!q || `${a.title} ${a.sub}`.toLowerCase().includes(q)) {
      items.push({ cat: "action", ...a });
    }
  }

  // Packages across ALL 17 modules
  for (const mod of appState.catalog.modules || []) {
    const brandLbl = moduleVendorLabel(mod);
    for (const p of mod.packages || []) {
      const title = pick(p, "label", "labelEn");
      const hay = `${title} ${p.label} ${p.labelEn || ""} ${p.pkg} ${p.note || ""} ${p.noteEn || ""} ${brandLbl}`.toLowerCase();
      if (q && !hay.includes(q)) continue;
      items.push({
        cat: "pkg",
        icon: mod.icon,
        title,
        sub: `${p.pkg} · ${brandLbl}`,
        right: p.caution ? t("cautionTag") : mod.tier,
        run: () => locatePackageInUi(mod.id, p.pkg, mod.vendorScope || "oplus")
      });
    }
  }

  // Tweaks
  for (const tw of appState.catalog.tweaks || []) {
    const title = pick(tw, "title", "titleEn");
    const tip = pick(tw, "tip", "tipEn");
    if (q && !`${title} ${tip} ${tw.id}`.toLowerCase().includes(q)) continue;
    items.push({
      cat: "tweak",
      icon: tw.icon,
      title,
      sub: tip,
      right: t("modBoost"),
      run: () => {
        appState.boostAdvOpen = true;
        switchView("boost", "boostAdvDrawer");
        renderBoostView();
      }
    });
  }

  // Redlines
  for (const r of appState.catalog.redline || []) {
    const grp = pick(r, "group", "groupEn") || r.group || "";
    if (q && !`${r.pkg} ${grp} ${r.note || ""}`.toLowerCase().includes(q)) continue;
    items.push({
      cat: "redline",
      icon: "lock",
      title: r.pkg,
      sub: grp,
      right: t("dryRunStatusBlocked"),
      run: () => openRedlineModal(r.pkg)
    });
  }

  return items;
}

function locatePackageInUi(modId, pkg, scope) {
  switchView("clean");
  if (modId === "09") {
    appState.cleanOpenDrawer = "removable";
    renderCleanView();
    return;
  }
  appState.cleanOpenDrawer = "system";
  appState.pkgBrand = isDemoMode() ? scope : "all";
  appState.pkgRisk = "all";
  appState.pkgFilter = "all";
  appState.pkgSearch = pkg.toLowerCase();
  appState.expandedMods[modId] = true;
  const inp = document.getElementById("pkgSearchInput");
  if (inp) inp.value = pkg;
  renderPkgFilterSelects();
  renderPkgFilters();
  renderCleanView();
  setTimeout(() => {
    const el = document.getElementById("cleanDrawerSystem");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 50);
}

function renderCmdPalette() {
  const all = buildCmdItems();
  const counts = {
    pkg: all.filter(x => x.cat === "pkg").length,
    redline: all.filter(x => x.cat === "redline").length,
    tweak: all.filter(x => x.cat === "tweak").length,
    action: all.filter(x => x.cat === "action").length
  };
  const tabs = [
    ["all", t("cmdTabAll")],
    ["pkg", t("cmdTabPkg", { n: counts.pkg })],
    ["redline", t("cmdTabRedline", { n: counts.redline })],
    ["tweak", t("cmdTabTweak", { n: counts.tweak })],
    ["action", t("cmdTabAction")]
  ];
  const tabsEl = document.getElementById("cmdTabs");
  if (tabsEl) {
    tabsEl.innerHTML = tabs.map(([id, lbl]) =>
      `<button type="button" class="cmd-tab" role="tab" aria-selected="${appState.cmdTab === id}" data-active="${appState.cmdTab === id}" onclick="setCmdTab('${id}')">${escHtml(lbl)}</button>`
    ).join("");
  }

  let visible = appState.cmdTab === "all" ? all : all.filter(x => x.cat === appState.cmdTab);
  // Keep initial empty-query list snappy & balanced
  if (!appState.cmdQuery && appState.cmdTab === "all") {
    visible = [
      ...all.filter(x => x.cat === "action").slice(0, 8),
      ...all.filter(x => x.cat === "pkg").slice(0, 12),
      ...all.filter(x => x.cat === "tweak").slice(0, 5),
      ...all.filter(x => x.cat === "redline").slice(0, 5)
    ];
  } else {
    visible = visible.slice(0, 48);
  }
  appState.cmdVisibleItems = visible;
  if (appState.cmdActiveIdx >= visible.length) appState.cmdActiveIdx = 0;

  const listEl = document.getElementById("cmdResults");
  if (!visible.length) {
    listEl.innerHTML = `<div class="list-empty">${escHtml(t("cmdEmpty"))}</div>`;
    return;
  }
  listEl.innerHTML = visible.map((it, idx) => `
    <button type="button" class="cmd-item" role="option" aria-selected="${idx === appState.cmdActiveIdx}" data-active="${idx === appState.cmdActiveIdx}" data-cmd-idx="${idx}" onclick="runCmdItem(${idx})">
      <span class="cmd-item-left">
        ${iconSvg(it.icon, "svg-ico svg-ico-sm")}
        <span class="cmd-item-text">
          <span class="cmd-item-title">${escHtml(it.title)}</span>
          <span class="cmd-item-sub">${escHtml(it.sub)}</span>
        </span>
      </span>
      ${it.right ? `<span class="cmd-item-right">${escHtml(it.right)}</span>` : ""}
    </button>
  `).join("");
}

function moveCmdSelection(delta) {
  const n = appState.cmdVisibleItems.length;
  if (!n) return;
  appState.cmdActiveIdx = (appState.cmdActiveIdx + delta + n) % n;
  const rows = document.querySelectorAll("#cmdResults .cmd-item");
  rows.forEach((el, idx) => {
    const act = idx === appState.cmdActiveIdx;
    el.setAttribute("data-active", String(act));
    el.setAttribute("aria-selected", String(act));
    if (act) el.scrollIntoView({ block: "nearest" });
  });
}

function runCmdItem(idx) {
  const it = appState.cmdVisibleItems[idx];
  if (!it) return;
  closeModal("cmdBackdrop");
  if (typeof it.run === "function") it.run();
}

function runActiveCmdItem() {
  runCmdItem(appState.cmdActiveIdx);
}

// =========================================================================
// Export Modal, AI Handoff, Dry-Run Execution & Persistent Activity Drawer
// =========================================================================
function openExportModal(kind, customPlan = null) {
  const plan = customPlan || buildCurrentPlan();
  document.getElementById("modalTitle").textContent = kind === "commands" ? t("dockCmd") : t("dockAi");
  document.getElementById("modalDesc").textContent = kind === "commands" ? t("cliModalDesc") : t("aiModalDesc");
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
    document.getElementById("modalTitle").textContent = customTitle || t("aiSavedTitle");
    document.getElementById("modalDesc").textContent = t("aiSavedDesc");
    document.getElementById("modalCode").textContent = generateAiPrompt(plan);
    openModal("modalBackdrop");
  } catch (_) {
    showToast(t("planSaveFailToast"));
  }
}

let execRunning = false;
let execCancelled = false;
let activeJobId = "";
let execTimerInterval = null;
let execStartedAt = 0;
let pendingExecPlan = null;

function handleScopedRun(scope) {
  const plan = buildScopedPlan(scope);
  if (countPlanItems(plan) === 0) {
    showToast(t("noSelectToast"));
    return;
  }
  if (!isDeviceReady()) {
    handleAiHandoff(plan);
    return;
  }
  openExecConfirm(plan);
}

async function openExecConfirm(plan) {
  pendingExecPlan = plan;
  const demo = isDemoMode();
  document.getElementById("execTitle").textContent = demo ? t("execDemoConfirmTitle") : t("execConfirmTitle");
  document.getElementById("execDesc").textContent = demo ? t("execDemoConfirmDesc") : t("execConfirmDesc");
  document.getElementById("execProgressWrap").classList.add("hidden");
  document.getElementById("execScorecardWrap").classList.add("hidden");
  document.getElementById("execLogBox").classList.add("hidden");
  const prevWrap = document.getElementById("execPreviewWrap");
  prevWrap.classList.remove("hidden");
  setExecClosable(true);

  const clientPreview = buildClientDryRunPreview(plan);
  prevWrap.innerHTML = renderDryRunPreviewHtml(clientPreview);

  document.getElementById("execFooter").innerHTML = `
    <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="closeModal('execBackdrop')">${t("cancel")}</button>
    <button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="startExecutionFromConfirm()">${demo ? t("startDemoRun") : t("startRun")}</button>
  `;
  openModal("execBackdrop");

  // Enhance with authoritative live server dry-run diff when connected locally
  if (isLiveConnected()) {
    try {
      const res = await fetch("/api/preview", {
        method: "POST",
        headers: apiHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ...plan, serial: appState.activeSerial || "" })
      });
      if (res.ok) {
        const srv = await res.json();
        if (srv && srv.ok && pendingExecPlan === plan && !execRunning) {
          prevWrap.innerHTML = renderDryRunPreviewHtml(srv);
        }
      }
    } catch (_) {}
  }
}

function startExecutionFromConfirm() {
  if (!pendingExecPlan) return;
  if (isDemoMode()) runSimulatedExecution(pendingExecPlan);
  else startLiveExecution("/api/execute", pendingExecPlan);
}

function setExecProgress(pct, phaseKey = "", stepCur = 0, stepTot = 0) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const fill = document.getElementById("execProgressFill");
  const track = document.getElementById("execProgressTrack");
  if (fill) fill.style.width = `${clamped}%`;
  if (track) track.setAttribute("aria-valuenow", String(clamped));
  const phEl = document.getElementById("execPhaseLabel");
  if (phEl && phaseKey) phEl.textContent = t(phaseKey);
  const stEl = document.getElementById("execStepMeta");
  if (stEl) {
    const sec = execStartedAt ? `${((Date.now() - execStartedAt) / 1000).toFixed(1)}s` : "";
    const stepTxt = stepTot > 0 ? t("stepCounter", { cur: stepCur, tot: stepTot }) : `${clamped}%`;
    stEl.textContent = sec ? `${stepTxt} · ${sec}` : stepTxt;
  }
}

function setExecClosable(closable) {
  const btn = document.getElementById("execCloseBtn");
  if (!btn) return;
  btn.disabled = !closable;
  btn.classList.toggle("hidden", !closable);
}

function appendExecLog(line, level = "info") {
  const box = document.getElementById("execLogBox");
  const lvl = level || (/\[ERROR\]|FAIL/i.test(line) ? "error" : (/\[WARN\]|SKIP/i.test(line) ? "warn" : (/\[OK\]|DONE|PASS/i.test(line) ? "ok" : "info")));
  const span = document.createElement("span");
  span.className = "exec-log-line";
  span.setAttribute("data-level", lvl);
  span.textContent = line;
  if (box) {
    box.appendChild(span);
    box.scrollTop = box.scrollHeight;
  }
  appState.activityLogs.push({ line, level: lvl });
  if (appState.activityLogs.length > 300) appState.activityLogs.shift();
}

function startExecTimer() {
  stopExecTimer();
  execStartedAt = Date.now();
  execTimerInterval = setInterval(() => {
    const stEl = document.getElementById("execStepMeta");
    if (stEl && execRunning && execStartedAt) {
      const base = stEl.textContent.split(" · ")[0] || "";
      stEl.textContent = `${base} · ${((Date.now() - execStartedAt) / 1000).toFixed(1)}s`;
    }
  }, 200);
}

function stopExecTimer() {
  if (execTimerInterval) {
    clearInterval(execTimerInterval);
    execTimerInterval = null;
  }
}

async function requestCancelExecution() {
  execCancelled = true;
  const btn = document.getElementById("execCancelBtn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = t("cancellingRun");
  }
  if (activeJobId && isLiveConnected()) {
    try {
      await fetch(`/api/jobs/${activeJobId}/cancel`, {
        method: "POST",
        headers: apiHeaders({ "Content-Type": "application/json" }),
        body: "{}"
      });
    } catch (_) {}
  }
  showToast(t("execCancelToast"));
}

async function startLiveExecution(endpoint = "/api/execute", bodyPayload = null) {
  const payload = { ...(bodyPayload || pendingExecPlan), serial: appState.activeSerial || "" };
  if (!payload) return;
  execRunning = true;
  execCancelled = false;
  activeJobId = "";
  setExecClosable(false);
  document.getElementById("execTitle").textContent = t("execRunningTitle");
  document.getElementById("execDesc").textContent = t("execRunningDesc");
  document.getElementById("execPreviewWrap").classList.add("hidden");
  document.getElementById("execProgressWrap").classList.remove("hidden");
  document.getElementById("execScorecardWrap").classList.add("hidden");
  const logBox = document.getElementById("execLogBox");
  logBox.classList.remove("hidden");
  logBox.innerHTML = "";
  startExecTimer();
  setExecProgress(6, endpoint.includes("rollback") ? "phaseRollback" : "phaseSnapshot", 0, 0);

  const canCancel = appState.capabilities.has("cancel");
  document.getElementById("execFooter").innerHTML = canCancel
    ? `<button id="execCancelBtn" type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="requestCancelExecution()">${iconSvg("stop-circle", "svg-ico svg-ico-xs")} ${t("cancelRun")}</button>`
    : "";
  openModal("execBackdrop");

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.status === 409 && data.activeJobId) {
      showToast(t("execConflictToast"));
      activeJobId = data.activeJobId;
      streamJob(data.activeJobId);
      return;
    }
    if (!res.ok || !data.ok || !data.jobId) throw new Error(data.error || "Failed to start");
    activeJobId = data.jobId;
    streamJob(data.jobId);
  } catch (err) {
    stopExecTimer();
    execRunning = false;
    setExecClosable(true);
    appendExecLog(String(err.message || err), "error");
    document.getElementById("execFooter").innerHTML = `<button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('execBackdrop')">${t("done")}</button>`;
    renderActivityDrawer();
  }
}

const PHASE_MAP = {
  snapshot: "phaseSnapshot",
  packages: "phasePackages",
  quickapp: "phaseQuickApp",
  tweaks: "phaseTweaks",
  maintain: "phaseMaintain",
  verify: "phaseVerify",
  rollback: "phaseRollback"
};

function streamJob(jobId) {
  let finished = false;
  const es = new EventSource(`/api/jobs/${jobId}/stream`);
  es.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    const phaseKey = PHASE_MAP[msg.phase] || "";
    if (typeof msg.pct === "number") {
      setExecProgress(msg.pct, phaseKey, msg.step || 0, msg.totalSteps || 0);
    }
    if (msg.type === "log" && msg.line) {
      appendExecLog(msg.line, msg.level || "");
    } else if (msg.type === "done") {
      finished = true;
      es.close();
      stopExecTimer();
      execRunning = false;
      activeJobId = "";
      setExecClosable(true);
      setExecProgress(100, "phaseVerify");
      renderScorecard(msg.report);
      renderActivityDrawer();
      loadState(true, true);
    }
  };
  es.onerror = async () => {
    es.close();
    if (finished) return;
    // Fallback poll GET /api/jobs/<id>
    try {
      const r = await fetch(`/api/jobs/${jobId}`, { cache: "no-store" });
      if (r.ok) {
        const snap = await r.json();
        if (snap && snap.done && snap.report) {
          stopExecTimer();
          execRunning = false;
          activeJobId = "";
          setExecClosable(true);
          setExecProgress(100, "phaseVerify");
          renderScorecard(snap.report);
          renderActivityDrawer();
          loadState(true, true);
          return;
        }
      }
    } catch (_) {}
    stopExecTimer();
    execRunning = false;
    activeJobId = "";
    setExecClosable(true);
    document.getElementById("execFooter").innerHTML = `<button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('execBackdrop')">${t("done")}</button>`;
    renderActivityDrawer();
  };
}

// =========================================================================
// Interactive Demo Streaming Simulator (Full End-to-End State Mutation)
// =========================================================================
async function runSimulatedExecution(plan, rollbackSnap = null) {
  const d = activeDevice();
  if (!d) return;
  execRunning = true;
  execCancelled = false;
  setExecClosable(false);
  document.getElementById("execTitle").textContent = t("execDemoRunningTitle");
  document.getElementById("execDesc").textContent = t("execDemoRunningDesc");
  document.getElementById("execPreviewWrap").classList.add("hidden");
  document.getElementById("execProgressWrap").classList.remove("hidden");
  document.getElementById("execScorecardWrap").classList.add("hidden");
  const logBox = document.getElementById("execLogBox");
  logBox.classList.remove("hidden");
  logBox.innerHTML = "";
  startExecTimer();
  document.getElementById("execFooter").innerHTML = `<button id="execCancelBtn" type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="requestCancelExecution()">${iconSvg("stop-circle", "svg-ico svg-ico-xs")} ${t("cancelRun")}</button>`;
  openModal("execBackdrop");

  const beforeMem = (d.memory && d.memory.availableMb) || 4096;
  const beforeDis = (d.disabledPackages || []).length;
  const steps = [];
  const undoOps = [];

  if (rollbackSnap) {
    for (const op of rollbackSnap.ops || []) {
      steps.push({ phase: "phaseRollback", line: `[OK] rollback ${op.action} ${op.target}`, apply: () => applyDemoUndoOp(d, op) });
    }
  } else if (plan.toolAction === "restore-all") {
    for (const pkg of [...(d.disabledPackages || [])]) {
      steps.push({
        phase: "phasePackages",
        line: `[OK] pm enable --user 0 ${pkg}`,
        apply: () => {
          d.disabledPackages = d.disabledPackages.filter(x => x !== pkg);
        }
      });
    }
    for (const qa of d.quickApps || []) {
      if (qa.suspended || qa.disabled) {
        steps.push({
          phase: "phaseQuickApp",
          line: `[OK] restore quickapp ${qa.pkg}`,
          apply: () => { qa.suspended = false; qa.disabled = false; }
        });
      }
    }
  } else if (plan.toolAction && plan.toolAction.startsWith("quickapp-")) {
    const mode = plan.toolAction;
    for (const qa of d.quickApps || []) {
      if (mode === "quickapp-off" && qa.safeDefault === false) continue;
      steps.push({
        phase: "phaseQuickApp",
        line: `[OK] ${mode} ${qa.pkg}`,
        apply: () => {
          if (mode === "quickapp-on") { qa.suspended = false; qa.disabled = false; }
          else { qa.suspended = true; undoOps.push({ action: "unsuspend-qa", target: qa.pkg }); }
        }
      });
    }
  } else if (plan.toolAction === "reapply") {
    steps.push({ phase: "phaseVerify", line: `[OK] Re-checked ${(d.disabledPackages || []).length} guarded packages · 0 revived`, apply: () => {} });
  } else if (plan.toolAction === "wireless") {
    steps.push({ phase: "phaseVerify", line: `[OK] adb tcpip 5555 -> ${d.wifiIp || "192.168.1.42"}:5555 ready`, apply: () => {} });
  } else {
    for (const op of plan.packageOps || []) {
      if (lockedReasonFor(op.pkg) && op.action !== "restore") continue;
      steps.push({
        phase: "phasePackages",
        line: `[OK] ${op.action} ${op.pkg}`,
        apply: () => {
          const mb = (d.runningMb && d.runningMb[op.pkg]) || 34;
          if (!d.disabledPackages.includes(op.pkg)) {
            d.disabledPackages.push(op.pkg);
            if (d.runningMb) delete d.runningMb[op.pkg];
            if (d.memory) d.memory.availableMb = Math.min(d.memory.totalMb - 1024, d.memory.availableMb + Math.round(mb * 0.72));
            undoOps.push({ action: "enable-pkg", target: op.pkg, ramMb: Math.round(mb * 0.72) });
          }
        }
      });
    }
    if (plan.quickAppMode) {
      for (const qa of d.quickApps || []) {
        if (plan.quickAppMode === "safe" && qa.safeDefault === false) continue;
        if (!qa.suspended && !qa.disabled) {
          steps.push({
            phase: "phaseQuickApp",
            line: `[OK] pm suspend --user 0 ${qa.pkg}`,
            apply: () => {
              qa.suspended = true;
              if (d.memory && qa.runningMb) d.memory.availableMb = Math.min(d.memory.totalMb - 1024, d.memory.availableMb + qa.runningMb);
              undoOps.push({ action: "unsuspend-qa", target: qa.pkg, ramMb: qa.runningMb || 0 });
            }
          });
        }
      }
    }
    for (const twId of plan.tweaks || []) {
      steps.push({
        phase: "phaseTweaks",
        line: `[OK] tweak apply ${twId}`,
        apply: () => {
          if (!d.activeTweaks.includes(twId)) {
            d.activeTweaks.push(twId);
            undoOps.push({ action: "unset-tweak", target: twId });
          }
        }
      });
    }
    if (plan.dpi) {
      const prevDpi = d.currentDpi || d.physicalDpi || 420;
      const targetDpi = calcRelativeDpi(d.physicalDpi || 420, plan.dpi);
      steps.push({
        phase: "phaseTweaks",
        line: `[OK] wm density ${targetDpi}`,
        apply: () => { d.currentDpi = targetDpi; undoOps.push({ action: "set-dpi", target: String(prevDpi) }); }
      });
    }
    if (plan.dns) {
      const prevDns = d.privateDnsSpecifier || "";
      steps.push({
        phase: "phaseTweaks",
        line: `[OK] private_dns_specifier=${plan.dns}`,
        apply: () => { d.privateDnsSpecifier = plan.dns === "auto" ? "" : plan.dns; undoOps.push({ action: "set-dns", target: prevDns }); }
      });
    }
    if (plan.gms) {
      const prevGms = Boolean(d.gmsEnabled);
      steps.push({
        phase: "phaseTweaks",
        line: `[OK] GMS framework -> ${plan.gms}`,
        apply: () => { d.gmsEnabled = plan.gms === "on"; undoOps.push({ action: "set-gms", target: prevGms ? "on" : "off" }); }
      });
    }
    if (plan.maintain) {
      steps.push({
        phase: "phaseMaintain",
        line: `[OK] pm art cleanup && sm fstrim`,
        apply: () => { if (d.memory) d.memory.availableMb = Math.min(d.memory.totalMb - 1024, d.memory.availableMb + 140); }
      });
    }
    if (plan.cleanApks && d.downloadApks && d.downloadApks.count > 0) {
      const prevApks = { ...d.downloadApks };
      steps.push({
        phase: "phaseMaintain",
        line: `[OK] Cleaned ${prevApks.count} leftover APKs (${prevApks.sizeMb} MB)`,
        apply: () => { d.downloadApks = { count: 0, sizeMb: 0 }; }
      });
    }
    for (const appId of plan.installApps || []) {
      const a = catalogIndex.appMap.get(appId);
      if (a) {
        steps.push({
          phase: "phaseMaintain",
          line: `[OK] Installed ${a.nameEn || a.name} (${a.pkg})`,
          apply: () => {
            if (!d.installedRecommended.includes(a.pkg)) d.installedRecommended.push(a.pkg);
            if (!(d.thirdPartyApps || []).some(x => x.pkg === a.pkg)) {
              d.thirdPartyApps.unshift({ pkg: a.pkg, name: a.nameEn || a.name, runningMb: 28, protected: false });
            }
          }
        });
      }
    }
  }

  const totalSteps = Math.max(1, steps.length);
  const perStepMs = Math.max(35, Math.min(95, Math.round(1350 / totalSteps)));

  appendExecLog(`[INFO] Capturing atomic pre-flight snapshot for ${(d.props && d.props.market_name) || d.id}…`, "info");
  setExecProgress(8, "phaseSnapshot", 0, totalSteps);
  await new Promise(r => setTimeout(r, 180));

  for (let i = 0; i < steps.length; i++) {
    if (execCancelled) {
      appendExecLog("[WARN] Cancelled by user — preserving atomic rollback point for completed ops.", "warn");
      break;
    }
    const st = steps[i];
    st.apply();
    const pct = Math.min(94, 12 + Math.round(((i + 1) / totalSteps) * 82));
    setExecProgress(pct, st.phase, i + 1, totalSteps);
    appendExecLog(st.line, "ok");
    await new Promise(r => setTimeout(r, perStepMs));
  }

  d.counts = { ...(d.counts || {}), disabled: (d.disabledPackages || []).length };

  const rollbackFiles = [];
  if (!rollbackSnap && undoOps.length > 0) {
    const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    const fname = `rollback-demo-${d.id}-${ts}.json`;
    d.snapshots.unshift({
      file: fname,
      createdAt: new Date().toISOString().replace("T", " ").slice(0, 16),
      commands: undoOps.length,
      canRollback: true,
      ops: undoOps
    });
    rollbackFiles.push(fname);
  }

  setExecProgress(100, "phaseVerify", totalSteps, totalSteps);
  appendExecLog(`[DONE] Verification complete · 0 crashes / 0 ANR`, "ok");
  stopExecTimer();
  execRunning = false;
  setExecClosable(true);

  const afterMem = (d.memory && d.memory.availableMb) || beforeMem;
  const afterDis = (d.disabledPackages || []).length;
  const report = {
    ok: !execCancelled,
    isDemo: true,
    durationSec: Number(((Date.now() - execStartedAt) / 1000).toFixed(1)),
    before: { memAvailableMb: beforeMem, disabledCount: beforeDis },
    after: { memAvailableMb: afterMem, disabledCount: afterDis },
    memDeltaMb: afterMem - beforeMem,
    disabledDelta: afterDis - beforeDis,
    crashesAfter: 0,
    rollbackFiles,
    deviceModel: (d.props && d.props.market_name) || "Android Device",
    osDisplay: d.osDisplay || "Android",
    timestamp: new Date().toISOString().replace("T", " ").slice(0, 16)
  };
  renderScorecard(report);
  renderAll();
}

function applyDemoUndoOp(d, op) {
  if (op.action === "enable-pkg") {
    d.disabledPackages = (d.disabledPackages || []).filter(x => x !== op.target);
    if (d.memory && op.ramMb) d.memory.availableMb = Math.max(1024, d.memory.availableMb - op.ramMb);
  } else if (op.action === "unsuspend-qa") {
    for (const qa of d.quickApps || []) {
      if (qa.pkg === op.target) { qa.suspended = false; qa.disabled = false; }
    }
    if (d.memory && op.ramMb) d.memory.availableMb = Math.max(1024, d.memory.availableMb - op.ramMb);
  } else if (op.action === "unset-tweak") {
    d.activeTweaks = (d.activeTweaks || []).filter(x => x !== op.target);
  } else if (op.action === "set-dpi") {
    d.currentDpi = parseInt(op.target, 10) || d.physicalDpi || 420;
  } else if (op.action === "set-dns") {
    d.privateDnsSpecifier = op.target || "";
  } else if (op.action === "set-gms") {
    d.gmsEnabled = op.target === "on";
  }
}

function renderScorecard(r) {
  appState.lastReport = r;
  const demo = Boolean(r.isDemo || isDemoMode());
  document.getElementById("execTitle").textContent = r.ok ? (demo ? t("execDemoDoneTitle") : t("execDoneTitle")) : t("execFailTitle");
  document.getElementById("execDesc").textContent = demo ? t("execDemoDoneDesc") : t("execDoneDesc");
  const deltaMem = r.memDeltaMb >= 0 ? `+${r.memDeltaMb} MB` : `${r.memDeltaMb} MB`;
  const deltaDis = r.disabledDelta >= 0 ? `+${r.disabledDelta}` : `${r.disabledDelta}`;
  const rb = (r.rollbackFiles || [])[0] || "";
  if (rb) appState.activityLastRollback = rb;

  const wrap = document.getElementById("execScorecardWrap");
  wrap.classList.remove("hidden");
  wrap.innerHTML = `
    <div class="scorecard-grid">
      <div class="score-tile">
        <span class="score-val tone-tabular" data-tone="${r.memDeltaMb >= 0 ? "ok" : ""}">${deltaMem}</span>
        <span class="score-lbl">${t("scMemDelta")} (${r.before.memAvailableMb} → ${r.after.memAvailableMb} MB)</span>
      </div>
      <div class="score-tile">
        <span class="score-val tone-tabular">${deltaDis}</span>
        <span class="score-lbl">${t("scDisabled")} (${r.before.disabledCount} → ${r.after.disabledCount})</span>
      </div>
      <div class="score-tile">
        <span class="score-val tone-tabular" data-tone="${r.crashesAfter === 0 ? "ok" : ""}">${r.crashesAfter}</span>
        <span class="score-lbl">${t("scCrash")} · ${r.durationSec}s</span>
      </div>
    </div>
    ${rb ? `<div class="tile-meta scorecard-rollback">${t("scRollback", { f: escHtml(rb) })}</div>` : ""}
  `;
  document.getElementById("execFooter").innerHTML = `
    <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="copyActivityLogs()">${iconSvg("copy", "svg-ico svg-ico-xs")} ${t("copyLogs")}</button>
    ${rb ? `<button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="closeModal('execBackdrop'); confirmRollback('${escAttr(rb)}')">${iconSvg("rotate-ccw", "svg-ico svg-ico-xs")} ${t("quickRollbackBtn")}</button>` : ""}
    <button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="downloadScorecardPng()">${iconSvg("download", "svg-ico svg-ico-xs")} ${t("savePng")}</button>
    <button type="button" class="tone-btn" data-variant="primary" data-size="sm" onclick="closeModal('execBackdrop')">${t("done")}</button>
  `;
}

// =========================================================================
// Persistent Collapsible Activity / Execution Log Drawer
// =========================================================================
function toggleActivityDrawer(forceState = null) {
  appState.activityDrawerOpen = typeof forceState === "boolean" ? forceState : !appState.activityDrawerOpen;
  renderActivityDrawer();
}

function renderActivityDrawer() {
  const drawer = document.getElementById("activityDrawer");
  const body = document.getElementById("activityDrawerBody");
  const meta = document.getElementById("activityDrawerMeta");
  const rbBtn = document.getElementById("activityRollbackBtn");
  const logBtn = document.getElementById("topbarLogBtn");
  if (logBtn) {
    logBtn.classList.toggle("hidden", appState.activityLogs.length === 0);
    logBtn.setAttribute("aria-expanded", String(appState.activityDrawerOpen));
  }
  if (!drawer || !body) return;
  drawer.classList.toggle("hidden", !appState.activityDrawerOpen);
  if (!appState.activityDrawerOpen) return;
  if (meta) meta.textContent = appState.activityLogs.length ? `${appState.activityLogs.length}` : "";
  if (rbBtn) rbBtn.classList.toggle("hidden", !appState.activityLastRollback);
  if (!appState.activityLogs.length) {
    body.innerHTML = `<div class="list-empty">${escHtml(t("activityEmpty"))}</div>`;
    return;
  }
  body.innerHTML = appState.activityLogs.map(item =>
    `<span class="exec-log-line" data-level="${escAttr(item.level)}">${escHtml(item.line)}</span>`
  ).join("");
  body.scrollTop = body.scrollHeight;
}

function copyActivityLogs() {
  const txt = appState.activityLogs.map(x => x.line).join("\n");
  if (!txt) return;
  navigator.clipboard.writeText(txt).then(() => showToast(t("copied")));
}

function clearActivityLogs() {
  appState.activityLogs = [];
  appState.activityLastRollback = "";
  appState.activityDrawerOpen = false;
  renderActivityDrawer();
}

function rollbackFromActivityDrawer() {
  if (!appState.activityLastRollback) return;
  confirmRollback(appState.activityLastRollback);
}

// =========================================================================
// Scorecard PNG Export (100% Tone CSS Token-Driven)
// =========================================================================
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

// =========================================================================
// Confirmation, Snapshots Inspect & Rollback, Audit & Device Report
// =========================================================================
let confirmCallback = null;
function openConfirm(title, desc, fn, destructive = false, extraHtml = "") {
  confirmCallback = fn;
  document.getElementById("confirmTitle").textContent = title;
  document.getElementById("confirmDesc").textContent = desc;
  const extraEl = document.getElementById("confirmExtra");
  if (extraEl) {
    extraEl.innerHTML = extraHtml;
    extraEl.classList.toggle("hidden", !extraHtml);
  }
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
  const plan = buildEmptyPlan({ preset: "tool", toolAction: toolId });
  if (!isDeviceReady()) { openExportModal("commands", plan); return; }
  openExecConfirm(plan);
}

function confirmToolAction(toolId, label) {
  openConfirm(label, t("tRestoreTip"), () => runToolDirect(toolId));
}

async function fetchSnapshotOps(fname) {
  if (isDemoMode()) {
    const d = activeDevice();
    const snap = (d && d.snapshots || []).find(s => s.file === fname);
    return snap ? { ok: true, file: fname, ops: snap.ops || [] } : null;
  }
  if (!isLiveConnected()) return null;
  try {
    const res = await fetch(`/api/snapshots/${encodeURIComponent(fname)}`, { cache: "no-store" });
    if (res.ok) return await res.json();
  } catch (_) {}
  return null;
}

function formatSnapshotOpsLines(ops) {
  if (!Array.isArray(ops) || !ops.length) return t("snapNoOps");
  return ops.map((op, i) => {
    if (typeof op === "string") return `${i + 1}. ${op}`;
    if (op.command) return `${i + 1}. ${op.command}`;
    const target = op.target || op.pkg || op.key || "";
    return `${i + 1}. ${op.action || op.kind || "restore"} ${target}`;
  }).join("\n");
}

async function inspectSnapshot(fname) {
  const data = await fetchSnapshotOps(fname);
  document.getElementById("modalTitle").textContent = `${t("snapInspectTitle")} · ${fname}`;
  document.getElementById("modalDesc").textContent = t("snapInspectDesc");
  document.getElementById("modalCode").textContent = data ? formatSnapshotOpsLines(data.ops) : t("snapNoOps");
  openModal("modalBackdrop");
}

async function confirmRollback(fname) {
  if (!isDeviceReady()) { showToast(t("noConnToast")); return; }
  const data = await fetchSnapshotOps(fname);
  const ops = (data && Array.isArray(data.ops)) ? data.ops : [];
  const previewHtml = ops.length
    ? `<div class="confirm-extra-list tone-mono tone-scrollbar">${escHtml(formatSnapshotOpsLines(ops))}</div>`
    : "";
  openConfirm(t("snapRollback"), fname, () => {
    if (isDemoMode()) {
      const d = activeDevice();
      const snap = (d && d.snapshots || []).find(s => s.file === fname);
      if (snap) runSimulatedExecution(buildEmptyPlan(), snap);
    } else {
      startLiveExecution("/api/rollback", { file: fname });
    }
  }, false, previewHtml);
}

async function createManualSnapshot() {
  if (!isDeviceReady()) { showToast(t("noConnToast")); return; }
  if (isDemoMode()) {
    const d = activeDevice();
    const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    d.snapshots.unshift({
      file: `demo-baseline-${d.id}-${ts}.json`,
      createdAt: new Date().toISOString().replace("T", " ").slice(0, 16),
      commands: (d.disabledPackages || []).length,
      canRollback: false,
      ops: []
    });
    renderSnapshots();
    renderModuleBars();
    showToast(t("snapSavedToast"));
    return;
  }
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
      showToast(t("snapSavedToast"));
      await loadState(true);
    } else {
      showToast(data.error || t("snapFailToast"));
    }
  } catch (_) {
    showToast(t("snapFailToast"));
  } finally {
    btn.disabled = false;
  }
}

async function openMatchAuditModal() {
  if (!isDeviceReady()) { showToast(t("noConnToast")); return; }
  if (isDemoMode()) {
    const d = activeDevice();
    const installed = d.installedPackages || [];
    const md = [
      `# CleanYourDroid Audit (${(d.props && d.props.market_name) || d.id} · ${t("demoBadge")})`,
      ``,
      `- OS: ${d.osDisplay}`,
      `- Redline Protected: ${(appState.catalog.redline || []).length + (d.dynamicGuards || []).length + (d.cellularGuards || []).length}`,
      `- Matched Curated Bloat: ${installed.length}`,
      `- Currently Disabled: ${(d.disabledPackages || []).length}`,
      `- Unknown Suspects: 0`,
      ``,
      `## Sample Matched Packages`,
      ...installed.slice(0, 12).map(p => `- \`${p}\``)
    ].join("\n");
    document.getElementById("modalTitle").textContent = t("matchAudit");
    document.getElementById("modalDesc").textContent = t("matchAuditDesc");
    document.getElementById("modalCode").textContent = md;
    openModal("modalBackdrop");
    return;
  }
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
    showToast(t("auditFailToast"));
  }
}

async function openDeviceReportModal() {
  if (!isDeviceReady()) { showToast(t("noConnToast")); return; }
  if (isDemoMode()) {
    const d = activeDevice();
    const md = [
      `### Anonymized Compatibility Report (${t("demoBadge")})`,
      `- **Model**: ${(d.props && d.props.market_name) || d.id} (\`${(d.props && d.props.model) || ""}\`)`,
      `- **OS**: ${d.osDisplay} (Android ${(d.props && d.props.android) || ""})`,
      `- **Form Factor**: ${d.formFactor} · Cellular: ${d.hasCellular ? "Yes" : "No"}`,
      `- **Disabled Bloat**: ${(d.disabledPackages || []).length} packages · **Crashes/ANR**: 0`,
      `- **Privacy Scrubbed**: Serial, Wi-Fi IP, and personal apps automatically omitted.`
    ].join("\n");
    document.getElementById("modalTitle").textContent = t("exportReport");
    document.getElementById("modalDesc").textContent = t("exportReportDesc");
    document.getElementById("modalCode").textContent = md;
    openModal("modalBackdrop");
    return;
  }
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
    showToast(t("reportFailToast"));
  }
}

// =========================================================================
// Onboarding & Local Studio Connection Wizard
// =========================================================================
function copyInlineCmd(cmd) {
  navigator.clipboard.writeText(cmd).then(() => showToast(t("copied")));
}

let adbInstalling = false;
let guidePollTimer = null;
let guidePollBusy = false;
let guideWasAllReady = false;

function isGuideAllReady() {
  const d = appState.device || {};
  const live = appState.actualMode === "local" && Boolean(d.connected);
  const adbReady = live || d.adbReady !== false;
  const permUnlocked = live && (d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false"));
  return Boolean(adbReady && live && permUnlocked);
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
      showToast(data.error || t("adbInstallFailToast"));
    }
  } catch (_) {
    showToast(t("adbInstallFailToast"));
  } finally {
    adbInstalling = false;
    renderGuideContent();
  }
}

function renderGuideContent() {
  const d = appState.device || {};
  const isLocal = appState.actualMode === "local";
  const connected = isLocal && Boolean(d.connected);
  const adbReady = connected || (isLocal && d.adbReady !== false);
  const unauth = !connected && d.connectionStatus === "unauthorized";
  const permUnlocked = connected && (d.permUnlocked != null ? Boolean(d.permUnlocked) : (d.props && d.props.perm_monitor === "false"));
  const hostOs = (d.hostOs || "").toLowerCase();

  const adbCmd = hostOs === "windows"
    ? "py -3 scripts\\ui_server.py --install-adb"
    : "python3 scripts/ui_server.py --install-adb";
  const launchCmd = "git clone https://github.com/realchendahuang/cleanyourdroid.git && cd cleanyourdroid && python3 scripts/ui_server.py";
  const osLabel = hostOs === "windows" ? "Windows" : (hostOs === "linux" ? "Linux" : "macOS");

  const statusHtml = (done, customPending = "") => done
    ? `<span class="plain-status" data-tone="ok">${t("guideDone")}</span>`
    : `<span class="plain-status" data-tone="${customPending ? "warning" : ""}">${customPending || t("guidePending")}</span>`;

  document.getElementById("guideTitle").textContent = t("guideTitle");
  document.getElementById("guideDesc").textContent = t("guideDesc");
  document.getElementById("guideSteps").innerHTML = `
    ${!isLocal ? `
      <div class="guide-step" data-done="false">
        <div class="guide-step-head">
          <span class="guide-step-title"><span class="guide-step-num">0</span>${t("guideStep0Title")}</span>
          <span class="plain-status" data-tone="warning">${t("demoBadge")}</span>
        </div>
        <div class="tile-meta">${t("guideStep0Note")}</div>
        <div class="guide-cmd-row">
          <code class="guide-cmd-code">${escHtml(launchCmd)}</code>
          <button type="button" class="tone-btn" data-variant="ghost" data-size="sm" onclick="copyInlineCmd('${escAttr(launchCmd)}')">${t("copy")}</button>
        </div>
      </div>
    ` : ""}

    <div class="guide-step" data-done="${adbReady}">
      <div class="guide-step-head">
        <span class="guide-step-title"><span class="guide-step-num">1</span>${t("guideStep1Title")} (${osLabel})</span>
        ${statusHtml(adbReady)}
      </div>
      ${adbReady ? "" : `
        <div class="tile-meta">${t("guideStep1Note")}</div>
        ${isLocal ? `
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
        <img class="guide-img" src="./assets/guides/coloros17-hidden-option-zh.png" alt="ColorOS 17 hidden option location" loading="lazy" />
        <img class="guide-img" src="./assets/guides/coloros17-disable-system-optimization-en.png" alt="Disable system optimization toggle" loading="lazy" />
      </div>
    </div>
  `;

  const allReady = adbReady && connected && permUnlocked;
  const pollingHtml = (isLocal && !allReady)
    ? `<span class="plain-meta">${t("guideAutoPolling")}</span>`
    : `<span></span>`;
  document.getElementById("guideFooter").innerHTML = `
    <div class="guide-footer-bar">
      ${pollingHtml}
      <div class="guide-footer-actions">
        ${isLocal ? `<button type="button" class="tone-btn" data-variant="secondary" data-size="sm" onclick="recheckGuideStatus()">${iconSvg("refresh", "svg-ico svg-ico-xs")} ${t("guideRecheck")}</button>` : ""}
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
    showToast(data.ok ? t("openedOnDeviceToast") : (data.error || t("actionFailToast")));
  } catch (_) {
    showToast(t("actionFailToast"));
  }
}

// =========================================================================
// APK Dropzone & Third-Party App Actions
// =========================================================================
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
  if (!isDeviceReady()) { showToast(t("noConnToast")); return; }
  if (!file.name.toLowerCase().endsWith(".apk")) {
    showToast(t("invalidApkToast"));
    return;
  }
  if (isDemoMode()) {
    const d = activeDevice();
    const baseName = file.name.replace(/\.apk$/i, "");
    d.thirdPartyApps.unshift({ pkg: `demo.sideload.${baseName.toLowerCase().replace(/[^a-z0-9]/g, "") || "app"}`, name: baseName, runningMb: 0, protected: false });
    renderAppsView();
    renderModuleBars();
    showToast(t("demoApkToast", { name: file.name }));
    document.getElementById("apkFileInput").value = "";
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
      showToast(t("apkInstalledToast", { name: file.name }));
      await loadState(true);
    } else {
      showToast(data.output || data.error || t("actionFailToast"));
    }
  } catch (_) {
    showToast(t("actionFailToast"));
  } finally {
    apkUploading = false;
    document.getElementById("apkDropStatus").textContent = t("apkDropIdle");
    document.getElementById("apkFileInput").value = "";
  }
}

function confirmThirdPartyUninstall(pkg, name) {
  openConfirm(
    `${t("tpUninstall")}: ${name}`,
    t("tpUninstallDesc", { name, pkg }),
    () => runThirdPartyAction(pkg, "uninstall", name),
    true
  );
}

async function runThirdPartyAction(pkg, action, name) {
  if (isDemoMode()) {
    const d = activeDevice();
    if (action === "uninstall") {
      d.thirdPartyApps = (d.thirdPartyApps || []).filter(a => a.pkg !== pkg);
    } else if (action === "force-stop") {
      const app = (d.thirdPartyApps || []).find(a => a.pkg === pkg);
      if (app) app.runningMb = 0;
    }
    renderAppsView();
    renderModuleBars();
    showToast(t("demoTpActionToast", { name, act: action }));
    return;
  }
  try {
    const res = await fetch("/api/third-party/action", {
      method: "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ pkg, action, serial: appState.activeSerial || "" })
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      if (action === "backup-apk") {
        showToast(t("tpBackupToast", { path: data.savedTo, mb: data.sizeMb }));
      } else {
        showToast(`${name} · ${t("done")}`);
        if (action === "force-stop" || action === "uninstall") loadState(true);
      }
    } else {
      showToast(data.error || data.output || t("actionFailToast"));
    }
  } catch (_) {
    showToast(t("actionFailToast"));
  }
}

// =========================================================================
// IME-Safe Debounced Search Inputs & Bootstrap
// =========================================================================
function bindImeSafeInput(id, onValue, delayMs = 80) {
  const el = document.getElementById(id);
  if (!el) return;
  let composing = false;
  let timer = null;
  const emit = (val, immediate = false) => {
    clearTimeout(timer);
    if (immediate || !val || delayMs <= 0) {
      onValue(val);
    } else {
      timer = setTimeout(() => onValue(val), delayMs);
    }
  };
  el.addEventListener("compositionstart", () => { composing = true; });
  el.addEventListener("compositionend", ev => {
    composing = false;
    emit(ev.target.value, true);
  });
  el.addEventListener("input", ev => {
    if (composing || ev.isComposing) return;
    emit(ev.target.value, false);
  });
}

function initSearchInputs() {
  bindImeSafeInput("pkgSearchInput", setPkgQuery, 80);
  bindImeSafeInput("tpSearchInput", setTpQuery, 80);
  bindImeSafeInput("cmdSearchInput", setCmdQuery, 60);
  bindImeSafeInput("redlineSearchInput", setRedlineQuery, 80);
}

document.documentElement.lang = appState.lang === "en" ? "en" : "zh-CN";
applyTheme(getInitialTheme());
initParallax();
initApkDropzone();
initSearchInputs();
updateChassisClock();
setInterval(updateChassisClock, 30000);
loadState(false);
