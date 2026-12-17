/*
  Copyright 2025 缎金SatinAu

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

/* ========== 公用逻辑 ========== */

/* ========== CDN 线路切换与自动测速优选逻辑 ========== */
const CDN_KEY = 'setting_cdn_source';
const CDN_AUTO_PICKED_KEY = 'setting_cdn_auto_picked';

// 全局存储测速延迟结果 (ms)
window.cdnLatencies = {
  cf: null,
  eo: null
};

// 获取当前有效 CDN 域名
window.getCdnBaseUrl = function() {
  const source = localStorage.getItem(CDN_KEY) || 'auto';
  if (source === 'eo') {
    return 'https://cdn-eo.satinau.cn';
  }
  if (source === 'cf') {
    return 'https://cdn-cf.satinau.cn';
  }
  // 自动模式：使用上次测速出的更优线路（默认 cf）
  const picked = localStorage.getItem(CDN_AUTO_PICKED_KEY) || 'cf';
  return picked === 'eo' ? 'https://cdn-eo.satinau.cn' : 'https://cdn-cf.satinau.cn';
};

// 获取备用 CDN 域名
window.getCdnFallbackUrl = function() {
  const current = window.getCdnBaseUrl();
  return current === 'https://cdn-eo.satinau.cn'
    ? 'https://cdn-cf.satinau.cn'
    : 'https://cdn-eo.satinau.cn';
};

