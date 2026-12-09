/*
  Copyright 2025 SatinAu

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

(function () {
  var COMPATIBILITY_MODE_KEY = 'setting_compatibility_mode_enabled';
  var LEGACY_PERFORMANCE_KEY = 'setting_performance_mode_enabled';

  function readStorage(key) {
    try {
      if (window.localStorage && typeof window.localStorage.getItem === 'function') {
        return window.localStorage.getItem(key);
      }
    } catch (e) {}
    try {
      var pairs = (document.cookie || '').split(';');
      var prefix = key + '=';
      var i;
      for (i = 0; i < pairs.length; i++) {
        var part = pairs[i].replace(/^\s+|\s+$/g, '');
        if (part.indexOf(prefix) === 0) {
          return decodeURIComponent(part.substring(prefix.length));
        }
      }
    } catch (e2) {}
    return null;
  }

  function writeStorage(key, value) {
    try {
      if (window.localStorage && typeof window.localStorage.setItem === 'function') {
        window.localStorage.setItem(key, String(value));
      }
    } catch (e) {}
    try {
      document.cookie = key + '=' + encodeURIComponent(String(value)) + '; path=/; max-age=31536000';
    } catch (e2) {}
  }

  function removeStorage(key) {
    try {
      if (window.localStorage && typeof window.localStorage.removeItem === 'function') {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}
    try {
      document.cookie = key + '=; path=/; max-age=0';
    } catch (e2) {}
  }

  // 迁移旧版性能模式设置
  (function migrateLegacyFlag() {
    var oldVal = readStorage(LEGACY_PERFORMANCE_KEY);
    if (readStorage(COMPATIBILITY_MODE_KEY) === null && oldVal === 'true') {
      writeStorage(COMPATIBILITY_MODE_KEY, 'true');
    }
    if (oldVal !== null) {
      removeStorage(LEGACY_PERFORMANCE_KEY);
    }
  })();

  // 能够完整运行现代轨道所有代码的保守最低浏览器版本基线
  var MIN_BROWSER_BASELINE = {
    chrome: 124,
    edge: 124,
    firefox: 124,
    safari: 17.5,
    ios: 17.5,
    opera: 110,
    samsung: 26
  };

  function parseVersionNumber(raw) {
    if (!raw) return NaN;
    var parts = String(raw).split(/[._]/);
    var major = parseInt(parts[0], 10);
    var minor = parts.length > 1 ? parseInt(parts[1], 10) : 0;
    if (isNaN(major)) return NaN;
    return major + (isNaN(minor) ? 0 : minor / 10);
  }

  function evaluateBrowserBaseline(uaInput) {
    var ua = typeof uaInput === 'string'
      ? uaInput
      : (typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '');
    var reasons = [];
    var browser = { name: 'unknown', version: NaN };
    var m;
    var v;

    if (/MSIE |Trident\//i.test(ua)) {
      browser = { name: 'ie', version: 11 };
      reasons.push('ua:ie');
    } else if (/Edge\/\d+/i.test(ua)) {
      m = ua.match(/Edge\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'edge-legacy', version: parseVersionNumber(m && m[1]) };
      reasons.push('ua:edge-legacy');
    } else if (/EdgA?\/\d+/i.test(ua)) {
      m = ua.match(/EdgA?\/(\d+(?:\.\d+)?)/i);
      v = parseVersionNumber(m && m[1]);
      browser = { name: 'edge', version: v };
      if (!isNaN(v) && v < MIN_BROWSER_BASELINE.edge) reasons.push('ua:edge<' + MIN_BROWSER_BASELINE.edge);
    } else if (/OPR\/\d+/i.test(ua)) {
      m = ua.match(/OPR\/(\d+(?:\.\d+)?)/i);
      v = parseVersionNumber(m && m[1]);
      browser = { name: 'opera', version: v };
      if (!isNaN(v) && v < MIN_BROWSER_BASELINE.opera) reasons.push('ua:opera<' + MIN_BROWSER_BASELINE.opera);
    } else if (/SamsungBrowser\/\d+/i.test(ua)) {
      m = ua.match(/SamsungBrowser\/(\d+(?:\.\d+)?)/i);
      v = parseVersionNumber(m && m[1]);
      browser = { name: 'samsung', version: v };
      if (!isNaN(v) && v < MIN_BROWSER_BASELINE.samsung) reasons.push('ua:samsung<' + MIN_BROWSER_BASELINE.samsung);
    } else if (/Firefox\/\d+/i.test(ua)) {
      m = ua.match(/Firefox\/(\d+(?:\.\d+)?)/i);
      v = parseVersionNumber(m && m[1]);
      browser = { name: 'firefox', version: v };
      if (!isNaN(v) && v < MIN_BROWSER_BASELINE.firefox) reasons.push('ua:firefox<' + MIN_BROWSER_BASELINE.firefox);
    } else if (/(iPhone|iPad|iPod).*OS (\d+[._]\d+)/i.test(ua)) {
      var mOs = ua.match(/OS (\d+[._]\d+)/i);
      var mVer = ua.match(/Version\/(\d+(?:\.\d+)?)/i);
      var osVer = parseVersionNumber(mOs && mOs[1]);
      var safVer = parseVersionNumber(mVer && mVer[1]);
      var effectiveVer = !isNaN(safVer) ? safVer : osVer;
      browser = { name: 'ios-safari', version: effectiveVer };
      if (!isNaN(effectiveVer) && effectiveVer < MIN_BROWSER_BASELINE.ios) {
        reasons.push('ua:ios<' + MIN_BROWSER_BASELINE.ios);
      }
    } else if (/Chrome\/\d+/i.test(ua)) {
      m = ua.match(/Chrome\/(\d+(?:\.\d+)?)/i);
      v = parseVersionNumber(m && m[1]);
      browser = { name: 'chrome', version: v };
      if (!isNaN(v) && v < MIN_BROWSER_BASELINE.chrome) reasons.push('ua:chrome<' + MIN_BROWSER_BASELINE.chrome);
    } else if (/Version\/(\d+(?:\.\d+)?).*Safari\//i.test(ua)) {
      m = ua.match(/Version\/(\d+(?:\.\d+)?)/i);
      v = parseVersionNumber(m && m[1]);
      browser = { name: 'safari', version: v };
      if (!isNaN(v) && v < MIN_BROWSER_BASELINE.safari) reasons.push('ua:safari<' + MIN_BROWSER_BASELINE.safari);
    }

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      var hasCssSupports = !!(window.CSS && typeof window.CSS.supports === 'function');
      if (!hasCssSupports) {
        reasons.push('feature:css-supports');
      } else {
        if (!window.CSS.supports('color', 'light-dark(#000, #fff)')) reasons.push('feature:light-dark');
        if (!window.CSS.supports('selector(&)')) reasons.push('feature:css-nesting');
        if (!window.CSS.supports('selector(:has(*))')) reasons.push('feature:has-selector');
        if (!window.CSS.supports('color', 'color-mix(in srgb, #000, #fff)')) reasons.push('feature:color-mix');
        if (!window.CSS.supports('container-type', 'inline-size')) reasons.push('feature:container-queries');
        if (!window.CSS.supports('height', '1dvh')) reasons.push('feature:dynamic-viewport');
      }

      if (!('noModule' in document.createElement('script'))) reasons.push('feature:es-modules');
      if (typeof Element === 'undefined' || typeof Element.prototype.replaceChildren !== 'function') {
        reasons.push('feature:replaceChildren');
      }
      if (
        typeof AbortSignal === 'undefined' ||
        typeof AbortSignal.timeout !== 'function' ||
        typeof AbortSignal.any !== 'function'
      ) {
        reasons.push('feature:abort-signal');
      }
      if (
        typeof IntersectionObserver !== 'function' ||
        typeof MutationObserver !== 'function' ||
        typeof ResizeObserver !== 'function'
      ) {
        reasons.push('feature:observers');
      }
    }

    return {
      isBelowBaseline: reasons.length > 0,
      reasons: reasons,
      browser: browser,
      minBaseline: MIN_BROWSER_BASELINE
    };
  }

  var browserCompatInfo = evaluateBrowserBaseline();

  window.getBrowserCompatibilityInfo = function () {
    return browserCompatInfo;
  };

  window.isForcedCompatibilityMode = function () {
    return browserCompatInfo.isBelowBaseline;
  };

  window.isCompatibilityMode = function () {
    return browserCompatInfo.isBelowBaseline || readStorage(COMPATIBILITY_MODE_KEY) === 'true';
  };

  window.toggleCompatibilityMode = function () {
    var checkbox = document.getElementById('compatibilityModeToggle');
    if (!checkbox) return;

    if (browserCompatInfo.isBelowBaseline) {
      checkbox.checked = true;
      checkbox.disabled = true;
      if (typeof window.showToast === 'function') {
        window.showToast('当前浏览器低于兼容基线，已强制开启兼容模式');
      }
      return;
    }

    var enabled = !!checkbox.checked;
    writeStorage(COMPATIBILITY_MODE_KEY, enabled ? 'true' : 'false');

    if (typeof window.showToast === 'function') {
      window.showToast(enabled ? '兼容模式：已启用，正在刷新...' : '兼容模式：已禁用，正在刷新...');
    }
    setTimeout(function () {
      location.reload();
    }, 600);
  };

  // 现代轨道资源清单（仅在正常模式下加载）
  var VIEWER_CSS = 'https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.15.2/viewer.min.css';
  var VIEWER_JS = 'https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.15.2/viewer.min.js';
  var MARKED_JS = 'https://cdnjs.cloudflare.com/ajax/libs/marked/18.1.0/lib/marked.umd.min.js';
  var HTML2CANVAS_JS = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  var JSYAML_JS = 'https://cdnjs.cloudflare.com/ajax/libs/js-yaml/4.1.1/js-yaml.min.js';

  var MODERN_ASSETS = {
    'index': {
      styles: ['/src/style.css', VIEWER_CSS],
      scripts: [VIEWER_JS, '/src/script/common.js', '/src/script/pages/index.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js']
    },
    'blog': {
      styles: ['/src/style.css', VIEWER_CSS],
      scripts: ['/src/script/common.js', '/src/script/pages/blog.js', '/src/script/components/comment.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', MARKED_JS, VIEWER_JS, HTML2CANVAS_JS]
    },
    'zelynn': {
      styles: ['/src/style.css', VIEWER_CSS],
      scripts: ['/src/script/common.js', '/src/script/pages/zelynn.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', VIEWER_JS]
    },
    'aboutme': {
      styles: ['/src/style.css', VIEWER_CSS],
      scripts: ['/src/script/common.js', '/src/script/pages/aboutme.js', '/src/script/components/comment.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', MARKED_JS, VIEWER_JS]
    },
    'moments': {
      styles: ['/src/style.css', VIEWER_CSS],
      scripts: ['/src/script/common.js', '/src/script/pages/moments.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', MARKED_JS, VIEWER_JS]
    },
    'friendlink': {
      styles: ['/src/style.css'],
      scripts: ['/src/script/common.js', '/src/script/pages/friendlink.js', '/src/script/components/comment.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', JSYAML_JS]
    },
    'playlist': {
      styles: ['/src/style.css'],
      scripts: ['/src/script/common.js', '/src/script/pages/playlist.js', '/src/script/components/comment.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js']
    },
    'agreement': {
      styles: ['/src/style.css'],
      scripts: ['/src/script/common.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js']
    },
    '404': {
      styles: ['/src/style.css'],
      scripts: ['/src/script/common.js', '/src/script/components/CRCMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js']
    }
  };

  window.getModernPageAssets = function (pageName) {
    return MODERN_ASSETS[pageName] || MODERN_ASSETS['index'];
  };

  function getCurrentPageName() {
    var scriptEl = document.currentScript;
    if (!scriptEl) {
      var scripts = document.getElementsByTagName('script');
      if (scripts && scripts.length > 0) {
        scriptEl = scripts[scripts.length - 1];
      }
    }
    var page = scriptEl ? scriptEl.getAttribute('data-page') : '';
    return page && MODERN_ASSETS[page] ? page : 'index';
  }

  var pageName = getCurrentPageName();
  var useCompat = window.isCompatibilityMode();

  if (useCompat) {
    // HTML5 与自定义标签垫片（确保 IE 6 / IE 7 / IE 8 能正确解析并应用 CSS）
    var shivTags = ['main', 'header', 'section', 'article', 'footer', 'nav', 'aside', 'figure', 'figcaption', 'navigate-bar', 'site-footer', 'global-modal'];
    var sIdx;
    for (sIdx = 0; sIdx < shivTags.length; sIdx++) {
      try {
        document.createElement(shivTags[sIdx]);
      } catch (eShiv) {}
    }

    var rootEl = document.documentElement;
    if (rootEl) {
      var cls = rootEl.className ? rootEl.className + ' ' : '';
      cls += 'compat-mode';
      if (browserCompatInfo.isBelowBaseline) {
        cls += ' compat-forced';
      }
      rootEl.className = cls;
    }
    document.write('<link rel="stylesheet" href="/src/compat.css">');
    document.write('<script src="/src/script/compat-runtime.js" defer="defer"><\/script>');
  } else {
    var assets = MODERN_ASSETS[pageName];
    var i;
    for (i = 0; i < assets.styles.length; i++) {
      document.write('<link rel="stylesheet" href="' + assets.styles[i] + '">');
    }
    for (i = 0; i < assets.scripts.length; i++) {
      document.write('<script src="' + assets.scripts[i] + '" defer="defer"><\/script>');
    }
  }
})();
