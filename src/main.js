
(function () {
  "use strict";
  console.log("🚀 XFilter successfully updated to v2.9.5 from GitHub!");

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

    const res = await customFetch(
      `https://api.jsonbin.io/v3/b/${binId}/latest`,
      {
        method: "GET",
        headers: {
          "X-Master-Key": apiKey,
        },
      },
    );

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
        const newBinId = await pushToJsonBin(
          sync.apiKey,
          sync.binId,
          configData,
        );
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
                scope: ["author", "content"].includes(cat.scope) ? cat.scope : "all",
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
              scope: ["author", "content"].includes(cat.scope) ? cat.scope : "all",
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
          `导入成功！共 ${CATEGORIES.length} 个分类，${BLOCK_KEYWORDS.length} 个生效词`,
        );
      }
      return true;
    } catch (err) {
      isApplyingRemote = false;
      console.error("[X-Filter] 解析配置失败:", err);
      if (!options.silent)
        showToast("导入失败: 请确保输入的是合法的 JSON 格式");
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
    return ["youtube.com", "bilibili.com", "pixiv.net"]; // Default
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
      return LINK_WHITELIST.some(w => w && lower.includes(w.toLowerCase()));
    }

    // 1. 检查外链卡片 / 预览组件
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
    const userNameElements = tweet.querySelectorAll(
      '[data-testid="User-Name"]',
    );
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

  // =========================================================
  // 帖子显示 / 隐藏控制
  // =========================================================
  const pending = new WeakMap();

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

    // 1. 优先检查关键词屏蔽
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

        // 再次检测关键词
        if (containsBlockedKeyword(tweet)) {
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
      .querySelectorAll('article[data-testid="tweet"]')
      .forEach(checkTweet);
  }

  // =========================================================
  // UI 样式与现代设计
  // =========================================================
  function injectStyles() {
    if (document.getElementById("x-filter-custom-style")) return;

    const style = document.createElement("style");
    style.id = "x-filter-custom-style";
    style.textContent = `
      /* 浮动圆形按钮 */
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

      /* 配置面板 */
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

      /* 头部 */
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

      /* 内容区域 */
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

      /* 功能卡片 / 行 */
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

      /* 开关 Switch 组件 */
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

      /* 分类标签栏 */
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

      /* 分类状态与操作条 */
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

      /* 分类独立开关列表与卡片 */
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

      /* 关键词添加区 */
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

      /* 关键词标签列表 */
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

      /* 底部操作按钮 */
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

      /* 统一弹窗 Overlay */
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

      /* 云同步组件样式 */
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

      /* 提示 Toast */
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

  // =========================================================
  // Toast 提示
  // =========================================================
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
    }, 2000);
  }

  // =========================================================
  // Lucide 图标 SVG 集
  // =========================================================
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
    trash: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`,
  };

  // =========================================================
  // 现代化配置面板 UI
  // =========================================================
  function createPanel() {
    if (document.getElementById("x-filter-fab")) return;

    injectStyles();

    // 1. 浮动触发按钮
    const fab = document.createElement("button");
    fab.id = "x-filter-fab";
    fab.title = "X 过滤配置";
    fab.innerHTML = `
      ${LUCIDE_ICONS.filter}
      <span class="fab-badge" id="xf-fab-count">${BLOCK_KEYWORDS.length}</span>
    `;
    document.body.appendChild(fab);

    // 2. 主面板
    const panel = document.createElement("div");
    panel.id = "x-filter-panel";
    panel.innerHTML = `
      <div class="xf-header">
        <div class="xf-title-group">
          ${LUCIDE_ICONS.settings}
          <h3 class="xf-title">过滤设置</h3>
        </div>
        <button class="xf-close-btn" id="xf-close-btn" title="关闭">${LUCIDE_ICONS.close}</button>
      </div>

      <div class="xf-body">
        <!-- 功能开关组 -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <!-- 开关 1：仅显示视频 -->
          <div class="xf-card" style="flex-direction: column; align-items: flex-start; gap: 8px;">
            <div style="display: flex; justify-content: space-between; width: 100%; align-items: center;">
              <div class="xf-card-info">
                <div class="xf-card-title">${LUCIDE_ICONS.video}仅显示视频推文</div>
                <div class="xf-card-desc">自动隐藏纯文本和纯图片推文</div>
              </div>
              <label class="xf-switch">
                <input type="checkbox" id="xf-only-video-toggle" ${ONLY_VIDEO ? "checked" : ""}>
                <span class="xf-slider"></span>
              </label>
            </div>
            <div style="display: flex; gap: 6px; width: 100%; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.05);">
               <select id="xf-only-video-scope" class="xf-input" style="height: 24px; font-size: 11px; padding: 0 6px; flex: 1;">
                 <option value="all" ${ONLY_VIDEO_SCOPE === 'all' ? 'selected' : ''}>包括帖子内 (全局生效)</option>
                 <option value="timeline_only" ${ONLY_VIDEO_SCOPE === 'timeline_only' ? 'selected' : ''}>不包括帖子内 (仅时间线生效)</option>
               </select>
            </div>
          </div>

          <!-- 开关 2：屏蔽含链接推文 -->
          <div class="xf-card" style="flex-direction: column; align-items: flex-start; gap: 8px;">
            <div style="display: flex; justify-content: space-between; width: 100%; align-items: center;">
              <div class="xf-card-info">
                <div class="xf-card-title">${LUCIDE_ICONS.linkOff}屏蔽含链接推文</div>
                <div class="xf-card-desc">自动过滤正文带外链或网页卡片的帖子</div>
              </div>
              <label class="xf-switch">
                <input type="checkbox" id="xf-block-links-toggle" ${BLOCK_LINKS ? "checked" : ""}>
                <span class="xf-slider"></span>
              </label>
            </div>
            <div style="width: 100%; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.05); display: flex; flex-direction: column; gap: 8px;">
              <div style="font-size: 11px; color: #8b98a5;">链接白名单 (包含以下关键词或域名的链接将放行)</div>
              <div id="xf-link-whitelist-tags" style="display: flex; flex-wrap: wrap; gap: 6px; min-height: 24px;"></div>
              <div class="xf-input-group">
                <input type="text" id="xf-link-whitelist-input" class="xf-input" style="font-size: 12px; height: 28px;" placeholder="添加域名或关键词 (如: youtube.com)">
                <button class="xf-btn-add" id="xf-btn-add-whitelist" style="height: 28px; padding: 0 10px;">${LUCIDE_ICONS.plus}添加</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 关键词分类与管理 -->
        <div class="xf-cat-bar">
          <div class="xf-section-header">
            <span class="xf-section-title">${LUCIDE_ICONS.tag}屏蔽词分类</span>
            <span class="xf-count-badge" id="xf-badge-count">${BLOCK_KEYWORDS.length} 个生效</span>
          </div>

          <!-- 分类标签栏 -->
          <div class="xf-category-tabs" id="xf-category-tabs"></div>

          <!-- 当前分类控制条 -->
          <div class="xf-cat-status-row" id="xf-cat-status-row"></div>

          <!-- 关键词输入栏 -->
          <div class="xf-input-group">
            <select class="xf-select" id="xf-cat-select" title="选择添加到的分类"></select>
            <input type="text" class="xf-input" id="xf-keyword-input" placeholder="输入屏蔽词，按回车添加..." />
            <button class="xf-btn-add" id="xf-btn-add">${LUCIDE_ICONS.plus}添加</button>
          </div>
        </div>

        <!-- 关键词标签列表 -->
        <div class="xf-tags-container" id="xf-tags-container"></div>

        <!-- 底部快捷操作 -->
        <div class="xf-actions">
          <button class="xf-btn-secondary" id="xf-btn-sync" title="云端多端同步与本地配置备份" style="grid-column: span 3; font-weight: 600; color: #1d9bf0; border-color: rgba(29, 155, 240, 0.3); background: rgba(29, 155, 240, 0.08);">${LUCIDE_ICONS.cloud}同步与备份管理</button>
          <button class="xf-btn-secondary" id="xf-btn-reload" title="刷新推特页面">${LUCIDE_ICONS.refresh}刷新页面</button>
          <button class="xf-btn-secondary" id="xf-btn-reset" title="恢复默认分类与词库">${LUCIDE_ICONS.reset}恢复默认</button>
          <button class="xf-btn-secondary xf-btn-danger" id="xf-btn-clear" title="清空关键词">${LUCIDE_ICONS.trash}清空词库</button>
        </div>
        <input type="file" id="xf-import-file" accept=".json,application/json" style="display:none;" />

        <!-- 统一同步与备份管理弹窗 Overlay -->
        <div class="xf-modal-overlay" id="xf-sync-modal" style="display: none;">
          <div class="xf-modal-header" style="justify-content: flex-start; gap: 8px;">
            <button class="xf-close-btn" id="xf-sync-modal-close-btn" title="返回">${LUCIDE_ICONS.arrowLeft}</button>
            <div class="xf-modal-title-group" style="flex: 1;">
              ${LUCIDE_ICONS.cloud}
              <span class="xf-modal-title">同步与备份管理</span>
            </div>
          </div>
          <div class="xf-modal-body">
            <!-- 模块 1：JSONBin 云端多端同步 -->
            <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span style="font-size: 12px; font-weight: 600; color: #eff3f4; display: flex; align-items: center; gap: 5px;">
                  ${LUCIDE_ICONS.cloud} 云端多端同步
                </span>
                <a href="https://jsonbin.io" target="_blank" style="color:#1d9bf0;font-size:11px;text-decoration:none;">JSONBin.io ↗</a>
              </div>

              <div class="xf-sync-field">
                <label class="xf-sync-label">${LUCIDE_ICONS.key}Master Key (API 密钥)</label>
                <input type="password" class="xf-input" id="xf-sync-key-input" placeholder="输入 Master Key ($2a$10$...)" />
              </div>
              <div class="xf-sync-field">
                <label class="xf-sync-label">${LUCIDE_ICONS.box}Bin ID (云端存档 ID)</label>
                <input type="text" class="xf-input" id="xf-sync-bin-input" placeholder="首次上传将自动生成；新设备请在此粘贴" />
              </div>

              <div class="xf-card" style="margin: 0; padding: 6px 8px; background: rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.06); border-radius: 6px;">
                <div class="xf-card-info">
                  <div class="xf-card-title" style="font-size: 11px;">${LUCIDE_ICONS.refresh}开启自动云端同步</div>
                  <div class="xf-card-desc" style="font-size: 10px;">本地修改自动上传，打开推特自动拉取</div>
                </div>
                <label class="xf-switch">
                  <input type="checkbox" id="xf-sync-auto-toggle" />
                  <span class="xf-slider"></span>
                </label>
              </div>

              <div class="xf-sync-status" id="xf-sync-status-box">
                状态：未配置云端同步凭证
              </div>

              <div class="xf-sync-actions">
                <button class="xf-btn-primary" id="xf-btn-sync-push" title="将本地最新配置上传到云端">${LUCIDE_ICONS.cloudUpload}上传到云端</button>
                <button class="xf-btn-primary" id="xf-btn-sync-pull" style="background:#00ba7c;" title="从云端拉取并应用最新配置">${LUCIDE_ICONS.cloudDownload}从云端拉取</button>
              </div>
              <button class="xf-btn-secondary" id="xf-btn-sync-copy-bin" style="width: 100%;" title="复制当前的 Bin ID">${LUCIDE_ICONS.copy}复制 Bin ID</button>
            </div>

            <!-- 模块 2：本地文件与剪贴板备份 -->
            <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between;">
                <span style="font-size: 12px; font-weight: 600; color: #eff3f4; display: flex; align-items: center; gap: 5px;">
                  ${LUCIDE_ICONS.clipboard} 本地备份与代码导入导出
                </span>
              </div>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                <button class="xf-btn-secondary" id="xf-btn-export" title="导出配置为 JSON 文件">${LUCIDE_ICONS.download}导出 JSON 文件</button>
                <button class="xf-btn-secondary" id="xf-btn-import" title="从 JSON 文件导入配置">${LUCIDE_ICONS.upload}导入 JSON 文件</button>
              </div>

              <textarea class="xf-modal-textarea" id="xf-clipboard-textarea" style="height: 60px; min-height: 60px; font-size: 11px;" placeholder="在此粘贴 JSON 配置代码，或点击下方按钮复制/读取剪贴板..." spellcheck="false"></textarea>

              <div class="xf-modal-actions">
                <button class="xf-btn-secondary" id="xf-btn-modal-copy" title="复制文本框内容到系统剪贴板">${LUCIDE_ICONS.copy}复制配置</button>
                <button class="xf-btn-secondary" id="xf-btn-modal-paste" title="从系统剪贴板读取并粘贴到文本框">${LUCIDE_ICONS.clipboard}读取剪贴板</button>
                <button class="xf-btn-secondary" id="xf-btn-modal-clear" title="清空文本框内容">${LUCIDE_ICONS.trash}清空</button>
                <button class="xf-btn-primary" id="xf-btn-modal-import" title="解析并导入文本框内的配置">${LUCIDE_ICONS.check}确认导入</button>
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

    // 元素引用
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

    let activeCatTab = "all"; // "all" 或具体的 category id

    // 渲染分类选项下拉框
    function updateCategorySelect() {
      const prevVal = catSelect.value;
      catSelect.innerHTML = "";
      CATEGORIES.forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat.name;
        opt.textContent = `${cat.name}${cat.scope === "author" ? " [仅名字]" : cat.scope === "content" ? " [仅内容]" : ""}`;
        catSelect.appendChild(opt);
      });

      if (
        activeCatTab !== "all" &&
        CATEGORIES.some((c) => c.name === activeCatTab)
      ) {
        catSelect.value = activeCatTab;
      } else if (CATEGORIES.some((c) => c.name === prevVal)) {
        catSelect.value = prevVal;
      } else if (CATEGORIES.length > 0) {
        catSelect.value = CATEGORIES[0].name;
      }
    }

    // 渲染分类切换标签栏
    function renderCategoryTabs() {
      catTabsContainer.innerHTML = "";

      // 全部标签
      const allCount = CATEGORIES.reduce(
        (sum, c) => sum + (c.keywords ? c.keywords.length : 0),
        0,
      );
      const allTab = document.createElement("div");
      allTab.className = `xf-cat-tab ${activeCatTab === "all" ? "active" : ""}`;
      allTab.innerHTML = `
        <span>全部</span>
        <span class="xf-cat-tab-badge">${allCount}</span>
      `;
      allTab.onclick = () => {
        activeCatTab = "all";
        renderAll();
      };
      catTabsContainer.appendChild(allTab);

      // 各分类标签
      CATEGORIES.forEach((cat) => {
        const tab = document.createElement("div");
        const isActive = activeCatTab === cat.name;
        const isDisabled = cat.enabled === false;
        tab.className = `xf-cat-tab ${isActive ? "active" : ""} ${isDisabled ? "is-disabled" : ""}`;
        tab.title = `${cat.name} (${cat.scope === "author" ? "仅匹配名字" : cat.scope === "content" ? "仅匹配内容" : "全内容"} · ${cat.enabled ? "已开启" : "已关闭"})`;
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

      // 新增分类按钮
      const addCatBtn = document.createElement("button");
      addCatBtn.className = "xf-cat-add-btn";
      addCatBtn.innerHTML = `${LUCIDE_ICONS.plus}新建分类`;
      addCatBtn.onclick = () => {
        const name = prompt("请输入新分类名称：");
        if (name && name.trim()) {
          const trimmed = name.trim();
          if (
            CATEGORIES.some(
              (c) => c.name.toLowerCase() === trimmed.toLowerCase(),
            )
          ) {
            showToast("该分类名称已存在");
            return;
          }
          const scopeChoice = prompt(
            `请选择「${trimmed}」的匹配范围：\n输入 1: 全内容 (正文 + 名字)\n输入 2: 仅名字 (作者昵称与账号)\n输入 3: 仅内容 (正文)`,
            "1"
          );
          const newScope = scopeChoice === "2" ? "author" : scopeChoice === "3" ? "content" : "all";
          const newCat = {
            name: trimmed,
            scope: newScope,
            enabled: true,
            keywords: [],
          };
          CATEGORIES.push(newCat);
          CATEGORIES = saveCategories(CATEGORIES);
          activeCatTab = newCat.name;
          renderAll();
          showToast(`已创建分类「${trimmed}」`);
        }
      };
      catTabsContainer.appendChild(addCatBtn);
    }

    // 切换分类屏蔽范围 (仅名字 <-> 仅内容 <-> 全内容)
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
        `「${cat.name}」范围已切换为：${cat.scope === "all" ? "全内容" : cat.scope === "author" ? "仅匹配名字" : "仅匹配内容"}`,
      );
    }

    // 重命名分类
    function renameCategory(cat) {
      const newName = prompt(`请输入「${cat.name}」的新名称：`, cat.name);
      if (newName && newName.trim() && newName.trim() !== cat.name) {
        const trimmed = newName.trim();
        if (
          CATEGORIES.some(
            (c) => c !== cat && c.name.toLowerCase() === trimmed.toLowerCase(),
          )
        ) {
          showToast("已存在同名分类");
          return;
        }
        const oldName = cat.name;
        cat.name = trimmed;
        if (activeCatTab === oldName) {
          activeCatTab = trimmed;
        }
        CATEGORIES = saveCategories(CATEGORIES);
        renderAll();
        showToast(`分类「${oldName}」已重命名为「${trimmed}」`);
      }
    }

    // 删除分类
    function deleteCategory(cat) {
      if (confirm(`确定删除分类「${cat.name}」及其包含的所有关键词吗？`)) {
        CATEGORIES = CATEGORIES.filter((c) => c.name !== cat.name);
        CATEGORIES = saveCategories(CATEGORIES);
        if (activeCatTab === cat.name) {
          activeCatTab = "all";
        }
        renderAll();
        scan();
        showToast(`已删除分类「${cat.name}」`);
      }
    }

    // 渲染分类控制条与独立开关列表
    function renderCategoryStatus() {
      catStatusRow.innerHTML = "";
      if (activeCatTab === "all") {
        const overviewDiv = document.createElement("div");
        overviewDiv.className = "xf-cat-overview-list";

        if (CATEGORIES.length === 0) {
          overviewDiv.innerHTML = `<div style="text-align:center;color:#71767b;font-size:11px;padding:8px 0;">暂无任何分类，点击上方「新建分类」添加</div>`;
          catStatusRow.appendChild(overviewDiv);
          return;
        }

        CATEGORIES.forEach((cat) => {
          const itemRow = document.createElement("div");
          itemRow.className = "xf-cat-item-row";

          // 左侧信息（点击快速进入该分类）
          const infoDiv = document.createElement("div");
          infoDiv.className = "xf-cat-item-info";
          infoDiv.title = `点击查看「${cat.name}」下的关键词`;
          infoDiv.innerHTML = `
            ${cat.scope === "author" ? LUCIDE_ICONS.user : LUCIDE_ICONS.folder}
            <span>${cat.name}</span>
            ${
              cat.scope === "author"
                ? `<span class="xf-scope-badge" title="点击切换范围">仅名字</span>`
                : cat.scope === "content"
                ? `<span class="xf-scope-badge xf-scope-badge-content" title="点击切换范围">仅内容</span>`
                : `<span class="xf-scope-badge xf-scope-badge-all" title="点击切换范围">全内容</span>`
            }
            <span class="xf-cat-count">${cat.keywords.length}词</span>
          `;
          infoDiv.onclick = () => {
            activeCatTab = cat.name;
            renderAll();
          };

          // 范围标签点击直接切换范围
          const scopeBadge = infoDiv.querySelector(".xf-scope-badge");
          if (scopeBadge) {
            scopeBadge.onclick = (e) => {
              e.stopPropagation();
              toggleCategoryScope(cat);
            };
          }

          // 右侧操作区：编辑按钮 + 删除按钮 + 独立开关
          const rightDiv = document.createElement("div");
          rightDiv.style.cssText = "display:flex;align-items:center;gap:6px;";

          const editBtn = document.createElement("button");
          editBtn.className = "xf-cat-edit-btn";
          editBtn.title = `重命名「${cat.name}」`;
          editBtn.innerHTML = `${LUCIDE_ICONS.edit}`;
          editBtn.onclick = (e) => {
            e.stopPropagation();
            renameCategory(cat);
          };

          const delBtn = document.createElement("button");
          delBtn.className = "xf-cat-edit-btn";
          delBtn.style.color = "#f4212e";
          delBtn.title = `删除「${cat.name}」分类`;
          delBtn.innerHTML = `${LUCIDE_ICONS.trash}`;
          delBtn.onclick = (e) => {
            e.stopPropagation();
            deleteCategory(cat);
          };

          const switchLabel = document.createElement("label");
          switchLabel.className = "xf-mini-switch";
          switchLabel.title = `切换「${cat.name}」开关状态`;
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
              cat.enabled ? `已开启「${cat.name}」` : `已关闭「${cat.name}」`,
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
            <span style="font-weight:normal;color:#8b98a5;font-size:11px;">(${cat.keywords.length}词)</span>
          </span>
          ${
            cat.scope === "author"
              ? `<span class="xf-scope-badge" title="点击切换范围">仅匹配名字</span>`
              : cat.scope === "content"
              ? `<span class="xf-scope-badge xf-scope-badge-content" title="点击切换范围">仅匹配内容</span>`
              : `<span class="xf-scope-badge xf-scope-badge-all" title="点击切换范围">全内容</span>`
          }
        `;

        const scopeBadge = leftGroup.querySelector(".xf-scope-badge");
        if (scopeBadge) {
          scopeBadge.onclick = () => toggleCategoryScope(cat);
        }

        const editBtn = document.createElement("button");
        editBtn.className = "xf-cat-edit-btn";
        editBtn.title = "重命名分类名称";
        editBtn.innerHTML = `${LUCIDE_ICONS.edit}重命名`;
        editBtn.onclick = () => renameCategory(cat);
        leftGroup.appendChild(editBtn);

        const actionsDiv = document.createElement("div");
        actionsDiv.className = "xf-cat-status-actions";

        // 启用/禁用该分类独立开关
        const toggleLabel = document.createElement("label");
        toggleLabel.className = "xf-cat-toggle-label";
        toggleLabel.innerHTML = `
          <span>${cat.enabled !== false ? "已开启" : "已关闭"}</span>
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
            cat.enabled ? `已开启「${cat.name}」` : `已关闭「${cat.name}」`,
          );
        };
        actionsDiv.appendChild(toggleLabel);

        // 删除按钮 (所有分类均可删除)
        const delBtn = document.createElement("button");
        delBtn.className = "xf-cat-delete-btn";
        delBtn.title = "删除此分类";
        delBtn.innerHTML = `${LUCIDE_ICONS.trash}删除`;
        delBtn.onclick = () => deleteCategory(cat);
        actionsDiv.appendChild(delBtn);

        detailRow.appendChild(leftGroup);
        detailRow.appendChild(actionsDiv);
        catStatusRow.appendChild(detailRow);
      }
    }

    // 渲染关键词标签列表
    function renderTags() {
      tagsContainer.innerHTML = "";

      if (CATEGORIES.length === 0) {
        tagsContainer.innerHTML = `<div class="xf-empty-state">暂无分类，请点击上方「+ 新建分类」开始创建</div>`;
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
              <span class="xf-tag-remove" title="从「${cat.name}」中删除">${LUCIDE_ICONS.remove}</span>
            `;
            tag.querySelector(".xf-tag-remove").onclick = (e) => {
              if (e) e.stopPropagation();
              cat.keywords = cat.keywords.filter((k) => k !== keyword);
              CATEGORIES = saveCategories(CATEGORIES);
              renderAll();
              scan();
              showToast(`已从「${cat.name}」中移除「${keyword}」`);
            };
            tagsContainer.appendChild(tag);
          });
        });

        if (totalCount === 0) {
          tagsContainer.innerHTML = `<div class="xf-empty-state">暂无屏蔽关键词，所有合规推文将正常展示</div>`;
        }
      } else {
        const cat = CATEGORIES.find((c) => c.name === activeCatTab);
        if (!cat || cat.keywords.length === 0) {
          tagsContainer.innerHTML = `<div class="xf-empty-state">该分类下暂无关键词，请在上方输入添加</div>`;
          return;
        }

        if (cat.enabled === false) {
          const warning = document.createElement("div");
          warning.style.cssText =
            "width:100%;font-size:11px;color:#f4212e;background:rgba(244,33,46,0.1);padding:4px 8px;border-radius:6px;margin-bottom:2px;box-sizing:border-box;";
          warning.textContent = "⚠️ 该分类已被禁用，其中关键词暂不生效";
          tagsContainer.appendChild(warning);
        }

        cat.keywords.forEach((keyword) => {
          const tag = document.createElement("div");
          tag.className = "xf-tag";
          tag.innerHTML = `
            <span>${keyword}</span>
            <span class="xf-tag-remove" title="删除">${LUCIDE_ICONS.remove}</span>
          `;
          tag.querySelector(".xf-tag-remove").onclick = (e) => {
            if (e) e.stopPropagation();
            cat.keywords = cat.keywords.filter((k) => k !== keyword);
            CATEGORIES = saveCategories(CATEGORIES);
            renderAll();
            scan();
            showToast(`已移除「${keyword}」`);
          };
          tagsContainer.appendChild(tag);
        });
      }
    }

    // 全局重绘更新
    function renderAll() {
      BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);
      badgeCount.textContent = `${BLOCK_KEYWORDS.length} 个生效`;
      fabBadge.textContent = `${BLOCK_KEYWORDS.length}`;

      renderCategoryTabs();
      renderCategoryStatus();
      updateCategorySelect();
      renderTags();
    }

    // 添加关键词
    function addKeyword() {
      const val = input.value.trim();
      if (!val) return;

      if (CATEGORIES.length === 0) {
        showToast("请先新建分类后再添加关键词");
        return;
      }

      const targetCatName =
        (activeCatTab !== "all" ? activeCatTab : catSelect.value) ||
        (CATEGORIES[0] && CATEGORIES[0].name);
      const targetCat = CATEGORIES.find((c) => c.name === targetCatName);

      if (!targetCat) {
        showToast("未找到目标分类");
        return;
      }

      const exists = targetCat.keywords.some(
        (item) => item.toLowerCase() === val.toLowerCase(),
      );
      if (exists) {
        showToast(`「${targetCat.name}」中已存在该关键词`);
        input.value = "";
        return;
      }

      targetCat.keywords.push(val);
      CATEGORIES = saveCategories(CATEGORIES);
      input.value = "";
      renderAll();
      scan();
      showToast(`已添加「${val}」到「${targetCat.name}」`);
    }

    // 切换「仅显示视频」开关
    toggleVideo.onchange = () => {
      ONLY_VIDEO = toggleVideo.checked;
      saveOnlyVideoSetting(ONLY_VIDEO);
      scan();
      showToast(ONLY_VIDEO ? "已开启: 仅显示视频" : "已关闭: 显示所有类型推文");
    };

    const scopeVideo = panel.querySelector("#xf-only-video-scope");
    if (scopeVideo) {
      scopeVideo.onchange = () => {
        ONLY_VIDEO_SCOPE = scopeVideo.value;
        saveOnlyVideoScopeSetting(ONLY_VIDEO_SCOPE);
        scan();
        showToast(`仅显示视频范围已切换为: ${ONLY_VIDEO_SCOPE === "all" ? "包括帖子内" : "不包括帖子内"}`);
      };
    }

    // 切换「屏蔽含链接推文」开关
    toggleLinks.onchange = () => {
      BLOCK_LINKS = toggleLinks.checked;
      saveBlockLinksSetting(BLOCK_LINKS);
      scan();
      showToast(
        BLOCK_LINKS ? "已开启: 屏蔽含链接推文" : "已关闭: 允许含链接推文",
      );
    };

    const whitelistTagsContainer = panel.querySelector("#xf-link-whitelist-tags");
    const whitelistInput = panel.querySelector("#xf-link-whitelist-input");
    const btnAddWhitelist = panel.querySelector("#xf-btn-add-whitelist");

    function renderWhitelistTags() {
      if (!whitelistTagsContainer) return;
      whitelistTagsContainer.innerHTML = "";
      if (LINK_WHITELIST.length === 0) {
         whitelistTagsContainer.innerHTML = `<span style="font-size:11px;color:rgba(255,255,255,0.3);line-height:24px;">暂无白名单</span>`;
         return;
      }
      LINK_WHITELIST.forEach((item) => {
        const tag = document.createElement("div");
        tag.className = "xf-tag";
        tag.innerHTML = `
          <span>${item}</span>
          <span class="xf-tag-remove" title="删除">${LUCIDE_ICONS.remove}</span>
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
      function addWhitelistItem() {
        const val = whitelistInput.value.trim();
        if (!val) return;
        if (LINK_WHITELIST.some(w => w.toLowerCase() === val.toLowerCase())) {
          showToast("该白名单项已存在");
          return;
        }
        LINK_WHITELIST.push(val);
        saveLinkWhitelist(LINK_WHITELIST);
        whitelistInput.value = "";
        renderWhitelistTags();
        scan();
        showToast("已添加至链接白名单");
      }
      btnAddWhitelist.onclick = addWhitelistItem;
      whitelistInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") addWhitelistItem();
      });
      renderWhitelistTags();
    }

    // 绑定事件
    btnAdd.onclick = addKeyword;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        addKeyword();
      }
    });

    // 全局 UI 与渲染函数桥接
    globalToggleVideo = toggleVideo;
    globalToggleLinks = toggleLinks;
    globalRenderAll = renderAll;
    globalUpdateSyncStatusUI = updateSyncStatusUI;

    // 复制文本到系统剪贴板（带 fallback）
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

    // 导出配置文件 (JSON 文件下载)
    btnExport.onclick = (e) => {
      e.stopPropagation();
      try {
        const jsonStr = generateConfigJSON();
        const blob = new Blob([jsonStr], {
          type: "application/json;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const dateStr = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `x_filter_config_${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast("已成功导出配置文件");
      } catch (err) {
        console.error("[X-Filter] 导出失败:", err);
        showToast("导出失败，请重试");
      }
    };

    // 导入配置文件 (JSON 文件读取)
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

    // 模态框内的复制配置代码按钮
    modalCopyBtn.onclick = (e) => {
      e.stopPropagation();
      const content = modalTextarea.value || generateConfigJSON();
      copyTextToClipboard(content)
        .then(() => {
          showToast("已成功复制配置到剪贴板！");
          const originalHTML = modalCopyBtn.innerHTML;
          modalCopyBtn.innerHTML = `${LUCIDE_ICONS.check}已复制`;
          setTimeout(() => {
            modalCopyBtn.innerHTML = originalHTML;
          }, 1500);
        })
        .catch(() => {
          modalTextarea.focus();
          modalTextarea.select();
          showToast("请直接按 Ctrl+C / ⌘+C 复制文本框内容");
        });
    };

    // 模态框内的读取剪贴板按钮
    modalPasteBtn.onclick = (e) => {
      e.stopPropagation();
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard
          .readText()
          .then((clipText) => {
            if (clipText && clipText.trim()) {
              modalTextarea.value = clipText;
              showToast("已成功从剪贴板粘贴内容");
            } else {
              showToast("剪贴板内容为空");
            }
          })
          .catch(() => {
            modalTextarea.focus();
            showToast("浏览器权限受限，请在文本框按 Ctrl+V / ⌘+V 粘贴");
          });
      } else {
        modalTextarea.focus();
        showToast("请直接在文本框按 Ctrl+V / ⌘+V 粘贴");
      }
    };

    // 模态框内的清空文本框按钮
    modalClearBtn.onclick = (e) => {
      e.stopPropagation();
      modalTextarea.value = "";
      modalTextarea.focus();
      showToast("已清空文本框");
    };

    // 模态框内的确认导入按钮
    modalImportBtn.onclick = (e) => {
      e.stopPropagation();
      const success = parseAndApplyConfig(modalTextarea.value);
      if (success) {
        updateSyncStatusUI();
      }
    };

    // =========================================================
    // JSONBin.io 云端同步逻辑 (双输入框模式 + 自动同步支持)
    // =========================================================
    function updateSyncStatusUI() {
      const syncSettings = getSyncSettings();
      syncKeyInput.value = syncSettings.apiKey || "";
      syncBinInput.value = syncSettings.binId || "";
      if (syncAutoToggle) {
        syncAutoToggle.checked = Boolean(syncSettings.autoSync);
      }

      if (!syncSettings.apiKey) {
        syncStatusBox.className = "xf-sync-status";
        syncStatusBox.textContent = "状态：未配置 Master Key 密钥";
      } else if (!syncSettings.binId) {
        syncStatusBox.className = "xf-sync-status";
        syncStatusBox.textContent = "状态：已配置密钥，尚未创建/绑定 Bin 存档";
      } else {
        syncStatusBox.className = "xf-sync-status success";
        const autoText = syncSettings.autoSync ? " · 自动同步已开启" : "";
        syncStatusBox.textContent = syncSettings.lastSyncTime
          ? `状态：已绑定 (${syncSettings.binId.slice(0, 8)}...) · 上次同步: ${syncSettings.lastSyncTime}${autoText}`
          : `状态：已绑定 Bin ID (${syncSettings.binId.slice(0, 8)}...)${autoText}`;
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

    // 自动同步开关切换事件
    if (syncAutoToggle) {
      syncAutoToggle.onchange = () => {
        const isChecked = syncAutoToggle.checked;
        const syncSettings = saveSyncSettings({ autoSync: isChecked });
        updateSyncStatusUI();

        if (isChecked) {
          if (!syncSettings.apiKey || !syncSettings.binId) {
            showToast("已开启自动同步 (请配置并绑定 Master Key 与 Bin ID)");
          } else {
            showToast(
              "✅ 已开启自动同步！本地修改将自动上传，打开推特将自动拉取",
            );
            scheduleAutoPush();
          }
        } else {
          showToast("已关闭自动同步");
        }
      };
    }

    // 输入框变动即时保存（带智能分流与过滤）
    function handleSyncInputChange() {
      let apiKey = syncKeyInput.value.trim();
      let binId = syncBinInput.value.trim();

      // 智能分流：如果用户在 Key 输入框中直接粘贴了 Key#BinId 或 Key:BinId 组合码
      if (
        apiKey.includes("#") ||
        (apiKey.includes(":") && !apiKey.startsWith("http"))
      ) {
        const parts = apiKey.split(/[#:]/);
        if (parts[0] && parts[1]) {
          apiKey = parts[0].trim();
          binId = parts[1].trim();
          syncKeyInput.value = apiKey;
          syncBinInput.value = binId;
        }
      }

      // 智能提取：如果用户在 Bin ID 框中粘贴了包含 URL 的完整链接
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
        lastSyncTime: getSyncSettings().lastSyncTime || "",
      });
      updateSyncStatusUI();
    }
    syncKeyInput.addEventListener("input", handleSyncInputChange);
    syncBinInput.addEventListener("input", handleSyncInputChange);

    // 点击上传
    btnSyncPush.onclick = async (e) => {
      e.stopPropagation();
      const apiKey = syncKeyInput.value.trim();
      const binId = syncBinInput.value.trim();

      if (!apiKey) {
        showToast("请先输入 Master Key 密钥");
        syncKeyInput.focus();
        return;
      }

      const originalHTML = btnSyncPush.innerHTML;
      btnSyncPush.innerHTML = "正在上传...";
      btnSyncPush.disabled = true;

      try {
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

        const resultBinId = await pushToJsonBin(apiKey, binId, configData);
        const nowStr = new Date().toLocaleString("zh-CN");

        syncBinInput.value = resultBinId;
        saveSyncSettings({
          apiKey,
          binId: resultBinId,
          lastSyncTime: nowStr,
        });

        updateSyncStatusUI();
        copyTextToClipboard(resultBinId).catch(() => {});
        showToast("✅ 已上传到云端！已自动复制 Bin ID");
      } catch (err) {
        console.error("[X-Filter] 云端上传失败:", err);
        syncStatusBox.className = "xf-sync-status error";
        syncStatusBox.textContent = `上传失败: ${err.message}`;
        showToast(`上传失败: ${err.message}`);
      } finally {
        btnSyncPush.innerHTML = originalHTML;
        btnSyncPush.disabled = false;
      }
    };

    // 点击拉取
    btnSyncPull.onclick = async (e) => {
      e.stopPropagation();
      const apiKey = syncKeyInput.value.trim();
      const binId = syncBinInput.value.trim();

      if (!apiKey) {
        showToast("请先输入 Master Key 密钥");
        syncKeyInput.focus();
        return;
      }
      if (!binId) {
        showToast("请先输入 Bin ID (云端存档 ID)");
        syncBinInput.focus();
        return;
      }

      const originalHTML = btnSyncPull.innerHTML;
      btnSyncPull.innerHTML = "正在拉取...";
      btnSyncPull.disabled = true;

      try {
        const remoteRecord = await pullFromJsonBin(apiKey, binId);
        const success = parseAndApplyConfig(JSON.stringify(remoteRecord));

        if (success) {
          const nowStr = new Date().toLocaleString("zh-CN");
          saveSyncSettings({
            apiKey,
            binId,
            lastSyncTime: nowStr,
          });
          updateSyncStatusUI();
          showToast("🎉 已成功从云端拉取并应用最新配置！");
        }
      } catch (err) {
        console.error("[X-Filter] 云端拉取失败:", err);
        syncStatusBox.className = "xf-sync-status error";
        syncStatusBox.textContent = `拉取失败: ${err.message}`;
        showToast(`拉取失败: ${err.message}`);
      } finally {
        btnSyncPull.innerHTML = originalHTML;
        btnSyncPull.disabled = false;
      }
    };

    // 复制 Bin ID 按钮
    btnSyncCopyBin.onclick = (e) => {
      e.stopPropagation();
      const binId = syncBinInput.value.trim();
      if (!binId) {
        showToast("尚未生成或填写 Bin ID");
        return;
      }
      copyTextToClipboard(binId)
        .then(() => showToast("已复制 Bin ID 到剪贴板！"))
        .catch(() => showToast("复制失败，请手动选择复制"));
    };

    btnReload.onclick = () => {
      reloadPage("正在刷新页面...");
    };

    btnReset.onclick = () => {
      if (confirm("确定恢复为默认分类及关键词列表吗？")) {
        CATEGORIES = saveCategories(DEFAULT_CATEGORIES);
        activeCatTab = "all";
        renderAll();
        scan();
        showToast("已恢复默认分类及关键词");
      }
    };

    btnClear.onclick = () => {
      if (activeCatTab === "all") {
        if (confirm("确定清空所有分类下的屏蔽关键词吗？")) {
          CATEGORIES.forEach((c) => (c.keywords = []));
          CATEGORIES = saveCategories(CATEGORIES);
          renderAll();
          scan();
          showToast("已清空所有关键词");
        }
      } else {
        const cat = CATEGORIES.find((c) => c.name === activeCatTab);
        if (cat && confirm(`确定清空分类「${cat.name}」下的所有关键词吗？`)) {
          cat.keywords = [];
          CATEGORIES = saveCategories(CATEGORIES);
          renderAll();
          scan();
          showToast(`已清空「${cat.name}」关键词`);
        }
      }
    };

    // ---------------------------------------------------------
    // 拖拽与侧边智能吸附
    // ---------------------------------------------------------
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
      } catch (e) {}
      return null;
    }

    function saveFabPos(pos) {
      try {
        localStorage.setItem(STORAGE_KEY_FAB_POS, JSON.stringify(pos));
      } catch (e) {}
    }

    function applyFabPosition(left, top, animate = false) {
      if (!animate) {
        fab.style.transition = "none";
      } else {
        fab.style.transition =
          "left 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), top 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), transform 0.2s ease, box-shadow 0.2s ease";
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

      // 如果浮动按钮在屏幕下半部分，面板向上展开（底部对齐按钮上方）
      if (fabTop >= winH / 2) {
        const bottomOffset = Math.max(FAB_MARGIN, winH - fabTop + 10);
        panel.style.bottom = `${bottomOffset}px`;
        panel.style.top = "auto";
        panel.style.maxHeight = `${Math.min(720, winH - bottomOffset - FAB_MARGIN)}px`;
      } else {
        // 如果浮动按钮在屏幕上半部分，面板向下展开（顶部对齐按钮下方）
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

      // 判定靠近左侧还是右侧
      const side = midX < winW / 2 ? "left" : "right";
      const targetLeft =
        side === "left" ? FAB_MARGIN : winW - FAB_SIZE - FAB_MARGIN;

      // 限制垂直范围
      const targetTop = Math.max(
        FAB_MARGIN,
        Math.min(currentTop, winH - FAB_SIZE - FAB_MARGIN),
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
        const targetLeft =
          saved.side === "left" ? FAB_MARGIN : winW - FAB_SIZE - FAB_MARGIN;
        const targetTop = Math.max(
          FAB_MARGIN,
          Math.min(saved.topRatio * winH, winH - FAB_SIZE - FAB_MARGIN),
        );
        applyFabPosition(targetLeft, targetTop, false);
        updatePanelPosition(saved.side, targetTop);
      } else {
        // 默认停靠在右下角
        const targetLeft = winW - FAB_SIZE - 24;
        const targetTop = winH - FAB_SIZE - 24;
        applyFabPosition(targetLeft, targetTop, false);
        updatePanelPosition("right", targetTop);
      }
    }

    // 拖拽手势交互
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
      } catch (err) {}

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

    // 面板显隐控制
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

    // 阻止面板内所有点击事件向外部冒泡，防止局部 DOM 重新渲染时导致 panel.contains(e.target) 判定失效
    panel.addEventListener("click", (e) => {
      e.stopPropagation();
    });

    // 点击外部关闭
    document.addEventListener("click", (e) => {
      if (panel.classList.contains("active")) {
        const path = e.composedPath ? e.composedPath() : [];
        if (
          !path.includes(panel) &&
          !path.includes(fab) &&
          !panel.contains(e.target) &&
          !fab.contains(e.target)
        ) {
          closePanel();
        }
      }
    });

    // 先恢复浮动按钮与面板位置，再渲染界面
    restoreFabPosition();
    renderAll();

    // 恢复刷新前的面板开启状态及 Toast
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
})();
