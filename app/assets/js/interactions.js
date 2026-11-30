/* ============================================================
   兰博设计摊 · 交互层
   纯本地交互：筛选、FAQ 折叠、目录滚动高亮、表单校验、复制邮箱
   ============================================================ */
window.LamboUI = (function () {
  'use strict';

  function init() {
    syncFilterPills();   // 依据文章实际分类补齐筛选胶囊
    initFilters();       // 分类筛选（knowledge 页真实过滤）
    initResourceLibrary(); // 资源库：分类筛选 + 统计同步
    initKbStats();       // 统计数字按真实数据同步
    initFaq();
    initToc();
    initForm();
    initCopy();
    initLightbox();     // 图片查看弹窗：打开/关闭/滚轮缩放/工具条
    initAddSite();      // 网站收藏：添加网站弹窗（表单/标签/下拉/本地持久化）
  }

  /* 统一滚动锁：补偿滚动条占位，避免弹窗打开/关闭时背景横向跳动 */
  var scrollLockCount = 0;
  var savedScrollY = 0;
  function lockBodyScroll() {
    if (scrollLockCount === 0) {
      savedScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
      var gutter = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (gutter > 0) document.body.style.paddingRight = gutter + 'px';
    }
    scrollLockCount++;
  }
  function unlockBodyScroll() {
    scrollLockCount = Math.max(0, scrollLockCount - 1);
    if (scrollLockCount === 0) {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
      if (savedScrollY) window.scrollTo(0, savedScrollY);
    }
  }

  // 图片查看弹窗
  function initLightbox() {
    var overlay = document.getElementById('lightbox');
    if (!overlay) return;
    var stage = document.getElementById('lbStage');
    var image = document.getElementById('lbImage');
    var closeBtn = document.getElementById('lbClose');
    var zoombar = document.getElementById('lbZoombar');
    var zoomIn = document.getElementById('lbZoomIn');
    var zoomOut = document.getElementById('lbZoomOut');
    var zoomValue = document.getElementById('lbZoomValue');
    var cards = document.querySelectorAll('.img-card');
    if (!image || !cards.length) return;

    var scale = 1, offsetX = 0, offsetY = 0;
    var MIN = 0.5, MAX = 4, STEP = 0.25;
    var PAD = 40; // 允许的拖拽余量，保证图片不会被彻底拖出视口
    var spaceDown = false, dragging = false, suppressClick = false;
    var startX = 0, startY = 0, startOffsetX = 0, startOffsetY = 0;

    function applyTransform() {
      // transform 顺序：先 scale 后 translate，translate 不受 scale 影响 -> 拖动距离=鼠标移动距离
      image.style.transform = 'translate(' + offsetX + 'px,' + offsetY + 'px) scale(' + scale + ')';
      image.classList.toggle('is-zoomed', scale > 1);
      if (zoomValue) zoomValue.textContent = Math.round(scale * 100) + '%';
    }
    // 宽松边界：放大后仅允许在「溢出区域 + 余量」内拖动，缩小到贴合视口时归位
    function clampOffset() {
      if (!stage) return;
      var vw = stage.clientWidth, vh = stage.clientHeight;
      var bw = image.offsetWidth, bh = image.offsetHeight; // 未缩放的布局尺寸
      var maxX = Math.max(0, (bw * scale - vw) / 2 + PAD);
      var maxY = Math.max(0, (bh * scale - vh) / 2 + PAD);
      offsetX = Math.max(-maxX, Math.min(maxX, offsetX));
      offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
    }
    function setScale(v) {
      scale = Math.max(MIN, Math.min(MAX, v));
      clampOffset();
      applyTransform();
    }
    function resetView() {
      scale = 1; offsetX = 0; offsetY = 0;
      applyTransform();
    }
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      suppressClick = true; // 吞掉拖拽结束时可能触发的 click，避免误关弹窗
      overlay.classList.remove('is-panning');
    }
    function open(card) {
      var media = card.querySelector('.img-card__media');
      if (media) {
        var bg = window.getComputedStyle(media).backgroundImage;
        image.style.backgroundImage = bg;
      }
      resetView();
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      lockBodyScroll();
    }
    function close() {
      endDrag();
      spaceDown = false;
      overlay.classList.remove('space-down');
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      unlockBodyScroll();
      resetView();
    }

    cards.forEach(function (card) {
      card.style.cursor = 'zoom-in';
      card.addEventListener('click', function () { open(card); });
    });

    if (closeBtn) closeBtn.addEventListener('click', close);
    // 点击图片以外区域（遮罩/舞台空白）关闭，点工具条不关闭；拖拽后的 click 不关闭
    if (stage) stage.addEventListener('click', function (e) {
      if (suppressClick) { suppressClick = false; return; }
      if (e.target === stage) close();
    });
    if (zoombar) zoombar.addEventListener('click', function (e) { e.stopPropagation(); });
    if (zoomIn) zoomIn.addEventListener('click', function () { setScale(scale + STEP); });
    if (zoomOut) zoomOut.addEventListener('click', function () { setScale(scale - STEP); });

    // 滚轮缩放（以指针位置为视觉参考，围绕中心缩放）
    if (stage) stage.addEventListener('wheel', function (e) {
      if (!overlay.classList.contains('is-open')) return;
      e.preventDefault();
      setScale(scale + (e.deltaY < 0 ? STEP : -STEP));
    }, { passive: false });

    image.setAttribute('draggable', 'false');
    // 空格 + 拖动：按住空格时光标变手掌，可上下左右任意方向平移图片
    if (stage) stage.addEventListener('mousedown', function (e) {
      if (!overlay.classList.contains('is-open')) return;
      if (!spaceDown || e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      startX = e.clientX; startY = e.clientY;
      startOffsetX = offsetX; startOffsetY = offsetY;
      overlay.classList.add('is-panning');
    });
    document.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      offsetX = startOffsetX + (e.clientX - startX);
      offsetY = startOffsetY + (e.clientY - startY);
      clampOffset();
      applyTransform();
    });
    document.addEventListener('mouseup', endDrag);

    function setSpace(v) {
      spaceDown = v;
      if (!v) endDrag();
      overlay.classList.toggle('space-down', v);
    }
    document.addEventListener('keydown', function (e) {
      if (!overlay.classList.contains('is-open')) return;
      // 空格：进入抓手模式（阻止默认滚动/按钮触发）
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (!spaceDown) setSpace(true);
        return;
      }
      if (e.key === 'Escape') close();
      else if (e.key === '+' || e.key === '=') setScale(scale + STEP);
      else if (e.key === '-') setScale(scale - STEP);
    });
    document.addEventListener('keyup', function (e) {
      if (e.code === 'Space' || e.key === ' ') setSpace(false);
    });
    window.addEventListener('blur', function () { setSpace(false); });
  }

  // 若文章出现新分类但筛选行没有对应胶囊，自动补一个，保持筛选与文章同步
  function syncFilterPills() {
    document.querySelectorAll('.filter-row').forEach(function (row) {
      var controls = row.querySelectorAll('.filter-pill[data-filter]');
      if (!controls.length) return; // 无 data-filter 的筛选行（如作品集）不处理
      var cards = document.querySelectorAll('.article-card[data-cat], .site-card[data-cat], .img-card[data-cat]');
      if (!cards.length) return;
      var existing = {};
      controls.forEach(function (p) {
        var f = p.getAttribute('data-filter');
        if (f && f !== 'all') existing[f] = true;
      });
      cards.forEach(function (c) {
        // 兼容逗号分隔的多分类，逐个补齐胶囊
        (c.getAttribute('data-cat') || '').split(',').forEach(function (raw) {
          var cat = raw.trim();
          if (cat && !existing[cat]) {
            existing[cat] = true;
            var b = document.createElement('button');
            b.className = 'filter-pill';
            b.type = 'button';
            b.setAttribute('data-filter', cat);
            b.textContent = cat;
            row.appendChild(b);
          }
        });
      });
    });
  }

  // 分类筛选：声明 data-filter 的胶囊 + 带 data-cat 的卡片 -> 真实过滤；其余保持视觉演示
  function initFilters() {
    document.querySelectorAll('.filter-row').forEach(function (row) {
      var pills = row.querySelectorAll('.filter-pill');
      var cards = document.querySelectorAll('.article-card[data-cat], .work-card[data-cat], .tool-card[data-cat], .site-card[data-cat], .img-card[data-cat]');
      var realFilter = cards.length > 0 && !!row.querySelector('.filter-pill[data-filter]');
      pills.forEach(function (pill) {
        pill.addEventListener('click', function () {
          pills.forEach(function (p) { p.classList.remove('is-active'); });
          pill.classList.add('is-active');
          if (!realFilter) return;
          var f = pill.getAttribute('data-filter') || 'all';
          cards.forEach(function (card) {
            // data-cat 支持逗号分隔的多分类（如「设计,AI」），命中任一即显示
            var cats = (card.getAttribute('data-cat') || '').split(',').map(function (c) { return c.trim(); });
            var show = (f === 'all') || (cats.indexOf(f) > -1);
            card.classList.toggle('is-filtered-out', !show);
          });
        });
      });
    });
  }

  // 资源库：分类胶囊筛选，卡片按命中结果显隐；统计数字按真实数据同步
  function initResourceLibrary() {
    var wrap = document.querySelector('.resource-toolbar');
    if (!wrap) return;
    var chips = wrap.querySelectorAll('.resource-chip[data-filter]');
    var cards = document.querySelectorAll('.resource-card[data-cat]');
    if (!chips.length || !cards.length) return;

    var activeCat = 'all';

    function apply() {
      cards.forEach(function (card) {
        var cat = card.getAttribute('data-cat') || '';
        var catMatch = activeCat === 'all' || cat.split(',').map(function (c) { return c.trim(); }).indexOf(activeCat) > -1;
        card.classList.toggle('is-filtered-out', !catMatch);
      });
    }

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        chips.forEach(function (c) { c.classList.remove('is-active'); });
        chip.classList.add('is-active');
        activeCat = chip.getAttribute('data-filter') || 'all';
        apply();
      });
    });

    var countEl = document.getElementById('rsResourceCount');
    var catCountEl = document.getElementById('rsCatCount');
    if (countEl) countEl.textContent = cards.length;
    if (catCountEl) {
      var cats = {};
      cards.forEach(function (card) {
        (card.getAttribute('data-cat') || '').split(',').forEach(function (raw) {
          var cat = raw.trim();
          if (cat) cats[cat] = true;
        });
      });
      catCountEl.textContent = Object.keys(cats).length;
    }
  }

  // 统计数字：篇数 = 文章卡数量，分类数 = data-cat 去重数量，随 DOM 实时同步
  function initKbStats() {
    var noteEl = document.getElementById('kbNoteCount');
    var catEl = document.getElementById('kbCatCount');
    var bmSiteEl = document.getElementById('bmSiteCount');
    var bmCatEl = document.getElementById('bmCatCount');
    var imgCountEl = document.getElementById('imgCount');
    var imgCatEl = document.getElementById('imgCatCount');
    if (!noteEl && !catEl && !bmSiteEl && !bmCatEl && !imgCountEl && !imgCatEl) return;
    var cards = document.querySelectorAll('.article-card[data-cat]');
    var cats = {};
    cards.forEach(function (c) {
      var cat = c.getAttribute('data-cat');
      if (cat) cats[cat] = true;
    });
    if (noteEl) noteEl.textContent = cards.length;
    if (catEl) catEl.textContent = Object.keys(cats).length;

    // 网站收藏页：站点数 = 卡片数，分类数 = data-cat 去重数量
    if (bmSiteEl || bmCatEl) {
      var siteCards = document.querySelectorAll('.site-card[data-cat]');
      var siteCats = {};
      siteCards.forEach(function (c) {
        (c.getAttribute('data-cat') || '').split(',').forEach(function (raw) {
          var cat = raw.trim();
          if (cat) siteCats[cat] = true;
        });
      });
      if (bmSiteEl) bmSiteEl.textContent = siteCards.length;
      if (bmCatEl) bmCatEl.textContent = Object.keys(siteCats).length;
    }

    // 图片收藏页：图片数 = 卡片数，分类数 = data-cat 去重数量
    if (imgCountEl || imgCatEl) {
      var imgCards = document.querySelectorAll('.img-card[data-cat]');
      var imgCats = {};
      imgCards.forEach(function (c) {
        (c.getAttribute('data-cat') || '').split(',').forEach(function (raw) {
          var cat = raw.trim();
          if (cat) imgCats[cat] = true;
        });
      });
      if (imgCountEl) imgCountEl.textContent = imgCards.length;
      if (imgCatEl) imgCatEl.textContent = Object.keys(imgCats).length;
    }
  }

  // FAQ 手风琴：单项展开
  function initFaq() {
    var items = document.querySelectorAll('.faq-list details');
    if (!items.length) return;
    items.forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (d.open) {
          items.forEach(function (o) { if (o !== d) o.open = false; });
        }
      });
    });
  }

  // 右侧目录：点击平滑滚动 + 滚动时高亮当前章节
  function initToc() {
    var links = document.querySelectorAll('.toc__link[data-target]');
    if (!links.length) return;
    links.forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        var target = document.getElementById(link.getAttribute('data-target'));
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          links.forEach(function (l) { l.classList.remove('is-active'); });
          link.classList.add('is-active');
        }
      });
    });

    if ('IntersectionObserver' in window) {
      var targets = Array.prototype.map.call(links, function (l) {
        return document.getElementById(l.getAttribute('data-target'));
      }).filter(Boolean);
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            links.forEach(function (l) {
              l.classList.toggle('is-active', l.getAttribute('data-target') === en.target.id);
            });
          }
        });
      }, { rootMargin: '-80px 0px -70% 0px' });
      targets.forEach(function (t) { obs.observe(t); });
    }
  }

  // 留言表单：本地校验 + 成功提示（无后端，演示交互）
  function initForm() {
    var form = document.getElementById('contactForm');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.querySelector('[name=name]');
      var email = form.querySelector('[name=email]');
      var msg = form.querySelector('[name=message]');
      var tip = form.querySelector('.form-tip');
      if (!name.value.trim() || !email.value.trim() || !msg.value.trim()) {
        showTip(tip, '请填写完整的姓名、邮箱与留言内容。', false);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) {
        showTip(tip, '邮箱格式看起来不太对，请检查。', false);
        return;
      }
      showTip(tip, '消息已记录（本地演示）。我会尽快回复你！', true);
      form.reset();
    });

    // 合作类型下拉：点击弹出简易选项
    var select = document.getElementById('coopSelect');
    if (select) {
      var menu = select.querySelector('.select-menu');
      var value = select.querySelector('.select-value');
      select.addEventListener('click', function (e) {
        if (e.target.closest('.select-option')) {
          var opt = e.target.closest('.select-option');
          value.textContent = opt.getAttribute('data-value');
          value.classList.remove('placeholder');
          menu.hidden = true;
          select.classList.add('is-filled');
          return;
        }
        menu.hidden = !menu.hidden;
        select.classList.toggle('is-open', !menu.hidden);
      });
    }
  }

  function showTip(tip, text, ok) {
    if (!tip) return;
    tip.textContent = text;
    tip.style.color = ok ? 'var(--signal)' : '#F6AD55';
    tip.hidden = false;
    clearTimeout(tip._t);
    tip._t = setTimeout(function () { tip.hidden = true; }, 4500);
  }

  // 复制邮箱
  function initCopy() {
    var btn = document.getElementById('copyEmail');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var mail = btn.getAttribute('data-copy') || btn.textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(mail).then(function () { flash(btn); });
      } else {
        var ta = document.createElement('textarea');
        ta.value = mail; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); flash(btn); } catch (e) {}
        document.body.removeChild(ta);
      }
    });
  }

  function flash(btn) {
    var old = btn.textContent;
    btn.textContent = '已复制';
    btn.style.color = 'var(--signal)';
    setTimeout(function () { btn.textContent = old; btn.style.color = ''; }, 1600);
  }

  /* ============================================================
     网站收藏 · 添加网站弹窗
     - 打开/关闭（按钮、遮罩、关闭按钮、Esc）
     - 自定义分类下拉（选项取自筛选胶囊）
     - 标签：输入回车添加、点已选移除、历史标签快捷选
     - 提交：校验 → 生成卡片 → localStorage 持久化 → 刷新统计与筛选
     ============================================================ */
  function initAddSite() {
    var openBtn = document.getElementById('openAddSite');
    var modal = document.getElementById('asModal');
    if (!openBtn || !modal) return;

    var form = document.getElementById('asForm');
    var errorEl = document.getElementById('asError');
    var titleEl = document.getElementById('asTitle');
    var descEl = document.getElementById('asDesc');
    var submitLabel = document.getElementById('asSubmitLabel');
    var nameEl = form.querySelector('[name=name]');
    var urlEl = form.querySelector('[name=url]');
    var descField = form.querySelector('[name=desc]');
    var logoInput = document.getElementById('asLogoInput');
    var logoPreview = document.getElementById('asUploadPreview');
    var logoImage = document.getElementById('asUploadImage');
    var logoPlaceholder = document.getElementById('asUploadPlaceholder');
    var logoClear = document.getElementById('asUploadClear');
    var grid = document.querySelector('.site-grid');
    var STORE_KEY = 'lambo_bookmarks_custom';
    var TAG_KEY = 'lambo_bookmarks_tags';
    var HISTORY_DEFAULT = ['设计灵感', '效率工具', 'AI 工具', '前端资源'];
    var editingId = null;
    var selectedLogo = '';

    // 分类选项：优先取页面筛选胶囊
    var categories = [];
    document.querySelectorAll('.filter-row .filter-pill[data-filter]').forEach(function (p) {
      var f = p.getAttribute('data-filter');
      if (f && f !== 'all' && categories.indexOf(f) === -1) categories.push(f);
    });
    if (!categories.length) categories = ['设计灵感', '设计软件', '实用工具', '其他'];

    var selectedCat = categories[0];
    var selectedTags = [];

    /* ---------- 下拉 ---------- */
    var select = document.getElementById('asSelect');
    var trigger = document.getElementById('asSelectTrigger');
    var valueEl = document.getElementById('asSelectValue');
    var menu = document.getElementById('asSelectMenu');

    function buildMenu() {
      menu.innerHTML = '';
      categories.forEach(function (cat) {
        var opt = document.createElement('button');
        opt.type = 'button';
        opt.className = 'as-select__option' + (cat === selectedCat ? ' is-active' : '');
        opt.setAttribute('role', 'option');
        opt.textContent = cat;
        opt.addEventListener('click', function (e) {
          e.stopPropagation();
          selectedCat = cat;
          valueEl.textContent = cat;
          buildMenu();
          closeMenu();
        });
        menu.appendChild(opt);
      });
    }
    function openMenu() { buildMenu(); menu.hidden = false; select.classList.add('is-open'); trigger.setAttribute('aria-expanded', 'true'); }
    function closeMenu() { menu.hidden = true; select.classList.remove('is-open'); trigger.setAttribute('aria-expanded', 'false'); }
    trigger.addEventListener('click', function (e) { e.stopPropagation(); menu.hidden ? openMenu() : closeMenu(); });
    document.addEventListener('click', function (e) { if (!select.contains(e.target)) closeMenu(); });

    /* ---------- 标签 ---------- */
    var tagBox = document.getElementById('asTagBox');
    var chipsEl = document.getElementById('asChips');
    var tagInput = document.getElementById('asTagInput');
    var historyList = document.getElementById('asHistoryList');

    function loadTags() {
      try { return JSON.parse(localStorage.getItem(TAG_KEY) || '[]'); } catch (e) { return []; }
    }
    function saveTags(tags) {
      try { localStorage.setItem(TAG_KEY, JSON.stringify(tags)); } catch (e) {}
    }
    function historyTags() {
      // 默认历史标签 + 用户本次会话新增的标签，最多 8 个，避免撑爆弹窗
      var arr = HISTORY_DEFAULT.slice();
      loadTags().forEach(function (t) {
        if (t && arr.indexOf(t) === -1) arr.push(t);
      });
      return arr.slice(0, 8);
    }
    function renderChips() {
      chipsEl.innerHTML = '';
      selectedTags.forEach(function (tag, idx) {
        var chip = document.createElement('span');
        chip.className = 'as-chip';
        var label = document.createElement('span');
        label.textContent = tag;
        var x = document.createElement('span');
        x.className = 'as-chip__x';
        x.setAttribute('role', 'button');
        x.setAttribute('aria-label', '移除标签 ' + tag);
        x.innerHTML = '<svg viewBox="0 0 10 10" fill="none"><path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
        x.addEventListener('click', function () { selectedTags.splice(idx, 1); renderChips(); renderHistory(); });
        chip.appendChild(label); chip.appendChild(x);
        chipsEl.appendChild(chip);
      });
    }
    function renderHistory() {
      historyList.innerHTML = '';
      historyTags().forEach(function (tag) {
        var c = document.createElement('button');
        c.type = 'button';
        c.className = 'as-history-chip' + (selectedTags.indexOf(tag) > -1 ? ' is-picked' : '');
        c.textContent = tag;
        c.addEventListener('click', function () {
          var i = selectedTags.indexOf(tag);
          if (i > -1) selectedTags.splice(i, 1); else selectedTags.push(tag);
          renderChips(); renderHistory();
        });
        historyList.appendChild(c);
      });
    }
    tagInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var v = tagInput.value.trim();
        if (v && selectedTags.indexOf(v) === -1) selectedTags.push(v);
        tagInput.value = '';
        renderChips(); renderHistory();
      } else if (e.key === 'Backspace' && !tagInput.value && selectedTags.length) {
        selectedTags.pop(); renderChips(); renderHistory();
      }
    });
    tagBox.addEventListener('click', function (e) { if (e.target === tagBox) tagInput.focus(); });

    /* ---------- Logo 上传 ---------- */
    function setLogo(dataUrl) {
      selectedLogo = dataUrl || '';
      if (selectedLogo) {
        logoImage.src = selectedLogo;
        logoImage.hidden = false;
        logoPlaceholder.hidden = true;
        logoClear.hidden = false;
      } else {
        logoImage.removeAttribute('src');
        logoImage.hidden = true;
        logoPlaceholder.hidden = false;
        logoClear.hidden = true;
        if (logoInput) logoInput.value = '';
      }
    }
    function handleLogoFile(file) {
      if (!file) return;
      errorEl.textContent = '';
      if (!/^image\//i.test(file.type)) { errorEl.textContent = '请选择图片文件。'; return; }
      if (file.size > 2 * 1024 * 1024) { errorEl.textContent = 'Logo 图片不能超过 2MB。'; return; }
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var size = 96;
          var canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          var ctx = canvas.getContext('2d');
          var side = Math.min(img.naturalWidth, img.naturalHeight);
          ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
          try { setLogo(canvas.toDataURL('image/webp', 0.82)); }
          catch (e) { setLogo(canvas.toDataURL('image/png')); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }
    document.getElementById('asUploadPick').addEventListener('click', function () { logoInput.click(); });
    logoPreview.addEventListener('click', function () { logoInput.click(); });
    logoClear.addEventListener('click', function () { setLogo(''); });
    logoInput.addEventListener('change', function () { handleLogoFile(this.files && this.files[0]); });

    /* ---------- 开关 ---------- */
    function open(site) {
      editingId = site ? site.id : null;
      form.reset();
      errorEl.textContent = '';
      titleEl.textContent = site ? '编辑网站' : '添加网站';
      descEl.textContent = site ? '修改网站信息后保存即可。' : '填写网站信息，把它添加到你的收藏列表中。';
      submitLabel.textContent = site ? '保存修改' : '添加网站';
      nameEl.value = site ? site.name : '';
      urlEl.value = site ? site.url : '';
      descField.value = site ? (site.desc || '') : '';
      selectedCat = site ? site.cat : categories[0];
      if (site && categories.indexOf(site.cat) === -1) categories.push(site.cat);
      valueEl.textContent = selectedCat;
      closeMenu();
      selectedTags = site && site.tags ? site.tags.slice() : [];
      setLogo(site && site.logo ? site.logo : '');
      renderChips(); renderHistory();
      modal.hidden = false;
      modal.setAttribute('aria-hidden', 'false');
      lockBodyScroll();
      setTimeout(function () { nameEl.focus(); }, 30);
    }
    function close() {
      modal.hidden = true;
      modal.setAttribute('aria-hidden', 'true');
      unlockBodyScroll();
      closeMenu();
    }
    openBtn.addEventListener('click', function () { open(); });
    modal.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', close); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) close();
    });

    /* ---------- 存储 & 卡片 ---------- */
    function loadSites() {
      try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch (e) { return []; }
    }
    function saveSites(sites) {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(sites)); } catch (e) {}
    }
    function normalizeUrl(raw) {
      var v = (raw || '').trim();
      if (!v) return '';
      if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
      return v;
    }
    function displayHost(url) {
      try { return new URL(url).hostname.replace(/^www\./, ''); }
      catch (e) { return (url || '').replace(/^https?:\/\//i, '').split('/')[0]; }
    }
    function firstChar(name) {
      return (name || '?').trim().charAt(0).toUpperCase();
    }
    function escapeHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function makeCard(site) {
      var card = document.createElement('a');
      card.className = 'site-card is-new';
      card.href = site.url;
      card.target = '_blank';
      card.setAttribute('rel', 'noopener');
      card.setAttribute('data-cat', site.cat);
      card.setAttribute('data-id', site.id);
      var tagsHtml = (site.tags || []).map(function (t) {
        return '<span class="site-card__tag">' + escapeHtml(t) + '</span>';
      }).join('');
      var logoHtml = site.logo
        ? '<img src="' + escapeHtml(site.logo) + '" alt="">'
        : '<span style="font-family:var(--font-inter);font-size:16px;font-weight:700;color:var(--signal)">' + escapeHtml(firstChar(site.name)) + '</span>';
      card.innerHTML =
        '<div class="site-card__actions">' +
          '<button class="site-card__action site-card__action--edit" type="button" aria-label="编辑网站" title="编辑">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg>' +
          '</button>' +
          '<button class="site-card__action site-card__action--remove" type="button" aria-label="删除网站" title="删除">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="site-card__head">' +
          '<span class="site-card__logo">' + logoHtml + '</span>' +
          '<span class="site-card__id"><span class="site-card__name">' + escapeHtml(site.name) + '</span><span class="site-card__url">' + escapeHtml(site.host) + '</span></span>' +
          '<span class="site-card__cat">' + escapeHtml(site.cat) + '</span>' +
        '</div>' +
        '<span class="site-card__desc">' + escapeHtml(site.desc || '自定义收藏网站') + '</span>' +
        '<div class="site-card__tags">' + tagsHtml + '</div>';
      // 操作按钮不应触发卡片跳转
      card.querySelector('.site-card__action--edit').addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        open(site);
      });
      card.querySelector('.site-card__action--remove').addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        removeSite(site.id, card);
      });
      return card;
    }

    function removeSite(id, card) {
      var sites = loadSites().filter(function (s) { return String(s.id) !== String(id); });
      saveSites(sites);
      if (card && card.parentNode) card.parentNode.removeChild(card);
      refreshStats();
    }

    function ensurePill(cat) {
      var row = document.querySelector('.filter-row');
      if (!row) return;
      var exists = false;
      row.querySelectorAll('.filter-pill[data-filter]').forEach(function (p) {
        if (p.getAttribute('data-filter') === cat) exists = true;
      });
      if (exists) return;
      var pill = document.createElement('button');
      pill.className = 'filter-pill';
      pill.type = 'button';
      pill.setAttribute('data-filter', cat);
      pill.textContent = cat;
      pill.addEventListener('click', function () {
        row.querySelectorAll('.filter-pill').forEach(function (p) { p.classList.remove('is-active'); });
        pill.classList.add('is-active');
        document.querySelectorAll('.site-card[data-cat]').forEach(function (card) {
          var cats = (card.getAttribute('data-cat') || '').split(',').map(function (c) { return c.trim(); });
          card.classList.toggle('is-filtered-out', cats.indexOf(cat) === -1);
        });
      });
      row.appendChild(pill);
    }

    function refreshStats() {
      var siteEl = document.getElementById('bmSiteCount');
      var catEl = document.getElementById('bmCatCount');
      var cards = document.querySelectorAll('.site-card[data-cat]');
      var cats = {};
      cards.forEach(function (c) {
        (c.getAttribute('data-cat') || '').split(',').forEach(function (raw) {
          var t = raw.trim(); if (t) cats[t] = true;
        });
      });
      if (siteEl) siteEl.textContent = cards.length;
      if (catEl) catEl.textContent = Object.keys(cats).length;
    }

    // 页面加载时恢复已保存的自定义站点
    function restore() {
      var sites = loadSites();
      if (!sites.length || !grid) return;
      sites.slice().reverse().forEach(function (site) {
        grid.insertBefore(makeCard(site), grid.firstChild);
      });
    }

    /* ---------- 提交 ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = (nameEl.value || '').trim();
      var url = normalizeUrl(urlEl.value);
      var desc = (descField.value || '').trim();
      errorEl.textContent = '';
      nameEl.classList.remove('is-invalid'); urlEl.classList.remove('is-invalid');

      if (!name) { nameEl.classList.add('is-invalid'); errorEl.textContent = '请填写网站名称。'; nameEl.focus(); return; }
      if (!url) { urlEl.classList.add('is-invalid'); errorEl.textContent = '请填写网站地址。'; urlEl.focus(); return; }
      try { new URL(url); } catch (e2) { urlEl.classList.add('is-invalid'); errorEl.textContent = '网站地址格式不正确。'; urlEl.focus(); return; }

      var site = {
        id: editingId || Date.now(),
        name: name,
        url: url,
        host: displayHost(url),
        cat: selectedCat,
        desc: desc,
        tags: selectedTags.slice(),
        logo: selectedLogo
      };
      var sites = loadSites();
      if (editingId != null) {
        sites = sites.map(function (s) { return String(s.id) === String(editingId) ? site : s; });
      } else {
        sites.push(site);
      }
      saveSites(sites);
      // 记录本次使用/新建的标签，供历史标签复用
      var known = loadTags();
      selectedTags.forEach(function (t) { if (known.indexOf(t) === -1) known.push(t); });
      saveTags(known);

      var newCard = makeCard(site);
      if (grid) {
        var oldCard = editingId != null ? grid.querySelector('.site-card[data-id="' + editingId + '"]') : null;
        if (oldCard && oldCard.parentNode) oldCard.parentNode.replaceChild(newCard, oldCard);
        else grid.insertBefore(newCard, grid.firstChild);
      }
      ensurePill(selectedCat);
      refreshStats();
      close();
    });

    restore();
    refreshStats();
  }

  return { init: init };
})();
