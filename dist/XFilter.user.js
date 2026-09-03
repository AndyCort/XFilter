// ==UserScript==
// @name         X.com 视频帖子 + 关键词过滤
// @namespace    https://example.com/
// @version      2.9.6
// @description  支持切换是否仅显示视频、是否屏蔽含外链推文，并提供现代化可视化关键词屏蔽配置面板与一体化云端/本地多端同步
// @match        https://x.com/*
// @match        https://twitter.com/*
// @icon         https://abs.twimg.com/favicons/twitter.3.ico
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      api.jsonbin.io
// @updateURL    https://raw.githubusercontent.com/AndyCort/XFilter/main/dist/XFilter.user.js
// @downloadURL  https://raw.githubusercontent.com/AndyCort/XFilter/main/dist/XFilter.user.js
// ==/UserScript==

(() => {
  // src/main.js
  (function() {
    "use strict";
    console.log("\u{1F680} XFilter successfully updated to v2.9.5 from GitHub!");
    const DEFAULT_CATEGORIES = [
      {
        name: "Ad",
        scope: "all",
        enabled: true,
        keywords: [
          "$DRAFTBULL",
          "\u6BD4\u5979\u597D\u770B\u7684\u6CA1\u5979\u9A9A\u6BD4\u5979\u9A9A\u7684\u6CA1\u5979\u597D\u770B",
          "\u6BD4\u6211\u597D\u770B\u7684\u6CA1\u6211\u9A9A",
          "\u98DE\u673A",
          "\u517C\u804C",
          "\u95E8\u69DB",
          "\u7C73",
          "\u88D9",
          "\u79C1\u4FE1",
          "\u540C\u57CE",
          "\u7F6E\u9876",
          "\u4E3B\u9875"
        ]
      },
      {
        name: "NameFilter",
        scope: "author",
        enabled: true,
        keywords: ["\u{1F351}", "\u{1F444}", "\u{1F48B}", "\u70B9\u6211", "\u7EA6", "\u7EA6P"]
      }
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
            autoSync: Boolean(parsed.autoSync)
          };
        }
      } catch (e) {
      }
      return { apiKey: "", binId: "", lastSyncTime: "", autoSync: false };
    }
    function saveSyncSettings(settings) {
      try {
        const current = getSyncSettings();
        const updated = { ...current, ...settings };
        localStorage.setItem(STORAGE_KEY_SYNC_SETTINGS, JSON.stringify(updated));
        return updated;
      } catch (e) {
      }
    }
    function sortKeywords(keywords) {
      if (!Array.isArray(keywords)) return [];
      return [...keywords].sort(
        (a, b) => a.localeCompare(b, "zh-Hans-CN", { sensitivity: "base", numeric: true })
      );
    }
    function getCategories() {
      try {
        let saved = localStorage.getItem(STORAGE_KEY_CATEGORIES);
        if (!saved) {
          saved = localStorage.getItem(STORAGE_KEY_CATEGORIES_OLD);
        }
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return saveCategories(parsed);
          }
        }
        const legacySaved = localStorage.getItem(STORAGE_KEY_KEYWORDS);
        if (legacySaved) {
          const legacyList = JSON.parse(legacySaved);
          if (Array.isArray(legacyList)) {
            const defaultKwSet = new Set(
              DEFAULT_CATEGORIES.flatMap((c) => c.keywords)
            );
            const customKws = legacyList.filter((k) => !defaultKwSet.has(k));
            const initial = DEFAULT_CATEGORIES.map((c) => {
              if (c.name === "\u81EA\u5B9A\u4E49") {
                return { ...c, keywords: sortKeywords(customKws) };
              }
              return {
                ...c,
                keywords: sortKeywords(
                  c.keywords.filter((k) => legacyList.includes(k))
                )
              };
            });
            return saveCategories(initial);
          }
        }
      } catch (e) {
        console.error("[X-Filter] \u8BFB\u53D6\u5206\u7C7B\u914D\u7F6E\u5931\u8D25:", e);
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
    function customFetch(url, options = {}) {
      return new Promise((resolve, reject) => {
        const gmXhr = (typeof GM_xmlhttpRequest !== "undefined" ? GM_xmlhttpRequest : null) || (typeof GM !== "undefined" && GM && GM.xmlHttpRequest ? GM.xmlHttpRequest : null);
        if (gmXhr) {
          gmXhr({
            method: options.method || "GET",
            url,
            headers: options.headers || {},
            data: options.body || null,
            timeout: 15e3,
            onload: function(response) {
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
                text: async () => response.responseText
              });
            },
            onerror: function() {
              reject(new Error("\u7F51\u7EDC\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u4EE3\u7406\u8FDE\u63A5"));
            },
            ontimeout: function() {
              reject(new Error("\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u8FDE\u63A5"));
            }
          });
        } else {
          fetch(url, options).then(resolve).catch(() => {
            reject(
              new Error(
                "\u6D4F\u89C8\u5668\u9650\u5236 (Failed to fetch)\uFF0C\u8BF7\u5728\u6CB9\u7334\u7BA1\u7406\u5668\u4E2D\u66F4\u65B0\u811A\u672C\u5141\u8BB8\u8DE8\u57DF"
              )
            );
          });
        }
      });
    }
    async function pushToJsonBin(apiKey, binId, configData) {
      const isCreate = !binId;
      const url = isCreate ? "https://api.jsonbin.io/v3/b" : `https://api.jsonbin.io/v3/b/${binId}`;
      const headers = {
        "Content-Type": "application/json",
        "X-Master-Key": apiKey
      };
      if (isCreate) {
        headers["X-Bin-Name"] = "x_filter_config";
        headers["X-Bin-Private"] = "true";
      }
      let res = await customFetch(url, {
        method: isCreate ? "POST" : "PUT",
        headers,
        body: JSON.stringify(configData)
      });
      if (!isCreate && res.status === 404) {
        const createHeaders = {
          "Content-Type": "application/json",
          "X-Master-Key": apiKey,
          "X-Bin-Name": "x_filter_config",
          "X-Bin-Private": "true"
        };
        res = await customFetch("https://api.jsonbin.io/v3/b", {
          method: "POST",
          headers: createHeaders,
          body: JSON.stringify(configData)
        });
      }
      if (!res.ok) {
        let errMsg = `\u4E0A\u4F20\u5931\u8D25 (${res.status})`;
        if (res.status === 401)
          errMsg = "Master Key \u65E0\u6548\u6216\u672A\u6388\u6743\uFF0C\u8BF7\u68C0\u67E5\u5BC6\u94A5\u662F\u5426\u6B63\u786E";
        if (res.status === 404) errMsg = "\u672A\u627E\u5230\u6307\u5B9A\u7684 Bin ID \u5B58\u6863\uFF0C\u8BF7\u6838\u5BF9 ID";
        throw new Error(errMsg);
      }
      const data = await res.json();
      const newBinId = data.metadata ? data.metadata.id || data.metadata.parentId || binId : binId;
      return newBinId;
    }
    async function pullFromJsonBin(apiKey, binId) {
      if (!binId) {
        throw new Error("\u8BF7\u5148\u586B\u5199 Bin ID (\u4E91\u7AEF\u5B58\u6863 ID)");
      }
      const res = await customFetch(
        `https://api.jsonbin.io/v3/b/${binId}/latest`,
        {
          method: "GET",
          headers: {
            "X-Master-Key": apiKey
          }
        }
      );
      if (!res.ok) {
        let errMsg = `\u62C9\u53D6\u5931\u8D25 (${res.status})`;
        if (res.status === 401) errMsg = "Master Key \u65E0\u6548\u6216\u672A\u6388\u6743\uFF0C\u8BF7\u68C0\u67E5\u5BC6\u94A5";
        if (res.status === 404)
          errMsg = "\u672A\u627E\u5230\u8BE5 Bin ID \u5BF9\u5E94\u7684\u4E91\u7AEF\u5B58\u6863\uFF0C\u8BF7\u6838\u5BF9 ID";
        throw new Error(errMsg);
      }
      const data = await res.json();
      return data.record;
    }
    function generateConfigJSON() {
      const configData = {
        name: "XFilter-Config",
        version: "2.9.3",
        exportTime: (/* @__PURE__ */ new Date()).toISOString(),
        settings: {
          onlyVideo: ONLY_VIDEO,
          blockLinks: BLOCK_LINKS,
          linkWhitelist: LINK_WHITELIST
        },
        categories: CATEGORIES
      };
      return JSON.stringify(configData, null, 2);
    }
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
            exportTime: (/* @__PURE__ */ new Date()).toISOString(),
            settings: {
              onlyVideo: ONLY_VIDEO,
              blockLinks: BLOCK_LINKS,
              linkWhitelist: LINK_WHITELIST
            },
            categories: CATEGORIES
          };
          const newBinId = await pushToJsonBin(
            sync.apiKey,
            sync.binId,
            configData
          );
          const nowStr = (/* @__PURE__ */ new Date()).toLocaleString("zh-CN");
          saveSyncSettings({
            apiKey: sync.apiKey,
            binId: newBinId || sync.binId,
            lastSyncTime: nowStr
          });
          if (typeof globalUpdateSyncStatusUI === "function") {
            globalUpdateSyncStatusUI();
          }
          showToast("\u2601\uFE0F \u914D\u7F6E\u5DF2\u81EA\u52A8\u540C\u6B65\u81F3\u4E91\u7AEF");
        } catch (err) {
          console.warn("[X-Filter] \u81EA\u52A8\u4E0A\u4F20\u5931\u8D25:", err);
        } finally {
          isAutoSyncing = false;
        }
      }, 2e3);
    }
    function parseAndApplyConfig(rawText, options = {}) {
      try {
        const raw = (rawText || "").trim().replace(/^\uFEFF/, "");
        if (!raw) {
          if (!options.silent) showToast("\u8BF7\u8F93\u5165\u6216\u7C98\u8D34\u914D\u7F6E JSON \u5185\u5BB9");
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
                  name: (cat.name || cat.id || `\u5206\u7C7B ${idx + 1}`).trim(),
                  scope: ["author", "content"].includes(cat.scope) ? cat.scope : "all",
                  enabled: cat.enabled !== false,
                  keywords: sortKeywords(
                    Array.isArray(cat.keywords) ? cat.keywords : []
                  )
                });
              }
            });
          }
        } else if (Array.isArray(parsed)) {
          parsed.forEach((cat, idx) => {
            if (cat && typeof cat === "object") {
              incomingCats.push({
                name: (cat.name || cat.id || `\u5206\u7C7B ${idx + 1}`).trim(),
                scope: ["author", "content"].includes(cat.scope) ? cat.scope : "all",
                enabled: cat.enabled !== false,
                keywords: sortKeywords(
                  Array.isArray(cat.keywords) ? cat.keywords : []
                )
              });
            }
          });
        }
        if (incomingCats.length === 0) {
          if (!options.silent) showToast("\u5BFC\u5165\u5931\u8D25: \u672A\u80FD\u89E3\u6790\u51FA\u5408\u6CD5\u7684\u5206\u7C7B\u914D\u7F6E");
          return false;
        }
        isApplyingRemote = true;
        CATEGORIES = saveCategories(incomingCats);
        BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);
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
            const whitelistInput = document.getElementById("xf-link-whitelist-input");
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
            `\u5BFC\u5165\u6210\u529F\uFF01\u5171 ${CATEGORIES.length} \u4E2A\u5206\u7C7B\uFF0C${BLOCK_KEYWORDS.length} \u4E2A\u751F\u6548\u8BCD`
          );
        }
        return true;
      } catch (err) {
        isApplyingRemote = false;
        console.error("[X-Filter] \u89E3\u6790\u914D\u7F6E\u5931\u8D25:", err);
        if (!options.silent)
          showToast("\u5BFC\u5165\u5931\u8D25: \u8BF7\u786E\u4FDD\u8F93\u5165\u7684\u662F\u5408\u6CD5\u7684 JSON \u683C\u5F0F");
        return false;
      }
    }
    async function checkAutoSyncOnStartup(options = {}) {
      const sync = getSyncSettings();
      if (!sync.autoSync || !sync.apiKey || !sync.binId) return;
      if (isAutoSyncing || isApplyingRemote) return;
      try {
        isAutoSyncing = true;
        const remoteRecord = await pullFromJsonBin(sync.apiKey, sync.binId);
        if (remoteRecord && (remoteRecord.categories || Array.isArray(remoteRecord))) {
          const success = parseAndApplyConfig(JSON.stringify(remoteRecord), {
            silent: true
          });
          if (success) {
            const nowStr = (/* @__PURE__ */ new Date()).toLocaleString("zh-CN");
            saveSyncSettings({
              lastSyncTime: nowStr
            });
            if (typeof globalUpdateSyncStatusUI === "function") {
              globalUpdateSyncStatusUI();
            }
            if (!options.silent) {
              showToast("\u2601\uFE0F \u5DF2\u4ECE\u4E91\u7AEF\u81EA\u52A8\u62C9\u53D6\u5E76\u5E94\u7528\u6700\u65B0\u914D\u7F6E");
            }
          }
        }
      } catch (err) {
        console.warn("[X-Filter] \u81EA\u52A8\u540C\u6B65\u62C9\u53D6\u5931\u8D25:", err);
      } finally {
        isAutoSyncing = false;
      }
    }
    function saveCategories(categories) {
      const uniqueMap = /* @__PURE__ */ new Map();
      (categories || []).forEach((cat) => {
        if (!cat) return;
        const name = typeof cat.name === "string" && cat.name.trim() ? cat.name.trim() : "\u81EA\u5B9A\u4E49\u5206\u7C7B";
        if (!uniqueMap.has(name)) {
          uniqueMap.set(name, {
            name,
            scope: ["author", "content"].includes(cat.scope) ? cat.scope : "all",
            enabled: cat.enabled !== false,
            keywords: sortKeywords(cat.keywords || [])
          });
        }
      });
      const result = Array.from(uniqueMap.values());
      try {
        localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(result));
      } catch (e) {
      }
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
        console.error("[X-Filter] \u8BFB\u53D6\u4EC5\u89C6\u9891\u8BBE\u7F6E\u5931\u8D25:", e);
      }
      return true;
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
      } catch (e) {
      }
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
        console.error("[X-Filter] \u8BFB\u53D6\u5C4F\u853D\u94FE\u63A5\u8BBE\u7F6E\u5931\u8D25:", e);
      }
      return false;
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
      } catch (e) {
      }
      return ["youtube.com", "bilibili.com", "pixiv.net"];
    }
    function saveLinkWhitelist(list) {
      localStorage.setItem(STORAGE_KEY_LINK_WHITELIST, JSON.stringify(list));
      if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
        scheduleAutoPush();
      }
    }
    let CATEGORIES = getCategories();
    let BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);
    let ONLY_VIDEO = getOnlyVideoSetting();
    let ONLY_VIDEO_SCOPE = getOnlyVideoScopeSetting();
    let BLOCK_LINKS = getBlockLinksSetting();
    let LINK_WHITELIST = getLinkWhitelist();
    function hasVideo(tweet) {
      return !!(tweet.querySelector('[data-testid="videoPlayer"]') || tweet.querySelector('[data-testid="videoComponent"]') || tweet.querySelector("video"));
    }
    function hasLink(tweet) {
      function isWhitelisted(text) {
        if (!LINK_WHITELIST || LINK_WHITELIST.length === 0) return false;
        if (!text) return false;
        const lower = text.toLowerCase();
        return LINK_WHITELIST.some((w) => w && lower.includes(w.toLowerCase()));
      }
      const cards = tweet.querySelectorAll(
        '[data-testid="card.wrapper"], [data-testid="card.layoutLarge.detail"], [data-testid="card.layoutSmall.detail"]'
      );
      if (cards.length > 0) {
        for (const card of cards) {
          if (!isWhitelisted(card.textContent)) {
            return true;
          }
        }
      }
      const tweetTextEl = tweet.querySelector('[data-testid="tweetText"]');
      if (tweetTextEl) {
        const links = tweetTextEl.querySelectorAll("a[href]");
        for (const a of links) {
          const href = a.getAttribute("href") || "";
          const isMention = href.startsWith("/") && !href.startsWith("//") && !href.includes("t.co");
          const isHashtag = href.includes("/hashtag/");
          const isCashtag = href.includes("cashtag") || href.includes("search?q=%24");
          if (href.includes("t.co") || a.target === "_blank" || !isMention && !isHashtag && !isCashtag && /^https?:\/\//i.test(href)) {
            if (!isWhitelisted(a.textContent) && !isWhitelisted(href)) {
              return true;
            }
          }
        }
        const text = tweetTextEl.textContent || tweetTextEl.innerText || "";
        const urlMatch = text.match(/(https?:\/\/[^\s]+|t\.co\/[^\s]+|www\.[^\s]+)/gi);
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
    function normalizeText(str) {
      if (!str) return "";
      return str.normalize("NFC").replace(/[\uFE0E\uFE0F]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
    }
    function extractNodeText(el) {
      if (!el) return "";
      const clone = el.cloneNode(true);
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
      const userNameElements = tweet.querySelectorAll(
        '[data-testid="User-Name"]'
      );
      if (userNameElements.length === 0) return { raw: "", normalized: "" };
      const combined = Array.from(userNameElements).map((el) => extractNodeText(el)).join(" ");
      return { raw: combined, normalized: normalizeText(combined) };
    }
    function getTweetText(tweet) {
      const textElements = tweet.querySelectorAll('[data-testid="tweetText"]');
      if (textElements.length === 0) return { raw: "", normalized: "" };
      const combined = Array.from(textElements).map((el) => extractNodeText(el)).join(" ");
      return { raw: combined, normalized: normalizeText(combined) };
    }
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
              if (regex && (regex.test(authorNamesObj.raw) || regex.test(authorNamesObj.normalized))) {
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
              if (regex && (regex.test(tweetTextObj.raw) || regex.test(tweetTextObj.normalized))) {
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
          const fullContentNormalized = `${authorNamesObj.normalized} ${tweetTextObj.normalized}`.trim();
          if (fullContentRaw) {
            const matched = cat.keywords.some((keyword) => {
              if (!keyword || !keyword.trim()) return false;
              const regex = parseRegex(keyword);
              if (regex && (regex.test(fullContentRaw) || regex.test(fullContentNormalized))) {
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
    const pending = /* @__PURE__ */ new WeakMap();
    function hideTweet(tweet) {
      tweet.style.setProperty("display", "none", "important");
    }
    function showTweet(tweet) {
      tweet.style.removeProperty("display");
    }
    function checkTweet(tweet) {
      if (!(tweet instanceof HTMLElement)) {
        return;
      }
      if (containsBlockedKeyword(tweet)) {
        hideTweet(tweet);
        return;
      }
      if (BLOCK_LINKS && hasLink(tweet)) {
        hideTweet(tweet);
        return;
      }
      if (ONLY_VIDEO) {
        if (hasVideo(tweet)) {
          showTweet(tweet);
          return;
        }
        if (pending.has(tweet)) {
          return;
        }
        pending.set(tweet, true);
        setTimeout(() => {
          pending.delete(tweet);
          if (containsBlockedKeyword(tweet)) {
            hideTweet(tweet);
            return;
          }
          if (BLOCK_LINKS && hasLink(tweet)) {
            hideTweet(tweet);
            return;
          }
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
        showTweet(tweet);
      }
    }
    function scan() {
      document.querySelectorAll('article[data-testid="tweet"]').forEach(checkTweet);
    }
    function injectStyles() {
      if (document.getElementById("x-filter-custom-style")) return;
      const style = document.createElement("style");
      style.id = "x-filter-custom-style";
      style.textContent = `
      /* \u6D6E\u52A8\u5706\u5F62\u6309\u94AE */
      #x-filter-fab {
        position: fixed;
        z-index: 999999;
        width: 48px;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #1d9bf0 0%, #0c7abf 100%);
        color: #ffffff;
        border: none;
        border-radius: 50%;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        cursor: grab;
        box-shadow: 0 4px 18px rgba(29, 155, 240, 0.45), 0 2px 6px rgba(0, 0, 0, 0.2);
        transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s cubic-bezier(0.4, 0, 0.2, 1), left 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), top 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25);
        user-select: none;
        touch-action: none;
        padding: 0;
        outline: none;
      }
      #x-filter-fab:hover {
        transform: scale(1.06);
        box-shadow: 0 6px 24px rgba(29, 155, 240, 0.6), 0 3px 8px rgba(0, 0, 0, 0.3);
      }
      #x-filter-fab:active,
      #x-filter-fab.is-dragging {
        cursor: grabbing;
        transform: scale(1.1);
        box-shadow: 0 8px 28px rgba(29, 155, 240, 0.75), 0 4px 12px rgba(0, 0, 0, 0.4);
      }
      #x-filter-fab .fab-badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        background: #f4212e;
        color: #ffffff;
        border-radius: 9999px;
        font-size: 11px;
        font-weight: 700;
        line-height: 18px;
        text-align: center;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
        border: 2px solid #0f1419;
        box-sizing: border-box;
      }

      /* \u914D\u7F6E\u9762\u677F */
      #x-filter-panel {
        position: fixed;
        width: 420px;
        max-width: calc(100vw - 32px);
        max-height: calc(100vh - 32px);
        z-index: 999999;
        background: rgba(18, 24, 33, 0.96);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        color: #e7e9ea;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 16px;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5), 0 0 1px rgba(255, 255, 255, 0.2);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 13px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        opacity: 0;
        transform: translateY(12px) scale(0.96);
        pointer-events: none;
        transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        box-sizing: border-box;
      }
      #x-filter-panel.active {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }

      /* \u5934\u90E8 */
      .xf-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .xf-title-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .xf-title {
        font-size: 15px;
        font-weight: 700;
        color: #ffffff;
        margin: 0;
      }
      .xf-close-btn {
        background: transparent;
        border: none;
        color: #71767b;
        font-size: 18px;
        line-height: 1;
        cursor: pointer;
        padding: 4px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        transition: all 0.15s ease;
      }
      .xf-close-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #ffffff;
      }

      /* \u5185\u5BB9\u533A\u57DF */
      .xf-body {
        padding: 12px 16px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-height: calc(100vh - 100px);
        box-sizing: border-box;
      }
      #x-filter-panel ::-webkit-scrollbar-track,
      #xf-sync-modal ::-webkit-scrollbar-track {
        background: transparent;
      }
      .xf-body::-webkit-scrollbar {
        width: 5px;
      }
      .xf-body::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 4px;
      }

      /* \u529F\u80FD\u5361\u7247 / \u884C */
      .xf-card {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.06);
        border-radius: 10px;
        padding: 8px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        transition: background 0.15s ease;
      }
      .xf-card:hover {
        background: rgba(255, 255, 255, 0.06);
      }
      .xf-card-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .xf-card-title {
        font-size: 13px;
        font-weight: 600;
        color: #f7f9f9;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .xf-card-desc {
        font-size: 11px;
        color: #71767b;
      }

      /* \u5F00\u5173 Switch \u7EC4\u4EF6 */
      .xf-switch {
        position: relative;
        display: inline-block;
        width: 38px;
        height: 20px;
        flex-shrink: 0;
        cursor: pointer;
      }
      .xf-switch input {
        opacity: 0;
        width: 0;
        height: 0;
      }
      .xf-slider {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background-color: #333c45;
        transition: 0.2s;
        border-radius: 20px;
      }
      .xf-slider:before {
        position: absolute;
        content: "";
        height: 14px;
        width: 14px;
        left: 3px;
        bottom: 3px;
        background-color: white;
        transition: 0.2s;
        border-radius: 50%;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      }
      .xf-switch input:checked + .xf-slider {
        background-color: #1d9bf0;
      }
      .xf-switch input:checked + .xf-slider:before {
        transform: translateX(18px);
      }

      /* \u5206\u7C7B\u6807\u7B7E\u680F */
      .xf-cat-bar {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .xf-category-tabs {
        display: flex;
        align-items: center;
        gap: 5px;
        overflow-x: auto;
        padding: 2px 1px 3px 1px;
        scrollbar-width: none;
      }
      .xf-category-tabs::-webkit-scrollbar {
        display: none;
      }
      .xf-cat-tab {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.08);
        color: #8b98a5;
        font-size: 11px;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.15s ease;
        user-select: none;
      }
      .xf-cat-tab:hover {
        background: rgba(255, 255, 255, 0.1);
        color: #ffffff;
      }
      .xf-cat-tab.active {
        background: rgba(29, 155, 240, 0.16);
        border-color: #1d9bf0;
        color: #1d9bf0;
        font-weight: 600;
      }
      .xf-cat-tab.is-disabled {
        opacity: 0.55;
        border-style: dashed;
      }
      .xf-cat-tab-badge {
        font-size: 10px;
        padding: 1px 4px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.1);
        color: inherit;
      }
      .xf-cat-tab.active .xf-cat-tab-badge {
        background: rgba(29, 155, 240, 0.25);
        color: #1d9bf0;
        font-weight: 700;
      }
      .xf-cat-add-btn {
        padding: 3px 7px;
        border-radius: 12px;
        background: transparent;
        border: 1px dashed rgba(255, 255, 255, 0.2);
        color: #8b98a5;
        font-size: 11px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        white-space: nowrap;
        transition: all 0.15s;
      }
      .xf-cat-add-btn:hover {
        border-color: #1d9bf0;
        color: #1d9bf0;
        background: rgba(29, 155, 240, 0.08);
      }

      /* \u5206\u7C7B\u72B6\u6001\u4E0E\u64CD\u4F5C\u6761 */
      .xf-cat-status-row {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .xf-cat-detail-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 6px 10px;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.06);
        border-radius: 8px;
        font-size: 12px;
        color: #8b98a5;
      }
      .xf-cat-status-title {
        color: #eff3f4;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 12px;
      }
      .xf-cat-status-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .xf-cat-toggle-label {
        display: flex;
        align-items: center;
        gap: 5px;
        cursor: pointer;
        color: #8b98a5;
        font-size: 11px;
        user-select: none;
      }
      .xf-cat-toggle-label:hover {
        color: #eff3f4;
      }
      .xf-cat-edit-btn {
        background: transparent;
        border: none;
        color: #8b98a5;
        cursor: pointer;
        font-size: 11px;
        padding: 1px 4px;
        border-radius: 4px;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        transition: all 0.15s ease;
      }
      .xf-cat-edit-btn:hover {
        color: #1d9bf0;
        background: rgba(29, 155, 240, 0.15);
      }
      .xf-cat-delete-btn {
        background: transparent;
        border: none;
        color: #f4212e;
        cursor: pointer;
        font-size: 11px;
        padding: 1px 5px;
        border-radius: 4px;
        display: flex;
        align-items: center;
        gap: 3px;
        opacity: 0.8;
      }
      .xf-cat-delete-btn:hover {
        opacity: 1;
        background: rgba(244, 33, 46, 0.12);
      }

      /* \u5206\u7C7B\u72EC\u7ACB\u5F00\u5173\u5217\u8868\u4E0E\u5361\u7247 */
      .xf-cat-overview-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        background: rgba(255, 255, 255, 0.02);
        border: 1px solid rgba(255, 255, 255, 0.05);
        border-radius: 8px;
        padding: 4px 6px;
        max-height: 115px;
        overflow-y: auto;
      }
      .xf-cat-overview-list::-webkit-scrollbar {
        width: 4px;
      }
      .xf-cat-overview-list::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.15);
        border-radius: 4px;
      }
      .xf-cat-item-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 3px 6px;
        border-radius: 5px;
        background: rgba(255, 255, 255, 0.03);
        transition: background 0.15s ease;
      }
      .xf-cat-item-row:hover {
        background: rgba(255, 255, 255, 0.07);
      }
      .xf-cat-item-info {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        color: #eff3f4;
        cursor: pointer;
        user-select: none;
      }
      .xf-scope-badge {
        font-size: 9px;
        padding: 1px 4px;
        border-radius: 3px;
        background: rgba(244, 33, 46, 0.15);
        color: #f4212e;
        border: 1px solid rgba(244, 33, 46, 0.25);
        font-weight: 500;
        white-space: nowrap;
      }
      .xf-scope-badge-all {
        background: rgba(29, 155, 240, 0.12);
        color: #1d9bf0;
        border: 1px solid rgba(29, 155, 240, 0.2);
      }
      .xf-cat-count {
        font-size: 10px;
        color: #8b98a5;
      }

      /* Mini Switch */
      .xf-mini-switch {
        position: relative;
        display: inline-block;
        width: 28px;
        height: 16px;
        flex-shrink: 0;
        cursor: pointer;
      }
      .xf-mini-switch input {
        opacity: 0;
        width: 0;
        height: 0;
      }
      .xf-mini-slider {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background-color: #333c45;
        transition: 0.2s;
        border-radius: 16px;
      }
      .xf-mini-slider:before {
        position: absolute;
        content: "";
        height: 12px;
        width: 12px;
        left: 2px;
        bottom: 2px;
        background-color: white;
        transition: 0.2s;
        border-radius: 50%;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      }
      .xf-mini-switch input:checked + .xf-mini-slider {
        background-color: #1d9bf0;
      }
      .xf-mini-switch input:checked + .xf-mini-slider:before {
        transform: translateX(12px);
      }

      /* \u5173\u952E\u8BCD\u6DFB\u52A0\u533A */
      .xf-section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 4px;
      }
      .xf-section-title {
        font-size: 12px;
        font-weight: 600;
        color: #8b98a5;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .xf-count-badge {
        font-size: 11px;
        color: #1d9bf0;
        background: rgba(29, 155, 240, 0.12);
        padding: 1px 6px;
        border-radius: 10px;
        font-weight: 600;
      }

      .xf-input-group {
        display: flex;
        gap: 6px;
      }
      .xf-select {
        padding: 0 6px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.15);
        background: rgba(20, 26, 35, 0.9);
        color: #eff3f4;
        font-size: 11px;
        outline: none;
        cursor: pointer;
        width: 95px;
        height: 32px;
        box-sizing: border-box;
        flex-shrink: 0;
      }
      .xf-select:focus {
        border-color: #1d9bf0;
      }
      .xf-select option {
        background: #161e27;
        color: #ffffff;
      }
      .xf-input {
        flex: 1;
        min-width: 0;
        height: 32px;
        padding: 6px 10px;
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.15);
        background: rgba(0, 0, 0, 0.3);
        color: #ffffff;
        font-size: 12px;
        outline: none;
        transition: border-color 0.2s, box-shadow 0.2s;
        box-sizing: border-box;
      }
      .xf-input:focus {
        border-color: #1d9bf0;
        box-shadow: 0 0 0 2px rgba(29, 155, 240, 0.25);
      }
      .xf-btn-add {
        height: 32px;
        padding: 0 12px;
        border: none;
        border-radius: 6px;
        background: #1d9bf0;
        color: #ffffff;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s, transform 0.1s;
        white-space: nowrap;
        display: flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .xf-btn-add:hover {
        background: #1a8cd8;
      }
      .xf-btn-add:active {
        transform: scale(0.96);
      }

      /* \u5173\u952E\u8BCD\u6807\u7B7E\u5217\u8868 */
      .xf-tags-container {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        max-height: 125px;
        overflow-y: auto;
        padding: 2px 1px;
      }
      .xf-tags-container::-webkit-scrollbar {
        width: 4px;
      }
      .xf-tags-container::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 4px;
      }
      .xf-tag {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.06);
        color: #eff3f4;
        padding: 3px 8px;
        border-radius: 12px;
        font-size: 11px;
        transition: all 0.15s ease;
      }
      .xf-tag:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: rgba(255, 255, 255, 0.2);
      }
      .xf-tag-remove {
        cursor: pointer;
        color: #8b98a5;
        font-size: 12px;
        line-height: 1;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 14px;
        height: 14px;
        transition: color 0.15s, transform 0.15s, background-color 0.15s;
      }
      .xf-tag-remove:hover {
        color: #f4212e;
        background: rgba(244, 33, 46, 0.15);
        transform: scale(1.15);
      }
      .xf-empty-state {
        color: #71767b;
        font-size: 12px;
        text-align: center;
        padding: 12px 0;
        width: 100%;
      }

      /* \u5E95\u90E8\u64CD\u4F5C\u6309\u94AE */
      .xf-actions {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        margin-top: 2px;
      }
      .xf-btn-secondary {
        padding: 6px 4px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 6px;
        background: rgba(255, 255, 255, 0.03);
        color: #8b98a5;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.15s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-sizing: border-box;
      }
      .xf-btn-secondary:hover {
        background: rgba(255, 255, 255, 0.08);
        color: #eff3f4;
        border-color: rgba(255, 255, 255, 0.25);
      }
      .xf-btn-primary {
        padding: 6px 8px;
        border: none;
        border-radius: 6px;
        background: #1d9bf0;
        color: #ffffff;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s, transform 0.1s;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-sizing: border-box;
      }
      .xf-btn-primary:hover {
        background: #1a8cd8;
      }
      .xf-btn-primary:active {
        transform: scale(0.96);
      }
      .xf-btn-danger:hover {
        background: rgba(244, 33, 46, 0.14);
        color: #f4212e;
        border-color: rgba(244, 33, 46, 0.35);
      }

      /* \u7EDF\u4E00\u5F39\u7A97 Overlay */
      .xf-modal-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(15, 20, 28, 0.98);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        z-index: 20;
        display: flex;
        flex-direction: column;
        border-radius: 16px;
        padding: 12px 14px;
        box-sizing: border-box;
        animation: xfModalFadeIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes xfModalFadeIn {
        from {
          opacity: 0;
          transform: scale(0.96);
        }
        to {
          opacity: 1;
          transform: scale(1);
        }
      }
      .xf-modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .xf-modal-title-group {
        display: flex;
        align-items: center;
        gap: 6px;
        color: #1d9bf0;
        font-size: 13px;
        font-weight: 700;
      }
      .xf-modal-body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        padding-top: 8px;
        padding-bottom: 4px;
        padding-right: 4px;
        box-sizing: border-box;
      }
      .xf-modal-body::-webkit-scrollbar {
        width: 5px;
      }
      .xf-modal-body::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.25);
        border-radius: 4px;
      }
      .xf-modal-body::-webkit-scrollbar-thumb:hover {
        background: rgba(255, 255, 255, 0.4);
      }
      .xf-modal-tip {
        font-size: 11px;
        color: #8b98a5;
        line-height: 1.4;
      }
      .xf-modal-textarea {
        width: 100%;
        min-height: 75px;
        height: 75px;
        background: rgba(0, 0, 0, 0.4);
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 8px;
        color: #eff3f4;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
        font-size: 11px;
        padding: 8px 10px;
        box-sizing: border-box;
        resize: vertical;
        outline: none;
        line-height: 1.45;
        tab-size: 2;
        transition: border-color 0.2s, box-shadow 0.2s;
      }
      .xf-modal-textarea:focus {
        border-color: #1d9bf0;
        box-shadow: 0 0 0 2px rgba(29, 155, 240, 0.2);
      }
      .xf-modal-actions {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
      }

      /* \u4E91\u540C\u6B65\u7EC4\u4EF6\u6837\u5F0F */
      .xf-sync-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .xf-sync-label {
        font-size: 11px;
        font-weight: 600;
        color: #8b98a5;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .xf-sync-status {
        font-size: 11px;
        color: #8b98a5;
        padding: 6px 10px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.06);
        line-height: 1.4;
        transition: all 0.2s ease;
      }
      .xf-sync-status.success {
        color: #00ba7c;
        border-color: rgba(0, 186, 124, 0.25);
        background: rgba(0, 186, 124, 0.08);
      }
      .xf-sync-status.error {
        color: #f4212e;
        border-color: rgba(244, 33, 46, 0.25);
        background: rgba(244, 33, 46, 0.08);
      }
      .xf-sync-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        margin-top: 2px;
      }
      .xf-sync-sub-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }

      /* \u63D0\u793A Toast */
      #xf-toast {
        position: fixed;
        bottom: 84px;
        right: 24px;
        z-index: 1000000;
        background: rgba(0, 0, 0, 0.85);
        color: #ffffff;
        padding: 8px 16px;
        border-radius: 20px;
        font-size: 13px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.4);
        opacity: 0;
        transform: translateY(8px);
        pointer-events: none;
        transition: opacity 0.2s, transform 0.2s;
      }
      #xf-toast.show {
        opacity: 1;
        transform: translateY(0);
      }
    `;
      document.head.appendChild(style);
    }
    let toastTimer = null;
    function showToast(message) {
      let toast = document.getElementById("xf-toast");
      if (!toast) {
        toast = document.createElement("div");
        toast.id = "xf-toast";
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.classList.remove("show");
      }, 2e3);
    }
    const LUCIDE_ICONS = {
      // 返回 (ArrowLeft)
      arrowLeft: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>`,
      // 浮动按钮图标 (SlidersHorizontal)
      filter: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>`,
      // 头部图标 (Sliders)
      settings: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1d9bf0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="1" x2="7" y1="14" y2="14"/><line x1="9" x2="15" y1="8" y2="8"/><line x1="17" x2="23" y1="16" y2="16"/></svg>`,
      // 视频 (Video)
      video: `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#1d9bf0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.934a.5.5 0 0 0-.777-.416L16 11"/><rect width="14" height="12" x="2" y="6" rx="2"/></svg>`,
      // 屏蔽外链 (Link2Off)
      linkOff: `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f4212e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 1 1 4 8h-2"/><line x1="8" x2="16" y1="12" y2="12"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`,
      // 关键词标签 (Tag)
      tag: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>`,
      // 分类图标 (Folder)
      folder: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>`,
      // 作者/用户图标 (User)
      user: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
      // 编辑/重命名 (Pencil)
      edit: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`,
      // 添加 (Plus)
      plus: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
      // 关闭按钮 (X)
      close: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
      // 移除关键词 (X)
      remove: `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
      // 刷新页面 (RotateCw)
      refresh: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>`,
      // 恢复默认 (RotateCcw)
      reset: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
      // 导出文件 (Download)
      download: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
      // 导入文件 (Upload)
      upload: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>`,
      // 剪贴板 (Clipboard)
      clipboard: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>`,
      // 云同步 (Cloud)
      cloud: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
      // 上传到云 (CloudUpload)
      cloudUpload: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/></svg>`,
      // 从云下载 (CloudDownload)
      cloudDownload: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m8 17 4 4 4-4"/></svg>`,
      // 密钥 (Key)
      key: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/></svg>`,
      // 存档盒子 (Box)
      box: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
      // 复制 (Copy)
      copy: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
      // 成功对勾 (Check)
      check: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
      // 清空 (Trash2)
      trash: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`
    };
    function createPanel() {
      if (document.getElementById("x-filter-fab")) return;
      injectStyles();
      const fab = document.createElement("button");
      fab.id = "x-filter-fab";
      fab.title = "X \u8FC7\u6EE4\u914D\u7F6E";
      fab.innerHTML = `
      ${LUCIDE_ICONS.filter}
      <span class="fab-badge" id="xf-fab-count">${BLOCK_KEYWORDS.length}</span>
    `;
      document.body.appendChild(fab);
      const panel = document.createElement("div");
      panel.id = "x-filter-panel";
      panel.innerHTML = `
      <div class="xf-header">
        <div class="xf-title-group">
          ${LUCIDE_ICONS.settings}
          <h3 class="xf-title">\u8FC7\u6EE4\u8BBE\u7F6E</h3>
        </div>
        <button class="xf-close-btn" id="xf-close-btn" title="\u5173\u95ED">${LUCIDE_ICONS.close}</button>
      </div>

      <div class="xf-body">
        <!-- \u529F\u80FD\u5F00\u5173\u7EC4 -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <!-- \u5F00\u5173 1\uFF1A\u4EC5\u663E\u793A\u89C6\u9891 -->
          <div class="xf-card" style="flex-direction: column; align-items: flex-start; gap: 8px;">
            <div style="display: flex; justify-content: space-between; width: 100%; align-items: center;">
              <div class="xf-card-info">
                <div class="xf-card-title">${LUCIDE_ICONS.video}\u4EC5\u663E\u793A\u89C6\u9891\u63A8\u6587</div>
                <div class="xf-card-desc">\u81EA\u52A8\u9690\u85CF\u7EAF\u6587\u672C\u548C\u7EAF\u56FE\u7247\u63A8\u6587</div>
              </div>
              <label class="xf-switch">
                <input type="checkbox" id="xf-only-video-toggle" ${ONLY_VIDEO ? "checked" : ""}>
                <span class="xf-slider"></span>
              </label>
            </div>
            <div style="display: flex; gap: 6px; width: 100%; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.05);">
               <select id="xf-only-video-scope" class="xf-input" style="height: 24px; font-size: 11px; padding: 0 6px; flex: 1;">
                 <option value="all" ${ONLY_VIDEO_SCOPE === "all" ? "selected" : ""}>\u5305\u62EC\u5E16\u5B50\u5185 (\u5168\u5C40\u751F\u6548)</option>
                 <option value="timeline_only" ${ONLY_VIDEO_SCOPE === "timeline_only" ? "selected" : ""}>\u4E0D\u5305\u62EC\u5E16\u5B50\u5185 (\u4EC5\u65F6\u95F4\u7EBF\u751F\u6548)</option>
               </select>
            </div>
          </div>

          <!-- \u5F00\u5173 2\uFF1A\u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587 -->
          <div class="xf-card" style="flex-direction: column; align-items: flex-start; gap: 8px;">
            <div style="display: flex; justify-content: space-between; width: 100%; align-items: center;">
              <div class="xf-card-info">
                <div class="xf-card-title">${LUCIDE_ICONS.linkOff}\u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587</div>
                <div class="xf-card-desc">\u81EA\u52A8\u8FC7\u6EE4\u6B63\u6587\u5E26\u5916\u94FE\u6216\u7F51\u9875\u5361\u7247\u7684\u5E16\u5B50</div>
              </div>
              <label class="xf-switch">
                <input type="checkbox" id="xf-block-links-toggle" ${BLOCK_LINKS ? "checked" : ""}>
                <span class="xf-slider"></span>
              </label>
            </div>
            <div style="width: 100%; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.05); display: flex; flex-direction: column; gap: 8px;">
              <div style="font-size: 11px; color: #8b98a5;">\u94FE\u63A5\u767D\u540D\u5355 (\u5305\u542B\u4EE5\u4E0B\u5173\u952E\u8BCD\u6216\u57DF\u540D\u7684\u94FE\u63A5\u5C06\u653E\u884C)</div>
              <div id="xf-link-whitelist-tags" style="display: flex; flex-wrap: wrap; gap: 6px; min-height: 24px;"></div>
              <div class="xf-input-group">
                <input type="text" id="xf-link-whitelist-input" class="xf-input" style="font-size: 12px; height: 28px;" placeholder="\u6DFB\u52A0\u57DF\u540D\u6216\u5173\u952E\u8BCD (\u5982: youtube.com)">
                <button class="xf-btn-add" id="xf-btn-add-whitelist" style="height: 28px; padding: 0 10px;">${LUCIDE_ICONS.plus}\u6DFB\u52A0</button>
              </div>
            </div>
          </div>
        </div>

        <!-- \u5173\u952E\u8BCD\u5206\u7C7B\u4E0E\u7BA1\u7406 -->
        <div class="xf-cat-bar">
          <div class="xf-section-header">
            <span class="xf-section-title">${LUCIDE_ICONS.tag}\u5C4F\u853D\u8BCD\u5206\u7C7B</span>
            <span class="xf-count-badge" id="xf-badge-count">${BLOCK_KEYWORDS.length} \u4E2A\u751F\u6548</span>
          </div>

          <!-- \u5206\u7C7B\u6807\u7B7E\u680F -->
          <div class="xf-category-tabs" id="xf-category-tabs"></div>

          <!-- \u5F53\u524D\u5206\u7C7B\u63A7\u5236\u6761 -->
          <div class="xf-cat-status-row" id="xf-cat-status-row"></div>

          <!-- \u5173\u952E\u8BCD\u8F93\u5165\u680F -->
          <div class="xf-input-group">
            <select class="xf-select" id="xf-cat-select" title="\u9009\u62E9\u6DFB\u52A0\u5230\u7684\u5206\u7C7B"></select>
            <input type="text" class="xf-input" id="xf-keyword-input" placeholder="\u8F93\u5165\u5C4F\u853D\u8BCD\uFF0C\u6309\u56DE\u8F66\u6DFB\u52A0..." />
            <button class="xf-btn-add" id="xf-btn-add">${LUCIDE_ICONS.plus}\u6DFB\u52A0</button>
          </div>
        </div>

        <!-- \u5173\u952E\u8BCD\u6807\u7B7E\u5217\u8868 -->
        <div class="xf-tags-container" id="xf-tags-container"></div>

        <!-- \u5E95\u90E8\u5FEB\u6377\u64CD\u4F5C -->
        <div class="xf-actions">
          <button class="xf-btn-secondary" id="xf-btn-sync" title="\u4E91\u7AEF\u591A\u7AEF\u540C\u6B65\u4E0E\u672C\u5730\u914D\u7F6E\u5907\u4EFD" style="grid-column: span 3; font-weight: 600; color: #1d9bf0; border-color: rgba(29, 155, 240, 0.3); background: rgba(29, 155, 240, 0.08);">${LUCIDE_ICONS.cloud}\u540C\u6B65\u4E0E\u5907\u4EFD\u7BA1\u7406</button>
          <button class="xf-btn-secondary" id="xf-btn-reload" title="\u5237\u65B0\u63A8\u7279\u9875\u9762">${LUCIDE_ICONS.refresh}\u5237\u65B0\u9875\u9762</button>
          <button class="xf-btn-secondary" id="xf-btn-reset" title="\u6062\u590D\u9ED8\u8BA4\u5206\u7C7B\u4E0E\u8BCD\u5E93">${LUCIDE_ICONS.reset}\u6062\u590D\u9ED8\u8BA4</button>
          <button class="xf-btn-secondary xf-btn-danger" id="xf-btn-clear" title="\u6E05\u7A7A\u5173\u952E\u8BCD">${LUCIDE_ICONS.trash}\u6E05\u7A7A\u8BCD\u5E93</button>
        </div>
        <input type="file" id="xf-import-file" accept=".json,application/json" style="display:none;" />

        <!-- \u7EDF\u4E00\u540C\u6B65\u4E0E\u5907\u4EFD\u7BA1\u7406\u5F39\u7A97 Overlay -->
        <div class="xf-modal-overlay" id="xf-sync-modal" style="display: none;">
          <div class="xf-modal-header" style="justify-content: flex-start; gap: 8px;">
            <button class="xf-close-btn" id="xf-sync-modal-close-btn" title="\u8FD4\u56DE">${LUCIDE_ICONS.arrowLeft}</button>
            <div class="xf-modal-title-group" style="flex: 1;">
              ${LUCIDE_ICONS.cloud}
              <span class="xf-modal-title">\u540C\u6B65\u4E0E\u5907\u4EFD\u7BA1\u7406</span>
            </div>
          </div>
          <div class="xf-modal-body">
            <!-- \u6A21\u5757 1\uFF1AJSONBin \u4E91\u7AEF\u591A\u7AEF\u540C\u6B65 -->
            <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span style="font-size: 12px; font-weight: 600; color: #eff3f4; display: flex; align-items: center; gap: 5px;">
                  ${LUCIDE_ICONS.cloud} \u4E91\u7AEF\u591A\u7AEF\u540C\u6B65
                </span>
                <a href="https://jsonbin.io" target="_blank" style="color:#1d9bf0;font-size:11px;text-decoration:none;">JSONBin.io \u2197</a>
              </div>

              <div class="xf-sync-field">
                <label class="xf-sync-label">${LUCIDE_ICONS.key}Master Key (API \u5BC6\u94A5)</label>
                <input type="password" class="xf-input" id="xf-sync-key-input" placeholder="\u8F93\u5165 Master Key ($2a$10$...)" />
              </div>
              <div class="xf-sync-field">
                <label class="xf-sync-label">${LUCIDE_ICONS.box}Bin ID (\u4E91\u7AEF\u5B58\u6863 ID)</label>
                <input type="text" class="xf-input" id="xf-sync-bin-input" placeholder="\u9996\u6B21\u4E0A\u4F20\u5C06\u81EA\u52A8\u751F\u6210\uFF1B\u65B0\u8BBE\u5907\u8BF7\u5728\u6B64\u7C98\u8D34" />
              </div>

              <div class="xf-card" style="margin: 0; padding: 6px 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.06); border-radius: 6px;">
                <div class="xf-card-info">
                  <div class="xf-card-title" style="font-size: 11px;">${LUCIDE_ICONS.refresh}\u5F00\u542F\u81EA\u52A8\u4E91\u7AEF\u540C\u6B65</div>
                  <div class="xf-card-desc" style="font-size: 10px;">\u672C\u5730\u4FEE\u6539\u81EA\u52A8\u4E0A\u4F20\uFF0C\u6253\u5F00\u63A8\u7279\u81EA\u52A8\u62C9\u53D6</div>
                </div>
                <label class="xf-switch">
                  <input type="checkbox" id="xf-sync-auto-toggle" />
                  <span class="xf-slider"></span>
                </label>
              </div>

              <div class="xf-sync-status" id="xf-sync-status-box">
                \u72B6\u6001\uFF1A\u672A\u914D\u7F6E\u4E91\u7AEF\u540C\u6B65\u51ED\u8BC1
              </div>

              <div class="xf-sync-actions">
                <button class="xf-btn-primary" id="xf-btn-sync-push" title="\u5C06\u672C\u5730\u6700\u65B0\u914D\u7F6E\u4E0A\u4F20\u5230\u4E91\u7AEF">${LUCIDE_ICONS.cloudUpload}\u4E0A\u4F20\u5230\u4E91\u7AEF</button>
                <button class="xf-btn-primary" id="xf-btn-sync-pull" style="background:#00ba7c;" title="\u4ECE\u4E91\u7AEF\u62C9\u53D6\u5E76\u5E94\u7528\u6700\u65B0\u914D\u7F6E">${LUCIDE_ICONS.cloudDownload}\u4ECE\u4E91\u7AEF\u62C9\u53D6</button>
              </div>
              <button class="xf-btn-secondary" id="xf-btn-sync-copy-bin" style="width: 100%;" title="\u590D\u5236\u5F53\u524D\u7684 Bin ID">${LUCIDE_ICONS.copy}\u590D\u5236 Bin ID</button>
            </div>

            <!-- \u6A21\u5757 2\uFF1A\u672C\u5730\u6587\u4EF6\u4E0E\u526A\u8D34\u677F\u5907\u4EFD -->
            <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span style="font-size: 12px; font-weight: 600; color: #eff3f4; display: flex; align-items: center; gap: 5px;">
                  ${LUCIDE_ICONS.clipboard} \u672C\u5730\u5907\u4EFD\u4E0E\u4EE3\u7801\u5BFC\u5165\u5BFC\u51FA
                </span>
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                <button class="xf-btn-secondary" id="xf-btn-export" title="\u5BFC\u51FA\u914D\u7F6E\u4E3A JSON \u6587\u4EF6">${LUCIDE_ICONS.download}\u5BFC\u51FA JSON \u6587\u4EF6</button>
                <button class="xf-btn-secondary" id="xf-btn-import" title="\u4ECE JSON \u6587\u4EF6\u5BFC\u5165\u914D\u7F6E">${LUCIDE_ICONS.upload}\u5BFC\u5165 JSON \u6587\u4EF6</button>
              </div>

              <textarea class="xf-modal-textarea" id="xf-clipboard-textarea" style="height: 60px; min-height: 60px; font-size: 11px;" placeholder="\u5728\u6B64\u7C98\u8D34 JSON \u914D\u7F6E\u4EE3\u7801\uFF0C\u6216\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u590D\u5236/\u8BFB\u53D6\u526A\u8D34\u677F..." spellcheck="false"></textarea>

              <div class="xf-modal-actions">
                <button class="xf-btn-secondary" id="xf-btn-modal-copy" title="\u590D\u5236\u6587\u672C\u6846\u5185\u5BB9\u5230\u7CFB\u7EDF\u526A\u8D34\u677F">${LUCIDE_ICONS.copy}\u590D\u5236\u914D\u7F6E</button>
                <button class="xf-btn-secondary" id="xf-btn-modal-paste" title="\u4ECE\u7CFB\u7EDF\u526A\u8D34\u677F\u8BFB\u53D6\u5E76\u7C98\u8D34\u5230\u6587\u672C\u6846">${LUCIDE_ICONS.clipboard}\u8BFB\u53D6\u526A\u8D34\u677F</button>
                <button class="xf-btn-secondary" id="xf-btn-modal-clear" title="\u6E05\u7A7A\u6587\u672C\u6846\u5185\u5BB9">${LUCIDE_ICONS.trash}\u6E05\u7A7A</button>
                <button class="xf-btn-primary" id="xf-btn-modal-import" title="\u89E3\u6790\u5E76\u5BFC\u5165\u6587\u672C\u6846\u5185\u7684\u914D\u7F6E">${LUCIDE_ICONS.check}\u786E\u8BA4\u5BFC\u5165</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
      document.body.appendChild(panel);
      const PANEL_OPEN_KEY = "x_filter_panel_open_state";
      const TOAST_MSG_KEY = "x_filter_reload_toast";
      function reloadPage(message) {
        sessionStorage.setItem(PANEL_OPEN_KEY, "true");
        if (message) {
          sessionStorage.setItem(TOAST_MSG_KEY, message);
          showToast(message);
        }
        setTimeout(() => {
          window.location.reload();
        }, 300);
      }
      const toggleVideo = panel.querySelector("#xf-only-video-toggle");
      const toggleLinks = panel.querySelector("#xf-block-links-toggle");
      const catTabsContainer = panel.querySelector("#xf-category-tabs");
      const catStatusRow = panel.querySelector("#xf-cat-status-row");
      const catSelect = panel.querySelector("#xf-cat-select");
      const input = panel.querySelector("#xf-keyword-input");
      const btnAdd = panel.querySelector("#xf-btn-add");
      const tagsContainer = panel.querySelector("#xf-tags-container");
      const badgeCount = panel.querySelector("#xf-badge-count");
      const fabBadge = fab.querySelector("#xf-fab-count");
      const btnExport = panel.querySelector("#xf-btn-export");
      const btnImport = panel.querySelector("#xf-btn-import");
      const btnSync = panel.querySelector("#xf-btn-sync");
      const modalTextarea = panel.querySelector("#xf-clipboard-textarea");
      const modalCopyBtn = panel.querySelector("#xf-btn-modal-copy");
      const modalPasteBtn = panel.querySelector("#xf-btn-modal-paste");
      const modalClearBtn = panel.querySelector("#xf-btn-modal-clear");
      const modalImportBtn = panel.querySelector("#xf-btn-modal-import");
      const syncModal = panel.querySelector("#xf-sync-modal");
      const syncModalCloseBtn = panel.querySelector("#xf-sync-modal-close-btn");
      const syncKeyInput = panel.querySelector("#xf-sync-key-input");
      const syncBinInput = panel.querySelector("#xf-sync-bin-input");
      const syncAutoToggle = panel.querySelector("#xf-sync-auto-toggle");
      const syncStatusBox = panel.querySelector("#xf-sync-status-box");
      const btnSyncPush = panel.querySelector("#xf-btn-sync-push");
      const btnSyncPull = panel.querySelector("#xf-btn-sync-pull");
      const btnSyncCopyBin = panel.querySelector("#xf-btn-sync-copy-bin");
      const importFileInput = panel.querySelector("#xf-import-file");
      const btnReload = panel.querySelector("#xf-btn-reload");
      const btnReset = panel.querySelector("#xf-btn-reset");
      const btnClear = panel.querySelector("#xf-btn-clear");
      const btnClose = panel.querySelector("#xf-close-btn");
      let activeCatTab = "all";
      function updateCategorySelect() {
        const prevVal = catSelect.value;
        catSelect.innerHTML = "";
        CATEGORIES.forEach((cat) => {
          const opt = document.createElement("option");
          opt.value = cat.name;
          opt.textContent = `${cat.name}${cat.scope === "author" ? " [\u4EC5\u540D\u5B57]" : cat.scope === "content" ? " [\u4EC5\u5185\u5BB9]" : ""}`;
          catSelect.appendChild(opt);
        });
        if (activeCatTab !== "all" && CATEGORIES.some((c) => c.name === activeCatTab)) {
          catSelect.value = activeCatTab;
        } else if (CATEGORIES.some((c) => c.name === prevVal)) {
          catSelect.value = prevVal;
        } else if (CATEGORIES.length > 0) {
          catSelect.value = CATEGORIES[0].name;
        }
      }
      function renderCategoryTabs() {
        catTabsContainer.innerHTML = "";
        const allCount = CATEGORIES.reduce(
          (sum, c) => sum + (c.keywords ? c.keywords.length : 0),
          0
        );
        const allTab = document.createElement("div");
        allTab.className = `xf-cat-tab ${activeCatTab === "all" ? "active" : ""}`;
        allTab.innerHTML = `
        <span>\u5168\u90E8</span>
        <span class="xf-cat-tab-badge">${allCount}</span>
      `;
        allTab.onclick = () => {
          activeCatTab = "all";
          renderAll();
        };
        catTabsContainer.appendChild(allTab);
        CATEGORIES.forEach((cat) => {
          const tab = document.createElement("div");
          const isActive = activeCatTab === cat.name;
          const isDisabled = cat.enabled === false;
          tab.className = `xf-cat-tab ${isActive ? "active" : ""} ${isDisabled ? "is-disabled" : ""}`;
          tab.title = `${cat.name} (${cat.scope === "author" ? "\u4EC5\u5339\u914D\u540D\u5B57" : cat.scope === "content" ? "\u4EC5\u5339\u914D\u5185\u5BB9" : "\u5168\u5185\u5BB9"} \xB7 ${cat.enabled ? "\u5DF2\u5F00\u542F" : "\u5DF2\u5173\u95ED"})`;
          tab.innerHTML = `
          <span>${cat.name}</span>
          <span class="xf-cat-tab-badge">${cat.keywords.length}</span>
        `;
          tab.onclick = () => {
            activeCatTab = cat.name;
            renderAll();
          };
          catTabsContainer.appendChild(tab);
        });
        const addCatBtn = document.createElement("button");
        addCatBtn.className = "xf-cat-add-btn";
        addCatBtn.innerHTML = `${LUCIDE_ICONS.plus}\u65B0\u5EFA\u5206\u7C7B`;
        addCatBtn.onclick = () => {
          const name = prompt("\u8BF7\u8F93\u5165\u65B0\u5206\u7C7B\u540D\u79F0\uFF1A");
          if (name && name.trim()) {
            const trimmed = name.trim();
            if (CATEGORIES.some(
              (c) => c.name.toLowerCase() === trimmed.toLowerCase()
            )) {
              showToast("\u8BE5\u5206\u7C7B\u540D\u79F0\u5DF2\u5B58\u5728");
              return;
            }
            const scopeChoice = prompt(
              `\u8BF7\u9009\u62E9\u300C${trimmed}\u300D\u7684\u5339\u914D\u8303\u56F4\uFF1A
\u8F93\u5165 1: \u5168\u5185\u5BB9 (\u6B63\u6587 + \u540D\u5B57)
\u8F93\u5165 2: \u4EC5\u540D\u5B57 (\u4F5C\u8005\u6635\u79F0\u4E0E\u8D26\u53F7)
\u8F93\u5165 3: \u4EC5\u5185\u5BB9 (\u6B63\u6587)`,
              "1"
            );
            const newScope = scopeChoice === "2" ? "author" : scopeChoice === "3" ? "content" : "all";
            const newCat = {
              name: trimmed,
              scope: newScope,
              enabled: true,
              keywords: []
            };
            CATEGORIES.push(newCat);
            CATEGORIES = saveCategories(CATEGORIES);
            activeCatTab = newCat.name;
            renderAll();
            showToast(`\u5DF2\u521B\u5EFA\u5206\u7C7B\u300C${trimmed}\u300D`);
          }
        };
        catTabsContainer.appendChild(addCatBtn);
      }
      function toggleCategoryScope(cat) {
        if (cat.scope === "all") {
          cat.scope = "author";
        } else if (cat.scope === "author") {
          cat.scope = "content";
        } else {
          cat.scope = "all";
        }
        CATEGORIES = saveCategories(CATEGORIES);
        renderAll();
        scan();
        showToast(
          `\u300C${cat.name}\u300D\u8303\u56F4\u5DF2\u5207\u6362\u4E3A\uFF1A${cat.scope === "all" ? "\u5168\u5185\u5BB9" : cat.scope === "author" ? "\u4EC5\u5339\u914D\u540D\u5B57" : "\u4EC5\u5339\u914D\u5185\u5BB9"}`
        );
      }
      function renameCategory(cat) {
        const newName = prompt(`\u8BF7\u8F93\u5165\u300C${cat.name}\u300D\u7684\u65B0\u540D\u79F0\uFF1A`, cat.name);
        if (newName && newName.trim() && newName.trim() !== cat.name) {
          const trimmed = newName.trim();
          if (CATEGORIES.some(
            (c) => c !== cat && c.name.toLowerCase() === trimmed.toLowerCase()
          )) {
            showToast("\u5DF2\u5B58\u5728\u540C\u540D\u5206\u7C7B");
            return;
          }
          const oldName = cat.name;
          cat.name = trimmed;
          if (activeCatTab === oldName) {
            activeCatTab = trimmed;
          }
          CATEGORIES = saveCategories(CATEGORIES);
          renderAll();
          showToast(`\u5206\u7C7B\u300C${oldName}\u300D\u5DF2\u91CD\u547D\u540D\u4E3A\u300C${trimmed}\u300D`);
        }
      }
      function deleteCategory(cat) {
        if (confirm(`\u786E\u5B9A\u5220\u9664\u5206\u7C7B\u300C${cat.name}\u300D\u53CA\u5176\u5305\u542B\u7684\u6240\u6709\u5173\u952E\u8BCD\u5417\uFF1F`)) {
          CATEGORIES = CATEGORIES.filter((c) => c.name !== cat.name);
          CATEGORIES = saveCategories(CATEGORIES);
          if (activeCatTab === cat.name) {
            activeCatTab = "all";
          }
          renderAll();
          scan();
          showToast(`\u5DF2\u5220\u9664\u5206\u7C7B\u300C${cat.name}\u300D`);
        }
      }
      function renderCategoryStatus() {
        catStatusRow.innerHTML = "";
        if (activeCatTab === "all") {
          const overviewDiv = document.createElement("div");
          overviewDiv.className = "xf-cat-overview-list";
          if (CATEGORIES.length === 0) {
            overviewDiv.innerHTML = `<div style="text-align:center;color:#71767b;font-size:11px;padding:8px 0;">\u6682\u65E0\u4EFB\u4F55\u5206\u7C7B\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u65B0\u5EFA\u5206\u7C7B\u300D\u6DFB\u52A0</div>`;
            catStatusRow.appendChild(overviewDiv);
            return;
          }
          CATEGORIES.forEach((cat) => {
            const itemRow = document.createElement("div");
            itemRow.className = "xf-cat-item-row";
            const infoDiv = document.createElement("div");
            infoDiv.className = "xf-cat-item-info";
            infoDiv.title = `\u70B9\u51FB\u67E5\u770B\u300C${cat.name}\u300D\u4E0B\u7684\u5173\u952E\u8BCD`;
            infoDiv.innerHTML = `
            ${cat.scope === "author" ? LUCIDE_ICONS.user : LUCIDE_ICONS.folder}
            <span>${cat.name}</span>
            ${cat.scope === "author" ? `<span class="xf-scope-badge" title="\u70B9\u51FB\u5207\u6362\u8303\u56F4">\u4EC5\u540D\u5B57</span>` : cat.scope === "content" ? `<span class="xf-scope-badge xf-scope-badge-content" title="\u70B9\u51FB\u5207\u6362\u8303\u56F4">\u4EC5\u5185\u5BB9</span>` : `<span class="xf-scope-badge xf-scope-badge-all" title="\u70B9\u51FB\u5207\u6362\u8303\u56F4">\u5168\u5185\u5BB9</span>`}
            <span class="xf-cat-count">${cat.keywords.length}\u8BCD</span>
          `;
            infoDiv.onclick = () => {
              activeCatTab = cat.name;
              renderAll();
            };
            const scopeBadge = infoDiv.querySelector(".xf-scope-badge");
            if (scopeBadge) {
              scopeBadge.onclick = (e) => {
                e.stopPropagation();
                toggleCategoryScope(cat);
              };
            }
            const rightDiv = document.createElement("div");
            rightDiv.style.cssText = "display:flex;align-items:center;gap:6px;";
            const editBtn = document.createElement("button");
            editBtn.className = "xf-cat-edit-btn";
            editBtn.title = `\u91CD\u547D\u540D\u300C${cat.name}\u300D`;
            editBtn.innerHTML = `${LUCIDE_ICONS.edit}`;
            editBtn.onclick = (e) => {
              e.stopPropagation();
              renameCategory(cat);
            };
            const delBtn = document.createElement("button");
            delBtn.className = "xf-cat-edit-btn";
            delBtn.style.color = "#f4212e";
            delBtn.title = `\u5220\u9664\u300C${cat.name}\u300D\u5206\u7C7B`;
            delBtn.innerHTML = `${LUCIDE_ICONS.trash}`;
            delBtn.onclick = (e) => {
              e.stopPropagation();
              deleteCategory(cat);
            };
            const switchLabel = document.createElement("label");
            switchLabel.className = "xf-mini-switch";
            switchLabel.title = `\u5207\u6362\u300C${cat.name}\u300D\u5F00\u5173\u72B6\u6001`;
            switchLabel.innerHTML = `
            <input type="checkbox" ${cat.enabled !== false ? "checked" : ""}>
            <span class="xf-mini-slider"></span>
          `;
            switchLabel.querySelector("input").onchange = (e) => {
              cat.enabled = e.target.checked;
              CATEGORIES = saveCategories(CATEGORIES);
              renderAll();
              scan();
              showToast(
                cat.enabled ? `\u5DF2\u5F00\u542F\u300C${cat.name}\u300D` : `\u5DF2\u5173\u95ED\u300C${cat.name}\u300D`
              );
            };
            rightDiv.appendChild(editBtn);
            rightDiv.appendChild(delBtn);
            rightDiv.appendChild(switchLabel);
            itemRow.appendChild(infoDiv);
            itemRow.appendChild(rightDiv);
            overviewDiv.appendChild(itemRow);
          });
          catStatusRow.appendChild(overviewDiv);
        } else {
          const cat = CATEGORIES.find((c) => c.name === activeCatTab);
          if (!cat) {
            activeCatTab = "all";
            renderAll();
            return;
          }
          const detailRow = document.createElement("div");
          detailRow.className = "xf-cat-detail-row";
          const leftGroup = document.createElement("div");
          leftGroup.style.cssText = "display:flex;align-items:center;gap:6px;";
          leftGroup.innerHTML = `
          <span class="xf-cat-status-title">
            ${cat.scope === "author" ? LUCIDE_ICONS.user : LUCIDE_ICONS.folder}
            <span>${cat.name}</span>
            <span style="font-weight:normal;color:#8b98a5;font-size:11px;">(${cat.keywords.length}\u8BCD)</span>
          </span>
          ${cat.scope === "author" ? `<span class="xf-scope-badge" title="\u70B9\u51FB\u5207\u6362\u8303\u56F4">\u4EC5\u5339\u914D\u540D\u5B57</span>` : cat.scope === "content" ? `<span class="xf-scope-badge xf-scope-badge-content" title="\u70B9\u51FB\u5207\u6362\u8303\u56F4">\u4EC5\u5339\u914D\u5185\u5BB9</span>` : `<span class="xf-scope-badge xf-scope-badge-all" title="\u70B9\u51FB\u5207\u6362\u8303\u56F4">\u5168\u5185\u5BB9</span>`}
        `;
          const scopeBadge = leftGroup.querySelector(".xf-scope-badge");
          if (scopeBadge) {
            scopeBadge.onclick = () => toggleCategoryScope(cat);
          }
          const editBtn = document.createElement("button");
          editBtn.className = "xf-cat-edit-btn";
          editBtn.title = "\u91CD\u547D\u540D\u5206\u7C7B\u540D\u79F0";
          editBtn.innerHTML = `${LUCIDE_ICONS.edit}\u91CD\u547D\u540D`;
          editBtn.onclick = () => renameCategory(cat);
          leftGroup.appendChild(editBtn);
          const actionsDiv = document.createElement("div");
          actionsDiv.className = "xf-cat-status-actions";
          const toggleLabel = document.createElement("label");
          toggleLabel.className = "xf-cat-toggle-label";
          toggleLabel.innerHTML = `
          <span>${cat.enabled !== false ? "\u5DF2\u5F00\u542F" : "\u5DF2\u5173\u95ED"}</span>
          <label class="xf-mini-switch">
            <input type="checkbox" id="xf-cat-enable-toggle" ${cat.enabled !== false ? "checked" : ""}>
            <span class="xf-mini-slider"></span>
          </label>
        `;
          toggleLabel.querySelector("input").onchange = (e) => {
            cat.enabled = e.target.checked;
            CATEGORIES = saveCategories(CATEGORIES);
            renderAll();
            scan();
            showToast(
              cat.enabled ? `\u5DF2\u5F00\u542F\u300C${cat.name}\u300D` : `\u5DF2\u5173\u95ED\u300C${cat.name}\u300D`
            );
          };
          actionsDiv.appendChild(toggleLabel);
          const delBtn = document.createElement("button");
          delBtn.className = "xf-cat-delete-btn";
          delBtn.title = "\u5220\u9664\u6B64\u5206\u7C7B";
          delBtn.innerHTML = `${LUCIDE_ICONS.trash}\u5220\u9664`;
          delBtn.onclick = () => deleteCategory(cat);
          actionsDiv.appendChild(delBtn);
          detailRow.appendChild(leftGroup);
          detailRow.appendChild(actionsDiv);
          catStatusRow.appendChild(detailRow);
        }
      }
      function renderTags() {
        tagsContainer.innerHTML = "";
        if (CATEGORIES.length === 0) {
          tagsContainer.innerHTML = `<div class="xf-empty-state">\u6682\u65E0\u5206\u7C7B\uFF0C\u8BF7\u70B9\u51FB\u4E0A\u65B9\u300C+ \u65B0\u5EFA\u5206\u7C7B\u300D\u5F00\u59CB\u521B\u5EFA</div>`;
          return;
        }
        if (activeCatTab === "all") {
          let totalCount = 0;
          CATEGORIES.forEach((cat) => {
            cat.keywords.forEach((keyword) => {
              totalCount++;
              const tag = document.createElement("div");
              tag.className = "xf-tag";
              tag.innerHTML = `
              <span>${keyword}</span>
              <span class="xf-tag-cat">${cat.name}</span>
              <span class="xf-tag-remove" title="\u4ECE\u300C${cat.name}\u300D\u4E2D\u5220\u9664">${LUCIDE_ICONS.remove}</span>
            `;
              tag.querySelector(".xf-tag-remove").onclick = (e) => {
                if (e) e.stopPropagation();
                cat.keywords = cat.keywords.filter((k) => k !== keyword);
                CATEGORIES = saveCategories(CATEGORIES);
                renderAll();
                scan();
                showToast(`\u5DF2\u4ECE\u300C${cat.name}\u300D\u4E2D\u79FB\u9664\u300C${keyword}\u300D`);
              };
              tagsContainer.appendChild(tag);
            });
          });
          if (totalCount === 0) {
            tagsContainer.innerHTML = `<div class="xf-empty-state">\u6682\u65E0\u5C4F\u853D\u5173\u952E\u8BCD\uFF0C\u6240\u6709\u5408\u89C4\u63A8\u6587\u5C06\u6B63\u5E38\u5C55\u793A</div>`;
          }
        } else {
          const cat = CATEGORIES.find((c) => c.name === activeCatTab);
          if (!cat || cat.keywords.length === 0) {
            tagsContainer.innerHTML = `<div class="xf-empty-state">\u8BE5\u5206\u7C7B\u4E0B\u6682\u65E0\u5173\u952E\u8BCD\uFF0C\u8BF7\u5728\u4E0A\u65B9\u8F93\u5165\u6DFB\u52A0</div>`;
            return;
          }
          if (cat.enabled === false) {
            const warning = document.createElement("div");
            warning.style.cssText = "width:100%;font-size:11px;color:#f4212e;background:rgba(244,33,46,0.1);padding:4px 8px;border-radius:6px;margin-bottom:2px;box-sizing:border-box;";
            warning.textContent = "\u26A0\uFE0F \u8BE5\u5206\u7C7B\u5DF2\u88AB\u7981\u7528\uFF0C\u5176\u4E2D\u5173\u952E\u8BCD\u6682\u4E0D\u751F\u6548";
            tagsContainer.appendChild(warning);
          }
          cat.keywords.forEach((keyword) => {
            const tag = document.createElement("div");
            tag.className = "xf-tag";
            tag.innerHTML = `
            <span>${keyword}</span>
            <span class="xf-tag-remove" title="\u5220\u9664">${LUCIDE_ICONS.remove}</span>
          `;
            tag.querySelector(".xf-tag-remove").onclick = (e) => {
              if (e) e.stopPropagation();
              cat.keywords = cat.keywords.filter((k) => k !== keyword);
              CATEGORIES = saveCategories(CATEGORIES);
              renderAll();
              scan();
              showToast(`\u5DF2\u79FB\u9664\u300C${keyword}\u300D`);
            };
            tagsContainer.appendChild(tag);
          });
        }
      }
      function renderAll() {
        BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);
        badgeCount.textContent = `${BLOCK_KEYWORDS.length} \u4E2A\u751F\u6548`;
        fabBadge.textContent = `${BLOCK_KEYWORDS.length}`;
        renderCategoryTabs();
        renderCategoryStatus();
        updateCategorySelect();
        renderTags();
      }
      function addKeyword() {
        const val = input.value.trim();
        if (!val) return;
        if (CATEGORIES.length === 0) {
          showToast("\u8BF7\u5148\u65B0\u5EFA\u5206\u7C7B\u540E\u518D\u6DFB\u52A0\u5173\u952E\u8BCD");
          return;
        }
        const targetCatName = (activeCatTab !== "all" ? activeCatTab : catSelect.value) || CATEGORIES[0] && CATEGORIES[0].name;
        const targetCat = CATEGORIES.find((c) => c.name === targetCatName);
        if (!targetCat) {
          showToast("\u672A\u627E\u5230\u76EE\u6807\u5206\u7C7B");
          return;
        }
        const exists = targetCat.keywords.some(
          (item) => item.toLowerCase() === val.toLowerCase()
        );
        if (exists) {
          showToast(`\u300C${targetCat.name}\u300D\u4E2D\u5DF2\u5B58\u5728\u8BE5\u5173\u952E\u8BCD`);
          input.value = "";
          return;
        }
        targetCat.keywords.push(val);
        CATEGORIES = saveCategories(CATEGORIES);
        input.value = "";
        renderAll();
        scan();
        showToast(`\u5DF2\u6DFB\u52A0\u300C${val}\u300D\u5230\u300C${targetCat.name}\u300D`);
      }
      toggleVideo.onchange = () => {
        ONLY_VIDEO = toggleVideo.checked;
        saveOnlyVideoSetting(ONLY_VIDEO);
        scan();
        showToast(ONLY_VIDEO ? "\u5DF2\u5F00\u542F: \u4EC5\u663E\u793A\u89C6\u9891" : "\u5DF2\u5173\u95ED: \u663E\u793A\u6240\u6709\u7C7B\u578B\u63A8\u6587");
      };
      const scopeVideo = panel.querySelector("#xf-only-video-scope");
      if (scopeVideo) {
        scopeVideo.onchange = () => {
          ONLY_VIDEO_SCOPE = scopeVideo.value;
          saveOnlyVideoScopeSetting(ONLY_VIDEO_SCOPE);
          scan();
          showToast(`\u4EC5\u663E\u793A\u89C6\u9891\u8303\u56F4\u5DF2\u5207\u6362\u4E3A: ${ONLY_VIDEO_SCOPE === "all" ? "\u5305\u62EC\u5E16\u5B50\u5185" : "\u4E0D\u5305\u62EC\u5E16\u5B50\u5185"}`);
        };
      }
      toggleLinks.onchange = () => {
        BLOCK_LINKS = toggleLinks.checked;
        saveBlockLinksSetting(BLOCK_LINKS);
        scan();
        showToast(
          BLOCK_LINKS ? "\u5DF2\u5F00\u542F: \u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587" : "\u5DF2\u5173\u95ED: \u5141\u8BB8\u542B\u94FE\u63A5\u63A8\u6587"
        );
      };
      const whitelistTagsContainer = panel.querySelector("#xf-link-whitelist-tags");
      const whitelistInput = panel.querySelector("#xf-link-whitelist-input");
      const btnAddWhitelist = panel.querySelector("#xf-btn-add-whitelist");
      function renderWhitelistTags() {
        if (!whitelistTagsContainer) return;
        whitelistTagsContainer.innerHTML = "";
        if (LINK_WHITELIST.length === 0) {
          whitelistTagsContainer.innerHTML = `<span style="font-size:11px;color:rgba(255,255,255,0.3);line-height:24px;">\u6682\u65E0\u767D\u540D\u5355</span>`;
          return;
        }
        LINK_WHITELIST.forEach((item) => {
          const tag = document.createElement("div");
          tag.className = "xf-tag";
          tag.innerHTML = `
          <span>${item}</span>
          <span class="xf-tag-remove" title="\u5220\u9664">${LUCIDE_ICONS.remove}</span>
        `;
          tag.querySelector(".xf-tag-remove").onclick = (e) => {
            if (e) e.stopPropagation();
            LINK_WHITELIST = LINK_WHITELIST.filter((w) => w !== item);
            saveLinkWhitelist(LINK_WHITELIST);
            renderWhitelistTags();
            scan();
          };
          whitelistTagsContainer.appendChild(tag);
        });
      }
      if (btnAddWhitelist && whitelistInput) {
        let addWhitelistItem = function() {
          const val = whitelistInput.value.trim();
          if (!val) return;
          if (LINK_WHITELIST.some((w) => w.toLowerCase() === val.toLowerCase())) {
            showToast("\u8BE5\u767D\u540D\u5355\u9879\u5DF2\u5B58\u5728");
            return;
          }
          LINK_WHITELIST.push(val);
          saveLinkWhitelist(LINK_WHITELIST);
          whitelistInput.value = "";
          renderWhitelistTags();
          scan();
          showToast("\u5DF2\u6DFB\u52A0\u81F3\u94FE\u63A5\u767D\u540D\u5355");
        };
        btnAddWhitelist.onclick = addWhitelistItem;
        whitelistInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") addWhitelistItem();
        });
        renderWhitelistTags();
      }
      btnAdd.onclick = addKeyword;
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          addKeyword();
        }
      });
      globalToggleVideo = toggleVideo;
      globalToggleLinks = toggleLinks;
      globalRenderAll = renderAll;
      globalUpdateSyncStatusUI = updateSyncStatusUI;
      function copyTextToClipboard(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text);
        }
        return new Promise((resolve, reject) => {
          try {
            const textarea = document.createElement("textarea");
            textarea.value = text;
            textarea.style.position = "fixed";
            textarea.style.left = "-9999px";
            textarea.style.top = "-9999px";
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();
            const successful = document.execCommand("copy");
            document.body.removeChild(textarea);
            if (successful) {
              resolve();
            } else {
              reject(new Error("execCommand copy failed"));
            }
          } catch (err) {
            reject(err);
          }
        });
      }
      btnExport.onclick = (e) => {
        e.stopPropagation();
        try {
          const jsonStr = generateConfigJSON();
          const blob = new Blob([jsonStr], {
            type: "application/json;charset=utf-8"
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const dateStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
          a.href = url;
          a.download = `x_filter_config_${dateStr}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast("\u5DF2\u6210\u529F\u5BFC\u51FA\u914D\u7F6E\u6587\u4EF6");
        } catch (err) {
          console.error("[X-Filter] \u5BFC\u51FA\u5931\u8D25:", err);
          showToast("\u5BFC\u51FA\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
        }
      };
      btnImport.onclick = (e) => {
        e.stopPropagation();
        importFileInput.value = "";
        importFileInput.click();
      };
      importFileInput.onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
          parseAndApplyConfig(event.target.result || "");
        };
        reader.readAsText(file, "utf-8");
      };
      modalCopyBtn.onclick = (e) => {
        e.stopPropagation();
        const content = modalTextarea.value || generateConfigJSON();
        copyTextToClipboard(content).then(() => {
          showToast("\u5DF2\u6210\u529F\u590D\u5236\u914D\u7F6E\u5230\u526A\u8D34\u677F\uFF01");
          const originalHTML = modalCopyBtn.innerHTML;
          modalCopyBtn.innerHTML = `${LUCIDE_ICONS.check}\u5DF2\u590D\u5236`;
          setTimeout(() => {
            modalCopyBtn.innerHTML = originalHTML;
          }, 1500);
        }).catch(() => {
          modalTextarea.focus();
          modalTextarea.select();
          showToast("\u8BF7\u76F4\u63A5\u6309 Ctrl+C / \u2318+C \u590D\u5236\u6587\u672C\u6846\u5185\u5BB9");
        });
      };
      modalPasteBtn.onclick = (e) => {
        e.stopPropagation();
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then((clipText) => {
            if (clipText && clipText.trim()) {
              modalTextarea.value = clipText;
              showToast("\u5DF2\u6210\u529F\u4ECE\u526A\u8D34\u677F\u7C98\u8D34\u5185\u5BB9");
            } else {
              showToast("\u526A\u8D34\u677F\u5185\u5BB9\u4E3A\u7A7A");
            }
          }).catch(() => {
            modalTextarea.focus();
            showToast("\u6D4F\u89C8\u5668\u6743\u9650\u53D7\u9650\uFF0C\u8BF7\u5728\u6587\u672C\u6846\u6309 Ctrl+V / \u2318+V \u7C98\u8D34");
          });
        } else {
          modalTextarea.focus();
          showToast("\u8BF7\u76F4\u63A5\u5728\u6587\u672C\u6846\u6309 Ctrl+V / \u2318+V \u7C98\u8D34");
        }
      };
      modalClearBtn.onclick = (e) => {
        e.stopPropagation();
        modalTextarea.value = "";
        modalTextarea.focus();
        showToast("\u5DF2\u6E05\u7A7A\u6587\u672C\u6846");
      };
      modalImportBtn.onclick = (e) => {
        e.stopPropagation();
        const success = parseAndApplyConfig(modalTextarea.value);
        if (success) {
          updateSyncStatusUI();
        }
      };
      function updateSyncStatusUI() {
        const syncSettings = getSyncSettings();
        syncKeyInput.value = syncSettings.apiKey || "";
        syncBinInput.value = syncSettings.binId || "";
        if (syncAutoToggle) {
          syncAutoToggle.checked = Boolean(syncSettings.autoSync);
        }
        if (!syncSettings.apiKey) {
          syncStatusBox.className = "xf-sync-status";
          syncStatusBox.textContent = "\u72B6\u6001\uFF1A\u672A\u914D\u7F6E Master Key \u5BC6\u94A5";
        } else if (!syncSettings.binId) {
          syncStatusBox.className = "xf-sync-status";
          syncStatusBox.textContent = "\u72B6\u6001\uFF1A\u5DF2\u914D\u7F6E\u5BC6\u94A5\uFF0C\u5C1A\u672A\u521B\u5EFA/\u7ED1\u5B9A Bin \u5B58\u6863";
        } else {
          syncStatusBox.className = "xf-sync-status success";
          const autoText = syncSettings.autoSync ? " \xB7 \u81EA\u52A8\u540C\u6B65\u5DF2\u5F00\u542F" : "";
          syncStatusBox.textContent = syncSettings.lastSyncTime ? `\u72B6\u6001\uFF1A\u5DF2\u7ED1\u5B9A (${syncSettings.binId.slice(0, 8)}...) \xB7 \u4E0A\u6B21\u540C\u6B65: ${syncSettings.lastSyncTime}${autoText}` : `\u72B6\u6001\uFF1A\u5DF2\u7ED1\u5B9A Bin ID (${syncSettings.binId.slice(0, 8)}...)${autoText}`;
        }
      }
      function openSyncModal() {
        updateSyncStatusUI();
        modalTextarea.value = generateConfigJSON();
        syncModal.style.display = "flex";
        setTimeout(() => {
          if (!syncKeyInput.value) syncKeyInput.focus();
          else if (!syncBinInput.value) syncBinInput.focus();
        }, 50);
      }
      function closeSyncModal() {
        syncModal.style.display = "none";
      }
      btnSync.onclick = (e) => {
        e.stopPropagation();
        openSyncModal();
      };
      syncModalCloseBtn.onclick = (e) => {
        e.stopPropagation();
        closeSyncModal();
      };
      if (syncAutoToggle) {
        syncAutoToggle.onchange = () => {
          const isChecked = syncAutoToggle.checked;
          const syncSettings = saveSyncSettings({ autoSync: isChecked });
          updateSyncStatusUI();
          if (isChecked) {
            if (!syncSettings.apiKey || !syncSettings.binId) {
              showToast("\u5DF2\u5F00\u542F\u81EA\u52A8\u540C\u6B65 (\u8BF7\u914D\u7F6E\u5E76\u7ED1\u5B9A Master Key \u4E0E Bin ID)");
            } else {
              showToast(
                "\u2705 \u5DF2\u5F00\u542F\u81EA\u52A8\u540C\u6B65\uFF01\u672C\u5730\u4FEE\u6539\u5C06\u81EA\u52A8\u4E0A\u4F20\uFF0C\u6253\u5F00\u63A8\u7279\u5C06\u81EA\u52A8\u62C9\u53D6"
              );
              scheduleAutoPush();
            }
          } else {
            showToast("\u5DF2\u5173\u95ED\u81EA\u52A8\u540C\u6B65");
          }
        };
      }
      function handleSyncInputChange() {
        let apiKey = syncKeyInput.value.trim();
        let binId = syncBinInput.value.trim();
        if (apiKey.includes("#") || apiKey.includes(":") && !apiKey.startsWith("http")) {
          const parts = apiKey.split(/[#:]/);
          if (parts[0] && parts[1]) {
            apiKey = parts[0].trim();
            binId = parts[1].trim();
            syncKeyInput.value = apiKey;
            syncBinInput.value = binId;
          }
        }
        if (binId.includes("/b/")) {
          const match = binId.match(/\/b\/([a-zA-Z0-9]+)/);
          if (match && match[1]) {
            binId = match[1];
            syncBinInput.value = binId;
          }
        }
        saveSyncSettings({
          apiKey,
          binId,
          lastSyncTime: getSyncSettings().lastSyncTime || ""
        });
        updateSyncStatusUI();
      }
      syncKeyInput.addEventListener("input", handleSyncInputChange);
      syncBinInput.addEventListener("input", handleSyncInputChange);
      btnSyncPush.onclick = async (e) => {
        e.stopPropagation();
        const apiKey = syncKeyInput.value.trim();
        const binId = syncBinInput.value.trim();
        if (!apiKey) {
          showToast("\u8BF7\u5148\u8F93\u5165 Master Key \u5BC6\u94A5");
          syncKeyInput.focus();
          return;
        }
        const originalHTML = btnSyncPush.innerHTML;
        btnSyncPush.innerHTML = "\u6B63\u5728\u4E0A\u4F20...";
        btnSyncPush.disabled = true;
        try {
          const configData = {
            name: "XFilter-Config",
            version: "2.9.3",
            exportTime: (/* @__PURE__ */ new Date()).toISOString(),
            settings: {
              onlyVideo: ONLY_VIDEO,
              blockLinks: BLOCK_LINKS,
              linkWhitelist: LINK_WHITELIST
            },
            categories: CATEGORIES
          };
          const resultBinId = await pushToJsonBin(apiKey, binId, configData);
          const nowStr = (/* @__PURE__ */ new Date()).toLocaleString("zh-CN");
          syncBinInput.value = resultBinId;
          saveSyncSettings({
            apiKey,
            binId: resultBinId,
            lastSyncTime: nowStr
          });
          updateSyncStatusUI();
          copyTextToClipboard(resultBinId).catch(() => {
          });
          showToast("\u2705 \u5DF2\u4E0A\u4F20\u5230\u4E91\u7AEF\uFF01\u5DF2\u81EA\u52A8\u590D\u5236 Bin ID");
        } catch (err) {
          console.error("[X-Filter] \u4E91\u7AEF\u4E0A\u4F20\u5931\u8D25:", err);
          syncStatusBox.className = "xf-sync-status error";
          syncStatusBox.textContent = `\u4E0A\u4F20\u5931\u8D25: ${err.message}`;
          showToast(`\u4E0A\u4F20\u5931\u8D25: ${err.message}`);
        } finally {
          btnSyncPush.innerHTML = originalHTML;
          btnSyncPush.disabled = false;
        }
      };
      btnSyncPull.onclick = async (e) => {
        e.stopPropagation();
        const apiKey = syncKeyInput.value.trim();
        const binId = syncBinInput.value.trim();
        if (!apiKey) {
          showToast("\u8BF7\u5148\u8F93\u5165 Master Key \u5BC6\u94A5");
          syncKeyInput.focus();
          return;
        }
        if (!binId) {
          showToast("\u8BF7\u5148\u8F93\u5165 Bin ID (\u4E91\u7AEF\u5B58\u6863 ID)");
          syncBinInput.focus();
          return;
        }
        const originalHTML = btnSyncPull.innerHTML;
        btnSyncPull.innerHTML = "\u6B63\u5728\u62C9\u53D6...";
        btnSyncPull.disabled = true;
        try {
          const remoteRecord = await pullFromJsonBin(apiKey, binId);
          const success = parseAndApplyConfig(JSON.stringify(remoteRecord));
          if (success) {
            const nowStr = (/* @__PURE__ */ new Date()).toLocaleString("zh-CN");
            saveSyncSettings({
              apiKey,
              binId,
              lastSyncTime: nowStr
            });
            updateSyncStatusUI();
            showToast("\u{1F389} \u5DF2\u6210\u529F\u4ECE\u4E91\u7AEF\u62C9\u53D6\u5E76\u5E94\u7528\u6700\u65B0\u914D\u7F6E\uFF01");
          }
        } catch (err) {
          console.error("[X-Filter] \u4E91\u7AEF\u62C9\u53D6\u5931\u8D25:", err);
          syncStatusBox.className = "xf-sync-status error";
          syncStatusBox.textContent = `\u62C9\u53D6\u5931\u8D25: ${err.message}`;
          showToast(`\u62C9\u53D6\u5931\u8D25: ${err.message}`);
        } finally {
          btnSyncPull.innerHTML = originalHTML;
          btnSyncPull.disabled = false;
        }
      };
      btnSyncCopyBin.onclick = (e) => {
        e.stopPropagation();
        const binId = syncBinInput.value.trim();
        if (!binId) {
          showToast("\u5C1A\u672A\u751F\u6210\u6216\u586B\u5199 Bin ID");
          return;
        }
        copyTextToClipboard(binId).then(() => showToast("\u5DF2\u590D\u5236 Bin ID \u5230\u526A\u8D34\u677F\uFF01")).catch(() => showToast("\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u590D\u5236"));
      };
      btnReload.onclick = () => {
        reloadPage("\u6B63\u5728\u5237\u65B0\u9875\u9762...");
      };
      btnReset.onclick = () => {
        if (confirm("\u786E\u5B9A\u6062\u590D\u4E3A\u9ED8\u8BA4\u5206\u7C7B\u53CA\u5173\u952E\u8BCD\u5217\u8868\u5417\uFF1F")) {
          CATEGORIES = saveCategories(DEFAULT_CATEGORIES);
          activeCatTab = "all";
          renderAll();
          scan();
          showToast("\u5DF2\u6062\u590D\u9ED8\u8BA4\u5206\u7C7B\u53CA\u5173\u952E\u8BCD");
        }
      };
      btnClear.onclick = () => {
        if (activeCatTab === "all") {
          if (confirm("\u786E\u5B9A\u6E05\u7A7A\u6240\u6709\u5206\u7C7B\u4E0B\u7684\u5C4F\u853D\u5173\u952E\u8BCD\u5417\uFF1F")) {
            CATEGORIES.forEach((c) => c.keywords = []);
            CATEGORIES = saveCategories(CATEGORIES);
            renderAll();
            scan();
            showToast("\u5DF2\u6E05\u7A7A\u6240\u6709\u5173\u952E\u8BCD");
          }
        } else {
          const cat = CATEGORIES.find((c) => c.name === activeCatTab);
          if (cat && confirm(`\u786E\u5B9A\u6E05\u7A7A\u5206\u7C7B\u300C${cat.name}\u300D\u4E0B\u7684\u6240\u6709\u5173\u952E\u8BCD\u5417\uFF1F`)) {
            cat.keywords = [];
            CATEGORIES = saveCategories(CATEGORIES);
            renderAll();
            scan();
            showToast(`\u5DF2\u6E05\u7A7A\u300C${cat.name}\u300D\u5173\u952E\u8BCD`);
          }
        }
      };
      const FAB_MARGIN = 16;
      const FAB_SIZE = 48;
      let isDragging = false;
      let hasMoved = false;
      let startX = 0;
      let startY = 0;
      let initialLeft = 0;
      let initialTop = 0;
      function getSavedFabPos() {
        try {
          const saved = localStorage.getItem(STORAGE_KEY_FAB_POS);
          if (saved) {
            return JSON.parse(saved);
          }
        } catch (e) {
        }
        return null;
      }
      function saveFabPos(pos) {
        try {
          localStorage.setItem(STORAGE_KEY_FAB_POS, JSON.stringify(pos));
        } catch (e) {
        }
      }
      function applyFabPosition(left, top, animate = false) {
        if (!animate) {
          fab.style.transition = "none";
        } else {
          fab.style.transition = "left 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), top 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), transform 0.2s ease, box-shadow 0.2s ease";
        }
        fab.style.left = `${left}px`;
        fab.style.top = `${top}px`;
        fab.style.right = "auto";
        fab.style.bottom = "auto";
      }
      function updatePanelPosition(side, fabTop) {
        const winH = window.innerHeight;
        if (side === "left") {
          panel.style.left = `${FAB_MARGIN}px`;
          panel.style.right = "auto";
        } else {
          panel.style.right = `${FAB_MARGIN}px`;
          panel.style.left = "auto";
        }
        if (fabTop >= winH / 2) {
          const bottomOffset = Math.max(FAB_MARGIN, winH - fabTop + 10);
          panel.style.bottom = `${bottomOffset}px`;
          panel.style.top = "auto";
          panel.style.maxHeight = `${Math.min(720, winH - bottomOffset - FAB_MARGIN)}px`;
        } else {
          const topOffset = Math.max(FAB_MARGIN, fabTop + FAB_SIZE + 10);
          panel.style.top = `${topOffset}px`;
          panel.style.bottom = "auto";
          panel.style.maxHeight = `${Math.min(720, winH - topOffset - FAB_MARGIN)}px`;
        }
      }
      function snapToEdge(currentLeft, currentTop) {
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        const midX = currentLeft + FAB_SIZE / 2;
        const side = midX < winW / 2 ? "left" : "right";
        const targetLeft = side === "left" ? FAB_MARGIN : winW - FAB_SIZE - FAB_MARGIN;
        const targetTop = Math.max(
          FAB_MARGIN,
          Math.min(currentTop, winH - FAB_SIZE - FAB_MARGIN)
        );
        applyFabPosition(targetLeft, targetTop, true);
        saveFabPos({ side, topRatio: targetTop / winH });
        updatePanelPosition(side, targetTop);
      }
      function restoreFabPosition() {
        const saved = getSavedFabPos();
        const winW = window.innerWidth;
        const winH = window.innerHeight;
        if (saved && saved.side && typeof saved.topRatio === "number") {
          const targetLeft = saved.side === "left" ? FAB_MARGIN : winW - FAB_SIZE - FAB_MARGIN;
          const targetTop = Math.max(
            FAB_MARGIN,
            Math.min(saved.topRatio * winH, winH - FAB_SIZE - FAB_MARGIN)
          );
          applyFabPosition(targetLeft, targetTop, false);
          updatePanelPosition(saved.side, targetTop);
        } else {
          const targetLeft = winW - FAB_SIZE - 24;
          const targetTop = winH - FAB_SIZE - 24;
          applyFabPosition(targetLeft, targetTop, false);
          updatePanelPosition("right", targetTop);
        }
      }
      fab.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        isDragging = true;
        hasMoved = false;
        startX = e.clientX;
        startY = e.clientY;
        const rect = fab.getBoundingClientRect();
        initialLeft = rect.left;
        initialTop = rect.top;
        fab.setPointerCapture(e.pointerId);
        fab.classList.add("is-dragging");
      });
      fab.addEventListener("pointermove", (e) => {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (!hasMoved && Math.hypot(dx, dy) > 4) {
          hasMoved = true;
        }
        if (hasMoved) {
          const curLeft = initialLeft + dx;
          const curTop = initialTop + dy;
          applyFabPosition(curLeft, curTop, false);
        }
      });
      const handlePointerUp = (e) => {
        if (!isDragging) return;
        isDragging = false;
        fab.classList.remove("is-dragging");
        try {
          fab.releasePointerCapture(e.pointerId);
        } catch (err) {
        }
        if (hasMoved) {
          const rect = fab.getBoundingClientRect();
          snapToEdge(rect.left, rect.top);
        } else {
          togglePanel();
        }
      };
      fab.addEventListener("pointerup", handlePointerUp);
      fab.addEventListener("pointercancel", handlePointerUp);
      window.addEventListener("resize", () => {
        restoreFabPosition();
      });
      function openPanel() {
        panel.classList.add("active");
        sessionStorage.setItem(PANEL_OPEN_KEY, "true");
        const rect = fab.getBoundingClientRect();
        const midX = rect.left + FAB_SIZE / 2;
        const side = midX < window.innerWidth / 2 ? "left" : "right";
        updatePanelPosition(side, rect.top);
        input.focus();
      }
      function closePanel() {
        panel.classList.remove("active");
        sessionStorage.removeItem(PANEL_OPEN_KEY);
      }
      function togglePanel() {
        const isOpen = panel.classList.contains("active");
        if (isOpen) {
          closePanel();
        } else {
          openPanel();
        }
      }
      btnClose.onclick = () => {
        closePanel();
      };
      panel.addEventListener("click", (e) => {
        e.stopPropagation();
      });
      document.addEventListener("click", (e) => {
        if (panel.classList.contains("active")) {
          const path = e.composedPath ? e.composedPath() : [];
          if (!path.includes(panel) && !path.includes(fab) && !panel.contains(e.target) && !fab.contains(e.target)) {
            closePanel();
          }
        }
      });
      restoreFabPosition();
      renderAll();
      if (sessionStorage.getItem(PANEL_OPEN_KEY) === "true") {
        openPanel();
      }
      const pendingToast = sessionStorage.getItem(TOAST_MSG_KEY);
      if (pendingToast) {
        sessionStorage.removeItem(TOAST_MSG_KEY);
        setTimeout(() => {
          showToast(pendingToast);
        }, 350);
      }
    }
    let lastVisibilitySync = Date.now();
    function init() {
      scan();
      createPanel();
      checkAutoSyncOnStartup();
      const observer = new MutationObserver(() => {
        scan();
        if (!document.getElementById("x-filter-fab")) {
          createPanel();
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          const now = Date.now();
          if (now - lastVisibilitySync > 3 * 60 * 1e3) {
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
  })();
})();
