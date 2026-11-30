/* ============================================================
   兰博设计摊 · 共用外壳（侧栏 + 顶栏）
   7 页通过 <body data-page="..."> 声明当前页，集中管理高亮
   节点结构与配色取自 Ardot 设计稿
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 主题：日间 / 夜间（默认日间） ---------- */
  var THEME_KEY = 'lambo-theme';
  function readTheme() {
    try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'; }
    catch (e) { return 'light'; }
  }
  function applyTheme(theme) {
    var changed = document.documentElement.getAttribute('data-theme') !== theme;
    document.documentElement.setAttribute('data-theme', theme);
    // 通知页面内组件（如图标库默认色）随主题同步
    if (changed) {
      document.dispatchEvent(new CustomEvent('lambo:themechange', { detail: { theme: theme } }));
    }
    var btn = document.querySelector('.theme-toggle');
    if (btn) {
      var dark = theme === 'dark';
      btn.setAttribute('aria-label', dark ? '切换到日间模式' : '切换到夜间模式');
      btn.setAttribute('title', '当前：' + (dark ? '夜间' : '日间') + '模式');
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    }
  }
  // 脚本一加载即应用，缩短已选夜间用户的主题闪烁；首次访问默认日间
  applyTheme(readTheme());

  var THEME_SVG = {
    sun: '<svg viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="3.1" stroke="currentColor" stroke-width="1.5"/><path d="M10 2.2v1.8M10 16v1.8M2.2 10H4M16 10h1.8M4.5 4.5l1.3 1.3M14.2 14.2l1.3 1.3M15.5 4.5l-1.3 1.3M5.8 14.2l-1.3 1.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    moon: '<svg viewBox="0 0 20 20" fill="none"><path d="M16.7 12.9A7 7 0 0 1 7.1 3.3 7 7 0 1 0 16.7 12.9Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  };
  function themeToggleHtml() {
    return '<button class="theme-toggle" type="button" aria-label="切换主题" title="切换日间/夜间模式">' +
      '<span class="theme-toggle__seg theme-toggle__seg--sun" aria-hidden="true">' + THEME_SVG.sun + '</span>' +
      '<span class="theme-toggle__seg theme-toggle__seg--moon" aria-hidden="true">' + THEME_SVG.moon + '</span>' +
      '</button>';
  }
  function bindThemeToggle() {
    var btn = document.querySelector('.theme-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    });
  }

  var ICON = 'assets/icons/';
  // 侧栏图标内联 SVG：统一用 currentColor，激活时自动继承菜单文字的荧光绿，零色差
  var NAV_SVG = {
    'i-bookmark.svg': '<svg viewBox="0 0 18 18" fill="none"><path d="M4.4 2.4h9.2a1 1 0 0 1 1 1v12.2L9 12.1l-5.6 3.5V3.4a1 1 0 0 1 1-1Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    'i-resource.svg': '<svg viewBox="0 0 18 18" fill="none"><path d="M2.6 5.4 9 2.2l6.4 3.2L9 8.6 2.6 5.4Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M2.6 9 9 12.2 15.4 9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.6 12.4 9 15.6l6.4-3.2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'i-kb.svg': '<svg viewBox="0 0 18 18"><path fill="currentColor" transform="matrix(1 0 0 1 3 2.625)" d="M3.75 -0.675Q4.8022 -0.675 5.6605 -0.3746Q5.8463 -0.3096 6 -0.2409Q6.1537 -0.3096 6.3395 -0.3746Q7.1978 -0.675 8.25 -0.675Q9.7508 -0.675 11.1542 -0.274Q11.8708 -0.0693 12.3019 0.1463Q12.4748 0.2305 12.5742 0.3951Q12.677 0.5577 12.675 0.75L12.675 12Q12.6751 12.0786 12.6569 12.1551Q12.6389 12.2316 12.6037 12.3019Q12.4845 12.5586 12.2135 12.6404Q11.9476 12.7376 11.6981 12.6037Q11.3792 12.4443 10.7833 12.274Q9.5617 11.925 8.25 11.925Q7.4272 11.925 6.7855 12.1496Q6.4983 12.2501 6.3871 12.328Q6.2137 12.453 6 12.45Q5.7863 12.453 5.6129 12.328Q5.5017 12.2501 5.2145 12.1496Q4.5728 11.925 3.75 11.925Q2.4383 11.925 1.2167 12.274Q0.6208 12.4443 0.3019 12.6037Q0.2316 12.6389 0.1551 12.6569Q0.0786 12.6751 0 12.675Q-0.283 12.6831 -0.4773 12.4773Q-0.6831 12.283 -0.675 12L-0.675 0.75Q-0.677 0.5577 -0.5742 0.3951Q-0.4748 0.2305 -0.3019 0.1463Q0.1292 -0.0693 0.8458 -0.274Q2.2492 -0.675 3.75 -0.675ZM3.75 0.675Q2.4383 0.675 1.2167 1.024Q0.9089 1.112 0.675 1.197L0.675 11.0262Q0.7583 11.001 0.8458 10.976Q2.2492 10.575 3.75 10.575Q4.8022 10.575 5.6605 10.8754Q5.8463 10.9404 6 11.0091Q6.1537 10.9404 6.3395 10.8754Q7.1978 10.575 8.25 10.575Q9.7508 10.575 11.1542 10.976Q11.2417 11.001 11.325 11.0262L11.325 1.197Q11.0911 1.112 10.7833 1.024Q9.5617 0.675 8.25 0.675Q7.4272 0.675 6.7855 0.8996Q6.4983 1.0001 6.3871 1.078Q6.2137 1.203 6 1.2Q5.7863 1.203 5.6129 1.078Q5.5017 1.0001 5.2145 0.8996Q4.5728 0.675 3.75 0.675Z"/><rect fill="currentColor" transform="matrix(1 0 0 1 9 3.15)" x="-0.675" width="1.35" height="11.25"/></svg>',
    'i-image.svg': '<svg viewBox="0 0 19 19" fill="none"><rect x="2.4" y="3.2" width="14.3" height="12.7" rx="1.6" stroke="currentColor" stroke-width="1.4"/><circle cx="6.5" cy="7.1" r="1.5" stroke="currentColor" stroke-width="1.4"/><path d="M3.2 13L8 9.5L12 12L15 10V14.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    'i-toolbox.svg': '<svg viewBox="0 0 18 18" fill="none"><rect x="1.6" y="3.4" width="14.8" height="11.2" rx="1.6" stroke="currentColor" stroke-width="1.3"/><path d="M6.4 3.4V2.2a1 1 0 0 1 1-1h3.2a1 1 0 0 1 1 1v1.2" stroke="currentColor" stroke-width="1.3"/><path d="M1.6 7.4h14.8" stroke="currentColor" stroke-width="1.3"/><path d="M7.4 7.4v1.8h3.2V7.4" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    'i-works.svg': '<svg viewBox="0 0 18 18"><rect fill="none" stroke="currentColor" stroke-width="1.35" transform="matrix(1 0 0 1 2.25 2.25)" width="5.625" height="5.625"/><rect fill="none" stroke="currentColor" stroke-width="1.35" transform="matrix(1 0 0 1 10.125 2.25)" width="5.625" height="5.625"/><rect fill="none" stroke="currentColor" stroke-width="1.35" transform="matrix(1 0 0 1 2.25 10.125)" width="5.625" height="5.625"/><rect fill="none" stroke="currentColor" stroke-width="1.35" transform="matrix(1 0 0 1 10.125 10.125)" width="5.625" height="5.625"/></svg>',
    'i-about.svg': '<svg viewBox="0 0 18 18"><circle fill="none" stroke="currentColor" stroke-width="1.35" transform="matrix(1 0 0 1 6.375 3.375)" cx="2.625" cy="2.625" r="2.625"/><path fill="currentColor" transform="matrix(1 0 0 1 3.375 10.5)" d="M-0.675 4.5Q-0.675 2.1843 1.2473 0.7028Q3.0353 -0.675 5.625 -0.675Q8.2147 -0.675 10.0027 0.7028Q11.925 2.1843 11.925 4.5Q11.9331 4.783 11.7273 4.9773Q11.533 5.1831 11.25 5.175Q10.967 5.1831 10.7727 4.9773Q10.5669 4.783 10.575 4.5Q10.575 2.8483 9.1786 1.7722Q7.7549 0.675 5.625 0.675Q3.4951 0.675 2.0714 1.7722Q0.675 2.8483 0.675 4.5Q0.6831 4.783 0.4773 4.9773Q0.283 5.1831 0 5.175Q-0.283 5.1831 -0.4773 4.9773Q-0.6831 4.783 -0.675 4.5Z"/></svg>',
    'i-contact.svg': '<svg viewBox="0 0 18 18"><rect fill="none" stroke="currentColor" stroke-width="1.35" transform="matrix(1 0 0 1 2.25 3.75)" width="13.5" height="10.5" rx="1.125" ry="1.125"/><path fill="currentColor" transform="matrix(1 0 0 1 2.625 4.875)" d="M0.41 -0.5362L6.375 4.0253L12.34 -0.5362L13.16 0.5362L6.785 5.4112Q6.6048 5.5539 6.375 5.55Q6.1452 5.5539 5.965 5.4112L-0.41 0.5362L0.41 -0.5362Z"/></svg>'
  };
  var MENU = [
    { key: 'bookmarks',  label: '网站收藏', icon: 'i-bookmark.svg', href: 'bookmarks.html' },
    { key: 'kb',      label: '知识库',   icon: 'i-kb.svg',      href: 'knowledge.html',
      children: [
        { label: '摘录', href: 'knowledge.html#zhailu' },
        { label: '原创', href: 'original.html#yuanchuang' }
      ] },
    { key: 'images',  label: '图片收藏', icon: 'i-image.svg',   href: 'images.html' },
    { key: 'resources', label: '资源库', icon: 'i-resource.svg', href: 'resources.html',
      children: [
        { label: '软件资源', href: 'software.html' },
        { label: '插件资源', href: 'plugin.html' },
        { label: '图标资源', href: 'icon.html' }
      ] },
    { key: 'toolbox',    label: '工具箱',   icon: 'i-toolbox.svg',  href: 'toolbox.html' },
    { key: 'works',   label: '作品集',   icon: 'i-works.svg',   href: 'works.html' },
    { key: 'about',   label: '关于我',   icon: 'i-about.svg',   href: 'about.html' },
    { key: 'contact', label: '联系我', icon: 'i-contact.svg', href: 'contact.html' }
  ];

  // 各 page 对应的激活菜单 + 面包屑末级
  var PAGE_MAP = {
    works:       { active: 'works',   crumb: '作品集' },
    'work-detail': { active: 'works', crumb: '作品集' },
    kb:          { active: 'kb',      crumb: '知识库' },
    'kb-detail': { active: 'kb',      crumb: '知识库' },
    resources:   { active: 'resources', crumb: '资源库' },
    software:    { active: 'resources', crumb: '软件资源' },
    plugin:      { active: 'resources', crumb: '插件资源' },
    icon:        { active: 'resources', crumb: '资源库 / 图标资源' },
    original:      { active: 'kb',    crumb: '原创' },
    'original-ui': { active: 'kb',    crumb: '原创' },
    'original-side': { active: 'kb',  crumb: '原创' },
    'original-ai': { active: 'kb',    crumb: '原创' },
    toolbox:     { active: 'toolbox',   crumb: '工具箱' },
    'word-counter': { active: 'toolbox', crumb: '工具箱 / 字数统计' },
    'ratio-converter': { active: 'toolbox', crumb: '工具箱 / 比例换算' },
    'image-editor': { active: 'toolbox', crumb: '工具箱 / 图片编辑' },
    images:      { active: 'images',    crumb: '图片收藏' },
    bookmarks:   { active: 'bookmarks', crumb: '网站收藏' },
    search:      { active: '',         crumb: '搜索结果' },
    about:       { active: 'about',   crumb: '关于我' },
    contact:     { active: 'contact', crumb: '联系我' }
  };

  function el(html) {
    var t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstChild;
  }

  // 二级菜单高亮：按目标页面文件 + hash 判定（软件/插件已是独立页面）
  function subIsActive(href) {
    var target = String(href || '').split('#');
    var file = target[0];
    var targetHash = target[1] ? '#' + target[1] : '';
    var currentFile = window.location.pathname.split('/').pop() || 'index.html';
    if (file !== currentFile) return false;
    return targetHash ? window.location.hash === targetHash : !window.location.hash;
  }

  function buildSidebar(active) {
    var navHtml = MENU.map(function (m) {
      var on = m.key === active;
      var hasChildren = !!(m.children && m.children.length);
      var item = '<a class="nav__item' + (on ? ' is-active' : '') + (hasChildren ? ' nav__item--group' : '') + '" href="' + m.href + '"' +
        (on ? ' aria-current="page"' : '') + (hasChildren ? ' tabindex="-1"' : '') + '>' +
        (on ? '<span class="nav__indicator"></span>' : '') +
        '<span class="nav__icon">' + (NAV_SVG[m.icon] || '') + '</span>' +
        '<span class="nav__label">' + m.label + '</span>' +
        '</a>';
      if (m.children && m.children.length) {
        var sub = m.children.map(function (c) {
          var subOn = subIsActive(c.href);
          return '<a class="nav__subitem' + (subOn ? ' is-active' : '') + '" href="' + c.href + '">' +
            '<span class="nav__subdot"></span><span class="nav__sublabel">' + c.label + '</span></a>';
        }).join('');
        item += '<div class="nav__sub">' + sub + '</div>';
      }
      return item;
    }).join('');

    return el(
      '<aside class="sidebar" aria-label="主导航">' +
        '<div class="sidebar__logo">' +
          '<span class="logo-mark"><img src="' + ICON + 'logo.svg" alt="兰博设计摊 Logo"></span>' +
          '<span class="brand"><span class="brand__name">兰博设计摊</span>' +
          '<span class="brand__sub">LAMBO\'S DESIGN</span></span>' +
        '</div>' +
        '<button class="nav-toggle" type="button" aria-label="打开菜单" aria-expanded="false">' +
          '<span></span><span></span><span></span>' +
        '</button>' +
        '<div class="sidebar__divider"></div>' +
        '<nav class="nav">' + navHtml + '</nav>' +
        '<div class="sidebar__spacer"></div>' +
        '<div class="sidebar__foot">' +
          '<div class="status"><span class="status__dot"></span>' +
          '<span class="status__text">当前可接单 · Freelance</span></div>' +
          '<div class="copyright">2026 · LAMBO\'S DESIGN</div>' +
        '</div>' +
      '</aside>'
    );
  }

  // 移动端：汉堡包 → 一级下拉 → 二级手风琴
  function initMobileNav(sidebar) {
    var mq = window.matchMedia('(max-width:860px)');
    var toggle = sidebar.querySelector('.nav-toggle');
    var nav = sidebar.querySelector('.nav');
    if (!toggle || !nav) return;

    var groups = Array.prototype.slice.call(nav.querySelectorAll('.nav__item--group'));

    function closeMenu() {
      nav.classList.remove('is-open');
      toggle.classList.remove('is-active');
      toggle.setAttribute('aria-expanded', 'false');
      groups.forEach(function (g) {
        g.classList.remove('is-expanded');
        if (g.nextElementSibling && g.nextElementSibling.classList.contains('nav__sub')) {
          g.nextElementSibling.classList.remove('is-open');
        }
      });
    }

    function openMenu() {
      nav.classList.add('is-open');
      toggle.classList.add('is-active');
      toggle.setAttribute('aria-expanded', 'true');
      // 若当前处于某二级项，自动展开其父分组
      var activeSub = nav.querySelector('.nav__subitem.is-active');
      if (activeSub) {
        var sub = activeSub.parentNode;
        var g = sub.previousElementSibling;
        if (g && g.classList.contains('nav__item--group')) {
          g.classList.add('is-expanded');
          sub.classList.add('is-open');
        }
      }
    }

    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      if (nav.classList.contains('is-open')) closeMenu(); else openMenu();
    });

    // 有二级菜单的一级项：移动端拦截跳转，改为展开二级
    groups.forEach(function (g) {
      g.addEventListener('click', function (e) {
        if (!mq.matches) return;
        e.preventDefault();
        var sub = g.nextElementSibling;
        if (!sub || !sub.classList.contains('nav__sub')) return;
        var willOpen = !sub.classList.contains('is-open');
        // 手风琴：先收起其他分组
        groups.forEach(function (other) {
          other.classList.remove('is-expanded');
          if (other.nextElementSibling && other.nextElementSibling.classList.contains('nav__sub')) {
            other.nextElementSibling.classList.remove('is-open');
          }
        });
        if (willOpen) {
          g.classList.add('is-expanded');
          sub.classList.add('is-open');
        }
      });
    });

    // 普通一级项、二级项点击后收起整个菜单
    Array.prototype.slice.call(nav.querySelectorAll('.nav__item:not(.nav__item--group), .nav__subitem'))
      .forEach(function (a) {
        a.addEventListener('click', function () { if (mq.matches) closeMenu(); });
      });

    // 点击菜单外部收起
    document.addEventListener('click', function (e) {
      if (mq.matches && nav.classList.contains('is-open') && !sidebar.contains(e.target)) closeMenu();
    });

    // 回到桌面端时清理移动态，避免残留
    function onMq(e) { if (!e.matches) closeMenu(); }
    if (mq.addEventListener) mq.addEventListener('change', onMq);
    else if (mq.addListener) mq.addListener(onMq);
  }

  function buildTopbar(crumb, page) {
    // 资源库及其二级页 / 图片编辑页顶栏按设计稿收敛：仅面包屑 + 合作咨询
    if (page === 'resources' || page === 'software' || page === 'plugin' || page === 'icon' || page === 'image-editor') {
      var label = crumb;
      return el(
        '<header class="topbar topbar--resources">' +
          '<div class="crumb"><span class="crumb__cur">' + label + '</span></div>' +
          '<div class="topbar__right">' +
            themeToggleHtml() +
            '<a class="topbar__consult" href="contact.html">合作咨询</a>' +
          '</div>' +
        '</header>'
      );
    }
    return el(
      '<header class="topbar">' +
        '<div class="crumb"><span class="crumb__a">工作台</span>' +
          '<span class="crumb__sep">/</span>' +
          '<span class="crumb__cur">' + crumb + '</span></div>' +
        '<div class="topbar__right">' +
          themeToggleHtml() +
          '<label class="search" id="topSearch">' +
            '<span class="search__icon"><img src="' + ICON + 'i-search.svg" alt="" aria-hidden="true"></span>' +
            '<input type="search" id="topSearchInput" placeholder="搜索作品、笔记、工具..." aria-label="搜索">' +
          '</label>' +
          '<button class="icon-btn" type="button" aria-label="通知">' +
            '<img src="' + ICON + 'i-bell.svg" alt="" aria-hidden="true"></button>' +
          '<span class="avatar" aria-label="兰博">LB</span>' +
        '</div>' +
      '</header>'
    );
  }

  // 顶栏搜索框：回车 / 图标点击 → 触发搜索
  // 搜索页内派发自定义事件交由 search-page.js 处理；其他页跳转到搜索结果页
  function bindTopSearch(page) {
    var input = document.getElementById('topSearchInput');
    if (!input) return;
    function submit() {
      var q = (input.value || '').trim();
      if (page === 'search') {
        document.dispatchEvent(new CustomEvent('lambo:search', { detail: { query: q } }));
        return;
      }
      window.location.href = 'search.html' + (q ? '?q=' + encodeURIComponent(q) : '');
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
    var icon = input.parentNode.querySelector('.search__icon');
    if (icon) {
      icon.style.cursor = 'pointer';
      icon.addEventListener('click', submit);
    }
  }

  function init() {
    var body = document.body;
    var page = body.getAttribute('data-page') || 'bookmarks';
    var conf = PAGE_MAP[page] || PAGE_MAP.bookmarks;

    var app = document.querySelector('.app');
    if (!app) return;

    var sidebar = buildSidebar(conf.active);
    app.insertBefore(sidebar, app.firstChild);
    initMobileNav(sidebar);

    // 二级菜单高亮：按当前页面（含 hash）实时同步
    function syncSubActive() {
      Array.prototype.slice.call(sidebar.querySelectorAll('.nav__subitem')).forEach(function (s) {
        s.classList.toggle('is-active', subIsActive(s.getAttribute('href')));
      });
    }
    syncSubActive();
    window.addEventListener('hashchange', syncSubActive);

    var main = document.querySelector('.main');
    if (main) main.insertBefore(buildTopbar(conf.crumb, page), main.firstChild);

    // 主题切换按钮：绑定点击并同步当前状态到图标标题
    bindThemeToggle();
    applyTheme(readTheme());

    // 顶栏搜索框联动
    bindTopSearch(page);

    // 让合约/筛选类交互统一可用
    if (window.LamboUI && typeof window.LamboUI.init === 'function') {
      window.LamboUI.init();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
