import {
  ONLY_VIDEO,
  setOnlyVideo,
  ONLY_VIDEO_SCOPE,
  setOnlyVideoScope,
  BLOCK_LINKS,
  setBlockLinks,
  LINK_WHITELIST,
  setLinkWhitelist,
  CATEGORIES,
  setCategories,
  BLOCK_KEYWORDS,
  setBlockKeywords,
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
  setGlobalUpdateSyncStatusUI,
  setGlobalRenderAll,
  setGlobalToggleVideo,
  setGlobalToggleLinks,
} from "./main.js";

// =========================================================
// UI 样式与现代触感模块化设计 (基于 Stitch 最新定稿)
// =========================================================
function injectStyles() {
  if (document.getElementById("x-filter-custom-style")) return;

  const style = document.createElement("style");
  style.id = "x-filter-custom-style";
  style.textContent = `
      [data-xf-hidden="1"] {
        display: none !important;
      }

      /* 局部设计变量，严格隔离于 #x-filter-fab / #x-filter-panel / #xf-toast */
      #x-filter-fab,
      #x-filter-panel,
      #xf-toast {
        --xf-base-bg: #13161F;
        --xf-card-surface: #1B1F2B;
        --xf-well-surface: #232838;
        --xf-well-hover: #2B3144;
        --xf-border-subtle: rgba(255, 255, 255, 0.07);
        --xf-border-strong: rgba(255, 255, 255, 0.12);
        --xf-text-primary: #F1F5F9;
        --xf-text-secondary: #94A3B8;
        --xf-text-muted: #64748B;
        --xf-emerald: #10b981;
        --xf-emerald-soft: rgba(16, 185, 129, 0.12);
        --xf-emerald-border: rgba(16, 185, 129, 0.28);
        --xf-emerald-text: #34d399;
        --xf-sky: #38bdf8;
        --xf-sky-solid: #0ea5e9;
        --xf-rose: #fb7185;
        --xf-amber: #fbbf24;
        font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
        box-sizing: border-box;
      }

      #x-filter-panel *,
      #x-filter-panel *::before,
      #x-filter-panel *::after {
        box-sizing: border-box;
      }

      /* 浮动圆形触发按钮 */
      #x-filter-fab {
        position: fixed;
        z-index: 999999;
        width: 48px;
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: linear-gradient(145deg, #1B1F2B 0%, #13161F 100%);
        color: var(--xf-sky);
        border: 1px solid var(--xf-border-strong);
        border-radius: 50%;
        cursor: grab;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(56, 189, 248, 0.18);
        transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease, border-color 0.2s ease, left 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), top 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25);
        user-select: none;
        touch-action: none;
        padding: 0;
        outline: none;
      }
      #x-filter-fab:hover {
        transform: scale(1.06);
        border-color: rgba(56, 189, 248, 0.45);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55), 0 0 16px rgba(56, 189, 248, 0.25);
      }
      #x-filter-fab:active,
      #x-filter-fab.is-dragging {
        cursor: grabbing;
        transform: scale(1.1);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65), 0 0 20px rgba(56, 189, 248, 0.35);
      }
      #x-filter-fab .fab-badge {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 19px;
        height: 19px;
        padding: 0 5px;
        background: var(--xf-emerald);
        color: #022c22;
        border-radius: 9999px;
        font-size: 11px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
        border: 2px solid var(--xf-base-bg);
      }

      /* 主配置面板 */
      #x-filter-panel {
        position: fixed;
        width: 380px;
        max-width: calc(100vw - 24px);
        max-height: min(800px, calc(100vh - 32px));
        z-index: 999999;
        background: var(--xf-base-bg);
        color: var(--xf-text-primary);
        border: 1px solid var(--xf-border-strong);
        border-radius: 24px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.04);
        font-size: 13px;
        line-height: 1.25;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        opacity: 0;
        transform: translateY(14px) scale(0.97);
        pointer-events: none;
        transition: opacity 0.26s cubic-bezier(0.22, 1, 0.36, 1), transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #x-filter-panel.active {
        opacity: 1;
        transform: translateY(0) scale(1);
        pointer-events: auto;
      }

      /* 1. 头部栏 */
      .xf-header {
        position: relative;
        z-index: 30;
        background: rgba(19, 22, 31, 0.95);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 16px;
        border-bottom: 1px solid var(--xf-border-subtle);
        flex-shrink: 0;
      }
      .xf-header-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .xf-header-icon {
        color: var(--xf-sky);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .xf-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 10px;
        border-radius: 9999px;
        background: var(--xf-emerald-soft);
        border: 1px solid var(--xf-emerald-border);
        color: var(--xf-emerald-text);
        font-size: 11px;
        font-weight: 600;
        line-height: 1;
        white-space: nowrap;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .xf-status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--xf-emerald-text);
        flex-shrink: 0;
      }
      .xf-header-actions {
        position: relative;
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .xf-icon-circle-btn {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        background: rgba(35, 40, 56, 0.72);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-secondary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
      }
      .xf-icon-circle-btn:hover {
        background: var(--xf-well-hover);
        color: var(--xf-text-primary);
      }
      .xf-icon-circle-btn:active {
        transform: scale(0.95);
      }

      /* 设置下拉菜单 Popover */
      .xf-settings-popover {
        position: absolute;
        right: 0;
        top: 40px;
        width: 224px;
        border-radius: 16px;
        background: var(--xf-card-surface);
        border: 1px solid var(--xf-border-strong);
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        z-index: 50;
        box-shadow: 0 16px 36px rgba(0, 0, 0, 0.6);
        transform-origin: top right;
        transition: opacity 0.16s ease, transform 0.16s ease;
      }
      .xf-settings-popover.hidden {
        display: none;
      }
      .xf-menu-featured-btn {
        width: 100%;
        height: 36px;
        padding: 0 12px;
        border-radius: 12px;
        background: rgba(35, 40, 56, 0.65);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-primary);
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
        font-size: 12.5px;
        font-weight: 600;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .xf-menu-featured-btn:hover {
        background: var(--xf-well-hover);
      }
      .xf-menu-featured-btn:active,
      .xf-menu-item:active {
        transform: scale(0.98);
      }
      .xf-menu-featured-left {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .xf-menu-divider {
        border-top: 1px solid var(--xf-border-subtle);
        margin: 2px 0;
      }
      .xf-menu-item {
        width: 100%;
        height: 34px;
        padding: 0 12px;
        border-radius: 12px;
        background: transparent;
        border: 1px solid transparent;
        color: var(--xf-text-secondary);
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        font-size: 12.5px;
        font-weight: 500;
        text-align: left;
        transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
      }
      .xf-menu-item:hover {
        background: var(--xf-well-hover);
        color: var(--xf-text-primary);
      }
      .xf-menu-item-primary {
        color: var(--xf-text-primary);
      }
      .xf-menu-item-danger {
        background: rgba(76, 5, 25, 0.5);
        border-color: rgba(244, 63, 94, 0.3);
        color: #fda4af;
        font-weight: 600;
      }
      .xf-menu-item-danger:hover {
        background: rgba(136, 19, 55, 0.65);
        color: #fecdd3;
      }

      /* 2. 可滚动分割主体 */
      .xf-body {
        flex: 1;
        overflow-y: auto;
        overflow-x: hidden;
        display: flex;
        flex-direction: column;
      }
      .xf-body::-webkit-scrollbar,
      .xf-modal-body::-webkit-scrollbar {
        width: 5px;
      }
      .xf-body::-webkit-scrollbar-track,
      .xf-modal-body::-webkit-scrollbar-track {
        background: transparent;
      }
      .xf-body::-webkit-scrollbar-thumb,
      .xf-modal-body::-webkit-scrollbar-thumb {
        background: var(--xf-well-hover);
        border-radius: 9999px;
      }
      .xf-section {
        padding: 12px 16px;
        border-bottom: 1px solid var(--xf-border-subtle);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .xf-section:last-of-type {
        border-bottom: none;
      }
      .xf-section-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .xf-section-heading {
        font-size: 14px;
        font-weight: 600;
        color: var(--xf-text-primary);
        letter-spacing: -0.01em;
        margin: 0;
      }
      .xf-section-heading-bold {
        font-size: 14px;
        font-weight: 700;
        color: var(--xf-text-primary);
        letter-spacing: -0.01em;
        margin: 0;
      }

      /* 弹性开关 Switch (Emerald 44x24) */
      .xf-switch {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 44px;
        height: 24px;
        flex-shrink: 0;
        cursor: pointer;
      }
      .xf-switch input {
        opacity: 0;
        width: 0;
        height: 0;
        position: absolute;
      }
      .xf-slider {
        position: absolute;
        inset: 0;
        background-color: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        border-radius: 9999px;
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }
      .xf-slider::before {
        position: absolute;
        content: "";
        height: 18px;
        width: 18px;
        left: 2px;
        top: 50%;
        transform: translateY(-50%) translateX(0);
        background-color: var(--xf-text-secondary);
        border-radius: 50%;
        transition: transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease;
      }
      .xf-switch input:checked + .xf-slider {
        background-color: rgba(16, 185, 129, 0.9);
        border-color: transparent;
      }
      .xf-switch input:checked + .xf-slider::before {
        background-color: #ffffff;
        transform: translateY(-50%) translateX(20px);
      }

      /* 迷你开关 (32x18) */
      .xf-mini-switch {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 32px;
        height: 18px;
        flex-shrink: 0;
        cursor: pointer;
        margin-left: 4px;
      }
      .xf-mini-switch input {
        opacity: 0;
        width: 0;
        height: 0;
        position: absolute;
      }
      .xf-mini-slider {
        position: absolute;
        inset: 0;
        background-color: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        border-radius: 9999px;
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }
      .xf-mini-slider::before {
        position: absolute;
        content: "";
        height: 14px;
        width: 14px;
        left: 1px;
        top: 50%;
        transform: translateY(-50%) translateX(0);
        background-color: var(--xf-text-secondary);
        border-radius: 50%;
        transition: transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease;
      }
      .xf-mini-switch input:checked + .xf-mini-slider {
        background-color: rgba(16, 185, 129, 0.9);
        border-color: transparent;
      }
      .xf-mini-switch input:checked + .xf-mini-slider::before {
        background-color: #ffffff;
        transform: translateY(-50%) translateX(14px);
      }

      /* 触感胶囊分段控制器 */
      .xf-segmented {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px;
        border-radius: 9999px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        padding: 2px;
        width: 100%;
      }
      .xf-scope-seg-btn {
        min-width: 0;
        padding: 6px 8px;
        border-radius: 9999px;
        font-size: 12px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--xf-text-secondary);
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
      }
      .xf-scope-seg-btn:hover {
        color: var(--xf-text-primary);
      }
      .xf-scope-seg-btn:active {
        transform: scale(0.95);
      }
      .xf-scope-seg-btn.active {
        background: var(--xf-card-surface);
        color: var(--xf-text-primary);
        border-color: var(--xf-border-strong);
        font-weight: 600;
      }

      /* 链接白名单子区 */
      .xf-subdivider-block {
        border-top: 1px solid var(--xf-border-subtle);
        padding-top: 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .xf-sub-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .xf-sub-label {
        font-size: 12px;
        font-weight: 600;
        color: var(--xf-text-secondary);
      }
      .xf-sub-hint {
        font-size: 11px;
        font-weight: 500;
        color: var(--xf-text-muted);
      }

      /* 输入框与按钮 */
      .xf-input-row {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
      }
      .xf-input {
        flex: 1;
        min-width: 0;
        height: 36px;
        padding: 0 12px;
        border-radius: 12px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-primary);
        font-size: 12.5px;
        font-family: inherit;
        outline: none;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .xf-input::placeholder {
        color: var(--xf-text-muted);
      }
      .xf-input:focus {
        border-color: rgba(56, 189, 248, 0.5);
      }
      .xf-select {
        height: 36px;
        padding: 0 26px 0 10px;
        border-radius: 12px;
        background-color: var(--xf-well-surface);
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 8px center;
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-primary);
        font-size: 12.5px;
        font-weight: 500;
        font-family: inherit;
        outline: none;
        flex-shrink: 0;
        max-width: 118px;
        appearance: none;
        -webkit-appearance: none;
        cursor: pointer;
        transition: border-color 0.15s ease;
      }
      .xf-select:focus {
        border-color: rgba(56, 189, 248, 0.5);
      }
      .xf-btn-pill-well {
        height: 36px;
        padding: 0 14px;
        border-radius: 9999px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-strong);
        color: var(--xf-text-primary);
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .xf-btn-pill-well:hover {
        background: var(--xf-well-hover);
      }
      .xf-btn-pill-well:active {
        transform: scale(0.95);
      }
      .xf-btn-pill-sky {
        height: 36px;
        padding: 0 14px;
        border-radius: 9999px;
        background: var(--xf-sky-solid);
        border: none;
        color: #020617;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .xf-btn-pill-sky:hover {
        background: var(--xf-sky);
      }
      .xf-btn-pill-sky:active {
        transform: scale(0.95);
      }

      /* 芯片 / 标签微动效 */
      @keyframes xfChipPopIn {
        0% {
          opacity: 0;
          transform: scale(0.85);
        }
        70% {
          transform: scale(1.04);
        }
        100% {
          opacity: 1;
          transform: scale(1);
        }
      }
      .xf-chip-pop-in {
        animation: xfChipPopIn 0.24s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
      }
      .xf-chip-fade-out {
        opacity: 0 !important;
        transform: scale(0.85) !important;
        transition: opacity 0.16s ease-out, transform 0.16s ease-out !important;
      }

      /* 芯片容器与样式 */
      .xf-chips-wrap {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .xf-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 26px;
        padding: 0 10px;
        border-radius: 9999px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        font-size: 12px;
        font-weight: 500;
        color: var(--xf-text-primary);
        line-height: 1;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .xf-chip.xf-chip-lg {
        height: 28px;
        padding: 0 12px;
      }
      .xf-chip:hover {
        border-color: var(--xf-border-strong);
      }
      .xf-chip-dot {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .xf-chip-cat {
        font-size: 11px;
        opacity: 0.9;
      }
      .xf-chip-remove {
        background: transparent;
        border: none;
        color: var(--xf-text-muted);
        cursor: pointer;
        padding: 0 0 0 2px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        line-height: 1;
        transition: color 0.15s ease, transform 0.15s ease;
      }
      .xf-chip-remove:hover {
        color: var(--xf-rose);
      }
      .xf-chip-remove:active {
        transform: scale(0.95);
      }

      /* 分类标签栏 */
      .xf-category-tabs {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 2px;
        scrollbar-width: none;
      }
      .xf-category-tabs::-webkit-scrollbar {
        display: none;
      }
      .xf-cat-tab {
        height: 28px;
        padding: 0 12px;
        border-radius: 9999px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-secondary);
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        transition: all 0.15s ease;
      }
      .xf-cat-tab:hover {
        color: var(--xf-text-primary);
        background: var(--xf-well-hover);
      }
      .xf-cat-tab:active {
        transform: scale(0.95);
      }
      .xf-cat-tab.active {
        background: rgba(16, 185, 129, 0.15);
        color: #6ee7b7;
        border-color: rgba(16, 185, 129, 0.32);
        font-weight: 600;
      }
      .xf-cat-tab.is-disabled:not(.active) {
        opacity: 0.55;
      }
      .xf-cat-add-btn {
        height: 28px;
        padding: 0 12px;
        border-radius: 9999px;
        background: transparent;
        border: 1px dashed var(--xf-border-strong);
        color: var(--xf-sky);
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .xf-cat-add-btn:hover {
        background: var(--xf-well-surface);
      }
      .xf-cat-add-btn:active {
        transform: scale(0.95);
      }

      /* 扁平化分类控制列表 */
      .xf-cat-list {
        display: flex;
        flex-direction: column;
      }
      .xf-cat-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 8px;
        margin: 0 -8px;
        border-radius: 12px;
        border-bottom: 1px solid var(--xf-border-subtle);
        transition: background 0.15s ease;
      }
      .xf-cat-row:last-child {
        border-bottom: none;
      }
      .xf-cat-row:hover {
        background: rgba(35, 40, 56, 0.35);
      }
      .xf-cat-row-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
        cursor: pointer;
      }
      .xf-cat-icon-box {
        width: 24px;
        height: 24px;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .xf-cat-name {
        font-size: 13px;
        font-weight: 600;
        color: var(--xf-text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .xf-scope-pill {
        padding: 2px 8px;
        border-radius: 9999px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        font-size: 11px;
        font-weight: 500;
        color: var(--xf-text-secondary);
        cursor: pointer;
        flex-shrink: 0;
        white-space: nowrap;
        line-height: 1.25;
        transition: color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
      }
      .xf-scope-pill:hover {
        color: var(--xf-text-primary);
        border-color: var(--xf-border-strong);
      }
      .xf-scope-pill:active {
        transform: scale(0.95);
      }
      .xf-cat-row-right {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .xf-cat-rule-count {
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        width: 24px;
        text-align: right;
        margin-right: 4px;
        line-height: 1;
      }
      .xf-row-icon-btn {
        padding: 4px;
        border-radius: 8px;
        background: transparent;
        border: none;
        color: var(--xf-text-muted);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: color 0.15s ease, background 0.15s ease, transform 0.15s ease;
      }
      .xf-row-icon-btn:hover {
        color: var(--xf-text-primary);
        background: var(--xf-well-surface);
      }
      .xf-row-icon-btn.danger:hover {
        color: var(--xf-rose);
      }
      .xf-row-icon-btn:active {
        transform: scale(0.95);
      }

      /* 空状态与禁用提醒 */
      .xf-empty-state {
        width: 100%;
        text-align: center;
        color: var(--xf-text-muted);
        font-size: 12px;
        padding: 12px 8px;
      }
      .xf-disabled-banner {
        width: 100%;
        font-size: 11.5px;
        color: #fda4af;
        background: rgba(244, 63, 94, 0.1);
        border: 1px solid rgba(244, 63, 94, 0.25);
        padding: 6px 10px;
        border-radius: 10px;
      }

      /* 3. 同步与备份管理弹窗 Overlay */
      .xf-modal-overlay {
        position: absolute;
        inset: 0;
        background: var(--xf-base-bg);
        z-index: 60;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border-radius: 24px;
      }
      .xf-modal-header {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 10px;
        padding: 10px 16px;
        border-bottom: 1px solid var(--xf-border-subtle);
        background: rgba(19, 22, 31, 0.95);
        flex-shrink: 0;
      }
      .xf-modal-title-group {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 14px;
        font-weight: 700;
        color: var(--xf-text-primary);
      }
      .xf-modal-body {
        padding: 14px 16px;
        flex: 1;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .xf-modal-card {
        background: var(--xf-card-surface);
        border: 1px solid var(--xf-border-subtle);
        border-radius: 16px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .xf-modal-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .xf-modal-card-title {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--xf-text-primary);
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .xf-sync-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .xf-sync-label {
        font-size: 11px;
        font-weight: 500;
        color: var(--xf-text-secondary);
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .xf-sync-auto-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 12px;
        background: rgba(19, 22, 31, 0.55);
        border: 1px solid var(--xf-border-subtle);
      }
      .xf-sync-status {
        font-size: 11px;
        line-height: 1.45;
        padding: 8px 10px;
        border-radius: 10px;
        background: rgba(35, 40, 56, 0.6);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-secondary);
        word-break: break-all;
      }
      .xf-sync-status.success {
        background: var(--xf-emerald-soft);
        border-color: var(--xf-emerald-border);
        color: var(--xf-emerald-text);
      }
      .xf-sync-status.error {
        background: rgba(244, 63, 94, 0.12);
        border-color: rgba(244, 63, 94, 0.3);
        color: #fda4af;
      }
      .xf-btn-grid-2 {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .xf-btn-primary-sky {
        height: 34px;
        padding: 0 12px;
        border-radius: 9999px;
        background: var(--xf-sky-solid);
        border: none;
        color: #020617;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .xf-btn-primary-sky:hover {
        background: var(--xf-sky);
      }
      .xf-btn-primary-emerald {
        height: 34px;
        padding: 0 12px;
        border-radius: 9999px;
        background: var(--xf-emerald);
        border: none;
        color: #022c22;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: filter 0.15s ease, transform 0.15s ease;
      }
      .xf-btn-primary-emerald:hover {
        filter: brightness(1.08);
      }
      .xf-btn-secondary {
        height: 32px;
        padding: 0 10px;
        border-radius: 10px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-secondary);
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease;
      }
      .xf-btn-secondary:hover {
        background: var(--xf-well-hover);
        color: var(--xf-text-primary);
      }
      .xf-btn-secondary:active,
      .xf-btn-primary-sky:active,
      .xf-btn-primary-emerald:active {
        transform: scale(0.96);
      }
      .xf-modal-textarea {
        width: 100%;
        min-height: 68px;
        padding: 8px 10px;
        border-radius: 12px;
        background: var(--xf-well-surface);
        border: 1px solid var(--xf-border-subtle);
        color: var(--xf-text-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
        line-height: 1.45;
        resize: vertical;
        outline: none;
      }
      .xf-modal-textarea:focus {
        border-color: rgba(56, 189, 248, 0.5);
      }
      .xf-modal-actions {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
      }

      /* 4. Toast 提示 */
      #xf-toast {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%) translateY(16px);
        z-index: 1000000;
        background: var(--xf-card-surface);
        color: var(--xf-text-primary);
        border: 1px solid var(--xf-border-strong);
        padding: 8px 16px;
        border-radius: 9999px;
        font-size: 12.5px;
        font-weight: 500;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      #xf-toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media (prefers-reduced-motion: reduce) {
        .xf-chip-pop-in {
          animation: none !important;
        }
        #x-filter-panel,
        #x-filter-panel *,
        #x-filter-fab {
          transition-duration: 0.01ms !important;
          animation-duration: 0.01ms !important;
        }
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
// 内联 SVG 图标集 (零外部字体/CDN 依赖)
// =========================================================
const LUCIDE_ICONS = {
  arrowLeft: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>`,
  filter: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
  filterHeader: `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>`,
  settingsGear: `<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`,
  chevronRight: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  folder: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>`,
  user: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  eyeOff: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`,
  edit: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`,
  plus: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  refresh: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>`,
  download: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  upload: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>`,
  clipboard: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>`,
  cloud: `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  cloudUpload: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/></svg>`,
  cloudDownload: `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m8 17 4 4 4-4"/></svg>`,
  key: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/></svg>`,
  box: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>`,
  copy: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  check: `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  trash: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`,
};

