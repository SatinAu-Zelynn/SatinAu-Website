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
  var CDN_CF = 'https://cdn-cf.satinau.cn';
  var CDN_EO = 'https://cdn-eo.satinau.cn';
  var THEME_MODE_KEY = 'setting_theme_mode';
  var THEME_COLOR_KEY = 'setting_theme_color';
  var CDN_SOURCE_KEY = 'setting_cdn_source';

  /* ========== 基础 ES3 DOM / 存储 / 网络工具 ========== */
  function on(el, evt, fn) {
    if (!el) return;
    if (el.addEventListener) {
      el.addEventListener(evt, fn, false);
    } else if (el.attachEvent) {
      el.attachEvent('on' + evt, fn);
    }
  }

  function trimStr(s) {
    return String(s || '').replace(/^\s+|\s+$/g, '');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hasClass(el, cls) {
    if (!el) return false;
    var cur = ' ' + (el.className || '') + ' ';
    return cur.indexOf(' ' + cls + ' ') !== -1;
  }

  function addClass(el, cls) {
    if (!el || hasClass(el, cls)) return;
    el.className = trimStr((el.className || '') + ' ' + cls);
  }

  function removeClass(el, cls) {
    if (!el) return;
    var cur = ' ' + (el.className || '') + ' ';
    while (cur.indexOf(' ' + cls + ' ') !== -1) {
      cur = cur.replace(' ' + cls + ' ', ' ');
    }
    el.className = trimStr(cur);
  }

  function readStore(key) {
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
        var part = trimStr(pairs[i]);
        if (part.indexOf(prefix) === 0) {
          return decodeURIComponent(part.substring(prefix.length));
        }
      }
    } catch (e2) {}
    return null;
  }

  function writeStore(key, val) {
    try {
      if (window.localStorage && typeof window.localStorage.setItem === 'function') {
        window.localStorage.setItem(key, String(val));
      }
    } catch (e) {}
    try {
      document.cookie = key + '=' + encodeURIComponent(String(val)) + '; path=/; max-age=31536000';
    } catch (e2) {}
  }

  function removeStore(key) {
    try {
      if (window.localStorage && typeof window.localStorage.removeItem === 'function') {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}
    try {
      document.cookie = key + '=; path=/; max-age=0';
    } catch (e2) {}
  }

  function isLegacyHttp() {
    var ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    var isHttp = typeof window.location !== 'undefined' && window.location.protocol === 'http:';
    return isHttp && (/MSIE [5-8]\./i.test(ua) || !window.XMLHttpRequest);
  }

  function isSatinauHost() {
    var host = typeof window.location !== 'undefined' ? (window.location.hostname || '') : '';
    return /(^|\.)satinau\.cn$/i.test(host);
  }

  function getCdnBases() {
    var src = readStore(CDN_SOURCE_KEY);
    if (src === 'eo') return [CDN_EO, CDN_CF];
    return [CDN_CF, CDN_EO];
  }

  function buildCdnUrl(path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    var clean = path.charAt(0) === '/' ? path : '/' + path;
    if (isLegacyHttp() && isSatinauHost()) {
      return '/__cdn' + clean;
    }
    return getCdnBases()[0] + clean;
  }

  function xhrRaw(url, cb) {
    var done = false;
    function finish(err, text) {
      if (done) return;
      done = true;
      cb(err, text);
    }

    try {
      var xhr = null;
      var isActiveX = false;
      if (window.XMLHttpRequest) {
        xhr = new XMLHttpRequest();
      } else if (window.ActiveXObject) {
        isActiveX = true;
        try { xhr = new ActiveXObject('Msxml2.XMLHTTP'); } catch (eAx) {
          xhr = new ActiveXObject('Microsoft.XMLHTTP');
        }
      }
      var isSameOrigin = url.charAt(0) === '/' || (window.location && window.location.host && url.indexOf(window.location.host) !== -1);
      var canUseXhr = !!xhr && (isSameOrigin || isActiveX || !window.XDomainRequest || ('withCredentials' in xhr));
      if (canUseXhr) {
        xhr.open('GET', url, true);
        xhr.onreadystatechange = function () {
          if (xhr.readyState === 4) {
            if ((xhr.status >= 200 && xhr.status < 300) || xhr.status === 304) {
              finish(null, xhr.responseText);
            } else {
              finish(new Error('HTTP ' + xhr.status));
            }
          }
        };
        if (!isActiveX) {
          try {
            xhr.onerror = function () {
              finish(new Error('Network error'));
            };
          } catch (eErr) {}
        }
        xhr.send(null);
        return;
      }
    } catch (e) {}

    if (window.XDomainRequest) {
      try {
        var xdr = new XDomainRequest();
        xdr.open('get', url);
        xdr.onload = function () {
          finish(null, xdr.responseText);
        };
        xdr.onerror = function () {
          finish(new Error('XDR error'));
        };
        xdr.ontimeout = function () {
          finish(new Error('XDR timeout'));
        };
        xdr.send();
        return;
      } catch (e2) {}
    }

    finish(new Error('XHR unsupported'));
  }

  var jsonpSeq = 0;
  function jsonpGet(url, cb) {
    var cbName = '__compat_cb_' + (++jsonpSeq);
    var done = false;
    var timer = null;
    var script = document.createElement('script');
    var head = document.getElementsByTagName('head')[0] || document.documentElement || document.body;

    function cleanup() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
      if (script && script.parentNode) {
        try { script.parentNode.removeChild(script); } catch (e2) {}
      }
    }

    window[cbName] = function (data, errMsg) {
      if (done) return;
      done = true;
      cleanup();
      if (errMsg || data === null || typeof data === 'undefined') {
        cb(new Error(errMsg || 'JSONP error'));
      } else {
        cb(null, data);
      }
    };

    timer = setTimeout(function () {
      if (done) return;
      done = true;
      cleanup();
      cb(new Error('JSONP timeout'));
    }, 12000);

    var qIdx = url.indexOf('?');
    var pathPart = qIdx === -1 ? url : url.substring(0, qIdx);
    var queryPart = qIdx === -1 ? '' : url.substring(qIdx);
    if (/[^\x21-\x7E]/.test(pathPart)) {
      try { pathPart = encodeURI(pathPart); } catch (eUri) {}
    }
    var safeUrl = pathPart + queryPart;

    script.type = 'text/javascript';
    script.charset = 'utf-8';
    script.src = safeUrl + (safeUrl.indexOf('?') === -1 ? '?' : '&') + 'jsonp=' + cbName;
    if (head) {
      head.appendChild(script);
    } else {
      cleanup();
      cb(new Error('No document head'));
    }
  }

  function xhrGet(path, cb) {
    if (/^https?:\/\//i.test(path)) {
      xhrRaw(path, cb);
      return;
    }
    var clean = path.charAt(0) === '/' ? path : '/' + path;
    if (isLegacyHttp() && isSatinauHost()) {
      jsonpGet('/__cdn' + clean, cb);
      return;
    }
    var bases = getCdnBases();
    xhrRaw(bases[0] + clean, function (err, text) {
      if (!err) {
        cb(null, text);
      } else {
        xhrRaw(bases[1] + clean, cb);
      }
    });
  }

  function parseJsonSafe(str) {
    if (window.JSON && typeof window.JSON.parse === 'function') {
      return window.JSON.parse(str);
    }
    return (new Function('return (' + str + ')'))();
  }

  /* ========== 禁用页面内联现代 <style> 标签 ========== */
  function disableInlinePageStyles() {
    var styles = document.getElementsByTagName('style');
    var i;
    for (i = 0; i < styles.length; i++) {
      if (!styles[i].getAttribute('data-compat-style')) {
        styles[i].disabled = true;
      }
    }
  }

  /* ========== 主题与强调色 ========== */
  var ACCENT_KEYS = ['default', 'purple', 'pink', 'orange', 'green', 'cyan'];

  function applyCompatTheme() {
    var root = document.documentElement;
    if (!root) return;
    var mode = readStore(THEME_MODE_KEY) || 'system';
    var isDark = false;
    if (mode === 'dark') {
      isDark = true;
    } else if (mode === 'light') {
      isDark = false;
    } else if (window.matchMedia) {
      try {
        isDark = !!window.matchMedia('(prefers-color-scheme: dark)').matches;
      } catch (e) {}
    }
    if (isDark) addClass(root, 'compat-dark');
    else removeClass(root, 'compat-dark');

    var accent = readStore(THEME_COLOR_KEY) || 'default';
    var i;
    for (i = 0; i < ACCENT_KEYS.length; i++) {
      removeClass(root, 'compat-accent-' + ACCENT_KEYS[i]);
    }
    addClass(root, 'compat-accent-' + accent);
  }

  /* ========== Toast 提示 ========== */
  var toastTimer = null;
  window.showToast = function (msg) {
    if (!document.body) return;
    var el = document.getElementById('compatToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'compatToast';
      el.className = 'compat-toast';
      document.body.appendChild(el);
    }
    el.innerHTML = escapeHtml(msg);
    if (!window.XMLHttpRequest) {
      var st = (document.documentElement && document.documentElement.scrollTop) || (document.body && document.body.scrollTop) || 0;
      el.style.top = (st + 60) + 'px';
      el.style.bottom = 'auto';
    }
    el.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.style.display = 'none';
    }, 2600);
  };

  /* ========== 常驻升级提示横幅 ========== */
  function renderUpgradeBanner() {
    if (typeof window.isForcedCompatibilityMode !== 'function' || !window.isForcedCompatibilityMode()) return;
    if (!document.body || document.getElementById('compatPersistentNotice')) return;

    var banner = document.createElement('div');
    banner.id = 'compatPersistentNotice';
    banner.className = 'compat-upgrade-banner';
    banner.innerHTML =
      '<div class="compat-upgrade-banner-inner">' +
        '<span class="compat-upgrade-title">兼容模式运行中</span>' +
        '<span>当前浏览器不受支持，已强制启用兼容模式以保证内容完整浏览。建议升级浏览器或更换设备以获得最佳体验。</span>' +
        '<a class="compat-notify-link" href="https://support.satinau.cn/website/compatibility.html" target="_blank">查看兼容性详情</a>' +
      '</div>';

    if (document.body.firstChild) {
      document.body.insertBefore(banner, document.body.firstChild);
    } else {
      document.body.appendChild(banner);
    }
  }

  /* ========== 简易弹窗与设置弹窗 ========== */
  function ensureModalDom() {
    var backdrop = document.getElementById('compatModalBackdrop');
    var modal = document.getElementById('compatModal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'compatModalBackdrop';
      backdrop.className = 'compat-modal-backdrop';
      document.body.appendChild(backdrop);
      on(backdrop, 'click', closeCompatModal);
    }
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'compatModal';
      modal.className = 'compat-modal';
      document.body.appendChild(modal);
    }
    return { backdrop: backdrop, modal: modal };
  }

  function closeCompatModal() {
    var backdrop = document.getElementById('compatModalBackdrop');
    var modal = document.getElementById('compatModal');
    if (backdrop) backdrop.style.display = 'none';
    if (modal) {
      modal.style.display = 'none';
      modal.innerHTML = '';
    }
  }

  function openCompatModal(title, bodyHtml) {
    var dom = ensureModalDom();
    dom.modal.innerHTML =
      '<div class="compat-modal-header">' +
        '<button type="button" class="compat-btn compat-modal-close" id="compatModalCloseBtn">关闭</button>' +
        '<span>' + escapeHtml(title) + '</span>' +
      '</div>' +
      '<div id="compatModalBody">' + bodyHtml + '</div>';
    dom.backdrop.style.display = 'block';
    if (!window.XMLHttpRequest) {
      var st = (document.documentElement && document.documentElement.scrollTop) || (document.body && document.body.scrollTop) || 0;
      dom.backdrop.style.top = st + 'px';
      dom.modal.style.top = (st + 36) + 'px';
    }
    dom.modal.style.display = 'block';
    on(document.getElementById('compatModalCloseBtn'), 'click', closeCompatModal);
  }

  window.openSettingsModal = function () {
    var compatInfo = typeof window.getBrowserCompatibilityInfo === 'function' ? window.getBrowserCompatibilityInfo() : { tier: 'compat' };
    var browserTier = compatInfo.tier || 'compat';
    var forcedCompat = browserTier === 'compat';
    var currentSiteMode = typeof window.getSiteMode === 'function' ? window.getSiteMode() : 'compat';
    var currentPerfTier = typeof window.getPerformanceTier === 'function' ? window.getPerformanceTier() : 'efficiency';
    var currentMode = readStore(THEME_MODE_KEY) || 'system';
    var currentColor = readStore(THEME_COLOR_KEY) || 'default';
    var currentCdn = readStore(CDN_SOURCE_KEY) || 'auto';

    var compatDesc = forcedCompat
      ? '当前浏览器不受支持，已强制启用兼容模式'
      : (browserTier === 'performance'
        ? '当前浏览器支持性能模式（效率档）与兼容模式，可切换后刷新生效'
        : '当前浏览器支持完整、性能、兼容全部模式，切换后将刷新生效');

    var disabledItems = [
      { id: 'hdrModeToggle', label: 'HDR 图片模式', desc: 'AVIF 高动态范围图片加载（兼容模式下已禁用）' },
      { id: 'live2dToggle', label: '虚拟形象 (Live2D)', desc: '在屏幕边缘显示小雪狐泽凌（兼容模式下已禁用）' },
      { id: 'multitaskToggle', label: '多任务管理', desc: '在导航栏多任务中心管理弹窗（兼容模式下已禁用）' },
      { id: 'autoHideNavToggle', label: '自动隐藏导航栏', desc: '滚动时自动收起导航栏（兼容模式下已禁用）' },
      { id: 'customRightClickMenuToggle', label: '替换默认右键菜单', desc: '使用自定义右键菜单（兼容模式下已禁用）' },
      { id: 'nativeNotificationToggle', label: '系统原生通知', desc: '使用系统推送通知（兼容模式下已禁用）' }
    ];

    var disabledHtml = '';
    var i;
    for (i = 0; i < disabledItems.length; i++) {
      var item = disabledItems[i];
      disabledHtml +=
        '<div class="compat-setting-row is-disabled">' +
          '<label><input type="checkbox" id="' + item.id + '" disabled="disabled"> <strong>' + escapeHtml(item.label) + '</strong></label>' +
          '<span class="compat-setting-desc">' + escapeHtml(item.desc) + '</span>' +
        '</div>';
    }

    var html =
      '<div class="compat-setting-group-title">外观与模式</div>' +
      '<div class="compat-setting-row">' +
        '<strong>颜色模式</strong>' +
        '<div class="compat-setting-control">' +
          '<button type="button" class="compat-btn' + (currentMode === 'system' ? ' compat-btn-primary' : '') + '" data-compat-theme="system">跟随系统</button>' +
          '<button type="button" class="compat-btn' + (currentMode === 'light' ? ' compat-btn-primary' : '') + '" data-compat-theme="light">明亮</button>' +
          '<button type="button" class="compat-btn' + (currentMode === 'dark' ? ' compat-btn-primary' : '') + '" data-compat-theme="dark">深色</button>' +
        '</div>' +
      '</div>' +
      '<div class="compat-setting-row">' +
        '<strong>主题色</strong>' +
        '<div class="compat-setting-control">' +
          '<button type="button" class="compat-btn' + (currentColor === 'default' ? ' compat-btn-primary' : '') + '" data-compat-color="default">默认蓝</button>' +
          '<button type="button" class="compat-btn' + (currentColor === 'purple' ? ' compat-btn-primary' : '') + '" data-compat-color="purple">霓虹紫</button>' +
          '<button type="button" class="compat-btn' + (currentColor === 'pink' ? ' compat-btn-primary' : '') + '" data-compat-color="pink">活力粉</button>' +
          '<button type="button" class="compat-btn' + (currentColor === 'orange' ? ' compat-btn-primary' : '') + '" data-compat-color="orange">暖阳橙</button>' +
          '<button type="button" class="compat-btn' + (currentColor === 'green' ? ' compat-btn-primary' : '') + '" data-compat-color="green">薄荷绿</button>' +
          '<button type="button" class="compat-btn' + (currentColor === 'cyan' ? ' compat-btn-primary' : '') + '" data-compat-color="cyan">青色</button>' +
        '</div>' +
      '</div>' +
      '<div class="compat-setting-row">' +
        '<strong>兼容性</strong>' +
        '<span class="compat-setting-desc">' + escapeHtml(compatDesc) + '</span>' +
        '<div class="compat-setting-control">' +
          '<button type="button" class="compat-btn' + (currentSiteMode === 'full' ? ' compat-btn-primary' : '') + (browserTier !== 'full' ? ' compat-btn-locked' : '') + '"' + (browserTier !== 'full' ? ' disabled="disabled"' : (currentSiteMode === 'full' ? ' disabled="disabled" style="cursor:default;"' : '')) + ' data-compat-sitemode="full">完整</button>' +
          '<button type="button" class="compat-btn' + (currentSiteMode === 'performance' ? ' compat-btn-primary' : '') + (browserTier === 'compat' ? ' compat-btn-locked' : '') + '"' + (browserTier === 'compat' ? ' disabled="disabled"' : (currentSiteMode === 'performance' ? ' disabled="disabled" style="cursor:default;"' : '')) + ' data-compat-sitemode="performance">性能</button>' +
          '<button type="button" class="compat-btn' + (currentSiteMode === 'compat' ? ' compat-btn-primary' : '') + '"' + (currentSiteMode === 'compat' ? ' disabled="disabled" style="cursor:default;"' : '') + ' data-compat-sitemode="compat">兼容</button>' +
        '</div>' +
      '</div>' +
      '<div class="compat-setting-group-title">高级功能（兼容模式下不可用）</div>' +
      disabledHtml +
      '<div class="compat-setting-group-title">线路与帮助</div>' +
      '<div class="compat-setting-row">' +
        '<strong>静态资源线路</strong>' +
        '<div class="compat-setting-control">' +
          '<button type="button" class="compat-btn' + (currentCdn === 'auto' ? ' compat-btn-primary' : '') + '" data-compat-cdn="auto">自动</button>' +
          '<button type="button" class="compat-btn' + (currentCdn === 'cf' ? ' compat-btn-primary' : '') + '" data-compat-cdn="cf">Cloudflare</button>' +
          '<button type="button" class="compat-btn' + (currentCdn === 'eo' ? ' compat-btn-primary' : '') + '" data-compat-cdn="eo">EdgeOne</button>' +
        '</div>' +
      '</div>' +
      '<div class="compat-setting-row">' +
        '<a class="compat-btn" href="https://support.satinau.cn/website/" target="_blank">帮助中心</a>' +
        '<a class="compat-btn" href="https://support.satinau.cn/website/agreement.html" target="_blank" rel="noopener noreferrer">用户协议</a>' +
        '<a class="compat-btn" href="https://support.satinau.cn/website/compatibility.html" target="_blank">浏览器兼容性检测</a>' +
        '<button type="button" class="compat-btn" id="compatResetSettingsBtn">恢复默认设置</button>' +
      '</div>';

    openCompatModal('网站设置（兼容模式）', html);

    var bodyEl = document.getElementById('compatModalBody');
    if (bodyEl) {
      var btns = bodyEl.getElementsByTagName('button');
      for (i = 0; i < btns.length; i++) {
        (function (btn) {
          var tVal = btn.getAttribute('data-compat-theme');
          var cVal = btn.getAttribute('data-compat-color');
          var cdnVal = btn.getAttribute('data-compat-cdn');
          var modeVal = btn.getAttribute('data-compat-sitemode');
          var tierVal = btn.getAttribute('data-compat-perftier');
          if (modeVal) {
            on(btn, 'click', function () {
              if (btn.disabled || modeVal === currentSiteMode) return;
              if (typeof window.setSiteMode === 'function') {
                window.setSiteMode(modeVal, currentPerfTier);
              }
            });
          } else if (tierVal) {
            on(btn, 'click', function () {
              if (btn.disabled || (currentSiteMode === 'performance' && tierVal === currentPerfTier)) return;
              if (typeof window.setPerformanceTier === 'function') {
                window.setPerformanceTier(tierVal);
              }
            });
          } else if (tVal) {
            on(btn, 'click', function () {
              if (tVal === 'system') removeStore(THEME_MODE_KEY);
              else writeStore(THEME_MODE_KEY, tVal);
              applyCompatTheme();
              window.openSettingsModal();
              window.showToast('颜色模式已更新');
            });
          } else if (cVal) {
            on(btn, 'click', function () {
              writeStore(THEME_COLOR_KEY, cVal);
              applyCompatTheme();
              window.openSettingsModal();
              window.showToast('主题色已更新');
            });
          } else if (cdnVal) {
            on(btn, 'click', function () {
              if (cdnVal === 'auto') removeStore(CDN_SOURCE_KEY);
              else writeStore(CDN_SOURCE_KEY, cdnVal);
              window.openSettingsModal();
              window.showToast('资源线路已切换');
            });
          }
        })(btns[i]);
      }
    }

    var resetBtn = document.getElementById('compatResetSettingsBtn');
    if (resetBtn) {
      on(resetBtn, 'click', function () {
        var keys = [
          'setting_font_mode', 'setting_theme_color', 'setting_theme_mode',
          'setting_site_mode', 'setting_perf_tier',
          'setting_compatibility_mode_enabled', 'setting_performance_mode_enabled',
          'has_compatibility_checked', 'setting_autohide_nav_enabled',
          'setting_multitask_enabled', 'setting_native_notifications_enabled',
          'setting_custom_context_menu_enabled', 'enableHDR', 'setting_cdn_source',
          'setting_cdn_auto_picked', 'setting_live2d_enabled',
          'setting_live2d_position', 'setting_live2d_size'
        ];
        for (i = 0; i < keys.length; i++) {
          removeStore(keys[i]);
        }
        window.showToast('已重置设置，正在刷新...');
        setTimeout(function () { location.reload(); }, 500);
      });
    }
  };

  /* ========== #globalModal 兼容垫片（支持页面原有 onclick 调用） ========== */
  function attachGlobalModalShim() {
    var el = document.getElementById('globalModal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'globalModal';
      document.body.appendChild(el);
    }

    el['with'] = function () { return el; };

    el.alert = function (message, url) {
      if (url && typeof window.confirm === 'function') {
        if (window.confirm(message)) {
          window.open(url, '_blank');
        }
        return;
      }
      if (!url && typeof window.alert === 'function') {
        window.alert(message);
        return;
      }
      var html =
        '<p>' + escapeHtml(message) + '</p>' +
        '<div style="margin-top:14px;">' +
          (url ? '<a class="compat-btn compat-btn-primary" href="' + escapeHtml(url) + '" target="_blank" id="compatModalConfirmLink">确定前往</a>' : '') +
          '<button type="button" class="compat-btn" id="compatModalCancelBtn">取消</button>' +
        '</div>';
      openCompatModal('提示', html);
      on(document.getElementById('compatModalCancelBtn'), 'click', closeCompatModal);
      var link = document.getElementById('compatModalConfirmLink');
      if (link) on(link, 'click', closeCompatModal);
    };

    el.confirmAction = function (message, onConfirm, confirmText) {
      if (typeof window.confirm === 'function') {
        if (window.confirm(message) && typeof onConfirm === 'function') {
          onConfirm();
        }
        return;
      }
      var html =
        '<p>' + escapeHtml(message) + '</p>' +
        '<div style="margin-top:14px;">' +
          '<button type="button" class="compat-btn compat-btn-primary" id="compatConfirmOkBtn">' + escapeHtml(confirmText || '确认') + '</button>' +
          '<button type="button" class="compat-btn" id="compatConfirmCancelBtn">取消</button>' +
        '</div>';
      openCompatModal('确认操作', html);
      on(document.getElementById('compatConfirmCancelBtn'), 'click', closeCompatModal);
      on(document.getElementById('compatConfirmOkBtn'), 'click', function () {
        closeCompatModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    };

    el.openWeb = function (url) {
      if (url) window.open(url, '_blank');
    };

    el.email = function () {
      var html =
        '<p>点击下方邮箱地址联系我：</p>' +
        '<div style="margin:8px 0;"><a class="compat-btn" href="mailto:zelynn@satinau.cn">zelynn@satinau.cn</a></div>' +
        '<div style="margin:8px 0;"><a class="compat-btn" href="mailto:contact@satinau.cn">contact@satinau.cn</a></div>';
      openCompatModal('邮箱联系', html);
    };

    el.wechat = function () {
      var qrProto = isLegacyHttp() ? 'http://' : 'https://';
      var qrUrl = qrProto + 'api.qrserver.com/v1/create-qr-code/?size=240x240&data=https://u.wechat.com/MASBAq1qageU9c51LoYg2-Q?s=2';
      var html =
        '<div style="text-align:center;">' +
          '<img src="' + escapeHtml(qrUrl) + '" alt="WeChat QR" style="max-width:240px; height:auto;">' +
          '<p style="margin-top:10px;">微信扫码加我</p>' +
        '</div>';
      openCompatModal('微信联系', html);
    };

    el.showWallpaper = function () {
      if (typeof window.alert === 'function') {
        window.alert('壁纸：暂无，敬请期待');
        return;
      }
      openCompatModal('壁纸', '<p>暂无壁纸资源，敬请期待。</p>');
    };

    el.showDecoration = function () {
      var html =
        '<p>QQ 聊天气泡预览：</p>' +
        '<p><img src="/public/qqbubble.png" alt="QQ气泡" style="max-width:260px;"></p>';
      openCompatModal('装扮预览', html);
    };
  }

  /* ========== 导航栏与页脚渲染 ========== */
  function renderCompatNav() {
    var navEl = document.getElementsByTagName('navigate-bar')[0];
    var path = (window.location && window.location.pathname) ? window.location.pathname.toLowerCase() : '/';
    var items = [
      { href: '/index.html', match: /^\/(index\.html)?$/, label: '首页' },
      { href: '/blog.html', match: /^\/blog/, label: '博客' },
      { href: '/zelynn.html', match: /^\/zelynn/, label: '泽凌' },
      { href: '/pages/moments.html', match: /^\/pages\/moments/, label: '动态' },
      { href: '/pages/aboutme.html', match: /^\/pages\/aboutme/, label: '关于我' },
      { href: '/pages/friendlink.html', match: /^\/pages\/friendlink/, label: '友链' },
      { href: '/pages/playlist.html', match: /^\/pages\/playlist/, label: '歌单' }
    ];

    var html = '<div class="compat-nav-inner">';
    var i;
    for (i = 0; i < items.length; i++) {
      var isActive = items[i].match.test(path);
      html += '<a href="' + items[i].href + '"' + (isActive ? ' class="active"' : '') + '>' + items[i].label + '</a>';
    }
    html += '<button type="button" id="compatNavSettingsBtn">设置</button>';
    html += '</div>';

    var bar = document.createElement('div');
    bar.className = 'compat-nav';
    bar.innerHTML = html;

    if (navEl && navEl.parentNode) {
      navEl.parentNode.removeChild(navEl);
    }
    if (document.body) {
      var banner = document.getElementById('compatPersistentNotice');
      if (banner && banner.nextSibling) {
        document.body.insertBefore(bar, banner.nextSibling);
      } else if (banner && banner.parentNode === document.body) {
        document.body.appendChild(bar);
      } else if (document.body.firstChild) {
        document.body.insertBefore(bar, document.body.firstChild);
      } else {
        document.body.appendChild(bar);
      }
    }

    on(document.getElementById('compatNavSettingsBtn'), 'click', function () {
      window.openSettingsModal();
    });
  }

  function renderCompatFooter() {
    var footerHost = document.getElementsByTagName('site-footer')[0];
    if (!footerHost || !footerHost.parentNode) return;
    var buildInfo = window.BUILD_INFO || '构建信息未注入';
    var footer = document.createElement('div');
    footer.className = 'compat-footer';
    footer.innerHTML =
      '<footer>' +
        '<p>' +
          '<span id="build-info">' + buildInfo + '</span> ' +
          '<span class="footer-links">' +
            '<a href="javascript:void(0);" onclick="document.getElementById(\'globalModal\').openWeb(\'https://status.satinau.cn\')">站点状态</a>' +
          '</span>' +
          '<br>' +
          '<span>&copy;</span> 2025-2026 缎金SatinAu. 保留所有权利 ' +
          '<span class="footer-links">' +
            '<a href="https://support.satinau.cn/website/agreement.html" target="_blank" rel="noopener noreferrer">用户协议</a>' +
            '<a href="https://support.satinau.cn/website/" target="_blank" rel="noopener noreferrer">帮助中心</a>' +
            '<a href="https://github.com/SatinAu-Zelynn/SatinAu-Website-Classic/issues/new" target="_blank">问题反馈</a>' +
          '</span>' +
          '<br>' +
          '<a href="javascript:void(0);" onclick="document.getElementById(\'globalModal\').alert(\'是否跳转到 萌国ICP备案？\',\'https://icp.gov.moe/?keyword=20259950\')">萌ICP备20259950号</a>' +
          '<a href="javascript:void(0);" onclick="document.getElementById(\'globalModal\').alert(\'是否跳转到 随机友链（开往）？\',\'https://www.travellings.cn/go.html\')" title="开往-友链接力">开往-友链接力</a>' +
          '<a href="javascript:void(0);" onclick="document.getElementById(\'globalModal\').alert(\'是否跳转到 随机友链（十年之约）？\',\'https://www.foreverblog.cn/go.html\')">十年之约</a>' +
        '</p>' +
        '<p>To promote social progress and better standards of life in larger freedom</p>' +
      '</footer>';
    footerHost.parentNode.replaceChild(footer, footerHost);
  }

  /* ========== 纯 ES3 轻量级 Markdown 解析器 ========== */
  function renderInlineMd(text) {
    var s = escapeHtml(text);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, function (_m, alt, src) {
      var finalSrc = /^https?:\/\//i.test(src) || src.charAt(0) === '/' ? src : buildCdnUrl('/' + src);
      return '<img src="' + escapeHtml(finalSrc) + '" alt="' + escapeHtml(alt) + '">';
    });
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return s;
  }

  function renderMarkdown(md) {
    var lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    var out = [];
    var inCode = false;
    var codeBuf = [];
    var inList = false;
    var i;

    for (i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (/^```/.test(line)) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        if (inCode) {
          out.push('<pre><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>');
          codeBuf = [];
          inCode = false;
        } else {
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        codeBuf.push(line);
        continue;
      }

      var trimmed = trimStr(line);
      if (!trimmed) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        continue;
      }

      if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        out.push('<hr>');
        continue;
      }

      var hm = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (hm) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        var lvl = hm[1].length;
        out.push('<h' + lvl + '>' + renderInlineMd(hm[2]) + '</h' + lvl + '>');
        continue;
      }

      if (trimmed.indexOf('> ') === 0) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        out.push('<blockquote>' + renderInlineMd(trimmed.substring(2)) + '</blockquote>');
        continue;
      }

      var lm = trimmed.match(/^[-*+]\s+(.*)$/) || trimmed.match(/^\d+\.\s+(.*)$/);
      if (lm) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        out.push('<li>' + renderInlineMd(lm[1]) + '</li>');
        continue;
      }

      if (inList) {
        out.push('</ul>');
        inList = false;
      }
      out.push('<p>' + renderInlineMd(trimmed) + '</p>');
    }

    if (inList) out.push('</ul>');
    if (inCode && codeBuf.length > 0) {
      out.push('<pre><code>' + escapeHtml(codeBuf.join('\n')) + '</code></pre>');
    }
    return out.join('\n');
  }

  /* ========== 纯 ES3 YAML 友链解析器 ========== */
  function parseFriendlinkYaml(text) {
    var lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    var list = [];
    var current = null;
    var i;

    for (i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var t = trimStr(raw);
      if (!t || t.charAt(0) === '#') continue;

      if (t.indexOf('- ') === 0) {
        if (current) list.push(current);
        current = {};
        t = trimStr(t.substring(2));
      }
      if (!current) continue;

      var colonIdx = t.indexOf(':');
      if (colonIdx > 0) {
        var k = trimStr(t.substring(0, colonIdx));
        var v = trimStr(t.substring(colonIdx + 1));
        if ((v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') || (v.charAt(0) === "'" && v.charAt(v.length - 1) === "'")) {
          v = v.substring(1, v.length - 1);
        }
        current[k] = v;
      }
    }
    if (current) list.push(current);
    return list;
  }

  /* ========== 各页面兼容控制器 ========== */
  function initIndexCompat() {
    var steamList = document.getElementById('steam-games-list');
    var qzoneList = document.getElementById('qzone-status-list');
    var carousel = document.getElementById('activity-carousel');
    if (!carousel) return;

    var titleEl = document.getElementById('activity-current-title');
    var subtitleEl = document.getElementById('activity-current-subtitle');
    var buttons = [];
    var slides = [];
    var allBtns = carousel.getElementsByTagName('button');
    var allDivs = carousel.getElementsByTagName('div');
    var i;

    for (i = 0; i < allBtns.length; i++) {
      if (allBtns[i].getAttribute('data-activity-target') !== null) {
        buttons.push(allBtns[i]);
      }
    }
    for (i = 0; i < allDivs.length; i++) {
      if (allDivs[i].getAttribute('data-activity-slide') !== null) {
        slides.push(allDivs[i]);
      }
    }

    function switchSlide(targetIdx) {
      var k;
      for (k = 0; k < slides.length; k++) {
        if (k === targetIdx) {
          slides[k].style.display = 'block';
          slides[k].removeAttribute('hidden');
          if (titleEl) titleEl.innerHTML = escapeHtml(slides[k].getAttribute('data-activity-title') || '');
          if (subtitleEl) subtitleEl.innerHTML = escapeHtml(slides[k].getAttribute('data-activity-subtitle') || '');
        } else {
          slides[k].style.display = 'none';
          slides[k].setAttribute('hidden', 'hidden');
        }
      }
      for (k = 0; k < buttons.length; k++) {
        if (k === targetIdx) addClass(buttons[k], 'is-active');
        else removeClass(buttons[k], 'is-active');
      }
    }

    for (i = 0; i < buttons.length; i++) {
      (function (btn) {
        if (typeof SVGElement === 'undefined') {
          var targetVal = btn.getAttribute('data-activity-target');
          var label = targetVal === '0' ? 'Steam' : (targetVal === '1' ? 'QQ空间' : (btn.getAttribute('aria-label') || ''));
          if (label) btn.innerHTML = escapeHtml(label);
        }
        on(btn, 'click', function () {
          var idx = parseInt(btn.getAttribute('data-activity-target'), 10);
          if (!isNaN(idx)) switchSlide(idx);
        });
      })(buttons[i]);
    }
    switchSlide(0);

    if (steamList) {
      var steamId = (window.SITE_CONFIG && window.SITE_CONFIG.STEAM_ID) ? window.SITE_CONFIG.STEAM_ID : '';
      var steamUrl = '/api/steam/recent' + (steamId ? '?steamid=' + encodeURIComponent(steamId) : '');
      xhrRaw(steamUrl, function (err, text) {
        if (err) {
          steamList.innerHTML = '<div class="contact-card"><div class="text"><div class="label">Steam 最近在玩</div><div class="value">暂时无法获取最近游玩数据</div></div></div>';
          return;
        }
        var data = {};
        try { data = parseJsonSafe(text) || {}; } catch (e) {}
        if (data.success && data.games && data.games.length) {
          var html = '';
          var limit = data.games.length > 3 ? 3 : data.games.length;
          var g;
          for (g = 0; g < limit; g++) {
            var game = data.games[g];
            html +=
              '<div class="activity-card steam-card contact-card">' +
                (game.header_image ? '<div class="activity-media-thumb"><img src="' + escapeHtml(game.header_image) + '" alt="' + escapeHtml(game.name || '') + '"></div>' : '') +
                '<div class="activity-content">' +
                  '<h4 class="activity-item-title">' + escapeHtml(game.name || '') + '</h4>' +
                  '<span class="activity-time-pill">总时长: ' + Math.round(((game.playtime_forever || 0) / 60) * 10) / 10 + ' 小时</span>' +
                '</div>' +
              '</div>';
          }
          steamList.innerHTML = html;
        } else {
          steamList.innerHTML = '<div class="contact-card"><div class="text"><div class="label">Steam 最近在玩</div><div class="value">近期暂无游玩记录</div></div></div>';
        }
      });
    }

    if (qzoneList) {
      xhrRaw('/api/qzone/recent', function (err, text) {
        if (err) {
          qzoneList.innerHTML = '<div class="contact-card"><div class="text"><div class="label">QQ 空间最近说说</div><div class="value">暂时无法获取最近说说</div></div></div>';
          return;
        }
        var data = {};
        try { data = parseJsonSafe(text) || {}; } catch (e) {}
        var posts = data.posts || data.list || [];
        if (data.success && posts.length) {
          var html = '';
          var limit = posts.length > 3 ? 3 : posts.length;
          var pIdx;
          for (pIdx = 0; pIdx < limit; pIdx++) {
            var post = posts[pIdx];
            html +=
              '<div class="activity-card qzone-card contact-card">' +
                '<div class="activity-content">' +
                  '<div class="label">' + escapeHtml(post.date || post.time || '说说') + '</div>' +
                  '<div class="value">' + escapeHtml(post.content || post.text || '') + '</div>' +
                '</div>' +
              '</div>';
          }
          qzoneList.innerHTML = html;
        } else {
          qzoneList.innerHTML = '<div class="contact-card"><div class="text"><div class="label">QQ 空间最近说说</div><div class="value">近期暂无动态</div></div></div>';
        }
      });
    }
  }

  function initBlogCompat() {
    var listEl = document.getElementById('blogList');
    var momentsCard = document.getElementById('momentsCard');
    var searchBox = document.querySelector ? document.querySelector('.search-container') : null;
    var postView = document.getElementById('postView');
    var postContent = document.getElementById('postContent');
    var postTitle = document.getElementById('postTitle');
    var postDate = document.getElementById('postDate');
    var searchInput = document.getElementById('blogSearchInput');
    var backBtn = document.getElementById('backToList');
    if (!listEl) return;

    if (backBtn) {
      backBtn.innerHTML = '&larr; 返回文章列表';
    }

    var allPosts = [];

    function showList() {
      if (postView) postView.style.display = 'none';
      if (listEl) listEl.style.display = 'block';
      if (momentsCard) momentsCard.style.display = 'block';
      if (searchBox) searchBox.style.display = 'block';
    }

    function openPost(post) {
      if (!post || !post.file) return;
      if (listEl) listEl.style.display = 'none';
      if (momentsCard) momentsCard.style.display = 'none';
      if (searchBox) searchBox.style.display = 'none';
      if (postView) postView.style.display = 'block';
      if (postTitle) postTitle.innerHTML = escapeHtml(post.title || '无标题');
      if (postDate) postDate.innerHTML = escapeHtml(post.date || '');
      if (postContent) postContent.innerHTML = '<p>正在加载文章内容...</p>';
      if (window.scrollTo) window.scrollTo(0, 0);

      xhrGet('/blog/' + encodeURIComponent(post.file), function (err, md) {
        if (err) {
          if (postContent) postContent.innerHTML = '<p>文章加载失败，请稍后重试。</p>';
          return;
        }
        if (postContent) postContent.innerHTML = renderMarkdown(md);
      });
    }

    function renderPosts(posts) {
      if (!posts || posts.length === 0) {
        listEl.innerHTML = '<p>未找到匹配的文章。</p>';
        return;
      }
      var html = '';
      var i;
      for (i = 0; i < posts.length; i++) {
        var p = posts[i];
        html +=
          '<a class="compat-blog-item" href="javascript:void(0);" data-post-idx="' + i + '">' +
            '<div class="compat-blog-title">' + escapeHtml(p.title || '无标题') + '</div>' +
            '<div class="compat-blog-meta">' + escapeHtml(p.date || '') + '</div>' +
            (p.summary ? '<div class="compat-blog-summary">' + escapeHtml(p.summary) + '</div>' : '') +
          '</a>';
      }
      listEl.innerHTML = html;

      var items = listEl.getElementsByTagName('a');
      for (i = 0; i < items.length; i++) {
        (function (a, listRef) {
          on(a, 'click', function () {
            var idx = parseInt(a.getAttribute('data-post-idx'), 10);
            if (!isNaN(idx) && listRef[idx]) openPost(listRef[idx]);
          });
        })(items[i], posts);
      }
    }

    if (backBtn) {
      on(backBtn, 'click', showList);
    }

    if (searchInput) {
      on(searchInput, 'keyup', function () {
        var q = trimStr(searchInput.value).toLowerCase();
        if (!q) {
          renderPosts(allPosts);
          return;
        }
        var filtered = [];
        var i;
        for (i = 0; i < allPosts.length; i++) {
          var p = allPosts[i];
          var hay = ((p.title || '') + ' ' + (p.summary || '')).toLowerCase();
          if (hay.indexOf(q) !== -1) filtered.push(p);
        }
        renderPosts(filtered);
      });
    }

    listEl.innerHTML = '<p>正在加载文章列表...</p>';
    xhrGet('/blog/index.json', function (err, text) {
      if (err) {
        listEl.innerHTML = '<p>文章列表加载失败。</p>';
        return;
      }
      try {
        allPosts = parseJsonSafe(text) || [];
      } catch (e) {
        allPosts = [];
      }
      renderPosts(allPosts);

      var m = (window.location.search || '').match(/[?&]post=([^&]+)/);
      if (m && m[1]) {
        var targetSlug = decodeURIComponent(m[1]);
        var i;
        for (i = 0; i < allPosts.length; i++) {
          if (allPosts[i].file === targetSlug || allPosts[i].slug === targetSlug) {
            openPost(allPosts[i]);
            break;
          }
        }
      }
    });
  }

  function initZelynnCompat() {
    window.openZelynnOverview = function () {
      window.open('https://www.kdocs.cn/l/cbnmJFr498XG', '_blank');
    };

    var galleryEl = document.getElementById('zelynnGallery');
    var filterEl = document.getElementById('gallery-filter');
    if (!galleryEl) return;

    var allItems = [];
    var currentTag = '';

    function renderGallery() {
      var html = '';
      var i;
      for (i = 0; i < allItems.length; i++) {
        var item = allItems[i];
        var tags = item.tags || [];
        if (currentTag) {
          var matched = false;
          var t;
          for (t = 0; t < tags.length; t++) {
            if (tags[t] === currentTag) { matched = true; break; }
          }
          if (!matched) continue;
        }
        var fname = item.filename || '';
        var imgUrl = fname ? buildCdnUrl('/zelynn/' + fname + '.webp') : '';
        var linkUrl = item.url || imgUrl;
        var altText = item.alt || item.title || item.name || '泽凌图片';
        html +=
          '<div class="compat-gallery-item">' +
            (imgUrl ? '<a href="' + escapeHtml(linkUrl) + '" target="_blank"><img src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(altText) + '"></a>' : '') +
            '<div class="compat-gallery-caption">' + escapeHtml(altText) + '</div>' +
          '</div>';
      }
      galleryEl.innerHTML = html || '<p>暂无匹配图片。</p>';
    }

    galleryEl.innerHTML = '<p>正在加载设定图集...</p>';
    xhrGet('/zelynn/list.json', function (err, text) {
      if (err) {
        galleryEl.innerHTML = '<p>图集加载失败。</p>';
        return;
      }
      try {
        allItems = parseJsonSafe(text) || [];
      } catch (e) {
        allItems = [];
      }
      if (filterEl) {
        var tagMap = {};
        var tags = [];
        var i;
        var j;
        for (i = 0; i < allItems.length; i++) {
          var tArr = allItems[i].tags || [];
          for (j = 0; j < tArr.length; j++) {
            if (!tagMap[tArr[j]]) {
              tagMap[tArr[j]] = true;
              tags.push(tArr[j]);
            }
          }
        }
        var fHtml = '<button type="button" class="filter-tag active" data-tag="">全部</button>';
        for (i = 0; i < tags.length; i++) {
          fHtml += '<button type="button" class="filter-tag" data-tag="' + escapeHtml(tags[i]) + '">' + escapeHtml(tags[i]) + '</button>';
        }
        filterEl.innerHTML = fHtml;
        var btns = filterEl.getElementsByTagName('button');
        for (i = 0; i < btns.length; i++) {
          (function (btn) {
            on(btn, 'click', function () {
              currentTag = btn.getAttribute('data-tag') || '';
              var k;
              for (k = 0; k < btns.length; k++) removeClass(btns[k], 'active');
              addClass(btn, 'active');
              renderGallery();
            });
          })(btns[i]);
        }
      }
      renderGallery();
    });
  }

  function initAboutMeCompat() {
    var contentEl = document.getElementById('aboutmeContent');
    if (!contentEl) return;
    contentEl.innerHTML = '<p>正在加载简介...</p>';
    xhrGet('/data/aboutme.md', function (err, md) {
      if (err) {
        contentEl.innerHTML = '<p>加载失败。</p>';
        return;
      }
      contentEl.innerHTML = renderMarkdown(md);
    });
  }

  function initMomentsCompat() {
    var listEl = document.getElementById('momentsList');
    var statusMsg = document.getElementById('statusMsg');
    if (!listEl) return;

    xhrGet('/data/moments.json', function (err, text) {
      if (err) {
        if (statusMsg) statusMsg.innerHTML = '加载失败，请刷新重试。';
        return;
      }
      var data = [];
      try {
        data = parseJsonSafe(text) || [];
      } catch (e) {}
      if (statusMsg) statusMsg.style.display = 'none';
      if (!data.length) {
        listEl.innerHTML = '<p>暂时没有动态哦~</p>';
        return;
      }
      data.sort(function (a, b) {
        return new Date(String(b.date || '').replace(/-/g, '/')).getTime() - new Date(String(a.date || '').replace(/-/g, '/')).getTime();
      });

      var html = '';
      var i;
      var j;
      for (i = 0; i < data.length; i++) {
        var item = data[i];
        var imgs = '';
        if (item.images && item.images.length) {
          imgs = '<div class="moment-images">';
          for (j = 0; j < item.images.length; j++) {
            var imgSrc = buildCdnUrl(String(item.images[j]));
            imgs += '<a href="' + escapeHtml(imgSrc) + '" target="_blank"><img src="' + escapeHtml(imgSrc) + '" alt="动态图片"></a>';
          }
          imgs += '</div>';
        }
        html +=
          '<div class="moment-card">' +
            '<div class="moment-date">' + escapeHtml(item.date || '') + '</div>' +
            '<div class="md-body" style="border:0; padding:0;">' + renderMarkdown(item.content || '') + '</div>' +
            imgs +
          '</div>';
      }
      listEl.innerHTML = html;
    });
  }

  function initFriendlinkCompat() {
    var container = document.getElementById('friendlink-container');
    if (!container) return;
    container.innerHTML = '<p>正在加载友链...</p>';
    xhrGet('/data/friendlink.yaml', function (err, text) {
      if (err) {
        container.innerHTML = '<p>友链加载失败。</p>';
        return;
      }
      var list = parseFriendlinkYaml(text);
      var html = '';
      var i;
      for (i = 0; i < list.length; i++) {
        var item = list[i];
        var avatar = item.avatar ? buildCdnUrl(item.avatar) : '/favicon.ico';
        html +=
          '<a class="contact-card" href="' + escapeHtml(item.link || '#') + '" target="_blank">' +
            '<div class="icon"><img src="' + escapeHtml(avatar) + '" alt="' + escapeHtml(item.name || '') + '"></div>' +
            '<div class="text">' +
              '<div class="label">' + escapeHtml(item.name || '') + '</div>' +
              '<div class="value">' + escapeHtml(item.desc || '') + '</div>' +
            '</div>' +
          '</a>';
      }
      container.innerHTML = html || '<p>暂无友链。</p>';
    });
  }

  function initPlaylistCompat() {
    var container = document.getElementById('bilibili-list');
    if (!container) return;
    xhrGet('/data/playlist.json', function (err, text) {
      if (err) {
        container.innerHTML = '<p>歌单加载失败。</p>';
        return;
      }
      var data = [];
      try {
        data = parseJsonSafe(text) || [];
      } catch (e) {}
      var html = '';
      var i;
      for (i = 0; i < data.length; i++) {
        var item = data[i];
        var link = item.bvid
          ? 'https://www.bilibili.com/video/' + encodeURIComponent(item.bvid)
          : (item.aid ? 'https://www.bilibili.com/video/av' + encodeURIComponent(item.aid) : '#');
        html +=
          '<div class="compat-video-card">' +
            '<div style="font-weight:bold; margin-bottom:8px;">' + escapeHtml(item.title || '哔哩哔哩视频') + '</div>' +
            '<a class="compat-btn compat-btn-primary" href="' + escapeHtml(link) + '" target="_blank">前往哔哩哔哩播放</a>' +
          '</div>';
      }
      container.innerHTML = html || '<p>暂无视频。</p>';
    });
  }

  function fixCompatLogos() {
    var ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
    var isIe = /MSIE |Trident\//i.test(ua) || !window.CSS || typeof window.CSS.supports !== 'function';
    if (!isIe) return;
    var imgs = document.getElementsByTagName('img');
    var i;
    for (i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (hasClass(img, 'logo-light') || hasClass(img, 'logo-dark')) {
        var src = img.getAttribute('src') || '';
        if (/\.webp(\?.*)?$/i.test(src)) {
          img.style.display = 'none';
          var parent = img.parentNode;
          if (parent && parent.getElementsByTagName && parent.getElementsByTagName('h1').length === 0) {
            var h1 = document.createElement('h1');
            h1.innerHTML = '缎金 SatinAu';
            parent.appendChild(h1);
          }
        }
      }
    }
  }

  /* ========== 兼容模式总入口 ========== */
  function bootCompatRuntime() {
    disableInlinePageStyles();
    applyCompatTheme();
    fixCompatLogos();
    renderUpgradeBanner();
    renderCompatNav();
    renderCompatFooter();
    attachGlobalModalShim();

    var loader = document.getElementById('loadingOverlay');
    if (loader) loader.style.display = 'none';

    var bodyId = document.body ? document.body.id : '';
    if (bodyId === 'index-page') initIndexCompat();
    else if (bodyId === 'blog-page') initBlogCompat();
    else if (bodyId === 'zelynn-page') initZelynnCompat();
    else if (document.getElementById('scroll-sequence') || document.getElementById('aboutmeContent')) initAboutMeCompat();
    else if (bodyId === 'moments-page') initMomentsCompat();
    else if (bodyId === 'friendlink-page') initFriendlinkCompat();
    else if (bodyId === 'playlist-page') initPlaylistCompat();
    else if (bodyId === 'error-page') {
      var errPath = document.getElementById('error-path');
      if (errPath && window.location) errPath.innerHTML = escapeHtml(window.location.pathname || '');
    }
  }

  var hasBooted = false;
  function safeBoot() {
    if (hasBooted) return;
    if (!document.body) return;
    hasBooted = true;
    bootCompatRuntime();
  }

  if (document.body && (document.readyState === 'complete' || document.readyState === 'interactive')) {
    safeBoot();
  } else {
    on(document, 'DOMContentLoaded', safeBoot);
    on(document, 'readystatechange', function () {
      if (document.body && (document.readyState === 'complete' || document.readyState === 'interactive')) safeBoot();
    });
    on(window, 'load', safeBoot);
  }
})();
