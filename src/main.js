import { createPanel, showToast } from "./ui.js";

export function setCategories(v) {
  CATEGORIES = v;
}
export function setBlockKeywords(v) {
  BLOCK_KEYWORDS = v;
}
export function setOnlyVideo(v) {
  ONLY_VIDEO = v;
}
export function setOnlyVideoScope(v) {
  ONLY_VIDEO_SCOPE = v;
}
export function setBlockLinks(v) {
  BLOCK_LINKS = v;
}
export function setLinkWhitelist(v) {
  LINK_WHITELIST = v;
}
export function setGlobalUpdateSyncStatusUI(v) {
  globalUpdateSyncStatusUI = v;
}
export function setGlobalRenderAll(v) {
  globalRenderAll = v;
}
export function setGlobalToggleVideo(v) {
  globalToggleVideo = v;
}
export function setGlobalToggleLinks(v) {
  globalToggleLinks = v;
}

export {
  DEFAULT_CATEGORIES,
  STORAGE_KEY_FAB_POS,
  getActiveKeywords,
  scheduleAutoPush,
  saveCategories,
  saveOnlyVideoSetting,
  saveOnlyVideoScopeSetting,
  saveBlockLinksSetting,
  saveLinkWhitelist,
  scan,
  getSyncSettings,
  saveSyncSettings,
  pushToJsonBin,
  pullFromJsonBin,
  parseAndApplyConfig,
  generateConfigJSON,
};

console.log("🚀 XFilter successfully updated to v3.0.4 from GitHub!");

// =========================================================
// =========================================================
// 常量与默认分类配置
// =========================================================
const DEFAULT_CATEGORIES = [
  {
    name: "Ad",
    scope: "all",
    enabled: true,
    keywords: [
      "$DRAFTBULL",
      "比她好看的没她骚比她骚的没她好看",
      "比我好看的没我骚",
      "飞机",
      "兼职",
      "门槛",
      "米",
      "裙",
      "私信",
      "同城",
      "置顶",
      "主页",
    ],
  },
  {
    name: "NameFilter",
    scope: "author",
    enabled: true,
    keywords: ["🍑", "👄", "💋", "点我", "约", "约P"],
  },
];

const STORAGE_KEY_CATEGORIES = "x_video_filter_categories_v3";
const STORAGE_KEY_CATEGORIES_OLD = "x_video_filter_categories_v2";
const STORAGE_KEY_KEYWORDS = "x_video_filter_keywords";
const STORAGE_KEY_ONLY_VIDEO = "x_video_filter_only_video";
const STORAGE_KEY_ONLY_VIDEO_SCOPE = "x_video_filter_only_video_scope";
const STORAGE_KEY_BLOCK_LINKS = "x_video_filter_block_links";
const STORAGE_KEY_LINK_WHITELIST = "x_video_filter_link_whitelist";
const STORAGE_KEY_FAB_POS = "x_video_filter_fab_pos";
const STORAGE_KEY_SYNC_SETTINGS = "x_video_filter_sync_settings";

function getSyncSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_SYNC_SETTINGS);
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        apiKey: parsed.apiKey || "",
        binId: parsed.binId || "",
        lastSyncTime: parsed.lastSyncTime || "",
        autoSync: Boolean(parsed.autoSync),
      };
    }
  } catch (e) {}
  return { apiKey: "", binId: "", lastSyncTime: "", autoSync: false };
}

function saveSyncSettings(settings) {
  try {
    const current = getSyncSettings();
    const updated = { ...current, ...settings };
    localStorage.setItem(STORAGE_KEY_SYNC_SETTINGS, JSON.stringify(updated));
    return updated;
  } catch (e) {}
}

// =========================================================
// 关键词排序与分类存取
// =========================================================
function sortKeywords(keywords) {
  if (!Array.isArray(keywords)) return [];
  return [...keywords].sort((a, b) =>
    a.localeCompare(b, "zh-Hans-CN", { sensitivity: "base", numeric: true }),
  );
}

