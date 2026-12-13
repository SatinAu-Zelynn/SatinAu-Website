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
  if (window.ObjectContextMenu) return;

  const ICONS = {
    open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    window: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>',
    multitask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    newTab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
  };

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

  function copyText(text, label = '已复制') {
    if (!text) return;
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(fallback);
    } else {
      fallback();
    }
    notify(`📋 ${label}: ${text.length > 42 ? text.slice(0, 42) + '…' : text}`);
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

  class ObjectContextMenuController {
    constructor() {
      this.state = null;
      this.longPressTimer = null;
      this.pressingFeedbackTimer = null;
      this.pressingElement = null;
      this.touchStartX = 0;
      this.touchStartY = 0;
      this.suppressClickUntil = 0;
      this.ignoreContextMenuUntil = 0;
      this.openedByCurrentTouch = false;
      this.didLockScroll = false;
      this.prevHtmlOverflow = '';
      this.prevHtmlOverscroll = '';
      this.prevBodyPaddingRight = '';
      this.didSetScrollbarCompensate = false;
      this.isMounted = false;
    }

    init() {
      if (this.isMounted) return;
      this.isMounted = true;

      window.addEventListener('contextmenu', this._onContextMenu.bind(this), true);
      document.addEventListener('touchstart', this._onTouchStart.bind(this), { passive: true, capture: true });
      document.addEventListener('touchmove', this._onTouchMove.bind(this), { passive: true, capture: true });
      document.addEventListener('touchend', this._onTouchEnd.bind(this), { passive: true, capture: true });
      document.addEventListener('touchcancel', this._onTouchCancel.bind(this), { passive: true, capture: true });
      document.addEventListener('click', this._onDocumentClickCapture.bind(this), true);
      document.addEventListener('keydown', this._onKeyDown.bind(this), true);
      window.addEventListener('resize', () => {
        if (this.state) this.close(true);
      });
    }

    isDisabledTarget(rawTarget) {
      if (!rawTarget || !(rawTarget instanceof Element)) return false;
      return Boolean(rawTarget.closest('body#index-page .intro-screen header img, body#index-page .intro-screen header svg, .hero-logo, .logo-light, .logo-dark'));
    }

    resolveTarget(rawTarget) {
      if (!rawTarget || !(rawTarget instanceof Element)) return null;
      if (this.isDisabledTarget(rawTarget)) return null;

      // 忽略对象菜单自身或现有桌面右键菜单
      if (
        rawTarget.closest('.object-menu-panel, .object-menu-backdrop, .object-menu-spotlight') ||
        rawTarget.closest('custom-right-click-menu')
      ) {
        return null;
      }

      // 通知中心不跟随导航栏触发更多菜单
      if (rawTarget.closest('.notify-menu-container, .notify-dropdown')) {
        return null;
      }

      // 1. 导航栏任意区域
      const navEl = rawTarget.closest('.bottom-nav');
      if (navEl) {
        return { type: 'navbar', element: navEl };
      }

      // 弹窗内或全屏看图时不干扰原有交互
      if (document.body && document.body.classList.contains('viewer-open')) {
        return null;
      }
      if (rawTarget.closest('.modal')) {
        return null;
      }

      // 2. 画廊图片项
      const galleryItem = rawTarget.closest('.gallery-item');
      if (galleryItem) {
        const imgEl = galleryItem.querySelector('img');
        if (imgEl) {
          return { type: 'image', element: galleryItem, imgEl };
        }
      }

      // 3. 普通大图（排除卡片小图标与头像）
      const imgEl = rawTarget.closest('img');
      if (
        imgEl &&
        !imgEl.closest('.contact-card .icon, .nav-user-avatar-small, .moment-avatar')
      ) {
        const rect = imgEl.getBoundingClientRect();
        if (rect.width >= 48 && rect.height >= 48) {
          return { type: 'image', element: imgEl, imgEl };
        }
      }

      // 4. 博客列表卡片
      const blogCard = rawTarget.closest('#blogList .contact-card');
      if (blogCard) {
        return { type: 'blog-card', element: blogCard };
      }

      // 5. 通用联系/内容卡片（排除骨架屏、空态、提示卡片）
      const contactCard = rawTarget.closest('.contact-card');
      if (
        contactCard &&
        !contactCard.classList.contains('activity-skeleton-card') &&
        !contactCard.classList.contains('activity-empty-card') &&
        !contactCard.classList.contains('activity-prompt-card')
      ) {
        return { type: 'card', subtype: 'contact', element: contactCard };
      }

      // 6. 动态 / QQ空间说说卡片
      const momentCard = rawTarget.closest('.moment-card, .qzone-card');
      if (momentCard) {
        return { type: 'card', subtype: 'moment', element: momentCard };
      }

      return null;
    }

    openNavbarMoreMenu() {
      const isMobileViewport = window.matchMedia('(max-width: 767px)').matches;
      if (isMobileViewport) {
        if (typeof window.openMobileMoreMenu === 'function') {
          window.openMobileMoreMenu();
        }
      } else {
        if (typeof window.openMoreMenu === 'function') {
          window.openMoreMenu();
        } else if (typeof window.toggleMoreMenu === 'function') {
          window.toggleMoreMenu();
        }
      }
    }

    isCustomMenuEnabled() {
      if (isMobileDevice()) return true;
      if (typeof window.getCustomMenuSetting === 'function') {
        return window.getCustomMenuSetting();
      }
      const setting = localStorage.getItem('setting_custom_context_menu_enabled');
      return setting === null ? true : setting === 'true';
    }

    tryHandleContextMenu(e) {
      if (!e || e.__objectMenuHandled) return Boolean(e && e.__objectMenuHandled);

      if (this.state) {
        e.preventDefault();
        e.stopPropagation();
        e.__objectMenuHandled = true;
        if (Date.now() >= this.ignoreContextMenuUntil) {
          this.close(false);
        }
        return true;
      }

      // 首页头图禁用任何右键操作（含默认菜单与桌面自定义右键菜单）
      if (this.isDisabledTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        e.__objectMenuHandled = true;
        const crcm = document.querySelector('custom-right-click-menu');
        if (crcm && typeof crcm.hideMenu === 'function') {
          crcm.hideMenu();
        }
        return true;
      }

      if (!isMobileDevice() && !this.isCustomMenuEnabled()) {
        return false;
      }

      const targetInfo = this.resolveTarget(e.target);
      if (!targetInfo) return false;

      e.preventDefault();
      e.stopPropagation();
      e.__objectMenuHandled = true;

      // 关闭可能打开的桌面右键菜单
      const crcm = document.querySelector('custom-right-click-menu');
      if (crcm && typeof crcm.hideMenu === 'function') {
        crcm.hideMenu();
      }

      if (targetInfo.type === 'navbar') {
        this.openNavbarMoreMenu();
        return true;
      }

      this.openForTarget(targetInfo, { anchorX: e.clientX });
      return true;
    }

    _onContextMenu(e) {
      if (e.__objectMenuHandled) return;
      this.tryHandleContextMenu(e);
    }

    _onTouchStart(e) {
      if (!e.touches || e.touches.length !== 1) {
        this._clearLongPress();
        return;
      }
      if (this.state) return;
      if (this.isDisabledTarget(e.target)) return;

      const targetInfo = this.resolveTarget(e.target);
      if (!targetInfo) return;

      // 移动端导航栏展开状态下不触发长按
      if (targetInfo.type === 'navbar' && targetInfo.element.classList.contains('menu-open')) {
        return;
      }

      this._clearLongPress();
      const touch = e.touches[0];
      this.touchStartX = touch.clientX;
      this.touchStartY = touch.clientY;
      this.pressingElement = targetInfo.element;

      if (targetInfo.type !== 'navbar') {
        this.pressingFeedbackTimer = setTimeout(() => {
          if (this.pressingElement && this.pressingElement.isConnected) {
            this.pressingElement.classList.add('obj-menu-pressing');
          }
        }, 180);
      }

      this.longPressTimer = setTimeout(() => {
        this._clearPressingClass();
        this.longPressTimer = null;
        this.suppressClickUntil = Date.now() + 500;
        this.openedByCurrentTouch = true;
        this.ignoreContextMenuUntil = Date.now() + 800;
        if (navigator.vibrate) {
          try { navigator.vibrate(16); } catch (err) {}
        }

        if (targetInfo.type === 'navbar') {
          this.openNavbarMoreMenu();
        } else {
          this.openForTarget(targetInfo, { anchorX: this.touchStartX });
        }
      }, 440);
    }

    _onTouchMove(e) {
      if (!this.longPressTimer || !e.touches || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - this.touchStartX);
      const dy = Math.abs(touch.clientY - this.touchStartY);
      if (dx > 8 || dy > 8) {
        this._clearLongPress();
      }
    }

    _onTouchEnd() {
      this._clearLongPress();
      if (this.openedByCurrentTouch) {
        this.ignoreContextMenuUntil = Math.max(this.ignoreContextMenuUntil, Date.now() + 350);
        this.openedByCurrentTouch = false;
      }
    }

    _onTouchCancel() {
      this._clearLongPress();
      if (this.openedByCurrentTouch) {
        this.ignoreContextMenuUntil = Math.max(this.ignoreContextMenuUntil, Date.now() + 350);
        this.openedByCurrentTouch = false;
      }
    }

    _onDocumentClickCapture(e) {
      if (Date.now() < this.suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    _onKeyDown(e) {
      if (e.key === 'Escape' && this.state) {
        e.preventDefault();
        e.stopPropagation();
        this.close(false);
      }
    }

    _clearPressingClass() {
      if (this.pressingFeedbackTimer) {
        clearTimeout(this.pressingFeedbackTimer);
        this.pressingFeedbackTimer = null;
      }
      if (this.pressingElement) {
        this.pressingElement.classList.remove('obj-menu-pressing');
        this.pressingElement = null;
      }
    }

    _clearLongPress() {
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer);
        this.longPressTimer = null;
      }
      this._clearPressingClass();
    }

    buildSchema(targetInfo) {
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
            {
              label: '打开文章',
              icon: ICONS.open,
              immediateClose: true,
              action: () => element.click()
            },
            {
              label: '小窗打开',
              icon: ICONS.window,
              immediateClose: true,
              action: () => {
                const modal = ensureGlobalModal();
                if (typeof modal.openBlog === 'function') {
                  modal.with(element).openBlog(post);
                }
              }
            },
            {
              label: '后台多任务打开',
              icon: ICONS.multitask,
              action: () => {
                const modal = ensureGlobalModal();
                if (typeof modal.minimizeBlog === 'function') {
                  const res = modal.minimizeBlog(post);
                  if (res && !res.evictedOnStart && !res.mergedIntoGroup) {
                    notify('已加入后台多任务');
                  }
                }
              }
            },
            { divider: true },
            {
              label: '在新标签页打开',
              icon: ICONS.newTab,
              action: () => window.open(postUrl, '_blank', 'noopener,noreferrer')
            },
            {
              label: '复制文章链接',
              icon: ICONS.link,
              action: () => copyText(postUrl, '已复制文章链接')
            }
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
            icon: ICONS.image,
            immediateClose: true,
            action: () => {
              // 触发页面原图点击（Viewer.js 等）
              const clickTarget = imgEl.closest('.gallery-item, .moment-img-wrapper, .md-body, .activity-qzone-images')
                ? imgEl
                : element;
              clickTarget.click();
            }
          },
          {
            label: '后台多任务暂存',
            icon: ICONS.multitask,
            action: () => {
              const modal = ensureGlobalModal();
              if (typeof modal.minimizeImage === 'function') {
                const res = modal.minimizeImage({
                  src,
                  title: altTitle,
                  alt: altTitle,
                  link,
                  width: imgEl.naturalWidth || 0,
                  height: imgEl.naturalHeight || 0
                });
                if (res && !res.evictedOnStart) {
                  notify('已暂存到后台图片组');
                }
              }
            }
          },
          { divider: true },
          {
            label: '在新标签页打开',
            icon: ICONS.newTab,
            action: () => openImageInNewTab(src)
          },
          {
            label: '下载图片',
            icon: ICONS.download,
            action: () => downloadImage(src, imgEl)
          }
        ];

        if (isCopyableUrl) {
          items.push({
            label: '复制图片地址',
            icon: ICONS.copy,
            action: () => copyText(src, '已复制图片地址')
          });
        }

        if (link) {
          items.push({
            label: '查看来源链接',
            icon: ICONS.link,
            action: () => window.open(link, '_blank', 'noopener,noreferrer')
          });
        }

        return {
          header: truncateText(altTitle, 20) || '图片操作',
          items
        };
      }

      // 通用卡片
      if (subtype === 'moment') {
        const textEl = element.querySelector('.moment-content, .activity-qzone-text');
        const momentText = textEl ? textEl.innerText.trim() : '';
        const firstImg = element.querySelector('.moment-gallery img, .activity-qzone-images img');

        const items = [];
        if (momentText) {
          items.push({
            label: '复制动态文案',
            icon: ICONS.copy,
            action: () => copyText(momentText, '已复制文案')
          });
        }
        if (firstImg) {
          items.push({
            label: '预览配图',
            icon: ICONS.image,
            immediateClose: true,
            action: () => firstImg.click()
          });
        }
        items.push({
          label: '复制页面链接',
          icon: ICONS.link,
          action: () => copyText(window.location.href, '已复制链接')
        });

        return {
          header: '动态卡片',
          items
        };
      }

      // 泽凌设定总览卡片：支持小窗打开与后台多任务打开
      const onclickAttr = element.getAttribute('onclick') || '';
      if (onclickAttr.includes('openZelynnOverview')) {
        const overviewUrl = typeof window.getZelynnOverviewUrl === 'function' ? window.getZelynnOverviewUrl() : null;
        const items = [
          {
            label: '小窗打开',
            icon: ICONS.window,
            immediateClose: true,
            action: () => {
              if (typeof window.openZelynnOverview === 'function') {
                window.openZelynnOverview({ trigger: element });
              } else {
                element.click();
              }
            }
          },
          {
            label: '后台多任务打开',
            icon: ICONS.multitask,
            action: () => {
              if (typeof window.openZelynnOverview === 'function') {
                const res = window.openZelynnOverview({ minimized: true });
                if (res && !res.evictedOnStart && !res.mergedIntoGroup) {
                  notify('已加入后台多任务');
                }
              }
            }
          }
        ];
        if (overviewUrl) {
          items.push(
            { divider: true },
            {
              label: '在新标签页打开',
              icon: ICONS.newTab,
              action: () => window.open(overviewUrl, '_blank', 'noopener,noreferrer')
            },
            {
              label: '复制文档链接',
              icon: ICONS.link,
              action: () => copyText(overviewUrl, '已复制链接')
            }
          );
        }
        return {
          header: '设定总览',
          items
        };
      }

      // .contact-card 分类：站内页面 / 外链 / 功能卡片
      const info = extractCardInfo(element);
      if (info.url && info.isInternal) {
        return {
          header: truncateText(info.title, 20),
          items: [
            {
              label: '打开页面',
              icon: ICONS.open,
              immediateClose: true,
              action: () => element.click()
            },
            { divider: true },
            {
              label: '在新标签页打开',
              icon: ICONS.newTab,
              action: () => window.open(info.url, '_blank', 'noopener,noreferrer')
            },
            {
              label: '复制链接地址',
              icon: ICONS.link,
              action: () => copyText(info.url, '已复制链接')
            }
          ]
        };
      }

      if (info.url) {
        return {
          header: truncateText(info.title, 20),
          items: [
            {
              label: '打开链接',
              icon: ICONS.open,
              immediateClose: true,
              action: () => element.click()
            },
            {
              label: '在新标签页直接打开',
              icon: ICONS.newTab,
              action: () => window.open(info.url, '_blank', 'noopener,noreferrer')
            },
            { divider: true },
            {
              label: '复制链接地址',
              icon: ICONS.link,
              action: () => copyText(info.url, '已复制链接')
            },
            {
              label: '复制卡片信息',
              icon: ICONS.copy,
              action: () => copyText(info.displayText, '已复制信息')
            }
          ]
        };
      }

      return {
        header: truncateText(info.title, 20),
        items: [
          {
            label: '打开 / 查看',
            icon: ICONS.open,
            immediateClose: true,
            action: () => element.click()
          },
          {
            label: '复制卡片信息',
            icon: ICONS.copy,
            action: () => copyText(info.displayText, '已复制信息')
          }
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
        if (cs.background && cs.background !== 'none') {
          clone.style.background = cs.background;
        } else if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') {
          clone.style.backgroundColor = cs.backgroundColor;
        }
        if (cs.border) clone.style.border = cs.border;
        if (cs.borderRadius) clone.style.borderRadius = cs.borderRadius;
        if (cs.color) clone.style.color = cs.color;

        // 同步受祖先选择器影响的内部节点样式（如移动端扩列卡片隐藏 .text、.icon 无底色与 32px 图标、泽凌画廊缩略图）
        const origNodes = element.querySelectorAll('*');
        const cloneNodes = clone.querySelectorAll('*');
        const nodeCount = Math.min(origNodes.length, cloneNodes.length);
        for (let i = 0; i < nodeCount; i++) {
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

    _buildMenuPanel(schema) {
      const panel = document.createElement('div');
      panel.className = 'object-menu-panel';
      panel.setAttribute('role', 'menu');

      if (schema.header) {
        const header = document.createElement('div');
        header.className = 'object-menu-header';
        header.textContent = schema.header;
        panel.appendChild(header);
      }

      schema.items.forEach((item) => {
        if (item.divider) {
          const divider = document.createElement('div');
          divider.className = 'object-menu-divider';
          panel.appendChild(divider);
          return;
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'object-menu-item';
        btn.setAttribute('role', 'menuitem');
        btn.innerHTML = `
          <span class="object-menu-icon">${item.icon || ''}</span>
          <span class="object-menu-label"></span>
        `;
        btn.querySelector('.object-menu-label').textContent = item.label;

        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (item.immediateClose) {
            this.close(true);
            if (typeof item.action === 'function') item.action();
          } else {
            this.close(false);
            if (typeof item.action === 'function') item.action();
          }
        });

        panel.appendChild(btn);
      });

      return panel;
    }

    _lockScroll() {
      if (this.didLockScroll) return;
      if (document.documentElement.style.overflow !== 'hidden') {
        const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
        this.prevHtmlOverflow = document.documentElement.style.overflow;
        this.prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
        this.prevBodyPaddingRight = document.body.style.paddingRight;
        this.didSetScrollbarCompensate = false;

        if (scrollbarWidth > 0) {
          document.body.style.paddingRight = `${scrollbarWidth}px`;
          document.documentElement.style.setProperty('--scrollbar-compensate', `${scrollbarWidth}px`);
          this.didSetScrollbarCompensate = true;
        }

        document.documentElement.style.overflow = 'hidden';
        document.documentElement.style.overscrollBehavior = 'none';
        this.didLockScroll = true;
      }
    }

    _unlockScroll() {
      if (!this.didLockScroll) return;
      const modalEl = document.querySelector('global-modal');
      const hasOpenModal = modalEl && Array.isArray(modalEl.layers) && modalEl.layers.some((l) => !l.isClosing);
      const isViewerOpen = document.body && document.body.classList.contains('viewer-open');
      if (!hasOpenModal && !isViewerOpen) {
        document.documentElement.style.overflow = this.prevHtmlOverflow || '';
        document.documentElement.style.overscrollBehavior = this.prevHtmlOverscroll || '';
        if (this.didSetScrollbarCompensate) {
          document.body.style.paddingRight = this.prevBodyPaddingRight || '';
          document.documentElement.style.removeProperty('--scrollbar-compensate');
        }
      }
      this.didSetScrollbarCompensate = false;
      this.didLockScroll = false;
    }

    openForTarget(targetInfo, options = {}) {
      if (this.state) {
        this.close(true);
      }

      const { element } = targetInfo;
      if (!element || !element.isConnected) return;

      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const schema = this.buildSchema(targetInfo);
      if (!schema || !schema.items || schema.items.length === 0) return;

      this._lockScroll();

      const backdrop = document.createElement('div');
      backdrop.className = 'object-menu-backdrop';

      const spotlight = this._createSpotlightClone(element, rect, targetInfo);
      const panel = this._buildMenuPanel(schema);

      // 离屏测量菜单尺寸
      panel.style.visibility = 'hidden';
      panel.style.left = '0px';
      panel.style.top = '0px';

      document.body.appendChild(backdrop);
      document.body.appendChild(spotlight);
      document.body.appendChild(panel);

      const menuW = Math.max(panel.offsetWidth, 200);
      const menuH = panel.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const safeMargin = 14;
      const gap = 12;

      // 计算高亮对象在安全可视区内的目标位置与缩放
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

      // 计算期望菜单位置（优先对象下方，不够则上方）
      const spaceBelow = vh - (centerY + scaledH / 2) - safeMargin;
      const spaceAbove = (centerY - scaledH / 2) - safeMargin;
      const preferBelow = spaceBelow >= menuH + gap || spaceBelow >= spaceAbove;

      let targetCenterY = centerY;
      if (preferBelow) {
        const minCenterY = safeMargin + scaledH / 2;
        const maxCenterY = vh - safeMargin - menuH - gap - scaledH / 2;
        if (maxCenterY >= minCenterY) {
          targetCenterY = Math.min(Math.max(centerY, minCenterY), maxCenterY);
        } else {
          targetCenterY = (vh - menuH - gap) / 2;
        }
      } else {
        const minCenterY = safeMargin + menuH + gap + scaledH / 2;
        const maxCenterY = vh - safeMargin - scaledH / 2;
        if (maxCenterY >= minCenterY) {
          targetCenterY = Math.min(Math.max(centerY, minCenterY), maxCenterY);
        } else {
          targetCenterY = (vh + menuH + gap) / 2;
        }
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
      let menuLeft;
      if (maxMenuLeft >= minMenuLeft) {
        menuLeft = Math.min(Math.max(minMenuLeft, clampedAnchorX - menuW / 2), maxMenuLeft);
      } else {
        menuLeft = Math.min(Math.max(safeMargin, targetCenterX - menuW / 2), vw - menuW - safeMargin);
      }

      const originX = Math.min(Math.max(16, clampedAnchorX - menuLeft), menuW - 16);
      const originY = preferBelow ? '0px' : `${menuH}px`;
      panel.style.left = `${menuLeft}px`;
      panel.style.top = `${menuTop}px`;
      panel.style.transformOrigin = `${originX}px ${originY}`;
      panel.style.visibility = '';

      // 隐藏原元素并执行入场动画
      const prevVisibility = element.style.visibility;
      element.style.visibility = 'hidden';

      this.state = {
        element,
        prevVisibility,
        backdrop,
        spotlight,
        panel,
        closeTimer: null,
        isClosing: false
      };

      backdrop.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.close(false);
      });

      void spotlight.offsetWidth;
      requestAnimationFrame(() => {
        backdrop.classList.add('show');
        spotlight.classList.add('show');
        spotlight.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) scale(${targetScale.toFixed(4)})`;
        panel.classList.add('show');
      });
    }

    close(immediate = false) {
      if (!this.state) return;
      const st = this.state;
      if (st.isClosing && !immediate) return;
      st.isClosing = true;

      if (st.closeTimer) {
        clearTimeout(st.closeTimer);
        st.closeTimer = null;
      }

      const cleanup = () => {
        if (st.element && st.element.isConnected) {
          st.element.style.visibility = st.prevVisibility || '';
        }
        st.backdrop.remove();
        st.spotlight.remove();
        st.panel.remove();
        if (this.state === st) {
          this.state = null;
          this._unlockScroll();
        }
      };

      if (immediate) {
        cleanup();
        return;
      }

      st.backdrop.classList.remove('show');
      st.spotlight.classList.remove('show');
      st.spotlight.style.transform = 'translate3d(0, 0, 0) scale(1)';
      st.panel.classList.remove('show');

      st.closeTimer = setTimeout(cleanup, 260);
    }
  }

  const controller = new ObjectContextMenuController();
  window.ObjectContextMenu = controller;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => controller.init(), { once: true });
  } else {
    controller.init();
  }
})();