// 将任意 CDN 资源路径或硬编码 CDN 链接转换为基于当前有效线路的完整 URL
window.getCdnUrl = function(pathOrUrl) {
  if (!pathOrUrl) return '';
  const baseUrl = window.getCdnBaseUrl();
  const cdnRegex = /^https?:\/\/(cdn-cf|cdn-eo|cdn|blog)\.satinau\.cn/i;
  if (cdnRegex.test(pathOrUrl)) {
    return pathOrUrl.replace(cdnRegex, baseUrl);
  }
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('data:') || pathOrUrl.startsWith('blob:')) {
    return pathOrUrl;
  }
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${baseUrl}${cleanPath}`;
};

// 核心 CDN 接口请求方法：优先使用当前线路，若网络异常、超时或响应错误自动回退到备用线路
window.fetchCdn = async function(pathOrUrl, options = {}) {
  const currentBase = window.getCdnBaseUrl();
  const fallbackBase = window.getCdnFallbackUrl();

  let relativePath = pathOrUrl || '';
  const cdnRegex = /^https?:\/\/(cdn-cf|cdn-eo|cdn|blog)\.satinau\.cn/i;
  if (cdnRegex.test(relativePath)) {
    relativePath = relativePath.replace(cdnRegex, '');
  }

  // 若传入的是完全外部的其他 URL，直接调用标准 fetch
  if (/^https?:\/\//i.test(relativePath)) {
    return fetch(relativePath, options);
  }

  if (!relativePath.startsWith('/')) {
    relativePath = `/${relativePath}`;
  }

  const primaryUrl = `${currentBase}${relativePath}`;
  const fallbackUrl = `${fallbackBase}${relativePath}`;

  try {
    const res = await fetch(primaryUrl, options);
    if (!res.ok && res.status !== 304) {
      console.warn(`[CDN] 主线路响应异常 (${res.status}): ${primaryUrl}，正在尝试备用线路: ${fallbackUrl}`);
      const fallbackRes = await fetch(fallbackUrl, options);
      if (fallbackRes.ok || fallbackRes.status === 304) {
        if (localStorage.getItem(CDN_KEY) === 'auto' || !localStorage.getItem(CDN_KEY)) {
          const fallbackSource = fallbackBase.includes('cdn-eo') ? 'eo' : 'cf';
          localStorage.setItem(CDN_AUTO_PICKED_KEY, fallbackSource);
        }
        return fallbackRes;
      }
      return res;
    }
    return res;
  } catch (err) {
    console.warn(`[CDN] 主线路请求失败: ${primaryUrl} (${err.message})，正在尝试备用线路: ${fallbackUrl}`);
    try {
      const fallbackRes = await fetch(fallbackUrl, options);
      if (localStorage.getItem(CDN_KEY) === 'auto' || !localStorage.getItem(CDN_KEY)) {
        const fallbackSource = fallbackBase.includes('cdn-eo') ? 'eo' : 'cf';
        localStorage.setItem(CDN_AUTO_PICKED_KEY, fallbackSource);
      }
      return fallbackRes;
    } catch (fallbackErr) {
      console.error(`[CDN] 主备两条线路均请求失败: ${relativePath}`, fallbackErr);
      throw err;
    }
  }
};

// 全局捕获 CDN 图片加载错误并自动回退备用线路
window.addEventListener('error', function(e) {
  const target = e.target;
  if (target && target.tagName === 'IMG') {
    const src = target.src || '';
    const cdnRegex = /^https?:\/\/(cdn-cf|cdn-eo|cdn|blog)\.satinau\.cn/i;
    if (cdnRegex.test(src) && !target.__cdn_retried) {
      target.__cdn_retried = true;
      const fallbackBase = window.getCdnFallbackUrl();
      target.src = src.replace(cdnRegex, fallbackBase);
    }
  }
}, true);

// 统一在 window.load 完成后利用空闲时间执行非首屏任务
window.runAfterPageLoad = function(task, delayMs = 0) {
  if (typeof task !== 'function') return;
  const schedule = () => {
    const run = () => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => task(), { timeout: 2000 });
      } else {
        setTimeout(task, 0);
      }
    };
    if (delayMs > 0) setTimeout(run, delayMs);
    else run();
  };
  if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }
};

// 非阻塞异步加载字体样式表
(function initAsyncFonts() {
  function appendAsyncStylesheet(href, id) {
    if (!href || (id && document.getElementById(id))) return;
    const link = document.createElement('link');
    if (id) link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    link.media = 'print';
    link.onload = () => { link.media = 'all'; };
    (document.head || document.documentElement).appendChild(link);
  }

  const loadDomesticFonts = () => {
    appendAsyncStylesheet(window.getCdnUrl('/fonts/cf.css'), 'font-cf-css');
    appendAsyncStylesheet(
      'https://font.sec.miui.com/font/css?family=MiSans:200,300,400,450,500,600,650,700:Chinese_Simplify,Latin&display=swap',
      'font-misans-css'
    );
  };

  const loadGoogleFonts = () => {
    appendAsyncStylesheet(
      'https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght,ROND@6..144,1..1000,0..100&display=swap',
      'font-gs-flex-css'
    );
    appendAsyncStylesheet(
      'https://fonts.googleapis.com/css2?family=Google+Sans+Code:ital,wght@0,300..800;1,300..800&display=swap',
      'font-gs-code-css'
    );
    appendAsyncStylesheet(
      'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@200..900&display=swap',
      'font-noto-serif-css'
    );
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadDomesticFonts, { once: true });
  } else {
    loadDomesticFonts();
  }
  window.runAfterPageLoad(loadGoogleFonts, 200);
})();

// 带超时的 fetch 封装，防止 WebView 下不可达线路长期挂起
async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal;
  return await fetch(url, { ...options, signal });
}

// 单源延迟探测
async function testCdnPing(baseUrl) {
  const testUrl = `${baseUrl}/data/notice.json?_t=${Date.now()}`;
  const start = performance.now();
  try {
    const res = await fetchWithTimeout(testUrl, { method: 'HEAD', cache: 'no-cache', mode: 'cors' }, 4000);
    if (!res.ok && res.status !== 304) throw new Error('status error');
    return Math.round(performance.now() - start);
  } catch (e) {
    try {
      const resFallback = await fetchWithTimeout(testUrl, { method: 'GET', cache: 'no-cache', mode: 'cors' }, 4000);
      if (!resFallback.ok && resFallback.status !== 304) throw new Error('status error');
      return Math.round(performance.now() - start);
    } catch (err) {
      return -1;
    }
  }
}

// 自动检测两个线路延迟并在自动模式下挑选最优解
window.detectCdnLatencies = async function() {
  const [cfPing, eoPing] = await Promise.all([
    testCdnPing('https://cdn-cf.satinau.cn'),
    testCdnPing('https://cdn-eo.satinau.cn')
  ]);

  window.cdnLatencies.cf = cfPing;
  window.cdnLatencies.eo = eoPing;

  // 派发测速完成事件，便于弹窗实时刷新数值
  window.dispatchEvent(new CustomEvent('cdn-ping-updated', { detail: window.cdnLatencies }));

  // 计算优选线路
  let best = 'cf';
  if (cfPing > 0 && eoPing > 0) {
    best = eoPing < cfPing ? 'eo' : 'cf';
  } else if (eoPing > 0) {
    best = 'eo';
  }

  // 记录优选线路，在下次刷新、切页或下次进入时生效
  localStorage.setItem(CDN_AUTO_PICKED_KEY, best);
};

// 延迟至首屏 load 之后执行 CDN 测速
window.runAfterPageLoad(() => {
  window.detectCdnLatencies();
}, 400);

/* ========== 全局 Cookie 权限与 TermsFeed 管理 ========== */
window.initGlobalCookieConsent = function() {
  if (typeof window === 'undefined') return;
  if (window.cookieconsent && window.cookieconsent.cookieConsentObject) return;
  if (document.querySelector('script[src*="CookieConsent.js"]')) return;
  const script = document.createElement('script');
  script.src = '/src/script/components/CookieConsent.js';
  script.defer = true;
  (document.head || document.documentElement).appendChild(script);
};

// 延迟至首屏 load 之后加载 CookieConsent.js
window.runAfterPageLoad(window.initGlobalCookieConsent, 300);

/* ========== Live2D 设置逻辑 ========== */
const LIVE2D_KEY = 'setting_live2d_enabled';
const LIVE2D_POS_KEY = 'setting_live2d_position';
const LIVE2D_SIZE_KEY = 'setting_live2d_size';

function isLive2DEnabled() {
  const setting = localStorage.getItem(LIVE2D_KEY);
  return setting === null ? true : setting === 'true'; // 默认开启
}

function getLive2DPosition() {
  const pos = localStorage.getItem(LIVE2D_POS_KEY);
  return pos === 'right' ? 'right' : 'left'; // 默认左下
}

function getLive2DSizeSetting() {
  const size = localStorage.getItem(LIVE2D_SIZE_KEY);
  return (size === 'small' || size === 'large') ? size : 'medium'; // 默认中
}

function getLive2DSizeInPixels(sizeSetting) {
  const sizeMap = {
    small: 240,
    medium: 300,
    large: 360
  };
  return sizeMap[sizeSetting] || 300;
}

window.isLive2DEnabled = isLive2DEnabled;
window.getLive2DPosition = getLive2DPosition;
window.getLive2DSizeSetting = getLive2DSizeSetting;
window.getLive2DSizeInPixels = getLive2DSizeInPixels;

window.applyLive2DPosition = function(pos) {
  const wrapper = document.getElementById('live2d-wrapper');
  if (!wrapper) return;
  if (pos === 'right') {
    wrapper.classList.remove('pos-left');
    wrapper.classList.add('pos-right');
  } else {
    wrapper.classList.remove('pos-right');
    wrapper.classList.add('pos-left');
  }
};

window.applyLive2DSize = function(sizeSetting) {
  const targetSize = getLive2DSizeInPixels(sizeSetting);
  const wrapper = document.getElementById('live2d-wrapper');
  if (wrapper) {
    wrapper.style.width = `${targetSize}px`;
    wrapper.style.height = `${targetSize}px`;
  }
  if (typeof window.__live2dResizeLayout === 'function') {
    window.__live2dResizeLayout(targetSize);
  }
};

window.setLive2DPosition = function(pos) {
  const validPos = pos === 'right' ? 'right' : 'left';
  localStorage.setItem(LIVE2D_POS_KEY, validPos);
  window.applyLive2DPosition(validPos);
};

window.setLive2DSize = function(size) {
  const validSize = (size === 'small' || size === 'large') ? size : 'medium';
  localStorage.setItem(LIVE2D_SIZE_KEY, validSize);
  window.applyLive2DSize(validSize);
};

window.toggleLive2D = function() {
  const checkbox = document.getElementById('live2dToggle');
  if (!checkbox) return;
  const enabled = checkbox.checked;
  localStorage.setItem(LIVE2D_KEY, enabled);

  // 联动更新设置面板中子项的显示状态
  const subSettings = document.getElementById('live2dSubSettings');
  if (subSettings) {
    subSettings.classList.toggle('is-open', enabled);
    subSettings.inert = !enabled;
    if (enabled && typeof initSegmentedControls === 'function') {
      requestAnimationFrame(() => initSegmentedControls());
    }
  }

  if (enabled) {
    if (typeof window.startLive2D === 'function') {
      window.startLive2D();
    }
    showToast("Live2D：已启用");
  } else {
    if (typeof window.destroyLive2D === 'function') {
      window.destroyLive2D();
    }
    showToast("Live2D：已禁用");
  }
};


/* 通用工具函数 */
function toggleModal(id, show = true) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle("show", show);
}

/* Toast 队列与动画调度逻辑 */
let toastQueue = [];
let isToastShowing = false;
let isToastDismissing = false;
let toastTimers = [];

function clearToastTimers() {
  toastTimers.forEach(t => clearTimeout(t));
  toastTimers = [];
}

function processToastQueue() {
  if (toastQueue.length === 0) {
    isToastShowing = false;
    isToastDismissing = false;
    return;
  }

  const tip = document.getElementById("toast");
  if (!tip) {
    toastQueue = [];
    isToastShowing = false;
    isToastDismissing = false;
    return;
  }

  isToastShowing = true;
  isToastDismissing = false;
  const msg = toastQueue.shift();

  tip.textContent = msg;
  tip.classList.remove("done");
  void tip.offsetWidth; // 触发回流重绘，确保重新播放进场动画
  tip.classList.add("show");

  toastTimers.push(setTimeout(() => {
    tip.classList.add("done");
  }, 250));

  toastTimers.push(setTimeout(() => {
    dismissCurrentToast();
  }, 1800));
}

function dismissCurrentToast() {
  if (isToastDismissing) return;
  isToastDismissing = true;
  clearToastTimers();

  const tip = document.getElementById("toast");
  if (!tip) {
    processToastQueue();
    return;
  }

  tip.classList.remove("show", "done");

  // 等待出场过渡动画（对应 CSS 的 0.4s 过渡）结束后播放下一条
  toastTimers.push(setTimeout(() => {
    processToastQueue();
  }, 350));
}

function showToast(msg) {
  toastQueue.push(msg);
  if (!isToastShowing) {
    processToastQueue();
  } else {
    // 当前已有 Toast 在显示时，立即触发当前 Toast 退场并衔接下一条
    dismissCurrentToast();
  }
}

/* ========== 页面加载遮罩与转场门控控制器 ========== */
function ensureLoadingOverlay() {
  let loader = document.getElementById("loadingOverlay");
  if (!loader) {
    loader = document.createElement("div");
    loader.id = "loadingOverlay";
    loader.className = "loading-overlay";
    loader.innerHTML = '<div class="spinner"></div>';
    document.body.appendChild(loader);
  }
  return loader;
}

const PageTransitionGate = (function createPageTransitionGate() {
  let pageReadyForEntrance = false;
  let overlayObserver = null;
  let observedLoader = null;
  let hideTimer = null;
  let hideTransitionHandler = null;
  let overlaySeq = 0;
  let wasShown = false;
  const entranceListeners = new Set();

  function isMotionDisabled() {
    return (
      document.documentElement.classList.contains('disable-animation') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    );
  }

  function clearHideListeners() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (hideTransitionHandler && observedLoader) {
      observedLoader.removeEventListener('transitionend', hideTransitionHandler);
      hideTransitionHandler = null;
    }
  }

  function markLoadingActive() {
    clearHideListeners();
    window.__pageClaimedLoading = true;
    pageReadyForEntrance = false;
    if (document.body && !isMotionDisabled()) {
      document.body.classList.add('is-page-loading');
    }
  }

  function releasePageEntrance() {
    clearHideListeners();
    if (document.body && document.body.classList.contains('is-page-exiting')) {
      return;
    }
    if (document.body) {
      document.body.classList.remove('is-page-loading');
    }
    if (pageReadyForEntrance) return;
    pageReadyForEntrance = true;
    entranceListeners.forEach(fn => {
      try { fn(); } catch (e) {}
    });
  }

  function waitForOverlayFadeOut(loader, seq) {
    return new Promise((resolve) => {
      clearHideListeners();
      if (!loader || isMotionDisabled()) {
        if (seq === undefined || seq === overlaySeq) {
          releasePageEntrance();
        }
        resolve();
        return;
      }

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearHideListeners();
        if ((seq === undefined || seq === overlaySeq) && !loader.classList.contains('show')) {
          releasePageEntrance();
        }
        resolve();
      };

      hideTransitionHandler = (e) => {
        if (e.target === loader && e.propertyName === 'opacity') {
          done();
        }
      };
      loader.addEventListener('transitionend', hideTransitionHandler);
      hideTimer = setTimeout(done, 380);
    });
  }

  function observeLoadingOverlay() {
    const loader = document.getElementById('loadingOverlay');
    if (!loader) return null;
    if (observedLoader === loader && overlayObserver) {
      return loader;
    }
    if (overlayObserver) {
      overlayObserver.disconnect();
    }
    observedLoader = loader;

    wasShown = loader.classList.contains('show');
    if (wasShown) {
      markLoadingActive();
    }

    overlayObserver = new MutationObserver(() => {
      const isShown = loader.classList.contains('show');
      if (isShown && !wasShown) {
        wasShown = true;
        overlaySeq += 1;
        markLoadingActive();
      } else if (!isShown && wasShown) {
        wasShown = false;
        const mySeq = ++overlaySeq;
        waitForOverlayFadeOut(loader, mySeq);
      }
    });
    overlayObserver.observe(loader, { attributes: true, attributeFilter: ['class'] });
    return loader;
  }

  function showPageLoading() {
    const existed = !!document.getElementById('loadingOverlay');
    const loader = ensureLoadingOverlay();
    observeLoadingOverlay();
    overlaySeq += 1;
    wasShown = true;
    markLoadingActive();
    if (!existed) {
      void loader.offsetWidth;
    }
    loader.classList.add('show');
    return loader;
  }

  function hidePageLoading() {
    const loader = document.getElementById('loadingOverlay');
    if (!loader) {
      releasePageEntrance();
      return Promise.resolve();
    }
    observeLoadingOverlay();
    if (!loader.classList.contains('show')) {
      if (!wasShown && !hideTimer) {
        releasePageEntrance();
      }
      return Promise.resolve();
    }

    const mySeq = ++overlaySeq;
    if (isMotionDisabled()) {
      wasShown = false;
      loader.classList.remove('show');
      releasePageEntrance();
      return Promise.resolve();
    }

    // 使用双 rAF 确保新挂载的样式表与 DOM 已提交 .show 合成帧，再移除 .show 触发平滑缩小淡出
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        if (mySeq !== overlaySeq || !loader.isConnected) {
          resolve();
          return;
        }
        requestAnimationFrame(() => {
          if (mySeq !== overlaySeq || !loader.isConnected || !loader.classList.contains('show')) {
            resolve();
            return;
          }
          void loader.offsetWidth;
          wasShown = false;
          loader.classList.remove('show');
          waitForOverlayFadeOut(loader, mySeq).then(resolve);
        });
      });
    });
  }

  return {
    isReady: () => pageReadyForEntrance,
    isMotionDisabled,
    markLoadingActive,
    releasePageEntrance,
    observeLoadingOverlay,
    showPageLoading,
    hidePageLoading,
    onReady: (fn) => {
      if (typeof fn === 'function') entranceListeners.add(fn);
    }
  };
})();

window.showPageLoading = PageTransitionGate.showPageLoading;
window.hidePageLoading = PageTransitionGate.hidePageLoading;

/* ========== 跟随页面滚动的标题、文字与卡片动画系统 ========== */
(function initScrollBoundAnimations() {
  const TARGET_SELECTOR = [
    'main.page h2',
    'main.page section > p',
    'main.page section .grid-column > p',
    'main.page section > pre',
    'main.page .activity-current-header .activity-column-title',
    'main.page .activity-current-header .activity-column-subtitle',
    'main.page .activity-platform-switcher',
    'main.page .activity-carousel-progress',
    'main.page .contact-card',
    'main.page .moment-card',
    'main.page .video-wrapper',
    'main.page .am-container',
    'main.page .gallery-item',
    'main.page .filter-container',
    'main.page .search-container',
    'main.page .ai-summary-card',
    'main.page .post-actions-panel',
    'main.page .comments-title',
    'main.page .comment-input-wrapper',
    'main.page .comment-item'
  ].join(', ');

  const trackedStates = new Map();
  let rafId = null;
  let lastFrameTime = 0;
  let pageEntranceStartTime = 0;

  function shouldExcludeElement(el) {
    if (!el || !(el instanceof HTMLElement)) return true;
    // 排除首页大标题与首屏简介、关于我粘性开场、博客正文/Markdown正文及各类弹窗内部
    if (el.closest('.intro-screen, #scroll-sequence, #postView, .md-article, .md-body, .modal')) {
      return true;
    }
    // 排除用于对齐占位的透明不可见元素（例如泽凌页面的透明占位文字）
    if (el.style.pointerEvents === 'none' && el.style.opacity === '0') {
      return true;
    }
    // 若祖先节点已作为动画单元（如卡片内部的子标题/子卡片），不再重复叠加动画
    if (el.parentElement && el.parentElement.closest('.scroll-anim-item')) {
      return true;
    }
    return false;
  }

  function applyElementStyle(state, p) {
    const el = state.el;
    if (el.closest('.disable-animation')) {
      state.ty = 0;
      state.scale = 1;
      el.classList.remove('is-scroll-animating');
      el.style.opacity = '';
      el.style.transform = '';
      el.style.filter = '';
      el.style.pointerEvents = '';
      return;
    }

    if (p >= 0.999) {
      state.ty = 0;
      state.scale = 1;
      el.classList.remove('is-scroll-animating');
      el.style.opacity = '';
      el.style.transform = '';
      el.style.filter = '';
      el.style.pointerEvents = '';
      return;
    }

    el.classList.add('is-scroll-animating');

    if (p <= 0.001) {
      const initTy = 42;
      const initScale = 0.84;
      state.ty = initTy;
      state.scale = initScale;
      el.style.opacity = '0';
      el.style.transform = `translate3d(0, ${initTy}px, 0) scale(${initScale})`;
      el.style.filter = 'blur(10px)';
      el.style.pointerEvents = 'none';
      return;
    }

    // 缓动曲线：上移进入视口时从底部模糊放大至原尺寸，下移离开视口时沿同曲线反向缩小模糊消失
    const eased = 1 - Math.pow(1 - p, 2.5);
    const opacity = Math.min(1, Math.pow(p, 0.75));
    const ty = (1 - eased) * 42;
    const scale = 0.84 + 0.16 * eased;
    const blur = (1 - eased) * 10;

    state.ty = ty;
    state.scale = scale;

    el.style.opacity = opacity.toFixed(3);
    el.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    el.style.filter = blur > 0.12 ? `blur(${blur.toFixed(2)}px)` : 'none';
    el.style.pointerEvents = p < 0.15 ? 'none' : '';
  }

  function getElementLayoutBox(state) {
    const rect = state.el.getBoundingClientRect();
    const layoutHeight = state.el.offsetHeight || rect.height;
    const layoutTop = rect.top - state.ty - layoutHeight * (1 - state.scale) * 0.5;
    return { rect, layoutHeight, layoutTop };
  }

  function computeTargetProgress(state, vh, vw, scrollY, docScrollHeight) {
    const el = state.el;
    if (el.closest('.disable-animation')) {
      return 1;
    }

    const { rect, layoutTop } = getElementLayoutBox(state);
    // 跳过 display: none 的隐藏元素
    if (rect.width === 0 && rect.height === 0) {
      return null;
    }

    const maxScroll = Math.max(0, docScrollHeight - vh);
    if (maxScroll <= 8) {
      return 1;
    }

    // 视口底部进出场区间：从视口底部 96% 处开始进入，上移至约 68% 处完全清晰放大；下移时反向退场
    const baseStartY = vh * 0.96;
    const animDistance = Math.max(180, Math.min(300, vh * 0.28));
    const normalEndYBase = baseStartY - animDistance;

    // 首屏顶部静止时（scrollY 接近 0），将清晰线柔和下探至视口 90% 处，使首屏窗口内元素完整清晰呈现；
    // 随向下滚动（0 -> 120px）平滑过渡回正常底部进出场区间，无任何突变
    const topRestBoost = Math.max(0, 1 - scrollY / 120);
    const boostedEndYBase = normalEndYBase + topRestBoost * Math.max(0, vh * 0.90 - normalEndYBase);

    // 同一行多列卡片根据横向位置赋予微小的视差错落感
    const colRatio = Math.max(0, Math.min(1, rect.left / Math.max(1, vw)));
    const staggerOffset = colRatio * 32;

    const startY = baseStartY - staggerOffset;
    const normalEndY = boostedEndYBase - staggerOffset;

    // 页面最底部元素补偿：确保滚到底部时位于页面末端的卡片也能到达 100% 清晰状态，且往回滚时平滑逆向
    const remainingScroll = Math.max(0, maxScroll - scrollY);
    const minTopAtMaxScroll = layoutTop - remainingScroll;
    const effectiveEndY = Math.max(normalEndY, Math.min(startY - 60, minTopAtMaxScroll + 16));

    const span = Math.max(40, startY - effectiveEndY);
    const rawP = (startY - layoutTop) / span;
    return Math.max(0, Math.min(1, rawP));
  }

  function hasVisibleHeader() {
    const header = document.querySelector('main.page > header');
    if (!header || header.closest('.intro-screen')) return false;
    const cs = window.getComputedStyle(header);
    return cs.display !== 'none';
  }

  function assignEntranceStagger(states, vh, now) {
    if (!states || states.length === 0) return;

    const inViewEntries = [];
    states.forEach(st => {
      if (st.el.closest('.disable-animation')) {
        st.hasCompletedEntrance = true;
        st.entranceDelayMs = 0;
        st.entranceReadyAt = 0;
        return;
      }
      const { rect, layoutHeight, layoutTop } = getElementLayoutBox(st);
      if (rect.width === 0 && rect.height === 0) return;

      if (layoutTop < vh * 0.96 && layoutTop + layoutHeight > -40) {
        inViewEntries.push({ state: st, top: layoutTop, left: rect.left });
      } else {
        // 首屏下方元素无需首屏延迟，待用户滚动到视口时直接跟手触发
        st.hasCompletedEntrance = true;
        st.entranceDelayMs = 0;
        st.entranceReadyAt = 0;
      }
    });

    if (inViewEntries.length === 0) return;

    inViewEntries.sort((a, b) => {
      const rowDiff = Math.round(a.top / 28) - Math.round(b.top / 28);
      if (rowDiff !== 0) return rowDiff;
      return a.left - b.left;
    });

    const withinHeaderWindow = pageEntranceStartTime === 0 || (now - pageEntranceStartTime) < 600;
    const baseHeaderOffset = (withinHeaderWindow && hasVisibleHeader()) ? 130 : 30;

    inViewEntries.forEach((entry, idx) => {
      const stagger = Math.min(340, idx * 48);
      entry.state.entranceDelayMs = baseHeaderOffset + stagger;
      entry.state.entranceReadyAt = PageTransitionGate.isReady()
        ? (now + entry.state.entranceDelayMs)
        : 0;
      entry.state.hasCompletedEntrance = false;
    });
  }

  function collectTargets(snapImmediate = false) {
    const mainEl = document.querySelector('main.page');
    if (!mainEl) return;

    const vh = window.innerHeight || document.documentElement.clientHeight;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const docScrollHeight = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight
    );
    const now = performance.now();
    const newStates = [];

    const candidates = document.querySelectorAll(TARGET_SELECTOR);
    candidates.forEach(el => {
      if (trackedStates.has(el)) {
        if (snapImmediate) {
          const st = trackedStates.get(el);
          st.hasCompletedEntrance = true;
          st.entranceDelayMs = 0;
          st.entranceReadyAt = 0;
          const tp = computeTargetProgress(st, vh, vw, scrollY, docScrollHeight);
          if (tp !== null) {
            st.targetP = tp;
            st.currentP = tp;
            applyElementStyle(st, tp);
          }
        }
        return;
      }

      if (shouldExcludeElement(el)) return;

      el.classList.add('scroll-anim-item');
      const state = {
        el,
        currentP: 0,
        targetP: 0,
        ty: 0,
        scale: 1,
        entranceDelayMs: 0,
        entranceReadyAt: 0,
        hasCompletedEntrance: snapImmediate
      };

      const tp = computeTargetProgress(state, vh, vw, scrollY, docScrollHeight);
      state.targetP = tp !== null ? tp : 0;
      // 若要求立即对齐（如从博客文章返回列表），直接同步进度；否则从 0 开始平滑过渡到目标进度
      state.currentP = snapImmediate ? state.targetP : 0;
      applyElementStyle(state, state.currentP);

      trackedStates.set(el, state);
      if (!snapImmediate) {
        newStates.push(state);
      }
    });

    if (!snapImmediate && newStates.length > 0) {
      assignEntranceStagger(newStates, vh, now);
    }
  }

  function tick(now) {
    rafId = null;
    const dt = lastFrameTime ? Math.min(64, Math.max(8, now - lastFrameTime)) : 16.67;
    lastFrameTime = now;

    const vh = window.innerHeight || document.documentElement.clientHeight;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const docScrollHeight = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight
    );

    const isReady = PageTransitionGate.isReady();
    // 阻尼插值系数（基于帧间隔自适应）：首屏入场更舒展柔顺，滚动跟手响应更敏捷
    const entranceLerp = 1 - Math.pow(1 - 0.135, dt / 16.67);
    const scrollLerp = 1 - Math.pow(1 - 0.2, dt / 16.67);
    let needsMoreFrames = false;

    trackedStates.forEach((state, el) => {
      if (!el.isConnected) {
        trackedStates.delete(el);
        return;
      }

      if (!isReady && !state.hasCompletedEntrance) {
        if (state.currentP !== 0) {
          state.currentP = 0;
          applyElementStyle(state, 0);
        }
        return;
      }

      if (!state.hasCompletedEntrance && now < state.entranceReadyAt) {
        needsMoreFrames = true;
        return;
      }

      const tp = computeTargetProgress(state, vh, vw, scrollY, docScrollHeight);
      if (tp === null) return;

      state.targetP = tp;
      const diff = state.targetP - state.currentP;
      const lerpFactor = state.hasCompletedEntrance ? scrollLerp : entranceLerp;

      if (Math.abs(diff) > 0.0015) {
        state.currentP += diff * lerpFactor;
        needsMoreFrames = true;
        if (!state.hasCompletedEntrance && Math.abs(state.targetP - state.currentP) <= 0.025) {
          state.hasCompletedEntrance = true;
        }
      } else {
        state.currentP = state.targetP;
        state.hasCompletedEntrance = true;
      }

      applyElementStyle(state, state.currentP);
    });

    if (needsMoreFrames) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastFrameTime = 0;
    }
  }

  function scheduleUpdate() {
    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  PageTransitionGate.onReady(() => {
    const now = performance.now();
    pageEntranceStartTime = now;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const pendingStates = [];
    trackedStates.forEach((state) => {
      if (!state.hasCompletedEntrance) {
        pendingStates.push(state);
      }
    });
    if (pendingStates.length > 0) {
      assignEntranceStagger(pendingStates, vh, now);
    }
    scheduleUpdate();
  });

  window.refreshScrollAnimations = function(snapImmediate = false) {
    collectTargets(snapImmediate);
    scheduleUpdate();
  };

  window.resetScrollAnimationsForNavigation = function() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTime = 0;
    pageEntranceStartTime = 0;
    trackedStates.clear();
    collectTargets(false);
  };

  window.addEventListener('DOMContentLoaded', function() {
    document.body.style.opacity = 1;

    PageTransitionGate.observeLoadingOverlay();
    if (!PageTransitionGate.isMotionDisabled()) {
      document.body.classList.add('is-page-loading');
    }

    collectTargets(false);

    // 等待同事件循环内所有页面级 DOMContentLoaded 初始化器（如 blog.js / moments.js）完成后，
    // 检查是否主动开启了全屏加载遮罩；若无遮罩则立即释放首屏入场动画
    setTimeout(() => {
      const loader = PageTransitionGate.observeLoadingOverlay();
      if (!loader || !loader.classList.contains('show')) {
        PageTransitionGate.releasePageEntrance();
      }
      scheduleUpdate();
    }, 0);

    // 监听滚动与尺寸变化，实时驱动进出场动画
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', () => {
      collectTargets(false);
      scheduleUpdate();
    }, { passive: true });

    // 监听图片等资源加载完成导致页面高度变化
    document.addEventListener('load', (e) => {
      if (e.target && e.target.tagName === 'IMG') {
        scheduleUpdate();
      }
    }, true);

    // 监听异步渲染插入的卡片与标题（如博客列表、友链、动态、画廊、歌单、评论等）
    const domObserver = new MutationObserver((mutations) => {
      let hasAddedNodes = false;
      for (const m of mutations) {
        if (m.addedNodes && m.addedNodes.length > 0) {
          hasAddedNodes = true;
          break;
        }
      }
      if (hasAddedNodes) {
        collectTargets(false);
        scheduleUpdate();
      }
    });
    domObserver.observe(document.body, { childList: true, subtree: true });

    // 延迟触发初始尺寸适配
    setTimeout(() => {
      document.body.style.width = '100%';
      window.dispatchEvent(new Event('resize'));
    }, 100);
  });
})();

/* ========== 全局无刷路由 (SPA / PJAX) 与页面生命周期管理 ========== */

(function initSpaRouter() {
  function ensureShellElements() {
    ensureLoadingOverlay();
    if (!document.getElementById("toast")) {
      const toast = document.createElement("div");
      toast.id = "toast";
      toast.className = "toast";
      document.body.appendChild(toast);
    }
    let modal = document.querySelector("global-modal");
    if (!modal) {
      modal = document.createElement("global-modal");
      modal.id = "globalModal";
      document.body.appendChild(modal);
    } else if (!modal.id) {
      modal.id = "globalModal";
    }
  }

  function normalizePathname(pathname) {
    if (!pathname || pathname === '/') return '/index.html';
    if (pathname.endsWith('/')) return pathname + 'index.html';
    if (!pathname.endsWith('.html') && !pathname.includes('.')) {
      return pathname + '.html';
    }
    return pathname;
  }

  // 标记初始页面的内联 <style> 标签，以便路由切换时清理替换
  document.head.querySelectorAll('style').forEach(s => {
    s.setAttribute('data-pjax-page-style', 'true');
  });

  const loadedScriptSet = new Set([
    '/src/script/common.js'
  ]);

  function seedLoadedScripts() {
    document.querySelectorAll('script[src]').forEach(s => {
      try {
        const u = new URL(s.getAttribute('src'), window.location.href);
        loadedScriptSet.add(u.pathname);
      } catch (e) {}
    });
  }
  seedLoadedScripts();
  document.addEventListener('DOMContentLoaded', seedLoadedScripts);

  function isAlreadyLoadedCommonScript(pathname) {
    if (pathname.endsWith('/common.js')) return true;
    if (pathname.endsWith('/navigate.js') && customElements.get('navigate-bar')) return true;
    if (pathname.endsWith('/footer.js') && customElements.get('site-footer')) return true;
    if (pathname.endsWith('/GlobalModal.js') && customElements.get('global-modal')) return true;
    if (pathname.endsWith('/SettingsModal.js') && typeof window.mountSettingsToModal === 'function') return true;
    if (pathname.endsWith('/CRCMenu.js') && customElements.get('custom-right-click-menu')) return true;
    if (pathname.endsWith('/ObjectContextMenu.js') && window.ObjectContextMenu) return true;
    if (pathname.endsWith('/CookieConsent.js') && window.cookieconsent) return true;
    return false;
  }

  function isIgnoredThirdPartyScript(src) {
    if (!src) return true;
    return (
      src.includes('termsfeed.com') ||
      src.includes('cookie-consent') ||
      src.includes('CookieConsent') ||
      src.includes('clarity.ms') ||
      src.includes('betterstack.com') ||
      src.includes('/boot.js') ||
      src.includes('/config.js') ||
      src.includes('/perf-efficiency.js')
    );
  }

  function loadExternalStylesheet(href, baseUrl) {
    return new Promise((resolve) => {
      try {
        const resolvedUrl = new URL(href, baseUrl);
        const existing = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]')).some(link => {
          try {
            const lu = new URL(link.getAttribute('href'), window.location.href);
            return lu.pathname === resolvedUrl.pathname;
          } catch (e) {
            return false;
          }
        });
        if (existing) {
          resolve();
          return;
        }
        const linkEl = document.createElement('link');
        linkEl.rel = 'stylesheet';
        linkEl.href = resolvedUrl.href;
        const timer = setTimeout(resolve, 1500);
        linkEl.onload = () => { clearTimeout(timer); resolve(); };
        linkEl.onerror = () => { clearTimeout(timer); resolve(); };
        document.head.appendChild(linkEl);
      } catch (e) {
        resolve();
      }
    });
  }

  function loadExternalScript(src, baseUrl) {
    return new Promise((resolve) => {
      if (isIgnoredThirdPartyScript(src)) {
        resolve();
        return;
      }
      try {
        const resolvedUrl = new URL(src, baseUrl);
        if (loadedScriptSet.has(resolvedUrl.pathname) || isAlreadyLoadedCommonScript(resolvedUrl.pathname)) {
          loadedScriptSet.add(resolvedUrl.pathname);
          resolve();
          return;
        }
        // 检查 DOM 中是否已存在同名脚本
        const existing = Array.from(document.querySelectorAll('script[src]')).some(s => {
          try {
            const su = new URL(s.getAttribute('src'), window.location.href);
            return su.pathname === resolvedUrl.pathname;
          } catch (e) {
            return false;
          }
        });
        if (existing) {
          loadedScriptSet.add(resolvedUrl.pathname);
          resolve();
          return;
        }

        const scriptEl = document.createElement('script');
        scriptEl.src = resolvedUrl.href;
        scriptEl.async = false;
        scriptEl.onload = () => {
          loadedScriptSet.add(resolvedUrl.pathname);
          resolve();
        };
        scriptEl.onerror = () => {
          console.warn('Script load failed:', resolvedUrl.href);
          resolve();
        };
        document.head.appendChild(scriptEl);
      } catch (e) {
        resolve();
      }
    });
  }

  function syncHeadMetadata(newDoc) {
    if (newDoc.title) {
      document.title = newDoc.title;
    }
    ['description', 'keywords'].forEach(metaName => {
      const newMeta = newDoc.head.querySelector(`meta[name="${metaName}"]`);
      let curMeta = document.head.querySelector(`meta[name="${metaName}"]`);
      if (newMeta) {
        if (!curMeta) {
          curMeta = document.createElement('meta');
          curMeta.setAttribute('name', metaName);
          document.head.appendChild(curMeta);
        }
        curMeta.setAttribute('content', newMeta.getAttribute('content') || '');
      } else if (curMeta) {
        curMeta.remove();
      }
    });

    const newCanonical = newDoc.head.querySelector('link[rel="canonical"]');
    let curCanonical = document.head.querySelector('link[rel="canonical"]');
    if (newCanonical) {
      if (!curCanonical) {
        curCanonical = document.createElement('link');
        curCanonical.setAttribute('rel', 'canonical');
        document.head.appendChild(curCanonical);
      }
      curCanonical.setAttribute('href', newCanonical.getAttribute('href') || '');
    } else if (curCanonical) {
      curCanonical.remove();
    }
  }

  function runCurrentPageCleanup() {
    if (typeof window.cleanupIndexPage === 'function') window.cleanupIndexPage();
    if (typeof window.cleanupBlogPage === 'function') window.cleanupBlogPage();
    if (typeof window.cleanupZelynnPage === 'function') window.cleanupZelynnPage();
    if (typeof window.cleanupAboutMePage === 'function') window.cleanupAboutMePage();
    if (typeof window.cleanupMomentsPage === 'function') window.cleanupMomentsPage();
    if (typeof window.cleanupPageComments === 'function') window.cleanupPageComments();

    document.body.classList.remove('hero-open');
    document.querySelectorAll('.hero-overlay').forEach(el => el.remove());
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    document.documentElement.classList.remove('viewer-open');
    if (!window.globalModal || !window.globalModal.isScrollLocked) {
      document.documentElement.style.removeProperty('--scrollbar-compensate');
    }
  }

  function runCurrentPageInit() {
    if (typeof window.updateGreeting === 'function') window.updateGreeting();
    if (typeof initSegmentedControls === 'function') initSegmentedControls();

    const bodyId = document.body.id;
    if (bodyId === 'index-page') {
      if (typeof window.initIndexPage === 'function') window.initIndexPage();
    } else if (bodyId === 'blog-page') {
      if (typeof initBlog === 'function') initBlog();
    } else if (bodyId === 'zelynn-page') {
      if (typeof window.initZelynnPage === 'function') window.initZelynnPage();
    } else if (document.getElementById('scroll-sequence')) {
      if (typeof window.initAboutMePage === 'function') window.initAboutMePage();
    } else if (bodyId === 'friendlink-page') {
      if (typeof window.initFriendLinks === 'function') window.initFriendLinks();
      if (typeof window.initPageComments === 'function') window.initPageComments('friendlink-comments', 'friendlink');
    } else if (bodyId === 'moments-page') {
      if (typeof window.initMomentsPage === 'function') window.initMomentsPage();
    } else if (bodyId === 'playlist-page') {
      if (typeof window.initPlaylistPage === 'function') window.initPlaylistPage();
    } else if (bodyId === 'error-page') {
      const pathEl = document.getElementById('error-path');
      if (pathEl) pathEl.textContent = window.location.pathname;
    }

    if (typeof window.refreshScrollAnimations === 'function') {
      window.refreshScrollAnimations(false);
    }
    window.dispatchEvent(new Event('resize'));
  }

  let currentNormalizedPath = normalizePathname(window.location.pathname);
  let navSequenceId = 0;

  window.navigateTo = async function(url, options = {}) {
    if (!url) return;
    const { replace = false, isPopState = false } = options;

    let targetUrl;
    try {
      targetUrl = new URL(url, window.location.href);
    } catch (e) {
      window.location.href = url;
      return;
    }

    if (targetUrl.origin !== window.location.origin) {
      window.location.href = url;
      return;
    }

    const nextNormalizedPath = normalizePathname(targetUrl.pathname);

    // 关闭所有打开的浮层菜单
    if (window.ObjectContextMenu && typeof window.ObjectContextMenu.close === 'function') {
      window.ObjectContextMenu.close(true);
    }
    if (typeof closeMoreMenu === 'function') closeMoreMenu();
    if (typeof closeNotifyMenu === 'function') closeNotifyMenu();
    if (typeof window.closeMobileMoreMenu === 'function') window.closeMobileMoreMenu();

    // 关闭可能打开的全局弹窗 (例如从设置弹窗跳转协议/帮助页)
    const globalModal = document.querySelector('global-modal');
    if (globalModal && typeof globalModal.closeAll === 'function') {
      globalModal.closeAll();
    }

    // 同页面路由处理（例如重复点击当前导航项、同页锚点、或博客文章返回列表）
    if (!isPopState && nextNormalizedPath === currentNormalizedPath) {
      if (document.body.id === 'blog-page') {
        if (!targetUrl.search && window.location.search && typeof window.closeBlogPostToList === 'function') {
          window.closeBlogPostToList();
          return;
        }
        if (targetUrl.search !== window.location.search && typeof window.handleBlogPopState === 'function') {
          if (replace) {
            history.replaceState({ spa: true }, '', targetUrl.href);
          } else {
            history.pushState({ spa: true }, '', targetUrl.href);
          }
          window.handleBlogPopState({ state: history.state });
          return;
        }
        if (targetUrl.search && targetUrl.search === window.location.search && typeof window.syncCurrentBlogReadingProgress === 'function') {
          if (window.syncCurrentBlogReadingProgress()) {
            return;
          }
        }
      }

      if (targetUrl.search === window.location.search) {
        if (targetUrl.hash) {
          const hashEl = document.querySelector(targetUrl.hash);
          if (hashEl) hashEl.scrollIntoView({ behavior: 'smooth' });
          if (targetUrl.hash !== window.location.hash) {
            history.pushState({ spa: true }, '', targetUrl.href);
          }
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
    }

    const myNavId = ++navSequenceId;
    ensureShellElements();
    PageTransitionGate.observeLoadingOverlay();

    // 保存离开前的滚动位置到当前 history state
    if (!isPopState) {
      try {
        history.replaceState({ ...(history.state || {}), scrollY: window.scrollY }, '');
      } catch (e) {}
    }

    const canAnimate = !PageTransitionGate.isMotionDisabled();
    const exitDuration = canAnimate ? (isPopState ? 200 : 280) : 0;

    // 启动上一个页面的连贯退场动画（围绕当前视口中心微缩、上移、模糊淡出）
    if (canAnimate) {
      document.documentElement.style.setProperty('--exit-scroll-y', `${window.scrollY || 0}px`);
      document.body.classList.add('is-page-exiting');
    }

    // 退场启动后短暂交叠淡入加载遮罩，避免硬切遮挡或长时间空白
    const loaderOverlapDelay = canAnimate ? (isPopState ? 50 : 80) : 0;
    const showLoaderTimer = setTimeout(() => {
      if (myNavId === navSequenceId) {
        PageTransitionGate.showPageLoading();
      }
    }, loaderOverlapDelay);

    try {
      const exitAnimPromise = exitDuration > 0
        ? new Promise(r => setTimeout(r, exitDuration))
        : Promise.resolve();
      const fetchPage = async () => {
        let res = await fetch(targetUrl.href, { headers: { 'X-Requested-With': 'SatinAu-SPA' } });
        // 若无扩展名路径在本地静态服务器返回 404，自动尝试补充 .html
        if (res.status === 404 && !targetUrl.pathname.endsWith('/') && !targetUrl.pathname.endsWith('.html') && !targetUrl.pathname.includes('.')) {
          const htmlFallbackUrl = new URL(targetUrl.href);
          htmlFallbackUrl.pathname = targetUrl.pathname + '.html';
          const fallbackRes = await fetch(htmlFallbackUrl.href);
          if (fallbackRes.ok) {
            res = fallbackRes;
          }
        }
        return res;
      };

      const [res] = await Promise.all([fetchPage(), exitAnimPromise]);
      clearTimeout(showLoaderTimer);
      if (myNavId !== navSequenceId) return;

      // 确保加载遮罩已激活，承接新页面挂载前的过渡
      PageTransitionGate.showPageLoading();

      const contentType = res.headers.get('content-type') || '';
      let htmlText = '';

      if (res.status === 404) {
        const text404 = await res.text();
        if (text404.includes('<main class="page">')) {
          htmlText = text404;
        } else {
          const custom404Res = await fetch('/404.html');
          if (custom404Res.ok) {
            htmlText = await custom404Res.text();
          } else {
            window.location.href = targetUrl.href;
            return;
          }
        }
      } else if (!res.ok || !contentType.includes('text/html')) {
        window.location.href = targetUrl.href;
        return;
      } else {
        htmlText = await res.text();
      }

      if (myNavId !== navSequenceId) return;

      // 1. 先更新地址栏 URL，确保 DOMParser 及后续相对路径都基于新页面路径解析
      if (!isPopState) {
        if (replace) {
          history.replaceState({ spa: true }, '', targetUrl.href);
        } else {
          history.pushState({ spa: true }, '', targetUrl.href);
        }
      }
      currentNormalizedPath = normalizePathname(window.location.pathname);

      // 2. 解析新页面 HTML
      const parser = new DOMParser();
      const newDoc = parser.parseFromString(htmlText, 'text/html');
      const newMain = newDoc.querySelector('main.page');
      const currentMain = document.querySelector('main.page');

      if (!newMain || !currentMain) {
        window.location.href = targetUrl.href;
        return;
      }

      // 3. 清理旧页面状态与定时器
      runCurrentPageCleanup();

      // 4. 同步 <head> 元信息、外部样式表与页面专属内联 <style>
      syncHeadMetadata(newDoc);

      const styleSheetPromises = [];
      const bootScript = newDoc.querySelector('script[data-page]');
      const bootAssets = (bootScript && typeof window.getModernPageAssets === 'function')
        ? window.getModernPageAssets(bootScript.getAttribute('data-page'))
        : null;
      if (bootAssets && Array.isArray(bootAssets.styles)) {
        bootAssets.styles.forEach(href => {
          styleSheetPromises.push(loadExternalStylesheet(href, targetUrl.href));
        });
      }
      newDoc.head.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
        if (link.closest('noscript')) return;
        const href = link.getAttribute('href');
        if (href) {
          styleSheetPromises.push(loadExternalStylesheet(href, targetUrl.href));
        }
      });
      if (styleSheetPromises.length > 0) {
        await Promise.all(styleSheetPromises);
      }
      if (myNavId !== navSequenceId) return;

      document.head.querySelectorAll('style[data-pjax-page-style="true"]').forEach(s => s.remove());
      newDoc.head.querySelectorAll('style').forEach(s => {
        if (s.closest('noscript')) return;
        const clone = s.cloneNode(true);
        clone.setAttribute('data-pjax-page-style', 'true');
        document.head.appendChild(clone);
      });

      // 5. 同步 <body> ID，解除退场态并保持待入场加载门控
      document.body.classList.remove('is-page-exiting');
      document.documentElement.style.removeProperty('--exit-scroll-y');
      if (!PageTransitionGate.isMotionDisabled()) {
        document.body.classList.add('is-page-loading');
      }
      document.body.id = newDoc.body.id || '';

      // 6. 预先调整滚动位置，保证新 DOM 挂载时滚动进度计算准确
      const savedScrollY = isPopState && history.state && typeof history.state.scrollY === 'number'
        ? history.state.scrollY
        : 0;
      window.scrollTo({ top: savedScrollY, behavior: 'instant' });

      // 7. 替换 #scroll-sequence（仅 aboutme 页面有）与 <main class="page">
      const oldScrollSeq = document.getElementById('scroll-sequence');
      if (oldScrollSeq) oldScrollSeq.remove();

      const newScrollSeq = newDoc.getElementById('scroll-sequence');
      const adoptedMain = document.adoptNode(newMain);
      // 移除 main 内部重复的组件脚本标签，避免重复注册 customElements 报错
      adoptedMain.querySelectorAll('script[src]').forEach(s => s.remove());

      currentMain.replaceWith(adoptedMain);
      if (newScrollSeq) {
        const adoptedSeq = document.adoptNode(newScrollSeq);
        adoptedMain.parentNode.insertBefore(adoptedSeq, adoptedMain);
      }

      // 立即重置并预设新页面首屏元素为 p=0 待入场状态，防止挂载瞬间闪现
      if (typeof window.resetScrollAnimationsForNavigation === 'function') {
        window.resetScrollAnimationsForNavigation();
      }

      // 8. 同步导航栏显示与激活状态
      const hasNavInNewDoc = !!newDoc.querySelector('navigate-bar');
      let navBar = document.querySelector('navigate-bar');
      if (hasNavInNewDoc) {
        if (!navBar) {
          await loadExternalScript('/src/script/components/navigate.js', targetUrl.href);
          navBar = document.createElement('navigate-bar');
          document.body.appendChild(navBar);
          if (typeof window.initMobileMoreMenu === 'function') window.initMobileMoreMenu();
          if (typeof window.renderNoticeCenter === 'function') window.renderNoticeCenter();
        } else {
          navBar.style.display = '';
          if (typeof navBar.updateActiveState === 'function') {
            navBar.updateActiveState();
          }
        }
      } else if (navBar) {
        navBar.style.display = 'none';
      }

      // 9. 按顺序加载新页面所需的外部脚本
      const scriptsToLoad = [];
      if (bootAssets && Array.isArray(bootAssets.scripts)) {
        bootAssets.scripts.forEach(src => {
          if (src && !isIgnoredThirdPartyScript(src) && !scriptsToLoad.includes(src)) {
            scriptsToLoad.push(src);
          }
        });
      }
      newDoc.querySelectorAll('script[src]').forEach(s => {
        const src = s.getAttribute('src');
        if (src && !isIgnoredThirdPartyScript(src) && !scriptsToLoad.includes(src)) {
          scriptsToLoad.push(src);
        }
      });
      for (const src of scriptsToLoad) {
        await loadExternalScript(src, targetUrl.href);
      }
      if (myNavId !== navSequenceId) return;

      if (typeof window.syncViewerOpenToHtml === 'function') {
        window.syncViewerOpenToHtml();
      }

      // 10. 执行新页面中的内联脚本（排除统计与 Cookie 横幅脚本）
      newDoc.querySelectorAll('script:not([src])').forEach(inlineScript => {
        const type = inlineScript.getAttribute('type') || '';
        if (type === 'text/plain') return;
        const code = inlineScript.textContent || '';
        if (!code.trim() || code.includes('cookieconsent.run') || code.includes('clarity')) return;
        try {
          const tempScript = document.createElement('script');
          tempScript.textContent = code;
          document.body.appendChild(tempScript);
          tempScript.remove();
        } catch (e) {
          console.warn('Inline script execution warning:', e);
        }
      });

      // 11. 先执行页面级初始化（检测页面是否主动接管了全屏加载遮罩，如 blog / moments）
      window.__pageClaimedLoading = false;
      runCurrentPageInit();

      // 若页面自身未接管全屏异步加载，则由路由层平缓淡出加载遮罩，并在遮罩完全结束后触发标题与首屏入场动画
      if (!window.__pageClaimedLoading) {
        PageTransitionGate.hidePageLoading();
      }

      // 若 URL 带有 hash，滚动到对应锚点
      if (!isPopState && targetUrl.hash) {
        const hashEl = document.querySelector(targetUrl.hash);
        if (hashEl) {
          requestAnimationFrame(() => hashEl.scrollIntoView({ behavior: 'smooth' }));
        }
      }

      if (window.SatinGamepad && typeof window.SatinGamepad.onPageNavigated === 'function') {
        window.SatinGamepad.onPageNavigated();
      }
    } catch (err) {
      clearTimeout(showLoaderTimer);
      document.body.classList.remove('is-page-exiting', 'is-page-loading');
      document.documentElement.style.removeProperty('--exit-scroll-y');
      console.error('SPA Navigation failed, falling back to full load:', err);
      window.location.href = targetUrl.href;
    }
  };

  // 兼容 404.html 中的 spaNavigate 调用
  window.spaNavigate = window.navigateTo;

  // 监听浏览器前进/后退
  window.addEventListener("popstate", function(event) {
    const nextNormalizedPath = normalizePathname(window.location.pathname);
    if (nextNormalizedPath === currentNormalizedPath) {
      if (document.body.id === 'blog-page' && typeof window.handleBlogPopState === 'function') {
        window.handleBlogPopState(event);
      }
      return;
    }
    window.navigateTo(window.location.href, { isPopState: true });
  });

  // 拦截站内链接点击统一触发无刷路由
  document.addEventListener("click", function(e) {
    const link = e.target.closest("a");
    if (!link) return;

    const href = link.getAttribute("href");
    if (
      !href ||
      href.startsWith("#") ||
      href.startsWith("javascript:") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:") ||
      link.target === "_blank" ||
      link.hasAttribute("download") ||
      e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
      e.defaultPrevented
    ) {
      return;
    }

    try {
      const targetUrl = new URL(link.href, window.location.href);
      if (targetUrl.origin !== window.location.origin) return;
      if (targetUrl.pathname === window.location.pathname && targetUrl.search === window.location.search && targetUrl.hash) return;
    } catch (err) {
      return;
    }

    e.preventDefault();
    window.navigateTo(link.href);
  });

  // 浏览器从前进/后退缓存 (bfcache) 恢复时清理退场态并隐藏加载动画
  window.addEventListener("pageshow", function(e) {
    document.body.classList.remove('is-page-exiting');
    document.documentElement.style.removeProperty('--exit-scroll-y');
    const loader = document.getElementById("loadingOverlay");
    if (loader) {
      if (e.persisted || (document.body.id !== "blog-page" && document.body.id !== "moments-page")) {
        PageTransitionGate.hidePageLoading();
      }
    }
  });
})();

// 更多菜单与通知菜单控制 (桌面端)
let moreMenuVisible = false;
let notifyMenuVisible = false;

function closeMoreMenu() {
  const dropdown = document.querySelector('.more-dropdown');
  if (dropdown) dropdown.classList.remove('show');
  const nav = document.querySelector('.bottom-nav');
  if (nav) {
    nav.classList.remove('more-open');
    const mainLinks = nav.querySelector('.nav-main-links');
    const taskBar = nav.querySelector('.nav-task-bar');
    if (mainLinks) mainLinks.setAttribute('aria-hidden', 'false');
    if (taskBar) taskBar.setAttribute('aria-hidden', 'true');
  }
  moreMenuVisible = false;
  window.dispatchEvent(new CustomEvent('satin-menu-state-changed', { detail: { menu: 'more', open: false } }));
}

function closeNotifyMenu() {
  const dropdown = document.querySelector('.notify-dropdown');
  const btn = document.querySelector('.notify-btn');
  if (dropdown) dropdown.classList.remove('show');
  if (btn) btn.classList.remove('active');
  const hadUnread = document.querySelector('.notify-dropdown .nav-notice-item.unread');
  notifyMenuVisible = false;
  window.dispatchEvent(new CustomEvent('satin-menu-state-changed', { detail: { menu: 'notify', open: false } }));
  if (hadUnread && typeof window.renderNoticeCenter === 'function') {
    setTimeout(() => {
      if (!notifyMenuVisible) window.renderNoticeCenter();
    }, 300);
  }
}

function toggleMoreMenu() {
  const dropdown = document.querySelector('.more-dropdown');
  if (dropdown) {
    if (!moreMenuVisible) {
      if (notifyMenuVisible) closeNotifyMenu();
      if (typeof window.closePostTopActionsMenu === 'function') window.closePostTopActionsMenu();
    }
    moreMenuVisible = !moreMenuVisible;
    window.dispatchEvent(new CustomEvent('satin-menu-state-changed', { detail: { menu: 'more', open: moreMenuVisible } }));
    dropdown.classList.toggle('show', moreMenuVisible);
    const nav = document.querySelector('.bottom-nav');
    if (nav) {
      nav.classList.toggle('more-open', moreMenuVisible);
      const multitaskOn = typeof isMultitaskEnabled === 'function' ? isMultitaskEnabled() : true;
      const mainLinks = nav.querySelector('.nav-main-links');
      const taskBar = nav.querySelector('.nav-task-bar');
      if (mainLinks) mainLinks.setAttribute('aria-hidden', String(moreMenuVisible && multitaskOn));
      if (taskBar) taskBar.setAttribute('aria-hidden', String(!(moreMenuVisible && multitaskOn)));
    }
  }
}

function toggleNotifyMenu() {
  const dropdown = document.querySelector('.notify-dropdown');
  const btn = document.querySelector('.notify-btn');
  if (dropdown) {
    if (!notifyMenuVisible) {
      if (moreMenuVisible) closeMoreMenu();
      if (typeof window.closePostTopActionsMenu === 'function') window.closePostTopActionsMenu();
    }
    notifyMenuVisible = !notifyMenuVisible;
    window.dispatchEvent(new CustomEvent('satin-menu-state-changed', { detail: { menu: 'notify', open: notifyMenuVisible } }));
    dropdown.classList.toggle('show', notifyMenuVisible);
    if (btn) btn.classList.toggle('active', notifyMenuVisible);
    if (notifyMenuVisible && typeof window.markAllNoticesRead === 'function') {
      window.markAllNoticesRead();
    } else if (!notifyMenuVisible && typeof window.renderNoticeCenter === 'function') {
      setTimeout(() => {
        if (!notifyMenuVisible) window.renderNoticeCenter();
      }, 300);
    }
  }
}

function openMoreMenu() {
  if (!moreMenuVisible) {
    toggleMoreMenu();
  }
}

window.closeMoreMenu = closeMoreMenu;
window.closeNotifyMenu = closeNotifyMenu;
window.openMoreMenu = openMoreMenu;
window.isMoreMenuOpen = () => moreMenuVisible;
window.toggleMoreMenu = toggleMoreMenu;
window.toggleNotifyMenu = toggleNotifyMenu;

// 点击其他区域关闭菜单
document.addEventListener('click', function(e) {
  if (e.target && e.target.isConnected === false) return;
  const moreContainer = document.querySelector('.more-menu-container');
  const taskBar = document.querySelector('.nav-task-bar');
  if (
    moreMenuVisible &&
    moreContainer &&
    !moreContainer.contains(e.target) &&
    (!taskBar || !taskBar.contains(e.target))
  ) {
    closeMoreMenu();
  }
  const notifyContainer = document.querySelector('.notify-menu-container');
  if (notifyMenuVisible && notifyContainer && !notifyContainer.contains(e.target)) {
    closeNotifyMenu();
  }
});

// 动态问候语
window.updateGreeting = function() {
  const greetingEl = document.getElementById('greeting');
  if (greetingEl) {
    const hour = new Date().getHours();
    let greeting = '';
    if (hour < 6) greeting = '凌晨好 🌙';
    else if (hour < 9) greeting = '早上好 🌞';
    else if (hour < 12) greeting = '上午好 ☀️';
    else if (hour < 14) greeting = '中午好 🍚';
    else if (hour < 18) greeting = '下午好 🌆';
    else if (hour < 22) greeting = '晚上好 🌃';
    else greeting = '夜深了，休息一下吧~';
    
    greetingEl.textContent = greeting;
    greetingEl.style.animation = 'fadeIn 1s ease forwards';
  }
};
window.updateGreeting();

// 控制台输出（仅首次加载输出一次）
let hasPrintedConsoleBanner = false;
function consoleBeautify() {
  if (hasPrintedConsoleBanner) return;
  hasPrintedConsoleBanner = true;
  // 输出带样式的文字信息
  console.log(
    "%c这里是缎金SatinAu https://satinau.cn",
    "color: #00FFCC; font-size: 16px; font-weight: bold;"
  );

  console.log(
    "%cCopyright 2025 缎金SatinAu",
    "color: #FFE92C; font-size: 14px;",
  );
  
  console.log(
    "%c问题反馈请前往https://github.com/SatinAu-Zelynn/SatinAu-Website-Classic/issues/",
    "color: #FF9999; font-style: italic;"
  );
}

// 页面加载完成后执行
window.addEventListener('load', consoleBeautify);

window.initMobileMoreMenu = function() {
  // === 移动端一体式下拉菜单（三页左右平移：多任务中心 + 更多菜单 + 通知中心）初始化 ===
  const desktopDropdown = document.querySelector('.more-dropdown');
  const bottomNav = document.querySelector('.bottom-nav');
  
  if (desktopDropdown && bottomNav && !bottomNav.querySelector('.mobile-more-menu')) {
    // 融入底栏的构建
    const mobileMenuWrapper = document.createElement('div');
    mobileMenuWrapper.className = 'mobile-more-menu';

    const viewport = document.createElement('div');
    viewport.className = 'mobile-menu-viewport';

    const menuTrack = document.createElement('div');
    menuTrack.className = 'mobile-menu-track';

    // 第一页（左页）：多任务中心
    const pageTasks = document.createElement('div');
    pageTasks.className = 'mobile-menu-page mobile-page-tasks';
    const taskInner = document.createElement('div');
    taskInner.className = 'mobile-task-inner';
    taskInner.innerHTML = `
      <div class="notify-dropdown-header mobile-task-header">
        <span class="notify-dropdown-title">多任务中心</span>
        <span class="task-header-actions">
          <span class="task-count-pill" id="mobileTaskCount">0 / 3</span>
          <span class="notify-mark-read task-clear-all" id="mobileTaskClearAll" style="display: none;">全部关闭</span>
        </span>
      </div>
      <div class="notify-dropdown-body mobile-task-list" id="mobileTaskList">
        <div class="notify-empty-tip">暂无后台任务</div>
      </div>
    `;
    pageTasks.appendChild(taskInner);

    // 第二页（中页，默认打开）：更多菜单
    const pageMore = document.createElement('div');
    pageMore.className = 'mobile-menu-page mobile-page-more';
    const innerContent = document.createElement('div');
    innerContent.className = 'mobile-menu-inner';
    innerContent.innerHTML = desktopDropdown.innerHTML;
    pageMore.appendChild(innerContent);

    // 第三页（右页）：通知中心
    const pageNotify = document.createElement('div');
    pageNotify.className = 'mobile-menu-page mobile-page-notify';
    const notifyInner = document.createElement('div');
    notifyInner.className = 'mobile-notify-inner';
    notifyInner.innerHTML = `
      <div class="notify-dropdown-header mobile-notify-header">
        <span class="notify-dropdown-title">通知中心</span>
        <span class="notify-mark-read" onclick="if(window.markAllNoticesRead) window.markAllNoticesRead(event)">全部已读</span>
      </div>
      <div class="notify-dropdown-body mobile-notify-list" id="mobileNotifyList">
        <div class="notify-empty-tip">正在加载公告...</div>
      </div>
    `;
    pageNotify.appendChild(notifyInner);

    menuTrack.appendChild(pageTasks);
    menuTrack.appendChild(pageMore);
    menuTrack.appendChild(pageNotify);
    viewport.appendChild(menuTrack);

    // 底部三页指示点
    const paginationEl = document.createElement('div');
    paginationEl.className = 'mobile-menu-pagination';
    paginationEl.innerHTML = `
      <span class="mobile-page-dot" data-page="0" aria-label="多任务中心">
        <i class="task-badge mobile-dot-badge" id="mobileTaskBadge"></i>
      </span>
      <span class="mobile-page-dot active" data-page="1" aria-label="更多菜单"></span>
      <span class="mobile-page-dot" data-page="2" aria-label="通知中心">
        <i class="notify-badge mobile-dot-badge" id="mobileNotifyBadge"></i>
      </span>
    `;

    mobileMenuWrapper.appendChild(viewport);
    mobileMenuWrapper.appendChild(paginationEl);
    bottomNav.prepend(mobileMenuWrapper); // 插至最前
    
    const navLinks = bottomNav.querySelectorAll('.nav-main-links > a');
    let startX = 0, startY = 0, currentX = 0, currentY = 0;
    let isDragging = false, isMenuOpen = false, isNavLinkTouched = false;
    let gestureMode = null; // null | 'vertical' | 'horizontal' | 'scroll'
    let currentPage = 1; // 0: 多任务中心, 1: 更多菜单, 2: 通知中心
    const getMinPage = () => (typeof isMultitaskEnabled === 'function' && !isMultitaskEnabled()) ? 1 : 0;
    const maxPage = 2;
    let maxMenuHeight = 0, currentHeight = 0, touchStartTime = 0;
    let didMoveSignificantly = false;
    
    // 同步左右侧功能页高度与更多菜单页一致，保持左右平移高度稳定
    function syncSidePagesHeight() {
      const moreH = innerContent.offsetHeight;
      if (moreH > 0) {
        notifyInner.style.height = `${moreH}px`;
        taskInner.style.height = `${moreH}px`;
      }
    }

    // 获取实际内容的精准高度
    function getMenuMaxHeight() {
      syncSidePagesHeight();
      const paginationH = paginationEl.offsetHeight || 18;
      return innerContent.offsetHeight + paginationH;
    }

    // 切换移动端多页 (0: 多任务中心, 1: 更多菜单, 2: 通知中心；关闭多任务时范围为 1~2)
    function switchMobileMenuPage(pageIdx, animate = true) {
      const prevPage = currentPage;
      const minPage = getMinPage();
      const pageCount = maxPage - minPage + 1;
      currentPage = Math.max(minPage, Math.min(maxPage, Number.isFinite(pageIdx) ? pageIdx : 1));
      if (animate) {
        menuTrack.style.transition = 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)';
      } else {
        menuTrack.style.transition = 'none';
      }
      const visibleIndex = currentPage - minPage;
      menuTrack.style.transform = `translateX(${-visibleIndex * (100 / pageCount)}%)`;
      paginationEl.querySelectorAll('.mobile-page-dot').forEach(dot => {
        dot.classList.toggle('active', parseInt(dot.dataset.page, 10) === currentPage);
      });
      if (currentPage === 0 && typeof window.renderTaskCenter === 'function') {
        window.renderTaskCenter();
      } else if (currentPage === 2 && typeof window.markAllNoticesRead === 'function') {
        window.markAllNoticesRead();
      }
      if (prevPage === 2 && currentPage !== 2 && typeof window.renderNoticeCenter === 'function') {
        setTimeout(() => {
          if (currentPage !== 2) window.renderNoticeCenter();
        }, 300);
      }
    }

    window.syncMobileMultitaskState = (enabled) => {
      if (!enabled && currentPage === 0) {
        switchMobileMenuPage(1, false);
      } else {
        switchMobileMenuPage(currentPage, false);
      }
      if (isMenuOpen) {
        maxMenuHeight = getMenuMaxHeight();
        mobileMenuWrapper.style.height = `${maxMenuHeight}px`;
      }
    };

    switchMobileMenuPage(1, false);

    const clearAllBtn = taskInner.querySelector('#mobileTaskClearAll');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof window.clearAllModalTasks === 'function') window.clearAllModalTasks();
      });
    }

    // 点击分页指示点切换页面
    paginationEl.querySelectorAll('.mobile-page-dot').forEach(dot => {
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetPage = parseInt(dot.dataset.page, 10);
        switchMobileMenuPage(targetPage, true);
      });
    });

    // 拦截拖拽释放后的误触点击
    mobileMenuWrapper.addEventListener('click', function(e) {
      if (didMoveSignificantly) {
        e.preventDefault();
        e.stopPropagation();
        didMoveSignificantly = false;
      }
    }, true);

    // 区分日常点击与误判
    navLinks.forEach(link => {
      link.addEventListener('touchstart', () => { isNavLinkTouched = true; }, { passive: true });
      link.addEventListener('touchend', () => { setTimeout(() => isNavLinkTouched = false, 100); });
    });
    
    const isMobileViewport = () => window.matchMedia('(max-width: 767px)').matches;

    // 手势开始
    bottomNav.addEventListener('touchstart', function(e) {
      if (!isMobileViewport()) return;
      if (e.touches.length !== 1) return;
      // 放行桌面端下拉菜单与移动端 AI 输入触发器，避免拦截内部触屏滚动
      if (e.target.closest('.notify-dropdown, .more-dropdown, .mobile-ai-input-trigger')) return;
      // 菜单未展开时，释放按钮原生交互
      if (!isMenuOpen && (e.target.closest('.dropdown-item') || e.target.closest('button'))) return;

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      currentX = startX;
      currentY = startY;
      isDragging = true;
      gestureMode = null;
      didMoveSignificantly = false;
      isNavLinkTouched = false;
      touchStartTime = Date.now();
      
      maxMenuHeight = getMenuMaxHeight();
      currentHeight = isMenuOpen ? maxMenuHeight : 0;
    }, { passive: false });
    
    // 手指滑动 (实时反馈：纵向抽拉展开/收起 + 展开后横向双页平移)
    bottomNav.addEventListener('touchmove', function(e) {
      if (!isDragging || !isMobileViewport() || e.touches.length !== 1) return;
      
      currentX = e.touches[0].clientX;
      currentY = e.touches[0].clientY;
      const diffX = currentX - startX; // 向右划为正，向左划为负
      const diffY = startY - currentY; // 向上划为正，向下划为负

      if (!gestureMode) {
        if (Math.abs(diffX) < 6 && Math.abs(diffY) < 6) return;
        didMoveSignificantly = true;

        // 菜单已展开且横向位移主导时，触发内部双页左右平移
        if (isMenuOpen && Math.abs(diffX) > Math.abs(diffY)) {
          gestureMode = 'horizontal';
          menuTrack.style.transition = 'none';
          bottomNav.classList.add('is-dragging');
        } else {
          // 若当前在通知页且手指在通知列表内纵向滑动，优先允许列表内部滚动
          const scrollList = e.target.closest('.mobile-notify-list, .mobile-task-list');
          if (isMenuOpen && (currentPage === 0 || currentPage === 2) && scrollList && scrollList.scrollHeight > scrollList.clientHeight) {
            const atTop = scrollList.scrollTop <= 0;
            const atBottom = scrollList.scrollTop + scrollList.clientHeight >= scrollList.scrollHeight - 1;
            if ((diffY > 0 && !atBottom) || (diffY < 0 && !atTop)) {
              gestureMode = 'scroll';
              return;
            }
          }
          gestureMode = 'vertical';
          mobileMenuWrapper.style.transition = 'none';
          bottomNav.classList.add('is-dragging');
        }
      }

      if (gestureMode === 'scroll') {
        return;
      }

      if (gestureMode === 'horizontal') {
        e.preventDefault();
        const minPage = getMinPage();
        const pageWidth = viewport.offsetWidth || bottomNav.offsetWidth || 300;
        const baseOffset = -(currentPage - minPage) * pageWidth;
        const minOffset = -(maxPage - minPage) * pageWidth;
        let targetOffset = baseOffset + diffX;
        if (targetOffset > 0) targetOffset = targetOffset * 0.2;
        else if (targetOffset < minOffset) targetOffset = minOffset + (targetOffset - minOffset) * 0.2;
        menuTrack.style.transform = `translateX(${targetOffset}px)`;
        return;
      }
      
      if (gestureMode === 'vertical') {
        let newHeight = currentHeight + diffY;
        
        if (newHeight < 0) {
          newHeight = 0; // 收底硬锁死
        } else if (newHeight > maxMenuHeight) {
          const over = newHeight - maxMenuHeight;
          newHeight = maxMenuHeight + over * 0.2; // 抽拉过头时的顶部物理阻尼
        }
        
        if (Math.abs(diffY) > 5) e.preventDefault(); // 阻断页面本体滑动乱跳
        
        if (newHeight >= 0) {
          mobileMenuWrapper.style.height = `${newHeight}px`;
          mobileMenuWrapper.style.opacity = Math.min(newHeight / (maxMenuHeight * 0.8), 1);
        }
      }
    }, { passive: false });
    
    function openMenu() {
      if (typeof window.closePostTopActionsMenu === 'function') {
        window.closePostTopActionsMenu();
      }
      isMenuOpen = true;
      maxMenuHeight = getMenuMaxHeight();
      mobileMenuWrapper.style.height = `${maxMenuHeight}px`;
      mobileMenuWrapper.style.opacity = '1';
      bottomNav.classList.add('menu-open');
      document.documentElement.style.overflow = 'hidden';
    }

    function closeMenu() {
      isMenuOpen = false;
      mobileMenuWrapper.style.height = '0px';
      mobileMenuWrapper.style.opacity = '0';
      bottomNav.classList.remove('menu-open');
      document.documentElement.style.overflow = '';
      setTimeout(() => {
        if (!isMenuOpen) {
          switchMobileMenuPage(1, false);
        }
      }, 400);
    }

    window.openMobileMoreMenu = openMenu;
    window.closeMobileMoreMenu = closeMenu;
    window.isMobileMoreMenuOpen = () => isMenuOpen;

    bottomNav.addEventListener('click', function(e) {
      const noTouchMobilePointer = window.matchMedia(
        '(max-width: 767px) and (hover: hover) and (pointer: fine)'
      ).matches && navigator.maxTouchPoints === 0;
      if (!noTouchMobilePointer || e.target !== bottomNav) return;

      const navRect = bottomNav.getBoundingClientRect();
      const handleStyle = window.getComputedStyle(bottomNav, '::before');
      const handleWidth = parseFloat(handleStyle.width);
      const handleHeight = parseFloat(handleStyle.height);
      const handleTop = parseFloat(handleStyle.top);
      const handleCenterX = navRect.left + navRect.width / 2;
      const handleTopY = navRect.top + handleTop;

      if (
        e.clientX < handleCenterX - handleWidth / 2 ||
        e.clientX > handleCenterX + handleWidth / 2 ||
        e.clientY < handleTopY ||
        e.clientY > handleTopY + handleHeight
      ) return;

      e.preventDefault();
      if (isMenuOpen) {
        closeMenu();
      } else {
        openMenu();
      }
    });

    // 释放判断 (回弹动画)
    bottomNav.addEventListener('touchend', function() {
      if (!isDragging) return;
      isDragging = false;
      bottomNav.classList.remove('is-dragging');

      const touchDuration = Math.max(Date.now() - touchStartTime, 1);

      if (gestureMode === 'scroll') {
        gestureMode = null;
        return;
      }

      if (gestureMode === 'horizontal') {
        const minPage = getMinPage();
        const diffX = currentX - startX;
        const pageWidth = viewport.offsetWidth || bottomNav.offsetWidth || 300;
        const velocityX = Math.abs(diffX) / touchDuration;
        const shouldSwitch = Math.abs(diffX) > pageWidth / 4 || velocityX > 0.35;
        let targetPage = currentPage;
        if (shouldSwitch) {
          if (diffX > 0 && currentPage > minPage) targetPage = currentPage - 1;
          else if (diffX < 0 && currentPage < maxPage) targetPage = currentPage + 1;
        }
        switchMobileMenuPage(targetPage, true);
        gestureMode = null;
        return;
      }
      
      const diff = startY - currentY;
      const velocity = diff / touchDuration; // 滑动速率判断
      
      let shouldOpen = isMenuOpen;
      
      if (!isMenuOpen) {
        if (velocity > 0.4 || diff > maxMenuHeight / 3) shouldOpen = true; 
      } else {
        if (velocity < -0.4 || diff < -maxMenuHeight / 3) shouldOpen = false;
      }
      
      // 容错：当成极其快速的小点击时放弃手势接管
      if (Math.abs(diff) < 10 && touchDuration < 200) {
        shouldOpen = isMenuOpen;
      }
      
      mobileMenuWrapper.style.transition = '';
      void mobileMenuWrapper.offsetHeight;
      
      if (shouldOpen && !isNavLinkTouched) {
        openMenu();
      } else {
        closeMenu();
      }
      gestureMode = null;
    });
    
    // 点击非底栏区域时自动关合
    document.addEventListener('click', function(e) {
      if (e.target && e.target.isConnected === false) return;
      if (isMenuOpen && !bottomNav.contains(e.target)) closeMenu();
    });
    
    // 菜单内子链接控制
    mobileMenuWrapper.querySelectorAll('.dropdown-item').forEach(item => {
      item.addEventListener('click', function(e) {
        if (didMoveSignificantly) return;
        const targetUrl = this.getAttribute('href');
        // 排除脚本执行类链接或空锚点（如网站设置弹窗）
        if (targetUrl && !targetUrl.startsWith('javascript:') && !targetUrl.startsWith('#')) {
          const isExternal = this.target === '_blank' || targetUrl.startsWith('http');
          if (!isExternal) {
            e.preventDefault();
            closeMenu();
            window.navigateTo(targetUrl);
            return;
          }
        }
        closeMenu();
      });
    });

    // 若公告数据已就绪，立即渲染到移动端通知列表
    if (typeof window.renderNoticeCenter === 'function') {
      window.renderNoticeCenter();
    }
    if (typeof window.renderTaskCenter === 'function') {
      window.renderTaskCenter();
    }
  }

  // 初始化原生通知开关状态
  const notifyToggle = document.getElementById('nativeNotificationToggle');
  if (notifyToggle) {
    // 只有当 localStorage 为 true 且 浏览器权限确实为 granted 时，UI才显示开启
    // 这样如果用户在浏览器层面清理了权限，网页开关也会自动变回关闭
    notifyToggle.checked = isNativeNotificationEnabled();
  }
};

document.addEventListener('DOMContentLoaded', window.initMobileMoreMenu);

/* ========== 自定义右键菜单逻辑 ========== */

let customMenuInstance = null;
const CUSTOM_MENU_KEY = 'setting_custom_context_menu_enabled';

// 获取菜单设置，默认启用 (true)
function getCustomMenuSetting() {
    // localStorage 存储的是字符串 'true' 或 'false'
    const setting = localStorage.getItem(CUSTOM_MENU_KEY);
    // 如果没有设置，默认为 true
    return setting === null ? true : setting === 'true';
}

// 初始化菜单实例并根据设置挂载/卸载
function initCustomRightClickMenu() {
    // 检查 CustomRightClickMenu 类是否可用 (来自 CRCMenu.js)
    if (typeof CustomRightClickMenu === 'undefined') {
        console.warn('CRCMenu.js 未加载或类名不正确。');
        return;
    }

    // 实例化菜单（CustomRightClickMenu是单例模式）
    if (!customMenuInstance) {
        // 确保 Web Component 已定义（CRCMenu.js 应该自行注册）
        if (!customElements.get('custom-right-click-menu')) {
             customElements.define('custom-right-click-menu', CustomRightClickMenu);
        }
        customMenuInstance = new CustomRightClickMenu({});
        // 将 Web Component 添加到 body 中
        document.body.appendChild(customMenuInstance);
    }
    
    // 检查设置，决定是 mount 还是 unmount
    const isEnabled = getCustomMenuSetting();
    if (isEnabled) {
        customMenuInstance.mount();
    } else {
        customMenuInstance.unmount();
    }
}

// 设置页面加载时，将设置状态反映到 UI 上
function loadCustomRightClickMenuSetting() {
    const toggleEl = document.getElementById('customRightClickMenuToggle');
    if (toggleEl) {
        toggleEl.checked = getCustomMenuSetting();
    }
}

// 设置开关的 onChange 事件处理函数 (在 settings.html 中调用)
window.toggleCustomRightClickMenu = function() {
    const toggleEl = document.getElementById('customRightClickMenuToggle');
    if (!toggleEl) return;

    const isChecked = toggleEl.checked;
    
    // 1. 保存设置到 localStorage
    localStorage.setItem(CUSTOM_MENU_KEY, isChecked);
    
    // 2. 实时应用设置
    if (customMenuInstance) {
        if (isChecked) {
            customMenuInstance.mount();
            showToast("自定义右键菜单：已启用");
        } else {
            customMenuInstance.unmount();
            if (window.ObjectContextMenu && typeof window.ObjectContextMenu.close === 'function') {
                window.ObjectContextMenu.close(true);
            }
            showToast("自定义右键菜单：已禁用");
        }
    } else {
         // 如果实例还未创建，则初始化它
         initCustomRightClickMenu();
    }
};

// 在 DOM 加载完成后，初始化自定义菜单并在设置页面加载 UI 状态
document.addEventListener('DOMContentLoaded', function() {
    // 初始化自定义右键菜单（所有页面）
    initCustomRightClickMenu();
    
    // 如果在设置页面，加载设置状态
    if (document.title.includes('设置')) {
        loadCustomRightClickMenuSetting();
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const l2dToggle = document.getElementById('live2dToggle');
    if (l2dToggle) {
      l2dToggle.checked = isLive2DEnabled();
    }
});

/* ========== 下拉菜单通用逻辑 ========== */
const FONT_KEY = 'setting_font_mode';

// 1. 初始化逻辑 (页面加载时执行)
document.addEventListener('DOMContentLoaded', () => {
  // --- 字体选择器初始化 ---
  const fontWrapper = document.getElementById('fontSelectComponent');
  if (fontWrapper) {
    initCustomSelect(fontWrapper, FONT_KEY, (mode) => {
      applyFontMode(mode);
      showToast(`字体已切换`);
    });
  } else {
    // 如果不在设置页，仅应用字体
    const savedMode = localStorage.getItem(FONT_KEY) || 'sans';
    applyFontMode(savedMode);
  }
});

// 2. 通用自定义 Select 组件初始化
let activeCustomSelect = null;
let customSelectGlobalBound = false;

let cachedSelectSpringEasing = null;

function buildSpringEasing() {
  if (cachedSelectSpringEasing) return cachedSelectSpringEasing;
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function' || !CSS.supports('transition-timing-function', 'linear(0, 1)')) {
    cachedSelectSpringEasing = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
    return cachedSelectSpringEasing;
  }

  const mass = 1;
  const stiffness = 320;
  const damping = 22;
  const durationSec = 0.42;
  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const omegaD = omega0 * Math.sqrt(Math.max(0.0001, 1 - zeta * zeta));
  const samples = 60;
  const points = [];

  for (let i = 0; i < samples; i++) {
    if (i === 0) {
      points.push('0');
      continue;
    }
    if (i === samples - 1) {
      points.push('1');
      continue;
    }
    const t = (i / (samples - 1)) * durationSec;
    const decay = Math.exp(-zeta * omega0 * t);
    const val = 1 - decay * (Math.cos(omegaD * t) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * t));
    points.push(val.toFixed(4));
  }

  cachedSelectSpringEasing = `linear(${points.join(', ')})`;
  return cachedSelectSpringEasing;
}

function isCustomSelectMotionDisabled() {
  return (
    document.documentElement.classList.contains('disable-animation') ||
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (typeof window.getPerformanceTier === 'function' &&
      window.getPerformanceTier() === 'efficiency' &&
      typeof window.getSiteMode === 'function' &&
      window.getSiteMode() === 'performance')
  );
}

window.closeActiveCustomSelect = function(immediate = false) {
  if (activeCustomSelect && typeof activeCustomSelect.close === 'function') {
    activeCustomSelect.close(immediate);
    return true;
  }
  return false;
};

function bindCustomSelectGlobals() {
  if (customSelectGlobalBound) return;
  customSelectGlobalBound = true;

  document.addEventListener('click', (e) => {
    if (!activeCustomSelect) return;
    if (performance.now() - (activeCustomSelect.openedAt || 0) < 80) return;
    const { wrapper, optionsContainer, close } = activeCustomSelect;
    if (wrapper.contains(e.target) || optionsContainer.contains(e.target)) return;
    close(false);
  });

  document.addEventListener('keydown', (e) => {
    if (!activeCustomSelect) return;
    const { optionsContainer, options, trigger, close } = activeCustomSelect;

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(false);
      if (trigger && typeof trigger.focus === 'function') {
        trigger.focus({ preventScroll: true });
      }
      return;
    }

    if (e.key === 'Tab') {
      close(false);
      return;
    }

    if (!options.length) return;
    const currentIdx = options.indexOf(document.activeElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % options.length;
      options[nextIdx].focus({ preventScroll: true });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = currentIdx <= 0 ? options.length - 1 : currentIdx - 1;
      options[prevIdx].focus({ preventScroll: true });
    } else if (e.key === 'Home') {
      e.preventDefault();
      options[0].focus({ preventScroll: true });
    } else if (e.key === 'End') {
      e.preventDefault();
      options[options.length - 1].focus({ preventScroll: true });
    } else if ((e.key === 'Enter' || e.key === ' ') && optionsContainer.contains(document.activeElement)) {
      e.preventDefault();
      document.activeElement.click();
    }
  });

  window.addEventListener('resize', () => {
    if (activeCustomSelect) activeCustomSelect.close(true);
  });

  document.addEventListener('scroll', (e) => {
    if (!activeCustomSelect) return;
    if (performance.now() - (activeCustomSelect.openedAt || 0) < 180) return;
    const target = e.target;
    if (target && activeCustomSelect.optionsContainer.contains(target)) return;
    const isRelevantScroll =
      target === document ||
      target === document.documentElement ||
      target === document.body ||
      (target instanceof Element && target.contains(activeCustomSelect.wrapper));
    if (!isRelevantScroll) return;
    activeCustomSelect.close(false);
  }, true);

  window.addEventListener('satin-modal-close', (e) => {
    if (!activeCustomSelect) return;
    const closingModal = e && e.detail && e.detail.modal;
    if (!closingModal || closingModal.contains(activeCustomSelect.wrapper)) {
      activeCustomSelect.close(true);
    }
  });
}

function initCustomSelect(wrapper, storageKey, callback, initialValue = null) {
  if (!wrapper || wrapper.dataset.customSelectInit === 'true') return;

  const trigger = wrapper.querySelector('.custom-select-trigger');
  const triggerText = wrapper.querySelector('.selected-value');
  const optionsContainer = wrapper.querySelector('.custom-options');
  const options = Array.from(wrapper.querySelectorAll('.custom-option'));
  if (!trigger || !triggerText || !optionsContainer) return;

  wrapper.dataset.customSelectInit = 'true';
  bindCustomSelectGlobals();

  // 规范化触发器双箭头图标
  let arrowEl = trigger.querySelector('.arrow');
  if (!arrowEl) {
    arrowEl = document.createElement('div');
    arrowEl.className = 'arrow';
    trigger.appendChild(arrowEl);
  }
  arrowEl.setAttribute('aria-hidden', 'true');
  if (!arrowEl.querySelector('.select-chevron-icon')) {
    arrowEl.innerHTML = '<svg class="select-chevron-icon" viewBox="0 0 12 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6L6 3L9 6"/><path d="M3 10L6 13L9 10"/></svg>';
  }

  const getOptionLabel = (opt) => {
    const labelEl = opt.querySelector('.custom-option-label');
    return (labelEl ? labelEl.textContent : opt.textContent).trim();
  };

  // 规范化选项结构与对勾图标
  options.forEach(opt => {
    if (!opt.querySelector('.custom-option-label')) {
      const labelText = opt.textContent.trim();
      const labelSpan = document.createElement('span');
      labelSpan.className = 'custom-option-label';
      labelSpan.textContent = labelText;
      opt.textContent = '';
      opt.appendChild(labelSpan);
    }
    if (!opt.querySelector('.select-check-icon')) {
      const checkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      checkSvg.setAttribute('class', 'select-check-icon');
      checkSvg.setAttribute('aria-hidden', 'true');
      checkSvg.setAttribute('viewBox', '0 0 16 16');
      checkSvg.setAttribute('fill', 'none');
      checkSvg.setAttribute('stroke', 'currentColor');
      checkSvg.setAttribute('stroke-width', '2.3');
      checkSvg.setAttribute('stroke-linecap', 'round');
      checkSvg.setAttribute('stroke-linejoin', 'round');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M3.5 8.5L6.5 11.5L12.5 4.5');
      checkSvg.appendChild(path);
      opt.appendChild(checkSvg);
    }
    opt.setAttribute('role', 'option');
    opt.setAttribute('tabindex', '-1');
  });

  trigger.setAttribute('role', 'button');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  optionsContainer.setAttribute('role', 'listbox');

  wrapper._optionsEl = optionsContainer;
  optionsContainer._selectWrapper = wrapper;

  // 读取当前设置
  const savedValue = storageKey ? localStorage.getItem(storageKey) : initialValue;

  // 更新 UI 显示状态
  let found = false;
  options.forEach(opt => {
    if (savedValue && opt.dataset.value === savedValue) {
      opt.classList.add('selected');
      opt.setAttribute('aria-selected', 'true');
      triggerText.textContent = getOptionLabel(opt);
      found = true;
    } else if (!savedValue) {
      const isSelected = opt.classList.contains('selected');
      opt.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    } else {
      opt.classList.remove('selected');
      opt.setAttribute('aria-selected', 'false');
    }
  });

  if (!found && !savedValue) {
    const defaultSel = wrapper.querySelector('.custom-option.selected') || options[0];
    if (defaultSel) {
      defaultSel.classList.add('selected');
      defaultSel.setAttribute('aria-selected', 'true');
      triggerText.textContent = getOptionLabel(defaultSel);
    }
  }

  let openTimer = null;
  let closeTimer = null;
  let selectTimer = null;
  let currentAnim = null;
  let currentFadeAnim = null;
  let isClosing = false;

  const cancelAnimations = () => {
    if (currentAnim) {
      try { currentAnim.cancel(); } catch (e) {}
      currentAnim = null;
    }
    if (currentFadeAnim) {
      try { currentFadeAnim.cancel(); } catch (e) {}
      currentFadeAnim = null;
    }
    if (typeof optionsContainer.getAnimations === 'function') {
      optionsContainer.getAnimations().forEach(a => {
        try { a.cancel(); } catch (e) {}
      });
    }
  };

  const clearTimers = () => {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    clearTimeout(selectTimer);
    openTimer = null;
    closeTimer = null;
    selectTimer = null;
  };

  const finalizeClose = () => {
    clearTimers();
    cancelAnimations();
    isClosing = false;
    optionsContainer.classList.remove('is-portal', 'is-open', 'is-closing');
    optionsContainer.style.height = '';
    optionsContainer.style.left = '';
    optionsContainer.style.top = '';
    optionsContainer.style.transformOrigin = '';
    optionsContainer.style.opacity = '';
    optionsContainer.style.transform = '';
    optionsContainer.style.filter = '';
    optionsContainer.style.overflowY = '';
    options.forEach(o => o.classList.remove('is-selecting'));

    if (wrapper.isConnected) {
      wrapper.appendChild(optionsContainer);
    } else {
      optionsContainer.remove();
    }
  };

  const closeSelect = (immediate = false) => {
    clearTimers();
    cancelAnimations();
    wrapper.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
    if (activeCustomSelect === controller) {
      activeCustomSelect = null;
    }

    if (optionsContainer.parentNode !== document.body) {
      return;
    }

    if (immediate || isCustomSelectMotionDisabled()) {
      finalizeClose();
      return;
    }

    isClosing = true;
    optionsContainer.style.height = `${optionsContainer.offsetHeight}px`;
    optionsContainer.style.overflowY = 'hidden';
    optionsContainer.classList.remove('is-open');
    optionsContainer.classList.add('is-closing');

    if (typeof optionsContainer.animate === 'function') {
      currentAnim = optionsContainer.animate(
        [
          { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' },
          { opacity: 0, filter: 'blur(10px)', transform: 'scale(0.92)' }
        ],
        {
          duration: 180,
          easing: 'cubic-bezier(0.4, 0, 1, 1)',
          fill: 'forwards'
        }
      );
      currentAnim.onfinish = () => {
        finalizeClose();
      };
      closeTimer = setTimeout(finalizeClose, 260);
    } else {
      closeTimer = setTimeout(finalizeClose, 200);
    }
  };

  const openSelect = () => {
    clearTimers();
    cancelAnimations();
    isClosing = false;

    if (activeCustomSelect && activeCustomSelect !== controller) {
      activeCustomSelect.close(true);
    }
    controller.openedAt = performance.now();
    activeCustomSelect = controller;

    optionsContainer.classList.remove('is-closing', 'is-open');
    optionsContainer.style.height = 'auto';
    optionsContainer.style.opacity = '';
    optionsContainer.style.transform = '';
    optionsContainer.style.filter = '';
    optionsContainer.style.overflowY = 'hidden';
    optionsContainer.classList.add('is-portal');
    document.body.appendChild(optionsContainer);

    wrapper.classList.add('open');
    trigger.setAttribute('aria-expanded', 'true');

    const triggerRect = trigger.getBoundingClientRect();
    const rawHeight = optionsContainer.scrollHeight;
    const maxAllowedHeight = Math.max(120, window.innerHeight - 24);
    const targetHeight = Math.min(rawHeight, maxAllowedHeight);
    const targetWidth = optionsContainer.offsetWidth;

    const left = Math.min(
      window.innerWidth - 12 - targetWidth,
      Math.max(12, triggerRect.right + 6 - targetWidth)
    );

    let top = triggerRect.top - 6;
    if (top + targetHeight > window.innerHeight - 12) {
      top = Math.max(12, window.innerHeight - 12 - targetHeight);
    }

    const originX = Math.round(Math.max(16, triggerRect.right - left - 14));
    const originY = Math.round(Math.max(16, Math.min(40, triggerRect.top + triggerRect.height / 2 - top)));

    optionsContainer.style.left = `${left}px`;
    optionsContainer.style.top = `${top}px`;
    optionsContainer.style.transformOrigin = `${originX}px ${originY}px`;

    if (isCustomSelectMotionDisabled() || typeof optionsContainer.animate !== 'function') {
      optionsContainer.style.height = rawHeight > maxAllowedHeight ? `${targetHeight}px` : 'auto';
      if (rawHeight > maxAllowedHeight) {
        optionsContainer.style.overflowY = 'auto';
      }
      optionsContainer.classList.add('is-open');
      return;
    }

    const firstOption = options[0];
    const rowH = Math.min(targetHeight, firstOption ? (firstOption.offsetHeight + 12) : 52);

    optionsContainer.classList.add('is-open');
    optionsContainer.style.height = `${targetHeight}px`;

    const settleHeight = () => {
      if (!wrapper.classList.contains('open')) return;
      if (rawHeight > maxAllowedHeight) {
        optionsContainer.style.height = `${targetHeight}px`;
        optionsContainer.style.overflowY = 'auto';
      } else {
        optionsContainer.style.height = 'auto';
      }
    };

    try {
      currentAnim = optionsContainer.animate(
        [
          { transform: 'scale(0.55)', height: `${rowH}px` },
          { transform: 'scale(1)', height: `${targetHeight}px` }
        ],
        {
          duration: 420,
          easing: buildSpringEasing(),
          fill: 'none'
        }
      );
      currentFadeAnim = optionsContainer.animate(
        [
          { opacity: 0 },
          { opacity: 1 }
        ],
        {
          duration: 160,
          easing: 'ease-out',
          fill: 'none'
        }
      );

      currentAnim.onfinish = () => {
        currentAnim = null;
        settleHeight();
      };
      currentFadeAnim.onfinish = () => {
        currentFadeAnim = null;
      };
      openTimer = setTimeout(settleHeight, 440);
    } catch (e) {
      settleHeight();
    }
  };

  const controller = {
    wrapper,
    trigger,
    optionsContainer,
    options,
    openedAt: 0,
    close: closeSelect
  };

  // 点击触发器：切换开关
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (wrapper.classList.contains('open')) {
      closeSelect(false);
    } else {
      openSelect();
    }
  });

  // 键盘操作触发器
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      if (!wrapper.classList.contains('open')) {
        openSelect();
        const focusTarget = optionsContainer.querySelector('.custom-option.selected') || options[0];
        if (focusTarget) focusTarget.focus({ preventScroll: true });
      }
    }
  });

  // 阻止菜单容器内部点击与触屏/滚轮滚动穿透到底层弹窗或页面
  optionsContainer.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  optionsContainer.addEventListener('touchmove', (e) => {
    e.stopPropagation();
    if (optionsContainer.scrollHeight <= optionsContainer.clientHeight + 1) {
      e.preventDefault();
    }
  }, { passive: false });

  optionsContainer.addEventListener('wheel', (e) => {
    e.stopPropagation();
    if (optionsContainer.scrollHeight <= optionsContainer.clientHeight + 1) {
      e.preventDefault();
    }
  }, { passive: false });

  // 点击选项
  options.forEach(option => {
    option.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isClosing) return;

      if (option.classList.contains('selected')) {
        closeSelect(false);
        return;
      }

      options.forEach(o => {
        o.classList.remove('selected', 'is-selecting');
        o.setAttribute('aria-selected', 'false');
      });
      option.classList.add('selected', 'is-selecting');
      option.setAttribute('aria-selected', 'true');
      triggerText.textContent = getOptionLabel(option);

      const val = option.dataset.value;
      if (storageKey) localStorage.setItem(storageKey, val);

      if (typeof callback === 'function') {
        callback(val);
      }

      clearTimeout(selectTimer);
      selectTimer = setTimeout(() => {
        closeSelect(false);
      }, isCustomSelectMotionDisabled() ? 0 : 120);
    });
  });
}

// 应用字体变量
function applyFontMode(mode) {
  const root = document.documentElement;
  if (mode === 'serif') {
    root.style.setProperty('--global-font', 'var(--font-serif)');
    root.style.setProperty('--font-variation', 'normal');
  } else if (mode === 'system') {
    // 应用系统字体变量
    root.style.setProperty('--global-font', 'var(--font-system)');
    root.style.setProperty('--font-variation', 'normal');
  } else {
    // 默认为 sans
    root.style.setProperty('--global-font', 'var(--font-sans)');
    root.style.setProperty('--font-variation', "'ROND' 100");
  }
}

/* ========== 主题色切换逻辑 ========== */
const THEME_COLOR_KEY = 'setting_theme_color';

// 预设颜色值 (格式: [浅色模式Hex, 深色模式Hex])
// 默认蓝: #007aff, #0a84ff
const THEME_PRESETS = {
  'default': ['#007aff', '#0a84ff'], // 默认蓝
  'purple':  ['#AF52DE', '#BF5AF2'], // 霓虹紫
  'pink':    ['#FF2D55', '#FF375F'], // 活力粉
  'orange':  ['#FF9500', '#FF9F0A'], // 暖阳橙
  'green':   ['#34C759', '#30D158'], // 薄荷绿
  'cyan':    ['#00C7BE', '#59DAC6']  // 青色
};

// 初始化逻辑 (页面加载时执行)
document.addEventListener('DOMContentLoaded', () => {
  // 无论在哪个页面，都要应用当前保存的主题色
  const savedColorKey = localStorage.getItem(THEME_COLOR_KEY) || 'default';
  applyThemeColor(savedColorKey);

  // 如果在设置页面，初始化选择器 UI
  const selectorWrapper = document.getElementById('themeColorSelector');
  if (selectorWrapper) {
    initThemeColorSelector(selectorWrapper, savedColorKey);
  }
});

// 核心功能：应用主题色变量
function applyThemeColor(key) {
  const colors = THEME_PRESETS[key] || THEME_PRESETS['default'];
  const root = document.documentElement;
  
  // 使用 CSS 的 light-dark() 函数
  // 注意：需要浏览器支持 CSS Color Module Level 5，现代浏览器均已支持
  const colorValue = `light-dark(${colors[0]}, ${colors[1]})`;
  
  root.style.setProperty('--primary-color', colorValue);
}

// 初始化 UI
function initThemeColorSelector(wrapper, currentKey) {
  // 清空现有内容（防止重复初始化）
  wrapper.replaceChildren();

  // 遍历预设生成色块
  for (const [key, colors] of Object.entries(THEME_PRESETS)) {
    const swatch = document.createElement('div');
    swatch.className = 'color-swatch';
    swatch.dataset.key = key;
    
    // 为了让色块在UI上好看，我们取深色模式的颜色作为背景展示，或者做一个简单的渐变
    swatch.style.background = colors[0]; 
    swatch.title = key; // 简单的提示

    // 标记当前选中项
    if (key === currentKey) {
      swatch.classList.add('selected');
    }

    // 点击事件
    swatch.addEventListener('click', () => {
      // 移除其他选中状态
      wrapper.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
      // 选中当前
      swatch.classList.add('selected');
      // 保存设置
      localStorage.setItem(THEME_COLOR_KEY, key);
      // 立即应用
      applyThemeColor(key);
      // 提示
      // 简单的中文映射
      const nameMap = {
        'default': '默认蓝', 'purple': '霓虹紫', 'pink': '活力粉',
        'orange': '暖阳橙', 'green': '薄荷绿', 'cyan': '青色'
      };
      showToast(`主题色已切换为：${nameMap[key] || key}`);
    });

    wrapper.appendChild(swatch);
  }
}

// AI 对话核心组件引导加载（延后至首屏完成后）
window.runAfterPageLoad(function loadAiChatWidget() {
  if (document.querySelector('script[src*="/AiChatWidget.js"]')) return;
  const script = document.createElement('script');
  script.src = '/src/script/components/AiChatWidget.js';
  script.async = true;
  document.head.appendChild(script);
}, 200);

// 游戏控制器模块引导加载（延后至首屏完成后）
window.runAfterPageLoad(function loadGamepadManager() {
  if (window.SatinGamepad || document.getElementById('satin-gamepad-script')) return;
  const script = document.createElement('script');
  script.id = 'satin-gamepad-script';
  script.src = '/src/script/components/GamepadManager.js';
  script.async = true;
  document.head.appendChild(script);
}, 500);

document.addEventListener('DOMContentLoaded', () => {
  const hdrToggle = document.getElementById('hdrModeToggle');
  if (hdrToggle) {
    // 检查 localStorage，默认为 'false' (关闭)
    const isHDREnabled = localStorage.getItem('enableHDR') === 'true';
    hdrToggle.checked = isHDREnabled;
  }
});

// 切换 HDR 模式函数
function toggleHDRMode() {
  const hdrToggle = document.getElementById('hdrModeToggle');
  if (!hdrToggle) return;
  const isChecked = hdrToggle.checked;
  localStorage.setItem('enableHDR', isChecked);

  // 如果有 toast 函数，提示用户
  if (typeof showToast === 'function') {
    showToast(isChecked ? 'HDR 模式 (AVIF)：已开启，正在刷新...' : 'HDR 模式 (WEBP)：已关闭，正在刷新...');
  }
  setTimeout(() => location.reload(), 800);
}

/* ========== 颜色模式切换逻辑 (Light/System/Dark) ========== */
const THEME_MODE_KEY = 'setting_theme_mode';

// 核心应用函数
function applyThemeMode(mode) {
  const root = document.documentElement;
  const metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  // 移除之前的属性
  root.removeAttribute('data-theme');

  if (mode === 'light') {
    root.setAttribute('data-theme', 'light');
    if (metaColorScheme) metaColorScheme.setAttribute('content', 'light');
    // 如果有 light-dark() CSS 支持，这会强制触发 light 颜色
  } else if (mode === 'dark') {
    root.setAttribute('data-theme', 'dark');
    if (metaColorScheme) metaColorScheme.setAttribute('content', 'dark');
  } else {
    // System 模式：移除 data-theme 属性，CSS 中的 color-scheme: light dark 会自动生效
    // 并自动清理 localStorage 以保持“跟随系统”的逻辑
    if (metaColorScheme) metaColorScheme.setAttribute('content', 'light dark');
    localStorage.removeItem(THEME_MODE_KEY); 
  }
}

// 初始化逻辑
document.addEventListener('DOMContentLoaded', () => {
  // 读取当前设置（默认为 null，即 System）
  const savedMode = localStorage.getItem(THEME_MODE_KEY) || 'system';
  
  // 立即应用（其实为了防止闪烁，applyThemeMode 最好在 head script 中也同步执行一次，但这里放在 DOMLoaded 统一管理）
  if (savedMode !== 'system') {
      applyThemeMode(savedMode);
  }

  // 如果存在 UI 控件（设置页面），则初始化交互
  const control = document.getElementById('themeModeControl');
  if (control) {
    const buttons = control.querySelectorAll('button');
    
    // 更新 UI 选中状态
    buttons.forEach(btn => {
      if (btn.dataset.value === savedMode) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }

      // 绑定点击事件
      btn.addEventListener('click', () => {
        // 视觉切换
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        // 逻辑应用
        const selectedMode = btn.dataset.value;
        
        if (selectedMode === 'system') {
          localStorage.removeItem(THEME_MODE_KEY);
          showToast('已切换为：跟随系统');
        } else {
          localStorage.setItem(THEME_MODE_KEY, selectedMode);
          const text = selectedMode === 'light' ? '明亮模式' : '深色模式';
          showToast(`已切换为：${text}`);
        }
        
        applyThemeMode(selectedMode);
      });
    });
  }
});

(function preApplyTheme() {
    const saved = localStorage.getItem('setting_theme_mode');
    if (saved) {
        document.documentElement.setAttribute('data-theme', saved);
    }
})();

/* ========== 导航栏自动隐藏 ========== */
const AUTOHIDE_NAV_KEY = 'setting_autohide_nav_enabled';

function isAutoHideNavEnabled() {
  return localStorage.getItem(AUTOHIDE_NAV_KEY) === 'true'; // 默认 false
}

// 切换开关（供 settings.html 调用）
window.toggleAutoHideNav = function() {
  const checkbox = document.getElementById('autoHideNavToggle');
  const enabled = checkbox.checked;
  localStorage.setItem(AUTOHIDE_NAV_KEY, enabled);

  // 如果关闭了该功能，立即移除隐藏类，确保导航栏显示出来
  if (!enabled) {
    const nav = document.querySelector('.bottom-nav');
    if (nav) nav.classList.remove('nav-hidden');
  }

  showToast(enabled ? "自动隐藏导航栏：已启用" : "自动隐藏导航栏：已禁用");
};

// 页面加载时自动应用 checkbox 状态
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('autoHideNavToggle');
  if (toggle) {
    toggle.checked = isAutoHideNavEnabled();
  }
});

/* ========== 统一通知系统逻辑 (Native + In-App) ========== */
const NATIVE_NOTIFY_KEY = 'setting_native_notifications_enabled';

// 判断是否可以使用原生通知 (设置开启且浏览器已授权)
function isNativeNotificationEnabled() {
  const setting = localStorage.getItem(NATIVE_NOTIFY_KEY);
  return setting === 'true' && ("Notification" in window) && Notification.permission === 'granted';
}

// 发送原生通知的底层函数
function _sendNativeImplementation(title, options = {}, url = null) {
  const defaultOptions = {
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    vibrate: [200, 100, 200],
    ...options
  };

  try {
    const notification = new Notification(title, defaultOptions);
    notification.onclick = function(event) {
      event.preventDefault();
      notification.close();
      if (url) {
        window.open(url, '_blank');
      } else {
        window.focus();
      }
    };
  } catch (e) {
    console.warn("发送原生通知失败:", e);
  }
}

// 发送应用内通知 (In-App) 的底层函数
function _sendInAppImplementation(title, options = {}, url = null) {
  // 查找或创建容器
  let container = document.querySelector('.notification-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'notification-container';
    document.body.appendChild(container);
  }

  // 创建卡片
  const card = document.createElement('div');
  card.className = 'satin-notify-card'; // 初始状态在 CSS 中定义为 max-height: 0
  
  // 默认图标
  const iconSrc = options.icon || '/favicon.ico';
  
  card.innerHTML = `
    <img src="${iconSrc}" class="notify-icon" alt="icon">
    <div class="notify-content">
      <div class="notify-title">${title}</div>
      <div class="notify-body">${options.body || ''}</div>
    </div>
    <button class="notify-close" aria-label="Close">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
    </button>
  `;

  // 点击主体跳转
  if (url) {
    card.style.cursor = 'pointer';
    const content = card.querySelector('.notify-content');
    content.addEventListener('click', () => {
       window.open(url, '_blank');
       closeCard();
    });
  }

  // 关闭逻辑
  const closeBtn = card.querySelector('.notify-close');
  const closeCard = () => {
    // 移除 show 类，添加 hiding 类，触发 CSS 中的折叠动画
    card.classList.remove('show');
    card.classList.add('hiding');
    
    // 等待动画结束后从 DOM 移除
    card.addEventListener('transitionend', (e) => {
      // 确保只在 max-height 动画结束时移除，或者任意一个结束均可
      if (e.propertyName === 'max-height' && card.parentElement) {
        card.remove();
      }
    });
    // 设置一个超时移除，防止 transitionend 不触发
    setTimeout(() => {
      if(card.parentElement) card.remove();
    }, 500);
  };

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeCard();
  });

  // 插入到容器最前面
  container.prepend(card);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      card.classList.add('show');
    });
  });

  // 自动消失 (5秒)
  if (!options.requireInteraction) {
    setTimeout(closeCard, 5000);
  }
}

// 统一对外接口：根据设置决定发送方式
window.pushNotification = function(title, options = {}, url = null) {
  if (isNativeNotificationEnabled()) {
    _sendNativeImplementation(title, options, url);
  } else {
    _sendInAppImplementation(title, options, url);
  }
};

// 兼容旧代码调用 (如果有其他地方用了 sendNativeNotification)
window.sendNativeNotification = window.pushNotification;


// 切换开关（供 settings.html 调用）
window.toggleNativeNotifications = function() {
  const checkbox = document.getElementById('nativeNotificationToggle');
  const wantEnabled = checkbox.checked;

  if (wantEnabled) {
    // 尝试开启原生
    if (!("Notification" in window)) {
      showToast("您的浏览器不支持原生通知");
      checkbox.checked = false;
      return;
    }

    if (Notification.permission === "granted") {
      localStorage.setItem(NATIVE_NOTIFY_KEY, 'true');
      showToast("系统原生通知：已启用");
      pushNotification("通知模式已切换", { body: "现在您将收到系统级推送通知。" });
    } else if (Notification.permission !== "denied") {
      Notification.requestPermission().then((permission) => {
        if (permission === "granted") {
          localStorage.setItem(NATIVE_NOTIFY_KEY, 'true');
          showToast("系统原生通知：授权成功");
          pushNotification("通知模式已切换", { body: "现在您将收到系统级推送通知。" });
        } else {
          checkbox.checked = false;
          showToast("授权被拒绝");
        }
      });
    } else {
      checkbox.checked = false;
      showToast("权限曾被拒绝，请在浏览器设置中允许");
    }
  } else {
    // 关闭原生 -> 转为 In-App 模式
    localStorage.setItem(NATIVE_NOTIFY_KEY, 'false');
    showToast("系统原生通知：已禁用 (已切换为应用内通知)");
    // 立即测试一条 In-App
    setTimeout(() => {
        pushNotification("通知模式已切换", { body: "现在您将收到网站内悬浮通知。" });
    }, 500);
  }
};

/* ========== 多任务管理开关逻辑 ========== */
const MULTITASK_KEY = 'setting_multitask_enabled';

function isMultitaskEnabled() {
  const setting = localStorage.getItem(MULTITASK_KEY);
  return setting === null ? true : setting === 'true'; // 默认开启
}
window.isMultitaskEnabled = isMultitaskEnabled;

window.applyMultitaskState = function(enabled = isMultitaskEnabled()) {
  document.documentElement.classList.toggle('multitask-disabled', !enabled);

  const nav = document.querySelector('.bottom-nav');
  if (nav) {
    const mainLinks = nav.querySelector('.nav-main-links');
    const taskBar = nav.querySelector('.nav-task-bar');
    const showDesktopTasks = Boolean(enabled && typeof moreMenuVisible !== 'undefined' && moreMenuVisible);
    if (mainLinks) mainLinks.setAttribute('aria-hidden', String(showDesktopTasks));
    if (taskBar) taskBar.setAttribute('aria-hidden', String(!showDesktopTasks));
  }

  if (typeof window.syncMobileMultitaskState === 'function') {
    window.syncMobileMultitaskState(enabled);
  }
  if (typeof window.renderTaskCenter === 'function') {
    window.renderTaskCenter();
  }
};

window.toggleMultitask = function() {
  const checkbox = document.getElementById('multitaskToggle');
  if (!checkbox) return;
  const enabled = checkbox.checked;
  localStorage.setItem(MULTITASK_KEY, enabled);
  window.applyMultitaskState(enabled);

  if (!enabled) {
    const modal = document.querySelector('global-modal');
    if (modal && typeof modal.closeAllTasks === 'function') {
      modal.closeAllTasks();
    }
    if (typeof closeMoreMenu === 'function' && moreMenuVisible) {
      closeMoreMenu();
    }
    showToast("多任务管理：已禁用");
  } else {
    showToast("多任务管理：已启用");
  }
};

(function preApplyMultitask() {
  if (!isMultitaskEnabled()) {
    document.documentElement.classList.add('multitask-disabled');
  }
})();

document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('multitaskToggle');
  if (toggle) {
    toggle.checked = isMultitaskEnabled();
  }
  window.applyMultitaskState(isMultitaskEnabled());
});

/* ========== 多任务管理中心同步逻辑 (Desktop + Mobile) ========== */
const restoringTaskIds = new Set();

function escapeTaskHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function getTaskTypeIconSvg(type = 'web') {
  if (type === 'image-group') {
    return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H5a2 2 0 0 0-2 2v11"></path><rect x="7" y="7" width="14" height="14" rx="2"></rect><circle cx="11.5" cy="11.5" r="1.3"></circle><path d="M21 17l-4.5-4.5L9 20"></path></svg>';
  }
  if (type === 'image') {
    return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';
  }
  if (type === 'blog-group') {
    return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H5a2 2 0 0 0-2 2v11"></path><rect x="7" y="7" width="14" height="14" rx="2"></rect><line x1="11" y1="12" x2="17" y2="12"></line><line x1="11" y1="16" x2="15" y2="16"></line></svg>';
  }
  if (type === 'blog') {
    return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>';
  }
  return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>';
}

function showTaskEmptyPlaceholder(container, html, animate = true) {
  if (!container || container.querySelector('[data-task-id], .nav-task-empty, .notify-empty-tip')) return;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html.trim();
  const emptyEl = wrapper.firstElementChild;
  if (!emptyEl) return;
  if (animate) {
    emptyEl.classList.add('is-entering');
    container.appendChild(emptyEl);
    void emptyEl.offsetWidth;
    requestAnimationFrame(() => emptyEl.classList.remove('is-entering'));
  } else {
    container.appendChild(emptyEl);
  }
}

function animateTaskItemRemoval(container, el, isMobile, delay, onAfterEmpty) {
  if (!el || el.classList.contains('is-removing')) return;
  const nav = document.querySelector('.bottom-nav');
  const isVisible = isMobile
    ? Boolean(nav && nav.classList.contains('menu-open'))
    : Boolean(nav && nav.classList.contains('more-open'));
  if (!isVisible) {
    el.remove();
    if (typeof onAfterEmpty === 'function') onAfterEmpty(false);
    return;
  }
  if (isMobile) {
    const h = el.getBoundingClientRect().height;
    el.style.height = `${h}px`;
    el.style.minHeight = `${h}px`;
  } else {
    const w = el.getBoundingClientRect().width;
    el.style.flex = '0 0 auto';
    el.style.width = `${w}px`;
    el.style.maxWidth = `${w}px`;
  }
  void el.offsetWidth;
  if (delay > 0) el.style.transitionDelay = `${delay}ms`;
  el.classList.add('is-removing');
  if (isMobile) {
    el.style.height = '0px';
    el.style.minHeight = '0px';
  } else {
    el.style.width = '0px';
    el.style.maxWidth = '0px';
  }
  setTimeout(() => {
    if (el.isConnected) el.remove();
    if (typeof onAfterEmpty === 'function') onAfterEmpty(true);
  }, 320 + delay);
}

function createTaskItemEl(task, isMobile) {
  const safeId = escapeTaskHtml(task.taskId);
  const safeTitle = escapeTaskHtml(task.title);
  const item = document.createElement('div');
  item.className = isMobile ? 'nav-task-item mobile-nav-task-item' : 'nav-task-item';
  item.setAttribute('data-task-id', task.taskId);
  item.title = task.title || '';
  item.innerHTML = isMobile ? `
    <span class="nav-task-icon">${getTaskTypeIconSvg(task.type)}</span>
    <span class="nav-task-text"><span class="nav-task-title">${safeTitle}</span>${task.subtitle ? `<span class="nav-task-subtitle">${escapeTaskHtml(task.subtitle)}</span>` : ''}</span>
    <button type="button" class="nav-task-close" data-close-task="${safeId}" aria-label="关闭任务" title="关闭并释放"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
  ` : `
    <span class="nav-task-icon">${getTaskTypeIconSvg(task.type)}</span><span class="nav-task-title">${safeTitle}</span>
    <button type="button" class="nav-task-close" data-close-task="${safeId}" aria-label="关闭任务" title="关闭并释放"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
  `;
  item.addEventListener('click', () => window.restoreModalTask(task.taskId));
  const closeBtn = item.querySelector('.nav-task-close');
  if (closeBtn) closeBtn.addEventListener('click', (e) => window.closeModalTask(task.taskId, e));
  return item;
}

window.restoreModalTask = function(taskId) {
  const modal = document.querySelector('global-modal');
  if (!modal || typeof modal.restoreTask !== 'function') return;
  restoringTaskIds.add(taskId);
  if (typeof closeMoreMenu === 'function') closeMoreMenu();
  if (typeof window.closeMobileMoreMenu === 'function') window.closeMobileMoreMenu();
  modal.restoreTask(taskId);
  restoringTaskIds.delete(taskId);
};

window.closeModalTask = function(taskId, event = null) {
  if (event) event.stopPropagation();
  const modal = document.querySelector('global-modal');
  if (modal && typeof modal.closeTask === 'function') modal.closeTask(taskId);
};

window.clearAllModalTasks = function() {
  const modal = document.querySelector('global-modal');
  if (modal && typeof modal.closeAllTasks === 'function') modal.closeAllTasks();
  if (typeof showToast === 'function') showToast('已关闭全部后台任务');
};

window.renderTaskCenter = function(event = null) {
  const enabled = isMultitaskEnabled();
  const modal = document.querySelector('global-modal');
  const maxTasks = (modal && modal.maxMinimizedTasks) || 3;
  const tasks = enabled && modal && typeof modal.getTasks === 'function'
    ? modal.getTasks().slice(0, maxTasks)
    : [];
  const activeTaskMap = new Map(tasks.map(task => [task.taskId, task]));
  const replacedIds = new Set(
    event && event.detail && Array.isArray(event.detail.replacedTaskIds)
      ? event.detail.replacedTaskIds
      : []
  );

  const desktopBadge = document.getElementById('desktopTaskBadge');
  if (desktopBadge) {
    desktopBadge.textContent = tasks.length ? String(tasks.length) : '';
    desktopBadge.classList.toggle('show', tasks.length > 0);
  }
  const mobileBadge = document.getElementById('mobileTaskBadge');
  if (mobileBadge) mobileBadge.classList.toggle('show', tasks.length > 0);
  const mobileCount = document.getElementById('mobileTaskCount');
  if (mobileCount) mobileCount.textContent = `${tasks.length} / ${maxTasks}`;
  const mobileClearAll = document.getElementById('mobileTaskClearAll');
  if (mobileClearAll) mobileClearAll.style.display = tasks.length ? '' : 'none';

  const syncContainer = (container, isMobile, emptyHtml) => {
    if (!container) return;
    if (tasks.length) container.querySelectorAll('.nav-task-empty, .notify-empty-tip').forEach(el => el.remove());
    const existingNodes = Array.from(container.querySelectorAll('[data-task-id]'));
    const liveNodeById = new Map();
    let removeIndex = 0;

    existingNodes.forEach(el => {
      const id = el.getAttribute('data-task-id');
      const task = activeTaskMap.get(id);
      if (task) {
        if (el.dataset.taskType && el.dataset.taskType !== (task.type || 'web')) {
          el.remove();
          return;
        }
        liveNodeById.set(id, el);
        const titleEl = el.querySelector('.nav-task-title');
        if (titleEl) titleEl.textContent = task.title || '';
        el.title = task.title || '';
        if (isMobile) {
          const subEl = el.querySelector('.nav-task-subtitle');
          if (subEl) subEl.textContent = task.subtitle || '';
        }
      } else if (restoringTaskIds.has(id) || replacedIds.has(id)) {
        el.remove();
      } else if (!el.classList.contains('is-removing')) {
        animateTaskItemRemoval(container, el, isMobile, removeIndex * 45, (animated) => {
          if (container.querySelectorAll('[data-task-id]:not(.is-removing)').length === 0) {
            showTaskEmptyPlaceholder(container, emptyHtml, animated);
          }
        });
        removeIndex++;
      }
    });

    tasks.forEach(task => {
      if (!liveNodeById.has(task.taskId)) {
        const newEl = createTaskItemEl(task, isMobile);
        newEl.dataset.taskType = task.type || 'web';
        container.appendChild(newEl);
        liveNodeById.set(task.taskId, newEl);
      }
    });

    let anchor = null;
    for (let i = tasks.length - 1; i >= 0; i--) {
      const node = liveNodeById.get(tasks[i].taskId);
      if (!node) continue;
      if (anchor && node.nextElementSibling !== anchor) {
        container.insertBefore(node, anchor);
      } else if (!anchor && node !== container.lastElementChild) {
        let hasNonRemovingAfter = false;
        let sib = node.nextElementSibling;
        while (sib) {
          if (!sib.classList.contains('is-removing')) {
            hasNonRemovingAfter = true;
            break;
          }
          sib = sib.nextElementSibling;
        }
        if (hasNonRemovingAfter) container.appendChild(node);
      }
      anchor = node;
    }

    if (!tasks.length && container.querySelectorAll('[data-task-id]').length === 0) {
      showTaskEmptyPlaceholder(container, emptyHtml, false);
    }
  };

  syncContainer(document.getElementById('desktopTaskBar'), false, '<div class="nav-task-empty">暂无后台任务</div>');
  syncContainer(document.getElementById('mobileTaskList'), true, '<div class="notify-empty-tip">暂无后台任务，可最小化网页、文章或图片</div>');
};

window.addEventListener('modal-tasks-changed', window.renderTaskCenter);
document.addEventListener('DOMContentLoaded', window.renderTaskCenter);

/* ========== 站点公告与通知中心集成逻辑 ========== */
const LAST_PUSHED_NOTICE_ID_KEY = 'last_processed_notice_id';
const LAST_READ_NOTICE_ID_KEY = 'last_read_notice_id';
window.siteNoticesData = [];
window.siteNoticesLoadError = false;

window.markAllNoticesRead = function(event = null) {
  if (event) event.stopPropagation();

  let maxId = parseInt(localStorage.getItem(LAST_READ_NOTICE_ID_KEY) || '0', 10);
  (window.siteNoticesData || []).forEach((n, idx) => {
    const cid = parseInt(n.id, 10) || (idx + 1);
    if (cid > maxId) maxId = cid;
  });
  localStorage.setItem(LAST_READ_NOTICE_ID_KEY, String(maxId));

  // 移除导航栏与分页点的未读红点
  document.querySelectorAll('.notify-badge').forEach(badge => badge.classList.remove('show'));
  const nav = document.querySelector('.bottom-nav');
  if (nav) nav.classList.remove('has-unread-notice');

  // 若是手动点击“全部已读”，立即移除列表内各条目的未读标记并提示
  if (event) {
    document.querySelectorAll('.nav-notice-item.unread').forEach(el => el.classList.remove('unread'));
    document.querySelectorAll('.nav-notice-unread-dot').forEach(el => el.remove());
    if (typeof showToast === 'function') showToast('已全部标为已读');
  }
};

window.renderNoticeCenter = function() {
  const desktopList = document.getElementById('desktopNotifyList');
  const mobileList = document.getElementById('mobileNotifyList');
  const notices = Array.isArray(window.siteNoticesData) ? window.siteNoticesData : [];
  const lastReadId = parseInt(localStorage.getItem(LAST_READ_NOTICE_ID_KEY) || '0', 10);

  if (window.siteNoticesLoadError && notices.length === 0) {
    const errHtmlDesktop = `<div class="notify-empty-tip notify-retry notify-stagger-item" onclick="if(window.refreshSiteNotices) window.refreshSiteNotices()">公告加载失败，点击重试</div>`;
    const errHtmlMobile = `<div class="notify-empty-tip notify-retry" onclick="if(window.refreshSiteNotices) window.refreshSiteNotices()">公告加载失败，点击重试</div>`;
    if (desktopList) desktopList.innerHTML = errHtmlDesktop;
    if (mobileList) mobileList.innerHTML = errHtmlMobile;
    return;
  }

  const activeNotices = notices.filter(item => item && item.active);
  const historyNotices = notices.filter(item => item && !item.active);

  let hasUnread = false;
  notices.forEach((item, idx) => {
    const cid = parseInt(item.id, 10) || (idx + 1);
    if (cid > lastReadId) {
      hasUnread = true;
    }
  });

  // 同步未读红点状态
  document.querySelectorAll('.notify-badge').forEach(badge => {
    badge.classList.toggle('show', hasUnread);
  });
  const nav = document.querySelector('.bottom-nav');
  if (nav) nav.classList.toggle('has-unread-notice', hasUnread);

  const buildListHtml = (isDesktop) => {
    const stagger = isDesktop ? 'notify-stagger-item' : '';
    if (activeNotices.length === 0 && historyNotices.length === 0) {
      return `<div class="notify-empty-tip ${stagger}">暂无站点公告</div>`;
    }

    let html = '';

    if (activeNotices.length > 0) {
      html += `<div class="notify-section-label ${stagger}">当前公告</div>`;
      activeNotices.forEach((item, idx) => {
        const cid = parseInt(item.id, 10) || (idx + 1);
        const isUnread = cid > lastReadId;
        html += `
          <div class="nav-notice-item active-notice ${isUnread ? 'unread' : ''} ${stagger}" data-notice-id="${cid}">
            <div class="nav-notice-item-header">
              <span class="nav-notice-tag">公告</span>
              <span class="nav-notice-title">${item.title || '站点公告'}</span>
              ${isUnread ? '<span class="nav-notice-unread-dot" title="未读"></span>' : ''}
            </div>
            <div class="nav-notice-content">${item.content || ''}</div>
            ${item.url ? `<div class="nav-notice-action" data-url="${item.url}">查看详情 →</div>` : ''}
          </div>
        `;
      });
    } else {
      html += `<div class="notify-empty-active ${stagger}">暂无最新公告</div>`;
    }

    if (historyNotices.length > 0) {
      html += `<div class="notify-section-label history-label ${stagger}">历史通知</div>`;
      historyNotices.forEach((item, idx) => {
        const cid = parseInt(item.id, 10) || (idx + 1);
        const isUnread = cid > lastReadId;
        html += `
          <div class="nav-notice-item history-notice ${isUnread ? 'unread' : ''} ${stagger}" data-notice-id="${cid}">
            <div class="nav-notice-item-header">
              <span class="nav-notice-title">${item.title || '历史通知'}</span>
              ${isUnread ? '<span class="nav-notice-unread-dot" title="未读"></span>' : ''}
            </div>
            <div class="nav-notice-content">${item.content || ''}</div>
            ${item.url ? `<div class="nav-notice-action" data-url="${item.url}">查看详情 →</div>` : ''}
          </div>
        `;
      });
    }

    return html;
  };

  const bindListActions = (container) => {
    if (!container) return;
    container.querySelectorAll('.nav-notice-action[data-url]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const url = btn.getAttribute('data-url');
        if (url) {
          window.markAllNoticesRead();
          if (typeof closeNotifyMenu === 'function') closeNotifyMenu();
          if (typeof window.closeMobileMoreMenu === 'function') window.closeMobileMoreMenu();
          window.open(url, '_blank');
        }
      });
    });
  };

  if (desktopList) {
    desktopList.innerHTML = buildListHtml(true);
    bindListActions(desktopList);
  }
  if (mobileList) {
    mobileList.innerHTML = buildListHtml(false);
    bindListActions(mobileList);
  }
};

function fetchRemoteNotice(shouldPushPopup = true) {
  fetchCdn('/data/notice.json', { cache: 'no-cache' })
    .then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(data => {
      const notices = Array.isArray(data) ? data : [data];
      window.siteNoticesData = notices;
      window.siteNoticesLoadError = false;
      window.renderNoticeCenter();

      if (!shouldPushPopup) return;

      // 延迟弹出新公告悬浮/系统通知，避开首屏加载峰值
      setTimeout(() => {
        let lastPushedId = parseInt(localStorage.getItem(LAST_PUSHED_NOTICE_ID_KEY) || '0', 10);
        let maxIdFound = lastPushedId;

        notices.forEach(notice => {
          const currentId = parseInt(notice.id, 10);
          if (notice && notice.active && !isNaN(currentId) && currentId > lastPushedId) {
            window.pushNotification(notice.title, {
              body: notice.content,
              tag: `remote-notice-${currentId}`,
              requireInteraction: false
            }, notice.url);

            if (currentId > maxIdFound) {
              maxIdFound = currentId;
            }
          }
        });

        if (maxIdFound > lastPushedId) {
          localStorage.setItem(LAST_PUSHED_NOTICE_ID_KEY, String(maxIdFound));
        }
      }, 2500);
    })
    .catch(err => {
      console.error('获取远程通知失败:', err);
      window.siteNoticesLoadError = true;
      window.renderNoticeCenter();
    });
}

window.refreshSiteNotices = function() {
  const desktopList = document.getElementById('desktopNotifyList');
  const mobileList = document.getElementById('mobileNotifyList');
  if (desktopList) desktopList.innerHTML = '<div class="notify-empty-tip notify-stagger-item">正在加载公告...</div>';
  if (mobileList) mobileList.innerHTML = '<div class="notify-empty-tip">正在加载公告...</div>';
  fetchRemoteNotice(false);
};

// 页面加载后立即获取公告填充通知中心，并自动检查新通知推送
document.addEventListener('DOMContentLoaded', () => {
  fetchRemoteNotice(true);
});

/* ========== 恢复默认设置 ========== */
window.restoreDefaultSettings = function(triggerElement) {
  // 查找或创建 GlobalModal 实例
  let modal = document.querySelector('global-modal');
  if (!modal) {
    modal = document.createElement('global-modal');
    document.body.appendChild(modal);
  }

  // 定义具体的重置逻辑
  const doReset = () => {
    // 定义所有在 common.js 中使用的设置 Key
    const settingsKeys = [
      'setting_font_mode',                  // 字体
      'setting_theme_color',                // 主题色
      'setting_theme_mode',                 // 颜色模式
      'setting_site_mode',                  // 兼容性模式
      'setting_perf_tier',                  // 性能档位
      'setting_compatibility_mode_enabled', // 旧版兼容模式 Key 清理
      'setting_performance_mode_enabled',   // 旧版性能模式 Key 清理
      'has_compatibility_checked',          // 旧版兼容性检测标记清理
      'setting_autohide_nav_enabled',       // 导航栏隐藏
      'setting_multitask_enabled',          // 多任务管理
      'setting_native_notifications_enabled', // 系统通知
      'setting_custom_context_menu_enabled', // 右键菜单
      'enableHDR',                           // HDR 模式
      'setting_cdn_source',                  // 重置 CDN 设置
      'setting_cdn_auto_picked',             // 重置 CDN 优选结果
      'setting_live2d_enabled',              // Live2D 开关
      'setting_live2d_position',             // Live2D 位置
      'setting_live2d_size'                  // Live2D 大小
    ];

    // 移除这些 Key
    settingsKeys.forEach(key => localStorage.removeItem(key));

    showToast("正在重置...");
    
    // 延迟一小会儿刷新，让用户看到提示
    setTimeout(() => {
      location.reload();
    }, 500);
  };

  // 优先使用 GlobalModal，如果组件未加载则降级使用原生 confirm
  if (modal.confirmAction) {
    modal.with(triggerElement).confirmAction(
      '确定要恢复所有设置到默认状态吗？\n页面将会刷新，您的自定义选项将丢失。', 
      doReset, 
      '确认恢复'
    );
  } else {
    if (confirm('确定要恢复所有设置到默认状态吗？\n页面将会刷新，您的自定义选项将丢失。')) {
      doReset();
    }
  }
};

/* --- Segmented Control (分段控制器) 统一逻辑 --- */
function initSegmentedControls() {
  const controls = document.querySelectorAll('.segmented-control');

  controls.forEach(control => {
    // 检查是否已经初始化过滑块，防止重复添加
    let glider = control.querySelector('.segment-glider');
    if (!glider) {
      glider = document.createElement('div');
      glider.classList.add('segment-glider');
      control.prepend(glider);
    }

    const buttons = control.querySelectorAll('button');

    // 移动滑块到指定按钮
    const moveGliderTo = (btn) => {
      if (!btn) return;
      
      // 获取相对定位数据
      const left = btn.offsetLeft;
      const width = btn.offsetWidth;

      glider.style.width = `${width}px`;
      glider.style.transform = `translateX(${left}px)`;
    };

    // 初始化位置
    // 优先找有 active 类的，否则默认第一个
    const currentActive = control.querySelector('button.active') || buttons[0];
    if (currentActive) {
      currentActive.classList.add('active');
      // 这里的 setTimeout 确保在 DOM 渲染完成后再计算位置，避免宽度为 0
      requestAnimationFrame(() => moveGliderTo(currentActive));
    }

    // 防止重复绑定事件
    if (control.dataset.segmentedInit === 'true') {
      return;
    }
    control.dataset.segmentedInit = 'true';

    // 绑定点击事件
    buttons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        // 视觉切换
        buttons.forEach(b => b.classList.remove('active'));
        e.currentTarget.classList.add('active');
        
        // 移动滑块
        moveGliderTo(e.currentTarget);
      });
    });

    // 监听窗口调整，修正滑块位置
    // 使用防抖或简单的 requestAnimationFrame 优化性能
    window.addEventListener('resize', () => {
      const activeBtn = control.querySelector('button.active');
      if (activeBtn) moveGliderTo(activeBtn);
    });
  });
}

// 页面加载完成后立即初始化
document.addEventListener('DOMContentLoaded', initSegmentedControls);

/* ========== Live2D 模型集成逻辑 ========== */
(function initLive2D() {
  const CORE_PATH = '/src/script/components/live2dcubismcore.min.js';
  const MODEL_REL_PATH = '/%E7%BC%8E%E9%87%91SatinAu_vts/%E7%BC%8E%E9%87%91SatinAu.model3.json';

  const KEY_MAPPING = {
    'Digit1': { name: 'love' },
    'Digit2': { name: 'star' },
    'Digit3': { name: 'mad mouth' },
    'Digit4': { name: 'mad' }
  };

  let live2dSessionId = 0;
  let activeState = null;

  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${url}"]`);
      if (existing) {
        if (existing.dataset.loaded === 'true') {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Failed to load script: ${url}`)), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = url;
      script.crossOrigin = "anonymous";
      script.onload = () => {
        script.dataset.loaded = 'true';
        resolve();
      };
      script.onerror = () => {
        script.remove();
        reject(new Error(`Failed to load script: ${url}`));
      };
      document.head.appendChild(script);
    });
  }

  function cleanupLive2DInstance(state, immediate = false) {
    if (!state) return;
    const { wrapper, canvas, app, keydownHandler } = state;

    if (keydownHandler) {
      window.removeEventListener('keydown', keydownHandler);
    }
    if (window.__live2dResizeLayout) {
      window.__live2dResizeLayout = null;
    }

    const destroyResources = () => {
      try {
        if (app) {
          app.destroy(false, { children: true });
        }
      } catch (e) {}
      if (wrapper && wrapper.isConnected) {
        wrapper.remove();
      }
    };

    if (immediate || !wrapper) {
      destroyResources();
      return;
    }

    // 移除 id 防止快速重新开启时冲突，等待淡出过渡结束后再销毁 WebGL 与 DOM
    wrapper.removeAttribute('id');
    if (canvas) canvas.removeAttribute('id');
    wrapper.style.pointerEvents = 'none';
    wrapper.classList.remove('loaded');
    setTimeout(destroyResources, 450);
  }

  window.destroyLive2D = function(immediate = false) {
    live2dSessionId++;
    if (activeState) {
      const stateToDestroy = activeState;
      activeState = null;
      cleanupLive2DInstance(stateToDestroy, immediate);
    }
    const strayWrapper = document.getElementById('live2d-wrapper');
    if (strayWrapper) strayWrapper.remove();
  };

  async function startLive2D() {
    if (!isLive2DEnabled()) return;
    if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) return;

    const mySessionId = ++live2dSessionId;
    if (activeState) {
      const oldState = activeState;
      activeState = null;
      cleanupLive2DInstance(oldState, true);
    }

    let wrapper = null;
    let canvas = null;
    let app = null;
    let keydownHandler = null;

    try {
      if (typeof Live2DCubismCore === 'undefined') await loadScript(CORE_PATH);
      if (mySessionId !== live2dSessionId || !isLive2DEnabled()) return;

      if (typeof PIXI === 'undefined') await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pixi.js/6.5.10/browser/pixi.min.js');
      if (mySessionId !== live2dSessionId || !isLive2DEnabled()) return;

      if (typeof PIXI.live2d === 'undefined') await loadScript('https://cdn.jsdelivr.net/npm/pixi-live2d-display@0.4.0/dist/cubism4.min.js');
      if (mySessionId !== live2dSessionId || !isLive2DEnabled()) return;

      // 清理可能存在的旧元素
      const oldWrapper = document.getElementById('live2d-wrapper');
      if (oldWrapper) oldWrapper.remove();
      const oldCanvas = document.getElementById('live2d-canvas');
      if (oldCanvas && !oldCanvas.closest('#live2d-wrapper')) oldCanvas.remove();

      // 构建容器和菜单
      wrapper = document.createElement('div');
      wrapper.id = 'live2d-wrapper';
      const pos = getLive2DPosition();
      wrapper.classList.add(pos === 'right' ? 'pos-right' : 'pos-left');

      const sizeKey = getLive2DSizeSetting();
      const currentSize = getLive2DSizeInPixels(sizeKey);
      wrapper.style.width = `${currentSize}px`;
      wrapper.style.height = `${currentSize}px`;

      const menu = document.createElement('div');
      menu.className = 'live2d-menu';
      menu.innerHTML = `
        <div class="live2d-menu-btn live2d-chat-trigger" data-action="open-chat">💬 对话</div>
        <div class="live2d-menu-divider"></div>
        <div class="live2d-menu-btn" data-exp="love">🥰 爱心</div>
        <div class="live2d-menu-btn" data-exp="star">✨ 星星</div>
        <div class="live2d-menu-btn" data-exp="mad mouth">😕撇嘴</div>
        <div class="live2d-menu-btn" data-exp="mad">💢 生气</div>
        <div class="live2d-menu-divider"></div>
        <div class="live2d-menu-btn" onclick="window.openSettingsModal('live2d-setting-anchor')">⚙️ 设置</div>
      `;

      canvas = document.createElement('canvas');
      canvas.id = 'live2d-canvas';

      wrapper.appendChild(canvas);
      wrapper.appendChild(menu);
      document.body.appendChild(wrapper);

      // 防抖定时器控制菜单，解决鼠标跨越空隙时菜单闪烁消失的问题
      let hoverTimer;
      const showMenu = () => {
        if (wrapper.classList.contains('chat-open')) return;
        clearTimeout(hoverTimer);
        menu.classList.add('show');
      };
      const hideMenu = () => {
        hoverTimer = setTimeout(() => {
          if (!wrapper.classList.contains('chat-open')) {
            menu.classList.remove('show');
          }
        }, 400);
      };

      if (window.matchMedia('(hover: hover)').matches) {
        canvas.addEventListener('mouseenter', showMenu);
        canvas.addEventListener('mouseleave', hideMenu);
        menu.addEventListener('mouseenter', showMenu);
        menu.addEventListener('mouseleave', hideMenu);
      }

      app = new PIXI.Application({
        view: canvas,
        autoStart: true,
        backgroundAlpha: 0,
        width: currentSize,
        height: currentSize,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      const modelPath = `${getCdnBaseUrl()}${MODEL_REL_PATH}`;
      let model;
      try {
        model = await PIXI.live2d.Live2DModel.from(modelPath, {
          autoInteract: true
        });
      } catch (err) {
        console.warn('[Live2D] 主线路加载模型失败，尝试备用线路...', err);
        const fallbackModelPath = `${getCdnFallbackUrl()}${MODEL_REL_PATH}`;
        model = await PIXI.live2d.Live2DModel.from(fallbackModelPath, {
          autoInteract: true
        });
      }

      if (mySessionId !== live2dSessionId || !isLive2DEnabled()) {
        try {
          if (model) model.destroy();
        } catch (e) {}
        cleanupLive2DInstance({ wrapper, canvas, app }, true);
        return;
      }

      app.stage.addChild(model);

      // 缩放并居中
      const origWidth = model.width;
      const origHeight = model.height;

      const updateLayout = (size) => {
        const scaleX = size / origWidth;
        const scaleY = size / origHeight;
        const scale = Math.min(scaleX, scaleY) * 0.95;
        model.scale.set(scale);
        model.x = (size - origWidth * scale) / 2;
        model.y = size - origHeight * scale;
      };

      updateLayout(currentSize);

      window.__live2dResizeLayout = (targetSize) => {
        try {
          app.renderer.resize(targetSize, targetSize);
          updateLayout(targetSize);
        } catch (e) {
          console.error('Error resizing Live2D:', e);
        }
      };

      // 监听快捷键
      keydownHandler = (e) => {
        const config = KEY_MAPPING[e.code];
        if (config) {
          try { model.expression(config.name); } catch (err) {}
        }
      };
      window.addEventListener('keydown', keydownHandler);

      // 暴露给 AiChatWidget.js 的表情与动作联动接口
      window.__live2dTriggerExpression = (expName) => {
        try { if (expName) model.expression(expName); } catch (err) {}
      };
      window.__live2dTapMotion = () => {
        try { model.motion('TapBody'); } catch (err) {}
      };

      // 监听菜单按钮点击事件 (委托)
      menu.addEventListener('click', (e) => {
        const btn = e.target.closest('.live2d-menu-btn');
        if (!btn) return;
        if (btn.getAttribute('data-action') === 'open-chat') {
          if (window.SatinAiChat && typeof window.SatinAiChat.openDesktopChat === 'function') {
            window.SatinAiChat.openDesktopChat();
          }
          return;
        }
        const expName = btn.getAttribute('data-exp');
        if (expName) {
          try { model.expression(expName); } catch (err) {}
        }
      });

      // 点击身体动作
      model.on('hit', (hitAreas) => {
        if (hitAreas.includes('Body')) {
          model.motion('TapBody');
        }
      });

      activeState = { wrapper, canvas, app, keydownHandler };

      // 动画淡入
      requestAnimationFrame(() => {
        if (mySessionId === live2dSessionId && wrapper.isConnected) {
          wrapper.classList.add('loaded');
        }
      });

    } catch (error) {
      cleanupLive2DInstance({ wrapper, canvas, app, keydownHandler }, true);
      console.error('Live2D Load Error:', error);
    }
  }

  window.startLive2D = startLive2D;

  if (isLive2DEnabled()) {
    window.runAfterPageLoad(startLive2D, 300);
  }
})();

/* ========== 全局调起设置浮窗方法 ========== */
window.openSettingsModal = function(anchorId = null, triggerEl = null) {
  let modal = document.querySelector('global-modal');
  if (!modal) {
    modal = document.createElement('global-modal');
    document.body.appendChild(modal);
  }
  if (triggerEl) {
    modal.with(triggerEl).showSettings(anchorId);
  } else {
    modal.showSettings(anchorId);
  }
};

// 支持从帮助中心（support.satinau.cn）通过 ?settings=<anchorId> 直达指定设置项
(function initSettingsQueryTrigger() {
  const params = new URLSearchParams(window.location.search);
  const settingsAnchor = params.get('settings');
  if (!settingsAnchor) return;

  const openFromQuery = () => {
    if (typeof window.openSettingsModal === 'function') {
      window.openSettingsModal(settingsAnchor === '1' ? null : settingsAnchor);
    }
    params.delete('settings');
    const nextSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${nextSearch ? '?' + nextSearch : ''}${window.location.hash}`;
    history.replaceState(history.state, '', cleanUrl);
  };

  if (typeof window.runAfterPageLoad === 'function') {
    window.runAfterPageLoad(openFromQuery, 150);
  } else {
    window.addEventListener('load', () => setTimeout(openFromQuery, 150), { once: true });
  }
})();