function getCategories() {
  try {
    // 1. 读取 v3 (无 id，以 name 为标识)
    let saved = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (!saved) {
      // 兼容迁移 v2
      saved = localStorage.getItem(STORAGE_KEY_CATEGORIES_OLD);
    }

    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return saveCategories(parsed);
      }
    }

    // 兼容旧版扁平关键词迁移
    const legacySaved = localStorage.getItem(STORAGE_KEY_KEYWORDS);
    if (legacySaved) {
      const legacyList = JSON.parse(legacySaved);
      if (Array.isArray(legacyList)) {
        const defaultKwSet = new Set(
          DEFAULT_CATEGORIES.flatMap((c) => c.keywords),
        );
        const customKws = legacyList.filter((k) => !defaultKwSet.has(k));
        const initial = DEFAULT_CATEGORIES.map((c) => {
          if (c.name === "自定义") {
            return { ...c, keywords: sortKeywords(customKws) };
          }
          return {
            ...c,
            keywords: sortKeywords(
              c.keywords.filter((k) => legacyList.includes(k)),
            ),
          };
        });
        return saveCategories(initial);
      }
    }
  } catch (e) {
    console.error("[X-Filter] 读取分类配置失败:", e);
  }
  return saveCategories(DEFAULT_CATEGORIES);
}

let isApplyingRemote = false;
let isAutoSyncing = false;
let autoPushTimer = null;
let globalUpdateSyncStatusUI = null;
let globalRenderAll = null;
let globalToggleVideo = null;
let globalToggleLinks = null;

// 通用跨域网络请求 (优先使用 GM_xmlhttpRequest 彻底绕过 X.com CSP 与跨域限制)
function customFetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const gmXhr =
      (typeof GM_xmlhttpRequest !== "undefined" ? GM_xmlhttpRequest : null) ||
      (typeof GM !== "undefined" && GM && GM.xmlHttpRequest
        ? GM.xmlHttpRequest
        : null);

    if (gmXhr) {
      gmXhr({
        method: options.method || "GET",
        url: url,
        headers: options.headers || {},
        data: options.body || null,
        timeout: 15000,
        onload: function (response) {
          resolve({
            ok: response.status >= 200 && response.status < 300,
            status: response.status,
            statusText: response.statusText,
            json: async () => {
              try {
                return JSON.parse(response.responseText || "{}");
              } catch (e) {
                return {};
              }
            },
            text: async () => response.responseText,
          });
        },
        onerror: function () {
          reject(new Error("网络请求失败，请检查网络或代理连接"));
        },
        ontimeout: function () {
          reject(new Error("请求超时，请检查网络连接"));
        },
      });
    } else {
      fetch(url, options)
        .then(resolve)
        .catch(() => {
          reject(
            new Error(
              "浏览器限制 (Failed to fetch)，请在油猴管理器中更新脚本允许跨域",
            ),
          );
        });
    }
  });
}

// 上传配置到 JSONBin
async function pushToJsonBin(apiKey, binId, configData) {
  const isCreate = !binId;
  const url = isCreate
    ? "https://api.jsonbin.io/v3/b"
    : `https://api.jsonbin.io/v3/b/${binId}`;

  const headers = {
    "Content-Type": "application/json",
    "X-Master-Key": apiKey,
  };
  if (isCreate) {
    headers["X-Bin-Name"] = "x_filter_config";
    headers["X-Bin-Private"] = "true";
  }

  let res = await customFetch(url, {
    method: isCreate ? "POST" : "PUT",
    headers,
    body: JSON.stringify(configData),
  });

  // 如果已有 binId 在云端返回 404（可能云端被误删），自动重新创建
  if (!isCreate && res.status === 404) {
    const createHeaders = {
      "Content-Type": "application/json",
      "X-Master-Key": apiKey,
      "X-Bin-Name": "x_filter_config",
      "X-Bin-Private": "true",
    };
    res = await customFetch("https://api.jsonbin.io/v3/b", {
      method: "POST",
      headers: createHeaders,
      body: JSON.stringify(configData),
    });
  }

  if (!res.ok) {
    let errMsg = `上传失败 (${res.status})`;
    if (res.status === 401)
      errMsg = "Master Key 无效或未授权，请检查密钥是否正确";
    if (res.status === 404) errMsg = "未找到指定的 Bin ID 存档，请核对 ID";
    throw new Error(errMsg);
  }

  const data = await res.json();
  const newBinId = data.metadata
    ? data.metadata.id || data.metadata.parentId || binId
    : binId;
  return newBinId;
}

