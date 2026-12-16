/* ============================================================
   兰博设计摊 · 搜索结果页交互
   - 触发：回车 / 点击搜索按钮 / 顶栏搜索框 / URL ?q= 深链接
   - 匹配：多关键词 AND，标题/分类/类型/描述加权评分
   - 状态：引导（空词）、加载、结果、无结果、错误、加载更多
   - 遵循现有 ES5 风格与 window 模块规范，无外部依赖
   ============================================================ */
(function () {
  'use strict';

  var PAGE_SIZE = 5;                 // 每页条数（对齐设计稿 5 张卡 + 加载更多）
  var SIMULATE_DELAY = 220;          // 模拟检索耗时，给加载态可见反馈
  var SUGGESTIONS = ['设计系统', '作品集', '效率工具', 'AI', '图标'];

  var ICONS = {
    works:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>',
    notes:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 3.5h10L19 7.5V20.5H5z"/><path d="M8 11h8M8 14.5h8M8 18h5" stroke-linecap="round"/></svg>',
    original: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 3l2.1 5.6L20 11l-5.9 2.4L12 19l-2.1-5.6L4 11l5.9-2.4L12 3z"/></svg>',
    tools:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
    sites:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.2"/><path d="M3.8 12h16.4M12 3.8c2.6 2.4 2.6 14 0 16.4M12 3.8c-2.6 2.4-2.6 14 0 16.4" stroke-linecap="round"/></svg>',
    resource: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3.5 8.5h17V20h-17z"/><path d="M9 8.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2.5"/><path d="M3.5 12.5h17M11 12.5v2h2v-2"/></svg>',
    about:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0" stroke-linecap="round"/></svg>',
    contact:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.6 6.5L12 13l8.4-6.5"/></svg>',
    pages:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>'
  };
  var ARROW = '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3 6H9M9 6L6.5 3.5M9 6L6.5 8.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------- DOM 引用 ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var elForm, elInput, elClear, elFilters, elStatrow, elStat, elSort;
  var elResults, elMore, elEmpty, elEmptyTitle, elEmptyDesc, elSuggest;
  var elLoading, elError, elErrorDesc, elRetry, elSummary;

  /* ---------- 状态 ---------- */
  var catalog = [];        // 全量数据（内容 + 入口页）
  var query = '';          // 当前关键词原文
  var terms = [];          // 分词后的关键词
  var matched = [];        // 当前关键词命中的全部结果（含 score）
  var activeType = '全部'; // 当前分类筛选
  var visibleCount = 0;    // 已渲染条数

  /* ---------- 工具函数 ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim(); }
  function tokenize(q) {
    return norm(q).split(/\s+/).filter(function (t) { return t.length > 0; });
  }

  // 多关键词高亮：先转义，再合并命中区间从后向前插入标记，避免重复包裹
  function highlight(text) {
    var safe = esc(text);
    if (!terms.length) return safe;
    var hay = safe.toLowerCase();
    var ranges = [];
    terms.forEach(function (t) {
      var needle = esc(t).toLowerCase();
      if (!needle) return;
      var from = 0, idx;
      while ((idx = hay.indexOf(needle, from)) !== -1) {
        ranges.push([idx, idx + needle.length]);
        from = idx + needle.length;
      }
    });
    if (!ranges.length) return safe;
    ranges.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var merged = [];
    ranges.forEach(function (r) {
      var last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) { if (r[1] > last[1]) last[1] = r[1]; }
      else merged.push([r[0], r[1]]);
    });
    var out = '', pos = 0;
    merged.forEach(function (r) {
      out += safe.slice(pos, r[0]) + '<mark class="sr-hl">' + safe.slice(r[0], r[1]) + '</mark>';
      pos = r[1];
    });
    return out + safe.slice(pos);
  }

  // 加权评分：标题 > 分类 > 类型 > 描述；多关键词需全部命中
  function score(item) {
    var fTitle = norm(item.title), fDesc = norm(item.desc);
    var fCat = norm(item.cat), fType = norm(item.type);
    var allHit = true, s = 0;
    terms.forEach(function (t) {
      var tn = norm(t);
      var inTitle = fTitle.indexOf(tn) !== -1;
      var inCat = fCat.indexOf(tn) !== -1;
      var inType = fType.indexOf(tn) !== -1;
      var inDesc = fDesc.indexOf(tn) !== -1;
      if (!(inTitle || inCat || inType || inDesc)) { allHit = false; return; }
      if (inTitle) { s += 6; if (fTitle === tn) s += 8; }
      if (inCat) s += 3;
      if (inType) s += 2;
      if (inDesc) s += 1;
    });
    return allHit ? s : -1;
  }

  function matchAll() {
    var out = [];
    catalog.forEach(function (item, idx) {
      var sc = score(item);
      if (sc >= 0) out.push({ item: item, score: sc, idx: idx });
    });
    return out;
  }

  function sortResults() {
    var byNewest = elSort && elSort.value === 'newest';
    matched.sort(function (a, b) {
      if (byNewest) return b.idx - a.idx;
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });
  }

  /* ---------- 视图切换 ---------- */
  function hideAll() {
    [elLoading, elError, elEmpty, elResults, elMore, elStatrow].forEach(function (n) {
      if (n) n.hidden = true;
    });
  }
  function showLoading() {
    hideAll();
    if (elLoading) elLoading.hidden = false;
  }
  function showError(msg) {
    hideAll();
    if (elErrorDesc) elErrorDesc.textContent = msg || '数据加载失败，请稍后重试。';
    if (elError) elError.hidden = false;
  }
  function showGuide() {
    hideAll();
    elSummary.innerHTML = '<span class="sr-summary__text">输入关键词，搜索全站作品、笔记、工具与资源。</span>';
    if (elEmptyTitle) elEmptyTitle.textContent = '输入关键词开始搜索';
    if (elEmptyDesc) elEmptyDesc.textContent = '可搜索作品名、笔记主题、工具或网站，多个关键词用空格分隔。';
    if (elEmpty) elEmpty.hidden = false;
  }
  function showNoResult() {
    hideAll();
    elSummary.innerHTML = '没有找到与 <span class="sr-summary__kw">' + esc(query) + '</span> 相关的内容';
    if (elEmptyTitle) elEmptyTitle.textContent = '没有找到相关结果';
    if (elEmptyDesc) elEmptyDesc.textContent = '换个关键词试试，或从下方热门搜索开始探索。';
    if (elEmpty) elEmpty.hidden = false;
  }

  /* ---------- 分类筛选 ---------- */
  function buildFilters() {
    if (!elFilters) return;
    var counts = { '全部': matched.length };
    matched.forEach(function (r) {
      var t = r.item.type || '其他';
      counts[t] = (counts[t] || 0) + 1;
    });
    // 保持稳定的分类顺序
    var order = ['全部', '作品', '笔记', '原创', '工具', '网站', '资源', '页面', '其他'];
    var keys = order.filter(function (k) { return counts[k] > 0; });
    Object.keys(counts).forEach(function (k) {
      if (counts[k] > 0 && keys.indexOf(k) === -1) keys.push(k);
    });
    if (activeType !== '全部' && !counts[activeType]) activeType = '全部';

    elFilters.innerHTML = keys.map(function (k) {
      var on = k === activeType;
      return '<button type="button" class="sr-filter' + (on ? ' is-active' : '') + '" data-type="' + esc(k) + '"' +
        (on ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' +
        esc(k) + '<span class="sr-filter__num">' + counts[k] + '</span></button>';
    }).join('');
  }

  /* ---------- 结果渲染 ---------- */
  function filtered() {
    if (activeType === '全部') return matched;
    return matched.filter(function (r) { return (r.item.type || '其他') === activeType; });
  }

  function cardHtml(r) {
    var it = r.item;
    var type = it.type || '其他';
    var goLabel = { '作品': '查看详情', '笔记': '阅读笔记', '原创': '阅读文章', '工具': '打开工具', '网站': '访问网站', '资源': '查看资源', '页面': '进入页面' }[type] || '查看详情';
    var icon = ICONS[it.icon] || ICONS.pages;
    var date = it.date ? ' · 更新于 ' + esc(it.date) : '';
    return '<a class="sr-card" role="listitem" href="' + esc(it.href || '#') + '"' +
      (it.href && it.href.charAt(0) === 'h' ? ' target="_blank" rel="noopener"' : '') + '>' +
        '<span class="sr-card__icon" aria-hidden="true">' + icon + '</span>' +
        '<span class="sr-card__body">' +
          '<span class="sr-card__titleRow">' +
            '<span class="sr-card__tag" data-type="' + esc(type) + '">' + esc(type) + '</span>' +
            '<span class="sr-card__title">' + highlight(it.title) + '</span>' +
          '</span>' +
          '<span class="sr-card__desc">' + highlight(it.desc) + '</span>' +
          '<span class="sr-card__foot">' +
            '<span class="sr-card__meta">' + esc(it.cat || '') + date + '</span>' +
            '<span class="sr-card__go">' + goLabel + ARROW + '</span>' +
          '</span>' +
        '</span>' +
      '</a>';
  }

  function renderResults(append) {
    var list = filtered();
    elSummary.innerHTML = '找到 <span class="sr-summary__num">' + list.length + '</span> 条与 ' +
      '<span class="sr-summary__kw">「' + esc(query) + '」</span> 相关的内容';
    var slice = list.slice(0, visibleCount);
    var html = slice.map(cardHtml).join('');
    if (append) elResults.insertAdjacentHTML('beforeend', html);
    else elResults.innerHTML = html;

    elStat.textContent = '共 ' + list.length + ' 条结果' + (activeType === '全部' ? '' : '（' + activeType + '）') + ' · 按' +
      (elSort.value === 'newest' ? '最新' : '相关度') + '排序';

    var remain = list.length - visibleCount;
    elMore.hidden = remain <= 0;
    elMore.textContent = '加载更多结果（还有 ' + remain + ' 条）';
    elResults.hidden = false;
    elStatrow.hidden = false;
  }

  /* ---------- 搜索主流程 ---------- */
  function runSearch(q, opts) {
    opts = opts || {};
    query = String(q == null ? '' : q).trim();
    terms = tokenize(query);
    activeType = '全部';

    if (elInput && elInput.value !== query) elInput.value = query;
    if (elClear) elClear.hidden = query.length === 0;
    syncUrl(query);

    if (!terms.length) {
      showGuide();
      buildSuggest();
      return;
    }

    showLoading();
    window.setTimeout(function () {
      if (!catalog.length) {
        showError('搜索索引未加载，请刷新页面或稍后重试。');
        return;
      }
      matched = matchAll();
      sortResults();
      visibleCount = Math.min(PAGE_SIZE, matched.length);

      if (!matched.length) {
        showNoResult();
        buildSuggest();
        return;
      }
      hideAll();
      buildFilters();
      renderResults(false);
    }, opts.instant ? 0 : SIMULATE_DELAY);
  }

  function loadMore() {
    var list = filtered();
    if (visibleCount >= list.length) return;
    visibleCount = Math.min(visibleCount + PAGE_SIZE, list.length);
    renderResults(true);
  }

  /* ---------- 热门建议 ---------- */
  function buildSuggest() {
    if (!elSuggest) return;
    elSuggest.innerHTML = SUGGESTIONS.map(function (s) {
      return '<button type="button" class="sr-filter" data-suggest="' + esc(s) + '">' + esc(s) + '</button>';
    }).join('');
  }

  /* ---------- URL 同步 ---------- */
  function syncUrl(q) {
    try {
      var url = window.location.pathname;
      url += q ? '?q=' + encodeURIComponent(q) : '';
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', url + window.location.hash);
      }
    } catch (e) {}
  }
  function readUrl() {
    var m = /[?&]q=([^&]*)/.exec(window.location.search);
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); }
    catch (e) { return m[1]; }
  }
  function isDemoError() {
    return /(?:^|[?&])error=1(?:&|$)/.test(window.location.search);
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    elForm.addEventListener('submit', function (e) {
      e.preventDefault();
      runSearch(elInput.value);
    });
    // 回车显式触发（与表单原生 submit 双保险，兼容合成事件与部分浏览器）
    elInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.keyCode === 13) {
        e.preventDefault();
        runSearch(elInput.value);
      }
    });
    elClear.addEventListener('click', function () {
      elInput.value = '';
      elClear.hidden = true;
      elInput.focus();
      runSearch('');
    });
    elSort.addEventListener('change', function () {
      if (!matched.length) return;
      sortResults();
      visibleCount = Math.min(PAGE_SIZE, matched.length);
      renderResults(false);
    });
    elFilters.addEventListener('click', function (e) {
      var btn = e.target.closest('.sr-filter');
      if (!btn || !matched.length) return;
      activeType = btn.getAttribute('data-type') || '全部';
      visibleCount = Math.min(PAGE_SIZE, filtered().length);
      buildFilters();
      renderResults(false);
    });
    elSuggest.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-suggest]');
      if (!btn) return;
      runSearch(btn.getAttribute('data-suggest'));
    });
    elMore.addEventListener('click', loadMore);
    elRetry.addEventListener('click', function () {
      var url = window.location.pathname + (query ? '?q=' + encodeURIComponent(query) : '');
      window.location.href = url;
    });

    // 顶栏搜索框联动（shell.js 在 search 页派发该事件）
    document.addEventListener('lambo:search', function (e) {
      runSearch((e.detail && e.detail.query) || '');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    elForm = $('srForm'); elInput = $('srInput'); elClear = $('srClear');
    elFilters = $('srFilters'); elStatrow = $('srStatrow'); elStat = $('srStat'); elSort = $('srSort');
    elResults = $('srResults'); elMore = $('srMore');
    elEmpty = $('srEmpty'); elEmptyTitle = $('srEmptyTitle'); elEmptyDesc = $('srEmptyDesc'); elSuggest = $('srSuggest');
    elLoading = $('srLoading'); elError = $('srError'); elErrorDesc = $('srErrorDesc'); elRetry = $('srRetry');
    elSummary = $('srSummary');
    if (!elForm) return;

    bind();
    buildSuggest();

    if (isDemoError()) {
      showError('搜索索引加载失败（演示错误态），请点击重试。');
      return;
    }

    var data = (window.LAMBO_SEARCH_DATA || []).concat(window.LAMBO_SEARCH_PAGES || []);
    if (!data.length) {
      showError('搜索索引未加载，请刷新页面或稍后重试。');
      return;
    }
    catalog = data;

    var q = readUrl();
    if (q) {
      elInput.value = q;
      elClear.hidden = false;
      runSearch(q, { instant: true });
    } else {
      showGuide();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
