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

/* ========== blog.html 独有逻辑 ========== */
// DOM元素引用
let listEl = document.getElementById("blogList");
let postView = document.getElementById("postView");
let postTitle = document.getElementById("postTitle");
let postDate = document.getElementById("postDate");
let postContent = document.getElementById("postContent");
let backToList = document.getElementById("backToList");
let minimizePost = document.getElementById("minimizePost");
let loader = document.getElementById("loadingOverlay");
let emptyState = document.getElementById("emptyState");
let errorState = document.getElementById("errorState");
let retryBtn = document.getElementById("retryBtn");
let postError = document.getElementById("postError");

// 搜索相关 DOM 引用
let blogSearchInput = document.getElementById("blogSearchInput");
let searchClearBtn = document.getElementById("searchClearBtn");
let searchCancelBtn = document.getElementById("searchCancelBtn");
let deepSearchToggle = document.getElementById("deepSearchToggle");
let searchActions = document.getElementById("searchActions");
let searchStats = document.getElementById("searchStats");
let searchHistoryContainer = document.getElementById("searchHistoryContainer");
let searchHistoryList = document.getElementById("searchHistoryList");
let clearHistoryBtn = document.getElementById("clearHistoryBtn");
let searchEmptyState = document.getElementById("searchEmptyState");
let searchEmptyMsg = document.getElementById("searchEmptyMsg");
let searchEmptyDeepBtn = document.getElementById("searchEmptyDeepBtn");

function refreshBlogDomRefs() {
    listEl = document.getElementById("blogList");
    postView = document.getElementById("postView");
    postTitle = document.getElementById("postTitle");
    postDate = document.getElementById("postDate");
    postContent = document.getElementById("postContent");
    backToList = document.getElementById("backToList");
    minimizePost = document.getElementById("minimizePost");
    loader = document.getElementById("loadingOverlay");
    emptyState = document.getElementById("emptyState");
    errorState = document.getElementById("errorState");
    retryBtn = document.getElementById("retryBtn");
    postError = document.getElementById("postError");

    blogSearchInput = document.getElementById("blogSearchInput");
    searchClearBtn = document.getElementById("searchClearBtn");
    searchCancelBtn = document.getElementById("searchCancelBtn");
    deepSearchToggle = document.getElementById("deepSearchToggle");
    searchActions = document.getElementById("searchActions");
    searchStats = document.getElementById("searchStats");
    searchHistoryContainer = document.getElementById("searchHistoryContainer");
    searchHistoryList = document.getElementById("searchHistoryList");
    clearHistoryBtn = document.getElementById("clearHistoryBtn");
    searchEmptyState = document.getElementById("searchEmptyState");
    searchEmptyMsg = document.getElementById("searchEmptyMsg");
    searchEmptyDeepBtn = document.getElementById("searchEmptyDeepBtn");
}

// 深度搜索与全文缓存
const postPlainTextCache = new Map();
let isDeepSearchActive = false;
let isFetchingDeepContent = false;
let deepContentFetchPromise = null;
let lastSearchQuery = '';

// 缓存机制
const postCache = new Map();
let postsData = [];
let currentPost = null;

// 存储动画状态
let activeCardElement = null; // 当前点击的卡片 DOM 元素
let activeCardRect = null;    // 卡片点击时的位置尺寸信息
let listScrollY = 0;
let isHeroAnimating = false;
let heroCleanupTimers = [];
let progressSyncCleanup = null;

function clearHeroTimers() {
    heroCleanupTimers.forEach(t => clearTimeout(t));
    heroCleanupTimers = [];
}

function clearProgressSyncCleanup() {
    if (typeof progressSyncCleanup === 'function') {
        progressSyncCleanup();
        progressSyncCleanup = null;
    }
}

window.cleanupBlogPage = function() {
    clearHeroTimers();
    clearProgressSyncCleanup();
    isHeroAnimating = false;
    if (window.imageViewer) {
        window.imageViewer.destroy();
        window.imageViewer = null;
    }
    activeCardElement = null;
    activeCardRect = null;
    document.body.classList.remove('hero-open', 'hero-list-leaving', 'hero-list-entering', 'list-restored-view');
    document.querySelectorAll('.hero-overlay').forEach(el => el.remove());
};

function findCardForPost(post) {
    if (activeCardElement && activeCardElement.isConnected) {
        return activeCardElement;
    }
    if (!listEl || !post || !post.title) return null;
    const cards = listEl.querySelectorAll('.contact-card');
    for (const card of cards) {
        if (card.dataset.title === post.title) {
            return card;
        }
    }
    return null;
}

function closePostWithHero(pushHistory = true) {
    if (isHeroAnimating) return;
    const targetCard = findCardForPost(currentPost);
    if (targetCard && postView && postView.style.display !== 'none') {
        activeCardElement = targetCard;
        animateHeroClose(() => {
            resetBlogView(pushHistory);
        });
    } else {
        resetBlogView(pushHistory);
    }
}

window.closeBlogPostToList = function() {
    if (!postView || postView.style.display === 'none') return;
    closePostWithHero(true);
};

window.handleBlogPopState = function(event) {
    if (document.body.id !== 'blog-page') return;
    refreshBlogDomRefs();
    if (!listEl || !postView) return;

    const urlParams = new URLSearchParams(window.location.search);
    const stateTitle = (event && event.state && event.state.title) || (urlParams.get('title') ? decodeURIComponent(urlParams.get('title')) : null);

    if (stateTitle) {
        // 后退或前进到某篇文章
        const post = postCache.get(stateTitle) || 
                    postsData.find(p => p.title === stateTitle);
        if (post) {
            const card = findCardForPost(post);
            if (card && card.offsetParent !== null && postView.style.display === 'none' && !isHeroAnimating) {
                openPostWithHero(card, post, false);
            } else {
                loadPost(post);
            }
        }
    } else {
        // 恢复默认页面 title
        document.title = "博客Blog - 缎金SatinAu";
        closePostWithHero(false);
    }
};

// 初始化
function initBlog() {
    refreshBlogDomRefs();
    if (!listEl || !postView) return;

    activeCardElement = null;
    activeCardRect = null;

    // 先隐藏错误状态，显示加载状态
    if (emptyState) emptyState.style.display = 'none';
    if (errorState) errorState.style.display = 'none';
    window.__pageClaimedLoading = true;
    showLoading(true);

    const listPromise = loadPostsList().finally(() => {
        // 无论成功失败都隐藏加载动画
        if (loader) loader.classList.remove("show");
    });

    initBlogButtons();

    // 检查URL中是否有文章标题参数
    const urlParams = new URLSearchParams(window.location.search);
    const targetTitle = urlParams.get('title');
    
    if (targetTitle) {
        // 尝试从缓存加载
        const decodedTitle = decodeURIComponent(targetTitle);
        const cachedPost = postCache.get(decodedTitle);
        
        if (cachedPost && typeof cachedPost === 'object') {
            loadPost(cachedPost);
        } else {
            // 缓存中没有则等待列表加载完再查找
            listPromise.then(() => {
                if (!listEl || !listEl.isConnected) return;
                const post = postsData.find(p => p.title === decodedTitle);
                if (post) {
                    loadPost(post);
                } else {
                    // 处理文章不存在的情况
                    console.error('文章不存在');
                    postView.style.display = "block";
                    postError.style.display = "block";
                    listEl.style.display = "none";
                }
            }).catch(() => {});
        }
    }

    // 返回列表按钮事件
    if (backToList && !backToList.dataset.bound) {
        backToList.addEventListener("click", () => {
            closePostWithHero(true);
        });
        backToList.dataset.bound = "true";
    }

    // 最小化到多任务按钮事件
    if (minimizePost && !minimizePost.dataset.bound) {
        minimizePost.addEventListener("click", () => {
            closePostTopActionsMenu();
            minimizeCurrentPostToTasks();
        });
        minimizePost.dataset.bound = "true";
    }

    // 重试按钮事件
    if (retryBtn && !retryBtn.dataset.bound) {
        retryBtn.addEventListener("click", loadPostsList);
        retryBtn.dataset.bound = "true";
    }

    // 文章内重试按钮事件委托
    if (postView && !postView.dataset.bound) {
        postView.addEventListener("click", (e) => {
            if (e.target.closest(".retryPost") && currentPost) {
                loadPost(currentPost, true);
            }
        });
        postView.dataset.bound = "true";
    }
}

function resetBlogView(pushHistory = true) {
    closePostTopActionsMenu();
    clearHeroTimers();
    clearProgressSyncCleanup();
    isHeroAnimating = false;
    document.title = "博客Blog - 缎金SatinAu";
    const header = document.querySelector('header');
    const searchContainer = document.querySelector('.search-container');
    const blogList = document.getElementById('blogList');
    const momentsCard = document.getElementById('momentsCard');
    
    document.body.classList.add('list-restored-view');
    if (header) header.style.display = '';
    if (searchContainer) searchContainer.style.display = '';
    if (momentsCard) momentsCard.style.display = '';
    
    postView.style.display = "none";
    postView.classList.remove('hero-enter', 'hero-opening', 'hero-closing', 'show');
    
    // === 直接返回时也标记为已恢复，防止闪烁 ===
    listEl.classList.add('list-restored');
    listEl.classList.remove('disable-animation');

    const currentQuery = blogSearchInput ? blogSearchInput.value.trim() : '';
    if (currentQuery) {
        document.body.classList.add('search-active');
        if (blogList) blogList.style.display = 'grid';
        if (searchActions) searchActions.style.display = 'flex';
        executeSearch();
    } else {
        document.body.classList.remove('search-active');
        if (blogList) blogList.style.display = 'grid';
        if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
        if (searchActions) searchActions.style.display = 'none';
        if (searchEmptyState) searchEmptyState.style.display = 'none';
        if (listEl) {
            const cards = listEl.querySelectorAll('.contact-card');
            cards.forEach(card => {
                card.style.display = '';
                const valueEl = card.querySelector('.value');
                if (valueEl) valueEl.textContent = card.dataset.title || '';
                const snippetEl = card.querySelector('.search-snippet');
                if (snippetEl) snippetEl.remove();
            });
        }
    }

    // 清理 body 锁定与替身
    document.body.classList.remove('hero-open', 'hero-list-leaving', 'hero-list-entering');
    document.querySelectorAll('.hero-overlay').forEach(el => el.remove());
    
    // === 确保所有卡片的隐藏状态被移除 ===
    document.querySelectorAll('.contact-card').forEach(card => {
        card.classList.remove('is-animating');
    });

    // 如果不是通过动画关闭的（比如异常重置），尝试恢复滚动
    if (!activeCardElement && listScrollY > 0) {
        window.scrollTo(0, listScrollY);
    }

    if (typeof window.refreshScrollAnimations === 'function') {
        window.refreshScrollAnimations(true);
    }
    
    if (pushHistory && window.location.search) {
        history.pushState({}, "博客列表", "blog.html");
    }

    activeCardElement = null;
    activeCardRect = null;
}