// 从 JSONBin 拉取配置
async function pullFromJsonBin(apiKey, binId) {
  if (!binId) {
    throw new Error("请先填写 Bin ID (云端存档 ID)");
  }

  const res = await customFetch(`https://api.jsonbin.io/v3/b/${binId}/latest`, {
    method: "GET",
    headers: {
      "X-Master-Key": apiKey,
    },
  });

  if (!res.ok) {
    let errMsg = `拉取失败 (${res.status})`;
    if (res.status === 401) errMsg = "Master Key 无效或未授权，请检查密钥";
    if (res.status === 404)
      errMsg = "未找到该 Bin ID 对应的云端存档，请核对 ID";
    throw new Error(errMsg);
  }

  const data = await res.json();
  return data.record;
}

// 生成当前配置 JSON 字符串
function generateConfigJSON() {
  const configData = {
    name: "XFilter-Config",
    version: "2.9.3",
    exportTime: new Date().toISOString(),
    settings: {
      onlyVideo: ONLY_VIDEO,
      blockLinks: BLOCK_LINKS,
      linkWhitelist: LINK_WHITELIST,
    },
    categories: CATEGORIES,
  };
  return JSON.stringify(configData, null, 2);
}

// 调度防抖自动上传到云端
function scheduleAutoPush() {
  if (isApplyingRemote) return;
  const sync = getSyncSettings();
  if (!sync.autoSync || !sync.apiKey || !sync.binId) return;

  clearTimeout(autoPushTimer);
  autoPushTimer = setTimeout(async () => {
    if (isApplyingRemote || isAutoSyncing) return;
    try {
      isAutoSyncing = true;
      const configData = {
        name: "XFilter-Config",
        version: "2.9.3",
        exportTime: new Date().toISOString(),
        settings: {
          onlyVideo: ONLY_VIDEO,
          blockLinks: BLOCK_LINKS,
          linkWhitelist: LINK_WHITELIST,
        },
        categories: CATEGORIES,
      };
      const newBinId = await pushToJsonBin(sync.apiKey, sync.binId, configData);
      const nowStr = new Date().toLocaleString("zh-CN");
      saveSyncSettings({
        apiKey: sync.apiKey,
        binId: newBinId || sync.binId,
        lastSyncTime: nowStr,
      });
      if (typeof globalUpdateSyncStatusUI === "function") {
        globalUpdateSyncStatusUI();
      }
      showToast("☁️ 配置已自动同步至云端");
    } catch (err) {
      console.warn("[X-Filter] 自动上传失败:", err);
    } finally {
      isAutoSyncing = false;
    }
  }, 2000);
}