/* ========== 全局登录状态、SSO 回调与用户同步 ========== */
window.ACCOUNT_CENTER_URL = 'https://account.satinau.cn';
window.SUPPORT_CENTER_URL = 'https://support.satinau.cn';
window.AUTH_APP_ID = 'satinau-main';

// 跳转到统一账号中心登录
window.openAccountLogin = function(redirectUrl = window.location.href) {
  const state = (crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  sessionStorage.setItem('satinau_sso_state', state);

  // 清除目标地址中可能残留的 sso hash
  const cleanRedirect = new URL(redirectUrl, window.location.origin);
  cleanRedirect.hash = '';

  const loginUrl = new URL('/login.html', window.ACCOUNT_CENTER_URL);
  loginUrl.searchParams.set('app', window.AUTH_APP_ID);
  loginUrl.searchParams.set('redirect', cleanRedirect.href);
  loginUrl.searchParams.set('state', state);
  window.location.href = loginUrl.href;
};

// 跳转到统一账号中心个人主页
window.openAccountCenter = function(returnUrl = window.location.href) {
  const cleanReturn = new URL(returnUrl, window.location.origin);
  cleanReturn.hash = '';

  const centerUrl = new URL('/', window.ACCOUNT_CENTER_URL);
  centerUrl.searchParams.set('app', window.AUTH_APP_ID);
  centerUrl.searchParams.set('return_to', cleanReturn.href);
  window.location.href = centerUrl.href;
};

// 全局登出（默认 syncCenter=true，同步清除 account.satinau.cn 登录态并跳回当前页）
window.logoutGlobalAccount = function(options = {}) {
  const { syncCenter = true, redirectUrl = window.location.href } = options;
  localStorage.removeItem('auth_token');
  localStorage.removeItem('user_info');
  localStorage.removeItem('auth_login_at');
  window.dispatchEvent(new CustomEvent('auth-status-changed', { detail: null }));

  if (syncCenter) {
    const cleanRedirect = new URL(redirectUrl, window.location.origin);
    cleanRedirect.hash = '';
    const logoutUrl = new URL('/login', window.ACCOUNT_CENTER_URL);
    logoutUrl.searchParams.set('action', 'logout');
    logoutUrl.searchParams.set('app', window.AUTH_APP_ID);
    logoutUrl.searchParams.set('redirect', cleanRedirect.href);
    window.location.href = logoutUrl.href;
  }
};

// 读取指定 Cookie
function getCookieValue(name) {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

// 检查账号中心是否已通过 .satinau.cn 共享 Cookie 退出登录
function syncSharedLogoutCookie() {
  const logoutAtRaw = getCookieValue('satinau_logout_at');
  if (!logoutAtRaw) return false;
  const logoutAt = Number(logoutAtRaw);
  const loginAt = Number(localStorage.getItem('auth_login_at') || '0');

  if (Number.isFinite(logoutAt) && logoutAt > loginAt) {
    const hadAuth = Boolean(localStorage.getItem('auth_token') || localStorage.getItem('user_info'));
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_info');
    localStorage.removeItem('auth_login_at');
    if (hadAuth) {
      window.dispatchEvent(new CustomEvent('auth-status-changed', { detail: null }));
    }
    return true;
  }
  return false;
}

// 接收并处理来自 account.satinau.cn 的 Hash 回调
function handleSsoCallback() {
  const rawHash = window.location.hash || '';
  if (!rawHash.includes('sso_token=') && !rawHash.includes('sso_logout=')) {
    return false;
  }

  const hashParams = new URLSearchParams(rawHash.replace(/^#/, ''));
  const cleanUrl = `${window.location.pathname}${window.location.search}`;

  // 1. 处理账号中心发起的同步登出
  if (hashParams.get('sso_logout') === '1') {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_info');
    history.replaceState(history.state, '', cleanUrl);
    window.dispatchEvent(new CustomEvent('auth-status-changed', { detail: null }));
    if (typeof showToast === 'function') showToast('已退出登录');
    return true;
  }

  // 2. 处理登录回传 Token
  const ssoToken = hashParams.get('sso_token');
  const ssoState = hashParams.get('sso_state');
  const expectedState = sessionStorage.getItem('satinau_sso_state');

  // 立即清理地址栏中的 Token，避免泄露
  history.replaceState(history.state, '', cleanUrl);

  if (!ssoToken) return false;
  if (expectedState && ssoState !== expectedState) {
    console.warn('[SSO] state 校验不匹配，已忽略本次回调');
    return false;
  }

  sessionStorage.removeItem('satinau_sso_state');
  localStorage.setItem('auth_token', ssoToken);
  localStorage.setItem('auth_login_at', String(Date.now()));
  if (typeof showToast === 'function') showToast('登录成功，正在同步用户信息...');
  return true;
}

window.checkGlobalAuthStatus = checkGlobalAuthStatus;
function checkGlobalAuthStatus() {
  // 优先消费 URL 中的 SSO 回调参数
  handleSsoCallback();

  if (syncSharedLogoutCookie()) {
    return;
  }

  const token = localStorage.getItem('auth_token');
  if (!token) {
    window.dispatchEvent(new CustomEvent('auth-status-changed', { detail: null }));
    return;
  }

  const clearAuth = (reason) => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_info');
    window.dispatchEvent(new CustomEvent('auth-status-changed', { detail: null }));
    if (reason && typeof showToast === 'function') {
      showToast(reason);
    }
  };

  // 本地预检 Token 是否过期
  try {
    const payload = JSON.parse(atob(token));
    if (payload.exp && payload.exp < Date.now()) {
      clearAuth('登录已过期，请重新登录');
      return;
    }
  } catch (e) {
    clearAuth();
    return;
  }

  // 向账号中心（account.satinau.cn）静默校验 Token 并同步最新用户信息
  fetch(`${window.ACCOUNT_CENTER_URL}/api/user/me`, {
    headers: { 'Authorization': `Bearer ${token}` }
  })
  .then(res => {
    if (res.status === 401) {
      throw new Error('EXPIRED');
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
  })
  .then(data => {
    if (data && data.id) {
      localStorage.setItem('user_info', JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('auth-status-changed', { detail: data }));
    }
  })
  .catch(err => {
    if (err.message === 'EXPIRED') {
      clearAuth('登录已过期，请重新登录');
    }
  });
}

document.addEventListener('DOMContentLoaded', checkGlobalAuthStatus);
window.addEventListener('pageshow', () => {
  syncSharedLogoutCookie();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    syncSharedLogoutCookie();
  }
});

function extractViewerImageInfo(viewerInst) {
  if (!viewerInst) return null;
  const idx = typeof viewerInst.index === 'number' ? viewerInst.index : 0;
  const origImg = (viewerInst.images && viewerInst.images[idx]) || viewerInst.image || null;
  const currentImg = viewerInst.image || origImg;
  if (!currentImg && !origImg) return null;

  const src = (currentImg && currentImg.src) || (origImg && origImg.src) || '';
  if (!src) return null;

  const rawAlt = ((origImg && origImg.alt) || (currentImg && currentImg.alt) || '').trim();
  const link = (origImg && origImg.dataset && origImg.dataset.link) ? origImg.dataset.link.trim() : '';
  const width = (viewerInst.imageData && viewerInst.imageData.naturalWidth)
    || (currentImg && currentImg.naturalWidth)
    || (origImg && origImg.naturalWidth)
    || 0;
  const height = (viewerInst.imageData && viewerInst.imageData.naturalHeight)
    || (currentImg && currentImg.naturalHeight)
    || (origImg && origImg.naturalHeight)
    || 0;

  let displayTitle = rawAlt;
  if (!displayTitle && origImg && origImg.dataset && origImg.dataset.displayTitle) {
    displayTitle = origImg.dataset.displayTitle.trim();
  }
  if (!displayTitle && viewerInst.viewer) {
    const titleNode = viewerInst.viewer.querySelector('.viewer-title');
    const rawTitle = titleNode ? titleNode.textContent.trim() : '';
    const stripped = rawTitle.replace(/\s*\(\d+\s*[×x]\s*\d+\)\s*$/i, '').trim();
    let fname = '';
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      try {
        const u = new URL(src, window.location.href);
        fname = decodeURIComponent(u.pathname.split('/').pop() || '').trim();
      } catch (e) {}
    }
    if (stripped && fname) displayTitle = `${stripped} · ${fname}`;
    else displayTitle = stripped || fname;
  }
  if (!displayTitle) displayTitle = '图片';

  return {
    src,
    title: displayTitle,
    alt: rawAlt || displayTitle,
    link,
    width,
    height
  };
}

function injectViewerMinimizeBtn(viewerInst) {
  if (!viewerInst || !viewerInst.viewer || (viewerInst.options && viewerInst.options.inline)) return;
  const closeBtn = viewerInst.viewer.querySelector('.viewer-button.viewer-close');
  if (!closeBtn || viewerInst.viewer.querySelector('.viewer-button.viewer-minimize')) return;

  const minBtn = document.createElement('div');
  minBtn.setAttribute('role', 'button');
  minBtn.setAttribute('tabindex', '0');
  minBtn.className = 'viewer-button viewer-minimize';
  minBtn.title = '最小化到多任务 / Minimize';
  minBtn.setAttribute('aria-label', '最小化到多任务');
  minBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 12h12"/></svg>';

  ['pointerdown', 'mousedown', 'touchstart'].forEach(evt => {
    minBtn.addEventListener(evt, (e) => e.stopPropagation(), { passive: true });
  });

  const handleMinimize = (e) => {
    e.preventDefault();
    e.stopPropagation();

    const multitaskEnabled = typeof window.isMultitaskEnabled === 'function' ? window.isMultitaskEnabled() : true;
    if (!multitaskEnabled) {
      if (typeof window.showToast === 'function') window.showToast('请前往设置中开启多任务管理');
      return;
    }

    let modal = document.getElementById('globalModal') || document.querySelector('global-modal');
    if (!modal) {
      modal = document.createElement('global-modal');
      modal.id = 'globalModal';
      document.body.appendChild(modal);
    }

    if (typeof viewerInst._globalModalMinimizeHandler === 'function') {
      viewerInst._globalModalMinimizeHandler();
      return;
    }

    const imgInfo = extractViewerImageInfo(viewerInst);
    if (!imgInfo || typeof modal.minimizeImage !== 'function') return;

    const res = modal.minimizeImage(imgInfo);
    if (!res) return;

    if (!res.evictedOnStart && !res.mergedIntoGroup && typeof window.showToast === 'function') {
      window.showToast('已最小化到多任务');
    }
    viewerInst.hide();
  };

  minBtn.addEventListener('click', handleMinimize);
  minBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      handleMinimize(e);
    }
  });

  closeBtn.parentNode.insertBefore(minBtn, closeBtn);
}

