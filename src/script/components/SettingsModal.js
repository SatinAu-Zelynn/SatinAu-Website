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

window.mountSettingsToModal = function(modalInstance, anchorId = null) {
  modalInstance.modal.classList.add('settings-modal');

  // 渲染设置窗口结构（头部固定 + 内部可滚动）
  modalInstance.content.innerHTML = `
    <div class="settings-modal-header">
      <div class="settings-modal-title">
        <span>网站设置</span>
        <span class="settings-build-info-trigger" tabindex="0" aria-label="构建信息">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
          <span class="tooltip tooltip-bottom settings-build-tooltip" id="settingsBuildTooltip"></span>
        </span>
      </div>
      <div class="settings-modal-actions" id="modalSettingsActions">
        <button class="reset-btn settings-primary-action-btn" id="modalSettingsResetBtn" type="button" aria-label="恢复默认">
          <span class="primary-action-icon-slot" aria-hidden="true">
            <svg class="icon-reset" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            <svg class="icon-save" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
          </span>
          <span class="primary-action-label-wrap">
            <span class="label-width-driver" aria-hidden="true">
              <span class="driver-reset"><span>恢复默认</span></span>
              <span class="driver-save"><span>保存并刷新</span></span>
            </span>
            <span class="face-reset">恢复默认</span>
            <span class="face-save" aria-hidden="true">保存并刷新</span>
          </span>
        </button>
        <button class="settings-modal-close" id="modalSettingsCloseBtn" type="button" title="关闭" aria-label="关闭">
          <svg class="close-morph-icon" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          <span class="close-morph-text"><span>舍弃</span></span>
        </button>
      </div>
    </div>

    <div class="settings-modal-body">
      <section id="ui-settings">
        <h2 class="setting-group-title">外观样式</h2>
        <p class="setting-group-desc">调整网站的视觉效果</p>

        <div class="setting-item">
          <label>
            字体风格
            <span class="tooltip">无衬线体为 MiSans + Google Sans ，衬线体为 Noto Serif</span>
          </label>
          
          <div class="custom-select-wrapper" id="fontSelectComponent">
            <div class="custom-select-trigger" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false">
              <span class="selected-value">无衬线 (推荐)</span>
              <div class="arrow" aria-hidden="true">
                <svg class="select-chevron-icon" viewBox="0 0 12 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 6L6 3L9 6"></path>
                  <path d="M3 10L6 13L9 10"></path>
                </svg>
              </div>
            </div>
            
            <div class="custom-options" role="listbox">
              <div class="custom-option selected" data-value="sans" role="option" aria-selected="true" style="font-family: var(--font-sans);">无衬线 (推荐)</div>
              <div class="custom-option" data-value="serif" role="option" aria-selected="false" style="font-family: var(--font-serif);">衬线体</div>
              <div class="custom-option" data-value="system" role="option" aria-selected="false" style="font-family: var(--font-system);">系统字体</div>
            </div>
          </div>
        </div>

        <div class="setting-item">
          <label>
            颜色模式
            <span class="tooltip">切换明亮、深色或跟随系统设定</span>
          </label>
          
          <div class="segmented-control" id="themeModeControl">
            <button data-value="light">明亮</button>
            <button data-value="system">系统</button>
            <button data-value="dark">深色</button>
          </div>
        </div>

        <!-- 主题色设置项 -->
        <div class="setting-item">
          <label>
            主题色
            <span class="tooltip">自定义网站的主色调</span>
          </label>
          
          <div id="themeColorSelector" class="theme-selector-wrapper"></div>
        </div>

        <div class="setting-item" id="hdr-setting-anchor">
          <label for="hdrModeToggle">
            HDR 图片模式
            <span class="tooltip">
              开启后泽凌页面部分图片将加载 AVIF 高动态范围图片<br>
              若显示异常或黑屏，请关闭此项
            </span>
          </label>
          <div class="toggle-switch">
            <input type="checkbox" id="hdrModeToggle">
            <label for="hdrModeToggle" class="switch-slider"></label>
          </div>
        </div>

        <!-- 虚拟形象 (Live2D) 设置组 -->
        <div class="setting-item-group" id="live2d-setting-anchor">
          <div class="setting-item" id="live2d-main-setting">
            <label for="live2dToggle">
              虚拟形象 (Live2D)
              <span class="tooltip">在屏幕边缘显示小雪狐泽凌</span>
            </label>
            <div class="toggle-switch">
              <input type="checkbox" id="live2dToggle" onchange="toggleLive2D()">
              <label for="live2dToggle" class="switch-slider"></label>
            </div>
          </div>

          <div class="live2d-sub-settings" id="live2dSubSettings">
            <div class="sub-settings-inner">
              <div class="setting-item live2d-sub-setting" id="live2d-pos-setting">
                <label>
                  虚拟形象位置
                  <span class="tooltip">设置小雪狐在屏幕中的停靠位置</span>
                </label>
                <div class="segmented-control" id="live2dPosControl">
                  <button data-value="left">左下</button>
                  <button data-value="right">右下</button>
                </div>
              </div>

              <div class="setting-item live2d-sub-setting" id="live2d-size-setting">
                <label>
                  虚拟形象大小
                  <span class="tooltip">调整虚拟形象的显示尺寸</span>
                </label>
                <div class="segmented-control" id="live2dSizeControl">
                  <button data-value="small">小</button>
                  <button data-value="medium">中</button>
                  <button data-value="large">大</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 兼容性设置组 -->
        <div class="setting-item-group" id="compatibility-setting-anchor">
          <div class="setting-item" id="compatibility-main-setting">
            <label>
              兼容性
              <span class="tooltip" id="compatibilityModeTooltip">完整模式体验最佳；性能模式削减动效或降级特性；兼容模式支持极老浏览器</span>
            </label>
            <div class="segmented-control" id="compatibilityModeControl">
              <button type="button" data-value="full">完整</button>
              <button type="button" data-value="performance">性能</button>
              <button type="button" data-value="compat">兼容</button>
            </div>
          </div>

          <div class="live2d-sub-settings" id="perfTierSubSettings">
            <div class="sub-settings-inner">
              <div class="setting-item live2d-sub-setting" id="perf-tier-setting">
                <label>
                  性能档位
                  <span class="tooltip" id="perfTierTooltip">视觉档仅削减模糊与动效；效率档对旧版内核进行 Web 特性降级</span>
                </label>
                <div class="segmented-control" id="perfTierControl">
                  <button type="button" data-value="visual">视觉</button>
                  <button type="button" data-value="efficiency">效率</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="function-settings">
        <h2 class="setting-group-title">功能开关</h2>
        <p class="setting-group-desc">控制网站的一些额外功能和交互</p>

        <div class="setting-item" id="multitask-setting-anchor">
          <label for="multitaskToggle">
            多任务管理
            <span class="tooltip">开启后，可在导航栏多任务中心管理最小化的网页弹窗</span>
          </label>
          <div class="toggle-switch">
            <input type="checkbox" id="multitaskToggle" onchange="toggleMultitask()">
            <label for="multitaskToggle" class="switch-slider"></label>
          </div>
        </div>

        <div class="setting-item">
          <label for="autoHideNavToggle">
            自动隐藏导航栏
            <span class="tooltip">向下滚动时隐藏导航栏，向上滚动时显示</span>
          </label>
          <div class="toggle-switch">
            <input type="checkbox" id="autoHideNavToggle" onchange="toggleAutoHideNav()">
            <label for="autoHideNavToggle" class="switch-slider"></label>
          </div>
        </div>

        <div class="setting-item desktop-only-setting">
          <label for="customRightClickMenuToggle">
            替换默认右键菜单
            <span class="tooltip">启用后，将使用自带右键菜单替换浏览器默认菜单</span>
          </label>
          <div class="toggle-switch">
            <input type="checkbox" id="customRightClickMenuToggle" onchange="toggleCustomRightClickMenu()">
            <label for="customRightClickMenuToggle" class="switch-slider"></label>
          </div>
        </div>

        <div class="setting-item">
          <label for="nativeNotificationToggle">
            系统原生通知
            <span class="tooltip">开启后使用系统推送，关闭时使用网站自带悬浮通知</span>
          </label>
          
          <div style="display: flex; align-items: center; gap: 12px;">
            <button class="more-btn" 
                    onclick="window.pushNotification('来自 缎金SatinAu 的问候', { body: '这是一条测试通知，无论是原生还是应用内样式都能正常显示。', requireInteraction: false });" 
                    style="width:auto; height:auto; padding: 6px 12px; border-radius: 6px; font-size: 13px; font-weight:600; text-decoration:none; background:rgba(128,128,128,0.2); margin:0;">
              测试
            </button>
            
            <div class="toggle-switch">
              <input type="checkbox" id="nativeNotificationToggle" onchange="toggleNativeNotifications()">
              <label for="nativeNotificationToggle" class="switch-slider"></label>
            </div>
          </div>
        </div>


        <div class="setting-item" id="route-switching">
          <label>
            静态资源线路
            <span class="tooltip">切换图片和数据的加载源，若加载缓慢可尝试切换</span>
          </label>
          <div class="custom-select-wrapper" id="cdnSelectComponent">
            <div class="custom-select-trigger" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false">
              <span class="selected-value">自动</span>
              <div class="arrow" aria-hidden="true">
                <svg class="select-chevron-icon" viewBox="0 0 12 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 6L6 3L9 6"></path>
                  <path d="M3 10L6 13L9 10"></path>
                </svg>
              </div>
            </div>
            <div class="custom-options cdn-select-options" role="listbox">
              <div class="custom-option" data-value="auto" role="option" aria-selected="false">
                <span class="custom-option-label">自动</span>
                <span class="cdn-current-badge" id="cdnPingAuto">线路一</span>
              </div>
              <div class="custom-option" data-value="cf" role="option" aria-selected="false">
                <span class="custom-option-label">线路一 (Cloudflare)</span>
                <span class="cdn-latency-badge" id="cdnPingCf">测速中...</span>
              </div>
              <div class="custom-option" data-value="eo" role="option" aria-selected="false">
                <span class="custom-option-label">线路二 (EdgeOne)</span>
                <span class="cdn-latency-badge" id="cdnPingEo">测速中...</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="about-help">
        <h2 class="setting-group-title">关于与帮助</h2>
        <p class="setting-group-desc">网站信息及故障排查</p>
        <div class="setting-item">
          <label>
            帮助中心
            <span class="tooltip">常见问题与说明</span>
          </label>
          <button class="more-btn" onclick="window.open('https://support.satinau.cn/website/', '_blank', 'noopener,noreferrer')" style="width:auto; height:auto; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight:600; text-decoration:none; background:rgba(128,128,128,0.2);">
            查看详情
          </button>
        </div>
        <div class="setting-item">
          <label>
            用户协议与隐私说明
            <span class="tooltip">关于隐私政策、第三方服务及开源致谢的说明</span>
          </label>
          <button class="more-btn" onclick="window.open('https://support.satinau.cn/website/agreement.html', '_blank', 'noopener,noreferrer')" style="width:auto; height:auto; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight:600; text-decoration:none; background:rgba(128,128,128,0.2);">
            查看详情
          </button>
        </div>
        <div class="setting-item">
          <label>
            更新 Cookie 首选项
            <span class="tooltip">Cookie 首选项中心</span>
          </label>
          <button class="more-btn" id="modal_open_preferences_center" style="width:auto; height:auto; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight:600; text-decoration:none; background:rgba(128,128,128,0.2);">
            立即更新
          </button>
        </div>
        <div class="setting-item">
          <label>
            浏览器兼容性检测
            <span class="tooltip">查看当前浏览器对本网站技术的支持情况</span>
          </label>
          <button class="more-btn" onclick="window.open('https://support.satinau.cn/website/compatibility.html', '_blank', 'noopener,noreferrer')" style="width:auto; height:auto; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight:600; text-decoration:none; background:rgba(128,128,128,0.2);">
            立即检测
          </button>
        </div>
        <div class="setting-item">
          <label>
            博客后台
            <span class="tooltip">编辑博客文章和网站内容</span>
          </label>
          <button class="more-btn" id="modalAdminBtn" style="width:auto; height:auto; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight:600; text-decoration:none; background:rgba(128,128,128,0.2);">
            进入后台
          </button>
        </div>
      </section>
    </div>
  `;

  // 绑定头部按钮
  const primaryActionBtn = modalInstance.querySelector('#modalSettingsResetBtn');
  const closeOrDiscardBtn = modalInstance.querySelector('#modalSettingsCloseBtn');
  const faceResetEl = primaryActionBtn ? primaryActionBtn.querySelector('.face-reset') : null;
  const faceSaveEl = primaryActionBtn ? primaryActionBtn.querySelector('.face-save') : null;

  // 绑定 TermsFeed Cookie 首选项
  const cookieBtn = modalInstance.querySelector('#modal_open_preferences_center');
  if (cookieBtn) {
    cookieBtn.onclick = (e) => {
      e.preventDefault();
      const origBtn = document.getElementById('open_preferences_center');
      if (origBtn) origBtn.click();
      else if (window.cookieconsent && typeof window.cookieconsent.openPreferencesCenter === 'function') {
        window.cookieconsent.openPreferencesCenter();
      }
    };
  }

  // 后台管理按钮
  const adminBtn = modalInstance.querySelector('#modalAdminBtn');
  if (adminBtn) {
    adminBtn.onclick = () => {
      modalInstance.openWeb('https://admin.satinau.cn');
    };
  }

  // ===== 初始化弹窗内的各项控件状态 =====

  // 1. 初始化各 Toggle 开关状态
  const initToggle = (id, getter) => {
    const el = modalInstance.querySelector(`#${id}`);
    if (el && typeof getter === 'function') {
      el.checked = getter();
    }
  };
  initToggle('hdrModeToggle', () => localStorage.getItem('enableHDR') === 'true');
  initToggle('live2dToggle', () => typeof isLive2DEnabled === 'function' ? isLive2DEnabled() : true);
  const l2dSubSettings = modalInstance.querySelector('#live2dSubSettings');
  if (l2dSubSettings) {
    const isL2dEnabled = typeof isLive2DEnabled === 'function' ? isLive2DEnabled() : true;
    l2dSubSettings.classList.toggle('is-open', isL2dEnabled);
    l2dSubSettings.inert = !isL2dEnabled;
  }
  const compatInfo = typeof getBrowserCompatibilityInfo === 'function' ? getBrowserCompatibilityInfo() : { tier: 'full' };
  const currentSiteMode = typeof getSiteMode === 'function' ? getSiteMode() : 'full';
  const currentPerfTier = typeof getPerformanceTier === 'function' ? getPerformanceTier() : 'visual';
  const initialCdnSource = localStorage.getItem('setting_cdn_source') || 'auto';

  const initialState = {
    enableHDR: localStorage.getItem('enableHDR') === 'true',
    siteMode: currentSiteMode,
    perfTier: currentPerfTier,
    cdnSource: initialCdnSource
  };
  const draftState = { ...initialState };

  const hasPendingRefreshChanges = () => (
    draftState.enableHDR !== initialState.enableHDR ||
    draftState.siteMode !== initialState.siteMode ||
    (draftState.siteMode === 'performance' && draftState.perfTier !== initialState.perfTier) ||
    draftState.cdnSource !== initialState.cdnSource
  );

  const syncPendingState = () => {
    const hasPending = hasPendingRefreshChanges();
    if (primaryActionBtn) {
      primaryActionBtn.classList.toggle('is-save-mode', hasPending);
      primaryActionBtn.setAttribute('aria-label', hasPending ? '保存并刷新' : '恢复默认');
    }
    if (faceResetEl) {
      faceResetEl.setAttribute('aria-hidden', hasPending ? 'true' : 'false');
    }
    if (faceSaveEl) {
      faceSaveEl.setAttribute('aria-hidden', hasPending ? 'false' : 'true');
    }
    if (closeOrDiscardBtn) {
      closeOrDiscardBtn.classList.toggle('is-discard-mode', hasPending);
      closeOrDiscardBtn.title = hasPending ? '舍弃未保存的更改' : '关闭';
      closeOrDiscardBtn.setAttribute('aria-label', hasPending ? '舍弃未保存的更改' : '关闭');
    }
  };

  const hdrToggleEl = modalInstance.querySelector('#hdrModeToggle');
  if (hdrToggleEl) {
    hdrToggleEl.addEventListener('change', () => {
      draftState.enableHDR = hdrToggleEl.checked;
      syncPendingState();
    });
  }

  const cdnNameMap = {
    'auto': '自动',
    'cf': '线路一 (Cloudflare)',
    'eo': '线路二 (EdgeOne)'
  };

  // 获取 CDN 下拉菜单引用（打开时 options 会被移至 document.body，需提前缓存引用）
  const cdnWrapper = modalInstance.querySelector('#cdnSelectComponent');
  const cdnTrigger = cdnWrapper ? cdnWrapper.querySelector('.custom-select-trigger') : null;
  const cdnTriggerText = cdnWrapper ? cdnWrapper.querySelector('.selected-value') : null;
  const cdnOptions = cdnWrapper ? Array.from(cdnWrapper.querySelectorAll('.custom-option')) : [];
  const autoBadgeEl = cdnWrapper ? cdnWrapper.querySelector('#cdnPingAuto') : null;
  const cfBadgeEl = cdnWrapper ? cdnWrapper.querySelector('#cdnPingCf') : null;
  const eoBadgeEl = cdnWrapper ? cdnWrapper.querySelector('#cdnPingEo') : null;

  const syncCdnSelectVisual = (value) => {
    const targetValue = cdnNameMap[value] ? value : 'auto';
    if (cdnTriggerText) {
      cdnTriggerText.textContent = cdnNameMap[targetValue];
    }
    cdnOptions.forEach(opt => {
      const isSelected = opt.dataset.value === targetValue;
      opt.classList.toggle('selected', isSelected);
      opt.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });
  };

  if (closeOrDiscardBtn) {
    closeOrDiscardBtn.onclick = () => {
      if (!hasPendingRefreshChanges()) {
        modalInstance.close();
        return;
      }
      Object.assign(draftState, initialState);
      if (hdrToggleEl) {
        hdrToggleEl.checked = initialState.enableHDR;
      }
      const compatCtrlEl = modalInstance.querySelector('#compatibilityModeControl');
      if (compatCtrlEl) {
        compatCtrlEl.querySelectorAll('button').forEach(b => {
          b.classList.toggle('active', b.dataset.value === initialState.siteMode);
        });
      }
      const perfTierSubEl = modalInstance.querySelector('#perfTierSubSettings');
      if (perfTierSubEl) {
        const isPerf = initialState.siteMode === 'performance';
        perfTierSubEl.classList.toggle('is-open', isPerf);
        perfTierSubEl.inert = !isPerf;
      }
      const perfTierCtrlEl = modalInstance.querySelector('#perfTierControl');
      if (perfTierCtrlEl) {
        perfTierCtrlEl.querySelectorAll('button').forEach(b => {
          b.classList.toggle('active', b.dataset.value === initialState.perfTier);
        });
      }
      syncCdnSelectVisual(initialState.cdnSource);
      requestAnimationFrame(() => {
        if (typeof initSegmentedControls === 'function') {
          initSegmentedControls();
        }
      });
      syncPendingState();
      modalInstance.showToast('已舍弃未保存的更改');
    };
  }

  if (primaryActionBtn) {
    primaryActionBtn.onclick = (e) => {
      if (!hasPendingRefreshChanges()) {
        if (typeof window.restoreDefaultSettings === 'function') {
          window.restoreDefaultSettings(e.currentTarget);
        }
        return;
      }
      if (draftState.enableHDR !== initialState.enableHDR) {
        localStorage.setItem('enableHDR', String(draftState.enableHDR));
      }
      if (
        draftState.siteMode !== initialState.siteMode ||
        (draftState.siteMode === 'performance' && draftState.perfTier !== initialState.perfTier)
      ) {
        localStorage.setItem('setting_site_mode', draftState.siteMode);
        if (draftState.siteMode === 'performance') {
          localStorage.setItem('setting_perf_tier', draftState.perfTier);
        }
      }
      if (draftState.cdnSource !== initialState.cdnSource) {
        localStorage.setItem('setting_cdn_source', draftState.cdnSource);
      }

      Object.assign(initialState, draftState);
      syncPendingState();
      modalInstance.showToast('设置已保存，正在刷新...');
      setTimeout(() => location.reload(), 500);
    };
  }

  const compatCtrl = modalInstance.querySelector('#compatibilityModeControl');
  const perfTierSub = modalInstance.querySelector('#perfTierSubSettings');
  const perfTierCtrl = modalInstance.querySelector('#perfTierControl');
  const compatTooltipEl = modalInstance.querySelector('#compatibilityModeTooltip');
  const perfTooltipEl = modalInstance.querySelector('#perfTierTooltip');

  if (perfTierSub) {
    const isPerf = currentSiteMode === 'performance';
    perfTierSub.classList.toggle('is-open', isPerf);
    perfTierSub.inert = !isPerf;
  }
  if (compatTooltipEl && compatInfo.tier === 'performance') {
    compatTooltipEl.textContent = '当前浏览器内核版本较旧，不支持完整模式，已强制启用性能模式';
  }
  if (perfTooltipEl && compatInfo.tier === 'performance') {
    perfTooltipEl.textContent = '当前浏览器内核不支持视觉档所需的新特性，已自动锁定为效率档';
  }

  if (compatCtrl) {
    const compatBtns = compatCtrl.querySelectorAll('button');
    compatBtns.forEach(btn => {
      const val = btn.dataset.value;
      btn.classList.toggle('active', val === currentSiteMode);
      if (compatInfo.tier === 'performance' && val === 'full') {
        btn.disabled = true;
      }
      btn.addEventListener('click', () => {
        if (btn.disabled || val === draftState.siteMode) return;
        if (compatInfo.tier === 'compat' && val !== 'compat') {
          modalInstance.showToast('当前浏览器不受支持，已强制启用兼容模式');
          return;
        }
        if (compatInfo.tier === 'performance' && val === 'full') {
          modalInstance.showToast('当前浏览器内核版本较低，不支持完整模式');
          return;
        }
        draftState.siteMode = val;
        compatBtns.forEach(b => b.classList.toggle('active', b.dataset.value === val));
        if (perfTierSub) {
          const isPerf = val === 'performance';
          perfTierSub.classList.toggle('is-open', isPerf);
          perfTierSub.inert = !isPerf;
        }
        requestAnimationFrame(() => {
          if (typeof initSegmentedControls === 'function') {
            initSegmentedControls();
          }
        });
        syncPendingState();
      });
    });
  }

  if (perfTierCtrl) {
    const perfBtns = perfTierCtrl.querySelectorAll('button');
    perfBtns.forEach(btn => {
      const val = btn.dataset.value;
      btn.classList.toggle('active', val === currentPerfTier);
      if (compatInfo.tier === 'performance' && val === 'visual') {
        btn.disabled = true;
      }
      btn.addEventListener('click', () => {
        if (btn.disabled || val === draftState.perfTier) return;
        if (compatInfo.tier === 'compat') {
          modalInstance.showToast('当前浏览器仅支持兼容模式');
          return;
        }
        if (compatInfo.tier === 'performance' && val === 'visual') {
          modalInstance.showToast('当前浏览器内核版本较低，仅支持效率档');
          return;
        }
        draftState.perfTier = val;
        perfBtns.forEach(b => b.classList.toggle('active', b.dataset.value === val));
        syncPendingState();
      });
    });
  }
  initToggle('autoHideNavToggle', () => typeof isAutoHideNavEnabled === 'function' ? isAutoHideNavEnabled() : false);
  initToggle('multitaskToggle', () => typeof isMultitaskEnabled === 'function' ? isMultitaskEnabled() : true);
  initToggle('customRightClickMenuToggle', () => typeof getCustomMenuSetting === 'function' ? getCustomMenuSetting() : true);
  initToggle('nativeNotificationToggle', () => typeof isNativeNotificationEnabled === 'function' ? isNativeNotificationEnabled() : false);

  // 0. 初始化标题旁构建信息提示
  const buildTooltipEl = modalInstance.querySelector('#settingsBuildTooltip');
  if (buildTooltipEl) {
    const meta = window.BUILD_META || {};
    const rows = [
      `版本：${meta.version || '未知'}`,
      `分支：${meta.branch || '本地开发'}`,
      `构建时间：${meta.buildTime || '未知'}`
    ];
    buildTooltipEl.replaceChildren(
      ...rows.map(text => {
        const line = document.createElement('div');
        line.textContent = text;
        return line;
      })
    );
  }

  // 2. 初始化字体选择下拉
  const fontWrapper = modalInstance.querySelector('#fontSelectComponent');
  if (fontWrapper && typeof initCustomSelect === 'function') {
    initCustomSelect(fontWrapper, 'setting_font_mode', (mode) => {
      if (typeof applyFontMode === 'function') applyFontMode(mode);
      modalInstance.showToast('字体已切换');
    });
  }

  // 3. 初始化 CDN 线路选择下拉菜单（通用选择菜单）
  if (cdnWrapper && typeof initCustomSelect === 'function') {
    const updateLatencyBadge = (el, latency) => {
      if (!el) return;
      if (latency === null || latency === undefined) {
        el.className = 'cdn-latency-badge';
        el.textContent = '测速中...';
      } else if (latency <= 0) {
        el.className = 'cdn-latency-badge slow';
        el.textContent = '超时';
      } else {
        const level = latency < 120 ? 'fast' : (latency < 280 ? 'medium' : 'slow');
        el.className = `cdn-latency-badge ${level}`;
        el.textContent = `${latency} ms`;
      }
    };

    const updateCdnPings = () => {
      if (autoBadgeEl) {
        const picked = localStorage.getItem('setting_cdn_auto_picked') || 'cf';
        autoBadgeEl.textContent = picked === 'eo' ? '线路二' : '线路一';
      }
      const latencies = window.cdnLatencies || {};
      updateLatencyBadge(cfBadgeEl, latencies.cf);
      updateLatencyBadge(eoBadgeEl, latencies.eo);
    };

    updateCdnPings();
    window.addEventListener('cdn-ping-updated', updateCdnPings);
    if (typeof modalInstance.onDestroy === 'function') {
      modalInstance.onDestroy(() => {
        window.removeEventListener('cdn-ping-updated', updateCdnPings);
      });
    }

    initCustomSelect(cdnWrapper, null, (val) => {
      draftState.cdnSource = val;
      syncPendingState();
    }, initialCdnSource);

    if (cdnTrigger) {
      cdnTrigger.addEventListener('click', () => {
        updateCdnPings();
        if (typeof window.detectCdnLatencies === 'function') {
          window.detectCdnLatencies();
        }
      });
    }
  }

  // 4. 初始化颜色模式 (Segmented Control)
  const modeControl = modalInstance.querySelector('#themeModeControl');
  if (modeControl) {
    const savedMode = localStorage.getItem('setting_theme_mode') || 'system';
    const btns = modeControl.querySelectorAll('button');
    btns.forEach(btn => {
      if (btn.dataset.value === savedMode) btn.classList.add('active');
      else btn.classList.remove('active');

      btn.addEventListener('click', () => {
        btns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const selected = btn.dataset.value;
        if (selected === 'system') {
          localStorage.removeItem('setting_theme_mode');
          modalInstance.showToast('已切换为：跟随系统');
        } else {
          localStorage.setItem('setting_theme_mode', selected);
          modalInstance.showToast(`已切换为：${selected === 'light' ? '明亮模式' : '深色模式'}`);
        }
        if (typeof applyThemeMode === 'function') applyThemeMode(selected);
      });
    });
  }

  // 5. 初始化主题色色块选择器
  const themeSelector = modalInstance.querySelector('#themeColorSelector');
  if (themeSelector && typeof initThemeColorSelector === 'function') {
    const savedColor = localStorage.getItem('setting_theme_color') || 'default';
    initThemeColorSelector(themeSelector, savedColor);
  }

  // 初始化 Live2D 位置 (Segmented Control)
  const live2dPosControl = modalInstance.querySelector('#live2dPosControl');
  if (live2dPosControl) {
    const savedPos = (typeof getLive2DPosition === 'function') ? getLive2DPosition() : (localStorage.getItem('setting_live2d_position') || 'left');
    const btns = live2dPosControl.querySelectorAll('button');
    btns.forEach(btn => {
      if (btn.dataset.value === savedPos) btn.classList.add('active');
      else btn.classList.remove('active');

      btn.addEventListener('click', () => {
        btns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const selected = btn.dataset.value;
        if (typeof setLive2DPosition === 'function') {
          setLive2DPosition(selected);
        } else {
          localStorage.setItem('setting_live2d_position', selected);
          if (typeof applyLive2DPosition === 'function') applyLive2DPosition(selected);
        }
        modalInstance.showToast(`虚拟形象位置已设置为：${selected === 'right' ? '右下' : '左下'}`);
      });
    });
  }

  // 初始化 Live2D 大小 (Segmented Control)
  const live2dSizeControl = modalInstance.querySelector('#live2dSizeControl');
  if (live2dSizeControl) {
    const savedSize = (typeof getLive2DSizeSetting === 'function') ? getLive2DSizeSetting() : (localStorage.getItem('setting_live2d_size') || 'medium');
    const btns = live2dSizeControl.querySelectorAll('button');
    const sizeNameMap = { small: '小', medium: '中', large: '大' };
    btns.forEach(btn => {
      if (btn.dataset.value === savedSize) btn.classList.add('active');
      else btn.classList.remove('active');

      btn.addEventListener('click', () => {
        btns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const selected = btn.dataset.value;
        if (typeof setLive2DSize === 'function') {
          setLive2DSize(selected);
        } else {
          localStorage.setItem('setting_live2d_size', selected);
          if (typeof applyLive2DSize === 'function') applyLive2DSize(selected);
        }
        modalInstance.showToast(`虚拟形象大小已设置为：${sizeNameMap[selected] || '中'}`);
      });
    });
  }

  // 6. 统一初始化滑块动效
  if (typeof initSegmentedControls === 'function') {
    initSegmentedControls();
  }

  // 7. 未保存刷新项时拦截关闭并动态过渡到通用确认弹窗
  let isConfirmingDiscard = false;
  let savedSettingsFragment = null;
  let savedScrollTop = 0;

  const restoreSettingsView = () => {
    if (!isConfirmingDiscard || !savedSettingsFragment || typeof modalInstance.morph !== 'function') return;
    isConfirmingDiscard = false;
    const fragment = savedSettingsFragment;
    savedSettingsFragment = null;

    modalInstance.morph({
      removeClasses: ['ios-alert'],
      addClasses: ['settings-modal'],
      nextContent: fragment,
      onAfterRender: () => {
        const body = modalInstance.querySelector('.settings-modal-body');
        if (body) body.scrollTop = savedScrollTop;
        requestAnimationFrame(() => {
          if (typeof initSegmentedControls === 'function') {
            initSegmentedControls();
          }
        });
      }
    });
  };

  if (typeof modalInstance.setBeforeClose === 'function') {
    modalInstance.setBeforeClose(() => {
      if (!hasPendingRefreshChanges()) return true;
      if (isConfirmingDiscard) {
        restoreSettingsView();
        return false;
      }
      if (typeof modalInstance.morph !== 'function') return true;

      isConfirmingDiscard = true;
      const body = modalInstance.querySelector('.settings-modal-body');
      savedScrollTop = body ? body.scrollTop : 0;

      const fragment = document.createDocumentFragment();
      while (modalInstance.content.firstChild) {
        fragment.appendChild(modalInstance.content.firstChild);
      }
      savedSettingsFragment = fragment;

      modalInstance.morph({
        removeClasses: ['settings-modal'],
        addClasses: ['ios-alert'],
        nextContent: `
          <p style="white-space: pre-line;">当前有需要刷新页面才能生效的设置尚未保存，
确定要舍弃更改并关闭吗？</p>
          <div class="actions">
            <button class="cancel" id="modalCancel">取消</button>
            <button class="confirm" id="modalConfirm" style="color: #ff3b30; font-weight: 600;">舍弃更改</button>
          </div>
        `,
        onAfterRender: () => {
          const cancelBtn = modalInstance.querySelector('#modalCancel');
          const confirmBtn = modalInstance.querySelector('#modalConfirm');
          if (cancelBtn) cancelBtn.onclick = restoreSettingsView;
          if (confirmBtn) {
            confirmBtn.onclick = () => {
              isConfirmingDiscard = false;
              savedSettingsFragment = null;
              modalInstance.close({ force: true });
            };
          }
        }
      });
      return false;
    });
  }

  // 显示模态框
  modalInstance.show();

  // 如果指定了锚点 ID，滚动到该位置
  if (anchorId) {
    setTimeout(() => {
      const target = modalInstance.querySelector(`#${anchorId}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.style.transition = 'box-shadow 0.3s ease';
        target.style.boxShadow = '0 0 0 2px var(--primary-color)';
        setTimeout(() => { target.style.boxShadow = ''; }, 1500);
      }
    }, 300);
  }
};