// 通用配置解析与导入应用
function parseAndApplyConfig(rawText, options = {}) {
  try {
    const raw = (rawText || "").trim().replace(/^\uFEFF/, "");
    if (!raw) {
      if (!options.silent) showToast("请输入或粘贴配置 JSON 内容");
      return false;
    }
    const parsed = JSON.parse(raw);

    let incomingCats = [];
    let incomingSettings = null;

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      if (parsed.settings) {
        incomingSettings = parsed.settings;
      }

      if (Array.isArray(parsed.categories)) {
        parsed.categories.forEach((cat, idx) => {
          if (cat && typeof cat === "object") {
            incomingCats.push({
              name: (cat.name || cat.id || `分类 ${idx + 1}`).trim(),
              scope: ["author", "content"].includes(cat.scope)
                ? cat.scope
                : "all",
              enabled: cat.enabled !== false,
              keywords: sortKeywords(
                Array.isArray(cat.keywords) ? cat.keywords : [],
              ),
            });
          }
        });
      }
    } else if (Array.isArray(parsed)) {
      parsed.forEach((cat, idx) => {
        if (cat && typeof cat === "object") {
          incomingCats.push({
            name: (cat.name || cat.id || `分类 ${idx + 1}`).trim(),
            scope: ["author", "content"].includes(cat.scope)
              ? cat.scope
              : "all",
            enabled: cat.enabled !== false,
            keywords: sortKeywords(
              Array.isArray(cat.keywords) ? cat.keywords : [],
            ),
          });
        }
      });
    }

    if (incomingCats.length === 0) {
      if (!options.silent) showToast("导入失败: 未能解析出合法的分类配置");
      return false;
    }

    // 直接覆盖保存配置 (设置 isApplyingRemote 防止循环 autoPush)
    isApplyingRemote = true;
    CATEGORIES = saveCategories(incomingCats);
    BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);

    // 同步开关设置
    if (incomingSettings) {
      if (typeof incomingSettings.onlyVideo === "boolean") {
        ONLY_VIDEO = incomingSettings.onlyVideo;
        saveOnlyVideoSetting(ONLY_VIDEO);
        if (globalToggleVideo) globalToggleVideo.checked = ONLY_VIDEO;
      }
      if (typeof incomingSettings.blockLinks === "boolean") {
        BLOCK_LINKS = incomingSettings.blockLinks;
        saveBlockLinksSetting(BLOCK_LINKS);
        if (globalToggleLinks) globalToggleLinks.checked = BLOCK_LINKS;
      }
      if (Array.isArray(incomingSettings.linkWhitelist)) {
        LINK_WHITELIST = incomingSettings.linkWhitelist;
        saveLinkWhitelist(LINK_WHITELIST);
        const whitelistInput = document.getElementById(
          "xf-link-whitelist-input",
        );
        if (whitelistInput) whitelistInput.value = LINK_WHITELIST.join(", ");
      }
    }
    isApplyingRemote = false;

    if (typeof globalRenderAll === "function") {
      globalRenderAll();
    }
    scan();
    if (!options.silent) {
      showToast(
        `导入成功！共 ${CATEGORIES.length} 个分类，${BLOCK_KEYWORDS.length} 个生效词`,
      );
    }
    return true;
  } catch (err) {
    isApplyingRemote = false;
    console.error("[X-Filter] 解析配置失败:", err);
    if (!options.silent) showToast("导入失败: 请确保输入的是合法的 JSON 格式");
    return false;
  }
}

// 启动与前台切回时自动拉取云端最新配置
async function checkAutoSyncOnStartup(options = {}) {
  const sync = getSyncSettings();
  if (!sync.autoSync || !sync.apiKey || !sync.binId) return;
  if (isAutoSyncing || isApplyingRemote) return;

  try {
    isAutoSyncing = true;
    const remoteRecord = await pullFromJsonBin(sync.apiKey, sync.binId);
    if (
      remoteRecord &&
      (remoteRecord.categories || Array.isArray(remoteRecord))
    ) {
      const success = parseAndApplyConfig(JSON.stringify(remoteRecord), {
        silent: true,
      });
      if (success) {
        const nowStr = new Date().toLocaleString("zh-CN");
        saveSyncSettings({
          lastSyncTime: nowStr,
        });
        if (typeof globalUpdateSyncStatusUI === "function") {
          globalUpdateSyncStatusUI();
        }
        if (!options.silent) {
          showToast("☁️ 已从云端自动拉取并应用最新配置");
        }
      }
    }
  } catch (err) {
    console.warn("[X-Filter] 自动同步拉取失败:", err);
  } finally {
    isAutoSyncing = false;
  }
}