// 加载文章列表
function loadPostsList() {
// 显示加载状态
showLoading(true);
listEl.style.display = "none";
// === 重新加载列表时，允许播放进场动画 ===
listEl.classList.remove('list-restored');

emptyState.style.display = "none";
errorState.style.display = "none";

// 使用 Promise.all 并行请求文章列表和封面索引
const blogFetch = typeof fetchCdn === 'function' ? fetchCdn : fetch;
const blogIndexUrl = typeof fetchCdn === 'function' ? '/blog/index.json' : `${getCdnBaseUrl()}/blog/index.json`;
const blogCoversUrl = typeof fetchCdn === 'function' ? '/blog/covers.json' : `${getCdnBaseUrl()}/blog/covers.json`;

return Promise.all([
    blogFetch(blogIndexUrl).then(res => {
        if (!res.ok) throw new Error("文章列表加载失败");
        return res.json();
    }),
    // 封面加载失败不应该阻断文章列表显示，所以 catch 住错误返回空对象
    blogFetch(blogCoversUrl)
        .then(res => res.ok ? res.json() : {})
        .catch(() => ({})) 
])
.then(([posts, covers]) => {
    if (!listEl || !listEl.isConnected) return;
    // 将封面数据合并到 post 对象中，统一接入 CDN 线路转换
    postsData = posts.map(post => {
        const rawCover = covers[post.file] || null;
        let formattedCover = null;
        if (rawCover) {
            formattedCover = typeof getCdnUrl === 'function'
                ? getCdnUrl(rawCover.startsWith('http') ? rawCover : `/blog/${rawCover}`)
                : rawCover;
        }
        return {
            ...post,
            cover: formattedCover
        };
    });

    renderPostsList(postsData);
    
    // 隐藏加载状态，显示列表
    if (!postView || postView.style.display === 'none') {
        listEl.style.display = "grid";
    }
    
    // 如果没有文章，显示空状态
    if (posts.length === 0) {
        listEl.style.display = "none";
        emptyState.style.display = "block";
    } else if (typeof window.refreshScrollAnimations === 'function') {
        window.refreshScrollAnimations(false);
    }
    })
    .catch(err => {
    console.error("加载文章列表失败:", err);
    if (errorState && errorState.isConnected) errorState.style.display = "block";
    throw err; // 继续抛出错误，让调用者可以捕获
    })
    .finally(() => {
    // 无论成功失败，最终都隐藏加载动画
    showLoading(false);
    });
}

// 渲染文章列表
function renderPostsList(posts) {
listEl.replaceChildren();

posts.forEach((post) => {
    const card = document.createElement("a");
    card.className = "contact-card";
    if (post.cover) card.classList.add("has-cover");
    card.dataset.title = post.title; // 方便查找
    card.dataset.file = post.file;   // 保存文件名方便深度搜索
    card.dataset.date = post.date || '';
    card.dataset.cover = post.cover || '';
    card._blogPost = post;
    card.href = "javascript:void(0);";
    // 构建 HTML
    let coverHtml = '';
    if (post.cover) {
        // 插入封面 div
        coverHtml = `<div class="card-cover" style="background-image: url('${post.cover}')"></div>`;
    }

    card.innerHTML = `
    ${coverHtml}
    <div class="text">
        <div class="value">${post.title}</div>
        <div class="label">${post.date}</div>
    </div>
    `;
    
    // 点击事件 - 立即触发连贯的 Hero 展开动画
    card.addEventListener("click", (e) => {
        e.preventDefault();
        if (isHeroAnimating) return;
        try {
            const currentQuery = blogSearchInput ? blogSearchInput.value.trim() : '';
            if (currentQuery && typeof saveSearchHistory === 'function') {
                saveSearchHistory(currentQuery);
            }
        } catch (err) {
            console.warn('保存搜索历史异常:', err);
        }
        openPostWithHero(card, post, true);
    });
    
    listEl.appendChild(card);
});

// 若已有搜索输入，渲染后立即执行搜索过滤与高亮
if (blogSearchInput && blogSearchInput.value.trim()) {
    executeSearch();
}
}

function setPostHeaderMeta(title, dateStr, statsStr = '') {
    if (postTitle) postTitle.textContent = title || '';
    if (!postDate) return;
    postDate.replaceChildren();
    const mainSpan = document.createElement('span');
    mainSpan.className = 'post-date-main';
    mainSpan.textContent = dateStr || '';
    postDate.appendChild(mainSpan);
    if (statsStr) {
        const statsSpan = document.createElement('span');
        statsSpan.className = 'post-date-stats';
        statsSpan.textContent = ` · ${statsStr}`;
        postDate.appendChild(statsSpan);
    }
}

function captureTextMetrics(el) {
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cs = window.getComputedStyle(el);
    const fontSizeNum = parseFloat(cs.fontSize) || 15;
    const lineHeightNum = parseFloat(cs.lineHeight) || fontSizeNum * 1.3;
    const lines = Math.max(1, Math.round(rect.height / Math.max(1, lineHeightNum)));
    return {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        fontSize: cs.fontSize,
        fontSizeNum,
        lineHeight: Number.isFinite(parseFloat(cs.lineHeight)) ? cs.lineHeight : `${(fontSizeNum * 1.3).toFixed(2)}px`,
        lineHeightNum,
        fontWeight: cs.fontWeight,
        lines
    };
}

function createFloatingTextElement(className, text, cardMetrics, headerMetrics, initialAtHeader) {
    const el = document.createElement('div');
    el.className = className;
    if (!cardMetrics || !headerMetrics) {
        el.textContent = text;
        const m = headerMetrics || cardMetrics;
        if (m) {
            el.style.top = `${m.top}px`;
            el.style.left = `${m.left}px`;
            el.style.width = `${m.width + 2}px`;
            el.style.fontSize = m.fontSize;
            el.style.lineHeight = m.lineHeight;
            el.style.fontWeight = m.fontWeight;
        }
        return el;
    }

    const scale = headerMetrics.fontSizeNum > 0 ? (cardMetrics.fontSizeNum / headerMetrics.fontSizeNum) : 1;
    const singleLineBoth = cardMetrics.lines === 1 && headerMetrics.lines === 1;

    el.style.top = `${headerMetrics.top}px`;
    el.style.left = `${headerMetrics.left}px`;

    if (singleLineBoth) {
        const minWidthNeeded = scale > 0 ? (cardMetrics.width / scale) : headerMetrics.width;
        el.textContent = text;
        el.style.width = `${Math.max(headerMetrics.width, minWidthNeeded) + 4}px`;
        el.style.fontSize = headerMetrics.fontSize;
        el.style.lineHeight = headerMetrics.lineHeight;
        el.style.fontWeight = headerMetrics.fontWeight;
        el.style.whiteSpace = 'nowrap';
    } else {
        // 多行或跨行宽折行：使用双层等比 GPU 缩放与透明度融合，彻底避免飞行途中文字重排跳行
        el.style.width = `${headerMetrics.width + 2}px`;
        el.style.height = `${headerMetrics.height}px`;

        const cardLayer = document.createElement('div');
        cardLayer.className = 'hero-text-layer hero-layer-card';
        cardLayer.textContent = text;
        cardLayer.style.width = `${cardMetrics.width + 1}px`;
        cardLayer.style.fontSize = cardMetrics.fontSize;
        cardLayer.style.lineHeight = cardMetrics.lineHeight;
        cardLayer.style.fontWeight = cardMetrics.fontWeight;
        cardLayer.style.transform = `scale(${(scale > 0 ? (1 / scale) : 1).toFixed(4)})`;

        const headerLayer = document.createElement('div');
        headerLayer.className = 'hero-text-layer hero-layer-header';
        headerLayer.textContent = text;
        headerLayer.style.width = `${headerMetrics.width + 1}px`;
        headerLayer.style.fontSize = headerMetrics.fontSize;
        headerLayer.style.lineHeight = headerMetrics.lineHeight;
        headerLayer.style.fontWeight = headerMetrics.fontWeight;
        headerLayer.style.transform = 'scale(1)';

        el.appendChild(cardLayer);
        el.appendChild(headerLayer);
    }

    setFloatingTextState(el, cardMetrics, headerMetrics, initialAtHeader);
    return el;
}

