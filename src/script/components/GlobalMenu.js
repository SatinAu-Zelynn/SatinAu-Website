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
  if (customElements.get('global-menu') && window.GlobalMenu) return;

  const CUSTOM_MENU_KEY = 'setting_custom_context_menu_enabled';
  const FONTAWESOME_CSS = 'https://s4.zstatic.net/ajax/libs/font-awesome/7.0.1/css/all.min.css';

  let cachedSpringEasing = null;

  function buildSpringEasing() {
    if (cachedSpringEasing) return cachedSpringEasing;
    if (
      typeof CSS === 'undefined' ||
      typeof CSS.supports !== 'function' ||
      !CSS.supports('transition-timing-function', 'linear(0, 1)')
    ) {
      cachedSpringEasing = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
      return cachedSpringEasing;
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

    cachedSpringEasing = `linear(${points.join(', ')})`;
    return cachedSpringEasing;
  }

  function isMotionDisabled() {
    return (
      document.documentElement.classList.contains('disable-animation') ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      (typeof window.getPerformanceTier === 'function' &&
        window.getPerformanceTier() === 'efficiency' &&
        typeof window.getSiteMode === 'function' &&
        window.getSiteMode() === 'performance')
    );
  }

  function isMobileDevice() {
    return (
      window.matchMedia('(max-width: 767px)').matches ||
      window.matchMedia('(hover: none) and (pointer: coarse)').matches
    );
  }

  function notify(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    }
  }

  function ensureGlobalModal() {
    let modal = document.getElementById('globalModal') || document.querySelector('global-modal');
    if (!modal) {
      modal = document.createElement('global-modal');
      modal.id = 'globalModal';
      document.body.appendChild(modal);
    }
    return modal;
  }

  function fallbackCopyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  function copyText(text, label = '已复制') {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(() => fallbackCopyText(text));
    } else {
      fallbackCopyText(text);
    }
    notify(`📋 ${label}: ${text.length > 42 ? text.slice(0, 42) + '…' : text}`);
  }

  function insertTextAtCursor(element, text) {
    if (typeof element.execCommand === 'function') {
      document.execCommand('insertText', false, text);
    } else if (element.setRangeText) {
      const start = element.selectionStart;
      const end = element.selectionEnd;
      element.setRangeText(text, start, end, 'end');
      const pos = start + text.length;
      element.selectionStart = pos;
      element.selectionEnd = pos;
    } else if (element.createTextRange) {
      const range = element.createTextRange();
      range.collapse(true);
      range.text = text;
      range.moveStart('character', -text.length);
      range.select();
    }
  }

  function fallbackPasteText(targetElement) {
    const textarea = document.createElement('textarea');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    try { document.execCommand('paste'); } catch (e) {}
    insertTextAtCursor(targetElement, textarea.value);
    document.body.removeChild(textarea);
  }

  function openImageInNewTab(imageUrl) {
    if (!imageUrl) return;
    if (imageUrl.startsWith('data:')) {
      fetch(imageUrl)
        .then((res) => res.blob())
        .then((blob) => {
          const blobUrl = URL.createObjectURL(blob);
          window.open(blobUrl, '_blank');
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        })
        .catch(() => window.open(imageUrl, '_blank'));
      return;
    }
    window.open(imageUrl, '_blank', 'noopener,noreferrer');
  }

  async function downloadImage(imageUrl, imgEl) {
    if (!imageUrl) return;
    const customName = imgEl?.getAttribute('data-download-name') || '';

    const deriveFileName = (mimeType = 'image/png') => {
      if (customName) return customName;
      const ext = (mimeType.split('/')[1] || 'png').replace('jpeg', 'jpg').split('+')[0];
      if (!imageUrl.startsWith('data:') && !imageUrl.startsWith('blob:')) {
        try {
          const urlObj = new URL(imageUrl, window.location.href);
          const base = decodeURIComponent(urlObj.pathname.split('/').pop() || '');
          if (base && /\.[a-zA-Z0-9]{2,5}$/.test(base)) {
            return base;
          }
        } catch (e) {}
      }
      return `SatinAu-image-${Date.now()}.${ext}`;
    };

    const triggerDownload = (href, filename) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    if (imageUrl.startsWith('blob:') || imageUrl.startsWith('data:')) {
      triggerDownload(imageUrl, deriveFileName('image/png'));
      notify('💾 已触发图片下载');
      return;
    }

    try {
      const imageFetch = typeof window.fetchCdn === 'function' ? window.fetchCdn : fetch;
      const response = await imageFetch(imageUrl, { mode: 'cors' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(objectUrl, deriveFileName(blob.type || 'image/png'));
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      notify('💾 已触发图片下载');
    } catch (e) {
      triggerDownload(imageUrl, deriveFileName('image/png'));
      notify('💾 已触发图片下载');
    }
  }

  function truncateText(str, maxLen = 22) {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    return clean.length > maxLen ? clean.slice(0, maxLen) + '…' : clean;
  }

  function extractCardInfo(card) {
    const labelText = card.querySelector('.label')?.textContent?.trim() || '';
    const valueText = card.querySelector('.value, .activity-item-title')?.textContent?.trim() || '';
    const title = card.dataset.title || valueText || labelText || '卡片';

    let extractedUrl = card.dataset.url || null;
    const rawHref = card.getAttribute('href') || '';
    if (!extractedUrl && rawHref && rawHref !== '#' && !rawHref.startsWith('javascript:')) {
      try {
        extractedUrl = new URL(rawHref, window.location.href).href;
      } catch (e) {}
    }

    const onclickAttr = card.getAttribute('onclick') || '';
    if (!extractedUrl && onclickAttr) {
      const alertMatch = onclickAttr.match(/\.alert\s*\(\s*['"][^'"]*['"]\s*,\s*['"]([^'"]+)['"]/i);
      const openWebMatch = onclickAttr.match(/\.openWeb\s*\(\s*['"]([^'"]+)['"]/i);
      const navMatch = onclickAttr.match(/navigateTo\s*\(\s*['"]([^'"]+)['"]/i);
      const rawFound = (alertMatch && alertMatch[1]) || (openWebMatch && openWebMatch[1]) || (navMatch && navMatch[1]);
      if (rawFound) {
        try {
          extractedUrl = new URL(rawFound, window.location.href).href;
        } catch (e) {
          extractedUrl = rawFound;
        }
      }
    }

    let isInternal = false;
    if (extractedUrl) {
      try {
        isInternal = new URL(extractedUrl, window.location.href).origin === window.location.origin;
      } catch (e) {}
    }

    return {
      title,
      labelText,
      valueText,
      url: extractedUrl,
      isInternal,
      displayText: [labelText, valueText].filter(Boolean).join(' - ') || title
    };
  }

  const OBJ_ICONS = {
    open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    window: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>',
    multitask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    newTab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
  };

  function getDefaultContextMenuSchema() {
    return [
      {
        id: 'general',
        name: '常规操作',
        order: 10,
        items: [
          {
            id: 'back',
            label: '返回',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><path d="M9.4 233.4c-12.5 12.5-12.5 32.8 0 45.3l160 160c12.5 12.5 32.8 12.5 45.3 0s12.5-32.8 0-45.3L109.2 288 416 288c17.7 0 32-14.3 32-32s-14.3-32-32-32l-306.7 0L214.6 118.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0l-160 160z"/></svg>',
            callback: () => window.history.back(),
            context: () => true
          },
          {
            id: 'refresh',
            label: '刷新',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M142.9 142.9c-17.5 17.5-30.1 38-37.8 59.8c-5.9 16.7-24.2 25.4-40.8 19.5s-25.4-24.2-19.5-40.8C55.6 150.7 73.2 122 97.6 97.6c87.2-87.2 228.3-87.5 315.8-1L455 55c6.9-6.9 17.2-8.9 26.2-5.2s14.8 12.5 14.8 22.2l0 128c0 13.3-10.7 24-24 24l-8.4 0c0 0 0 0 0 0L344 224c-9.7 0-18.5-5.8-22.2-14.8s-1.7-19.3 5.2-26.2l41.1-41.1c-62.6-61.5-163.1-61.2-225.3 1zM16 312c0-13.3 10.7-24 24-24l7.6 0 .7 0L168 288c9.7 0 18.5 5.8 22.2 14.8s1.7 19.3-5.2 26.2l-41.1 41.1c62.6 61.5 163.1 61.2 225.3-1c17.5-17.5 30.1-38 37.8-59.8c5.9-16.7 24.2-25.4 40.8-19.5s25.4 24.2 19.5 40.8c-10.8 30.6-28.4 59.3-52.9 83.8c-87.2 87.2-228.3 87.5-315.8 1L57 457c-6.9 6.9-17.2 8.9-26.2 5.2S16 449.7 16 440l0-119.6 0-.7 0-7.6z"/></svg>',
            callback: () => location.reload(),
            context: () => true
          }
        ]
      },
      {
        id: 'edit',
        name: '编辑操作',
        order: 20,
        items: [
          {
            id: 'copy',
            label: '复制',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><path d="M208 0L332.1 0c12.7 0 24.9 5.1 33.9 14.1l67.9 67.9c9 9 14.1 21.2 14.1 33.9L448 336c0 26.5-21.5 48-48 48l-192 0c-26.5 0-48-21.5-48-48l0-288c0-26.5 21.5-48 48-48zM48 128l80 0 0 64-64 0 0 256 192 0 0-32 64 0 0 48c0 26.5-21.5 48-48 48L48 512c-26.5 0-48-21.5-48-48L0 176c0-26.5 21.5-48 48-48z"/></svg>',
            callback: (ctx) => {
              if (ctx.selectedText) copyText(ctx.selectedText, '已复制');
            },
            context: (ctx) => ctx.selectedText.trim().length > 0 || ctx.isInputFocused
          },
          {
            id: 'paste',
            label: '粘贴',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M160 0c-23.7 0-44.4 12.9-55.4 32L48 32C21.5 32 0 53.5 0 80L0 400c0 26.5 21.5 48 48 48l144 0 0-272c0-44.2 35.8-80 80-80l48 0 0-16c0-26.5-21.5-48-48-48l-56.6 0C204.4 12.9 183.7 0 160 0zM272 128c-26.5 0-48 21.5-48 48l0 272 0 16c0 26.5 21.5 48 48 48l192 0c26.5 0 48-21.5 48-48l0-220.1c0-12.7-5.1-24.9-14.1-33.9l-67.9-67.9c-9-9-21.2-14.1-33.9-14.1L320 128l-48 0zM160 40a24 24 0 1 1 0 48 24 24 0 1 1 0-48z"/></svg>',
            callback: (ctx) => {
              const targetElement = ctx.target;
              if (!targetElement || !(targetElement.tagName === 'INPUT' || targetElement.tagName === 'TEXTAREA' || targetElement.isContentEditable)) {
                return;
              }
              const wasFocused = document.activeElement === targetElement;
              if (!wasFocused) targetElement.focus();
              if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
                navigator.clipboard.readText().then((text) => {
                  insertTextAtCursor(targetElement, text);
                  if (!wasFocused) targetElement.blur();
                }).catch(() => fallbackPasteText(targetElement));
              } else {
                fallbackPasteText(targetElement);
              }
            },
            context: (ctx) => ctx.isInputFocused && (ctx.target.tagName === 'INPUT' || ctx.target.tagName === 'TEXTAREA' || ctx.target.isContentEditable)
          }
        ]
      },
      {
        id: 'link',
        name: '链接操作',
        order: 30,
        items: [
          {
            id: 'open-in-new-tab',
            label: '在新标签页打开',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M320 0c-17.7 0-32 14.3-32 32s14.3 32 32 32l82.7 0L201.4 265.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L448 109.3l0 82.7c0 17.7 14.3 32 32 32s32-14.3 32-32l0-160c0-17.7-14.3-32-32-32L320 0zM80 32C35.8 32 0 67.8 0 112L0 432c0 44.2 35.8 80 80 80l320 0c44.2 0 80-35.8 80-80l0-112c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 112c0 8.8-7.2 16-16 16L80 448c-8.8 0-16-7.2-16-16l0-320c0-8.8 7.2-16 16-16l112 0c17.7 0 32-14.3 32-32s-14.3-32-32-32L80 32z"/></svg>',
            callback: (ctx) => {
              if (ctx.currentLinkUrl) window.open(ctx.currentLinkUrl, '_blank', 'noopener,noreferrer');
            },
            context: (ctx) => !!ctx.currentLinkUrl && !ctx.currentLinkUrl.startsWith('javascript:')
          },
          {
            id: 'copy-link',
            label: '复制链接地址',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512" transform="scale(1.2)"><path d="M579.8 267.7c56.5-56.5 56.5-148 0-204.5c-50-50-128.8-56.5-186.3-15.4l-1.6 1.1c-14.4 10.3-17.7 30.3-7.4 44.6s30.3 17.7 44.6 7.4l1.6-1.1c32.1-22.9 76-19.3 103.8 8.6c31.5 31.5 31.5 82.5 0 114L422.3 334.8c-31.5 31.5-82.5 31.5-114 0c-27.9-27.9-31.5-71.8-8.6-103.8l1.1-1.6c10.3-14.4 6.9-34.4-7.4-44.6s-34.4-6.9-44.6 7.4l-1.1 1.6C206.5 251.2 213 330 263 380c56.5 56.5 148 56.5 204.5 0L579.8 267.7zM60.2 244.3c-56.5 56.5-56.5 148 0 204.5c50 50 128.8 56.5 186.3 15.4l1.6-1.1c14.4-10.3 17.7-30.3 7.4-44.6s-30.3-17.7-44.6-7.4l-1.6 1.1c-32.1 22.9-76 19.3-103.8-8.6C74 372 74 321 105.5 289.5L217.7 177.2c31.5-31.5 82.5-31.5 114 0c27.9 27.9 31.5 71.8 8.6 103.9l-1.1 1.6c-10.3 14.4-6.9 34.4 7.4 44.6s34.4 6.9 44.6-7.4l1.1-1.6C433.5 260.8 427 182 377 132c-56.5-56.5-148-56.5-204.5 0L60.2 244.3z"/></svg>',
            callback: (ctx) => {
              if (ctx.currentLinkUrl) copyText(ctx.currentLinkUrl, '已复制');
            },
            context: (ctx) => !!ctx.currentLinkUrl && !ctx.currentLinkUrl.startsWith('javascript:')
          }
        ]
      },
      {
        id: 'image',
        name: '图片操作',
        order: 40,
        items: [
          {
            id: 'open-image-in-new-tab',
            label: '在新标签页打开',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M320 0c-17.7 0-32 14.3-32 32s14.3 32 32 32l82.7 0L201.4 265.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L448 109.3l0 82.7c0 17.7 14.3 32 32 32s32-14.3 32-32l0-160c0-17.7-14.3-32-32-32L320 0zM80 32C35.8 32 0 67.8 0 112L0 432c0 44.2 35.8 80 80 80l320 0c44.2 0 80-35.8 80-80l0-112c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 112c0 8.8-7.2 16-16 16L80 448c-8.8 0-16-7.2-16-16l0-320c0-8.8 7.2-16 16-16l112 0c17.7 0 32-14.3 32-32s-14.3-32-32-32L80 32z"/></svg>',
            callback: (ctx) => openImageInNewTab(ctx.currentImageUrl),
            context: (ctx) => !!ctx.currentImageUrl
          },
          {
            id: 'download-image',
            label: '下载图片',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M288 32c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 242.7-73.4-73.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l128 128c12.5 12.5 32.8 12.5 45.3 0l128-128c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L288 274.7 288 32zM64 352c-35.3 0-64 28.7-64 64l0 32c0 35.3 28.7 64 64 64l384 0c35.3 0 64-28.7 64-64l0-32c0-35.3-28.7-64-64-64l-101.5 0-45.3 45.3c-25 25-65.5 25-90.5 0L165.5 352 64 352zm368 56a24 24 0 1 1 0 48 24 24 0 1 1 0-48z"/></svg>',
            callback: (ctx) => downloadImage(ctx.currentImageUrl, ctx.currentImageElement),
            context: (ctx) => !!ctx.currentImageUrl
          },
          {
            id: 'copy-image-link',
            label: '复制图片地址',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 512" transform="scale(1.2)"><path d="M579.8 267.7c56.5-56.5 56.5-148 0-204.5c-50-50-128.8-56.5-186.3-15.4l-1.6 1.1c-14.4 10.3-17.7 30.3-7.4 44.6s30.3 17.7 44.6 7.4l1.6-1.1c32.1-22.9 76-19.3 103.8 8.6c31.5 31.5 31.5 82.5 0 114L422.3 334.8c-31.5 31.5-82.5 31.5-114 0c-27.9-27.9-31.5-71.8-8.6-103.8l1.1-1.6c10.3-14.4 6.9-34.4-7.4-44.6s-34.4-6.9-44.6 7.4l-1.1 1.6C206.5 251.2 213 330 263 380c56.5 56.5 148 56.5 204.5 0L579.8 267.7zM60.2 244.3c-56.5 56.5-56.5 148 0 204.5c50 50 128.8 56.5 186.3 15.4l1.6-1.1c14.4-10.3 17.7-30.3 7.4-44.6s-30.3-17.7-44.6-7.4l-1.6 1.1c-32.1 22.9-76 19.3-103.8-8.6C74 372 74 321 105.5 289.5L217.7 177.2c31.5-31.5 82.5-31.5 114 0c27.9 27.9 31.5 71.8 8.6 103.9l-1.1 1.6c-10.3 14.4-6.9 34.4 7.4 44.6s34.4 6.9 44.6-7.4l1.1-1.6C433.5 260.8 427 182 377 132c-56.5-56.5-148-56.5-204.5 0L60.2 244.3z"/></svg>',
            callback: (ctx) => {
              if (ctx.currentImageUrl) copyText(ctx.currentImageUrl, '已复制');
            },
            context: (ctx) => !!ctx.currentImageUrl && !ctx.currentImageUrl.startsWith('data:') && !ctx.currentImageUrl.startsWith('blob:')
          }
        ]
      },
      {
        id: 'other',
        name: '其他操作',
        order: 50,
        items: [
          {
            id: 'more',
            label: '更多功能',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><path d="M8 256a56 56 0 1 1 112 0A56 56 0 1 1 8 256zm160 0a56 56 0 1 1 112 0 56 56 0 1 1 -112 0zm216-56a56 56 0 1 1 0 112 56 56 0 1 1 0-112z"/></svg>',
            children: [
              {
                id: 'sub-copy-url',
                label: '复制当前链接',
                icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="M352 256c0 22.2-1.2 43.6-3.3 64l-185.3 0c-2.2-20.4-3.3-41.8-3.3-64s1.2-43.6 3.3-64l185.3 0c2.2 20.4 3.3 41.8 3.3 64zm28.8-64l123.1 0c5.3 20.5 8.1 41.9 8.1 64s-2.8 43.5-8.1 64l-123.1 0c2.1-20.6 3.2-42 3.2-64s-1.1-43.4-3.2-64zm112.6-32l-116.7 0c-10-63.9-29.8-117.4-55.3-151.6c78.3 20.7 142 77.5 171.9 151.6zm-149.1 0l-176.6 0c6.1-36.4 15.5-68.6 27-94.7c10.5-23.6 22.2-40.7 33.5-51.5C239.4 3.2 248.7 0 256 0s16.6 3.2 27.8 13.8c11.3 10.8 23 27.9 33.5 51.5c11.6 26 20.9 58.2 27 94.7zm-209 0L18.6 160C48.6 85.9 112.2 29.1 190.6 8.4C165.1 42.6 145.3 96.1 135.3 160zM8.1 192l123.1 0c-2.1 20.6-3.2 42-3.2 64s1.1 43.4 3.2 64L8.1 320C2.8 299.5 0 278.1 0 256s2.8-43.5 8.1-64zM194.7 446.6c-11.6-26-20.9-58.2-27-94.6l176.6 0c-6.1 36.4-15.5 68.6-27 94.6c-10.5 23.6-22.2 40.7-33.5 51.5C272.6 508.8 263.3 512 256 512s-16.6-3.2-27.8-13.8c-11.3-10.8-23-27.9-33.5-51.5zM135.3 352c10 63.9 29.8 117.4 55.3 151.6C112.2 482.9 48.6 426.1 18.6 352l116.7 0zm358.1 0c-30 74.1-93.6 130.9-171.9 151.6c25.5-34.2 45.2-87.7 55.3-151.6l116.7 0z"/></svg>',
                callback: () => copyText(window.location.href, '已复制')
              },
              {
                id: 'sub-fullscreen',
                label: '全屏模式开关',
                icon: 'fa-expand-arrows-alt',
                callback: () => {
                  if (document.fullscreenElement) {
                    document.exitFullscreen();
                  } else {
                    document.documentElement.requestFullscreen();
                  }
                }
              },
              {
                id: 'sub-scroll',
                label: '滚动',
                icon: 'fa-arrows-up-down',
                children: [
                  {
                    id: 'sub-top',
                    label: '滚动到最顶部',
                    icon: 'fa-arrow-up',
                    callback: () => {
                      const settingsBody = document.querySelector('.settings-modal.show .settings-modal-body, .settings-modal .settings-modal-body');
                      if (settingsBody && settingsBody.offsetParent !== null) {
                        settingsBody.scrollTo({ top: 0, behavior: 'smooth' });
                      } else {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }
                  },
                  {
                    id: 'sub-bottom',
                    label: '滚动到最底部',
                    icon: 'fa-arrow-down',
                    callback: () => {
                      const settingsBody = document.querySelector('.settings-modal.show .settings-modal-body, .settings-modal .settings-modal-body');
                      if (settingsBody && settingsBody.offsetParent !== null) {
                        settingsBody.scrollTo({ top: settingsBody.scrollHeight, behavior: 'smooth' });
                      } else {
                        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
                      }
                    }
                  }
                ]
              },
              {
                id: 'settings',
                label: '网站设置',
                icon: 'fa-cog',
                children: [
                  {
                    id: 'setting-ui',
                    label: '外观样式',
                    icon: 'fa-paint-brush',
                    callback: () => openSettingsSection('ui-settings')
                  },
                  {
                    id: 'setting-func',
                    label: '功能开关',
                    icon: 'fa-toggle-on',
                    callback: () => openSettingsSection('function-settings')
                  },
                  {
                    id: 'setting-about',
                    label: '关于与帮助',
                    icon: 'fa-question-circle',
                    callback: () => openSettingsSection('about-help')
                  }
                ]
              }
            ]
          },
          {
            id: 'back-to-home',
            label: '返回主页',
            icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 576 512"><path d="M575.8 255.5c0 18-15 32.1-32 32.1l-32 0 .7 160.2c0 2.7-.2 5.4-.5 8.1l0 16.2c0 22.1-17.9 40-40 40l-16 0c-1.1 0-2.2 0-3.3-.1c-1.4 .1-2.8 .1-4.2 .1L416 512l-24 0c-22.1 0-40-17.9-40-40l0-24 0-64c0-17.7-14.3-32-32-32l-64 0c-17.7 0-32 14.3-32 32l0 64 0 24c0 22.1-17.9 40-40 40l-24 0-31.9 0c-1.5 0-3-.1-4.5-.2c-1.2 .1-2.4 .2-3.6 .2l-16 0c-22.1 0-40-17.9-40-40l0-112c0-.9 0-1.9 .1-2.8l0-69.7-32 0c-18 0-32-14-32-32.1c0-9 3-17 10-24L266.4 8c7-7 15-8 22-8s15 2 21 7L564.8 231.5c8 7 12 15 11 24z"/></svg>',
            callback: () => {
              if (typeof window.navigateTo === 'function') {
                window.navigateTo('/');
              } else {
                window.location.href = '/';
              }
            },
            context: () => true
          }
        ]
      }
    ];
  }

  function openSettingsSection(anchorId) {
    if (typeof window.openSettingsModal === 'function') {
      window.openSettingsModal(anchorId);
    } else {
      const modal = ensureGlobalModal();
      if (modal && typeof modal.showSettings === 'function') {
        modal.showSettings(anchorId);
      }
    }
  }

  class GlobalMenu extends HTMLElement {
    static OPEN_DURATION = 420;
    static FADE_DURATION = 160;
    static CLOSE_DURATION = 180;
    static CLOSE_EASING = 'cubic-bezier(0.4, 0, 1, 1)';
    static instance = null;

    static isMotionDisabled() {
      return isMotionDisabled();
    }

    static buildSpringEasing() {
      return buildSpringEasing();
    }

    static cancelAnimations(el) {
      if (!el || typeof el.getAnimations !== 'function') return;
      el.getAnimations().forEach((anim) => {
        try { anim.cancel(); } catch (e) {}
      });
    }

    static resetInlineVisuals(el) {
      if (!el) return;
      el.style.height = '';
      el.style.opacity = '';
      el.style.transform = '';
      el.style.filter = '';
      el.style.overflowY = '';
    }

    static measureFirstRowHeight(el, targetHeight, fallback = 52) {
      const firstItem = el && el.querySelector('.custom-option, .global-menu-item, .global-menu-header');
      const measured = firstItem ? firstItem.offsetHeight + 12 : fallback;
      return Math.min(targetHeight, Math.max(36, measured));
    }

    static preventScrollThrough(el) {
      if (!el || el.dataset.satinScrollGuard === 'true') return;
      el.dataset.satinScrollGuard = 'true';

      el.addEventListener('touchmove', (e) => {
        e.stopPropagation();
        if (el.scrollHeight <= el.clientHeight + 1) {
          e.preventDefault();
        }
      }, { passive: false });

      el.addEventListener('wheel', (e) => {
        e.stopPropagation();
        if (el.scrollHeight <= el.clientHeight + 1) {
          e.preventDefault();
        }
      }, { passive: false });
    }

    /**
     * 动态锚点展开动画：
     * - direction === 'down': 顶部锚定，向下弹性展开
     * - direction === 'up':   底部锚定，向上弹性展开（配合 translateY(targetHeight - rowH -> 0) 与 100% 垂直原点，底边全程锁定不漂移）
     */
    static animateOpen(el, {
      rawHeight = null,
      maxAllowedHeight = null,
      direction = 'down',
      originX = null,
      onSettle = null
    } = {}) {
      if (!el) return { anim: null, fadeAnim: null, timer: null, cancel() {} };
      GlobalMenu.cancelAnimations(el);

      const measuredRaw = Number.isFinite(rawHeight) ? rawHeight : el.scrollHeight;
      const maxH = Number.isFinite(maxAllowedHeight) ? maxAllowedHeight : Math.max(120, window.innerHeight - 24);
      const targetHeight = Math.min(measuredRaw, maxH);
      const expandDir = direction === 'up' || direction === 'center' ? direction : 'down';

      // 使用百分比垂直原点，确保高度动画过程中原点始终锁定在锚点边/中心上
      const width = el.offsetWidth || 1;
      const originXStr = Number.isFinite(originX)
        ? `${Math.max(0, Math.min(100, (originX / width) * 100)).toFixed(2)}%`
        : (el.dataset.originX || '50%');
      const originYStr = expandDir === 'up' ? '100%' : (expandDir === 'center' ? '50%' : '0%');
      el.style.transformOrigin = `${originXStr} ${originYStr}`;
      el.dataset.expandDir = expandDir;
      el.dataset.originX = originXStr;

      const settle = () => {
        if (typeof onSettle === 'function') {
          onSettle({ rawHeight: measuredRaw, maxAllowedHeight: maxH, targetHeight, direction: el.dataset.expandDir });
        } else if (measuredRaw > maxH) {
          el.style.height = `${targetHeight}px`;
          el.style.overflowY = 'auto';
        } else {
          el.style.height = 'auto';
          el.style.overflowY = '';
        }
      };

      if (isMotionDisabled() || typeof el.animate !== 'function') {
        settle();
        return { anim: null, fadeAnim: null, timer: null, cancel() {} };
      }

      const rowH = GlobalMenu.measureFirstRowHeight(el, targetHeight);
      const cs = window.getComputedStyle(el);
      const isBottomPinned = cs.bottom !== 'auto' && cs.top === 'auto';
      const isCenterPinned = cs.top !== 'auto' && cs.bottom !== 'auto';
      let startShiftY = 0;
      if (expandDir === 'up' && !isBottomPinned) {
        startShiftY = targetHeight - rowH;
      } else if (expandDir === 'center' && !isCenterPinned) {
        startShiftY = (targetHeight - rowH) / 2;
      }

      el.style.overflowY = 'hidden';
      el.style.height = `${targetHeight}px`;

      let anim = null;
      let fadeAnim = null;
      let timer = null;
      let settled = false;

      const runSettle = () => {
        if (settled) return;
        settled = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        settle();
      };

      try {
        anim = el.animate(
          [
            { transform: `translate3d(0, ${startShiftY}px, 0) scale(0.55)`, height: `${rowH}px` },
            { transform: 'translate3d(0, 0, 0) scale(1)', height: `${targetHeight}px` }
          ],
          {
            duration: GlobalMenu.OPEN_DURATION,
            easing: buildSpringEasing(),
            fill: 'none'
          }
        );
        fadeAnim = el.animate(
          [
            { opacity: 0 },
            { opacity: 1 }
          ],
          {
            duration: GlobalMenu.FADE_DURATION,
            easing: 'ease-out',
            fill: 'none'
          }
        );
        anim.onfinish = runSettle;
        timer = setTimeout(runSettle, GlobalMenu.OPEN_DURATION + 20);
      } catch (e) {
        runSettle();
      }

      return {
        anim,
        fadeAnim,
        timer,
        cancel() {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          if (anim) { try { anim.cancel(); } catch (e) {} }
          if (fadeAnim) { try { fadeAnim.cancel(); } catch (e) {} }
        }
      };
    }

    static animateClose(el, { onFinish = null, immediate = false } = {}) {
      if (!el) {
        if (typeof onFinish === 'function') onFinish();
        return { anim: null, timer: null, cancel() {} };
      }
      GlobalMenu.cancelAnimations(el);

      let finished = false;
      let timer = null;
      let anim = null;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        if (typeof onFinish === 'function') onFinish();
      };

      if (immediate || isMotionDisabled() || typeof el.animate !== 'function') {
        finish();
        return { anim: null, timer: null, cancel() {} };
      }

      // 保持与展开方向一致的原点
      const expandDir = el.dataset.expandDir || 'down';
      const originXStr = el.dataset.originX || '50%';
      const originYStr = expandDir === 'up' ? '100%' : (expandDir === 'center' ? '50%' : '0%');
      el.style.transformOrigin = `${originXStr} ${originYStr}`;

      el.style.height = `${el.offsetHeight}px`;
      el.style.overflowY = 'hidden';

      try {
        anim = el.animate(
          [
            { opacity: 1, filter: 'blur(0px)', transform: 'translate3d(0, 0, 0) scale(1)' },
            { opacity: 0, filter: 'blur(10px)', transform: 'translate3d(0, 0, 0) scale(0.92)' }
          ],
          {
            duration: GlobalMenu.CLOSE_DURATION,
            easing: GlobalMenu.CLOSE_EASING,
            fill: 'forwards'
          }
        );
        anim.onfinish = finish;
        timer = setTimeout(finish, GlobalMenu.CLOSE_DURATION + 80);
      } catch (e) {
        timer = setTimeout(finish, GlobalMenu.CLOSE_DURATION + 20);
      }

      return {
        anim,
        timer,
        cancel() {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          if (anim) { try { anim.cancel(); } catch (e) {} }
        }
      };
    }

    static ensureInstance() {
      let el = GlobalMenu.instance || document.getElementById('globalMenu') || document.querySelector('global-menu');
      if (!el) {
        el = document.createElement('global-menu');
        el.id = 'globalMenu';
        if (document.body) {
          document.body.appendChild(el);
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            if (!document.body.contains(el)) document.body.appendChild(el);
          }, { once: true });
        }
      }
      GlobalMenu.instance = el;
      return el;
    }

    constructor() {
      if (GlobalMenu.instance) {
        return GlobalMenu.instance;
      }
      super();
      GlobalMenu.instance = this;

      // 统一挂载状态
      this._globalsBound = false;
      this._contextMounted = false;
      this._objectInitialized = false;

      // 选择菜单状态
      this.activeSelect = null;

      // 通用右键菜单状态
      this.ctxSchemas = new Map();
      this.ctxPanel = null;
      this.ctxSubMenus = new Set();
      this.ctxVisible = false;
      this.ctxOpening = false;
      this.ctxAnimating = false;
      this.ctxOpenAnim = null;
      this.ctxCloseAnim = null;
      this.ctxHideTimer = null;
      this.ctxTouchStartY = 0;
      this.ctxFocusedBefore = null;
      this.ctxCurrentLinkUrl = null;
      this.ctxCurrentImageUrl = null;
      this.ctxCurrentImageEl = null;
      this.ctxSelectedText = '';

      // 对象 Spotlight 菜单状态
      this.objState = null;
      this.objLongPressTimer = null;
      this.objPressingTimer = null;
      this.objPressingEl = null;
      this.objTouchStartX = 0;
      this.objTouchStartY = 0;
      this.objSuppressClickUntil = 0;
      this.objIgnoreContextMenuUntil = 0;
      this.objOpenedByTouch = false;
      this.objDidLockScroll = false;
      this.objPrevHtmlOverflow = '';
      this.objPrevHtmlOverscroll = '';
      this.objPrevBodyPaddingRight = '';
      this.objDidSetScrollbarCompensate = false;

      // 注册默认通用右键菜单 schema
      this.registerContextSchema({ selector: 'default', items: getDefaultContextMenuSchema() });
      this._injectFontAwesome();
    }

    get isMenuVisible() {
      return this.ctxVisible || Boolean(this.objState) || Boolean(this.activeSelect);
    }

    connectedCallback() {
      this._bindGlobals();
      this.initObjectMenu();
      if (this.isCustomMenuEnabled()) {
        this.mountContextMenu();
      }
    }

    _injectFontAwesome() {
      if (document.querySelector(`link[href="${FONTAWESOME_CSS}"]`)) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONTAWESOME_CSS;
      document.head.appendChild(link);
    }

    isCustomMenuEnabled() {
      if (isMobileDevice()) return true;
      if (typeof window.getCustomMenuSetting === 'function') {
        return window.getCustomMenuSetting();
      }
      const setting = localStorage.getItem(CUSTOM_MENU_KEY);
      return setting === null ? true : setting === 'true';
    }

    closeAll(immediate = true) {
      this.closeActiveSelect(immediate);
      this.hideContextMenu(immediate);
      this.closeObjectMenu(immediate);
    }

    hideMenu() {
      this.closeAll(false);
    }

    // =========================================================================
    // 全局事件统一调度
    // =========================================================================
    _bindGlobals() {
      if (this._globalsBound) return;
      this._globalsBound = true;

      document.addEventListener('click', (e) => {
        // 选择菜单外部点击关闭
        if (this.activeSelect && performance.now() - (this.activeSelect.openedAt || 0) >= 80) {
          const { wrapper, optionsContainer, close } = this.activeSelect;
          if (!wrapper.contains(e.target) && !optionsContainer.contains(e.target)) {
            close(false);
          }
        }
        // 通用右键菜单外部点击关闭
        if (this.ctxVisible && this.ctxPanel) {
          const path = e.composedPath();
          const insideCtx = path.includes(this.ctxPanel) ||
            Array.from(this.ctxSubMenus).some((sm) => path.includes(sm));
          if (!insideCtx) {
            this.hideContextMenu(false);
          }
        }
      });

      document.addEventListener('keydown', (e) => {
        // 优先处理选择菜单键盘导航
        if (this.activeSelect) {
          const { optionsContainer, options, trigger, close } = this.activeSelect;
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
          if (options.length) {
            const currentIdx = options.indexOf(document.activeElement);
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              options[currentIdx < 0 ? 0 : (currentIdx + 1) % options.length].focus({ preventScroll: true });
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              options[currentIdx <= 0 ? options.length - 1 : currentIdx - 1].focus({ preventScroll: true });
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
          }
          return;
        }

        if (e.key === 'Escape') {
          if (this.objState) {
            e.preventDefault();
            e.stopPropagation();
            this.closeObjectMenu(false);
          } else if (this.ctxVisible) {
            e.preventDefault();
            e.stopPropagation();
            this.hideContextMenu(false);
          }
        }
      }, true);

      window.addEventListener('resize', () => {
        if (this.activeSelect) this.activeSelect.close(true);
        if (this.ctxVisible) this.hideContextMenu(true);
        if (this.objState) this.closeObjectMenu(true);
      });

      document.addEventListener('scroll', (e) => {
        if (this.activeSelect && performance.now() - (this.activeSelect.openedAt || 0) >= 180) {
          const target = e.target;
          if (!target || !this.activeSelect.optionsContainer.contains(target)) {
            const isRelevant =
              target === document ||
              target === document.documentElement ||
              target === document.body ||
              (target instanceof Element && target.contains(this.activeSelect.wrapper));
            if (isRelevant) this.activeSelect.close(false);
          }
        }
        if (this.ctxVisible) {
          this.hideContextMenu(false);
        }
      }, true);

      window.addEventListener('satin-modal-close', (e) => {
        if (!this.activeSelect) return;
        const closingModal = e && e.detail && e.detail.modal;
        if (!closingModal || closingModal.contains(this.activeSelect.wrapper)) {
          this.activeSelect.close(true);
        }
      });
    }

    // =========================================================================
    // 1. 选择菜单 (Select Menu)
    // =========================================================================
    closeActiveSelect(immediate = false) {
      if (this.activeSelect && typeof this.activeSelect.close === 'function') {
        this.activeSelect.close(immediate);
        return true;
      }
      return false;
    }

    initSelect(wrapper, storageKey, callback, initialValue = null) {
      if (!wrapper || wrapper.dataset.customSelectInit === 'true') return;

      const trigger = wrapper.querySelector('.custom-select-trigger');
      const triggerText = wrapper.querySelector('.selected-value');
      const optionsContainer = wrapper.querySelector('.custom-options');
      const options = Array.from(wrapper.querySelectorAll('.custom-option'));
      if (!trigger || !triggerText || !optionsContainer) return;

      wrapper.dataset.customSelectInit = 'true';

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

      options.forEach((opt) => {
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

      const savedValue = storageKey ? localStorage.getItem(storageKey) : initialValue;
      let found = false;
      options.forEach((opt) => {
        if (savedValue && opt.dataset.value === savedValue) {
          opt.classList.add('selected');
          opt.setAttribute('aria-selected', 'true');
          triggerText.textContent = getOptionLabel(opt);
          found = true;
        } else if (!savedValue) {
          opt.setAttribute('aria-selected', opt.classList.contains('selected') ? 'true' : 'false');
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

      let selectTimer = null;
      let openAnimCtrl = null;
      let closeAnimCtrl = null;
      let isClosing = false;

      const cancelAnims = () => {
        if (openAnimCtrl) { openAnimCtrl.cancel(); openAnimCtrl = null; }
        if (closeAnimCtrl) { closeAnimCtrl.cancel(); closeAnimCtrl = null; }
        GlobalMenu.cancelAnimations(optionsContainer);
      };

      const clearTimers = () => {
        clearTimeout(selectTimer);
        selectTimer = null;
      };

      const finalizeClose = () => {
        clearTimers();
        cancelAnims();
        isClosing = false;
        optionsContainer.classList.remove('is-portal', 'is-open', 'is-closing', 'global-menu-panel');
        GlobalMenu.resetInlineVisuals(optionsContainer);
        optionsContainer.style.left = '';
        optionsContainer.style.top = '';
        optionsContainer.style.transformOrigin = '';
        delete optionsContainer.dataset.expandDir;
        delete optionsContainer.dataset.originX;
        options.forEach((o) => o.classList.remove('is-selecting'));

        if (wrapper.isConnected) {
          wrapper.appendChild(optionsContainer);
        } else {
          optionsContainer.remove();
        }
      };

      const closeSelect = (immediate = false) => {
        clearTimers();
        cancelAnims();
        wrapper.classList.remove('open');
        trigger.setAttribute('aria-expanded', 'false');
        if (this.activeSelect === controller) {
          this.activeSelect = null;
        }
        if (optionsContainer.parentNode !== document.body && optionsContainer.parentNode !== this) {
          return;
        }
        if (immediate || isMotionDisabled()) {
          finalizeClose();
          return;
        }
        isClosing = true;
        optionsContainer.classList.remove('is-open');
        optionsContainer.classList.add('is-closing');
        closeAnimCtrl = GlobalMenu.animateClose(optionsContainer, { onFinish: finalizeClose });
      };

      const openSelect = () => {
        clearTimers();
        cancelAnims();
        isClosing = false;

        this.hideContextMenu(true);
        this.closeObjectMenu(true);
        if (this.activeSelect && this.activeSelect !== controller) {
          this.activeSelect.close(true);
        }
        controller.openedAt = performance.now();
        this.activeSelect = controller;

        optionsContainer.classList.remove('is-closing', 'is-open');
        GlobalMenu.resetInlineVisuals(optionsContainer);
        optionsContainer.style.height = 'auto';
        optionsContainer.style.overflowY = 'hidden';
        optionsContainer.classList.add('global-menu-panel', 'is-portal');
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
        let expandDir = 'down';
        if (top + targetHeight > window.innerHeight - 12) {
          top = Math.max(12, window.innerHeight - 12 - targetHeight);
          const triggerMidY = triggerRect.top + triggerRect.height / 2;
          if (triggerMidY - top > targetHeight / 2) {
            expandDir = 'up';
          }
        }

        const originX = Math.max(16, Math.min(targetWidth - 16, triggerRect.right - left - 14));
        optionsContainer.style.left = `${left}px`;
        optionsContainer.style.top = `${top}px`;
        optionsContainer.classList.add('is-open');

        openAnimCtrl = GlobalMenu.animateOpen(optionsContainer, {
          rawHeight,
          maxAllowedHeight,
          direction: expandDir,
          originX,
          onSettle: () => {
            if (!wrapper.classList.contains('open')) return;
            if (rawHeight > maxAllowedHeight) {
              optionsContainer.style.height = `${targetHeight}px`;
              optionsContainer.style.overflowY = 'auto';
            } else {
              optionsContainer.style.height = 'auto';
              optionsContainer.style.overflowY = '';
            }
          }
        });
      };

      const controller = {
        wrapper,
        trigger,
        optionsContainer,
        options,
        openedAt: 0,
        close: closeSelect
      };

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        if (wrapper.classList.contains('open')) {
          closeSelect(false);
        } else {
          openSelect();
        }
      });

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

      optionsContainer.addEventListener('click', (e) => e.stopPropagation());
      GlobalMenu.preventScrollThrough(optionsContainer);

      options.forEach((option) => {
        option.addEventListener('click', (e) => {
          e.stopPropagation();
          if (isClosing) return;

          if (option.classList.contains('selected')) {
            closeSelect(false);
            return;
          }

          options.forEach((o) => {
            o.classList.remove('selected', 'is-selecting');
            o.setAttribute('aria-selected', 'false');
          });
          option.classList.add('selected', 'is-selecting');
          option.setAttribute('aria-selected', 'true');
          triggerText.textContent = getOptionLabel(option);

          const val = option.dataset.value;
          if (storageKey) localStorage.setItem(storageKey, val);
          if (typeof callback === 'function') callback(val);

          clearTimeout(selectTimer);
          selectTimer = setTimeout(() => {
            closeSelect(false);
          }, isMotionDisabled() ? 0 : 120);
        });
      });
    }

    // =========================================================================
    // 2. 通用右键菜单 (Context Menu)
    // =========================================================================
    registerContextSchema({ selector = 'default', groups, items }) {
      const data = groups || items;
      if (!Array.isArray(data)) return;
      this.ctxSchemas.set(selector, data);
    }

    mountContextMenu() {
      if (this._contextMounted) return;
      this._contextMounted = true;
      this._onCtxContextMenu = (e) => this._handleContextMenu(e);
      this._onCtxWheel = () => { if (this.ctxVisible) this.hideContextMenu(false); };
      this._onCtxTouchStart = (e) => {
        if (this.ctxVisible && e.touches && e.touches[0]) {
          this.ctxTouchStartY = e.touches[0].clientY;
        }
      };
      this._onCtxTouchMove = (e) => {
        if (this.ctxVisible && e.touches && e.touches[0] && Math.abs(e.touches[0].clientY - this.ctxTouchStartY) > 5) {
          this.hideContextMenu(false);
        }
      };
      this._onCtxSelectionChange = () => {
        if (this.ctxVisible && window.getSelection().toString().length > 0) {
          this.hideContextMenu(false);
        }
      };
      window.addEventListener('contextmenu', this._onCtxContextMenu, { capture: true });
      document.addEventListener('wheel', this._onCtxWheel, { passive: true, capture: true });
      document.addEventListener('touchstart', this._onCtxTouchStart, { passive: true });
      document.addEventListener('touchmove', this._onCtxTouchMove, { passive: true });
      document.addEventListener('selectionchange', this._onCtxSelectionChange);
    }

    unmountContextMenu() {
      if (!this._contextMounted) return;
      this._contextMounted = false;
      window.removeEventListener('contextmenu', this._onCtxContextMenu, { capture: true });
      document.removeEventListener('wheel', this._onCtxWheel, { capture: true });
      document.removeEventListener('touchstart', this._onCtxTouchStart);
      document.removeEventListener('touchmove', this._onCtxTouchMove);
      document.removeEventListener('selectionchange', this._onCtxSelectionChange);
      this.hideContextMenu(true);
    }

    _ensureCtxPanel() {
      if (!this.ctxPanel || !this.ctxPanel.isConnected) {
        const panel = document.createElement('div');
        panel.className = 'global-menu-panel global-menu-context';
        panel.setAttribute('role', 'menu');
        panel.style.display = 'none';
        panel.style.zIndex = '10010';
        GlobalMenu.preventScrollThrough(panel);
        this.appendChild(panel);
        this.ctxPanel = panel;
      }
      return this.ctxPanel;
    }

    _getCurrentLink(target) {
      if (!target || !target.closest) return null;
      const linkEl = target.closest('a');
      if (linkEl) return linkEl.href;
      const onclick = target.getAttribute && target.getAttribute('onclick');
      if (onclick) {
        const openMatch = onclick.match(/window\.open\(['"](.*?)['"]/i);
        if (openMatch) return openMatch[1];
        const hrefMatch = onclick.match(/location\.href\s*=\s*['"](.*?)['"]/i);
        if (hrefMatch) return hrefMatch[1];
      }
      return null;
    }

    _getCurrentImage(target) {
      if (!target || !target.closest) return null;
      const imgEl = target.closest('img');
      if (imgEl) return imgEl.src;
      try {
        const bgImage = window.getComputedStyle(target).getPropertyValue('background-image');
        if (bgImage && bgImage !== 'none') {
          const bgMatch = bgImage.match(/url\(["']?(.*?)["']?\)/i);
          if (bgMatch) return bgMatch[1];
        }
      } catch (e) {}
      return null;
    }

    _handleContextMenu(e) {
      if (!this._contextMounted || !this.isCustomMenuEnabled()) return;
      if (e && e.__objectMenuHandled) return;
      if (isMobileDevice()) return;

      if (this.tryHandleObjectContextMenu(e)) {
        this.hideContextMenu(true);
        return;
      }

      // Live2D 区域禁用普通右键菜单
      if (e.target && e.target.closest && e.target.closest('#live2d-wrapper, #live2d-canvas, .live2d-menu')) {
        e.preventDefault();
        e.stopPropagation();
        this.hideContextMenu(true);
        return;
      }

      const path = e.composedPath ? e.composedPath() : [];
      const insideMenu = (this.ctxPanel && path.includes(this.ctxPanel)) ||
        Array.from(this.ctxSubMenus).some((sm) => path.includes(sm));
      if (insideMenu) {
        e.preventDefault();
        return;
      }

      e.preventDefault();
      this.closeActiveSelect(true);
      this.ctxFocusedBefore = document.activeElement;
      this.ctxSelectedText = window.getSelection().toString();
      this.ctxCurrentLinkUrl = this._getCurrentLink(e.target);
      this.ctxCurrentImageUrl = this._getCurrentImage(e.target);
      this.ctxCurrentImageEl = e.target && e.target.closest ? e.target.closest('img') : null;

      const ctx = {
        selectedText: this.ctxSelectedText,
        currentLinkUrl: this.ctxCurrentLinkUrl,
        currentImageUrl: this.ctxCurrentImageUrl,
        currentImageElement: this.ctxCurrentImageEl,
        isInputFocused: this.ctxFocusedBefore &&
          (this.ctxFocusedBefore.tagName === 'INPUT' ||
            this.ctxFocusedBefore.tagName === 'TEXTAREA' ||
            this.ctxFocusedBefore.isContentEditable),
        target: this.ctxFocusedBefore,
        event: e
      };

      let matchedSchema = this.ctxSchemas.get('default');
      for (const [selector, schema] of this.ctxSchemas) {
        if (selector !== 'default' && e.target && e.target.closest && e.target.closest(selector)) {
          matchedSchema = schema;
          break;
        }
      }

      const panel = this._ensureCtxPanel();
      this._clearCtxSubMenus();
      panel.replaceChildren();
      const hasContent = this._renderCtxContent(panel, matchedSchema, ctx);
      if (!hasContent) {
        this.hideContextMenu(true);
        return;
      }

      const safeMargin = 8;
      const isNewOpen = !this.ctxVisible && !this.ctxOpening;
      panel.style.visibility = 'hidden';
      panel.style.display = 'flex';
      panel.style.height = 'auto';
      const menuWidth = panel.offsetWidth;
      const menuHeight = panel.scrollHeight;
      if (isNewOpen) {
        panel.style.display = 'none';
      }
      panel.style.visibility = '';

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxLeft = Math.max(safeMargin, vw - menuWidth - safeMargin);
      const maxTop = Math.max(safeMargin, vh - menuHeight - safeMargin);

      let left = e.clientX;
      let originX = 0;
      if (left + menuWidth + safeMargin > vw) {
        if (e.clientX - menuWidth - safeMargin >= safeMargin) {
          left = e.clientX - menuWidth;
          originX = menuWidth;
        } else {
          left = maxLeft;
          originX = Math.max(0, e.clientX - left);
        }
      } else {
        left = Math.min(left, maxLeft);
        originX = 0;
      }

      let top = e.clientY;
      let expandDir = 'down';
      if (top + menuHeight + safeMargin > vh) {
        if (e.clientY - menuHeight - safeMargin >= safeMargin) {
          top = e.clientY - menuHeight;
          expandDir = 'up';
        } else {
          top = maxTop;
          expandDir = e.clientY - top > menuHeight / 2 ? 'up' : 'down';
        }
      } else {
        top = Math.min(top, maxTop);
        expandDir = 'down';
      }

      left = Math.min(Math.max(safeMargin, left), maxLeft);
      top = Math.min(Math.max(safeMargin, top), maxTop);

      if (isNewOpen) {
        this._showCtxPanel(left, top, originX, expandDir, menuHeight);
      } else {
        panel.style.transition = 'left 0.16s cubic-bezier(0.22, 1, 0.36, 1), top 0.16s cubic-bezier(0.22, 1, 0.36, 1)';
        requestAnimationFrame(() => {
          panel.style.left = `${left}px`;
          panel.style.top = `${top}px`;
          setTimeout(() => { panel.style.transition = ''; }, 180);
        });
      }
    }

    _clearCtxSubMenus() {
      this.ctxSubMenus.forEach((sm) => sm.remove());
      this.ctxSubMenus.clear();
    }

    _renderCtxContent(container, data, ctx) {
      if (!Array.isArray(data) || data.length === 0) return false;
      let hasAnyVisible = false;
      let standalone = [];

      const flush = () => {
        if (standalone.length > 0) {
          this._renderCtxLayer(standalone, container, ctx);
          standalone = [];
          hasAnyVisible = true;
        }
      };

      data.forEach((item) => {
        const children = item.items || item.children;
        const isGroup = children && !item.label;
        if (isGroup) {
          flush();
          const visibleItems = children.filter((sub) => (typeof sub.context === 'function' ? sub.context(ctx) : true));
          if (visibleItems.length > 0) {
            if (container.children.length > 0) {
              const divider = document.createElement('div');
              divider.className = 'global-menu-divider';
              container.appendChild(divider);
            }
            if (item.name) {
              const header = document.createElement('div');
              header.className = 'global-menu-header';
              header.textContent = item.name;
              container.appendChild(header);
            }
            this._renderCtxLayer(visibleItems, container, ctx);
            hasAnyVisible = true;
          }
        } else if (item.divider || (typeof item.context === 'function' ? item.context(ctx) : true)) {
          standalone.push(item);
        }
      });

      flush();
      return hasAnyVisible;
    }

    _renderCtxLayer(items, parentContainer, ctx) {
      items.forEach((item) => {
        if (typeof item.context === 'function' && !item.context(ctx)) return;
        if (item.divider) {
          const divider = document.createElement('div');
          divider.className = 'global-menu-divider';
          parentContainer.appendChild(divider);
          return;
        }

        const menuItem = document.createElement('button');
        menuItem.type = 'button';
        menuItem.className = 'global-menu-item';
        menuItem.setAttribute('role', 'menuitem');
        menuItem.dataset.id = item.id || '';

        if (item.icon) {
          const iconEl = document.createElement('span');
          iconEl.className = 'global-menu-icon';
          if (item.icon.trim().startsWith('<svg')) {
            iconEl.innerHTML = item.icon;
          } else {
            const i = document.createElement('i');
            i.className = `fa ${item.icon}`;
            iconEl.appendChild(i);
          }
          menuItem.appendChild(iconEl);
        }

        const label = document.createElement('span');
        label.className = 'global-menu-label';
        label.textContent = item.label;
        menuItem.appendChild(label);

        const children = item.children || item.items;
        if (children && Array.isArray(children) && children.length > 0) {
          const arrow = document.createElement('span');
          arrow.className = 'global-menu-arrow';
          arrow.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="16" viewBox="0 0 12 24"><path fill="currentColor" fill-rule="evenodd" d="M10.157 12.711L4.5 18.368l-1.414-1.414l4.95-4.95l-4.95-4.95L4.5 5.64l5.657 5.657a1 1 0 0 1 0 1.414"/></svg>';
          menuItem.appendChild(arrow);

          let subMenu = null;
          let hideTimer = null;

          const removeSub = (targetSub) => {
            if (!targetSub || !targetSub.isConnected) return;
            targetSub.classList.remove('is-open');
            targetSub.classList.add('is-closing');
            GlobalMenu.animateClose(targetSub, {
              onFinish: () => {
                if (targetSub && !targetSub.classList.contains('is-open')) {
                  targetSub.remove();
                  this.ctxSubMenus.delete(targetSub);
                  if (subMenu === targetSub) subMenu = null;
                }
              }
            });
          };

          const handleShow = () => {
            if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
            menuItem.classList.add('expanded');

            // 关闭同级其它子菜单
            Array.from(parentContainer.children).forEach((child) => {
              if (child.classList.contains('global-menu-item') && child !== menuItem) {
                child.classList.remove('expanded');
                const other = this.querySelector(`.global-menu-sub[data-parent-id="${child.dataset.id}"]`);
                if (other) {
                  other.remove();
                  this.ctxSubMenus.delete(other);
                }
              }
            });

            if (!subMenu || !subMenu.isConnected) {
              subMenu = document.createElement('div');
              subMenu.className = 'global-menu-panel global-menu-sub';
              subMenu.setAttribute('role', 'menu');
              subMenu.setAttribute('data-parent-id', item.id || '');
              subMenu.style.zIndex = '10011';
              GlobalMenu.preventScrollThrough(subMenu);
              this.appendChild(subMenu);
              this.ctxSubMenus.add(subMenu);

              if (!this._renderCtxContent(subMenu, children, ctx)) {
                subMenu.remove();
                this.ctxSubMenus.delete(subMenu);
                subMenu = null;
                return;
              }

              const parentRect = menuItem.getBoundingClientRect();
              subMenu.style.display = 'flex';
              subMenu.style.visibility = 'hidden';
              subMenu.style.height = 'auto';

              const subWidth = subMenu.offsetWidth;
              const subHeight = subMenu.scrollHeight;
              const vw = window.innerWidth;
              const vh = window.innerHeight;
              const safeMargin = 8;
              const canFitRight = parentRect.right + subWidth + safeMargin < vw;
              const canFitLeft = parentRect.left - subWidth - safeMargin > 0;

              let finalLeft, finalTop, originX = 0, expandDir = 'down';
              if (canFitRight || canFitLeft) {
                if (canFitRight) {
                  finalLeft = parentRect.right - 2;
                  originX = 0;
                } else {
                  finalLeft = parentRect.left - subWidth + 2;
                  originX = subWidth;
                }
                finalTop = parentRect.top - 6;
                if (finalTop + subHeight + safeMargin > vh) {
                  finalTop = Math.max(safeMargin, vh - subHeight - safeMargin);
                  if (parentRect.top + parentRect.height / 2 - finalTop > subHeight / 2) {
                    expandDir = 'up';
                  }
                }
              } else {
                finalLeft = Math.max(safeMargin, parentRect.left);
                if (parentRect.bottom + subHeight + safeMargin < vh) {
                  finalTop = parentRect.bottom + 2;
                  expandDir = 'down';
                } else {
                  finalTop = Math.max(safeMargin, parentRect.top - subHeight - 2);
                  expandDir = 'up';
                }
                originX = subWidth / 2;
              }

              subMenu.style.left = `${finalLeft}px`;
              subMenu.style.top = `${finalTop}px`;
              subMenu.style.visibility = 'visible';
              subMenu.classList.add('is-open');

              if (window.matchMedia('(hover: hover)').matches) {
                subMenu.addEventListener('mouseenter', () => {
                  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
                  GlobalMenu.cancelAnimations(subMenu);
                  GlobalMenu.resetInlineVisuals(subMenu);
                  subMenu.classList.remove('is-closing');
                  subMenu.classList.add('is-open');
                  menuItem.classList.add('expanded');
                });
                subMenu.addEventListener('mouseleave', (e) => {
                  if (e.relatedTarget && (menuItem === e.relatedTarget || menuItem.contains(e.relatedTarget))) return;
                  if (e.relatedTarget && e.relatedTarget.classList && e.relatedTarget.classList.contains('global-menu-sub')) {
                    const relId = e.relatedTarget.getAttribute('data-parent-id');
                    if (subMenu.querySelector(`.global-menu-item[data-id="${relId}"]`)) return;
                  }
                  menuItem.classList.remove('expanded');
                  const closingSub = subMenu;
                  if (hideTimer) clearTimeout(hideTimer);
                  hideTimer = setTimeout(() => removeSub(closingSub), 120);
                });
              }

              GlobalMenu.animateOpen(subMenu, {
                rawHeight: subHeight,
                maxAllowedHeight: Math.max(120, vh - safeMargin * 2),
                direction: expandDir,
                originX
              });
            }
          };

          const handleHide = (e) => {
            if (e.relatedTarget && subMenu && (subMenu === e.relatedTarget || subMenu.contains(e.relatedTarget))) {
              return;
            }
            menuItem.classList.remove('expanded');
            if (subMenu) {
              const closingSub = subMenu;
              if (hideTimer) clearTimeout(hideTimer);
              hideTimer = setTimeout(() => removeSub(closingSub), 120);
            }
          };

          if (window.matchMedia('(hover: hover)').matches) {
            menuItem.addEventListener('mouseenter', handleShow);
            menuItem.addEventListener('mouseleave', handleHide);
          } else {
            menuItem.addEventListener('click', (e) => {
              e.stopPropagation();
              handleShow();
            });
          }
        } else {
          menuItem.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof item.callback === 'function') item.callback(ctx);
            this.hideContextMenu(false);
          });
        }

        parentContainer.appendChild(menuItem);
      });
    }

    _showCtxPanel(left, top, originX, expandDir, rawHeight) {
      const panel = this._ensureCtxPanel();
      if (this.ctxOpenAnim) { this.ctxOpenAnim.cancel(); this.ctxOpenAnim = null; }
      if (this.ctxCloseAnim) { this.ctxCloseAnim.cancel(); this.ctxCloseAnim = null; }
      if (this.ctxHideTimer) { clearTimeout(this.ctxHideTimer); this.ctxHideTimer = null; }
      GlobalMenu.cancelAnimations(panel);
      GlobalMenu.resetInlineVisuals(panel);

      this.ctxOpening = true;
      this.ctxAnimating = true;
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.height = 'auto';
      panel.style.display = 'flex';
      panel.classList.remove('is-closing');
      panel.classList.add('is-open');

      this.ctxOpening = false;
      this.ctxVisible = true;

      const maxAllowedHeight = Math.max(120, window.innerHeight - 16);
      this.ctxOpenAnim = GlobalMenu.animateOpen(panel, {
        rawHeight,
        maxAllowedHeight,
        direction: expandDir,
        originX,
        onSettle: () => {
          this.ctxAnimating = false;
          this.ctxOpenAnim = null;
          if (!this.ctxVisible) return;
          if (rawHeight > maxAllowedHeight) {
            panel.style.height = `${maxAllowedHeight}px`;
            panel.style.overflowY = 'auto';
          } else {
            panel.style.height = 'auto';
            panel.style.overflowY = '';
          }
        }
      });
    }

    hideContextMenu(immediate = false) {
      if (!this.ctxPanel || (!this.ctxVisible && this.ctxPanel.style.display === 'none')) return;
      if (this.ctxOpenAnim) { this.ctxOpenAnim.cancel(); this.ctxOpenAnim = null; }
      if (this.ctxCloseAnim) { this.ctxCloseAnim.cancel(); this.ctxCloseAnim = null; }
      if (this.ctxHideTimer) { clearTimeout(this.ctxHideTimer); this.ctxHideTimer = null; }

      this.ctxVisible = false;
      this.ctxOpening = false;
      this.ctxAnimating = true;
      this._clearCtxSubMenus();

      const panel = this.ctxPanel;
      panel.classList.remove('is-open');
      panel.classList.add('is-closing');

      const finalize = () => {
        GlobalMenu.cancelAnimations(panel);
        GlobalMenu.resetInlineVisuals(panel);
        panel.style.display = 'none';
        panel.classList.remove('is-closing');
        delete panel.dataset.expandDir;
        delete panel.dataset.originX;
        this.ctxAnimating = false;
        this.ctxCloseAnim = null;
        this.ctxHideTimer = null;
      };

      if (immediate) {
        finalize();
      } else {
        this.ctxCloseAnim = GlobalMenu.animateClose(panel, { onFinish: finalize });
      }
    }

    // =========================================================================
    // 3. 对象 Spotlight 菜单 (Object Context Menu)
    // =========================================================================
    initObjectMenu() {
      if (this._objectInitialized) return;
      this._objectInitialized = true;

      window.addEventListener('contextmenu', (e) => {
        if (!e.__objectMenuHandled) this.tryHandleObjectContextMenu(e);
      }, true);
      document.addEventListener('touchstart', (e) => this._onObjTouchStart(e), { passive: true, capture: true });
      document.addEventListener('touchmove', (e) => this._onObjTouchMove(e), { passive: true, capture: true });
      document.addEventListener('touchend', () => this._onObjTouchEnd(), { passive: true, capture: true });
      document.addEventListener('touchcancel', () => this._onObjTouchEnd(), { passive: true, capture: true });
      document.addEventListener('click', (e) => {
        if (Date.now() < this.objSuppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
    }

    isObjDisabledTarget(rawTarget) {
      if (!rawTarget || !(rawTarget instanceof Element)) return false;
      return Boolean(rawTarget.closest('body#index-page .intro-screen header img, body#index-page .intro-screen header svg, .hero-logo, .logo-light, .logo-dark'));
    }

    resolveObjectTarget(rawTarget) {
      if (!rawTarget || !(rawTarget instanceof Element)) return null;
      if (this.isObjDisabledTarget(rawTarget)) return null;

      if (
        rawTarget.closest('.global-menu-panel, .object-menu-backdrop, .object-menu-spotlight') ||
        rawTarget.closest('global-menu')
      ) {
        return null;
      }

      if (rawTarget.closest('.notify-menu-container, .notify-dropdown')) return null;

      const navEl = rawTarget.closest('.bottom-nav');
      if (navEl) return { type: 'navbar', element: navEl };

      if (document.body && document.body.classList.contains('viewer-open')) return null;
      if (rawTarget.closest('.modal')) return null;

      const galleryItem = rawTarget.closest('.gallery-item');
      if (galleryItem) {
        const imgEl = galleryItem.querySelector('img');
        if (imgEl) return { type: 'image', element: galleryItem, imgEl };
      }

      const imgEl = rawTarget.closest('img');
      if (imgEl && !imgEl.closest('.contact-card .icon, .nav-user-avatar-small, .moment-avatar')) {
        const rect = imgEl.getBoundingClientRect();
        if (rect.width >= 48 && rect.height >= 48) {
          return { type: 'image', element: imgEl, imgEl };
        }
      }

      const blogCard = rawTarget.closest('#blogList .contact-card');
      if (blogCard) return { type: 'blog-card', element: blogCard };

      const contactCard = rawTarget.closest('.contact-card');
      if (
        contactCard &&
        !contactCard.classList.contains('activity-skeleton-card') &&
        !contactCard.classList.contains('activity-empty-card') &&
        !contactCard.classList.contains('activity-prompt-card')
      ) {
        return { type: 'card', subtype: 'contact', element: contactCard };
      }

      const momentCard = rawTarget.closest('.moment-card, .qzone-card');
      if (momentCard) return { type: 'card', subtype: 'moment', element: momentCard };

      return null;
    }

    openNavbarMoreMenu() {
      const isMobileViewport = window.matchMedia('(max-width: 767px)').matches;
      if (isMobileViewport) {
        if (typeof window.openMobileMoreMenu === 'function') window.openMobileMoreMenu();
      } else if (typeof window.openMoreMenu === 'function') {
        window.openMoreMenu();
      } else if (typeof window.toggleMoreMenu === 'function') {
        window.toggleMoreMenu();
      }
    }

    tryHandleObjectContextMenu(e) {
      if (!e || e.__objectMenuHandled) return Boolean(e && e.__objectMenuHandled);

      if (this.objState) {
        e.preventDefault();
        e.stopPropagation();
        e.__objectMenuHandled = true;
        if (Date.now() >= this.objIgnoreContextMenuUntil) {
          this.closeObjectMenu(false);
        }
        return true;
      }

      if (this.isObjDisabledTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        e.__objectMenuHandled = true;
        this.hideContextMenu(true);
        return true;
      }

      if (!isMobileDevice() && !this.isCustomMenuEnabled()) return false;

      const targetInfo = this.resolveObjectTarget(e.target);
      if (!targetInfo) return false;

      e.preventDefault();
      e.stopPropagation();
      e.__objectMenuHandled = true;

      this.closeActiveSelect(true);
      this.hideContextMenu(true);

      if (targetInfo.type === 'navbar') {
        this.openNavbarMoreMenu();
        return true;
      }

      this.openObjectMenuForTarget(targetInfo, { anchorX: e.clientX });
      return true;
    }

    _onObjTouchStart(e) {
      if (!e.touches || e.touches.length !== 1) {
        this._clearObjLongPress();
        return;
      }
      if (this.objState || this.isObjDisabledTarget(e.target)) return;

      const targetInfo = this.resolveObjectTarget(e.target);
      if (!targetInfo) return;
      if (targetInfo.type === 'navbar' && targetInfo.element.classList.contains('menu-open')) return;

      this._clearObjLongPress();
      const touch = e.touches[0];
      this.objTouchStartX = touch.clientX;
      this.objTouchStartY = touch.clientY;
      this.objPressingEl = targetInfo.element;

      if (targetInfo.type !== 'navbar') {
        this.objPressingTimer = setTimeout(() => {
          if (this.objPressingEl && this.objPressingEl.isConnected) {
            this.objPressingEl.classList.add('obj-menu-pressing');
          }
        }, 180);
      }

      this.objLongPressTimer = setTimeout(() => {
        this._clearObjPressingClass();
        this.objLongPressTimer = null;
        this.objSuppressClickUntil = Date.now() + 500;
        this.objOpenedByTouch = true;
        this.objIgnoreContextMenuUntil = Date.now() + 800;
        if (navigator.vibrate) {
          try { navigator.vibrate(16); } catch (err) {}
        }
        if (targetInfo.type === 'navbar') {
          this.openNavbarMoreMenu();
        } else {
          this.openObjectMenuForTarget(targetInfo, { anchorX: this.objTouchStartX });
        }
      }, 440);
    }

    _onObjTouchMove(e) {
      if (!this.objLongPressTimer || !e.touches || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (Math.abs(touch.clientX - this.objTouchStartX) > 8 || Math.abs(touch.clientY - this.objTouchStartY) > 8) {
        this._clearObjLongPress();
      }
    }

    _onObjTouchEnd() {
      this._clearObjLongPress();
      if (this.objOpenedByTouch) {
        this.objIgnoreContextMenuUntil = Math.max(this.objIgnoreContextMenuUntil, Date.now() + 350);
        this.objOpenedByTouch = false;
      }
    }

    _clearObjPressingClass() {
      if (this.objPressingTimer) {
        clearTimeout(this.objPressingTimer);
        this.objPressingTimer = null;
      }
      if (this.objPressingEl) {
        this.objPressingEl.classList.remove('obj-menu-pressing');
        this.objPressingEl = null;
      }
    }

    _clearObjLongPress() {
      if (this.objLongPressTimer) {
        clearTimeout(this.objLongPressTimer);
        this.objLongPressTimer = null;
      }
      this._clearObjPressingClass();
    }

    _buildObjectSchema(targetInfo) {
      const { type, subtype, element, imgEl } = targetInfo;

      if (type === 'blog-card') {
        const post = element._blogPost || {
          title: element.dataset.title || element.querySelector('.value')?.textContent?.trim() || '博客文章',
          file: element.dataset.file || '',
          date: element.dataset.date || '',
          cover: element.dataset.cover || ''
        };
        const postUrl = new URL(`/blog.html?title=${encodeURIComponent(post.title)}`, window.location.origin).href;

        return {
          header: truncateText(post.title, 20) || '博客文章',
          items: [
            { label: '打开文章', icon: OBJ_ICONS.open, immediateClose: true, action: () => element.click() },
            {
              label: '小窗打开',
              icon: OBJ_ICONS.window,
              immediateClose: true,
              action: () => {
                const modal = ensureGlobalModal();
                if (typeof modal.openBlog === 'function') modal.with(element).openBlog(post);
              }
            },
            {
              label: '后台多任务打开',
              icon: OBJ_ICONS.multitask,
              action: () => {
                const modal = ensureGlobalModal();
                if (typeof modal.minimizeBlog === 'function') {
                  const res = modal.minimizeBlog(post);
                  if (res && !res.evictedOnStart && !res.mergedIntoGroup) notify('已加入后台多任务');
                }
              }
            },
            { divider: true },
            { label: '在新标签页打开', icon: OBJ_ICONS.newTab, action: () => window.open(postUrl, '_blank', 'noopener,noreferrer') },
            { label: '复制文章链接', icon: OBJ_ICONS.link, action: () => copyText(postUrl, '已复制文章链接') }
          ]
        };
      }

      if (type === 'image') {
        const src = imgEl.currentSrc || imgEl.src || '';
        const altTitle = imgEl.alt || imgEl.getAttribute('data-download-name') || '图片';
        const link = imgEl.dataset.link || '';
        const isCopyableUrl = src && !src.startsWith('data:') && !src.startsWith('blob:');

        const items = [
          {
            label: '大图预览',
            icon: OBJ_ICONS.image,
            immediateClose: true,
            action: () => {
              const clickTarget = imgEl.closest('.gallery-item, .moment-img-wrapper, .md-body, .activity-qzone-images') ? imgEl : element;
              clickTarget.click();
            }
          },
          {
            label: '后台多任务暂存',
            icon: OBJ_ICONS.multitask,
            action: () => {
              const modal = ensureGlobalModal();
              if (typeof modal.minimizeImage === 'function') {
                const res = modal.minimizeImage({
                  src, title: altTitle, alt: altTitle, link,
                  width: imgEl.naturalWidth || 0,
                  height: imgEl.naturalHeight || 0
                });
                if (res && !res.evictedOnStart) notify('已暂存到后台图片组');
              }
            }
          },
          { divider: true },
          { label: '在新标签页打开', icon: OBJ_ICONS.newTab, action: () => openImageInNewTab(src) },
          { label: '下载图片', icon: OBJ_ICONS.download, action: () => downloadImage(src, imgEl) }
        ];
        if (isCopyableUrl) {
          items.push({ label: '复制图片地址', icon: OBJ_ICONS.copy, action: () => copyText(src, '已复制图片地址') });
        }
        if (link) {
          items.push({ label: '查看来源链接', icon: OBJ_ICONS.link, action: () => window.open(link, '_blank', 'noopener,noreferrer') });
        }
        return { header: truncateText(altTitle, 20) || '图片操作', items };
      }

      if (subtype === 'moment') {
        const textEl = element.querySelector('.moment-content, .activity-qzone-text');
        const momentText = textEl ? textEl.innerText.trim() : '';
        const firstImg = element.querySelector('.moment-gallery img, .activity-qzone-images img');
        const items = [];
        if (momentText) items.push({ label: '复制动态文案', icon: OBJ_ICONS.copy, action: () => copyText(momentText, '已复制文案') });
        if (firstImg) items.push({ label: '预览配图', icon: OBJ_ICONS.image, immediateClose: true, action: () => firstImg.click() });
        items.push({ label: '复制页面链接', icon: OBJ_ICONS.link, action: () => copyText(window.location.href, '已复制链接') });
        return { header: '动态卡片', items };
      }

      const onclickAttr = element.getAttribute('onclick') || '';
      if (onclickAttr.includes('openZelynnOverview')) {
        const overviewUrl = typeof window.getZelynnOverviewUrl === 'function' ? window.getZelynnOverviewUrl() : null;
        const items = [
          {
            label: '小窗打开',
            icon: OBJ_ICONS.window,
            immediateClose: true,
            action: () => {
              if (typeof window.openZelynnOverview === 'function') window.openZelynnOverview({ trigger: element });
              else element.click();
            }
          },
          {
            label: '后台多任务打开',
            icon: OBJ_ICONS.multitask,
            action: () => {
              if (typeof window.openZelynnOverview === 'function') {
                const res = window.openZelynnOverview({ minimized: true });
                if (res && !res.evictedOnStart && !res.mergedIntoGroup) notify('已加入后台多任务');
              }
            }
          }
        ];
        if (overviewUrl) {
          items.push(
            { divider: true },
            { label: '在新标签页打开', icon: OBJ_ICONS.newTab, action: () => window.open(overviewUrl, '_blank', 'noopener,noreferrer') },
            { label: '复制文档链接', icon: OBJ_ICONS.link, action: () => copyText(overviewUrl, '已复制链接') }
          );
        }
        return { header: '设定总览', items };
      }

      const info = extractCardInfo(element);
      if (info.url && info.isInternal) {
        return {
          header: truncateText(info.title, 20),
          items: [
            { label: '打开页面', icon: OBJ_ICONS.open, immediateClose: true, action: () => element.click() },
            { divider: true },
            { label: '在新标签页打开', icon: OBJ_ICONS.newTab, action: () => window.open(info.url, '_blank', 'noopener,noreferrer') },
            { label: '复制链接地址', icon: OBJ_ICONS.link, action: () => copyText(info.url, '已复制链接') }
          ]
        };
      }
      if (info.url) {
        return {
          header: truncateText(info.title, 20),
          items: [
            { label: '打开链接', icon: OBJ_ICONS.open, immediateClose: true, action: () => element.click() },
            { label: '在新标签页直接打开', icon: OBJ_ICONS.newTab, action: () => window.open(info.url, '_blank', 'noopener,noreferrer') },
            { divider: true },
            { label: '复制链接地址', icon: OBJ_ICONS.link, action: () => copyText(info.url, '已复制链接') },
            { label: '复制卡片信息', icon: OBJ_ICONS.copy, action: () => copyText(info.displayText, '已复制信息') }
          ]
        };
      }
      return {
        header: truncateText(info.title, 20),
        items: [
          { label: '打开 / 查看', icon: OBJ_ICONS.open, immediateClose: true, action: () => element.click() },
          { label: '复制卡片信息', icon: OBJ_ICONS.copy, action: () => copyText(info.displayText, '已复制信息') }
        ]
      };
    }

    _createSpotlightClone(element, rect, targetInfo) {
      const spotlight = document.createElement('div');
      spotlight.className = 'object-menu-spotlight';
      spotlight.style.left = `${rect.left}px`;
      spotlight.style.top = `${rect.top}px`;
      spotlight.style.width = `${rect.width}px`;
      spotlight.style.height = `${rect.height}px`;

      const cs = window.getComputedStyle(element);
      spotlight.style.borderRadius = cs.borderRadius || '16px';
      spotlight.style.overflow = 'hidden';

      let clone;
      if (targetInfo.type === 'image' && element.tagName === 'IMG') {
        clone = document.createElement('img');
        clone.src = element.currentSrc || element.src;
        clone.alt = element.alt || '';
        clone.style.width = '100%';
        clone.style.height = '100%';
        clone.style.display = 'block';
        clone.style.objectFit = cs.objectFit || 'cover';
        clone.style.objectPosition = cs.objectPosition || 'center';
        clone.style.borderRadius = cs.borderRadius || '12px';
        clone.style.pointerEvents = 'none';
      } else {
        clone = element.cloneNode(true);
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
        clone.classList.remove('scroll-anim-item', 'is-scroll-animating', 'obj-menu-pressing');
        clone.style.margin = '0';
        clone.style.width = '100%';
        clone.style.height = '100%';
        clone.style.transform = 'none';
        clone.style.opacity = '1';
        clone.style.filter = 'none';
        clone.style.animation = 'none';
        clone.style.transition = 'none';
        clone.style.visibility = 'visible';
        clone.style.pointerEvents = 'none';
        clone.style.boxSizing = 'border-box';
        clone.style.display = cs.display;
        clone.style.flexDirection = cs.flexDirection;
        clone.style.alignItems = cs.alignItems;
        clone.style.justifyContent = cs.justifyContent;
        clone.style.gap = cs.gap;
        clone.style.padding = cs.padding;
        if (cs.background && cs.background !== 'none') clone.style.background = cs.background;
        else if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') clone.style.backgroundColor = cs.backgroundColor;
        if (cs.border) clone.style.border = cs.border;
        if (cs.borderRadius) clone.style.borderRadius = cs.borderRadius;
        if (cs.color) clone.style.color = cs.color;

        const origNodes = element.querySelectorAll('*');
        const cloneNodes = clone.querySelectorAll('*');
        const count = Math.min(origNodes.length, cloneNodes.length);
        for (let i = 0; i < count; i++) {
          const origNode = origNodes[i];
          const cloneNode = cloneNodes[i];
          const nodeCs = window.getComputedStyle(origNode);
          if (nodeCs.display === 'none') {
            cloneNode.style.display = 'none';
            continue;
          }
          if (origNode.classList.contains('icon')) {
            cloneNode.style.width = nodeCs.width;
            cloneNode.style.height = nodeCs.height;
            cloneNode.style.background = nodeCs.background;
            cloneNode.style.boxShadow = nodeCs.boxShadow;
            cloneNode.style.borderRadius = nodeCs.borderRadius;
            cloneNode.style.backdropFilter = nodeCs.backdropFilter;
            cloneNode.style.webkitBackdropFilter = nodeCs.webkitBackdropFilter;
          }
          const tag = origNode.tagName ? origNode.tagName.toLowerCase() : '';
          if (tag === 'img' || tag === 'svg') {
            if (targetInfo.type === 'image' && origNode === targetInfo.imgEl) {
              cloneNode.style.width = '100%';
              cloneNode.style.height = '100%';
              cloneNode.style.display = 'block';
            } else {
              cloneNode.style.width = nodeCs.width;
              cloneNode.style.height = nodeCs.height;
              cloneNode.style.display = nodeCs.display;
            }
            cloneNode.style.objectFit = nodeCs.objectFit;
            cloneNode.style.objectPosition = nodeCs.objectPosition;
            if (nodeCs.borderRadius) cloneNode.style.borderRadius = nodeCs.borderRadius;
            cloneNode.style.opacity = nodeCs.opacity;
          }
        }
      }

      spotlight.appendChild(clone);
      return spotlight;
    }

    _buildObjPanel(schema) {
      const panel = document.createElement('div');
      panel.className = 'global-menu-panel object-menu-panel';
      panel.setAttribute('role', 'menu');

      if (schema.header) {
        const header = document.createElement('div');
        header.className = 'global-menu-header';
        header.textContent = schema.header;
        panel.appendChild(header);
      }

      schema.items.forEach((item) => {
        if (item.divider) {
          const divider = document.createElement('div');
          divider.className = 'global-menu-divider';
          panel.appendChild(divider);
          return;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'global-menu-item';
        btn.setAttribute('role', 'menuitem');
        btn.innerHTML = `<span class="global-menu-icon">${item.icon || ''}</span><span class="global-menu-label"></span>`;
        btn.querySelector('.global-menu-label').textContent = item.label;
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.closeObjectMenu(Boolean(item.immediateClose));
          if (typeof item.action === 'function') item.action();
        });
        panel.appendChild(btn);
      });

      return panel;
    }

    _lockObjScroll() {
      if (this.objDidLockScroll) return;
      if (document.documentElement.style.overflow !== 'hidden') {
        const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
        this.objPrevHtmlOverflow = document.documentElement.style.overflow;
        this.objPrevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
        this.objPrevBodyPaddingRight = document.body.style.paddingRight;
        this.objDidSetScrollbarCompensate = false;

        if (scrollbarWidth > 0) {
          document.body.style.paddingRight = `${scrollbarWidth}px`;
          document.documentElement.style.setProperty('--scrollbar-compensate', `${scrollbarWidth}px`);
          this.objDidSetScrollbarCompensate = true;
        }

        document.documentElement.style.overflow = 'hidden';
        document.documentElement.style.overscrollBehavior = 'none';
        this.objDidLockScroll = true;
      }
    }

    _unlockObjScroll() {
      if (!this.objDidLockScroll) return;
      const modalEl = document.querySelector('global-modal');
      const hasOpenModal = modalEl && Array.isArray(modalEl.layers) && modalEl.layers.some((l) => !l.isClosing);
      const isViewerOpen = document.body && document.body.classList.contains('viewer-open');
      if (!hasOpenModal && !isViewerOpen) {
        document.documentElement.style.overflow = this.objPrevHtmlOverflow || '';
        document.documentElement.style.overscrollBehavior = this.objPrevHtmlOverscroll || '';
        if (this.objDidSetScrollbarCompensate) {
          document.body.style.paddingRight = this.objPrevBodyPaddingRight || '';
          document.documentElement.style.removeProperty('--scrollbar-compensate');
        }
      }
      this.objDidSetScrollbarCompensate = false;
      this.objDidLockScroll = false;
    }

    openObjectMenuForTarget(targetInfo, options = {}) {
      if (this.objState) this.closeObjectMenu(true);

      const { element } = targetInfo;
      if (!element || !element.isConnected) return;

      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const schema = this._buildObjectSchema(targetInfo);
      if (!schema || !schema.items || schema.items.length === 0) return;

      this._lockObjScroll();

      const backdrop = document.createElement('div');
      backdrop.className = 'object-menu-backdrop';

      const spotlight = this._createSpotlightClone(element, rect, targetInfo);
      const panel = this._buildObjPanel(schema);

      panel.style.visibility = 'hidden';
      panel.style.left = '0px';
      panel.style.top = '0px';
      panel.style.height = 'auto';

      document.body.appendChild(backdrop);
      document.body.appendChild(spotlight);
      document.body.appendChild(panel);

      const menuW = Math.max(panel.offsetWidth, 200);
      const menuH = panel.scrollHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const safeMargin = 14;
      const gap = 12;

      const maxSpotHeight = Math.max(120, vh - menuH - safeMargin * 2 - gap);
      const maxSpotWidth = vw - safeMargin * 2;
      let targetScale = 1.03;
      if (rect.height * targetScale > maxSpotHeight) {
        targetScale = Math.max(0.55, maxSpotHeight / rect.height);
      }
      if (rect.width * targetScale > maxSpotWidth) {
        targetScale = Math.min(targetScale, Math.max(0.55, maxSpotWidth / rect.width));
      }

      const scaledW = rect.width * targetScale;
      const scaledH = rect.height * targetScale;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const spaceBelow = vh - (centerY + scaledH / 2) - safeMargin;
      const spaceAbove = (centerY - scaledH / 2) - safeMargin;
      const preferBelow = spaceBelow >= menuH + gap || spaceBelow >= spaceAbove;
      const expandDir = preferBelow ? 'down' : 'up';

      let targetCenterY = centerY;
      if (preferBelow) {
        const minCenterY = safeMargin + scaledH / 2;
        const maxCenterY = vh - safeMargin - menuH - gap - scaledH / 2;
        targetCenterY = maxCenterY >= minCenterY
          ? Math.min(Math.max(centerY, minCenterY), maxCenterY)
          : (vh - menuH - gap) / 2;
      } else {
        const minCenterY = safeMargin + menuH + gap + scaledH / 2;
        const maxCenterY = vh - safeMargin - scaledH / 2;
        targetCenterY = maxCenterY >= minCenterY
          ? Math.min(Math.max(centerY, minCenterY), maxCenterY)
          : (vh + menuH + gap) / 2;
      }

      const minCenterX = safeMargin + scaledW / 2;
      const maxCenterX = vw - safeMargin - scaledW / 2;
      const targetCenterX = maxCenterX >= minCenterX
        ? Math.min(Math.max(centerX, minCenterX), maxCenterX)
        : vw / 2;

      const shiftX = targetCenterX - centerX;
      const shiftY = targetCenterY - centerY;

      const spotFinalLeft = targetCenterX - scaledW / 2;
      const spotFinalTop = targetCenterY - scaledH / 2;
      const spotFinalBottom = targetCenterY + scaledH / 2;

      let menuTop = preferBelow ? spotFinalBottom + gap : spotFinalTop - menuH - gap;
      menuTop = Math.min(Math.max(safeMargin, menuTop), vh - menuH - safeMargin);

      const rawPointerX = Number.isFinite(options.anchorX) ? options.anchorX + shiftX : targetCenterX;
      const clampedAnchorX = Math.min(Math.max(rawPointerX, spotFinalLeft), spotFinalLeft + scaledW);
      const minMenuLeft = Math.max(safeMargin, spotFinalLeft);
      const maxMenuLeft = Math.min(vw - menuW - safeMargin, spotFinalLeft + scaledW - menuW);
      const menuLeft = maxMenuLeft >= minMenuLeft
        ? Math.min(Math.max(minMenuLeft, clampedAnchorX - menuW / 2), maxMenuLeft)
        : Math.min(Math.max(safeMargin, targetCenterX - menuW / 2), vw - menuW - safeMargin);

      const originX = Math.min(Math.max(16, clampedAnchorX - menuLeft), menuW - 16);
      panel.style.left = `${menuLeft}px`;
      panel.style.top = `${menuTop}px`;
      panel.style.visibility = '';

      const prevVisibility = element.style.visibility;
      element.style.visibility = 'hidden';

      this.objState = {
        element,
        prevVisibility,
        backdrop,
        spotlight,
        panel,
        openAnimCtrl: null,
        closeAnimCtrl: null,
        closeTimer: null,
        isClosing: false
      };

      window.dispatchEvent(new CustomEvent('satin-object-menu-open', {
        detail: { element, targetInfo }
      }));

      GlobalMenu.preventScrollThrough(panel);
      backdrop.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closeObjectMenu(false);
      });

      const maxAllowedHeight = Math.max(120, vh - safeMargin * 2);
      void spotlight.offsetWidth;
      requestAnimationFrame(() => {
        backdrop.classList.add('show');
        spotlight.classList.add('show');
        spotlight.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) scale(${targetScale.toFixed(4)})`;
        panel.classList.add('show');
        this.objState.openAnimCtrl = GlobalMenu.animateOpen(panel, {
          rawHeight: menuH,
          maxAllowedHeight,
          direction: expandDir,
          originX
        });
      });
    }

    closeObjectMenu(immediate = false) {
      if (!this.objState) return;
      const st = this.objState;
      if (st.isClosing && !immediate) return;
      st.isClosing = true;

      if (st.openAnimCtrl) { st.openAnimCtrl.cancel(); st.openAnimCtrl = null; }
      if (st.closeAnimCtrl) { st.closeAnimCtrl.cancel(); st.closeAnimCtrl = null; }
      if (st.closeTimer) { clearTimeout(st.closeTimer); st.closeTimer = null; }

      const cleanup = () => {
        if (st.element && st.element.isConnected) {
          st.element.style.visibility = st.prevVisibility || '';
        }
        st.backdrop.remove();
        st.spotlight.remove();
        st.panel.remove();
        if (this.objState === st) {
          this.objState = null;
          this._unlockObjScroll();
          window.dispatchEvent(new CustomEvent('satin-object-menu-close', {
            detail: { element: st.element }
          }));
        }
      };

      if (immediate) {
        GlobalMenu.cancelAnimations(st.panel);
        cleanup();
        return;
      }

      st.backdrop.classList.remove('show');
      st.spotlight.classList.remove('show');
      st.spotlight.style.transform = 'translate3d(0, 0, 0) scale(1)';
      st.panel.classList.remove('show');
      st.panel.classList.add('is-closing');

      st.closeAnimCtrl = GlobalMenu.animateClose(st.panel, {
        onFinish: () => {
          if (!this.objState || this.objState !== st) return;
          st.closeTimer = setTimeout(cleanup, 80);
        }
      });
      st.closeTimer = setTimeout(cleanup, 280);
    }
  }

  if (!customElements.get('global-menu')) {
    customElements.define('global-menu', GlobalMenu);
  }

  const menuInstance = GlobalMenu.ensureInstance();

  // 对外统一导出 & 兼容别名
  window.GlobalMenu = menuInstance;
  window.SatinMenu = GlobalMenu;
  window.initCustomSelect = (wrapper, storageKey, callback, initialValue = null) => {
    GlobalMenu.ensureInstance().initSelect(wrapper, storageKey, callback, initialValue);
  };
  window.closeActiveCustomSelect = (immediate = false) => {
    return GlobalMenu.ensureInstance().closeActiveSelect(immediate);
  };
  window.ObjectContextMenu = {
    tryHandleContextMenu: (e) => GlobalMenu.ensureInstance().tryHandleObjectContextMenu(e),
    close: (immediate = false) => GlobalMenu.ensureInstance().closeObjectMenu(immediate)
  };
})();