function saveCategories(categories) {
  const uniqueMap = new Map();
  (categories || []).forEach((cat) => {
    if (!cat) return;
    const name =
      typeof cat.name === "string" && cat.name.trim()
        ? cat.name.trim()
        : "自定义分类";
    if (!uniqueMap.has(name)) {
      uniqueMap.set(name, {
        name,
        scope: ["author", "content"].includes(cat.scope) ? cat.scope : "all",
        enabled: cat.enabled !== false,
        keywords: sortKeywords(cat.keywords || []),
      });
    }
  });
  const result = Array.from(uniqueMap.values());
  try {
    localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(result));
  } catch (e) {}
  if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
    scheduleAutoPush();
  }
  return result;
}

function getActiveKeywords(categories) {
  const list = [];
  (categories || []).forEach((cat) => {
    if (cat.enabled !== false && Array.isArray(cat.keywords)) {
      list.push(...cat.keywords);
    }
  });
  return Array.from(new Set(sortKeywords(list)));
}

function getOnlyVideoSetting() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_ONLY_VIDEO);
    if (saved !== null) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error("[X-Filter] 读取仅视频设置失败:", e);
  }
  return true; // 默认开启仅看视频
}

function saveOnlyVideoSetting(enabled) {
  localStorage.setItem(STORAGE_KEY_ONLY_VIDEO, JSON.stringify(enabled));
  if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
    scheduleAutoPush();
  }
}

function getOnlyVideoScopeSetting() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_ONLY_VIDEO_SCOPE);
    if (saved) return saved;
  } catch (e) {}
  return "all";
}

function saveOnlyVideoScopeSetting(scope) {
  localStorage.setItem(STORAGE_KEY_ONLY_VIDEO_SCOPE, scope);
  if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
    scheduleAutoPush();
  }
}

function getBlockLinksSetting() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_BLOCK_LINKS);
    if (saved !== null) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error("[X-Filter] 读取屏蔽链接设置失败:", e);
  }
  return false; // 默认不开启屏蔽链接
}

function saveBlockLinksSetting(enabled) {
  localStorage.setItem(STORAGE_KEY_BLOCK_LINKS, JSON.stringify(enabled));
  if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
    scheduleAutoPush();
  }
}

function getLinkWhitelist() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_LINK_WHITELIST);
    if (saved) return JSON.parse(saved);
  } catch (e) {}
  return []; // Default
}

function saveLinkWhitelist(list) {
  localStorage.setItem(STORAGE_KEY_LINK_WHITELIST, JSON.stringify(list));
  if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
    scheduleAutoPush();
  }
}

export let CATEGORIES = getCategories();
export let BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);
export let ONLY_VIDEO = getOnlyVideoSetting();
export let ONLY_VIDEO_SCOPE = getOnlyVideoScopeSetting();
export let BLOCK_LINKS = getBlockLinksSetting();
export let LINK_WHITELIST = getLinkWhitelist();

// =========================================================
// 视频、链接与文本检测
// =========================================================
function hasVideo(tweet) {
  return !!(
    tweet.querySelector('[data-testid="videoPlayer"]') ||
    tweet.querySelector('[data-testid="videoComponent"]') ||
    tweet.querySelector("video")
  );
}