function setFloatingTextState(el, cardMetrics, headerMetrics, toHeader) {
    if (!el || !cardMetrics || !headerMetrics) return;
    const scale = headerMetrics.fontSizeNum > 0 ? (cardMetrics.fontSizeNum / headerMetrics.fontSizeNum) : 1;
    const dx = cardMetrics.left - headerMetrics.left;
    const dy = cardMetrics.top - headerMetrics.top;

    el.style.transform = toHeader
        ? 'translate3d(0px, 0px, 0) scale(1)'
        : `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;

    const cardLayer = el.querySelector('.hero-layer-card');
    const headerLayer = el.querySelector('.hero-layer-header');
    if (cardLayer && headerLayer) {
        cardLayer.style.opacity = toHeader ? '0' : '1';
        headerLayer.style.opacity = toHeader ? '1' : '0';
    }
}

function fetchPostMarkdown(post, forceRefresh = false) {
    if (!forceRefresh && postCache.has(post.file)) {
        return Promise.resolve(postCache.get(post.file));
    }
    const blogFetch = typeof fetchCdn === 'function' ? fetchCdn : fetch;
    const postUrl = typeof fetchCdn === 'function' ? `/blog/${post.file}` : `${getCdnBaseUrl()}/blog/${post.file}`;
    return blogFetch(postUrl).then(res => {
        if (!res.ok) throw new Error("文章加载失败");
        return res.text();
    }).then(md => {
        postCache.set(post.file, md);
        return md;
    });
}

function openPostWithHero(card, post, pushHistory = true) {
    clearHeroTimers();
    isHeroAnimating = true;
    listScrollY = window.scrollY;
    activeCardElement = card;
    activeCardRect = card.getBoundingClientRect();
    currentPost = post;
    postCache.set(post.title, post);

    if (pushHistory) {
        const encodedTitle = encodeURIComponent(post.title);
        history.pushState({ title: post.title }, post.title, `?title=${encodedTitle}`);
    }

    postError.style.display = "none";
    postContent.replaceChildren();

    const mdPromise = fetchPostMarkdown(post, false);
    let mdResult = null;
    let mdError = null;
    let heroRevealed = false;
    let heroFinished = false;

    mdPromise.then(md => {
        mdResult = md;
        if (heroRevealed && currentPost === post) {
            renderPostBodyContent(post, md);
            applyPendingProgressOrTop(post, false);
            showLoading(false);
        }
    }).catch(err => {
        mdError = err;
        console.error("加载文章失败:", err);
        if (heroRevealed && currentPost === post) {
            showLoading(false);
            postContent.replaceChildren();
            postError.style.display = "block";
        }
    });

    try {
        animateHeroOpen(
            card,
            post,
            // onRevealPostView: 在列表淡出后提前挂载文章容器，使返回按钮与正文在标题飞行后半程同步淡入
            () => {
                heroRevealed = true;
                if (mdResult !== null) {
                    renderPostBodyContent(post, mdResult);
                    applyPendingProgressOrTop(post, false);
                } else if (mdError) {
                    postContent.replaceChildren();
                    postError.style.display = "block";
                }
            },
            // onComplete: 标题替身精准落位至吸顶标题栏后无缝交接
            () => {
                heroFinished = true;
                if (mdResult === null && !mdError) {
                    showLoading(true);
                }
            }
        );
    } catch (animErr) {
        console.error("Hero animation failed, loading post directly:", animErr);
        clearHeroTimers();
        isHeroAnimating = false;
        loadPost(post);
    }
}

// Hero 展开动画逻辑：使卡片铺满全屏、标题与日期沿单一连续曲线移动至顶部吸顶标题栏
function animateHeroOpen(card, post, onRevealPostView, onComplete) {
    const header = document.querySelector('header');
    const searchContainer = document.querySelector('.search-container');
    const momentsCard = document.getElementById('momentsCard');

    // 1. 先标记卡片动画态以解除 :active 缩放，再测量卡片起点几何与排版属性
    card.classList.add('is-animating');
    const cardRect = card.getBoundingClientRect();
    const cardTitleEl = card.querySelector('.value');
    const cardDateEl = card.querySelector('.label');
    const cardTitleMetrics = captureTextMetrics(cardTitleEl);
    const cardDateMetrics = captureTextMetrics(cardDateEl);

    // 2. 在动画启动前一次性完成文章视图切换与目标坐标测量，避免动画中途 DOM 重排顿挫
    document.title = `${post.title} - 缎金SatinAu`;
    setPostHeaderMeta(post.title, post.date);
    if (header) header.style.display = 'none';
    if (searchContainer) searchContainer.style.display = 'none';
    if (momentsCard) momentsCard.style.display = 'none';
    if (listEl) listEl.style.display = 'none';
    if (emptyState) emptyState.style.display = 'none';
    if (errorState) errorState.style.display = 'none';
    if (searchEmptyState) searchEmptyState.style.display = 'none';
    if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
    if (searchActions) searchActions.style.display = 'none';
    if (blogSearchInput) blogSearchInput.blur();

    document.body.classList.remove('hero-list-entering', 'hero-list-leaving');
    postView.classList.add('hero-enter', 'hero-opening', 'show');
    postView.style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'instant' });

    const headerTitleMetrics = captureTextMetrics(postTitle);
    const dateMainEl = postDate.querySelector('.post-date-main') || postDate;
    const headerDateMetrics = captureTextMetrics(dateMainEl);

    if (onRevealPostView) onRevealPostView();

    // 3. 构建分层 Hero 替身（背景卡片层 + 独立视口坐标系的标题与日期层）
    document.querySelectorAll('.hero-overlay').forEach(el => el.remove());
    const overlay = document.createElement('div');
    overlay.className = 'hero-overlay';

    const surface = document.createElement('div');
    surface.className = 'hero-surface';
    surface.style.top = `${cardRect.top}px`;
    surface.style.left = `${cardRect.left}px`;
    surface.style.width = `${cardRect.width}px`;
    surface.style.height = `${cardRect.height}px`;
    if (post.cover) {
        const coverDiv = document.createElement('div');
        coverDiv.className = 'card-cover';
        coverDiv.style.backgroundImage = `url('${post.cover}')`;
        surface.appendChild(coverDiv);
    }

    const floatingTitle = createFloatingTextElement(
        'hero-floating-title',
        post.title,
        cardTitleMetrics,
        headerTitleMetrics,
        false
    );
    const floatingDate = createFloatingTextElement(
        'hero-floating-date',
        post.date,
        cardDateMetrics,
        headerDateMetrics,
        false
    );

    overlay.appendChild(surface);
    overlay.appendChild(floatingTitle);
    overlay.appendChild(floatingDate);
    document.body.appendChild(overlay);
    document.body.classList.add('hero-open');

    // 强制重排以确立初始状态
    void overlay.offsetHeight;

    // 4. 启动全程单一曲线的平滑展开与标题位移动画
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    requestAnimationFrame(() => {
        overlay.classList.add('expanded');
        surface.style.top = '0px';
        surface.style.left = '0px';
        surface.style.width = `${vw}px`;
        surface.style.height = `${vh}px`;

        setFloatingTextState(floatingTitle, cardTitleMetrics, headerTitleMetrics, true);
        setFloatingTextState(floatingDate, cardDateMetrics, headerDateMetrics, true);
    });

    // 5. 动画结束，无缝交接给吸顶标题栏并移除替身
    heroCleanupTimers.push(setTimeout(() => {
        postView.classList.remove('hero-opening');
        overlay.remove();
        document.body.classList.remove('hero-open');
        isHeroAnimating = false;
        if (onComplete) onComplete();
    }, 510));
}

// Hero 收起动画逻辑：一次性切换至列表布局并沿单一连续曲线从全屏与顶部吸顶栏飞回对应卡片
function animateHeroClose(callback) {
    clearHeroTimers();
    isHeroAnimating = true;

    try {
        const headerTitleMetrics = captureTextMetrics(postTitle);
        const dateMainEl = postDate.querySelector('.post-date-main') || postDate;
        const headerDateMetrics = captureTextMetrics(dateMainEl);
        const titleText = postTitle.textContent || (currentPost ? currentPost.title : '');
        const dateText = dateMainEl.textContent ? dateMainEl.textContent.split('·')[0].trim() : (currentPost ? currentPost.date : '');
        const coverUrl = currentPost && currentPost.cover ? currentPost.cover : null;

        // 1. 在动画启动前一次性完成列表布局挂载、滚动恢复与坐标测量，杜绝动画中途切换 DOM 造成的停顿感
        const header = document.querySelector('header');
        const searchContainer = document.querySelector('.search-container');
        const momentsCard = document.getElementById('momentsCard');

        document.body.classList.add('list-restored-view', 'hero-list-entering');
        postView.style.display = 'none';
        postView.classList.remove('hero-enter', 'hero-opening', 'hero-closing', 'show');

        if (header) header.style.display = '';
        if (searchContainer) searchContainer.style.display = '';
        if (momentsCard) momentsCard.style.display = '';
        listEl.classList.add('list-restored');
        listEl.style.display = 'grid';

        const targetCard = findCardForPost(currentPost);
        if (targetCard) {
            activeCardElement = targetCard;
            targetCard.classList.add('is-animating');
        }

        window.scrollTo({ top: listScrollY, behavior: 'instant' });
        void listEl.offsetHeight;

        if (typeof window.refreshScrollAnimations === 'function') {
            window.refreshScrollAnimations(true);
        }

        let targetCardRect = targetCard ? targetCard.getBoundingClientRect() : activeCardRect;
        // 若目标卡片不在当前视口清晰区（如通过直链访问文章后返回，或卡片过于贴近视口边缘），自动将列表定位至卡片居中处
        if (targetCard && targetCardRect && (targetCardRect.bottom < 60 || targetCardRect.top > window.innerHeight * 0.72)) {
            const centeredScrollY = Math.max(0, window.scrollY + targetCardRect.top - (window.innerHeight - targetCardRect.height) * 0.42);
            listScrollY = centeredScrollY;
            window.scrollTo({ top: centeredScrollY, behavior: 'instant' });
            void listEl.offsetHeight;
            if (typeof window.refreshScrollAnimations === 'function') {
                window.refreshScrollAnimations(true);
            }
            targetCardRect = targetCard.getBoundingClientRect();
        }

        const cardTitleEl = targetCard ? targetCard.querySelector('.value') : null;
        const cardDateEl = targetCard ? targetCard.querySelector('.label') : null;
        const cardTitleMetrics = captureTextMetrics(cardTitleEl);
        const cardDateMetrics = captureTextMetrics(cardDateEl);

        // 2. 构建分层 Hero 替身：卡片表面从全屏缩回目标卡片，标题与日期从吸顶栏飞回目标卡片
        document.querySelectorAll('.hero-overlay').forEach(el => el.remove());
        const overlay = document.createElement('div');
        overlay.className = 'hero-overlay expanded';

        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = window.innerHeight;
        const surface = document.createElement('div');
        surface.className = 'hero-surface';
        surface.style.top = '0px';
        surface.style.left = '0px';
        surface.style.width = `${vw}px`;
        surface.style.height = `${vh}px`;
        if (coverUrl) {
            const coverDiv = document.createElement('div');
            coverDiv.className = 'card-cover';
            coverDiv.style.backgroundImage = `url('${coverUrl}')`;
            surface.appendChild(coverDiv);
        }

        const floatingTitle = createFloatingTextElement(
            'hero-floating-title',
            titleText,
            cardTitleMetrics,
            headerTitleMetrics,
            true
        );
        const floatingDate = createFloatingTextElement(
            'hero-floating-date',
            dateText,
            cardDateMetrics,
            headerDateMetrics,
            true
        );

        overlay.appendChild(surface);
        overlay.appendChild(floatingTitle);
        overlay.appendChild(floatingDate);
        document.body.appendChild(overlay);
        document.body.classList.add('hero-open');

        void overlay.offsetHeight;

        // 3. 启动全程单一曲线（0.5s cubic-bezier(0.22, 1, 0.36, 1)）的缩回与标题飞回动画
        requestAnimationFrame(() => {
            overlay.classList.remove('expanded');

            if (!targetCardRect || targetCardRect.width === 0) {
                surface.style.opacity = '0';
            } else {
                surface.style.top = `${targetCardRect.top}px`;
                surface.style.left = `${targetCardRect.left}px`;
                surface.style.width = `${targetCardRect.width}px`;
                surface.style.height = `${targetCardRect.height}px`;
            }

            setFloatingTextState(floatingTitle, cardTitleMetrics, headerTitleMetrics, false);
            setFloatingTextState(floatingDate, cardDateMetrics, headerDateMetrics, false);
        });

        // 4. 替身精准落位至目标卡片后无缝交接
        heroCleanupTimers.push(setTimeout(() => {
            if (activeCardElement) {
                activeCardElement.classList.remove('is-animating');
            }
            overlay.remove();
            document.body.classList.remove('hero-open', 'hero-list-entering');
            isHeroAnimating = false;

            if (callback) callback();
        }, 510));
    } catch (closeErr) {
        console.error("Hero close animation failed, resetting view directly:", closeErr);
        clearHeroTimers();
        isHeroAnimating = false;
        resetBlogView(true);
        if (callback) callback();
    }
}

function getPostMarkdownBlocks() {
    if (!postContent) return [];
    return Array.from(postContent.children).filter(
        el => !el.classList.contains('ai-summary-card') && el.id !== 'comments-container'
    );
}

function captureCurrentPostProgress() {
    if (!postContent || !postView || postView.style.display === 'none') return null;
    const blocks = getPostMarkdownBlocks();
    if (blocks.length === 0) return { ratio: 0, blockIndex: 0, blockOffsetRatio: 0 };

    const scrollY = window.scrollY || window.pageYOffset || 0;
    if (scrollY <= 4) {
        return { ratio: 0, blockIndex: 0, blockOffsetRatio: 0 };
    }

    const vh = window.innerHeight || document.documentElement.clientHeight;
    const postMeta = postView.querySelector('.post-meta');
    const stickyBottom = postMeta ? postMeta.getBoundingClientRect().bottom : 0;
    const refY = stickyBottom + 12;

    const lastBlock = blocks[blocks.length - 1];
    const lastRect = lastBlock.getBoundingClientRect();
    const lastBottomDoc = lastRect.bottom + scrollY;
    const endScrollY = Math.max(0, lastBottomDoc - vh);

    if (endScrollY > 4 && scrollY >= endScrollY - 4) {
        return { ratio: 1, blockIndex: blocks.length - 1, blockOffsetRatio: 1 };
    }

    let blockIndex = 0;
    let blockOffsetRatio = 0;
    for (let i = 0; i < blocks.length; i++) {
        const rect = blocks[i].getBoundingClientRect();
        if (rect.height <= 0 && rect.width <= 0) continue;
        if (rect.bottom > refY) {
            blockIndex = i;
            blockOffsetRatio = (rect.top < refY && rect.height > 0)
                ? Math.max(0, Math.min(1, (refY - rect.top) / rect.height))
                : 0;
            break;
        }
        blockIndex = i;
        blockOffsetRatio = 1;
    }

    const maxPageScroll = Math.max(0, document.documentElement.scrollHeight - vh);
    const ratio = endScrollY > 0
        ? Math.max(0, Math.min(1, scrollY / endScrollY))
        : (maxPageScroll > 0 ? Math.max(0, Math.min(1, scrollY / maxPageScroll)) : 0);
    return { ratio, blockIndex, blockOffsetRatio };
}

function consumePendingPostProgress(post) {
    if (!post) return null;
    let pending = window.__pendingBlogReadingProgress || null;
    if (!pending) {
        try {
            const raw = sessionStorage.getItem('blog_pending_reading_progress');
            if (raw) pending = JSON.parse(raw);
        } catch (e) {}
    }
    if (!pending || !pending.progress) return null;

    const isFresh = !pending.ts || (Date.now() - pending.ts) < 30000;
    const matchesFile = pending.file && post.file && pending.file === post.file;
    const matchesTitle = pending.title && post.title && pending.title === post.title;
    if (!isFresh || (!matchesFile && !matchesTitle)) {
        return null;
    }

    window.__pendingBlogReadingProgress = null;
    try {
        sessionStorage.removeItem('blog_pending_reading_progress');
    } catch (e) {}
    return pending.progress;
}

function applyPostReadingProgress(progress) {
    if (!progress || !postContent || !postView || postView.style.display === 'none') return;
    const ratio = Math.max(0, Math.min(1, Number(progress.ratio) || 0));
    if (ratio <= 0.005) {
        window.scrollTo({ top: 0, behavior: 'instant' });
        return;
    }

    const blocks = getPostMarkdownBlocks();
    if (blocks.length === 0) return;

    const vh = window.innerHeight || document.documentElement.clientHeight;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const postMeta = postView.querySelector('.post-meta');
    const stickyBottom = postMeta ? postMeta.getBoundingClientRect().bottom : 0;
    const refY = stickyBottom + 12;

    const lastBlock = blocks[blocks.length - 1];
    const lastBottomDoc = lastBlock.getBoundingClientRect().bottom + scrollY;
    const endScrollY = Math.max(0, lastBottomDoc - vh + 24);

    if (ratio >= 0.995) {
        window.scrollTo({ top: endScrollY, behavior: 'instant' });
        return;
    }

    const idx = Math.max(0, Math.min(blocks.length - 1, Number(progress.blockIndex) || 0));
    const targetBlock = blocks[idx];
    if (targetBlock && targetBlock.offsetHeight > 0) {
        const rect = targetBlock.getBoundingClientRect();
        const offsetRatio = Math.max(0, Math.min(1, Number(progress.blockOffsetRatio) || 0));
        const targetDocY = scrollY + rect.top + offsetRatio * rect.height;
        const targetScrollY = Math.max(0, Math.min(endScrollY, targetDocY - refY));
        window.scrollTo({ top: targetScrollY, behavior: 'instant' });
    } else {
        window.scrollTo({ top: Math.round(endScrollY * ratio), behavior: 'instant' });
    }
}

function applyPendingProgressOrTop(post, scrollToTopIfNone = false) {
    clearProgressSyncCleanup();
    const pendingProgress = consumePendingPostProgress(post);
    if (!pendingProgress) {
        if (scrollToTopIfNone) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }
        return false;
    }

    applyPostReadingProgress(pendingProgress);

    const incompleteImgs = Array.from(postContent.querySelectorAll('img')).filter(
        img => !img.classList.contains('comment-avatar') && !img.closest('#comments-container') && !img.classList.contains('ai-icon') && !img.complete
    );
    if (incompleteImgs.length > 0) {
        let userInteracted = false;
        const onUserInteract = () => { userInteracted = true; };
        window.addEventListener('wheel', onUserInteract, { passive: true, once: true });
        window.addEventListener('touchstart', onUserInteract, { passive: true, once: true });
        window.addEventListener('keydown', onUserInteract, { passive: true, once: true });
        const onImgDone = () => {
            if (!userInteracted && currentPost === post && postView && postView.style.display !== 'none') {
                applyPostReadingProgress(pendingProgress);
            }
        };
        incompleteImgs.forEach(img => {
            img.addEventListener('load', onImgDone, { once: true });
            img.addEventListener('error', onImgDone, { once: true });
        });
        const timer = setTimeout(clearProgressSyncCleanup, 4000);
        progressSyncCleanup = () => {
            clearTimeout(timer);
            window.removeEventListener('wheel', onUserInteract);
            window.removeEventListener('touchstart', onUserInteract);
            window.removeEventListener('keydown', onUserInteract);
            incompleteImgs.forEach(img => {
                img.removeEventListener('load', onImgDone);
                img.removeEventListener('error', onImgDone);
            });
        };
    }
    return true;
}

window.syncCurrentBlogReadingProgress = function() {
    if (document.body.id !== 'blog-page' || !postView || postView.style.display === 'none' || !currentPost) {
        return false;
    }
    return applyPendingProgressOrTop(currentPost, false);
};

function minimizeCurrentPostToTasks() {
    if (isHeroAnimating || !currentPost) return;
    const multitaskEnabled = typeof window.isMultitaskEnabled === 'function' ? window.isMultitaskEnabled() : true;
    if (!multitaskEnabled) {
        if (typeof showToast === 'function') showToast('请前往设置中开启多任务管理');
        return;
    }

    let modal = document.getElementById('globalModal') || document.querySelector('global-modal');
    if (!modal) {
        modal = document.createElement('global-modal');
        modal.id = 'globalModal';
        document.body.appendChild(modal);
    }

    if (typeof modal.minimizeBlog !== 'function') return;

    const readingProgress = captureCurrentPostProgress();
    const cachedMd = postCache.get(currentPost.file);
    const taskLayer = modal.minimizeBlog({
        title: currentPost.title,
        date: currentPost.date,
        file: currentPost.file,
        cover: currentPost.cover,
        markdown: typeof cachedMd === 'string' ? cachedMd : null,
        readingProgress
    });

    if (!taskLayer) return;

    if (!taskLayer.evictedOnStart && !taskLayer.mergedIntoGroup && typeof showToast === 'function') {
        showToast('已最小化到多任务');
    }
    closePostWithHero(true);
}

// 加载单篇文章（用于直链访问或重试）
function loadPost(post, forceRefresh = false) {
    currentPost = post;
    if (post && post.title) postCache.set(post.title, post);
    postError.style.display = "none";
    postContent.replaceChildren();

    showLoading(true);

    fetchPostMarkdown(post, forceRefresh)
        .then(md => {
            renderPost(post, md);
        })
        .catch(err => {
            console.error("加载文章失败:", err);
            showLoading(false);
            postContent.replaceChildren();
            postError.style.display = "block";
            postView.style.display = "block";
            const header = document.querySelector('header');
            const searchContainer = document.querySelector('.search-container');
            const blogList = document.getElementById('blogList');
            const momentsCard = document.getElementById('momentsCard');
            if (header) header.style.display = 'none';
            if (searchContainer) searchContainer.style.display = 'none';
            if (blogList) blogList.style.display = 'none';
            if (momentsCard) momentsCard.style.display = 'none';
            if (searchEmptyState) searchEmptyState.style.display = 'none';
            if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
            setPostHeaderMeta(post.title, post.date);
        });
}

// 渲染文章正文及统计信息（供直链加载与 Hero 动画共用）
function renderPostBodyContent(post, mdContent) {
    const stats = calculateReadingStats(mdContent);
    setPostHeaderMeta(post.title, post.date, stats);

    try {
        // 处理图片路径，统一接入当前 CDN 线路机制
        const processedMd = mdContent.replace(/!\[(.*?)\]\((.*?)\)/g, (match, alt, src) => {
            const resolvedSrc = typeof getCdnUrl === 'function'
                ? getCdnUrl(src.startsWith('http://') || src.startsWith('https://') ? src : `/blog/${src}`)
                : (src.startsWith('http://') || src.startsWith('https://') ? src : `blog/${src}`);
            return `![${alt}](${resolvedSrc})`;
        });
        
        postContent.innerHTML = marked.parse(processedMd);

        // === 给表格添加滚动容器 ===
        postContent.querySelectorAll('table').forEach(table => {
            const wrapper = document.createElement('div');
            wrapper.className = 'table-wrapper';
            table.parentNode.insertBefore(wrapper, table);
            wrapper.appendChild(table);
        });

        // 创建 AI 摘要容器
        const summaryContainer = document.createElement('div');
        summaryContainer.className = 'ai-summary-card';
        summaryContainer.style.display = 'none';

        if (postContent.firstChild) {
            postContent.insertBefore(summaryContainer, postContent.firstChild);
        } else {
            postContent.appendChild(summaryContainer);
        }

        const cacheKey = `ai_summary_${post.file}`;
        const cachedSummary = sessionStorage.getItem(cacheKey);

        if (cachedSummary) {
            renderAiSummary(summaryContainer, cachedSummary, { animate: false });
        } else {
            renderGenerateButton(summaryContainer, mdContent, cacheKey);
        }

        // 创建评论区容器
        const commentContainer = document.createElement('div');
        commentContainer.id = 'comments-container';
        commentContainer.style.marginTop = '40px';
        postContent.appendChild(commentContainer);

        if (typeof window.initPageComments === 'function') {
            window.initPageComments('comments-container', post.file);
        } else {
            console.warn('Comment system not initialized: initPageComments missing');
        }

        initImageViewer();

        postContent.querySelectorAll('h2').forEach(h2 => {
            h2.classList.add('visible');
        });
        
        // 处理链接跳转
        postContent.querySelectorAll('a').forEach(link => {
            const href = link.getAttribute('href');
            if (href && !href.startsWith('#') && 
                !href.startsWith('http://') && 
                !href.startsWith('https://')) {
                link.setAttribute('href', `blog/${href}`);
            }
            
            if (href && (href.startsWith('http://') || href.startsWith('https://'))) {
                link.setAttribute('target', '_blank');
                link.setAttribute('rel', 'noopener noreferrer');
                
                link.addEventListener('click', (e) => {
                    if (/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream) {
                        e.preventDefault();
                        showIosAlert(href);
                    }
                });
            }
        });
    } catch (err) {
        console.error("Markdown渲染失败:", err);
        postContent.innerHTML = "<p>文章解析错误，请稍后重试</p>";
    }
}

// 渲染文章内容（直链打开或强制刷新）
function renderPost(post, mdContent) {
    document.title = `${post.title} - 缎金SatinAu`;
    const header = document.querySelector('header');
    const searchContainer = document.querySelector('.search-container');
    const blogList = document.getElementById('blogList');
    const emptyState = document.getElementById('emptyState');
    const errorState = document.getElementById('errorState');
    const momentsCard = document.getElementById('momentsCard');
    
    if (header) header.style.display = 'none';
    if (searchContainer) searchContainer.style.display = 'none';
    if (blogList) blogList.style.display = 'none';
    if (momentsCard) momentsCard.style.display = 'none';
    if (emptyState) emptyState.style.display = 'none';
    if (errorState) errorState.style.display = 'none';
    if (searchEmptyState) searchEmptyState.style.display = 'none';
    if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';

    renderPostBodyContent(post, mdContent);

    listEl.style.display = "none";
    postView.classList.remove("hero-opening");
    postView.style.display = "block";
    postView.classList.add("hero-enter", "show");

    showLoading(false);
    applyPendingProgressOrTop(post, true);
}

// 显示/隐藏加载动画
function showLoading(show) {
if (show) {
    window.__pageClaimedLoading = true;
    if (typeof window.showPageLoading === 'function') {
        loader = window.showPageLoading();
    } else if (loader) {
        loader.classList.add("show");
    }
    const nav = document.querySelector('.bottom-nav');
    if (nav) nav.style.pointerEvents = 'auto';
} else {
    if (typeof window.hidePageLoading === 'function') {
        window.hidePageLoading();
    } else if (loader) {
        loader.classList.remove("show");
    }
}
}

// 防抖函数
function debounce(func, wait) {
let timeout;
return function(...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
};
}

/* ========== 博客搜索历史与深度搜索逻辑 ========== */

// 搜索历史管理（存储在 localStorage 中）
function getSearchHistory() {
    try {
        const stored = localStorage.getItem('blog_search_history');
        return stored ? JSON.parse(stored) : [];
    } catch (e) {
        return [];
    }
}

function saveSearchHistory(keyword) {
    if (!keyword) return;
    const trimmed = keyword.trim();
    if (!trimmed) return;

    let history = getSearchHistory();
    history = history.filter(item => item !== trimmed);
    history.unshift(trimmed);
    if (history.length > 15) {
        history = history.slice(0, 15);
    }
    try {
        localStorage.setItem('blog_search_history', JSON.stringify(history));
    } catch (e) {
        console.warn('保存搜索历史失败:', e);
    }
}

function deleteSearchHistoryItem(itemToDelete) {
    let history = getSearchHistory();
    history = history.filter(item => item !== itemToDelete);
    try {
        localStorage.setItem('blog_search_history', JSON.stringify(history));
    } catch (e) {}
}

function clearAllSearchHistory() {
    try {
        localStorage.removeItem('blog_search_history');
    } catch (e) {}
}

// 渲染搜索历史列表
function renderSearchHistory() {
    refreshBlogDomRefs();
    if (!searchHistoryList) return;

    const history = getSearchHistory();
    if (history.length === 0) {
        searchHistoryList.innerHTML = '<div class="search-history-empty">暂无搜索历史</div>';
        if (clearHistoryBtn) clearHistoryBtn.style.display = 'none';
        return;
    }

    if (clearHistoryBtn) clearHistoryBtn.style.display = 'inline-flex';
    searchHistoryList.replaceChildren();

    history.forEach(keyword => {
        const chip = document.createElement('div');
        chip.className = 'history-chip';

        const textSpan = document.createElement('span');
        textSpan.className = 'history-chip-text';
        textSpan.textContent = keyword;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'history-chip-del';
        delBtn.setAttribute('aria-label', `删除搜索历史 ${keyword}`);
        delBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        `;

        delBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            deleteSearchHistoryItem(keyword);
            renderSearchHistory();
        });

        chip.addEventListener('click', () => {
            if (blogSearchInput) {
                blogSearchInput.value = keyword;
            }
            lastSearchQuery = keyword;
            isDeepSearchActive = false; // 每次新搜索都需手动开启
            updateDeepSearchBtnUI();
            saveSearchHistory(keyword);
            executeSearch();
        });

        chip.appendChild(textSpan);
        chip.appendChild(delBtn);
        searchHistoryList.appendChild(chip);
    });
}

