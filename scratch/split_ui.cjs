const fs = require('fs');

let mainContent = fs.readFileSync('src/main.js', 'utf8');

const startStr = `  // =========================================================\n  // UI 样式与现代设计\n  // =========================================================\n  function injectStyles() {`;
const endStr = `    if (pendingToast) {\n      sessionStorage.removeItem(TOAST_MSG_KEY);\n      setTimeout(() => {\n        showToast(pendingToast);\n      }, 350);\n    }\n  }`;

const startIndex = mainContent.indexOf(startStr);
const endIndex = mainContent.indexOf(endStr) + endStr.length;

if (startIndex === -1 || endIndex === -1) {
  console.error('Could not find boundaries');
  process.exit(1);
}

const uiContentRaw = mainContent.substring(startIndex, endIndex);

// We need to build ui.js
let uiJs = `
import {
  ONLY_VIDEO, setOnlyVideo,
  ONLY_VIDEO_SCOPE, setOnlyVideoScope,
  BLOCK_LINKS, setBlockLinks,
  LINK_WHITELIST, setLinkWhitelist,
  CATEGORIES, setCategories,
  BLOCK_KEYWORDS, setBlockKeywords,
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
  setGlobalToggleLinks
} from './main.js';

` + uiContentRaw;

// Fix assignments to global variables in uiJs
uiJs = uiJs.replace(/ONLY_VIDEO = (.*?);/g, 'setOnlyVideo($1);');
uiJs = uiJs.replace(/ONLY_VIDEO_SCOPE = (.*?);/g, 'setOnlyVideoScope($1);');
uiJs = uiJs.replace(/BLOCK_LINKS = (.*?);/g, 'setBlockLinks($1);');
uiJs = uiJs.replace(/LINK_WHITELIST = (.*?);/g, 'setLinkWhitelist($1);');
uiJs = uiJs.replace(/CATEGORIES = (.*?);/g, 'setCategories($1);');
uiJs = uiJs.replace(/BLOCK_KEYWORDS = (.*?);/g, 'setBlockKeywords($1);');
uiJs = uiJs.replace(/globalUpdateSyncStatusUI = (.*?);/g, 'setGlobalUpdateSyncStatusUI($1);');
uiJs = uiJs.replace(/globalRenderAll = (.*?);/g, 'setGlobalRenderAll($1);');
uiJs = uiJs.replace(/globalToggleVideo = (.*?);/g, 'setGlobalToggleVideo($1);');
uiJs = uiJs.replace(/globalToggleLinks = (.*?);/g, 'setGlobalToggleLinks($1);');

uiJs += `\n\nexport { createPanel, showToast };\n`;

fs.writeFileSync('src/ui.js', uiJs);

// Now modify main.js
let newMain = mainContent.substring(0, startIndex) + mainContent.substring(endIndex);

// Add exports to variables and functions in main.js
// It's all inside an IIFE (function () { ... })();
// Since we are using modules, we need to remove the IIFE wrap so we can export!
// Oh, the whole file is wrapped in `(function () { "use strict"; ... })();`
// Esbuild with format 'iife' will wrap the *bundle* anyway! So we MUST remove the IIFE in main.js.

newMain = newMain.replace(/^\(function \(\) \{\n  "use strict";/m, '');
newMain = newMain.replace(/\}\)\(\);$/m, '');
newMain = newMain.replace(/let CATEGORIES = /, 'export let CATEGORIES = ');
newMain = newMain.replace(/let BLOCK_KEYWORDS = /, 'export let BLOCK_KEYWORDS = ');
newMain = newMain.replace(/let ONLY_VIDEO = /, 'export let ONLY_VIDEO = ');
newMain = newMain.replace(/let ONLY_VIDEO_SCOPE = /, 'export let ONLY_VIDEO_SCOPE = ');
newMain = newMain.replace(/let BLOCK_LINKS = /, 'export let BLOCK_LINKS = ');
newMain = newMain.replace(/let LINK_WHITELIST = /, 'export let LINK_WHITELIST = ');

let exportsToAdd = `
import { createPanel, showToast } from './ui.js';

export function setCategories(v) { CATEGORIES = v; }
export function setBlockKeywords(v) { BLOCK_KEYWORDS = v; }
export function setOnlyVideo(v) { ONLY_VIDEO = v; }
export function setOnlyVideoScope(v) { ONLY_VIDEO_SCOPE = v; }
export function setBlockLinks(v) { BLOCK_LINKS = v; }
export function setLinkWhitelist(v) { LINK_WHITELIST = v; }
export function setGlobalUpdateSyncStatusUI(v) { globalUpdateSyncStatusUI = v; }
export function setGlobalRenderAll(v) { globalRenderAll = v; }
export function setGlobalToggleVideo(v) { globalToggleVideo = v; }
export function setGlobalToggleLinks(v) { globalToggleLinks = v; }

export {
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
  generateConfigJSON
};
`;

newMain = exportsToAdd + newMain;

// Wait, the functions we export must be declared normally, not just inside. They are at the top level now because we removed the IIFE.
fs.writeFileSync('src/main.js', newMain);

console.log('UI extracted successfully.');