function hasLink(tweet) {
  function isWhitelisted(text) {
    if (!LINK_WHITELIST || LINK_WHITELIST.length === 0) return false;
    if (!text) return false;
    const lower = text.toLowerCase();
    return LINK_WHITELIST.some((w) => w && lower.includes(w.toLowerCase()));
  }

  // 1. 检查外链卡片 / 预览组件
  const cards = tweet.querySelectorAll(
    '[data-testid="card.wrapper"], [data-testid="card.layoutLarge.detail"], [data-testid="card.layoutSmall.detail"]',
  );
  if (cards.length > 0) {
    for (const card of cards) {
      if (!isWhitelisted(card.textContent)) {
        return true;
      }
    }
  }

  // 2. 检查正文中的链接元素
  const tweetTextEl = tweet.querySelector('[data-testid="tweetText"]');
  if (tweetTextEl) {
    const links = tweetTextEl.querySelectorAll("a[href]");
    for (const a of links) {
      const href = a.getAttribute("href") || "";
      const isMention =
        href.startsWith("/") &&
        !href.startsWith("//") &&
        !href.includes("t.co");
      const isHashtag = href.includes("/hashtag/");
      const isCashtag =
        href.includes("cashtag") || href.includes("search?q=%24");

      if (
        href.includes("t.co") ||
        a.target === "_blank" ||
        (!isMention && !isHashtag && !isCashtag && /^https?:\/\//i.test(href))
      ) {
        if (!isWhitelisted(a.textContent) && !isWhitelisted(href)) {
          return true;
        }
      }
    }

    // 3. 检查正文纯文本中是否存在裸 URL
    const text = tweetTextEl.textContent || tweetTextEl.innerText || "";
    const urlMatch = text.match(
      /(https?:\/\/[^\s]+|t\.co\/[^\s]+|www\.[^\s]+)/gi,
    );
    if (urlMatch) {
      for (const url of urlMatch) {
        if (!isWhitelisted(url)) {
          return true;
        }
      }
    }
  }

  return false;
}

// =========================================================
// 文本与 Emoji 归一化处理
// =========================================================
// 移除 Emoji 变体选择符（\uFE0E / \uFE0F）并规范化 Unicode
function normalizeText(str) {
  if (!str) return "";
  return str
    .normalize("NFC")
    .replace(/[\uFE0E\uFE0F]/g, "") // 统一有无变体选择符的 Emoji
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// 提取文本，并将 X.com 的 Twemoji <img> 标签转换为对应的 Emoji 字符
function extractNodeText(el) {
  if (!el) return "";
  // 克隆节点避免干扰页面实际渲染
  const clone = el.cloneNode(true);
  // X 平台会将推文中的 Emoji 渲染为 <img alt="😂" ...>
  const imgs = clone.querySelectorAll("img[alt]");
  imgs.forEach((img) => {
    const alt = img.getAttribute("alt") || "";
    const textNode = document.createTextNode(alt);
    if (img.parentNode) {
      img.parentNode.replaceChild(textNode, img);
    }
  });
  return clone.textContent || clone.innerText || "";
}

function getTweetAuthorNames(tweet) {
  const userNameElements = tweet.querySelectorAll('[data-testid="User-Name"]');
  if (userNameElements.length === 0) return { raw: "", normalized: "" };
  const combined = Array.from(userNameElements)
    .map((el) => extractNodeText(el))
    .join(" ");
  return { raw: combined, normalized: normalizeText(combined) };
}

function getTweetText(tweet) {
  const textElements = tweet.querySelectorAll('[data-testid="tweetText"]');
  if (textElements.length === 0) return { raw: "", normalized: "" };
  const combined = Array.from(textElements)
    .map((el) => extractNodeText(el))
    .join(" ");
  return { raw: combined, normalized: normalizeText(combined) };
}

// 判断并解析正则格式
function parseRegex(keyword) {
  if (!keyword) return null;

  if (keyword.startsWith("/")) {
    const match = keyword.match(/^\/(.+)\/([a-z]*)$/);
    if (match) {
      try {
        return new RegExp(match[1], match[2] || "");
      } catch (e) {
        return null;
      }
    }
  }

  // 如果没有 / 包裹，直接尝试作为正则编译（默认加 i 忽略大小写）
  try {
    return new RegExp(keyword, "i");
  } catch (e) {
    return null;
  }
}

function containsBlockedKeyword(tweet) {
  if (!CATEGORIES || CATEGORIES.length === 0) {
    return false;
  }

  let tweetTextObj = null;
  let authorNamesObj = null;

  for (const cat of CATEGORIES) {
    if (cat.enabled === false || !cat.keywords || cat.keywords.length === 0) {
      continue;
    }

    if (cat.scope === "author") {
      if (authorNamesObj === null) {
        authorNamesObj = getTweetAuthorNames(tweet);
      }
      if (authorNamesObj.raw) {
        const matched = cat.keywords.some((keyword) => {
          if (!keyword || !keyword.trim()) return false;
          const regex = parseRegex(keyword);
          if (
            regex &&
            (regex.test(authorNamesObj.raw) ||
              regex.test(authorNamesObj.normalized))
          ) {
            return true;
          }
          const normalized = normalizeText(keyword);
          return normalized && authorNamesObj.normalized.includes(normalized);
        });
        if (matched) return true;
      }
    } else if (cat.scope === "content") {
      if (tweetTextObj === null) {
        tweetTextObj = getTweetText(tweet);
      }
      if (tweetTextObj.raw) {
        const matched = cat.keywords.some((keyword) => {
          if (!keyword || !keyword.trim()) return false;
          const regex = parseRegex(keyword);
          if (
            regex &&
            (regex.test(tweetTextObj.raw) ||
              regex.test(tweetTextObj.normalized))
          ) {
            return true;
          }
          const normalized = normalizeText(keyword);
          return normalized && tweetTextObj.normalized.includes(normalized);
        });
        if (matched) return true;
      }
    } else {
      if (tweetTextObj === null) {
        tweetTextObj = getTweetText(tweet);
      }
      if (authorNamesObj === null) {
        authorNamesObj = getTweetAuthorNames(tweet);
      }
      const fullContentRaw = `${authorNamesObj.raw} ${tweetTextObj.raw}`.trim();
      const fullContentNormalized =
        `${authorNamesObj.normalized} ${tweetTextObj.normalized}`.trim();
      if (fullContentRaw) {
        const matched = cat.keywords.some((keyword) => {
          if (!keyword || !keyword.trim()) return false;
          const regex = parseRegex(keyword);
          if (
            regex &&
            (regex.test(fullContentRaw) || regex.test(fullContentNormalized))
          ) {
            return true;
          }
          const normalized = normalizeText(keyword);
          return normalized && fullContentNormalized.includes(normalized);
        });
        if (matched) return true;
      }
    }
  }

  return false;
}

// =========================================================
// 帖子显示 / 隐藏控制
// =========================================================
const pending = new WeakMap();

function hideTweet(tweet) {
  tweet.setAttribute("data-xf-hidden", "1");
  tweet.style.setProperty("display", "none", "important");
}

function showTweet(tweet) {
  tweet.removeAttribute("data-xf-hidden");
  tweet.style.removeProperty("display");
}

const OFFICIAL_AD_LABEL_RE =
  /^(ad|广告|廣告|promoted|推广|推廣|プロモーション|sponsored)$/i;
const OFFICIAL_AD_ATTRIBUTION_RE =
  /(?:来自\s*\S+\s*的广告|來自\s*\S+\s*的廣告|由\s*.{1,30}\s*(?:推广|推廣)|promoted by\s+\S+|ad by\s+\S+|(?:からのプロモーション|のプロモーション|の広告))/i;

function getNonBodyMetadataText(container) {
  const clone = container.cloneNode(true);
  clone
    .querySelectorAll('[data-testid="tweetText"], [data-testid="User-Name"]')
    .forEach((el) => el.remove());
  return (clone.textContent || "").replace(/\s+/g, " ").trim();
}

function isPromotedAd(container) {
  if (!(container instanceof HTMLElement)) {
    return false;
  }

  if (container.querySelector('[data-testid="promotedIndicator"]')) {
    return true;
  }

  // placementTracking 无时间戳通常为广告容器
  if (
    container.querySelector('[data-testid="placementTracking"]') &&
    !container.querySelector("time")
  ) {
    return true;
  }

  // X.com 已渲染完整的普通推文必定包含 <time> 时间戳，官方推广帖没有 <time>
  if (
    container.querySelector('[data-testid="User-Name"]') &&
    container.querySelector('[role="group"]') &&
    !container.querySelector("time")
  ) {
    return true;
  }

  // 直接检查去掉正文与作者名后的整块元信息文本（覆盖跨节点拆分的 "来自 xxx 的广告"）
  const metaText = getNonBodyMetadataText(container);
  if (metaText && OFFICIAL_AD_ATTRIBUTION_RE.test(metaText)) {
    return true;
  }

  const nodes = container.querySelectorAll("span");
  for (const el of nodes) {
    if (el.children.length > 0) continue;
    if (el.closest('[data-testid="tweetText"], [data-testid="User-Name"]')) {
      continue;
    }

    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 32) continue;

    if (OFFICIAL_AD_LABEL_RE.test(text)) {
      return true;
    }
  }

  return false;
}

function checkTweet(tweet) {
  if (!(tweet instanceof HTMLElement)) {
    return;
  }

  // 0. 优先屏蔽 X 官方推广广告
  if (isPromotedAd(tweet)) {
    hideTweet(tweet);
    return;
  }

  // 1. 检查关键词屏蔽
  if (containsBlockedKeyword(tweet)) {
    hideTweet(tweet);
    return;
  }

  // 2. 检查是否屏蔽含链接推文
  if (BLOCK_LINKS && hasLink(tweet)) {
    hideTweet(tweet);
    return;
  }

  // 3. 如果开启了仅显示视频
  if (ONLY_VIDEO) {
    if (hasVideo(tweet)) {
      showTweet(tweet);
      return;
    }

    // X 平台的视频/媒体可能异步延迟加载
    if (pending.has(tweet)) {
      return;
    }

    pending.set(tweet, true);
    setTimeout(() => {
      pending.delete(tweet);

      // 再次检测官方广告与关键词
      if (isPromotedAd(tweet) || containsBlockedKeyword(tweet)) {
        hideTweet(tweet);
        return;
      }

      // 再次检测链接
      if (BLOCK_LINKS && hasLink(tweet)) {
        hideTweet(tweet);
        return;
      }

      // 再次检测视频
      if (ONLY_VIDEO) {
        if (hasVideo(tweet)) {
          showTweet(tweet);
        } else {
          hideTweet(tweet);
        }
      } else {
        showTweet(tweet);
      }
    }, 650);
  } else {
    // 未开启仅显示视频：只要不含屏蔽词且未被外链拦截就展示
    showTweet(tweet);
  }
}

function scan() {
  document
    .querySelectorAll('article[data-testid="tweet"], article[role="article"], article')
    .forEach(checkTweet);

  // 兜底扫描时间线 cellInnerDiv，防止广告脱离标准 article[data-testid="tweet"] 结构
  document
    .querySelectorAll('[data-testid="cellInnerDiv"]')
    .forEach((cell) => {
      if (cell.querySelectorAll("article").length > 1) return;
      if (isPromotedAd(cell)) {
        const target = cell.firstElementChild || cell;
        if (target instanceof HTMLElement) {
          hideTweet(target);
        }
      }
    });
}

// =========================================================
// 初始化与监听
// =========================================================
let lastVisibilitySync = Date.now();

function init() {
  scan();
  createPanel();

  // 页面启动时自动检查同步 (若已开启 autoSync)
  checkAutoSyncOnStartup();

  // 观察 X 页面的动态 DOM 变化
  const observer = new MutationObserver(() => {
    scan();
    if (!document.getElementById("x-filter-fab")) {
      createPanel();
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  // 标签页切回前台时，若距离上次同步超过 3 分钟，自动静默同步一次云端最新配置
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      const now = Date.now();
      if (now - lastVisibilitySync > 3 * 60 * 1000) {
        lastVisibilitySync = now;
        checkAutoSyncOnStartup({ silent: false });
      }
    }
  });
}

if (document.body) {
  init();
} else {
  window.addEventListener("DOMContentLoaded", init);
}