// 激活搜索模式（动态卡片模糊缩小消失，搜索框上移，博客卡片隐藏并显示历史）
function activateSearchMode() {
    refreshBlogDomRefs();
    document.body.classList.add('search-active');

    const keyword = blogSearchInput ? blogSearchInput.value.trim() : '';
    if (!keyword) {
        if (listEl) listEl.style.display = 'none';
        if (searchEmptyState) searchEmptyState.style.display = 'none';
        if (searchActions) searchActions.style.display = 'none';
        renderSearchHistory();
        if (searchHistoryContainer) searchHistoryContainer.style.display = 'block';
    } else {
        if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
        executeSearch();
    }
}

// 退出搜索模式
function deactivateSearchMode() {
    refreshBlogDomRefs();
    document.body.classList.remove('search-active');

    if (blogSearchInput) {
        blogSearchInput.value = '';
        blogSearchInput.blur();
    }
    lastSearchQuery = '';
    isDeepSearchActive = false;
    updateDeepSearchBtnUI();

    if (searchClearBtn) searchClearBtn.style.display = 'none';
    if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
    if (searchActions) searchActions.style.display = 'none';
    if (searchEmptyState) searchEmptyState.style.display = 'none';

    if (listEl) {
        listEl.style.display = 'grid';
        const cards = listEl.querySelectorAll('.contact-card');
        cards.forEach(card => {
            card.style.display = '';
            const valueEl = card.querySelector('.value');
            if (valueEl) valueEl.textContent = card.dataset.title || '';
            const snippetEl = card.querySelector('.search-snippet');
            if (snippetEl) snippetEl.remove();
        });
    }

    if (searchStats) searchStats.textContent = '';

    if (typeof window.refreshScrollAnimations === 'function') {
        window.refreshScrollAnimations(false);
    }
}