// 分类确定性色板（琥珀、天蓝、玫瑰、紫罗兰、翠绿循环）
const CATEGORY_PALETTE = [
  {
    color: "#fbbf24",
    labelColor: "rgba(252, 211, 77, 0.92)",
    bg: "rgba(251, 191, 36, 0.12)",
    border: "rgba(251, 191, 36, 0.24)",
  },
  {
    color: "#38bdf8",
    labelColor: "rgba(125, 211, 252, 0.92)",
    bg: "rgba(56, 189, 248, 0.12)",
    border: "rgba(56, 189, 248, 0.24)",
  },
  {
    color: "#fb7185",
    labelColor: "rgba(253, 164, 175, 0.92)",
    bg: "rgba(251, 113, 133, 0.12)",
    border: "rgba(251, 113, 133, 0.24)",
  },
  {
    color: "#a78bfa",
    labelColor: "rgba(196, 181, 253, 0.92)",
    bg: "rgba(167, 139, 250, 0.12)",
    border: "rgba(167, 139, 250, 0.24)",
  },
  {
    color: "#34d399",
    labelColor: "rgba(110, 231, 183, 0.92)",
    bg: "rgba(52, 211, 153, 0.12)",
    border: "rgba(52, 211, 153, 0.24)",
  },
];

function getCategoryAccent(index) {
  return CATEGORY_PALETTE[Math.abs(index) % CATEGORY_PALETTE.length];
}