function alignViewerNavbar(viewerInst, snap = false) {
  if (!viewerInst || !viewerInst.isShown || viewerInst.hiding) return;
  const list = viewerInst.list;
  const navbar = viewerInst.navbar;
  if (!list || !navbar || !viewerInst.items || viewerInst.items.length === 0) return;
  if (navbar.clientWidth <= 0 || list.offsetHeight <= 0) return;

  const hadTransition = list.classList.contains('viewer-transition');
  if (snap && hadTransition) {
    list.classList.remove('viewer-transition');
  }

  if (typeof viewerInst.initContainer === 'function') viewerInst.initContainer();
  if (typeof viewerInst.initViewer === 'function') viewerInst.initViewer();
  void navbar.offsetWidth;
  void list.offsetWidth;

  if (typeof viewerInst.renderList === 'function') {
    viewerInst.renderList(viewerInst.index);
  }

  // 校验激活缩略图实际视口位置，若仍偏离导航栏中心则直接校准 translateX
  const activeItem = list.querySelector('li.viewer-active') || viewerInst.items[viewerInst.index];
  if (activeItem && navbar.clientWidth >= navbar.clientHeight) {
    const navRect = navbar.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();
    if (navRect.width > 0 && itemRect.width > 0) {
      const diff = (navRect.left + navRect.width / 2) - (itemRect.left + itemRect.width / 2);
      if (Math.abs(diff) > 2) {
        const cs = window.getComputedStyle(list);
        let curX = 0;
        if (cs.transform && cs.transform !== 'none') {
          try {
            curX = new DOMMatrixReadOnly(cs.transform).m41 || 0;
          } catch (e) {
            const m = cs.transform.match(/matrix\(([^)]+)\)/);
            if (m) curX = parseFloat(m[1].split(',')[4]) || 0;
          }
        }
        list.style.transform = `translateX(${(curX + diff).toFixed(2)}px)`;
      }
    }
  }

  if (snap && hadTransition) {
    void list.offsetWidth;
    list.classList.add('viewer-transition');
  }
}