// 从 Markdown 中提取清洗后的纯文本
function extractPlainTextFromMarkdown(md) {
    if (!md) return '';
    return md
        .replace(/^---[\s\S]*?---\s*/, '')      // 移除 Frontmatter
        .replace(/```[\s\S]*?```/g, ' ')        // 移除多行代码块
        .replace(/`([^`]+)`/g, '$1')             // 行内代码保留纯文本
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ') // 移除图片
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // 链接只保留锚文本
        .replace(/<style[\s\S]*?<\/style>/gi, ' ') // 移除样式块
        .replace(/<script[\s\S]*?<\/script>/gi, ' ') // 移除脚本块
        .replace(/<[^>]+>/g, ' ')                // 移除 HTML 标签
        .replace(/^#+\s+/gm, '')                 // 移除标题井号
        .replace(/^>\s+/gm, '')                  // 移除引用符号
        .replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1') // 移除加粗与倾斜
        .replace(/^[-*_]{3,}\s*$/gm, ' ')        // 移除分割线
        .replace(/\s+/g, ' ')                    // 压缩多余空白
        .trim();
}

// 转义 HTML 字符，防止 XSS
function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// 高亮关键词，保留原始大小写并用主题色 mark 标记
function highlightKeyword(text, keyword) {
    if (!text) return '';
    if (!keyword || !keyword.trim()) return escapeHtml(text);
    
    const escaped = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = text.split(regex);
    return parts.map(part => {
        if (part.toLowerCase() === keyword.trim().toLowerCase()) {
            return `<mark class="search-highlight">${escapeHtml(part)}</mark>`;
        }
        return escapeHtml(part);
    }).join('');
}

// 截取关键词前后一小段文字（默认前 32 字符，后 44 字符）
function extractSnippet(text, keyword, beforeChars = 32, afterChars = 44) {
    if (!text || !keyword) return '';
    const lowerText = text.toLowerCase();
    const lowerKeyword = keyword.toLowerCase().trim();
    const idx = lowerText.indexOf(lowerKeyword);
    if (idx === -1) return '';

    const start = Math.max(0, idx - beforeChars);
    const end = Math.min(text.length, idx + lowerKeyword.length + afterChars);

    let snippet = text.substring(start, end).trim();
    if (start > 0) snippet = '...' + snippet;
    if (end < text.length) snippet = snippet + '...';

    return snippet;
}

// 预加载所有文章正文并提取纯文本缓存
function preloadDeepSearchContent() {
    if (deepContentFetchPromise) return deepContentFetchPromise;
    const unloadedPosts = postsData.filter(p => !postPlainTextCache.has(p.file));
    if (unloadedPosts.length === 0) {
        return Promise.resolve();
    }

    isFetchingDeepContent = true;
    updateDeepSearchBtnUI();
    if (searchStats) searchStats.textContent = '正在读取文章内容...';

    deepContentFetchPromise = Promise.all(
        unloadedPosts.map(post => {
            return fetchPostMarkdown(post)
                .then(md => {
                    postPlainTextCache.set(post.file, extractPlainTextFromMarkdown(md));
                })
                .catch(err => {
                    console.warn(`[深度搜索] 预加载文章失败: ${post.file}`, err);
                    postPlainTextCache.set(post.file, '');
                });
        })
    ).finally(() => {
        isFetchingDeepContent = false;
        deepContentFetchPromise = null;
        updateDeepSearchBtnUI();
    });

    return deepContentFetchPromise;
}

// 更新深度搜索按钮的文案与样式
function updateDeepSearchBtnUI() {
    refreshBlogDomRefs();
    if (!deepSearchToggle) return;
    const labelEl = deepSearchToggle.querySelector('.deep-search-label');
    
    if (isFetchingDeepContent) {
        deepSearchToggle.classList.add('loading');
        if (labelEl) labelEl.textContent = '正在读取文章...';
        deepSearchToggle.setAttribute('aria-pressed', 'true');
        return;
    }
    
    deepSearchToggle.classList.remove('loading');
    if (isDeepSearchActive) {
        deepSearchToggle.classList.add('active');
        deepSearchToggle.setAttribute('aria-pressed', 'true');
        if (labelEl) labelEl.textContent = '深度搜索已开启';
    } else {
        deepSearchToggle.classList.remove('active');
        deepSearchToggle.setAttribute('aria-pressed', 'false');
        if (labelEl) labelEl.textContent = '开启深度搜索';
    }
}

// 执行文章搜索与卡片高亮渲染
function executeSearch() {
    refreshBlogDomRefs();
    if (!listEl) return;

    const rawQuery = blogSearchInput ? blogSearchInput.value : '';
    const keyword = rawQuery.trim();
    const lowerKeyword = keyword.toLowerCase();

    // 控制搜索清空按钮显示
    if (searchClearBtn) {
        searchClearBtn.style.display = keyword ? 'flex' : 'none';
    }

    const cards = listEl.querySelectorAll('.contact-card');

    // 未输入状态
    if (!keyword) {
        // 如果处于激活搜索状态，隐藏文章卡片并显示搜索历史，同时隐藏深度搜索按钮
        if (document.body.classList.contains('search-active')) {
            listEl.style.display = 'none';
            if (searchActions) searchActions.style.display = 'none';
            if (searchEmptyState) searchEmptyState.style.display = 'none';
            renderSearchHistory();
            if (searchHistoryContainer) searchHistoryContainer.style.display = 'block';
        } else {
            listEl.style.display = 'grid';
            if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
            if (searchActions) searchActions.style.display = 'none';
        }

        cards.forEach(card => {
            card.style.display = '';
            const valueEl = card.querySelector('.value');
            if (valueEl) valueEl.textContent = card.dataset.title || '';
            const snippetEl = card.querySelector('.search-snippet');
            if (snippetEl) snippetEl.remove();
        });

        if (searchStats) searchStats.textContent = '';
        if (searchEmptyState) searchEmptyState.style.display = 'none';

        if (typeof window.refreshScrollAnimations === 'function') {
            window.refreshScrollAnimations(false);
        }
        return;
    }

    // 已输入关键词进行搜索
    if (searchHistoryContainer) searchHistoryContainer.style.display = 'none';
    listEl.style.display = 'grid';
    // 开启深度搜索按钮仅在搜索时显示
    if (searchActions) searchActions.style.display = 'flex';

    if (cards.length === 0) return;

    let matchCount = 0;

    cards.forEach(card => {
        const title = card.dataset.title || '';
        const file = card.dataset.file || '';
        const titleMatches = title.toLowerCase().includes(lowerKeyword);
        let contentMatches = false;
        let snippetText = '';

        if (isDeepSearchActive) {
            const plainContent = postPlainTextCache.get(file) || '';
            if (plainContent) {
                snippetText = extractSnippet(plainContent, keyword);
                contentMatches = !!snippetText;
            }
        }

        const isMatch = isDeepSearchActive ? (titleMatches || contentMatches) : titleMatches;

        if (isMatch) {
            matchCount++;
            card.style.display = '';

            // 更新标题高亮（标记主题色）
            const valueEl = card.querySelector('.value');
            if (valueEl) {
                if (titleMatches) {
                    valueEl.innerHTML = highlightKeyword(title, keyword);
                } else {
                    valueEl.textContent = title;
                }
            }

            // 更新正文摘要高亮（深度搜索开启且内容匹配时截取前后一小段并标记主题色）
            const textContainer = card.querySelector('.text');
            if (textContainer) {
                let snippetEl = textContainer.querySelector('.search-snippet');
                if (isDeepSearchActive && contentMatches) {
                    if (!snippetEl) {
                        snippetEl = document.createElement('div');
                        snippetEl.className = 'search-snippet';
                        const labelEl = textContainer.querySelector('.label');
                        if (labelEl) {
                            textContainer.insertBefore(snippetEl, labelEl);
                        } else {
                            textContainer.appendChild(snippetEl);
                        }
                    }
                    snippetEl.innerHTML = highlightKeyword(snippetText, keyword);
                    snippetEl.style.display = '';
                } else if (snippetEl) {
                    snippetEl.remove();
                }
            }
        } else {
            card.style.display = 'none';
        }
    });

    // 统计提示与空状态
    if (matchCount > 0) {
        if (searchStats) {
            searchStats.textContent = isDeepSearchActive 
                ? `深度搜索找到 ${matchCount} 篇` 
                : `找到 ${matchCount} 篇文章`;
        }
        if (searchEmptyState) searchEmptyState.style.display = 'none';
    } else {
        if (searchStats) {
            searchStats.textContent = isDeepSearchActive ? '未找到相关内容' : '未找到相关文章';
        }
        if (searchEmptyState) {
            searchEmptyState.style.display = 'block';
            if (searchEmptyMsg) {
                searchEmptyMsg.textContent = isDeepSearchActive 
                    ? `深度搜索未找到与“${keyword}”相关的文章内容`
                    : `未找到标题包含“${keyword}”的文章，可尝试开启深度搜索`;
            }
            if (searchEmptyDeepBtn) {
                searchEmptyDeepBtn.style.display = isDeepSearchActive ? 'none' : 'inline-flex';
            }
        }
    }

    if (typeof window.refreshScrollAnimations === 'function') {
        window.refreshScrollAnimations(false);
    }
}

// 关闭右上角多功能区弹出菜单
function closePostTopActionsMenu() {
    const container = document.getElementById('postTopActions');
    const toggle = document.getElementById('postActionsToggle');
    if (container) container.classList.remove('menu-open');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
}
window.closePostTopActionsMenu = closePostTopActionsMenu;

// 初始化按钮事件监听
function initBlogButtons() {
    // 右上角多功能区折叠菜单开关（移动端与窄桌面端）
    const postTopActions = document.getElementById('postTopActions');
    const postActionsToggle = document.getElementById('postActionsToggle');
    if (postActionsToggle && postTopActions && !postActionsToggle.dataset.bound) {
        postActionsToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = postTopActions.classList.toggle('menu-open');
            postActionsToggle.setAttribute('aria-expanded', String(isOpen));
            if (isOpen) {
                if (typeof window.closeMoreMenu === 'function') window.closeMoreMenu();
                if (typeof window.closeNotifyMenu === 'function') window.closeNotifyMenu();
                if (typeof window.closeMobileMoreMenu === 'function') window.closeMobileMoreMenu();
            }
        });
        postActionsToggle.dataset.bound = "true";
    }

    if (!document.documentElement.dataset.postTopActionsDocBound) {
        document.addEventListener('click', (e) => {
            const container = document.getElementById('postTopActions');
            if (!container || !container.classList.contains('menu-open')) return;
            if (!container.contains(e.target)) {
                closePostTopActionsMenu();
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closePostTopActionsMenu();
            }
        });
        window.addEventListener('resize', () => {
            if (window.innerWidth >= 900) {
                closePostTopActionsMenu();
            }
        });
        document.documentElement.dataset.postTopActionsDocBound = "true";
    }

    // 返回顶部按钮
    const backToTopBtn = document.getElementById('backToTopBtn');
    if (backToTopBtn && !backToTopBtn.dataset.bound) {
        backToTopBtn.addEventListener('click', () => {
            closePostTopActionsMenu();
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
        backToTopBtn.dataset.bound = "true";
    }

    const shareBtn = document.getElementById('shareArticleBtn');
    if (shareBtn && !shareBtn.dataset.bound) {
        shareBtn.addEventListener('click', (e) => {
            handleShare(e);
            closePostTopActionsMenu();
        });
        shareBtn.dataset.bound = "true";
    }

    // 搜索输入框与事件绑定
    const searchInput = document.getElementById('blogSearchInput');
    if (searchInput && !searchInput.dataset.bound) {
        // 点击/聚焦搜索框激活搜索模式
        searchInput.addEventListener('focus', activateSearchMode);
        searchInput.addEventListener('click', activateSearchMode);

        const debouncedSearch = debounce(() => {
            const raw = searchInput.value;
            const trimmed = raw.trim();
            // 每次输入新关键词，深度搜索状态重置，需手动再次开启
            if (trimmed !== lastSearchQuery) {
                isDeepSearchActive = false;
                updateDeepSearchBtnUI();
                lastSearchQuery = trimmed;
            }
            executeSearch();
        }, 150);

        searchInput.addEventListener('input', debouncedSearch);

        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                if (e.isComposing || e.keyCode === 229) return;
                const val = searchInput.value.trim();
                if (val) {
                    saveSearchHistory(val);
                }
            } else if (e.key === 'Escape') {
                deactivateSearchMode();
            }
        });
        searchInput.dataset.bound = "true";
    }

    // 搜索清空按钮
    const clearBtn = document.getElementById('searchClearBtn');
    if (clearBtn && !clearBtn.dataset.bound) {
        clearBtn.addEventListener('click', () => {
            if (blogSearchInput) {
                blogSearchInput.value = '';
                blogSearchInput.focus();
            }
            lastSearchQuery = '';
            isDeepSearchActive = false;
            updateDeepSearchBtnUI();
            executeSearch();
        });
        clearBtn.dataset.bound = "true";
    }

    // 搜索取消按钮
    const cancelBtn = document.getElementById('searchCancelBtn');
    if (cancelBtn && !cancelBtn.dataset.bound) {
        cancelBtn.addEventListener('click', (e) => {
            e.preventDefault();
            deactivateSearchMode();
        });
        cancelBtn.dataset.bound = "true";
    }

    // 开启深度搜索按钮
    const deepToggle = document.getElementById('deepSearchToggle');
    if (deepToggle && !deepToggle.dataset.bound) {
        deepToggle.addEventListener('click', () => {
            isDeepSearchActive = !isDeepSearchActive;
            updateDeepSearchBtnUI();

            const currentKeyword = blogSearchInput ? blogSearchInput.value.trim() : '';
            if (currentKeyword) {
                saveSearchHistory(currentKeyword);
            }

            if (isDeepSearchActive) {
                // 开启深度搜索：读取并搜索所有博客文字内的内容
                preloadDeepSearchContent().then(() => {
                    executeSearch();
                });
            } else {
                executeSearch();
            }
        });
        deepToggle.dataset.bound = "true";
    }

    // 空状态下的开启深度搜索按钮
    const emptyDeepBtn = document.getElementById('searchEmptyDeepBtn');
    if (emptyDeepBtn && !emptyDeepBtn.dataset.bound) {
        emptyDeepBtn.addEventListener('click', () => {
            if (!isDeepSearchActive && deepSearchToggle) {
                deepSearchToggle.click();
            }
        });
        emptyDeepBtn.dataset.bound = "true";
    }

    // 清空全部搜索历史按钮
    const clearHistoryBtnEl = document.getElementById('clearHistoryBtn');
    if (clearHistoryBtnEl && !clearHistoryBtnEl.dataset.bound) {
        clearHistoryBtnEl.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            clearAllSearchHistory();
            renderSearchHistory();
        });
        clearHistoryBtnEl.dataset.bound = "true";
    }

    // 点击空白区域时退出搜索模式（未输入关键词且未处于文章详情页时）
    if (!document.documentElement.dataset.searchDocBound) {
        document.addEventListener('click', (e) => {
            if (!document.body.classList.contains('search-active')) return;
            if (postView && postView.style.display !== 'none') return;
            const searchContainer = document.querySelector('.search-container');
            const isInsideSearch = searchContainer && searchContainer.contains(e.target);
            if (!isInsideSearch) {
                const keyword = blogSearchInput ? blogSearchInput.value.trim() : '';
                if (!keyword) {
                    deactivateSearchMode();
                }
            }
        });
        document.documentElement.dataset.searchDocBound = "true";
    }
}

function handleShare(e) {
  // 1. 获取文章信息
  const title = postTitle ? postTitle.textContent.trim() : '未命名文章';
  
  // 从 postDate 获取日期 (格式: "2024-01-01 · 1200字")
  let date = '';
  if (postDate && postDate.textContent) {
     date = postDate.textContent.split('·')[0].trim();
  }

  // 获取纯文本摘要（排除 AI 摘要卡片和评论区内容）
  let plainText = '';
  if (postContent) {
    const contentClone = postContent.cloneNode(true);
    contentClone.querySelectorAll('.ai-summary-card, #comments-container, script, style').forEach(el => el.remove());
    plainText = contentClone.innerText || contentClone.textContent || '';
  }
  // 清理多余空白与换行
  plainText = plainText.replace(/\s+/g, ' ').trim(); 

  // 获取当前 URL
  const url = window.location.href;

  // 2. 调用 GlobalModal 生成分享卡片（不使用 Hero 动画）
  const modal = document.getElementById('globalModal');
  if (modal && modal.share) {
    modal.share(title, plainText, url, date);
  } else {
    // 降级处理：如果没有加载 html2canvas 或 modal 异常，直接复制链接
    const tempInput = document.createElement('input');
    document.body.appendChild(tempInput);
    tempInput.value = url;
    tempInput.select();
    document.execCommand('copy');
    document.body.removeChild(tempInput);
    if(typeof showToast === 'function') showToast('已复制文章链接');
    else alert('已复制链接');
  }
}

function initImageViewer() {
    // 销毁已存在的viewer实例（如果有）
    if (window.imageViewer) {
        window.imageViewer.destroy();
        window.imageViewer = null;
    }
    
    // 排除评论头像 (.comment-avatar) 和评论区容器 (#comments-container) 内的图片
    const validImages = Array.from(postContent.querySelectorAll('img')).filter(img => {
        return !img.classList.contains('comment-avatar') && 
               !img.closest('#comments-container') &&
               !img.classList.contains('ai-icon'); // 如果有 AI 摘要图标也排除
    });

    // 如果文章本身没有图片，直接返回，不初始化 Viewer
    if (validImages.length === 0) return;
    
    if (typeof window.syncViewerOpenToHtml === 'function') {
        window.syncViewerOpenToHtml();
    }

    // 为图片容器初始化查看器
    window.imageViewer = new Viewer(postContent, {
        filter: function(image) {
            // 返回 false 表示不进入查看器列表
            return !image.classList.contains('comment-avatar') && 
                   !image.closest('#comments-container') &&
                   !image.classList.contains('ai-icon');
        },
        title: function(img) {
            const articleTitle = postTitle?.textContent || img?.alt || '';
            const width = img.naturalWidth || (window.imageViewer && window.imageViewer.imageData ? window.imageViewer.imageData.naturalWidth : 0);
            const height = img.naturalHeight || (window.imageViewer && window.imageViewer.imageData ? window.imageViewer.imageData.naturalHeight : 0);
            return width && height ? `${articleTitle} (${width} × ${height})` : articleTitle;
        },
        backdrop: true,
        toolbar: true,
        navbar: true,
        tooltip: true,
        movable: true,
        zoomable: true,
        rotatable: true,
        scalable: true,
        transition: true,
        fullscreen: true,
        keyboard: true,
        className: 'viewer-custom',
        play: function() {
            window.imageViewer?.viewer?.classList.add('viewer-playing');
        },
        stop: function() {
            window.imageViewer?.viewer?.classList.remove('viewer-playing');
        }
    });
}

// 初始化博客页面
document.addEventListener('DOMContentLoaded', initBlog);

function calculateReadingStats(mdText) {
  const chineseCount = (mdText.match(/[\u4e00-\u9fa5]/g) || []).length;
  const englishCount = (mdText.match(/[a-zA-Z]+/g) || []).length;

  const totalCount = chineseCount + englishCount;

  // 阅读时长中文按 300字/分钟 英文按 200词/分钟
  const readingMinutes = Math.max(
    Math.ceil(chineseCount / 300),
    Math.ceil(englishCount / 200)
  );

  return `${totalCount} 字 · 约 ${readingMinutes} 分钟`;
}

/* ========== AI Summary Helper Functions (Gemini Style) ========== */

const GEMINI_SPARKLE_SVG = `
  <svg class="gemini-sparkle" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="geminiSparkleGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#4285F4"/>
        <stop offset="52%" stop-color="#9B72CB"/>
        <stop offset="100%" stop-color="#D96570"/>
      </linearGradient>
    </defs>
    <path d="M12 1.5C12.35 7.2 16.8 11.65 22.5 12C16.8 12.35 12.35 16.8 12 22.5C11.65 16.8 7.2 12.35 1.5 12C7.2 11.65 11.65 7.2 12 1.5Z" fill="url(#geminiSparkleGrad)"/>
  </svg>
