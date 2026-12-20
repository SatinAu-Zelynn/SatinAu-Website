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
  if (typeof window.console === 'undefined') {
    window.console = {
      log: function () {},
      warn: function () {},
      error: function () {},
      info: function () {}
    };
  }

  var SITE_MODE_KEY = 'setting_site_mode';
  var PERF_TIER_KEY = 'setting_perf_tier';
  var LEGACY_COMPAT_KEY = 'setting_compatibility_mode_enabled';
  var LEGACY_PERF_KEY = 'setting_performance_mode_enabled';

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

  // 迁移旧版性能模式与兼容模式设置
  (function migrateLegacyFlags() {
    var oldCompat = readStorage(LEGACY_COMPAT_KEY);
    var oldPerf = readStorage(LEGACY_PERF_KEY);
    if (readStorage(SITE_MODE_KEY) === null) {
      if (oldCompat === 'true') {
        writeStorage(SITE_MODE_KEY, 'compat');
      } else if (oldPerf === 'true') {
        writeStorage(SITE_MODE_KEY, 'performance');
        if (readStorage(PERF_TIER_KEY) === null) {
          writeStorage(PERF_TIER_KEY, 'visual');
        }
      }
    }
    if (oldCompat !== null) removeStorage(LEGACY_COMPAT_KEY);
    if (oldPerf !== null) removeStorage(LEGACY_PERF_KEY);
  })();

  // 高基线（完整模式，先进现代浏览器）
  var FULL_BASELINE = {
    chrome: 124,
    edge: 124,
    firefox: 124,
    safari: 17.5,
    ios: 17.5,
    opera: 110,
    samsung: 26
  };

  // 中基线（性能模式·效率档，旧版本内核浏览器）
  var PERF_BASELINE = {
    chrome: 80,
    edge: 80,
    firefox: 74,
    safari: 13.1,
    ios: 13.1,
    opera: 67,
    samsung: 13
  };

  function parseVersionNumber(raw) {
    if (!raw) return NaN;
    var parts = String(raw).split(/[._]/);
    var major = parseInt(parts[0], 10);
    var minor = parts.length > 1 ? parseInt(parts[1], 10) : 0;
    if (isNaN(major)) return NaN;
    return major + (isNaN(minor) ? 0 : minor / 10);
  }

  function detectBrowserUA(uaInput) {
    var ua = typeof uaInput === 'string'
      ? uaInput
      : (typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '');
    var browser = { name: 'unknown', version: NaN };
    var m;

    if (/MSIE |Trident\//i.test(ua)) {
      browser = { name: 'ie', version: 11 };
    } else if (/Edge\/\d+/i.test(ua)) {
      m = ua.match(/Edge\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'edge-legacy', version: parseVersionNumber(m && m[1]) };
    } else if (/EdgA?\/\d+/i.test(ua)) {
      m = ua.match(/EdgA?\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'edge', version: parseVersionNumber(m && m[1]) };
    } else if (/OPR\/\d+/i.test(ua)) {
      m = ua.match(/OPR\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'opera', version: parseVersionNumber(m && m[1]) };
    } else if (/SamsungBrowser\/\d+/i.test(ua)) {
      var mChromeSam = ua.match(/Chrome\/(\d+(?:\.\d+)?)/i);
      if (mChromeSam) {
        browser = { name: 'chrome', version: parseVersionNumber(mChromeSam[1]) };
      } else {
        m = ua.match(/SamsungBrowser\/(\d+(?:\.\d+)?)/i);
        browser = { name: 'samsung', version: parseVersionNumber(m && m[1]) };
      }
    } else if (/Firefox\/\d+/i.test(ua)) {
      m = ua.match(/Firefox\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'firefox', version: parseVersionNumber(m && m[1]) };
    } else if (/(iPhone|iPad|iPod).*OS (\d+[._]\d+)/i.test(ua)) {
      var mOs = ua.match(/OS (\d+[._]\d+)/i);
      var mVer = ua.match(/Version\/(\d+(?:\.\d+)?)/i);
      var osVer = parseVersionNumber(mOs && mOs[1]);
      var safVer = parseVersionNumber(mVer && mVer[1]);
      browser = { name: 'ios-safari', version: !isNaN(safVer) ? safVer : osVer };
    } else if (/Chrome\/\d+/i.test(ua)) {
      m = ua.match(/Chrome\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'chrome', version: parseVersionNumber(m && m[1]) };
    } else if (/Version\/(\d+(?:\.\d+)?).*Safari\//i.test(ua)) {
      m = ua.match(/Version\/(\d+(?:\.\d+)?)/i);
      browser = { name: 'safari', version: parseVersionNumber(m && m[1]) };
    }
    return browser;
  }

  function checkUaAgainstBaseline(browser, baseline) {
    if (browser.name === 'ie') return 'ua:ie';
    if (browser.name === 'edge-legacy') return 'ua:edge-legacy';
    var keyMap = {
      'edge': 'edge',
      'opera': 'opera',
      'samsung': 'samsung',
      'firefox': 'firefox',
      'ios-safari': 'ios',
      'chrome': 'chrome',
      'safari': 'safari'
    };
    var floorKey = keyMap[browser.name];
    if (floorKey && !isNaN(browser.version) && browser.version < baseline[floorKey]) {
      return 'ua:' + browser.name + '<' + baseline[floorKey];
    }
    return null;
  }

  function supportsEs2020Syntax() {
    try {
      var fn = new Function('var a={};return a' + '?.b ' + '?? 1;');
      return fn() === 1;
    } catch (e) {
      return false;
    }
  }

  function evaluateBrowserBaselines(uaInput) {
    var browser = detectBrowserUA(uaInput);
    var highReasons = [];
    var midReasons = [];

    var highUaFail = checkUaAgainstBaseline(browser, FULL_BASELINE);
    if (highUaFail) highReasons.push(highUaFail);

    var midUaFail = checkUaAgainstBaseline(browser, PERF_BASELINE);
    if (midUaFail) midReasons.push(midUaFail);

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      var hasCssSupports = !!(window.CSS && typeof window.CSS.supports === 'function');
      if (!hasCssSupports) {
        highReasons.push('feature:css-supports');
        midReasons.push('feature:css-supports');
      } else {
        // 中基线 CSS 特性
        if (!window.CSS.supports('color', 'var(--c)')) midReasons.push('feature:css-vars');
        if (!window.CSS.supports('display', 'flex')) midReasons.push('feature:flexbox');
        if (!window.CSS.supports('display', 'grid')) midReasons.push('feature:css-grid');

        // 高基线 CSS 特性
        if (!window.CSS.supports('color', 'light-dark(#000, #fff)')) highReasons.push('feature:light-dark');
        if (!window.CSS.supports('selector(&)')) highReasons.push('feature:css-nesting');
        if (!window.CSS.supports('selector(:has(*))')) highReasons.push('feature:has-selector');
        if (!window.CSS.supports('color', 'color-mix(in srgb, #000, #fff)')) highReasons.push('feature:color-mix');
        if (!window.CSS.supports('container-type', 'inline-size')) highReasons.push('feature:container-queries');
        if (!window.CSS.supports('height', '1dvh')) highReasons.push('feature:dynamic-viewport');
      }

      if (!('noModule' in document.createElement('script'))) {
        highReasons.push('feature:es-modules');
        midReasons.push('feature:es-modules');
      }
      if (!('customElements' in window)) midReasons.push('feature:customElements');
      if (typeof fetch !== 'function') midReasons.push('feature:fetch');
      if (typeof Promise !== 'function') midReasons.push('feature:promise');
      if (!supportsEs2020Syntax()) midReasons.push('feature:es2020-syntax');

      if (typeof Element === 'undefined' || typeof Element.prototype.replaceChildren !== 'function') {
        highReasons.push('feature:replaceChildren');
      }
      if (
        typeof AbortSignal === 'undefined' ||
        typeof AbortSignal.timeout !== 'function' ||
        typeof AbortSignal.any !== 'function'
      ) {
        highReasons.push('feature:abort-signal');
      }
      if (
        typeof IntersectionObserver !== 'function' ||
        typeof MutationObserver !== 'function' ||
        typeof ResizeObserver !== 'function'
      ) {
        highReasons.push('feature:observers');
      }
    }

    var isBelowMid = midReasons.length > 0;
    var isBelowFull = isBelowMid || highReasons.length > 0;
    var tier = isBelowMid ? 'compat' : (isBelowFull ? 'performance' : 'full');

    return {
      tier: tier,
      isBelowFullBaseline: isBelowFull,
      isBelowMidBaseline: isBelowMid,
      isBelowBaseline: isBelowMid,
      highReasons: highReasons,
      midReasons: midReasons,
      browser: browser,
      baselines: {
        full: FULL_BASELINE,
        performance: PERF_BASELINE
      }
    };
  }

  var browserCompatInfo = evaluateBrowserBaselines();

  function resolveEffectiveMode() {
    var savedMode = readStorage(SITE_MODE_KEY);
    var savedTier = readStorage(PERF_TIER_KEY);

    if (browserCompatInfo.tier === 'compat') {
      return { mode: 'compat', perfTier: 'efficiency', forced: true };
    }

    if (browserCompatInfo.tier === 'performance') {
      if (savedMode === 'compat') {
        return { mode: 'compat', perfTier: 'efficiency', forced: false };
      }
      return { mode: 'performance', perfTier: 'efficiency', forced: true };
    }

    if (savedMode === 'compat') {
      return { mode: 'compat', perfTier: 'efficiency', forced: false };
    }
    if (savedMode === 'performance') {
      return {
        mode: 'performance',
        perfTier: savedTier === 'efficiency' ? 'efficiency' : 'visual',
        forced: false
      };
    }
    return { mode: 'full', perfTier: 'visual', forced: false };
  }

  var effectiveState = resolveEffectiveMode();

  window.getBrowserCompatibilityInfo = function () {
    return browserCompatInfo;
  };

  window.getSiteMode = function () {
    return effectiveState.mode;
  };

  window.getPerformanceTier = function () {
    return effectiveState.perfTier;
  };

  window.isForcedCompatibilityMode = function () {
    return browserCompatInfo.tier === 'compat';
  };

  window.isCompatibilityMode = function () {
    return effectiveState.mode === 'compat';
  };

  window.setSiteMode = function (mode, perfTier) {
    var targetMode = (mode === 'full' || mode === 'performance' || mode === 'compat') ? mode : 'full';
    var targetTier = perfTier === 'efficiency' ? 'efficiency' : (readStorage(PERF_TIER_KEY) === 'efficiency' ? 'efficiency' : 'visual');

    if (targetMode === effectiveState.mode && (targetMode !== 'performance' || targetTier === effectiveState.perfTier)) {
      return false;
    }

    if (browserCompatInfo.tier === 'compat' && targetMode !== 'compat') {
      if (typeof window.showToast === 'function') {
        window.showToast('当前浏览器不受支持，已强制启用兼容模式');
      }
      return false;
    }

    if (browserCompatInfo.tier === 'performance') {
      if (targetMode === 'full') {
        if (typeof window.showToast === 'function') {
          window.showToast('当前浏览器内核版本较低，不支持完整模式');
        }
        return false;
      }
      if (targetMode === 'performance') {
        targetTier = 'efficiency';
      }
    }

    writeStorage(SITE_MODE_KEY, targetMode);
    if (targetMode === 'performance') {
      writeStorage(PERF_TIER_KEY, targetTier);
    }

    var labelMap = {
      'full': '完整模式',
      'performance': targetTier === 'efficiency' ? '性能模式（效率档）' : '性能模式（视觉档）',
      'compat': '兼容模式'
    };
    if (typeof window.showToast === 'function') {
      window.showToast('已切换为：' + labelMap[targetMode] + '，正在刷新...');
    }
    setTimeout(function () {
      location.reload();
    }, 600);
    return true;
  };

  window.setPerformanceTier = function (tier) {
    var targetTier = tier === 'efficiency' ? 'efficiency' : 'visual';
    if (effectiveState.mode === 'performance' && targetTier === effectiveState.perfTier) {
      return false;
    }
    if (browserCompatInfo.tier === 'compat') {
      if (typeof window.showToast === 'function') {
        window.showToast('当前浏览器仅支持兼容模式');
      }
      return false;
    }
    if (browserCompatInfo.tier === 'performance' && targetTier === 'visual') {
      if (typeof window.showToast === 'function') {
        window.showToast('当前浏览器内核版本较低，仅支持效率档');
      }
      return false;
    }
    writeStorage(SITE_MODE_KEY, 'performance');
    writeStorage(PERF_TIER_KEY, targetTier);

    if (typeof window.showToast === 'function') {
      window.showToast('性能档位已切换为：' + (targetTier === 'efficiency' ? '效率档' : '视觉档') + '，正在刷新...');
    }
    setTimeout(function () {
      location.reload();
    }, 600);
    return true;
  };

  // 现代轨道资源清单（完整模式与性能模式共用，兼容模式不加载）
  var VIEWER_CSS = 'https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.15.2/viewer.min.css';
  var VIEWER_JS = 'https://cdnjs.cloudflare.com/ajax/libs/viewerjs/1.15.2/viewer.min.js';
  var MARKED_JS = 'https://cdnjs.cloudflare.com/ajax/libs/marked/18.1.0/lib/marked.umd.min.js';
  var HTML2CANVAS_JS = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
  var JSYAML_JS = 'https://cdnjs.cloudflare.com/ajax/libs/js-yaml/4.1.1/js-yaml.min.js';

  var SHARED_CSS = [
    '/src/components/css/tokens.css',
    '/src/components/css/background.css',
    '/src/components/css/card.css',
    '/src/components/css/toast.css',
    '/src/components/css/modal.css',
    '/src/components/css/switch.css',
    '/src/components/css/theme-selector.css',
    '/src/components/css/button.css',
    '/src/components/css/segmented.css',
    '/src/components/css/select.css'
  ];
  var SHARED_JS = [
    '/src/components/js/fonts-loader.js',
    '/src/components/js/toast.js',
    '/src/components/js/segmented.js',
    '/src/components/js/select.js'
  ];

  var MODERN_ASSETS = {
    'index': {
      styles: SHARED_CSS.concat(['/src/style.css', VIEWER_CSS]),
      scripts: [VIEWER_JS].concat(SHARED_JS, ['/src/script/common.js', '/src/script/pages/index.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js'])
    },
    'blog': {
      styles: SHARED_CSS.concat(['/src/style.css', VIEWER_CSS]),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/pages/blog.js', '/src/script/components/comment.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', MARKED_JS, VIEWER_JS, HTML2CANVAS_JS])
    },
    'zelynn': {
      styles: SHARED_CSS.concat(['/src/style.css', VIEWER_CSS]),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/pages/zelynn.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', VIEWER_JS])
    },
    'aboutme': {
      styles: SHARED_CSS.concat(['/src/style.css', VIEWER_CSS]),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/pages/aboutme.js', '/src/script/components/comment.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', MARKED_JS, VIEWER_JS])
    },
    'moments': {
      styles: SHARED_CSS.concat(['/src/style.css', VIEWER_CSS]),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/pages/moments.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', MARKED_JS, VIEWER_JS])
    },
    'friendlink': {
      styles: SHARED_CSS.concat(['/src/style.css']),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/pages/friendlink.js', '/src/script/components/comment.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js', JSYAML_JS])
    },
    'playlist': {
      styles: SHARED_CSS.concat(['/src/style.css']),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/pages/playlist.js', '/src/script/components/comment.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js'])
    },
    '404': {
      styles: SHARED_CSS.concat(['/src/style.css']),
      scripts: SHARED_JS.concat(['/src/script/common.js', '/src/script/components/GlobalMenu.js', '/src/script/components/GlobalModal.js', '/src/script/components/footer.js', '/src/script/components/navigate.js'])
    }
  };

  window.getModernPageAssets = function (pageName) {
    var base = MODERN_ASSETS[pageName] || MODERN_ASSETS['index'];
    if (effectiveState.mode !== 'performance') return base;
    var extraCss = effectiveState.perfTier === 'efficiency' ? '/src/perf-efficiency.css' : '/src/perf-visual.css';
    return {
      styles: base.styles.concat([extraCss]),
      scripts: base.scripts.slice()
    };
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
  var rootEl = document.documentElement;
  var i;

  if (effectiveState.mode === 'compat') {
    window.onerror = function () { return true; };
    var shivTags = ['main', 'header', 'section', 'article', 'footer', 'nav', 'aside', 'figure', 'figcaption', 'navigate-bar', 'site-footer', 'global-modal'];
    for (i = 0; i < shivTags.length; i++) {
      try {
        document.createElement(shivTags[i]);
      } catch (eShiv) {}
    }
    if (rootEl) {
      var cCls = rootEl.className ? rootEl.className + ' ' : '';
      cCls += 'compat-mode';
      if (browserCompatInfo.tier === 'compat') cCls += ' compat-forced';
      rootEl.className = cCls;
    }
    document.write('<link rel="stylesheet" href="/src/compat.css">');
    document.write('<script type="text/javascript" src="/src/script/compat-runtime.js"><\/script>');
    return;
  }

  var assets = MODERN_ASSETS[pageName];
  if (effectiveState.mode === 'performance') {
    if (rootEl) {
      var pCls = rootEl.className ? rootEl.className + ' ' : '';
      pCls += 'perf-mode perf-' + effectiveState.perfTier + ' disable-animation';
      if (browserCompatInfo.tier === 'performance') pCls += ' perf-forced';
      rootEl.className = pCls;
    }
  }

  for (i = 0; i < assets.styles.length; i++) {
    document.write('<link rel="stylesheet" href="' + assets.styles[i] + '">');
  }
  if (effectiveState.mode === 'performance') {
    if (effectiveState.perfTier === 'efficiency') {
      document.write('<link rel="stylesheet" href="/src/perf-efficiency.css">');
      document.write('<script src="/src/script/perf-efficiency.js" defer="defer"><\/script>');
    } else {
      document.write('<link rel="stylesheet" href="/src/perf-visual.css">');
    }
  }
  for (i = 0; i < assets.scripts.length; i++) {
    document.write('<script src="' + assets.scripts[i] + '" defer="defer"><\/script>');
  }
})();
