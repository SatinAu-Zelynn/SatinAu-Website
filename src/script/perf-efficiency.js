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

(function () {
  var THEME_COLOR_KEY = 'setting_theme_color';
  var PRESETS = {
    'default': ['#007aff', '#0a84ff'],
    'purple':  ['#AF52DE', '#BF5AF2'],
    'pink':    ['#FF2D55', '#FF375F'],
    'orange':  ['#FF9500', '#FF9F0A'],
    'green':   ['#34C759', '#30D158'],
    'cyan':    ['#00C7BE', '#59DAC6']
  };

  // 1. 仅在旧内核缺失时补充轻量级现代 JS API Polyfill
  if (typeof AbortSignal !== 'undefined' && typeof AbortController !== 'undefined') {
    if (typeof AbortSignal.timeout !== 'function') {
      AbortSignal.timeout = function (ms) {
        var controller = new AbortController();
        setTimeout(function () { controller.abort(); }, ms);
        return controller.signal;
      };
    }
    if (typeof AbortSignal.any !== 'function') {
      AbortSignal.any = function (signals) {
        var controller = new AbortController();
        var list = signals || [];
        var onAbort = function () { controller.abort(); };
        for (var i = 0; i < list.length; i++) {
          var sig = list[i];
          if (!sig) continue;
          if (sig.aborted) {
            controller.abort();
            return controller.signal;
          }
          if (typeof sig.addEventListener === 'function') {
            sig.addEventListener('abort', onAbort, { once: true });
          }
        }
        return controller.signal;
      };
    }
  }

  if (typeof Element !== 'undefined' && typeof Element.prototype.replaceChildren !== 'function') {
    Element.prototype.replaceChildren = function () {
      while (this.firstChild) {
        this.removeChild(this.firstChild);
      }
      for (var i = 0; i < arguments.length; i++) {
        var item = arguments[i];
        if (typeof item === 'string') {
          this.appendChild(document.createTextNode(item));
        } else if (item) {
          this.appendChild(item);
        }
      }
    };
  }

  if (typeof Array.prototype.findLast !== 'function') {
    Array.prototype.findLast = function (predicate, thisArg) {
      for (var i = this.length - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) {
          return this[i];
        }
      }
      return undefined;
    };
  }

  // 2. 将 light-dark() 主题色解析为当前明暗下的纯色 Hex
  var rootEl = document.documentElement;
  function isDarkThemeActive() {
    if (!rootEl) return false;
    var attr = rootEl.getAttribute('data-theme');
    if (attr === 'dark') return true;
    if (attr === 'light') return false;
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function resolveEfficiencyPrimaryColor() {
    if (!rootEl) return;
    var key = 'default';
    try {
      key = localStorage.getItem(THEME_COLOR_KEY) || 'default';
    } catch (e) {}
    var colors = PRESETS[key] || PRESETS['default'];
    var hex = isDarkThemeActive() ? colors[1] : colors[0];
    if (rootEl.style.getPropertyValue('--primary-color') !== hex) {
      rootEl.style.setProperty('--primary-color', hex);
    }
  }

  resolveEfficiencyPrimaryColor();

  if (typeof MutationObserver === 'function' && rootEl) {
    var observer = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var attr = mutations[i].attributeName;
        if (attr === 'data-theme') {
          resolveEfficiencyPrimaryColor();
          break;
        }
        if (attr === 'style') {
          var val = rootEl.style.getPropertyValue('--primary-color') || '';
          if (val.indexOf('light-dark(') !== -1) {
            resolveEfficiencyPrimaryColor();
            break;
          }
        }
      }
    });
    observer.observe(rootEl, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  }

  if (window.matchMedia) {
    var darkMql = window.matchMedia('(prefers-color-scheme: dark)');
    var onDarkChange = function () { resolveEfficiencyPrimaryColor(); };
    if (typeof darkMql.addEventListener === 'function') {
      darkMql.addEventListener('change', onDarkChange);
    } else if (typeof darkMql.addListener === 'function') {
      darkMql.addListener(onDarkChange);
    }
  }

  // 3. 弹窗关闭时立即隐藏，避免动画简化后白底停留
  window.addEventListener('satin-modal-close', function (e) {
    var modal = e && e.detail && e.detail.modal;
    if (modal && modal.style) {
      modal.style.opacity = '0';
      modal.style.visibility = 'hidden';
    }
  });

  // 4. 若因旧版本内核自动进入效率档，显示常驻升级提示
  function showEfficiencyPersistentNotice() {
    var info = typeof window.getBrowserCompatibilityInfo === 'function' ? window.getBrowserCompatibilityInfo() : null;
    if (!info || info.tier !== 'performance') return;
    if (document.getElementById('compatPersistentNotice') || !document.body) return;

    var container = document.querySelector('.notification-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'notification-container';
      document.body.appendChild(container);
    }

    var card = document.createElement('div');
    card.id = 'compatPersistentNotice';
    card.className = 'satin-notify-card compat-persistent-notify show';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.innerHTML =
      '<img src="/favicon.ico" class="notify-icon" alt="提示">' +
      '<div class="notify-content">' +
        '<div class="notify-title">性能模式（效率档）运行中</div>' +
        '<div class="notify-body">' +
          '当前浏览器内核版本较旧，已强制启用性能模式（效率档）以保证流畅浏览。建议升级浏览器以体验完整模式。' +
          '<a class="compat-notify-link" href="https://support.satinau.cn/website/compatibility.html" target="_blank" rel="noopener noreferrer">查看兼容性详情</a>' +
        '</div>' +
      '</div>';

    container.prepend(card);
  }

  document.addEventListener('DOMContentLoaded', function () {
    resolveEfficiencyPrimaryColor();
    showEfficiencyPersistentNotice();
  });
})();