`;

function renderAiSummary(container, text, { animate = true } = {}) {
    if (container._streamTimer) {
        clearTimeout(container._streamTimer);
        container._streamTimer = null;
    }

    const cleanSummary = String(text || '').trim();
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shouldAnimate = animate && !reduceMotion;
    const prevWrap = container.querySelector('.gemini-body-wrap');
    const startHeight = prevWrap ? prevWrap.getBoundingClientRect().height : 0;

    container.style.display = 'block';
    container.classList.remove('is-thinking', 'is-collapsed', 'is-done');
    container.classList.toggle('is-streaming', shouldAnimate);
    container.classList.toggle('is-done', !shouldAnimate);

    container.innerHTML = `
        <div class="gemini-header">
            <div class="gemini-title-group">
                ${GEMINI_SPARKLE_SVG}
                <span class="gemini-title">AI 摘要</span>
                <span class="gemini-badge">Gemini</span>
            </div>
            <div class="gemini-actions" style="${shouldAnimate ? 'opacity:0;pointer-events:none;transition:opacity 0.25s ease;' : ''}">
                <button type="button" class="gemini-icon-btn gemini-copy-btn" title="复制摘要" aria-label="复制摘要">
                    <svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
                <button type="button" class="gemini-icon-btn gemini-toggle-btn" title="收起摘要" aria-label="收起或展开摘要" aria-expanded="true">
                    <svg viewBox="0 0 24 24"><polyline points="18 15 12 9 6 15"/></svg>
                </button>
            </div>
        </div>
        <div class="gemini-body-wrap">
            <div class="ai-content"></div>
        </div>
    `;

    const bodyWrap = container.querySelector('.gemini-body-wrap');
    const contentBox = container.querySelector('.ai-content');
    const actionsEl = container.querySelector('.gemini-actions');
    const copyBtn = container.querySelector('.gemini-copy-btn');
    const toggleBtn = container.querySelector('.gemini-toggle-btn');

    copyBtn.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(cleanSummary);
            if (typeof showToast === 'function') showToast('已复制 AI 摘要');
        } catch {
            if (typeof showToast === 'function') showToast('复制失败，请手动选中复制');
        }
    });

    toggleBtn.addEventListener('click', () => {
        const willCollapse = !container.classList.contains('is-collapsed');
        if (willCollapse) {
            bodyWrap.style.height = `${bodyWrap.scrollHeight}px`;
            void bodyWrap.offsetHeight;
            container.classList.add('is-collapsed');
            bodyWrap.style.height = '0px';
            toggleBtn.setAttribute('aria-expanded', 'false');
            toggleBtn.title = '展开摘要';
        } else {
            container.classList.remove('is-collapsed');
            bodyWrap.style.height = `${contentBox.scrollHeight}px`;
            toggleBtn.setAttribute('aria-expanded', 'true');
            toggleBtn.title = '收起摘要';
            const onEnd = (e) => {
                if (e.propertyName === 'height' && !container.classList.contains('is-collapsed')) {
                    bodyWrap.style.height = 'auto';
                }
            };
            bodyWrap.addEventListener('transitionend', onEnd, { once: true });
        }
    });

    if (!shouldAnimate) {
        contentBox.textContent = cleanSummary;
        bodyWrap.style.height = 'auto';
        return;
    }

    bodyWrap.style.height = `${startHeight}px`;
    streamSummaryText(container, bodyWrap, contentBox, cleanSummary, () => {
        container.classList.remove('is-streaming');
        container.classList.add('is-done');
        actionsEl.style.opacity = '1';
        actionsEl.style.pointerEvents = 'auto';
    });
}

function streamSummaryText(container, bodyWrap, contentEl, text, onComplete) {
    contentEl.replaceChildren();

    let chars;
    if (window.Intl && Intl.Segmenter) {
        const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
        chars = Array.from(segmenter.segment(text), s => s.segment);
    } else {
        chars = [...text];
    }

    let cursor = 0;
    let lastHeight = parseFloat(bodyWrap.style.height) || 0;
    const chunkSize = 2;
    const intervalMs = 26;

    const syncHeight = () => {
        const nextHeight = contentEl.scrollHeight;
        if (nextHeight !== lastHeight) {
            lastHeight = nextHeight;
            bodyWrap.style.height = `${nextHeight}px`;
        }
    };

    const tick = () => {
        if (!container.isConnected) return;

        const slice = chars.slice(cursor, cursor + chunkSize).join('');
        cursor += chunkSize;

        if (slice) {
            const span = document.createElement('span');
            span.className = 'gemini-chunk';
            span.textContent = slice;
            contentEl.appendChild(span);
            syncHeight();
        }

        if (cursor < chars.length) {
            container._streamTimer = setTimeout(tick, intervalMs);
        } else {
            container._streamTimer = setTimeout(() => {
                if (!container.isConnected) return;
                contentEl.textContent = text;
                bodyWrap.style.height = 'auto';
                container._streamTimer = null;
                if (typeof onComplete === 'function') onComplete();
            }, 320);
        }
    };

    requestAnimationFrame(tick);
}

function renderGenerateButton(container, rawMarkdown, cacheKey) {
    container.style.display = 'block';
    container.classList.remove('is-thinking', 'is-streaming', 'is-done', 'is-collapsed');

    container.innerHTML = `
        <div class="gemini-header">
            <div class="gemini-title-group">
                ${GEMINI_SPARKLE_SVG}
                <span class="gemini-title">文章摘要</span>
                <span class="gemini-badge">Gemini</span>
            </div>
            <div class="gemini-actions">
                <button type="button" class="ai-generate-btn">生成摘要</button>
            </div>
        </div>
        <div class="gemini-body-wrap"></div>
    `;

    const btn = container.querySelector('.ai-generate-btn');
    const titleGroup = container.querySelector('.gemini-title-group');
    const bodyWrap = container.querySelector('.gemini-body-wrap');

    const startGenerate = async () => {
        container.classList.add('is-thinking');
        btn.style.display = 'none';

        const badge = titleGroup.querySelector('.gemini-badge');
        if (badge) badge.style.display = 'none';
        let statusEl = titleGroup.querySelector('.gemini-status-text');
        if (!statusEl) {
            statusEl = document.createElement('span');
            statusEl.className = 'gemini-status-text';
            titleGroup.appendChild(statusEl);
        }
        statusEl.textContent = 'Gemini 正在阅读文章…';

        bodyWrap.innerHTML = `
            <div class="gemini-skeleton">
                <div class="gemini-skeleton-bar"></div>
                <div class="gemini-skeleton-bar"></div>
            </div>
        `;
        requestAnimationFrame(() => {
            bodyWrap.style.height = `${bodyWrap.scrollHeight}px`;
        });

        try {
            const cleanText = rawMarkdown
                .replace(/!\[.*?\]\(.*?\)/g, '')
                .replace(/[#*`\[\]()]/g, '')
                .substring(0, 10000);

            const WORKER_URL = "/api/ai/v1/blog/summary";
            const response = await fetch(WORKER_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: cleanText })
            });

            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || '请求失败');
            }

            const summary = data.summary;
            sessionStorage.setItem(cacheKey, summary);
            renderAiSummary(container, summary, { animate: true });
        } catch (err) {
            console.error('AI Summary Error:', err);
            container.classList.remove('is-thinking');
            if (statusEl) statusEl.remove();
            if (badge) badge.style.display = '';
            btn.style.display = '';
            btn.textContent = '重试';

            bodyWrap.innerHTML = `
                <div class="gemini-error-row">
                    <span>暂时无法生成摘要，请检查网络后重试</span>
                </div>
            `;
            bodyWrap.style.height = `${bodyWrap.scrollHeight}px`;

            if (typeof showToast === 'function') {
                showToast('AI 摘要生成失败，请重试');
            }
        }
    };

    btn.addEventListener('click', startGenerate);
}