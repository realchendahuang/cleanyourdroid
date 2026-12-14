#!/usr/bin/env python3
"""
CleanYourDroid — Cross-Platform Local Companion UI Server & CLI Runner
Works natively on Windows, macOS, and Linux (Python 3 stdlib only, ZERO bash required).

Security model:
  - Binds strictly to 127.0.0.1 (localhost only).
  - Enforces strict Host / Origin same-origin checks + per-session random CSRF token (X-CleanYourDroid-Token)
    on all mutating endpoints.
  - All execution endpoints are strictly whitelisted — NEVER exposes arbitrary shell execution.
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import queue
import re
import secrets
import sys
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

# Allow running directly as `python3 scripts/ui_server.py` from any cwd
sys.path.insert(0, str(Path(__file__).resolve().parent))
import engine  # noqa: E402

ROOT_DIR = engine.ROOT_DIR
PROFILES_DIR = engine.PROFILES_DIR
DATA_DIR = engine.DATA_DIR
WEB_DIR = ROOT_DIR / "web"
SNAP_DIR = engine.SNAP_DIR

MAX_APK_UPLOAD_BYTES = 512 * 1024 * 1024  # 512 MB

ONBOARDING_INTENTS: dict[str, list[str]] = {
    "locale": ["shell", "am", "start", "-a", "android.settings.LOCALE_SETTINGS"],
    "developer": ["shell", "am", "start", "-a", "android.settings.APPLICATION_DEVELOPMENT_SETTINGS"],
    "about": ["shell", "am", "start", "-a", "android.settings.DEVICE_INFO_SETTINGS"],
}

MODULE_META: dict[str, dict[str, Any]] = {
    "01-l1-safe-freeze.txt": {
        "id": "01",
        "icon": "radar",
        "tier": "L1",
        "recommended": True,
        "title": "遥测与日志",
        "titleEn": "Telemetry & Logs",
        "tip": "包含系统统计、行为收集、众测日志、升级指南及纯 Wi-Fi 平板无用的通话/彩铃/北斗残留（手机端会自动锁死通话与运营商组件）。全部安全冻结，零功能影响。",
        "tipEn": "System analytics, behavior telemetry, beta feedback logs, upgrade guide, and Wi-Fi-only tablet telephony leftovers (auto-locked on phones). 100% safe to freeze.",
        "defaultAction": "freeze",
        "allowedActions": ["freeze", "auto", "limit", "restore", "skip"],
        "estRamMb": 360,
    },
    "02-l1-protected-limit.txt": {
        "id": "02",
        "icon": "shield-ban",
        "tier": "L1+",
        "recommended": True,
        "title": "快应用与上报",
        "titleEn": "Quick Apps & Reporting",
        "tip": "包含快应用中心、快应用卡片、应用增强上报、智慧数据感知与广告 ID。系统限制直接冻结，将自动采用后台禁权压制，零崩溃。",
        "tipEn": "Quick App engine/cards, app telemetry booster, data awareness, and ad tracking ID. Freeze-protected by ColorOS — safely restricted via appops + standby bucket.",
        "defaultAction": "limit",
        "allowedActions": ["limit", "suspend", "auto", "restore", "skip"],
        "estRamMb": 320,
    },
    "03-l2-feeds-and-browser.txt": {
        "id": "03",
        "icon": "globe",
        "tier": "L2",
        "recommended": True,
        "title": "负一屏与浏览器",
        "titleEn": "Feeds & Stock Browser",
        "tip": "包含负一屏、自带浏览器、桌面下拉搜索与融合搜索，是后台最吃内存（约 568MB）与广告资讯重灾区。停用前请确认已安装 Edge / Chrome 等浏览器。",
        "tipEn": "Breeno Feed shelf, stock browser, global pull-down search, and fusion search (~568 MB RAM). Make sure you have another browser installed first.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "mute", "restore", "skip"],
        "estRamMb": 568,
    },
    "04-l2-app-market.txt": {
        "id": "04",
        "icon": "shopping-bag",
        "tier": "L2",
        "recommended": False,
        "title": "自带应用商店",
        "titleEn": "HeyTap App Market",
        "tip": "欢太软件商店常驻约 191MB。日常用其他渠道装软件时可停用；需要更新系统自带应用时，随时可一键恢复。",
        "tipEn": "HeyTap App Market (~191 MB resident). Safe to disable if you use Play Store or sideloading; restore anytime to update stock vendor apps.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "mute", "restore", "skip"],
        "estRamMb": 191,
    },
    "05-l2-breeno-ai.txt": {
        "id": "05",
        "icon": "cpu",
        "tier": "L2",
        "recommended": False,
        "title": "小布与系统 AI",
        "titleEn": "Breeno & System AI",
        "tip": "包含小布助手、语音唤醒、识屏、建议、小布记忆、AI 妙绘/写作与深度思考。默认保留 AI 底层底座，不影响相册 AI 消除与本地识图。",
        "tipEn": "Breeno Assistant, voice wake-up, screen touch, suggestions, AI Paint/Writer, and DeepThinker. Keeps core AIUnit intact so Gallery AI Eraser keeps working.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 336,
    },
    "06-l2-games-and-media.txt": {
        "id": "06",
        "icon": "gamepad",
        "tier": "L2",
        "recommended": False,
        "title": "游戏与影音",
        "titleEn": "Games & Stock Media",
        "tip": "包含游戏中心、自带视频播放器与 K 歌耳返。重度手游玩家若习惯使用游戏侧边栏与性能面板，建议展开取消勾选「游戏中心」。",
        "tipEn": "Game Center, stock Video player, and Karaoke ear-return. Gamers who rely on the performance sidebar can uncheck Game Center inside.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "mute", "restore", "skip"],
        "estRamMb": 90,
    },
    "07-l2-oppo-ecosystem.txt": {
        "id": "07",
        "icon": "link",
        "tier": "L2",
        "recommended": False,
        "title": "Oplus 生态互联",
        "titleEn": "Oplus Cross-Device",
        "tip": "包含跨屏互联、设备快连、远控电脑、随身工作台与云服务（后台合计超 400MB）。若你使用 OPPO / 一加多设备协同，请保持关闭不勾选。",
        "tipEn": "Multi-Screen Connect, Quick Connect, Remote PC, OWork, and Cloud (~416 MB). Keep unchecked if you actively use OPPO/OnePlus cross-device sync.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 416,
    },
    "08-l2-misc-tools.txt": {
        "id": "08",
        "icon": "puzzle",
        "tier": "L2",
        "recommended": True,
        "title": "辅助小工具",
        "titleEn": "Misc Utilities",
        "tip": "包含儿童模式、数字健康、悬浮球、系统密码本、手表解锁、无障碍字幕、Google AR 与连 Windows，按需清理无副作用。",
        "tipEn": "Kids Space, Digital Wellbeing, Assistive Ball, Codebook, Watch Unlock, Live Caption, Google AR, and Link to Windows.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 95,
    },
    "09-l2-removable-vendor-apps.txt": {
        "id": "09",
        "icon": "trash",
        "tier": "L2-User",
        "recommended": False,
        "title": "可卸载预装",
        "titleEn": "Removable Preinstalled",
        "tip": "这 15 个自带工具位于用户分区，勾选后会直接卸载释放空间；日后如需找回，可在系统设置的「系统应用恢复」中重新安装。",
        "tipEn": "15 user-partition stock apps that can be cleanly uninstalled to reclaim storage, and restored anytime via System Settings -> Recover system apps.",
        "defaultAction": "uninstall",
        "allowedActions": ["uninstall", "freeze", "skip"],
        "estRamMb": 60,
        "includeCommentedPackages": True,
    },
    "10-android-universal-bloat.txt": {
        "id": "10",
        "icon": "globe",
        "tier": "Android",
        "vendorScope": "universal",
        "recommended": True,
        "title": "Android 通用预装与推广",
        "titleEn": "Universal Android Bloat",
        "tip": "跨品牌通用的 Meta 后台安装器、运营商 AppSelector 推广组件、合作伙伴存根与非核心谷歌预装；仅当当前设备实际安装时展示。",
        "tipEn": "Cross-brand Meta background installers, carrier AppSelector promos, partner stubs, and optional Google preloads. Shown only when present on your device.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 220,
    },
    "11-xiaomi-ads-telemetry.txt": {
        "id": "11",
        "icon": "radar",
        "tier": "HyperOS L1",
        "vendorScope": "xiaomi",
        "recommended": True,
        "title": "小米广告、遥测与快应用",
        "titleEn": "Xiaomi Ads & Quick Apps",
        "tip": "覆盖 HyperOS / MIUI 国行与国际版 MSA 广告、系统广告方案、统计日志与小米快应用；严格锁死安全中心、桌面、小米云/账号与 Soter 鉴权（防卡米）。",
        "tipEn": "HyperOS / MIUI CN & Global ads, MSA, telemetry, and Quick Apps. Strictly locks Security Center, Launcher, Mi Cloud/Account, and Soter biometrics.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 320,
    },
    "12-xiaomi-bloat-feeds.txt": {
        "id": "12",
        "icon": "puzzle",
        "tier": "HyperOS L2",
        "vendorScope": "xiaomi",
        "recommended": False,
        "title": "小米资讯流与冗余自带",
        "titleEn": "Xiaomi Feeds & Stock Apps",
        "tip": "涵盖负一屏、桌面内容中心、自带浏览器、小爱同学、小米视频/音乐/商店与游戏中心，按需停用且 100% 可还原。",
        "tipEn": "Optional App Vault, Content Center feed, Mi Browser, XiaoAi, Mi Video/Music/Shop, and Game Center. 100% reversible.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 360,
    },
    "13-samsung-ads-carrier.txt": {
        "id": "13",
        "icon": "shield-ban",
        "tier": "One UI L1",
        "vendorScope": "samsung",
        "recommended": True,
        "title": "三星遥测与运营商推广",
        "titleEn": "Samsung Telemetry & Carrier",
        "tip": "涵盖个性化画像、Samsung Free、设备质量上报与运营商预装；严格保护 One UI 桌面、Knox、生物认证与设备维护。GOS 默认未勾选并附慎用说明。",
        "tipEn": "Customization Service, Samsung Free, telemetry, and carrier promos while locking One UI Home, Knox, Biometrics, and Device Care. GOS is opt-in with caution.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 280,
        "includeCommentedPackages": True,
    },
    "14-samsung-bixby-apps.txt": {
        "id": "14",
        "icon": "cpu",
        "tier": "One UI L2",
        "vendorScope": "samsung",
        "recommended": False,
        "title": "三星 Bixby、AR 与全家桶",
        "titleEn": "Samsung Bixby & Suite",
        "tip": "涵盖 Bixby 语音/视觉全套、AR 表情专区、三星云、三星浏览器与 Galaxy Store，按需勾选且随时一键还原。",
        "tipEn": "Optional Bixby suite, AR Zone/Emoji, Samsung Cloud, Stock Browser, and Galaxy Store. 100% reversible.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 340,
    },
    "15-vivo-originos-bloat.txt": {
        "id": "15",
        "icon": "globe",
        "tier": "OriginOS",
        "vendorScope": "vivo",
        "recommended": True,
        "title": "vivo / OriginOS 广告与预装",
        "titleEn": "vivo / OriginOS Bloat",
        "tip": "涵盖 vivo 快应用、日志分析、负一屏、全局热搜、Jovi 与锁屏画报；严格保护原子桌面、权限中心、电源管理（PEM）与推送。",
        "tipEn": "vivo Quick App, telemetry, feed shelf, global search, Jovi, and lockscreen magazine while locking Launcher, Permissions, PEM, and Push.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 300,
    },
    "16-honor-meizu-bloat.txt": {
        "id": "16",
        "icon": "link",
        "tier": "Magic / Flyme",
        "vendorScope": "honor-meizu",
        "recommended": True,
        "title": "荣耀 / 魅族 广告与快应用",
        "titleEn": "Honor / Meizu Bloat",
        "tip": "涵盖 MagicOS 与 Flyme 的快应用引擎、系统广告、负一屏、智慧搜索与杂志锁屏；严格保护桌面、管家、推送与 Magic 环多屏协同。",
        "tipEn": "MagicOS & Flyme Quick Apps, ads, feeds, search, and lockscreen magazines while strictly locking Launcher, System Manager, Push, and MagicRing.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 290,
    },
    "17-android-tv-bloat.txt": {
        "id": "17",
        "icon": "gamepad",
        "tier": "Android TV",
        "vendorScope": "tv",
        "recommended": True,
        "title": "Android TV / 电视广告与推荐流",
        "titleEn": "Android TV & Box Ads",
        "tip": "涵盖 Google TV 推荐流、小米电视广告核心/商城/画报、Samba TV ACR 追踪与索尼/TCL/海信推广组件；严格锁死电视桌面、设置与信号源。",
        "tipEn": "Google TV recommendations, Xiaomi TV ads, Samba ACR tracking, and Sony/TCL/Hisense promos while locking TV Launcher, Settings, and Chromecast.",
        "defaultAction": "auto",
        "allowedActions": ["auto", "freeze", "limit", "restore", "skip"],
        "estRamMb": 260,
    },
}

RECOMMENDED_REMOVABLE = {"com.oplus.tips", "com.heytap.health", "com.oplus.phonemanagerlite"}

TWEAKS_CATALOG = [
    {
        "id": "anim",
        "icon": "zap",
        "title": "动画提速 2×",
        "titleEn": "2× Faster Animations",
        "tip": "将窗口、页面切换与过渡动画速度提升一倍（0.5×），手感更利落跟手，同时保留顺滑过渡质感。",
        "tipEn": "Sets window, transition, and animator scales to 0.5x for crisper navigation without losing smooth feel.",
        "recommended": True,
    },
    {
        "id": "privacy-scan",
        "icon": "eye-off",
        "title": "深度隐私与安装提速",
        "titleEn": "Privacy & Fast Sideload",
        "tip": "一键关闭 8 项后台默认开关：Wi-Fi/蓝牙静默扫描、APK 上报与云端预扫描、系统稳定性计划、用户体验计划、推送统计与运营商改进计划。纯软开关，零副作用。",
        "tipEn": "Turns off 8 hidden background toggles: always-on Wi-Fi/BLE scan, APK upload & cloud pre-scan, stability/UX/carrier plans, and MCS stats upload.",
        "recommended": True,
    },
    {
        "id": "ad-quiet",
        "icon": "bell-off",
        "title": "推荐通知与画报静默",
        "titleEn": "Silence Feeds & Lockscreen",
        "tip": "关闭 ColorOS 系统推荐通知开关与锁屏画报触发开关，减少无关推荐打扰，随时可一键恢复。",
        "tipEn": "Disables ColorOS system recommendation notification status and lock-screen pictorial feed triggers. 100% reversible.",
        "recommended": True,
    },
    {
        "id": "tablet-multitask",
        "icon": "columns",
        "title": "全应用分屏与自由窗",
        "titleEn": "Force All-App Split Screen",
        "tip": "强制允许原本不支持分屏或横屏的应用进入多窗口和自由缩放，平板与大屏手机多任务必开。",
        "tipEn": "Allows non-resizable apps to open in split-screen and freeform floating windows.",
        "recommended": True,
    },
    {
        "id": "freezer",
        "icon": "snowflake",
        "title": "后台深度冻结",
        "titleEn": "Kernel App Freezer",
        "tip": "开启系统内核级缓存进程冻结，进入后台的应用暂停占用 CPU，显著降低待机耗电（重启后完全生效）。",
        "tipEn": "Enables Android kernel cgroup cached_apps_freezer to pause cached background CPU usage (takes full effect after reboot).",
        "recommended": True,
    },
    {
        "id": "touch",
        "icon": "pointer",
        "title": "触控提速",
        "titleEn": "Snappier Touch",
        "tip": "缩短长按识别时间（400ms → 250ms）与多击间隔，选字、长按菜单与手势响应更快。",
        "tipEn": "Tightens long-press (400ms -> 250ms) and multi-press timeouts for quicker text selection and menus.",
        "recommended": False,
    },
    {
        "id": "phantom",
        "icon": "terminal",
        "title": "解除进程限制",
        "titleEn": "Disable Phantom Killer",
        "tip": "解除 Android 对后台子进程数量的上限限制，防止 Termux、Linux 容器或本地开发服务被系统误杀。",
        "tipEn": "Disables Android 12+ Phantom Process Killer so Termux, SSH servers, and Linux containers stay alive.",
        "recommended": False,
    },
    {
        "id": "no-blur",
        "icon": "eye-off",
        "title": "关闭全局窗口模糊",
        "titleEn": "Disable Window Blurs",
        "tip": "关闭系统级实时高斯模糊渲染（disable_window_blurs=1），中端机与老旧安卓显著降低 GPU 负载与掉帧，全品牌通用。",
        "tipEn": "Turns off real-time system Gaussian window blurs (disable_window_blurs=1) to free GPU frames on mid-range and older Android devices.",
        "recommended": False,
    },
    {
        "id": "mobile-standby",
        "icon": "wifi",
        "title": "关闭移动数据常开",
        "titleEn": "Disable Always-On Cellular",
        "tip": "连接 Wi-Fi 时不再后台常驻蜂窝数据通道（mobile_data_always_on=0），降低双网待机功耗（切出 Wi-Fi 时约多 0.3 秒回连）。",
        "tipEn": "Stops keeping mobile data active in parallel while on Wi-Fi (mobile_data_always_on=0) to cut standby drain.",
        "recommended": True,
    },
    {
        "id": "force-peak-hz",
        "icon": "zap",
        "title": "强制全局高刷",
        "titleEn": "Force Peak Refresh Rate",
        "tip": "将最低刷新率同步至屏幕峰值刷新率（如 120Hz/144Hz），解决部分系统在浏览器或 App 内强锁 60Hz 的卡顿感（会小幅增加亮屏耗电，随时可还原）。",
        "tipEn": "Pins min_refresh_rate to the display's peak refresh rate (120/144Hz) to prevent apps clamping to 60Hz. Slightly increases active drain; 100% reversible.",
        "recommended": False,
    },
    {
        "id": "aggressive-doze",
        "icon": "snowflake",
        "title": "激进应用待机（Doze）",
        "titleEn": "Aggressive App Standby",
        "tip": "开启强制应用待机（forced_app_standby_enabled=1），长时间未打开的后台 App 自动进入深度休眠，改善息屏待机掉电。",
        "tipEn": "Enables forced Android App Standby Doze so idle background apps sleep deeper and burn less standby battery.",
        "recommended": True,
    },
]

PRESETS = {
    "conservative": {
        "name": "轻度净化",
        "nameEn": "Conservative",
        "icon": "shield-check",
        "recommended": False,
        "tip": "只停用各品牌广告遥测、众测日志与通用推广后台，保留全部系统特色功能（负一屏、助手、商店、互联等），零使用习惯变化。",
        "tipEn": "Only freezes telemetry, ads, beta logs, and universal promo stubs. Keeps every vendor feature intact with zero habit change.",
        "modules": {"01": "freeze", "02": "limit", "10": "auto", "11": "auto", "13": "auto"},
        "tweaks": ["anim", "privacy-scan", "ad-quiet", "tablet-multitask", "freezer", "mobile-standby"],
        "maintain": True,
    },
    "balanced": {
        "name": "日常推荐",
        "nameEn": "Daily Balanced",
        "icon": "sliders",
        "recommended": True,
        "tip": "全品牌主力机最平衡方案：自动命中当前设备（OPPO / 小米 / 三星 / vivo / 荣耀 / 魅族 / Pixel / 电视）的广告与资讯流组件，同时严格保护核心通信与系统体验。",
        "tipEn": "Best daily balance across all Android brands: automatically targets ad/feed bloat present on your ROM while protecting core features.",
        "modules": {"01": "freeze", "02": "limit", "03": "auto", "08": "auto", "10": "auto", "11": "auto", "13": "auto", "15": "auto", "16": "auto", "17": "auto"},
        "tweaks": ["anim", "privacy-scan", "ad-quiet", "tablet-multitask", "freezer", "mobile-standby", "aggressive-doze"],
        "maintain": True,
    },
    "aggressive": {
        "name": "极客纯净",
        "nameEn": "Minimalist",
        "icon": "flame",
        "recommended": False,
        "tip": "打造成极致纯净工具：额外停用自带商店、语音 AI、Bixby、游戏中心与生态互联；仍强制保护桌面、通话基带（手机）、手写笔、推送与支付鉴权。",
        "tipEn": "Maximum cleanliness: also disables stock stores, AI/Bixby assistants, game hubs, and vendor sync while strictly protecting Launcher, Telephony, Push, and Pay.",
        "modules": {
            "01": "freeze",
            "02": "limit",
            "03": "auto",
            "04": "auto",
            "05": "auto",
            "06": "auto",
            "07": "auto",
            "08": "auto",
            "10": "auto",
            "11": "auto",
            "12": "auto",
            "13": "auto",
            "14": "auto",
            "15": "auto",
            "16": "auto",
            "17": "auto",
        },
        "tweaks": ["anim", "privacy-scan", "ad-quiet", "tablet-multitask", "freezer", "touch", "mobile-standby", "aggressive-doze"],
        "maintain": True,
    },
}

PKG_RE = re.compile(r"^(#\s*)?([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)\s*(?:#\s*(.*))?$")

FRIENDLY_LABELS: dict[str, tuple[str, str]] = {
    "com.oplus.statistics.rom": ("用户体验统计", "UX Telemetry"),
    "com.oplus.metis": ("行为习惯收集", "Behavior Analytics"),
    "com.oplus.logtrial": ("OS 众测", "OS Beta Feedback"),
    "com.oplus.onetrace": ("OneTrace 日志", "OneTrace Logger"),
    "com.oplus.obrain": ("OBrain 日志", "OBrain Logger"),
    "com.oplus.powermonitor": ("耗电日志上报", "Power Log Reporter"),
    "com.oplus.qualityprotect": ("质量监控日志", "Quality Protect"),
    "com.oplus.lfeh": ("LFEH 日志", "LFEH Diagnostics"),
    "com.android.traceur": ("系统跟踪调试", "System Tracing"),
    "com.android.egg": ("系统彩蛋", "Android Easter Egg"),
    "com.oplus.upgradeguide": ("升级指南", "Upgrade Guide"),
    "com.coloros.operationManual": ("帮助与反馈", "Help & Manual"),
    "com.coloros.bootreg": ("开机向导", "Setup Wizard"),
    "com.oppo.instant.local.service": ("快应用派发", "Quick App Dispatch"),
    "com.ted.number": ("陌生号码识别", "Caller ID Lookup"),
    "com.oppo.ctautoregist": ("电信自注册", "Carrier Auto-Reg"),
    "com.oplus.beidouservice": ("北斗卫星消息", "Beidou Messaging"),
    "com.oplus.voice.crs": ("视频彩铃", "Video Ringback"),
    "com.coloros.remoteguardservice": ("远程守护", "Remote Guard"),
    "com.oplus.cosa": ("应用增强上报", "App Booster Telemetry"),
    "com.oplus.gleanerservice": ("智慧数据感知", "Gleaner Service"),
    "com.nearme.instant.platform": ("快应用中心", "Quick App Center"),
    "com.nearme.instant.card": ("快应用卡片", "Quick App Cards"),
    "com.heytap.openid": ("广告追踪 ID", "Ad Tracking ID"),
    "com.coloros.assistantscreen": ("负一屏", "Breeno Feed"),
    "com.heytap.browser": ("自带浏览器", "Stock Browser"),
    "com.heytap.quicksearchbox": ("桌面下拉搜索", "Global Search"),
    "com.oplus.dmp": ("融合搜索引擎", "Fusion Search"),
    "com.heytap.market": ("欢太商店", "App Market"),
    "com.heytap.speechassist": ("小布助手", "Breeno Assistant"),
    "com.oplus.ovoicemanager": ("语音核心", "Voice Core"),
    "com.oplus.ovoicemanager.wakeup": ("语音唤醒", "Voice Wake-up"),
    "com.coloros.colordirectservice": ("小布识屏", "Breeno Touch"),
    "com.coloros.sceneservice": ("小布建议", "Breeno Advice"),
    "com.oplus.aimemory": ("小布记忆", "AI Memory"),
    "com.oplus.aipaint": ("AI 妙绘", "AI Paint"),
    "com.oplus.aiwriter": ("AI 写作", "AI Writer"),
    "com.oplus.aiwidgets": ("智慧控件", "AI Widgets"),
    "com.oplus.deepthinker": ("深度思考引擎", "DeepThinker"),
    "com.oplus.aiunit": ("AI 底座（慎关）", "AI Unit Core (Caution)"),
    "com.oplus.games": ("游戏中心", "Game Space"),
    "com.coloros.video": ("自带视频", "Stock Video"),
    "com.coloros.karaoke": ("K 歌耳返", "Karaoke Audio"),
    "com.heytap.cloud": ("Oplus 云服务", "Oplus Cloud"),
    "com.coloros.findmyphone": ("查找设备", "Find My Device"),
    "com.oplus.vip": ("我的 OPPO", "My OPPO"),
    "com.oplus.remotecontrol": ("远控电脑", "Remote PC"),
    "com.oplus.owork": ("网页访问本机", "OWork"),
    "com.oplus.padconnect": ("跨屏互联", "Multi-Screen Connect"),
    "com.heytap.accessory": ("设备快连", "Quick Connect"),
    "com.oplus.devicehub": ("三方设备管理", "Device Hub"),
    "com.oplus.linker": ("跨端协同", "Oplus Linker"),
    "com.coloros.childrenspace": ("儿童模式", "Kids Space"),
    "com.coloros.digitalwellbeing": ("数字健康", "Digital Wellbeing"),
    "com.coloros.floatassistant": ("悬浮球", "Assistive Ball"),
    "com.coloros.codebook": ("系统密码本", "Codebook"),
    "com.coloros.smartlock": ("手表解锁", "Watch Unlock"),
    "com.coloros.accessibilityassistant": ("无障碍字幕", "Live Captions"),
    "com.google.ar.core": ("Google AR", "Google AR"),
    "com.microsoftsdk.crossdeviceservicebroker": ("连 Windows", "Link to Windows"),
    "com.oplus.tips": ("使用技巧", "Tips"),
    "com.heytap.health": ("欢太健康", "HeyTap Health"),
    "com.oplus.melody": ("无线耳机", "Wireless Earphones"),
    "com.oplus.wpslauncher": ("WPS 启动器", "WPS Launcher"),
    "com.oplus.phonemanagerlite": ("管家轻组件", "Phone Manager Lite"),
    "com.heytap.themestore": ("主题商店", "Theme Store"),
    "andes.oplus.documentsreader": ("文档查看", "Docs Viewer"),
    "com.coloros.alarmclock": ("时钟", "Clock"),
    "com.coloros.calculator": ("计算器", "Calculator"),
    "com.coloros.calendar": ("日历", "Calendar"),
    "com.coloros.filemanager": ("文件管理", "File Manager"),
    "com.coloros.note": ("便签", "Notes"),
    "com.coloros.ocrscanner": ("扫一扫", "Scanner"),
    "com.coloros.soundrecorder": ("录音", "Recorder"),
    "com.coloros.weather2": ("天气", "Weather"),
}


def short_labels(note: str, pkg: str) -> tuple[str, str]:
    if pkg in FRIENDLY_LABELS:
        return FRIENDLY_LABELS[pkg]
    s = re.sub(r"^\[[^\]]+\]\s*", "", note).strip()
    s = re.split(r"[（(]", s, maxsplit=1)[0].strip()
    if "/" in s:
        s = s.split("/", 1)[0].strip()
    fallback_en = pkg.rsplit(".", 1)[-1].replace("_", " ").title()
    return (s or fallback_en), fallback_en


def parse_profile_file(path: Path, include_commented: bool = False) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        s = raw.strip()
        if not s:
            continue
        m = PKG_RE.match(s)
        if not m:
            continue
        is_commented = bool(m.group(1))
        pkg = m.group(2)
        note = (m.group(3) or "").strip()
        label_zh, label_en = short_labels(note, pkg)
        if is_commented and not include_commented:
            if "默认保留" in note or "谨慎" in note or "aiunit" in pkg:
                items.append({
                    "pkg": pkg,
                    "label": label_zh,
                    "labelEn": label_en,
                    "note": note or pkg,
                    "defaultSelected": False,
                    "caution": True,
                    "recommended": False,
                })
            continue
        items.append({
            "pkg": pkg,
            "label": label_zh,
            "labelEn": label_en,
            "note": note or pkg,
            "defaultSelected": not is_commented,
            "caution": False,
            "recommended": pkg in RECOMMENDED_REMOVABLE,
        })
    return items


def parse_redline_file(path: Path) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    cur_group = "核心系统保护"
    for raw in path.read_text(encoding="utf-8").splitlines():
        s = raw.strip()
        if not s:
            continue
        if s.startswith("#"):
            txt = s.lstrip("#").strip()
            if txt and not txt.startswith("scripts/") and not txt.startswith("一旦命中"):
                cur_group = txt
            continue
        pkg = s.split("#", 1)[0].strip()
        if pkg:
            items.append({"pkg": pkg, "group": cur_group})
    return items


def parse_firmware_info() -> dict[str, str]:
    info: dict[str, str] = {}
    f = DATA_DIR / "opd2515-firmware-info.txt"
    if f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            if "=" in line:
                k, v = line.split("=", 1)
                info[k.strip()] = v.strip()
    return info


def build_catalog() -> dict[str, Any]:
    modules: list[dict[str, Any]] = []
    for fname, meta in MODULE_META.items():
        fpath = PROFILES_DIR / fname
        if not fpath.exists():
            continue
        pkgs = parse_profile_file(fpath, include_commented=bool(meta.get("includeCommentedPackages")))
        modules.append({
            "id": meta["id"],
            "icon": meta["icon"],
            "file": f"profiles/{fname}",
            "tier": meta["tier"],
            "vendorScope": meta.get("vendorScope", "oplus"),
            "recommended": bool(meta.get("recommended")),
            "title": meta["title"],
            "titleEn": meta.get("titleEn", meta["title"]),
            "tip": meta.get("tip", ""),
            "tipEn": meta.get("tipEn", meta.get("tip", "")),
            "defaultAction": meta["defaultAction"],
            "allowedActions": meta["allowedActions"],
            "estRamMb": meta["estRamMb"],
            "packages": pkgs,
        })

    redline = parse_redline_file(PROFILES_DIR / "redline-do-not-touch.txt")
    apps_file = PROFILES_DIR / "recommended-apps.json"
    recommended_apps = json.loads(apps_file.read_text(encoding="utf-8")) if apps_file.exists() else []
    return {
        "generatedAt": datetime.datetime.now().isoformat(timespec="seconds"),
        "baselineFirmware": parse_firmware_info(),
        "modules": modules,
        "redline": redline,
        "tweaks": TWEAKS_CATALOG,
        "presets": PRESETS,
        "recommendedApps": recommended_apps,
    }


def validate_and_save_plan(payload: dict[str, Any], catalog: dict[str, Any], device: dict[str, Any] | None = None) -> dict[str, Any]:
    allowed_actions = {"auto", "freeze", "limit", "suspend", "mute", "uninstall", "restore", "skip"}
    allowed_tweaks = {t["id"] for t in catalog["tweaks"]}
    redline_pkgs = {r["pkg"] for r in catalog["redline"]}
    if device and device.get("hasCellular"):
        redline_pkgs |= engine.CELLULAR_PROTECTED
    if device:
        redline_pkgs |= set(device.get("dynamicGuards") or [])

    known_pkgs: set[str] = {p["pkg"] for mod in catalog["modules"] for p in mod["packages"]}
    clean_pkg_ops: list[dict[str, str]] = []
    blocked_redline: list[str] = []
    for entry in payload.get("packageOps", []):
        pkg = str(entry.get("pkg", "")).strip()
        act = str(entry.get("action", "skip")).strip()
        if act == "skip" or act not in allowed_actions or pkg not in known_pkgs:
            continue
        if act != "restore" and pkg in redline_pkgs:
            blocked_redline.append(pkg)
            continue
        clean_pkg_ops.append({"pkg": pkg, "action": act, "module": str(entry.get("module", ""))})

    clean_tweaks = [t for t in payload.get("tweaks", []) if t in allowed_tweaks]
    maintain = bool(payload.get("maintain", False))
    maintain_dexopt = bool(payload.get("maintainDexopt", False))
    clean_apks = bool(payload.get("cleanApks", False))
    preset_base = str(payload.get("preset", "custom"))

    raw_dpi = str(payload.get("dpi") or "").strip()
    if raw_dpi in {"compact", "default", "large", "reset"}:
        clean_dpi = raw_dpi
    elif raw_dpi.isdigit() and 240 <= int(raw_dpi) <= 640:
        clean_dpi = raw_dpi
    else:
        clean_dpi = ""

    raw_gms = str(payload.get("gms") or "").strip()
    clean_gms = raw_gms if raw_gms in {"on", "off"} else ""

    raw_dns = str(payload.get("dns") or "").strip()
    clean_dns = raw_dns if raw_dns in {"auto", "off", "dns.alidns.com", "dns.adguard-dns.com"} else ""

    allowed_app_ids = {a["id"] for a in catalog.get("recommendedApps", [])}
    clean_install_apps = [a for a in payload.get("installApps", []) if a in allowed_app_ids]

    raw_qa = str(payload.get("quickAppMode") or "").strip()
    clean_qa = raw_qa if raw_qa in {"safe", "all"} else ""

    raw_tool = str(payload.get("toolAction") or "").strip()
    clean_tool = raw_tool if raw_tool in {"reapply", "restore-all", "wireless", "quickapp-off", "quickapp-off-all", "quickapp-on"} else ""

    SNAP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    plan = {
        "schemaVersion": 3,
        "submittedAt": datetime.datetime.now().isoformat(timespec="seconds"),
        "preset": preset_base,
        "packageOps": clean_pkg_ops,
        "blockedRedline": blocked_redline,
        "tweaks": clean_tweaks,
        "maintain": maintain,
        "maintainDexopt": maintain_dexopt,
        "cleanApks": clean_apks,
        "quickAppMode": clean_qa,
        "dpi": clean_dpi,
        "gms": clean_gms,
        "dns": clean_dns,
        "installApps": clean_install_apps,
        "toolAction": clean_tool,
        "notes": str(payload.get("notes", ""))[:300],
    }

    latest_file = SNAP_DIR / "approved-plan.json"
    archive_file = SNAP_DIR / f"approved-plan-{ts}.json"
    text = json.dumps(plan, ensure_ascii=False, indent=2) + "\n"
    latest_file.write_text(text, encoding="utf-8")
    archive_file.write_text(text, encoding="utf-8")

    return {
        "ok": True,
        "savedTo": str(latest_file.relative_to(ROOT_DIR)),
        "archive": str(archive_file.relative_to(ROOT_DIR)),
        "summary": {
            "packageOpsCount": len(clean_pkg_ops),
            "tweaksCount": len(clean_tweaks),
            "installAppsCount": len(clean_install_apps),
            "maintain": maintain,
            "maintainDexopt": maintain_dexopt,
            "cleanApks": clean_apks,
            "quickAppMode": clean_qa,
            "dpi": clean_dpi,
            "gms": clean_gms,
            "dns": clean_dns,
            "toolAction": clean_tool,
            "blockedRedline": blocked_redline,
        },
        "plan": plan,
    }


def make_handler(port: int, default_serial: str | None, wait_event: threading.Event | None, plan_holder: dict[str, Any]):
    state_lock = threading.Lock()
    jobs_lock = threading.Lock()
    adb_install_lock = threading.Lock()
    cache: dict[str, Any] = {"catalog": None, "device": None, "serial": default_serial}
    jobs: dict[str, dict[str, Any]] = {}
    session_token = secrets.token_hex(24)

    allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    allowed_origins = {f"http://127.0.0.1:{port}", f"http://localhost:{port}"}

    def resolve_serial(req_serial: str | None) -> str | None:
        if req_serial:
            online = {d["serial"] for d in engine.list_adb_devices()}
            if req_serial in online:
                return req_serial
        return cache["serial"] or default_serial

    def get_state(refresh: bool = False, req_serial: str | None = None) -> dict[str, Any]:
        with state_lock:
            changed_serial = bool(req_serial and req_serial != cache["serial"])
            if changed_serial:
                cache["serial"] = req_serial
            if refresh or cache["catalog"] is None:
                cache["catalog"] = build_catalog()
            if refresh or changed_serial or cache["device"] is None:
                cache["device"] = engine.collect_live_device_state(serial=cache["serial"])
                if cache["device"].get("activeSerial"):
                    cache["serial"] = cache["device"]["activeSerial"]
            return {"mode": "local", "catalog": cache["catalog"], "device": cache["device"]}

    def push_job_event(job_id: str, event: dict[str, Any]) -> None:
        with jobs_lock:
            j = jobs.get(job_id)
            if not j:
                return
            j["history"].append(event)
            for q in list(j["subscribers"]):
                q.put(event)

    def spawn_native_job(kind: str, runner, target_serial: str | None, extra_meta: dict[str, Any] | None = None) -> str:
        job_id = secrets.token_hex(8)
        with jobs_lock:
            jobs[job_id] = {"id": job_id, "kind": kind, "done": False, "history": [], "subscribers": []}

        def worker() -> None:
            started = time.time()
            before = engine.quick_benchmark_probe(serial=target_serial)
            push_job_event(job_id, {"type": "start", "kind": kind, "before": before, "pct": 6, **(extra_meta or {})})

            def emit(line: str, pct: int) -> None:
                push_job_event(job_id, {"type": "log", "line": line, "pct": pct})

            res = {"ok": False, "rollbackFiles": []}
            try:
                res = runner(emit)
            except Exception as exc:
                emit(f"[ERROR] {exc}", 94)

            time.sleep(0.8)
            after = engine.quick_benchmark_probe(serial=target_serial)
            fresh = get_state(refresh=True, req_serial=target_serial)
            dev = fresh.get("device") or {}
            props = dev.get("props") or {}
            report = {
                "ok": bool(res.get("ok")),
                "kind": kind,
                "durationSec": round(time.time() - started, 1),
                "before": before,
                "after": after,
                "memDeltaMb": after["memAvailableMb"] - before["memAvailableMb"],
                "disabledDelta": after["disabledCount"] - before["disabledCount"],
                "crashesAfter": after["crashCount"],
                "rollbackFiles": res.get("rollbackFiles") or [],
                "deviceModel": props.get("market_name") or props.get("model", "Android Device"),
                "osVersion": props.get("coloros", ""),
                "osDisplay": dev.get("osDisplay", ""),
                "timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
            }
            push_job_event(job_id, {"type": "done", "pct": 100, "report": report})
            with jobs_lock:
                if job_id in jobs:
                    jobs[job_id]["done"] = True

        threading.Thread(target=worker, daemon=True).start()
        return job_id

    threading.Thread(target=lambda: get_state(refresh=True), daemon=True).start()

    class CompanionHandler(SimpleHTTPRequestHandler):
        extensions_map = {
            **SimpleHTTPRequestHandler.extensions_map,
            ".woff2": "font/woff2",
            ".svg": "image/svg+xml",
            ".ico": "image/x-icon",
            ".webmanifest": "application/manifest+json",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
        }

        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(WEB_DIR), **kwargs)

        def log_message(self, format: str, *args: Any) -> None:
            sys.stderr.write(f"[ui_server] {self.address_string()} - {format % args}\n")

        def _is_local_host(self) -> bool:
            return (self.headers.get("Host") or "").strip().lower() in allowed_hosts

        def _check_mutation_security(self) -> bool:
            if not self._is_local_host():
                self.send_json({"ok": False, "error": "Forbidden host"}, HTTPStatus.FORBIDDEN)
                return False
            origin = (self.headers.get("Origin") or "").strip().lower()
            if origin and origin not in allowed_origins:
                self.send_json({"ok": False, "error": "Forbidden origin"}, HTTPStatus.FORBIDDEN)
                return False
            tok = (self.headers.get("X-CleanYourDroid-Token") or self.headers.get("X-Oplus-Token") or "").strip()
            if not tok or not secrets.compare_digest(tok, session_token):
                self.send_json({"ok": False, "error": "Invalid session token"}, HTTPStatus.FORBIDDEN)
                return False
            return True

        def send_json(self, obj: Any, status: int = HTTPStatus.OK) -> None:
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def read_json_body(self, max_bytes: int = 300_000) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > max_bytes:
                raise ValueError("Invalid payload size")
            return json.loads(self.rfile.read(length).decode("utf-8"))

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            qs = parse_qs(parsed.query)
            req_serial = (qs.get("serial", [""])[0] or "").strip() or None

            if parsed.path == "/api/health":
                if not self._is_local_host():
                    self.send_json({"ok": False, "error": "Forbidden host"}, HTTPStatus.FORBIDDEN)
                    return
                origin = (self.headers.get("Origin") or "").strip().lower()
                if origin and origin not in allowed_origins:
                    self.send_json({"ok": False, "error": "Forbidden origin"}, HTTPStatus.FORBIDDEN)
                    return
                self.send_json({"ok": True, "mode": "local", "csrfToken": session_token, "adbBin": engine.find_adb_binary()})
                return

            if parsed.path == "/api/state":
                refresh = qs.get("refresh", ["0"])[0] in ("1", "true", "yes")
                self.send_json(get_state(refresh=refresh, req_serial=req_serial))
                return

            if parsed.path == "/api/device-report":
                if not self._is_local_host():
                    self.send_json({"ok": False, "error": "Forbidden host"}, HTTPStatus.FORBIDDEN)
                    return
                res = engine.build_anonymized_device_report(serial=resolve_serial(req_serial))
                self.send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/match":
                if not self._is_local_host():
                    self.send_json({"ok": False, "error": "Forbidden host"}, HTTPStatus.FORBIDDEN)
                    return
                res = engine.match_device_packages(serial=resolve_serial(req_serial))
                self.send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/screencap":
                if not self._is_local_host():
                    self.send_json({"ok": False, "error": "Forbidden host"}, HTTPStatus.FORBIDDEN)
                    return
                rc, png_bytes = engine.run_adb_bytes(["exec-out", "screencap", "-p"], serial=resolve_serial(req_serial), timeout=12)
                if rc != 0 or not png_bytes.startswith(b"\x89PNG"):
                    self.send_json({"ok": False, "error": "Failed to capture device screen"}, HTTPStatus.BAD_GATEWAY)
                    return
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(png_bytes)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(png_bytes)
                return

            m_job = re.match(r"^/api/jobs/([a-f0-9]{16})/stream$", parsed.path)
            if m_job:
                job_id = m_job.group(1)
                with jobs_lock:
                    j = jobs.get(job_id)
                    if not j:
                        self.send_json({"ok": False, "error": "Job not found"}, HTTPStatus.NOT_FOUND)
                        return
                    q: queue.Queue[dict[str, Any]] = queue.Queue()
                    for ev in j["history"]:
                        q.put(ev)
                    j["subscribers"].append(q)
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "keep-alive")
                self.end_headers()
                try:
                    while True:
                        try:
                            ev = q.get(timeout=20)
                        except queue.Empty:
                            self.wfile.write(b": keepalive\n\n")
                            self.wfile.flush()
                            continue
                        self.wfile.write(f"data: {json.dumps(ev, ensure_ascii=False)}\n\n".encode("utf-8"))
                        self.wfile.flush()
                        if ev.get("type") == "done":
                            break
                except (BrokenPipeError, ConnectionResetError):
                    pass
                finally:
                    with jobs_lock:
                        j2 = jobs.get(job_id)
                        if j2 and q in j2["subscribers"]:
                            j2["subscribers"].remove(q)
                return

            super().do_GET()

        def do_POST(self) -> None:
            parsed = urlparse(self.path)

            if parsed.path == "/api/plan":
                if not self._check_mutation_security():
                    return
                try:
                    payload = self.read_json_body()
                    st = get_state(refresh=False)
                    result = validate_and_save_plan(payload, st["catalog"], st["device"])
                    plan_holder["result"] = result
                    self.send_json(result)
                    if wait_event is not None:
                        wait_event.set()
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/execute":
                if not self._check_mutation_security():
                    return
                try:
                    payload = self.read_json_body()
                    target_serial = resolve_serial(payload.get("serial"))
                    st = get_state(refresh=False, req_serial=target_serial)
                    if not (st.get("device") or {}).get("connected"):
                        self.send_json({"ok": False, "error": "No authorized ADB device connected"}, HTTPStatus.BAD_REQUEST)
                        return
                    saved = validate_and_save_plan(payload, st["catalog"], st["device"])
                    plan = saved["plan"]
                    job_id = spawn_native_job(
                        "execute",
                        lambda emit: engine.execute_plan_native(plan, target_serial, emit, dry_run=False),
                        target_serial,
                        {"summary": saved["summary"]},
                    )
                    self.send_json({"ok": True, "jobId": job_id, "savedTo": saved["savedTo"], "summary": saved["summary"]})
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/snapshot":
                if not self._check_mutation_security():
                    return
                try:
                    payload = self.read_json_body()
                    target_serial = resolve_serial(payload.get("serial"))
                    res = engine.create_snapshot(serial=target_serial)
                    if res.get("ok"):
                        get_state(refresh=True, req_serial=target_serial)
                    res["snapshots"] = engine.list_local_snapshots()
                    self.send_json(res)
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/rollback":
                if not self._check_mutation_security():
                    return
                try:
                    payload = self.read_json_body()
                    fname = str(payload.get("file") or "").strip()
                    if not engine.SAFE_ROLLBACK_RE.match(fname):
                        self.send_json({"ok": False, "error": "Invalid rollback filename"}, HTTPStatus.BAD_REQUEST)
                        return
                    target = (SNAP_DIR / fname).resolve()
                    if target.parent != SNAP_DIR.resolve() or not target.exists():
                        self.send_json({"ok": False, "error": "Rollback snapshot not found"}, HTTPStatus.NOT_FOUND)
                        return
                    target_serial = resolve_serial(payload.get("serial"))
                    job_id = spawn_native_job(
                        "rollback",
                        lambda emit: engine.execute_rollback_native(fname, target_serial, emit),
                        target_serial,
                        {"file": fname},
                    )
                    self.send_json({"ok": True, "jobId": job_id, "file": fname})
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/onboarding/open":
                if not self._check_mutation_security():
                    return
                try:
                    payload = self.read_json_body()
                    target = str(payload.get("target") or "").strip()
                    if target not in ONBOARDING_INTENTS:
                        self.send_json({"ok": False, "error": "Unsupported target"}, HTTPStatus.BAD_REQUEST)
                        return
                    rc, out = engine.run_adb(ONBOARDING_INTENTS[target], serial=resolve_serial(payload.get("serial")), timeout=8)
                    self.send_json({"ok": rc == 0, "output": out[:200]})
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/onboarding/install-adb":
                if not self._check_mutation_security():
                    return
                try:
                    with adb_install_lock:
                        res = engine.install_official_adb(force=False)
                    if res.get("ok"):
                        st = get_state(refresh=True)
                        res["connectionStatus"] = (st.get("device") or {}).get("connectionStatus", "no-device")
                    self.send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_GATEWAY)
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/apk/install":
                if not self._check_mutation_security():
                    return
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                    if length <= 128 or length > MAX_APK_UPLOAD_BYTES:
                        self.send_json({"ok": False, "error": "Invalid APK file size"}, HTTPStatus.BAD_REQUEST)
                        return
                    raw_name = unquote(self.headers.get("X-Filename") or "upload.apk")
                    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(raw_name).name)
                    if not safe_name.lower().endswith(".apk"):
                        self.send_json({"ok": False, "error": "Only .apk files are supported"}, HTTPStatus.BAD_REQUEST)
                        return
                    target_serial = resolve_serial(self.headers.get("X-Device-Serial"))
                    upload_dir = SNAP_DIR / "apk-uploads"
                    upload_dir.mkdir(parents=True, exist_ok=True)
                    tmp_path = upload_dir / f"{secrets.token_hex(6)}-{safe_name}"
                    remaining = length
                    magic = b""
                    with open(tmp_path, "wb") as f:
                        while remaining > 0:
                            chunk = self.rfile.read(min(65536, remaining))
                            if not chunk:
                                break
                            if len(magic) < 4:
                                magic += chunk[: 4 - len(magic)]
                            f.write(chunk)
                            remaining -= len(chunk)
                    if magic[:4] != b"PK\x03\x04":
                        tmp_path.unlink(missing_ok=True)
                        self.send_json({"ok": False, "error": "Not a valid APK archive"}, HTTPStatus.BAD_REQUEST)
                        return
                    rc, out = engine.run_adb(["install", "-r", str(tmp_path)], serial=target_serial, timeout=180)
                    tmp_path.unlink(missing_ok=True)
                    ok = (rc == 0) and ("Success" in out)
                    if ok:
                        get_state(refresh=True, req_serial=target_serial)
                    self.send_json({"ok": ok, "filename": safe_name, "output": out[:300]})
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            if parsed.path == "/api/third-party/action":
                if not self._check_mutation_security():
                    return
                try:
                    payload = self.read_json_body()
                    pkg = str(payload.get("pkg") or "").strip()
                    action = str(payload.get("action") or "").strip()
                    target_serial = resolve_serial(payload.get("serial"))
                    if not engine.STRICT_PKG_RE.match(pkg) or action not in {"force-stop", "clear-cache", "backup-apk", "uninstall"}:
                        self.send_json({"ok": False, "error": "Invalid package or action"}, HTTPStatus.BAD_REQUEST)
                        return
                    st = get_state(refresh=False, req_serial=target_serial)
                    dev = st.get("device") or {}
                    if not dev.get("connected"):
                        self.send_json({"ok": False, "error": "Device not connected"}, HTTPStatus.BAD_REQUEST)
                        return
                    tp_pkgs = {a["pkg"] for a in dev.get("thirdPartyApps") or []}
                    protected = set(dev.get("dynamicGuards") or []) | {r["pkg"] for r in st["catalog"]["redline"]}
                    if pkg not in tp_pkgs:
                        self.send_json({"ok": False, "error": "Only user-installed third-party apps are allowed here"}, HTTPStatus.FORBIDDEN)
                        return
                    if action == "uninstall" and pkg in protected:
                        self.send_json({"ok": False, "error": "Active role app is protected from uninstall"}, HTTPStatus.FORBIDDEN)
                        return

                    if action == "force-stop":
                        rc, out = engine.run_adb(["shell", "am", "force-stop", pkg], serial=target_serial, timeout=10)
                        get_state(refresh=True, req_serial=target_serial)
                        self.send_json({"ok": rc == 0, "pkg": pkg, "action": action, "output": out})
                        return

                    if action == "clear-cache":
                        rc, out = engine.run_adb(["shell", "pm", "clear", "--user", "0", "--cache-only", pkg], serial=target_serial, timeout=15)
                        self.send_json({"ok": rc == 0 and "Success" in out, "pkg": pkg, "action": action, "output": out})
                        return

                    if action == "backup-apk":
                        rc, p_out = engine.run_adb(["shell", "pm", "path", "--user", "0", pkg], serial=target_serial, timeout=10)
                        paths = [l.replace("package:", "").strip() for l in p_out.splitlines() if l.startswith("package:")]
                        if rc != 0 or not paths:
                            self.send_json({"ok": False, "error": "Could not locate APK path on device"}, HTTPStatus.BAD_GATEWAY)
                            return
                        backup_dir = SNAP_DIR / "apk-backups"
                        backup_dir.mkdir(parents=True, exist_ok=True)
                        ts = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
                        if len(paths) == 1:
                            dest = backup_dir / f"{pkg}-{ts}.apk"
                            rc2, out2 = engine.run_adb(["pull", paths[0], str(dest)], serial=target_serial, timeout=120)
                            size_mb = round(dest.stat().st_size / (1024 * 1024), 1) if dest.exists() else 0
                            self.send_json({"ok": rc2 == 0 and dest.exists(), "savedTo": str(dest.relative_to(ROOT_DIR)), "sizeMb": size_mb, "splitCount": 1, "output": out2[:200]})
                        else:
                            dest_dir = backup_dir / f"{pkg}-{ts}"
                            dest_dir.mkdir(parents=True, exist_ok=True)
                            ok_all = True
                            total_bytes = 0
                            for idx, ap in enumerate(paths):
                                dst = dest_dir / (Path(ap).name or f"split_{idx}.apk")
                                rc2, _ = engine.run_adb(["pull", ap, str(dst)], serial=target_serial, timeout=120)
                                if rc2 != 0 or not dst.exists():
                                    ok_all = False
                                else:
                                    total_bytes += dst.stat().st_size
                            self.send_json({"ok": ok_all, "savedTo": str(dest_dir.relative_to(ROOT_DIR)), "sizeMb": round(total_bytes / (1024 * 1024), 1), "splitCount": len(paths)})
                        return

                    if action == "uninstall":
                        rc, out = engine.run_adb(["shell", "pm", "uninstall", "--user", "0", pkg], serial=target_serial, timeout=20)
                        ok = rc == 0 and "Success" in out
                        if ok:
                            get_state(refresh=True, req_serial=target_serial)
                        self.send_json({"ok": ok, "pkg": pkg, "action": action, "output": out[:200]})
                        return
                except Exception as exc:
                    self.send_json({"ok": False, "error": str(exc)}, HTTPStatus.BAD_REQUEST)
                return

            self.send_json({"ok": False, "error": "Not found"}, HTTPStatus.NOT_FOUND)

    return CompanionHandler


def print_cross_platform_doctor(serial: str | None) -> int:
    d = engine.collect_live_device_state(serial=serial)
    if not d.get("connected"):
        status = d.get("connectionStatus", "no-device")
        print("============================================================")
        print("  CleanYourDroid — Connection & Environment Diagnostics")
        print("============================================================")
        print(f"  Host OS    : {d.get('hostOs', 'unknown')}")
        print(f"  ADB Ready  : {d.get('adbReady', False)} ({d.get('adbBin', 'adb')})")
        print(f"  Status     : {status}")
        if status == "adb-missing":
            print("  Next Step  : Run `python3 scripts/ui_server.py --install-adb` to fetch official Google Platform-Tools (~6 MB).")
        elif status == "unauthorized":
            print("  Next Step  : Unlock device screen and tap 'Allow USB debugging' (check 'Always allow').")
        else:
            print("  Next Step  : Connect USB cable, enable Developer Options -> USB Debugging on device, then re-run --doctor.")
        return 1
    p = d["props"]
    b = d["battery"]
    print("============================================================")
    print("  CleanYourDroid — Cross-Platform Live Health Report")
    print("============================================================")
    print(f"  Host OS    : {d.get('hostOs', 'unknown')} (ADB: {d.get('adbBin', 'adb')})")
    print(f"  Device     : {p.get('market_name') or p.get('model')} ({p.get('brand')} {p.get('model')} | {d['formFactor']})")
    print(f"  System     : {d.get('osDisplay') or ('Android ' + str(p.get('android')))} / Android {p.get('android')} (SDK {p.get('sdk')} | vendor={d.get('vendorFamily', 'aosp')})")
    if d.get("isOplus"):
        print(f"  PermMonitor: persist.sys.permission.enable={p.get('perm_monitor')}")
        if p.get("perm_monitor") != "false":
            print("  Unlock Hint: Run `python3 scripts/ui_server.py --open-settings locale` -> switch to English -> enable 'Disable system optimization'.")
    elif d.get("vendorFamily") == "xiaomi":
        print("  Xiaomi Hint: If writes fail, enable 'USB debugging (Security settings)' in Developer options.")
    else:
        print("  Permissions: Standard Android USB Debugging ready")
    print(f"  Memory     : {d['memory']['availableMb']} MB avail / {d['memory']['totalMb']} MB total")
    print(f"  Storage    : {d['disk'].get('avail', '?')} free / {d['disk'].get('size', '?')} ({d['disk'].get('pct', '?')} used)")
    print(f"  Battery    : {b.get('level')}% | SOH={b.get('soh')}% | {b.get('chargeCounterMah')} mAh | {b.get('powerW')} W | {b.get('tempC')}°C")
    print(f"  Packages   : total={d['counts'].get('total')} | system={d['counts'].get('system')} | 3rd-party={d['counts'].get('third_party')} | disabled={d['counts'].get('disabled')}")
    print(f"  ActiveTwks : {', '.join(d.get('activeTweaks') or []) or '(none)'}")
    print(f"  Guards     : dynamic={len(d['dynamicGuards'])} | cellular={len(d['cellularGuards'])}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="CleanYourDroid — Cross-Platform Companion Server & CLI (Win/Mac/Linux)")
    parser.add_argument("--port", type=int, default=8765, help="Localhost port (default: 8765)")
    parser.add_argument("--serial", type=str, default=os.environ.get("ADB_SERIAL"), help="Target ADB serial")
    parser.add_argument("--export-static", action="store_true", help="Export web/catalog.json and exit")
    parser.add_argument("--install-adb", action="store_true", help="Download official Google Platform-Tools (~6 MB) into local-snapshots/platform-tools/")
    parser.add_argument("--doctor", action="store_true", help="Print cross-platform live health report and exit")
    parser.add_argument("--match", action="store_true", help="Audit all installed system packages against redlines, 17 curated profiles, and ad/telemetry heuristics")
    parser.add_argument("--match-file", type=str, default="", help="Offline audit against a saved `pm list packages` text file")
    parser.add_argument("--quickapp", choices=["status", "off", "off-all", "on"], default="", help="Inspect, safely suspend, or restore cross-brand Quick App frameworks (add --execute to apply)")
    parser.add_argument("--export-device-report", action="store_true", help="Print anonymized Markdown device compatibility report and exit")
    parser.add_argument("--open-settings", choices=["locale", "developer", "about"], default="", help="Launch a Settings screen on the connected device via ADB")
    parser.add_argument("--tool", choices=["reapply", "restore-all", "wireless", "quickapp-off", "quickapp-off-all", "quickapp-on"], default="", help="Run a cross-platform maintenance tool (default DRY-RUN unless --execute)")
    parser.add_argument("--run-plan", type=str, default="", help="Execute an approved-plan.json natively in Python")
    parser.add_argument("--execute", action="store_true", help="Actually apply changes with --run-plan or --tool (default DRY-RUN)")
    parser.add_argument("--open", action="store_true", help="Open browser automatically")
    parser.add_argument("--wait-plan", action="store_true", help="Exit and print JSON once user submits a plan")
    args = parser.parse_args()

    if args.install_adb:
        res = engine.install_official_adb(force=False)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0 if res.get("ok") else 1

    if args.open_settings:
        rc, out = engine.run_adb(ONBOARDING_INTENTS[args.open_settings], serial=args.serial, timeout=8)
        if rc == 0:
            print(f"Opened device settings: {args.open_settings}")
            return 0
        print(f"Error opening device settings ({args.open_settings}): {out}", file=sys.stderr)
        return 1

    if args.doctor:
        return print_cross_platform_doctor(args.serial)

    if args.match or args.match_file:
        rep = engine.match_device_packages(serial=args.serial, pkg_file=args.match_file or None)
        if not rep.get("ok"):
            print(f"Error: {rep.get('error')}", file=sys.stderr)
            return 1
        print(rep["markdown"])
        return 0

    if args.quickapp:
        if args.quickapp == "status":
            d = engine.collect_live_device_state(serial=args.serial)
            if not d.get("connected"):
                print(f"Error: {d.get('error', 'No connected Android device')}", file=sys.stderr)
                return 1
            qas = d.get("quickApps") or []
            if not qas:
                print("No Quick App components detected on this device.")
                return 0
            print(f"Detected {len(qas)} Quick App component(s):")
            for qa in qas:
                st = "SUSPENDED" if qa["suspended"] else ("DISABLED" if qa["disabled"] else ("RUNNING" if qa["runningMb"] > 0 else "ACTIVE"))
                safe_tag = "safe" if qa["safeDefault"] else "kept-by-default (parcel cards)"
                print(f"  - {qa['pkg']} ({qa['name']}) | {st} | {qa['runningMb']} MB | {safe_tag}")
            return 0
        plan = {
            "preset": "tool",
            "toolAction": f"quickapp-{args.quickapp}",
            "packageOps": [],
            "tweaks": [],
            "maintain": False,
            "maintainDexopt": False,
            "cleanApks": False,
            "dpi": "",
            "gms": "",
            "dns": "",
            "installApps": [],
        }
        res = engine.execute_plan_native(plan, args.serial, lambda line, _pct: print(line, flush=True), dry_run=not args.execute)
        return 0 if res.get("ok") else 1

    if args.export_device_report:
        rep = engine.build_anonymized_device_report(serial=args.serial)
        if not rep.get("ok"):
            print(f"Error: {rep.get('error')}", file=sys.stderr)
            return 1
        print(rep["markdown"])
        return 0

    if args.tool:
        plan = {
            "preset": "tool",
            "toolAction": args.tool,
            "packageOps": [],
            "tweaks": [],
            "maintain": False,
            "maintainDexopt": False,
            "cleanApks": False,
            "dpi": "",
            "gms": "",
            "dns": "",
            "installApps": [],
        }
        res = engine.execute_plan_native(plan, args.serial, lambda line, _pct: print(line, flush=True), dry_run=not args.execute)
        return 0 if res.get("ok") else 1

    if args.run_plan:
        plan_path = Path(args.run_plan)
        if not plan_path.exists():
            print(f"Error: plan file not found: {plan_path}", file=sys.stderr)
            return 1
        plan = json.loads(plan_path.read_text(encoding="utf-8"))
        res = engine.execute_plan_native(plan, args.serial, lambda line, _pct: print(line, flush=True), dry_run=not args.execute)
        return 0 if res.get("ok") else 1

    WEB_DIR.mkdir(parents=True, exist_ok=True)
    catalog = build_catalog()
    (WEB_DIR / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.export_static:
        print(f"Exported static catalog to {WEB_DIR / 'catalog.json'} ({len(catalog['modules'])} modules, {len(catalog['redline'])} redline)")
        return 0

    wait_event = threading.Event() if args.wait_plan else None
    plan_holder: dict[str, Any] = {}
    handler_cls = make_handler(args.port, args.serial, wait_event, plan_holder)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler_cls)
    url = f"http://127.0.0.1:{args.port}/"
    print(f"CleanYourDroid Companion UI running at {url} (ADB: {engine.find_adb_binary()})", flush=True)
    print(f"Binding strictly to 127.0.0.1:{args.port} (localhost only, Origin + CSRF token protected, cross-platform native)", flush=True)

    if args.open:
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    if wait_event is not None:
        t = threading.Thread(target=server.serve_forever, daemon=True)
        t.start()
        try:
            wait_event.wait()
            print(json.dumps(plan_holder.get("result", {}), ensure_ascii=False, indent=2), flush=True)
        except KeyboardInterrupt:
            pass
        finally:
            server.shutdown()
            server.server_close()
    else:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