// 同步 Viewer.js 打开状态至 html 根节点以完全隐藏视口滚动条，同时保留并同步滚动条宽度补偿防止页面与固定导航栏抖动
function syncViewerOpenToHtml() {
  const V = window.Viewer;
  if (!V || !V.prototype || V._htmlSyncPatched) return;
  V._htmlSyncPatched = true;

  const origShow = V.prototype.show;
  if (typeof origShow === 'function') {
    V.prototype.show = function(...args) {
      if (!this._minimizeReadyBound && this.element) {
        this._minimizeReadyBound = true;
        this.element.addEventListener('ready', () => injectViewerMinimizeBtn(this));
      }

      if (!this._navbarAlignBound && this.element) {
        this._navbarAlignBound = true;
        this.element.addEventListener('shown', () => {
          if (!this._pendingInitialAlign) return;
          const targetIdx = this.index;
          alignViewerNavbar(this, true);
          requestAnimationFrame(() => {
            if (this.isShown && !this.hiding && this._pendingInitialAlign && this.index === targetIdx) {
              alignViewerNavbar(this, true);
            }
          });
        });
        this.element.addEventListener('viewed', () => {
          if (!this._pendingInitialAlign) return;
          this._pendingInitialAlign = false;
          const targetIdx = this.index;
          alignViewerNavbar(this, true);
          requestAnimationFrame(() => {
            if (this.isShown && !this.hiding && this.index === targetIdx) {
              alignViewerNavbar(this, true);
            }
          });
        });
      }

      if (!this.isShown && !this.showing) {
        this._pendingInitialAlign = true;
        // 在 Viewer.js 锁定页面及隐藏滚动条前，精准获取当前滚动条实际宽度
        const measured = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
        const scrollbarWidth = measured > 0
          ? measured
          : (typeof this.scrollbarWidth === 'number' && this.scrollbarWidth > 0 ? this.scrollbarWidth : 0);

        if (scrollbarWidth > 0) {
          document.documentElement.style.setProperty('--scrollbar-compensate', `${scrollbarWidth}px`);
        }
        document.documentElement.classList.add('viewer-open');
      }

      let result;
      try {
        result = origShow.apply(this, args);
      } catch (err) {
        if (!this.showing && !this.isShown && (!document.body || !document.body.classList.contains('viewer-open'))) {
          document.documentElement.classList.remove('viewer-open');
          if (!window.globalModal || !window.globalModal.isScrollLocked) {
            document.documentElement.style.removeProperty('--scrollbar-compensate');
          }
        }
        throw err;
      }

      injectViewerMinimizeBtn(this);

      // 若触发 show 但被事件阻止（如 preventDefault）且未成功打开，回退清理
      if (!this.showing && !this.isShown && (!document.body || !document.body.classList.contains('viewer-open'))) {
        document.documentElement.classList.remove('viewer-open');
        if (!window.globalModal || !window.globalModal.isScrollLocked) {
          document.documentElement.style.removeProperty('--scrollbar-compensate');
        }
      }

      return result;
    };
  }

  const origHide = V.prototype.hide;
  if (typeof origHide === 'function') {
    V.prototype.hide = function(...args) {
      this._pendingInitialAlign = false;
      const result = origHide.apply(this, args);
      // 若处于非动画直接关闭（例如 hide(true)）且 body 已无 viewer-open，立即恢复
      if (!this.hiding && !this.isShown && (!document.body || !document.body.classList.contains('viewer-open'))) {
        document.documentElement.classList.remove('viewer-open');
        if (!window.globalModal || !window.globalModal.isScrollLocked) {
          document.documentElement.style.removeProperty('--scrollbar-compensate');
        }
      }
      return result;
    };
  }

  const origDestroy = V.prototype.destroy;
  if (typeof origDestroy === 'function') {
    V.prototype.destroy = function(...args) {
      const result = origDestroy.apply(this, args);
      if (!document.body || !document.body.classList.contains('viewer-open')) {
        document.documentElement.classList.remove('viewer-open');
        if (!window.globalModal || !window.globalModal.isScrollLocked) {
          document.documentElement.style.removeProperty('--scrollbar-compensate');
        }
      }
      return result;
    };
  }

  // 兼容性补充：若有代码调用了 open / close
  if (!V.prototype.open && typeof V.prototype.show === 'function') {
    V.prototype.open = V.prototype.show;
  }
  if (!V.prototype.close && typeof V.prototype.hide === 'function') {
    V.prototype.close = V.prototype.hide;
  }
}

