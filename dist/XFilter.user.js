// ==UserScript==
// @name         X.com 视频帖子 + 关键词过滤
// @namespace    https://example.com/
// @version      3.0.4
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
  // src/ui.js
  function injectStyles() {
    if (document.getElementById("x-filter-custom-style")) return;
    const style = document.createElement("style");
    style.id = "x-filter-custom-style";
    style.textContent = `
      [data-xf-hidden="1"] {
        display: none !important;
      }

      /* \u5C40\u90E8\u8BBE\u8BA1\u53D8\u91CF\uFF0C\u4E25\u683C\u9694\u79BB\u4E8E #x-filter-fab / #x-filter-panel / #xf-toast */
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

      /* \u6D6E\u52A8\u5706\u5F62\u89E6\u53D1\u6309\u94AE */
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

      /* \u4E3B\u914D\u7F6E\u9762\u677F */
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

      /* 1. \u5934\u90E8\u680F */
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

      /* \u8BBE\u7F6E\u4E0B\u62C9\u83DC\u5355 Popover */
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

      /* 2. \u53EF\u6EDA\u52A8\u5206\u5272\u4E3B\u4F53 */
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

      /* \u5F39\u6027\u5F00\u5173 Switch (Emerald 44x24) */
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

      /* \u8FF7\u4F60\u5F00\u5173 (32x18) */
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

      /* \u89E6\u611F\u80F6\u56CA\u5206\u6BB5\u63A7\u5236\u5668 */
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

      /* \u94FE\u63A5\u767D\u540D\u5355\u5B50\u533A */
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

      /* \u8F93\u5165\u6846\u4E0E\u6309\u94AE */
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

      /* \u82AF\u7247 / \u6807\u7B7E\u5FAE\u52A8\u6548 */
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

      /* \u82AF\u7247\u5BB9\u5668\u4E0E\u6837\u5F0F */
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

      /* \u5206\u7C7B\u6807\u7B7E\u680F */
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

      /* \u6241\u5E73\u5316\u5206\u7C7B\u63A7\u5236\u5217\u8868 */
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

      /* \u7A7A\u72B6\u6001\u4E0E\u7981\u7528\u63D0\u9192 */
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

      /* 3. \u540C\u6B65\u4E0E\u5907\u4EFD\u7BA1\u7406\u5F39\u7A97 Overlay */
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

      /* 4. Toast \u63D0\u793A */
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
  var toastTimer = null;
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
  var LUCIDE_ICONS = {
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
    trash: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`
  };
  var CATEGORY_PALETTE = [
    {
      color: "#fbbf24",
      labelColor: "rgba(252, 211, 77, 0.92)",
      bg: "rgba(251, 191, 36, 0.12)",
      border: "rgba(251, 191, 36, 0.24)"
    },
    {
      color: "#38bdf8",
      labelColor: "rgba(125, 211, 252, 0.92)",
      bg: "rgba(56, 189, 248, 0.12)",
      border: "rgba(56, 189, 248, 0.24)"
    },
    {
      color: "#fb7185",
      labelColor: "rgba(253, 164, 175, 0.92)",
      bg: "rgba(251, 113, 133, 0.12)",
      border: "rgba(251, 113, 133, 0.24)"
    },
    {
      color: "#a78bfa",
      labelColor: "rgba(196, 181, 253, 0.92)",
      bg: "rgba(167, 139, 250, 0.12)",
      border: "rgba(167, 139, 250, 0.24)"
    },
    {
      color: "#34d399",
      labelColor: "rgba(110, 231, 183, 0.92)",
      bg: "rgba(52, 211, 153, 0.12)",
      border: "rgba(52, 211, 153, 0.24)"
    }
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
    if (scope === "author") return "\u4EC5\u540D\u5B57";
    if (scope === "content") return "\u4EC5\u5185\u5BB9";
    return "\u5168\u5185\u5BB9";
  }
  function createPanel() {
    if (document.getElementById("x-filter-fab")) return;
    injectStyles();
    const fab = document.createElement("button");
    fab.id = "x-filter-fab";
    fab.title = "XFilter \u8FC7\u6EE4\u8BBE\u7F6E";
    fab.innerHTML = `
      ${LUCIDE_ICONS.filter}
      <span class="fab-badge" id="xf-fab-count">${BLOCK_KEYWORDS.length}</span>
    `;
    document.body.appendChild(fab);
    const panel = document.createElement("aside");
    panel.id = "x-filter-panel";
    panel.innerHTML = `
      <!-- 1. Header -->
      <header class="xf-header">
        <div class="xf-header-left">
          <span class="xf-header-icon">${LUCIDE_ICONS.filterHeader}</span>
          <span class="xf-status-pill" id="xf-header-badge">
            <span class="xf-status-dot"></span>
            <span id="xf-header-rules-count">${BLOCK_KEYWORDS.length} \u4E2A\u89C4\u5219\u751F\u6548</span>
          </span>
        </div>
        <div class="xf-header-actions">
          <button type="button" class="xf-icon-circle-btn" id="xf-settings-btn" title="\u8BBE\u7F6E\u4E0E\u540C\u6B65" aria-label="\u8BBE\u7F6E" aria-expanded="false" aria-haspopup="true">
            ${LUCIDE_ICONS.settingsGear}
          </button>
          <button type="button" class="xf-icon-circle-btn" id="xf-close-btn" title="\u5173\u95ED" aria-label="\u5173\u95ED">
            ${LUCIDE_ICONS.close}
          </button>
          <!-- Settings Popover Menu -->
          <div class="xf-settings-popover hidden" id="xf-settings-popover" role="menu">
            <button type="button" class="xf-menu-featured-btn" id="xf-btn-sync" role="menuitem">
              <span class="xf-menu-featured-left">
                <span style="color:var(--xf-sky);display:inline-flex;">${LUCIDE_ICONS.cloud}</span>
                <span>\u4E91\u7AEF\u540C\u6B65\u4E0E\u672C\u5730\u5907\u4EFD</span>
              </span>
              <span style="color:var(--xf-text-muted);display:inline-flex;">${LUCIDE_ICONS.chevronRight}</span>
            </button>
            <div class="xf-menu-divider"></div>
            <button type="button" class="xf-menu-item xf-menu-item-primary" id="xf-btn-reload" role="menuitem">\u5237\u65B0\u9875\u9762</button>
            <button type="button" class="xf-menu-item" id="xf-btn-reset" role="menuitem">\u6062\u590D\u9ED8\u8BA4</button>
            <button type="button" class="xf-menu-item xf-menu-item-danger" id="xf-btn-clear" role="menuitem">\u6E05\u7A7A\u8BCD\u5E93</button>
          </div>
        </div>
      </header>

      <!-- 2. Scrollable Divided Body -->
      <main class="xf-body">
        <!-- Section 1: \u4EC5\u663E\u793A\u89C6\u9891\u63A8\u6587 -->
        <section class="xf-section">
          <div class="xf-section-top">
            <div class="xf-section-heading">\u4EC5\u663E\u793A\u89C6\u9891\u63A8\u6587</div>
            <label class="xf-switch" title="\u4EC5\u663E\u793A\u89C6\u9891\u63A8\u6587">
              <input type="checkbox" id="xf-only-video-toggle" ${ONLY_VIDEO ? "checked" : ""}>
              <span class="xf-slider"></span>
            </label>
          </div>
          <div class="xf-segmented" id="xf-only-video-scope-group" role="radiogroup" aria-label="\u89C6\u9891\u8FC7\u6EE4\u751F\u6548\u8303\u56F4">
            <button type="button" class="xf-scope-seg-btn ${ONLY_VIDEO_SCOPE === "all" ? "active" : ""}" data-scope="all">\u5168\u5C40\u751F\u6548\uFF08\u542B\u5E16\u5B50\u5185\uFF09</button>
            <button type="button" class="xf-scope-seg-btn ${ONLY_VIDEO_SCOPE === "timeline_only" ? "active" : ""}" data-scope="timeline_only">\u4EC5\u65F6\u95F4\u7EBF\u751F\u6548</button>
          </div>
        </section>

        <!-- Section 2: \u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587 -->
        <section class="xf-section">
          <div class="xf-section-top">
            <div class="xf-section-heading">\u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587</div>
            <label class="xf-switch" title="\u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587">
              <input type="checkbox" id="xf-block-links-toggle" ${BLOCK_LINKS ? "checked" : ""}>
              <span class="xf-slider"></span>
            </label>
          </div>
          <div class="xf-subdivider-block">
            <div class="xf-sub-header">
              <span class="xf-sub-label">\u94FE\u63A5\u767D\u540D\u5355</span>
              <span class="xf-sub-hint">\u653E\u884C\u4EE5\u4E0B\u57DF\u540D</span>
            </div>
            <div class="xf-chips-wrap" id="xf-link-whitelist-tags"></div>
            <div class="xf-input-row">
              <input type="text" id="xf-link-whitelist-input" class="xf-input" placeholder="\u6DFB\u52A0\u57DF\u540D\u6216\u5173\u952E\u8BCD">
              <button type="button" class="xf-btn-pill-well" id="xf-btn-add-whitelist">+ \u6DFB\u52A0</button>
            </div>
          </div>
        </section>

        <!-- Section 3: \u5C4F\u853D\u8BCD\u5206\u7C7B -->
        <section class="xf-section">
          <div class="xf-section-top">
            <h2 class="xf-section-heading-bold">\u5C4F\u853D\u8BCD\u5206\u7C7B</h2>
            <span class="xf-status-pill" id="xf-badge-count">${BLOCK_KEYWORDS.length} \u4E2A\u751F\u6548</span>
          </div>

          <!-- \u6A2A\u5411\u6EDA\u52A8\u5206\u7C7B\u6807\u7B7E -->
          <div class="xf-category-tabs" id="xf-category-tabs"></div>

          <!-- \u6241\u5E73\u5206\u7C7B\u63A7\u5236\u5217\u8868 -->
          <div class="xf-cat-list" id="xf-cat-status-row"></div>

          <!-- \u5173\u952E\u8BCD\u8F93\u5165\u680F -->
          <div class="xf-input-row">
            <select class="xf-select" id="xf-cat-select" title="\u9009\u62E9\u6DFB\u52A0\u5230\u7684\u5206\u7C7B"></select>
            <input type="text" class="xf-input" id="xf-keyword-input" placeholder="\u8F93\u5165\u5C4F\u853D\u8BCD\uFF0C\u6309\u56DE\u8F66\u6DFB..." />
            <button type="button" class="xf-btn-pill-sky" id="xf-btn-add">+ \u6DFB\u52A0</button>
          </div>

          <!-- \u5173\u952E\u8BCD\u6807\u7B7E\u4E91 -->
          <div class="xf-chips-wrap" id="xf-tags-container"></div>
        </section>
      </main>

      <input type="file" id="xf-import-file" accept=".json,application/json" style="display:none;" />

      <!-- 3. \u7EDF\u4E00\u540C\u6B65\u4E0E\u5907\u4EFD\u7BA1\u7406\u5F39\u7A97 Overlay -->
      <div class="xf-modal-overlay" id="xf-sync-modal" style="display: none;">
        <div class="xf-modal-header">
          <button type="button" class="xf-icon-circle-btn" id="xf-sync-modal-close-btn" title="\u8FD4\u56DE">${LUCIDE_ICONS.arrowLeft}</button>
          <div class="xf-modal-title-group">
            <span style="color:var(--xf-sky);display:inline-flex;">${LUCIDE_ICONS.cloud}</span>
            <span>\u540C\u6B65\u4E0E\u5907\u4EFD\u7BA1\u7406</span>
          </div>
        </div>
        <div class="xf-modal-body">
          <!-- \u6A21\u5757 1\uFF1AJSONBin \u4E91\u7AEF\u591A\u7AEF\u540C\u6B65 -->
          <div class="xf-modal-card">
            <div class="xf-modal-card-head">
              <span class="xf-modal-card-title">
                <span style="color:var(--xf-sky);display:inline-flex;">${LUCIDE_ICONS.cloud}</span>
                \u4E91\u7AEF\u591A\u7AEF\u540C\u6B65
              </span>
              <a href="https://jsonbin.io" target="_blank" rel="noreferrer" style="color:var(--xf-sky);font-size:11px;text-decoration:none;font-weight:500;">JSONBin.io \u2197</a>
            </div>

            <div class="xf-sync-field">
              <label class="xf-sync-label">${LUCIDE_ICONS.key}Master Key (API \u5BC6\u94A5)</label>
              <input type="password" class="xf-input" id="xf-sync-key-input" placeholder="\u8F93\u5165 Master Key ($2a$10$...)" />
            </div>
            <div class="xf-sync-field">
              <label class="xf-sync-label">${LUCIDE_ICONS.box}Bin ID (\u4E91\u7AEF\u5B58\u6863 ID)</label>
              <input type="text" class="xf-input" id="xf-sync-bin-input" placeholder="\u9996\u6B21\u4E0A\u4F20\u5C06\u81EA\u52A8\u751F\u6210\uFF1B\u65B0\u8BBE\u5907\u8BF7\u5728\u6B64\u7C98\u8D34" />
            </div>

            <div class="xf-sync-auto-row">
              <div>
                <div style="font-size:12px;font-weight:600;color:var(--xf-text-primary);display:flex;align-items:center;gap:5px;">
                  ${LUCIDE_ICONS.refresh}\u5F00\u542F\u81EA\u52A8\u4E91\u7AEF\u540C\u6B65
                </div>
                <div style="font-size:10.5px;color:var(--xf-text-muted);margin-top:2px;">\u672C\u5730\u4FEE\u6539\u81EA\u52A8\u4E0A\u4F20\uFF0C\u6253\u5F00\u63A8\u7279\u81EA\u52A8\u62C9\u53D6</div>
              </div>
              <label class="xf-switch">
                <input type="checkbox" id="xf-sync-auto-toggle" />
                <span class="xf-slider"></span>
              </label>
            </div>

            <div class="xf-sync-status" id="xf-sync-status-box">
              \u72B6\u6001\uFF1A\u672A\u914D\u7F6E\u4E91\u7AEF\u540C\u6B65\u51ED\u8BC1
            </div>

            <div class="xf-btn-grid-2">
              <button type="button" class="xf-btn-primary-sky" id="xf-btn-sync-push" title="\u5C06\u672C\u5730\u6700\u65B0\u914D\u7F6E\u4E0A\u4F20\u5230\u4E91\u7AEF">${LUCIDE_ICONS.cloudUpload}\u4E0A\u4F20\u5230\u4E91\u7AEF</button>
              <button type="button" class="xf-btn-primary-emerald" id="xf-btn-sync-pull" title="\u4ECE\u4E91\u7AEF\u62C9\u53D6\u5E76\u5E94\u7528\u6700\u65B0\u914D\u7F6E">${LUCIDE_ICONS.cloudDownload}\u4ECE\u4E91\u7AEF\u62C9\u53D6</button>
            </div>
            <button type="button" class="xf-btn-secondary" id="xf-btn-sync-copy-bin" style="width:100%;" title="\u590D\u5236\u5F53\u524D\u7684 Bin ID">${LUCIDE_ICONS.copy}\u590D\u5236 Bin ID</button>
          </div>

          <!-- \u6A21\u5757 2\uFF1A\u672C\u5730\u6587\u4EF6\u4E0E\u526A\u8D34\u677F\u5907\u4EFD -->
          <div class="xf-modal-card">
            <div class="xf-modal-card-head">
              <span class="xf-modal-card-title">
                <span style="color:var(--xf-emerald-text);display:inline-flex;">${LUCIDE_ICONS.clipboard}</span>
                \u672C\u5730\u5907\u4EFD\u4E0E\u4EE3\u7801\u5BFC\u5165\u5BFC\u51FA
              </span>
            </div>

            <div class="xf-btn-grid-2">
              <button type="button" class="xf-btn-secondary" id="xf-btn-export" title="\u5BFC\u51FA\u914D\u7F6E\u4E3A JSON \u6587\u4EF6">${LUCIDE_ICONS.download}\u5BFC\u51FA JSON \u6587\u4EF6</button>
              <button type="button" class="xf-btn-secondary" id="xf-btn-import" title="\u4ECE JSON \u6587\u4EF6\u5BFC\u5165\u914D\u7F6E">${LUCIDE_ICONS.upload}\u5BFC\u5165 JSON \u6587\u4EF6</button>
            </div>

            <textarea class="xf-modal-textarea" id="xf-clipboard-textarea" placeholder="\u5728\u6B64\u7C98\u8D34 JSON \u914D\u7F6E\u4EE3\u7801\uFF0C\u6216\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u590D\u5236/\u8BFB\u53D6\u526A\u8D34\u677F..." spellcheck="false"></textarea>

            <div class="xf-modal-actions">
              <button type="button" class="xf-btn-secondary" id="xf-btn-modal-copy" title="\u590D\u5236\u6587\u672C\u6846\u5185\u5BB9\u5230\u7CFB\u7EDF\u526A\u8D34\u677F">${LUCIDE_ICONS.copy}\u590D\u5236</button>
              <button type="button" class="xf-btn-secondary" id="xf-btn-modal-paste" title="\u4ECE\u7CFB\u7EDF\u526A\u8D34\u677F\u8BFB\u53D6\u5E76\u7C98\u8D34\u5230\u6587\u672C\u6846">${LUCIDE_ICONS.clipboard}\u7C98\u8D34</button>
              <button type="button" class="xf-btn-secondary" id="xf-btn-modal-clear" title="\u6E05\u7A7A\u6587\u672C\u6846\u5185\u5BB9">${LUCIDE_ICONS.trash}\u6E05\u7A7A</button>
              <button type="button" class="xf-btn-primary-sky" id="xf-btn-modal-import" style="height:32px;border-radius:10px;" title="\u89E3\u6790\u5E76\u5BFC\u5165\u6587\u672C\u6846\u5185\u7684\u914D\u7F6E">${LUCIDE_ICONS.check}\u5BFC\u5165</button>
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
    const scopeButtons = panel.querySelectorAll(
      "#xf-only-video-scope-group .xf-scope-seg-btn"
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
    let activeCatTab = "all";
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
    function animateChipRemoval(chipEl, onRemove) {
      chipEl.classList.add("xf-chip-fade-out");
      setTimeout(() => {
        onRemove();
      }, 160);
    }
    function renderVideoScopeControl() {
      scopeButtons.forEach((btn) => {
        const isMatch = btn.dataset.scope === ONLY_VIDEO_SCOPE;
        btn.classList.toggle("active", isMatch);
      });
    }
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
      const allTab = document.createElement("button");
      allTab.type = "button";
      allTab.className = `xf-cat-tab ${activeCatTab === "all" ? "active" : ""}`;
      allTab.textContent = `\u5168\u90E8 ${allCount}`;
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
        tab.title = `${cat.name} (${getScopeLabel(cat.scope)} \xB7 ${cat.enabled !== false ? "\u5DF2\u5F00\u542F" : "\u5DF2\u5173\u95ED"})`;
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
      addCatBtn.textContent = "+ \u65B0\u5EFA\u5206\u7C7B";
      addCatBtn.onclick = () => {
        const name = prompt("\u8BF7\u8F93\u5165\u65B0\u5206\u7C7B\u540D\u79F0\uFF1A");
        if (name && name.trim()) {
          const trimmed = name.trim();
          if (CATEGORIES.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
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
          setCategories(saveCategories(CATEGORIES));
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
      setCategories(saveCategories(CATEGORIES));
      renderAll();
      scan();
      showToast(
        `\u300C${cat.name}\u300D\u8303\u56F4\u5DF2\u5207\u6362\u4E3A\uFF1A${getScopeLabel(cat.scope)}`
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
        setCategories(saveCategories(CATEGORIES));
        renderAll();
        showToast(`\u5206\u7C7B\u300C${oldName}\u300D\u5DF2\u91CD\u547D\u540D\u4E3A\u300C${trimmed}\u300D`);
      }
    }
    function deleteCategory(cat) {
      if (confirm(`\u786E\u5B9A\u5220\u9664\u5206\u7C7B\u300C${cat.name}\u300D\u53CA\u5176\u5305\u542B\u7684\u6240\u6709\u5173\u952E\u8BCD\u5417\uFF1F`)) {
        setCategories(CATEGORIES.filter((c) => c.name !== cat.name));
        setCategories(saveCategories(CATEGORIES));
        if (activeCatTab === cat.name) {
          activeCatTab = "all";
        }
        renderAll();
        scan();
        showToast(`\u5DF2\u5220\u9664\u5206\u7C7B\u300C${cat.name}\u300D`);
      }
    }
    function buildCategoryRow(cat, accentIndex) {
      const accent = getCategoryAccent(accentIndex);
      const row = document.createElement("div");
      row.className = "xf-cat-row";
      const leftDiv = document.createElement("div");
      leftDiv.className = "xf-cat-row-left";
      leftDiv.title = `\u70B9\u51FB\u67E5\u770B\u300C${cat.name}\u300D\u4E0B\u7684\u5173\u952E\u8BCD`;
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
      scopeBtn.title = "\u70B9\u51FB\u5207\u6362\u5339\u914D\u8303\u56F4";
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
      editBtn.title = `\u91CD\u547D\u540D\u300C${cat.name}\u300D`;
      editBtn.setAttribute("aria-label", "\u91CD\u547D\u540D");
      editBtn.innerHTML = LUCIDE_ICONS.edit;
      editBtn.onclick = (e) => {
        e.stopPropagation();
        renameCategory(cat);
      };
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "xf-row-icon-btn danger";
      delBtn.title = `\u5220\u9664\u300C${cat.name}\u300D\u5206\u7C7B`;
      delBtn.setAttribute("aria-label", "\u5220\u9664");
      delBtn.innerHTML = LUCIDE_ICONS.trash;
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
        setCategories(saveCategories(CATEGORIES));
        renderAll();
        scan();
        showToast(
          cat.enabled ? `\u5DF2\u5F00\u542F\u300C${cat.name}\u300D` : `\u5DF2\u5173\u95ED\u300C${cat.name}\u300D`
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
    function renderCategoryStatus() {
      catStatusRow.innerHTML = "";
      if (activeCatTab === "all") {
        if (CATEGORIES.length === 0) {
          catStatusRow.innerHTML = `<div class="xf-empty-state">\u6682\u65E0\u4EFB\u4F55\u5206\u7C7B\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C+ \u65B0\u5EFA\u5206\u7C7B\u300D\u6DFB\u52A0</div>`;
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
    function renderTags() {
      tagsContainer.innerHTML = "";
      if (CATEGORIES.length === 0) {
        tagsContainer.innerHTML = `<div class="xf-empty-state">\u6682\u65E0\u5206\u7C7B\uFF0C\u8BF7\u70B9\u51FB\u4E0A\u65B9\u300C+ \u65B0\u5EFA\u5206\u7C7B\u300D\u5F00\u59CB\u521B\u5EFA</div>`;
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
            removeBtn.title = `\u4ECE\u300C${cat.name}\u300D\u4E2D\u5220\u9664`;
            removeBtn.setAttribute("aria-label", `\u79FB\u9664 ${keyword}`);
            removeBtn.textContent = "\xD7";
            removeBtn.onclick = (e) => {
              if (e) e.stopPropagation();
              animateChipRemoval(tag, () => {
                cat.keywords = cat.keywords.filter((k) => k !== keyword);
                setCategories(saveCategories(CATEGORIES));
                renderAll();
                scan();
                showToast(`\u5DF2\u4ECE\u300C${cat.name}\u300D\u4E2D\u79FB\u9664\u300C${keyword}\u300D`);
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
          tagsContainer.innerHTML = `<div class="xf-empty-state">\u6682\u65E0\u5C4F\u853D\u5173\u952E\u8BCD\uFF0C\u6240\u6709\u5408\u89C4\u63A8\u6587\u5C06\u6B63\u5E38\u5C55\u793A</div>`;
        }
      } else {
        const catIndex = CATEGORIES.findIndex((c) => c.name === activeCatTab);
        const cat = catIndex >= 0 ? CATEGORIES[catIndex] : null;
        if (!cat || cat.keywords.length === 0) {
          tagsContainer.innerHTML = `<div class="xf-empty-state">\u8BE5\u5206\u7C7B\u4E0B\u6682\u65E0\u5173\u952E\u8BCD\uFF0C\u8BF7\u5728\u4E0A\u65B9\u8F93\u5165\u6DFB\u52A0</div>`;
          return;
        }
        if (cat.enabled === false) {
          const warning = document.createElement("div");
          warning.className = "xf-disabled-banner";
          warning.textContent = "\u26A0\uFE0F \u8BE5\u5206\u7C7B\u5DF2\u88AB\u7981\u7528\uFF0C\u5176\u4E2D\u5173\u952E\u8BCD\u6682\u4E0D\u751F\u6548";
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
          removeBtn.title = "\u5220\u9664";
          removeBtn.setAttribute("aria-label", `\u79FB\u9664 ${keyword}`);
          removeBtn.textContent = "\xD7";
          removeBtn.onclick = (e) => {
            if (e) e.stopPropagation();
            animateChipRemoval(tag, () => {
              cat.keywords = cat.keywords.filter((k) => k !== keyword);
              setCategories(saveCategories(CATEGORIES));
              renderAll();
              scan();
              showToast(`\u5DF2\u79FB\u9664\u300C${keyword}\u300D`);
            });
          };
          tag.appendChild(kwSpan);
          tag.appendChild(removeBtn);
          tagsContainer.appendChild(tag);
        });
      }
      lastAddedKeywordKey = null;
    }
    const whitelistTagsContainer = panel.querySelector("#xf-link-whitelist-tags");
    const whitelistInput = panel.querySelector("#xf-link-whitelist-input");
    const btnAddWhitelist = panel.querySelector("#xf-btn-add-whitelist");
    function renderWhitelistTags() {
      if (!whitelistTagsContainer) return;
      whitelistTagsContainer.innerHTML = "";
      if (LINK_WHITELIST.length === 0) {
        whitelistTagsContainer.innerHTML = `<span style="font-size:11.5px;color:var(--xf-text-muted);line-height:28px;">\u6682\u65E0\u767D\u540D\u5355</span>`;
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
        removeBtn.title = "\u5220\u9664";
        removeBtn.setAttribute("aria-label", `\u79FB\u9664 ${item}`);
        removeBtn.textContent = "\xD7";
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
    function renderAll() {
      setBlockKeywords(getActiveKeywords(CATEGORIES));
      const activeCount = BLOCK_KEYWORDS.length;
      if (headerRulesCount) {
        headerRulesCount.textContent = `${activeCount} \u4E2A\u89C4\u5219\u751F\u6548`;
      }
      badgeCount.textContent = `${activeCount} \u4E2A\u751F\u6548`;
      fabBadge.textContent = `${activeCount}`;
      renderVideoScopeControl();
      renderWhitelistTags();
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
      lastAddedKeywordKey = `${targetCat.name}::${val}`;
      setCategories(saveCategories(CATEGORIES));
      input.value = "";
      renderAll();
      scan();
      showToast(`\u5DF2\u6DFB\u52A0\u300C${val}\u300D\u5230\u300C${targetCat.name}\u300D`);
    }
    toggleVideo.onchange = () => {
      setOnlyVideo(toggleVideo.checked);
      saveOnlyVideoSetting(ONLY_VIDEO);
      scan();
      showToast(ONLY_VIDEO ? "\u5DF2\u5F00\u542F: \u4EC5\u663E\u793A\u89C6\u9891" : "\u5DF2\u5173\u95ED: \u663E\u793A\u6240\u6709\u7C7B\u578B\u63A8\u6587");
    };
    scopeButtons.forEach((btn) => {
      btn.onclick = () => {
        const nextScope = btn.dataset.scope;
        if (!nextScope || nextScope === ONLY_VIDEO_SCOPE) return;
        setOnlyVideoScope(nextScope);
        saveOnlyVideoScopeSetting(ONLY_VIDEO_SCOPE);
        renderVideoScopeControl();
        scan();
        showToast(
          `\u4EC5\u663E\u793A\u89C6\u9891\u8303\u56F4\u5DF2\u5207\u6362\u4E3A: ${ONLY_VIDEO_SCOPE === "all" ? "\u5168\u5C40\u751F\u6548\uFF08\u542B\u5E16\u5B50\u5185\uFF09" : "\u4EC5\u65F6\u95F4\u7EBF\u751F\u6548"}`
        );
      };
    });
    toggleLinks.onchange = () => {
      setBlockLinks(toggleLinks.checked);
      saveBlockLinksSetting(BLOCK_LINKS);
      scan();
      showToast(
        BLOCK_LINKS ? "\u5DF2\u5F00\u542F: \u5C4F\u853D\u542B\u94FE\u63A5\u63A8\u6587" : "\u5DF2\u5173\u95ED: \u5141\u8BB8\u542B\u94FE\u63A5\u63A8\u6587"
      );
    };
    if (btnAddWhitelist && whitelistInput) {
      let addWhitelistItem = function() {
        const val = whitelistInput.value.trim();
        if (!val) return;
        if (LINK_WHITELIST.some((w) => w.toLowerCase() === val.toLowerCase())) {
          showToast("\u8BE5\u767D\u540D\u5355\u9879\u5DF2\u5B58\u5728");
          return;
        }
        LINK_WHITELIST.push(val);
        lastAddedWhitelist = val;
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
    }
    btnAdd.onclick = addKeyword;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        addKeyword();
      }
    });
    setGlobalToggleVideo(toggleVideo);
    setGlobalToggleLinks(toggleLinks);
    setGlobalRenderAll(renderAll);
    setGlobalUpdateSyncStatusUI(updateSyncStatusUI);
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
          version: "3.0.4",
          exportTime: (/* @__PURE__ */ new Date()).toISOString(),
          settings: {
            onlyVideo: ONLY_VIDEO,
            onlyVideoScope: ONLY_VIDEO_SCOPE,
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
      closeSettingsPopover();
      reloadPage("\u6B63\u5728\u5237\u65B0\u9875\u9762...");
    };
    btnReset.onclick = () => {
      closeSettingsPopover();
      if (confirm("\u786E\u5B9A\u6062\u590D\u4E3A\u9ED8\u8BA4\u5206\u7C7B\u53CA\u5173\u952E\u8BCD\u5217\u8868\u5417\uFF1F")) {
        setCategories(saveCategories(DEFAULT_CATEGORIES));
        activeCatTab = "all";
        renderAll();
        scan();
        showToast("\u5DF2\u6062\u590D\u9ED8\u8BA4\u5206\u7C7B\u53CA\u5173\u952E\u8BCD");
      }
    };
    btnClear.onclick = () => {
      closeSettingsPopover();
      if (activeCatTab === "all") {
        if (confirm("\u786E\u5B9A\u6E05\u7A7A\u6240\u6709\u5206\u7C7B\u4E0B\u7684\u5C4F\u853D\u5173\u952E\u8BCD\u5417\uFF1F")) {
          CATEGORIES.forEach((c) => c.keywords = []);
          setCategories(saveCategories(CATEGORIES));
          renderAll();
          scan();
          showToast("\u5DF2\u6E05\u7A7A\u6240\u6709\u5173\u952E\u8BCD");
        }
      } else {
        const cat = CATEGORIES.find((c) => c.name === activeCatTab);
        if (cat && confirm(`\u786E\u5B9A\u6E05\u7A7A\u5206\u7C7B\u300C${cat.name}\u300D\u4E0B\u7684\u6240\u6709\u5173\u952E\u8BCD\u5417\uFF1F`)) {
          cat.keywords = [];
          setCategories(saveCategories(CATEGORIES));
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
        fab.style.transition = "left 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), top 0.35s cubic-bezier(0.18, 0.89, 0.32, 1.25), transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease, border-color 0.2s ease";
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
    panel.addEventListener("click", (e) => {
      e.stopPropagation();
      if (settingsPopover && !settingsPopover.classList.contains("hidden") && !settingsPopover.contains(e.target) && !settingsBtn.contains(e.target)) {
        closeSettingsPopover();
      }
    });
    document.addEventListener("click", (e) => {
      closeSettingsPopover();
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

  // src/main.js
  function setCategories(v) {
    CATEGORIES = v;
  }
  function setBlockKeywords(v) {
    BLOCK_KEYWORDS = v;
  }
  function setOnlyVideo(v) {
    ONLY_VIDEO = v;
  }
  function setOnlyVideoScope(v) {
    ONLY_VIDEO_SCOPE = v;
  }
  function setBlockLinks(v) {
    BLOCK_LINKS = v;
  }
  function setLinkWhitelist(v) {
    LINK_WHITELIST = v;
  }
  function setGlobalUpdateSyncStatusUI(v) {
    globalUpdateSyncStatusUI = v;
  }
  function setGlobalRenderAll(v) {
    globalRenderAll = v;
  }
  function setGlobalToggleVideo(v) {
    globalToggleVideo = v;
  }
  function setGlobalToggleLinks(v) {
    globalToggleLinks = v;
  }
  console.log("\u{1F680} XFilter successfully updated to v3.0.4 from GitHub!");
  var DEFAULT_CATEGORIES = [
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
  var STORAGE_KEY_CATEGORIES = "x_video_filter_categories_v3";
  var STORAGE_KEY_CATEGORIES_OLD = "x_video_filter_categories_v2";
  var STORAGE_KEY_KEYWORDS = "x_video_filter_keywords";
  var STORAGE_KEY_ONLY_VIDEO = "x_video_filter_only_video";
  var STORAGE_KEY_ONLY_VIDEO_SCOPE = "x_video_filter_only_video_scope";
  var STORAGE_KEY_BLOCK_LINKS = "x_video_filter_block_links";
  var STORAGE_KEY_LINK_WHITELIST = "x_video_filter_link_whitelist";
  var STORAGE_KEY_FAB_POS = "x_video_filter_fab_pos";
  var STORAGE_KEY_SYNC_SETTINGS = "x_video_filter_sync_settings";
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
  var isApplyingRemote = false;
  var isAutoSyncing = false;
  var autoPushTimer = null;
  var globalUpdateSyncStatusUI = null;
  var globalRenderAll = null;
  var globalToggleVideo = null;
  var globalToggleLinks = null;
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
    const res = await customFetch(`https://api.jsonbin.io/v3/b/${binId}/latest`, {
      method: "GET",
      headers: {
        "X-Master-Key": apiKey
      }
    });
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
        const newBinId = await pushToJsonBin(sync.apiKey, sync.binId, configData);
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
          const whitelistInput = document.getElementById(
            "xf-link-whitelist-input"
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
          `\u5BFC\u5165\u6210\u529F\uFF01\u5171 ${CATEGORIES.length} \u4E2A\u5206\u7C7B\uFF0C${BLOCK_KEYWORDS.length} \u4E2A\u751F\u6548\u8BCD`
        );
      }
      return true;
    } catch (err) {
      isApplyingRemote = false;
      console.error("[X-Filter] \u89E3\u6790\u914D\u7F6E\u5931\u8D25:", err);
      if (!options.silent) showToast("\u5BFC\u5165\u5931\u8D25: \u8BF7\u786E\u4FDD\u8F93\u5165\u7684\u662F\u5408\u6CD5\u7684 JSON \u683C\u5F0F");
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
    return [];
  }
  function saveLinkWhitelist(list) {
    localStorage.setItem(STORAGE_KEY_LINK_WHITELIST, JSON.stringify(list));
    if (!isApplyingRemote && typeof scheduleAutoPush === "function") {
      scheduleAutoPush();
    }
  }
  var CATEGORIES = getCategories();
  var BLOCK_KEYWORDS = getActiveKeywords(CATEGORIES);
  var ONLY_VIDEO = getOnlyVideoSetting();
  var ONLY_VIDEO_SCOPE = getOnlyVideoScopeSetting();
  var BLOCK_LINKS = getBlockLinksSetting();
  var LINK_WHITELIST = getLinkWhitelist();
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
      const urlMatch = text.match(
        /(https?:\/\/[^\s]+|t\.co\/[^\s]+|www\.[^\s]+)/gi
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
    const userNameElements = tweet.querySelectorAll('[data-testid="User-Name"]');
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
  var pending = /* @__PURE__ */ new WeakMap();
  function hideTweet(tweet) {
    tweet.setAttribute("data-xf-hidden", "1");
    tweet.style.setProperty("display", "none", "important");
  }
  function showTweet(tweet) {
    tweet.removeAttribute("data-xf-hidden");
    tweet.style.removeProperty("display");
  }
  var OFFICIAL_AD_LABEL_RE = /^(ad|广告|廣告|promoted|推广|推廣|プロモーション|sponsored)$/i;
  var OFFICIAL_AD_ATTRIBUTION_RE = /(?:来自\s*\S+\s*的广告|來自\s*\S+\s*的廣告|由\s*.{1,30}\s*(?:推广|推廣)|promoted by\s+\S+|ad by\s+\S+|(?:からのプロモーション|のプロモーション|の広告))/i;
  function getNonBodyMetadataText(container) {
    const clone = container.cloneNode(true);
    clone.querySelectorAll('[data-testid="tweetText"], [data-testid="User-Name"]').forEach((el) => el.remove());
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }
  function isPromotedAd(container) {
    if (!(container instanceof HTMLElement)) {
      return false;
    }
    if (container.querySelector('[data-testid="promotedIndicator"]')) {
      return true;
    }
    if (container.querySelector('[data-testid="placementTracking"]') && !container.querySelector("time")) {
      return true;
    }
    if (container.querySelector('[data-testid="User-Name"]') && container.querySelector('[role="group"]') && !container.querySelector("time")) {
      return true;
    }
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
    if (isPromotedAd(tweet)) {
      hideTweet(tweet);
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
        if (isPromotedAd(tweet) || containsBlockedKeyword(tweet)) {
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
    document.querySelectorAll('article[data-testid="tweet"], article[role="article"], article').forEach(checkTweet);
    document.querySelectorAll('[data-testid="cellInnerDiv"]').forEach((cell) => {
      if (cell.querySelectorAll("article").length > 1) return;
      if (isPromotedAd(cell)) {
        const target = cell.firstElementChild || cell;
        if (target instanceof HTMLElement) {
          hideTweet(target);
        }
      }
    });
  }
  var lastVisibilitySync = Date.now();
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