function getCategoryIcon(scope) {
  if (scope === "author") return LUCIDE_ICONS.user;
  if (scope === "content") return LUCIDE_ICONS.eyeOff;
  return LUCIDE_ICONS.folder;
}

function getScopeLabel(scope) {
  if (scope === "author") return "仅名字";
  if (scope === "content") return "仅内容";
  return "全内容";
}

// =========================================================
// 现代化配置面板 UI
// =========================================================
function createPanel() {
  if (document.getElementById("x-filter-fab")) return;

  injectStyles();

  // 1. 浮动触发按钮
  const fab = document.createElement("button");
  fab.id = "x-filter-fab";
  fab.title = "XFilter 过滤设置";
  fab.innerHTML = `
      ${LUCIDE_ICONS.filter}
      <span class="fab-badge" id="xf-fab-count">${BLOCK_KEYWORDS.length}</span>
    `;
  document.body.appendChild(fab);

  // 2. 主面板
  const panel = document.createElement("aside");
  panel.id = "x-filter-panel";
  panel.innerHTML = `
      <!-- 1. Header -->
      <header class="xf-header">
        <div class="xf-header-left">
          <span class="xf-header-icon">${LUCIDE_ICONS.filterHeader}</span>
          <span class="xf-status-pill" id="xf-header-badge">
            <span class="xf-status-dot"></span>
            <span id="xf-header-rules-count">${BLOCK_KEYWORDS.length} 个规则生效</span>
          </span>
        </div>
        <div class="xf-header-actions">
          <button type="button" class="xf-icon-circle-btn" id="xf-settings-btn" title="设置与同步" aria-label="设置" aria-expanded="false" aria-haspopup="true">
            ${LUCIDE_ICONS.settingsGear}
          </button>
          <button type="button" class="xf-icon-circle-btn" id="xf-close-btn" title="关闭" aria-label="关闭">
            ${LUCIDE_ICONS.close}
          </button>
          <!-- Settings Popover Menu -->
          <div class="xf-settings-popover hidden" id="xf-settings-popover" role="menu">
            <button type="button" class="xf-menu-featured-btn" id="xf-btn-sync" role="menuitem">
              <span class="xf-menu-featured-left">
                <span style="color:var(--xf-sky);display:inline-flex;">${LUCIDE_ICONS.cloud}</span>
                <span>云端同步与本地备份</span>
              </span>
              <span style="color:var(--xf-text-muted);display:inline-flex;">${LUCIDE_ICONS.chevronRight}</span>
            </button>
            <div class="xf-menu-divider"></div>
            <button type="button" class="xf-menu-item xf-menu-item-primary" id="xf-btn-reload" role="menuitem">刷新页面</button>
            <button type="button" class="xf-menu-item" id="xf-btn-reset" role="menuitem">恢复默认</button>
            <button type="button" class="xf-menu-item xf-menu-item-danger" id="xf-btn-clear" role="menuitem">清空词库</button>
          </div>
        </div>
      </header>

      <!-- 2. Scrollable Divided Body -->
      <main class="xf-body">
        <!-- Section 1: 仅显示视频推文 -->
        <section class="xf-section">
          <div class="xf-section-top">
            <div class="xf-section-heading">仅显示视频推文</div>
            <label class="xf-switch" title="仅显示视频推文">
              <input type="checkbox" id="xf-only-video-toggle" ${ONLY_VIDEO ? "checked" : ""}>
              <span class="xf-slider"></span>
            </label>
          </div>
          <div class="xf-segmented" id="xf-only-video-scope-group" role="radiogroup" aria-label="视频过滤生效范围">
            <button type="button" class="xf-scope-seg-btn ${ONLY_VIDEO_SCOPE === "all" ? "active" : ""}" data-scope="all">全局生效（含帖子内）</button>
            <button type="button" class="xf-scope-seg-btn ${ONLY_VIDEO_SCOPE === "timeline_only" ? "active" : ""}" data-scope="timeline_only">仅时间线生效</button>
          </div>
        </section>

        <!-- Section 2: 屏蔽含链接推文 -->
        <section class="xf-section">
          <div class="xf-section-top">
            <div class="xf-section-heading">屏蔽含链接推文</div>
            <label class="xf-switch" title="屏蔽含链接推文">
              <input type="checkbox" id="xf-block-links-toggle" ${BLOCK_LINKS ? "checked" : ""}>
              <span class="xf-slider"></span>
            </label>
          </div>
          <div class="xf-subdivider-block">
            <div class="xf-sub-header">
              <span class="xf-sub-label">链接白名单</span>
              <span class="xf-sub-hint">放行以下域名</span>
            </div>
            <div class="xf-chips-wrap" id="xf-link-whitelist-tags"></div>
            <div class="xf-input-row">
              <input type="text" id="xf-link-whitelist-input" class="xf-input" placeholder="添加域名或关键词">
              <button type="button" class="xf-btn-pill-well" id="xf-btn-add-whitelist">+ 添加</button>
            </div>
          </div>
        </section>

        <!-- Section 3: 屏蔽词分类 -->
        <section class="xf-section">
          <div class="xf-section-top">
            <h2 class="xf-section-heading-bold">屏蔽词分类</h2>
            <span class="xf-status-pill" id="xf-badge-count">${BLOCK_KEYWORDS.length} 个生效</span>
          </div>

          <!-- 横向滚动分类标签 -->
          <div class="xf-category-tabs" id="xf-category-tabs"></div>

          <!-- 扁平分类控制列表 -->
          <div class="xf-cat-list" id="xf-cat-status-row"></div>

          <!-- 关键词输入栏 -->
          <div class="xf-input-row">
            <select class="xf-select" id="xf-cat-select" title="选择添加到的分类"></select>
            <input type="text" class="xf-input" id="xf-keyword-input" placeholder="输入屏蔽词，按回车添..." />
            <button type="button" class="xf-btn-pill-sky" id="xf-btn-add">+ 添加</button>
          </div>

          <!-- 关键词标签云 -->
          <div class="xf-chips-wrap" id="xf-tags-container"></div>
        </section>
      </main>

      <input type="file" id="xf-import-file" accept=".json,application/json" style="display:none;" />

      <!-- 3. 统一同步与备份管理弹窗 Overlay -->
      <div class="xf-modal-overlay" id="xf-sync-modal" style="display: none;">
        <div class="xf-modal-header">
          <button type="button" class="xf-icon-circle-btn" id="xf-sync-modal-close-btn" title="返回">${LUCIDE_ICONS.arrowLeft}</button>
          <div class="xf-modal-title-group">
            <span style="color:var(--xf-sky);display:inline-flex;">${LUCIDE_ICONS.cloud}</span>
            <span>同步与备份管理</span>
          </div>
        </div>
        <div class="xf-modal-body">
          <!-- 模块 1：JSONBin 云端多端同步 -->
          <div class="xf-modal-card">
            <div class="xf-modal-card-head">
              <span class="xf-modal-card-title">
                <span style="color:var(--xf-sky);display:inline-flex;">${LUCIDE_ICONS.cloud}</span>
                云端多端同步
              </span>
              <a href="https://jsonbin.io" target="_blank" rel="noreferrer" style="color:var(--xf-sky);font-size:11px;text-decoration:none;font-weight:500;">JSONBin.io ↗</a>
            </div>

            <div class="xf-sync-field">
              <label class="xf-sync-label">${LUCIDE_ICONS.key}Master Key (API 密钥)</label>
              <input type="password" class="xf-input" id="xf-sync-key-input" placeholder="输入 Master Key ($2a$10$...)" />
            </div>
            <div class="xf-sync-field">
              <label class="xf-sync-label">${LUCIDE_ICONS.box}Bin ID (云端存档 ID)</label>
              <input type="text" class="xf-input" id="xf-sync-bin-input" placeholder="首次上传将自动生成；新设备请在此粘贴" />
            </div>

            <div class="xf-sync-auto-row">
              <div>
                <div style="font-size:12px;font-weight:600;color:var(--xf-text-primary);display:flex;align-items:center;gap:5px;">
                  ${LUCIDE_ICONS.refresh}开启自动云端同步
                </div>
                <div style="font-size:10.5px;color:var(--xf-text-muted);margin-top:2px;">本地修改自动上传，打开推特自动拉取</div>
              </div>
              <label class="xf-switch">
                <input type="checkbox" id="xf-sync-auto-toggle" />
                <span class="xf-slider"></span>
              </label>
            </div>

            <div class="xf-sync-status" id="xf-sync-status-box">
              状态：未配置云端同步凭证
            </div>

            <div class="xf-btn-grid-2">
              <button type="button" class="xf-btn-primary-sky" id="xf-btn-sync-push" title="将本地最新配置上传到云端">${LUCIDE_ICONS.cloudUpload}上传到云端</button>
              <button type="button" class="xf-btn-primary-emerald" id="xf-btn-sync-pull" title="从云端拉取并应用最新配置">${LUCIDE_ICONS.cloudDownload}从云端拉取</button>
            </div>
            <button type="button" class="xf-btn-secondary" id="xf-btn-sync-copy-bin" style="width:100%;" title="复制当前的 Bin ID">${LUCIDE_ICONS.copy}复制 Bin ID</button>
          </div>

          <!-- 模块 2：本地文件与剪贴板备份 -->
          <div class="xf-modal-card">
            <div class="xf-modal-card-head">
              <span class="xf-modal-card-title">
                <span style="color:var(--xf-emerald-text);display:inline-flex;">${LUCIDE_ICONS.clipboard}</span>
                本地备份与代码导入导出
              </span>
            </div>

            <div class="xf-btn-grid-2">
              <button type="button" class="xf-btn-secondary" id="xf-btn-export" title="导出配置为 JSON 文件">${LUCIDE_ICONS.download}导出 JSON 文件</button>
              <button type="button" class="xf-btn-secondary" id="xf-btn-import" title="从 JSON 文件导入配置">${LUCIDE_ICONS.upload}导入 JSON 文件</button>
            </div>

            <textarea class="xf-modal-textarea" id="xf-clipboard-textarea" placeholder="在此粘贴 JSON 配置代码，或点击下方按钮复制/读取剪贴板..." spellcheck="false"></textarea>

            <div class="xf-modal-actions">
              <button type="button" class="xf-btn-secondary" id="xf-btn-modal-copy" title="复制文本框内容到系统剪贴板">${LUCIDE_ICONS.copy}复制</button>
              <button type="button" class="xf-btn-secondary" id="xf-btn-modal-paste" title="从系统剪贴板读取并粘贴到文本框">${LUCIDE_ICONS.clipboard}粘贴</button>
              <button type="button" class="xf-btn-secondary" id="xf-btn-modal-clear" title="清空文本框内容">${LUCIDE_ICONS.trash}清空</button>
              <button type="button" class="xf-btn-primary-sky" id="xf-btn-modal-import" style="height:32px;border-radius:10px;" title="解析并导入文本框内的配置">${LUCIDE_ICONS.check}导入</button>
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
  const scopeButtons = panel.querySelectorAll(
    "#xf-only-video-scope-group .xf-scope-seg-btn",
  );
  const toggleLinks = panel.querySelector("#xf-block-links-toggle");
  const catTabsContainer = panel.querySelector("#xf-category-tabs");
  const catStatusRow = panel.querySelector("#xf-cat-status-row");
  const catSelect = panel.querySelector("#xf-cat-select");
  const input = panel.querySelector("#xf-keyword-input");
  const btnAdd = panel.querySelector("#xf-btn-add");
  const tagsContainer = panel.querySelector("#xf-tags-container");
  const badgeCount = panel.querySelector("#xf-badge-count");
  const headerRulesCount = panel.querySelector("#xf-header-rules-count");
  const fabBadge = fab.querySelector("#xf-fab-count");
  const settingsBtn = panel.querySelector("#xf-settings-btn");
  const settingsPopover = panel.querySelector("#xf-settings-popover");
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

  let activeCatTab = "all"; // "all" 或具体的 category name
  let lastAddedKeywordKey = null;
  let lastAddedWhitelist = null;

  function closeSettingsPopover() {
    if (!settingsPopover) return;
    settingsPopover.classList.add("hidden");
    if (settingsBtn) settingsBtn.setAttribute("aria-expanded", "false");
  }

  if (settingsBtn && settingsPopover) {
    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = settingsPopover.classList.contains("hidden");
      settingsPopover.classList.toggle("hidden", !willOpen);
      settingsBtn.setAttribute("aria-expanded", String(willOpen));
    });
  }

  // 带淡出微动效移除芯片
  function animateChipRemoval(chipEl, onRemove) {
    chipEl.classList.add("xf-chip-fade-out");
    setTimeout(() => {
      onRemove();
    }, 160);
  }

  // 渲染「仅显示视频」分段控制器激活态
  function renderVideoScopeControl() {
    scopeButtons.forEach((btn) => {
      const isMatch = btn.dataset.scope === ONLY_VIDEO_SCOPE;
      btn.classList.toggle("active", isMatch);
    });
  }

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

    const allCount = CATEGORIES.reduce(
      (sum, c) => sum + (c.keywords ? c.keywords.length : 0),
      0,
    );
    const allTab = document.createElement("button");
    allTab.type = "button";
    allTab.className = `xf-cat-tab ${activeCatTab === "all" ? "active" : ""}`;
    allTab.textContent = `全部 ${allCount}`;
    allTab.onclick = () => {
      activeCatTab = "all";
      renderAll();
    };
    catTabsContainer.appendChild(allTab);

    CATEGORIES.forEach((cat) => {
      const tab = document.createElement("button");
      tab.type = "button";
      const isActive = activeCatTab === cat.name;
      const isDisabled = cat.enabled === false;
      tab.className = `xf-cat-tab ${isActive ? "active" : ""} ${isDisabled ? "is-disabled" : ""}`;
      tab.title = `${cat.name} (${getScopeLabel(cat.scope)} · ${cat.enabled !== false ? "已开启" : "已关闭"})`;
      tab.textContent = `${cat.name} ${cat.keywords.length}`;
      tab.onclick = () => {
        activeCatTab = cat.name;
        renderAll();
      };
      catTabsContainer.appendChild(tab);
    });

    const addCatBtn = document.createElement("button");
    addCatBtn.type = "button";
    addCatBtn.className = "xf-cat-add-btn";
    addCatBtn.textContent = "+ 新建分类";
    addCatBtn.onclick = () => {
      const name = prompt("请输入新分类名称：");
      if (name && name.trim()) {
        const trimmed = name.trim();
        if (
          CATEGORIES.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())
        ) {
          showToast("该分类名称已存在");
          return;
        }
        const scopeChoice = prompt(
          `请选择「${trimmed}」的匹配范围：\n输入 1: 全内容 (正文 + 名字)\n输入 2: 仅名字 (作者昵称与账号)\n输入 3: 仅内容 (正文)`,
          "1",
        );
        const newScope =
          scopeChoice === "2"
            ? "author"
            : scopeChoice === "3"
              ? "content"
              : "all";
        const newCat = {
          name: trimmed,
          scope: newScope,
          enabled: true,
          keywords: [],
        };
        CATEGORIES.push(newCat);
        setCategories(saveCategories(CATEGORIES));
        activeCatTab = newCat.name;
        renderAll();
        showToast(`已创建分类「${trimmed}」`);
      }
    };
    catTabsContainer.appendChild(addCatBtn);
  }

  // 切换分类屏蔽范围 (全内容 <-> 仅名字 <-> 仅内容)
  function toggleCategoryScope(cat) {
    if (cat.scope === "all") {
      cat.scope = "author";
    } else if (cat.scope === "author") {
      cat.scope = "content";
    } else {
      cat.scope = "all";
    }
    setCategories(saveCategories(CATEGORIES));
    renderAll();
    scan();
    showToast(
      `「${cat.name}」范围已切换为：${getScopeLabel(cat.scope)}`,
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
      setCategories(saveCategories(CATEGORIES));
      renderAll();
      showToast(`分类「${oldName}」已重命名为「${trimmed}」`);
    }
  }

  // 删除分类
  function deleteCategory(cat) {
    if (confirm(`确定删除分类「${cat.name}」及其包含的所有关键词吗？`)) {
      setCategories(CATEGORIES.filter((c) => c.name !== cat.name));
      setCategories(saveCategories(CATEGORIES));
      if (activeCatTab === cat.name) {
        activeCatTab = "all";
      }
      renderAll();
      scan();
      showToast(`已删除分类「${cat.name}」`);
    }
  }

  // 构造单个扁平分类行
  function buildCategoryRow(cat, accentIndex) {
    const accent = getCategoryAccent(accentIndex);
    const row = document.createElement("div");
    row.className = "xf-cat-row";

    const leftDiv = document.createElement("div");
    leftDiv.className = "xf-cat-row-left";
    leftDiv.title = `点击查看「${cat.name}」下的关键词`;
    leftDiv.onclick = () => {
      activeCatTab = cat.name;
      renderAll();
    };

    const iconBox = document.createElement("span");
    iconBox.className = "xf-cat-icon-box";
    iconBox.style.background = accent.bg;
    iconBox.style.border = `1px solid ${accent.border}`;
    iconBox.style.color = accent.color;
    iconBox.innerHTML = getCategoryIcon(cat.scope);

    const nameSpan = document.createElement("span");
    nameSpan.className = "xf-cat-name";
    nameSpan.textContent = cat.name;

    const scopeBtn = document.createElement("button");
    scopeBtn.type = "button";
    scopeBtn.className = "xf-scope-pill";
    scopeBtn.title = "点击切换匹配范围";
    scopeBtn.textContent = getScopeLabel(cat.scope);
    scopeBtn.onclick = (e) => {
      e.stopPropagation();
      toggleCategoryScope(cat);
    };

    leftDiv.appendChild(iconBox);
    leftDiv.appendChild(nameSpan);
    leftDiv.appendChild(scopeBtn);

    const rightDiv = document.createElement("div");
    rightDiv.className = "xf-cat-row-right";

    const countSpan = document.createElement("span");
    countSpan.className = "xf-cat-rule-count";
    countSpan.style.color = accent.color;
    countSpan.textContent = String(cat.keywords.length);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "xf-row-icon-btn";
    editBtn.title = `重命名「${cat.name}」`;
    editBtn.setAttribute("aria-label", "重命名");
    editBtn.innerHTML = LUCIDE_ICONS.edit;
    editBtn.onclick = (e) => {
      e.stopPropagation();
      renameCategory(cat);
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "xf-row-icon-btn danger";
    delBtn.title = `删除「${cat.name}」分类`;
    delBtn.setAttribute("aria-label", "删除");
    delBtn.innerHTML = LUCIDE_ICONS.trash;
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
      setCategories(saveCategories(CATEGORIES));
      renderAll();
      scan();
      showToast(
        cat.enabled ? `已开启「${cat.name}」` : `已关闭「${cat.name}」`,
      );
    };

    rightDiv.appendChild(countSpan);
    rightDiv.appendChild(editBtn);
    rightDiv.appendChild(delBtn);
    rightDiv.appendChild(switchLabel);

    row.appendChild(leftDiv);
    row.appendChild(rightDiv);
    return row;
  }

  // 渲染分类控制条与独立开关列表
  function renderCategoryStatus() {
    catStatusRow.innerHTML = "";
    if (activeCatTab === "all") {
      if (CATEGORIES.length === 0) {
        catStatusRow.innerHTML = `<div class="xf-empty-state">暂无任何分类，点击上方「+ 新建分类」添加</div>`;
        return;
      }
      CATEGORIES.forEach((cat, idx) => {
        catStatusRow.appendChild(buildCategoryRow(cat, idx));
      });
    } else {
      const catIndex = CATEGORIES.findIndex((c) => c.name === activeCatTab);
      if (catIndex === -1) {
        activeCatTab = "all";
        renderAll();
        return;
      }
      catStatusRow.appendChild(buildCategoryRow(CATEGORIES[catIndex], catIndex));
    }
  }

  // 渲染关键词标签云
  function renderTags() {
    tagsContainer.innerHTML = "";

    if (CATEGORIES.length === 0) {
      tagsContainer.innerHTML = `<div class="xf-empty-state">暂无分类，请点击上方「+ 新建分类」开始创建</div>`;
      return;
    }

    if (activeCatTab === "all") {
      let totalCount = 0;
      CATEGORIES.forEach((cat, catIndex) => {
        const accent = getCategoryAccent(catIndex);
        cat.keywords.forEach((keyword) => {
          totalCount++;
          const keyId = `${cat.name}::${keyword}`;
          const tag = document.createElement("span");
          tag.className = `xf-chip${lastAddedKeywordKey === keyId ? " xf-chip-pop-in" : ""}`;

          const kwSpan = document.createElement("span");
          kwSpan.textContent = keyword;

          const dot = document.createElement("span");
          dot.className = "xf-chip-dot";
          dot.style.background = accent.color;

          const catSpan = document.createElement("span");
          catSpan.className = "xf-chip-cat";
          catSpan.style.color = accent.labelColor;
          catSpan.textContent = cat.name;

          const removeBtn = document.createElement("button");
          removeBtn.type = "button";
          removeBtn.className = "xf-chip-remove";
          removeBtn.title = `从「${cat.name}」中删除`;
          removeBtn.setAttribute("aria-label", `移除 ${keyword}`);
          removeBtn.textContent = "×";
          removeBtn.onclick = (e) => {
            if (e) e.stopPropagation();
            animateChipRemoval(tag, () => {
              cat.keywords = cat.keywords.filter((k) => k !== keyword);
              setCategories(saveCategories(CATEGORIES));
              renderAll();
              scan();
              showToast(`已从「${cat.name}」中移除「${keyword}」`);
            });
          };

          tag.appendChild(kwSpan);
          tag.appendChild(dot);
          tag.appendChild(catSpan);
          tag.appendChild(removeBtn);
          tagsContainer.appendChild(tag);
        });
      });

      if (totalCount === 0) {
        tagsContainer.innerHTML = `<div class="xf-empty-state">暂无屏蔽关键词，所有合规推文将正常展示</div>`;
      }
    } else {
      const catIndex = CATEGORIES.findIndex((c) => c.name === activeCatTab);
      const cat = catIndex >= 0 ? CATEGORIES[catIndex] : null;
      if (!cat || cat.keywords.length === 0) {
        tagsContainer.innerHTML = `<div class="xf-empty-state">该分类下暂无关键词，请在上方输入添加</div>`;
        return;
      }

      if (cat.enabled === false) {
        const warning = document.createElement("div");
        warning.className = "xf-disabled-banner";
        warning.textContent = "⚠️ 该分类已被禁用，其中关键词暂不生效";
        tagsContainer.appendChild(warning);
      }

      cat.keywords.forEach((keyword) => {
        const keyId = `${cat.name}::${keyword}`;
        const tag = document.createElement("span");
        tag.className = `xf-chip${lastAddedKeywordKey === keyId ? " xf-chip-pop-in" : ""}`;

        const kwSpan = document.createElement("span");
        kwSpan.textContent = keyword;

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "xf-chip-remove";
        removeBtn.title = "删除";
        removeBtn.setAttribute("aria-label", `移除 ${keyword}`);
        removeBtn.textContent = "×";
        removeBtn.onclick = (e) => {
          if (e) e.stopPropagation();
          animateChipRemoval(tag, () => {
            cat.keywords = cat.keywords.filter((k) => k !== keyword);
            setCategories(saveCategories(CATEGORIES));
            renderAll();
            scan();
            showToast(`已移除「${keyword}」`);
          });
        };

        tag.appendChild(kwSpan);
        tag.appendChild(removeBtn);
        tagsContainer.appendChild(tag);
      });
    }

    lastAddedKeywordKey = null;
  }

  // 渲染链接白名单标签
  const whitelistTagsContainer = panel.querySelector("#xf-link-whitelist-tags");
  const whitelistInput = panel.querySelector("#xf-link-whitelist-input");
  const btnAddWhitelist = panel.querySelector("#xf-btn-add-whitelist");

  function renderWhitelistTags() {
    if (!whitelistTagsContainer) return;
    whitelistTagsContainer.innerHTML = "";
    if (LINK_WHITELIST.length === 0) {
      whitelistTagsContainer.innerHTML = `<span style="font-size:11.5px;color:var(--xf-text-muted);line-height:28px;">暂无白名单</span>`;
      return;
    }
    LINK_WHITELIST.forEach((item) => {
      const tag = document.createElement("span");
      tag.className = `xf-chip xf-chip-lg${lastAddedWhitelist === item ? " xf-chip-pop-in" : ""}`;

      const textSpan = document.createElement("span");
      textSpan.textContent = item;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "xf-chip-remove";
      removeBtn.title = "删除";
      removeBtn.setAttribute("aria-label", `移除 ${item}`);
      removeBtn.textContent = "×";
      removeBtn.onclick = (e) => {
        if (e) e.stopPropagation();
        animateChipRemoval(tag, () => {
          setLinkWhitelist(LINK_WHITELIST.filter((w) => w !== item));
          saveLinkWhitelist(LINK_WHITELIST);
          renderWhitelistTags();
          scan();
        });
      };

      tag.appendChild(textSpan);
      tag.appendChild(removeBtn);
      whitelistTagsContainer.appendChild(tag);
    });

    lastAddedWhitelist = null;
  }

  // 全局重绘更新
  function renderAll() {
    setBlockKeywords(getActiveKeywords(CATEGORIES));
    const activeCount = BLOCK_KEYWORDS.length;
    if (headerRulesCount) {
      headerRulesCount.textContent = `${activeCount} 个规则生效`;
    }
    badgeCount.textContent = `${activeCount} 个生效`;
    fabBadge.textContent = `${activeCount}`;

    renderVideoScopeControl();
    renderWhitelistTags();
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
    lastAddedKeywordKey = `${targetCat.name}::${val}`;
    setCategories(saveCategories(CATEGORIES));
    input.value = "";
    renderAll();
    scan();
    showToast(`已添加「${val}」到「${targetCat.name}」`);
  }

  // 切换「仅显示视频」开关
  toggleVideo.onchange = () => {
    setOnlyVideo(toggleVideo.checked);
    saveOnlyVideoSetting(ONLY_VIDEO);
    scan();
    showToast(ONLY_VIDEO ? "已开启: 仅显示视频" : "已关闭: 显示所有类型推文");
  };

  // 分段控制器切换「仅显示视频」作用域
  scopeButtons.forEach((btn) => {
    btn.onclick = () => {
      const nextScope = btn.dataset.scope;
      if (!nextScope || nextScope === ONLY_VIDEO_SCOPE) return;
      setOnlyVideoScope(nextScope);
      saveOnlyVideoScopeSetting(ONLY_VIDEO_SCOPE);
      renderVideoScopeControl();
      scan();
      showToast(
        `仅显示视频范围已切换为: ${ONLY_VIDEO_SCOPE === "all" ? "全局生效（含帖子内）" : "仅时间线生效"}`,
      );
    };
  });

  // 切换「屏蔽含链接推文」开关
  toggleLinks.onchange = () => {
    setBlockLinks(toggleLinks.checked);
    saveBlockLinksSetting(BLOCK_LINKS);
    scan();
    showToast(
      BLOCK_LINKS ? "已开启: 屏蔽含链接推文" : "已关闭: 允许含链接推文",
    );
  };

  if (btnAddWhitelist && whitelistInput) {
    function addWhitelistItem() {
      const val = whitelistInput.value.trim();
      if (!val) return;
      if (LINK_WHITELIST.some((w) => w.toLowerCase() === val.toLowerCase())) {
        showToast("该白名单项已存在");
        return;
      }
      LINK_WHITELIST.push(val);
      lastAddedWhitelist = val;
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
  }

  // 绑定添加关键词事件
  btnAdd.onclick = addKeyword;
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      addKeyword();
    }
  });

  // 全局 UI 与渲染函数桥接
  setGlobalToggleVideo(toggleVideo);
  setGlobalToggleLinks(toggleLinks);
  setGlobalRenderAll(renderAll);
  setGlobalUpdateSyncStatusUI(updateSyncStatusUI);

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
    closeSettingsPopover();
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
        version: "3.0.4",
        exportTime: new Date().toISOString(),
        settings: {
          onlyVideo: ONLY_VIDEO,
          onlyVideoScope: ONLY_VIDEO_SCOPE,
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
    closeSettingsPopover();
    reloadPage("正在刷新页面...");
  };

  btnReset.onclick = () => {
    closeSettingsPopover();
    if (confirm("确定恢复为默认分类及关键词列表吗？")) {
      setCategories(saveCategories(DEFAULT_CATEGORIES));
      activeCatTab = "all";
      renderAll();
      scan();
      showToast("已恢复默认分类及关键词");
    }
  };

  btnClear.onclick = () => {
    closeSettingsPopover();
    if (activeCatTab === "all") {
      if (confirm("确定清空所有分类下的屏蔽关键词吗？")) {
        CATEGORIES.forEach((c) => (c.keywords = []));
        setCategories(saveCategories(CATEGORIES));
        renderAll();
        scan();
        showToast("已清空所有关键词");
      }
    } else {
      const cat = CATEGORIES.find((c) => c.name === activeCatTab);
      if (cat && confirm(`确定清空分类「${cat.name}」下的所有关键词吗？`)) {
        cat.keywords = [];
        setCategories(saveCategories(CATEGORIES));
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
        "left 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), top 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease, border-color 0.2s ease";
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
      panel.style.maxHeight = `${Math.min(800, winH - bottomOffset - FAB_MARGIN)}px`;
    } else {
      const topOffset = Math.max(FAB_MARGIN, fabTop + FAB_SIZE + 10);
      panel.style.top = `${topOffset}px`;
      panel.style.bottom = "auto";
      panel.style.maxHeight = `${Math.min(800, winH - topOffset - FAB_MARGIN)}px`;
    }
  }

  function snapToEdge(currentLeft, currentTop) {
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const midX = currentLeft + FAB_SIZE / 2;

    const side = midX < winW / 2 ? "left" : "right";
    const targetLeft =
      side === "left" ? FAB_MARGIN : winW - FAB_SIZE - FAB_MARGIN;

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
    closeSettingsPopover();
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

  // 阻止面板内点击向外部冒泡；同时在面板内点击非 Popover 区域时自动收起设置菜单
  panel.addEventListener("click", (e) => {
    e.stopPropagation();
    if (
      settingsPopover &&
      !settingsPopover.classList.contains("hidden") &&
      !settingsPopover.contains(e.target) &&
      !settingsBtn.contains(e.target)
    ) {
      closeSettingsPopover();
    }
  });

  // 点击外部关闭面板与设置菜单
  document.addEventListener("click", (e) => {
    closeSettingsPopover();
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

export { createPanel, showToast };