window.syncViewerOpenToHtml = syncViewerOpenToHtml;

// 全局监听与初始化 Viewer.js 滚动补偿联动
(function initViewerCompensationLifecycle() {
  function cleanupCompensation() {
    const isViewerOpen = document.body && document.body.classList.contains('viewer-open');
    if (!isViewerOpen) {
      document.documentElement.classList.remove('viewer-open');
      if (!window.globalModal || !window.globalModal.isScrollLocked) {
        document.documentElement.style.removeProperty('--scrollbar-compensate');
      }
    }
  }

  // 1. 立即执行一次检查与挂载
  syncViewerOpenToHtml();
  document.addEventListener('DOMContentLoaded', syncViewerOpenToHtml);

  // 2. 劫持 window.Viewer 属性：应对异步或延迟加载 viewer.min.js 的情况
  let _Viewer = window.Viewer;
  try {
    Object.defineProperty(window, 'Viewer', {
      configurable: true,
      enumerable: true,
      get() {
        return _Viewer;
      },
      set(val) {
        _Viewer = val;
        syncViewerOpenToHtml();
      }
    });
  } catch (e) {
    // 忽略在严格或不可配置环境下的拦截失败
  }

  // 3. 监听 body 的 class 变化：Viewer.js 在关闭动画完成后会移除 body 上的 viewer-open 类
  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(() => {
      cleanupCompensation();
    });

    const startObserver = () => {
      if (document.body) {
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }
    };

    if (document.body) {
      startObserver();
    } else {
      document.addEventListener('DOMContentLoaded', startObserver);
    }
  }

  // 4. 全局监听 hidden 事件（Viewer.js 关闭完成后会触发冒泡的 hidden 事件）
  document.addEventListener('hidden', () => {
    cleanupCompensation();
  }, true);
})();