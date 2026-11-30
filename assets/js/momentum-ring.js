/* ============================================================
   Momentum Ring · 作品集环形动效（原生实现，复刻 ReactBits vertical-reel-tw）
   配置严格映射用户给定 JSX：
     aspect 1.4 / size 0.43 / curvature 0.36 / distance 4 / tilt 0
     gap 16 / radius 16 / dim 0.4 / edgeFade 0.3 / autoplay drift / speed 0.35
   ============================================================ */
(function () {
  'use strict';
  if (!document.body.classList.contains('works')) return;

  var CFG = {
    aspect: 1.4, size: 0.43, curvature: 0.36, distance: 4, tilt: 0,
    gap: 16, radius: 16, dim: 0.4, edgeFade: 0.3,
    autoplay: 'drift', speed: 0.35
  };

  var ring = document.getElementById('momentumRing');
  var stage = document.getElementById('mrStage');
  var captionTitle = document.querySelector('#mrCaption .mr-caption__title');
  var captionSub = document.querySelector('#mrCaption .mr-caption__sub');
  if (!ring || !stage) return;

  // 从宫格卡片抽取数据作为唯一数据源
  var sourceCards = Array.prototype.slice.call(document.querySelectorAll('.grid-view .work-card[data-cat]'));
  var allItems = sourceCards.map(function (card) {
    var img = card.querySelector('img');
    return {
      href: card.getAttribute('href'),
      cat: (card.getAttribute('data-cat') || '').split(',')[0].trim(),
      badge: (card.querySelector('.corner-badge') || {}).textContent || '',
      badgeColor: (card.querySelector('.corner-badge') || {}).style ? card.querySelector('.corner-badge').style.color : '',
      src: img ? img.getAttribute('src') : '',
      alt: img ? img.getAttribute('alt') : '',
      title: (card.querySelector('.work-card__title') || {}).textContent || '',
      meta: (card.querySelector('.work-card__meta') || {}).textContent || '',
      tag: (card.querySelector('.work-card__tag-label') || {}).textContent || ''
    };
  });
  var items = allItems.slice();
  var nodes = [];

  // 转轮状态
  var angle = 0;          // 当前环形旋转角（弧度，连续累加）
  var velocity = 0;       // 拖拽角速度（弧度/秒）
  var autoOffset = 0;     // 自动漂移累计角
  var dragging = false;
  var lastPointerX = 0;
  var lastT = 0;
  var moved = false;
  var paused = false;
  var hover = false;
  var lastFrame = 0;
  var rafId = 0;
  var geometry = {};

  function buildNodes() {
    stage.innerHTML = '';
    nodes = items.map(function (item, i) {
      var a = document.createElement('a');
      a.className = 'mr-card';
      a.href = item.href;
      a.setAttribute('aria-label', item.title + ' · ' + item.tag);
      var img = document.createElement('img');
      img.src = item.src;
      img.alt = item.alt;
      img.draggable = false;
      a.appendChild(img);
      var badge = document.createElement('span');
      badge.className = 'mr-card__badge';
      badge.textContent = item.badge || item.cat;
      if (item.badgeColor) badge.style.color = item.badgeColor;
      a.appendChild(badge);
      var label = document.createElement('span');
      label.className = 'mr-card__label';
      label.textContent = item.title;
      a.appendChild(label);
      stage.appendChild(a);
      return a;
    });
    computeGeometry();
    render();
    updateCaption();
  }

  function computeGeometry() {
    var rect = ring.getBoundingClientRect();
    var W = rect.width || 900;
    var H = rect.height || 430;
    // 卡片高度 = 组件高度 * size；卡片宽度 = 高度 * aspect（触顶时按宽度收敛）
    var cardH = H * CFG.size;
    var cardW = cardH * CFG.aspect;
    var maxW = W * 0.34;
    if (cardW > maxW) { cardW = maxW; cardH = cardW / CFG.aspect; }
    // 环形半径：保证相邻卡片水平间距略大于卡宽，避免重叠；curvature 微调紧密度
    var n = Math.max(items.length, 3);
    var step = Math.PI * 2 / n;
    var baseR = (cardW * 1.18) / Math.sin(step);
    var radius = baseR * (1.06 - CFG.curvature * 0.30);
    radius = Math.max(radius, cardW * 1.18);
    var persp = cardW * (CFG.distance + 1.2);
    geometry = { cardW: cardW, cardH: cardH, radius: radius, persp: persp };
    stage.style.perspective = persp + 'px';
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].style.width = cardW + 'px';
      nodes[i].style.height = cardH + 'px';
    }
  }

  // 以正面为中心的归一化角度（弧度，范围 -PI..PI）；raw=0 表示正对镜头
  function frontDelta(raw) {
    return ((raw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  function render() {
    if (!nodes.length) { captionTitle.textContent = ''; captionSub.textContent = ''; return; }
    var n = items.length;
    var step = Math.PI * 2 / n;
    var g = geometry;
    var t = angle + autoOffset;
    var bestIdx = 0, bestAbs = Infinity;
    for (var i = 0; i < n; i++) {
      var raw = i * step + t;
      var delta = frontDelta(raw);
      var aDelta = Math.abs(delta);
      if (aDelta < bestAbs) { bestAbs = aDelta; bestIdx = i; }

      var facing = Math.cos(raw);            // 1 正对镜头，-1 背面
      var x = Math.sin(raw) * g.radius;
      var z = (facing - 1) * g.radius * 0.55; // 正面 0，背面后退
      var scale = 0.78 + facing * 0.22;       // 近大远小
      var brightness = 1 - CFG.dim * (1 - (facing + 1) / 2) * 0.7;
      var op = 1;
      if (facing <= 0) op = 0;                // 背面完全隐藏，环形更干净
      else if (facing < 0.3) op = (facing / 0.3) * 0.95;
      // 边缘渐隐：靠近转轮两端的卡片淡出
      var edge = CFG.edgeFade * 0.55;
      var edgeX = Math.abs(x) / (g.cardW * 2.2);
      if (edgeX > 1 - edge) op *= Math.max(0, (1 - edgeX) / edge);

      var el = nodes[i];
      el.style.transform = 'translate3d(' + (x - g.cardW / 2).toFixed(2) + 'px,' + (-g.cardH / 2).toFixed(2) + 'px,' + z.toFixed(2) + 'px) scale(' + scale.toFixed(3) + ')';
      el.style.opacity = Math.max(0, Math.min(1, op)).toFixed(3);
      el.style.filter = 'brightness(' + brightness.toFixed(3) + ')';
      el.style.pointerEvents = op > 0.55 && aDelta < Math.PI / n ? 'auto' : 'none';
      el.style.zIndex = String(Math.round(facing * 100) + 100);
    }
    if (captionTitle.textContent !== items[bestIdx].title) {
      captionTitle.textContent = items[bestIdx].title;
      captionSub.textContent = items[bestIdx].meta + ' · ' + items[bestIdx].tag;
    }
  }

  function updateCaption() { render(); }

  // 自动漂移：speed 为每秒转过的卡片数
  function start() {
    cancelAnimationFrame(rafId);
    lastFrame = performance.now();
    (function loop(now) {
      var dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      var running = !paused && !hover && !dragging && !document.hidden;
      if (running && CFG.autoplay === 'drift') autoOffset += CFG.speed * (Math.PI * 2 / Math.max(items.length, 1)) * dt;
      if (!dragging && Math.abs(velocity) > 0.0001) {
        angle += velocity * dt;
        // 摩擦衰减
        velocity *= Math.pow(0.12, dt);
        if (Math.abs(velocity) < 0.0015) velocity = 0;
      }
      render();
      rafId = requestAnimationFrame(loop);
    })(lastFrame);
  }

  function stepBy(dir) {
    var step = Math.PI * 2 / Math.max(items.length, 1);
    var current = angle + autoOffset;
    var snapped = Math.round(current / step) * step + dir * step;
    velocity = 0;
    animateTo(snapped - autoOffset);
  }
  function animateTo(targetAngle) {
    var startA = angle, t0 = performance.now(), dur = 420;
    cancelAnimationFrame(rafId);
    (function ease(now) {
      var p = Math.min((now - t0) / dur, 1);
      var e = 1 - Math.pow(1 - p, 3);
      angle = startA + (targetAngle - startA) * e;
      render();
      if (p < 1) rafId = requestAnimationFrame(ease); else start();
    })(t0);
  }

  // 拖拽
  ring.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.mr-nav')) return;
    dragging = true; moved = false;
    lastPointerX = e.clientX; lastT = performance.now();
    velocity = 0;
    ring.setPointerCapture && ring.setPointerCapture(e.pointerId);
    ring.classList.add('is-dragging');
  });
  ring.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var now = performance.now();
    var dx = e.clientX - lastPointerX;
    var dt = Math.max((now - lastT) / 1000, 0.001);
    if (Math.abs(dx) > 2) moved = true;
    var step = Math.PI * 2 / Math.max(items.length, 1);
    var delta = (dx / (geometry.cardW || 300)) * step;
    angle += delta;
    autoOffset = 0; // 拖拽后重新以当前位置为基准
    velocity = delta / dt;
    lastPointerX = e.clientX; lastT = now;
    render();
  });
  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    ring.classList.remove('is-dragging');
    if (e && e.pointerId != null && ring.releasePointerCapture) {
      try { ring.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    // 惯性结束后吸附到最近卡片
    if (Math.abs(velocity) > 0.0015) {
      var settle = function () {
        if (dragging) return;
        if (Math.abs(velocity) > 0.0015) { requestAnimationFrame(settle); return; }
        var step = Math.PI * 2 / Math.max(items.length, 1);
        var nearest = Math.round(angle / step) * step;
        animateTo(nearest);
      };
      requestAnimationFrame(settle);
    }
  }
  ring.addEventListener('pointerup', endDrag);
  ring.addEventListener('pointercancel', endDrag);
  ring.addEventListener('pointerleave', function () { hover = false; });
  ring.addEventListener('pointerenter', function () { hover = true; });

  // 点击：拖过则阻止跳转
  ring.addEventListener('click', function (e) {
    if (moved) { e.preventDefault(); moved = false; return; }
    var card = e.target.closest('.mr-card');
    if (card && card.getAttribute('href')) window.location.href = card.getAttribute('href');
  }, true);

  // 滚轮
  ring.addEventListener('wheel', function (e) {
    e.preventDefault();
    stepBy(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  // 键盘
  ring.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); stepBy(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepBy(-1); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); togglePlay(); }
  });

  function togglePlay() {
    paused = !paused;
    var btn = ring.querySelector('[data-act="toggle"]');
    if (btn) {
      btn.innerHTML = paused ? '&#9654;' : '&#10074;&#10074;';
      btn.setAttribute('aria-label', paused ? '继续自动播放' : '暂停自动播放');
    }
  }
  ring.addEventListener('click', function (e) {
    var btn = e.target.closest('.mr-nav__btn');
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    if (act === 'prev') stepBy(-1);
    else if (act === 'next') stepBy(1);
    else if (act === 'toggle') togglePlay();
  });

  // 分类筛选联动：与宫格共用同一筛选状态
  function applyFilter(f) {
    items = (f === 'all') ? allItems.slice() : allItems.filter(function (it) { return it.cat === f; });
    angle = 0; autoOffset = 0; velocity = 0;
    buildNodes();
  }
  var filterRow = document.querySelector('.works-toolbar .filter-row');
  if (filterRow) {
    filterRow.addEventListener('click', function (e) {
      var pill = e.target.closest('.filter-pill[data-filter]');
      if (!pill) return;
      applyFilter(pill.getAttribute('data-filter') || 'all');
    });
  }

  // 视图切换：环形动效 <-> 宫格列表
  var gallery = document.querySelector('.works-gallery');
  var reelView = gallery ? gallery.querySelector('[data-view-panel="reel"]') : null;
  var gridView = gallery ? gallery.querySelector('[data-view-panel="grid"]') : null;
  var switches = Array.prototype.slice.call(document.querySelectorAll('.view-switch__btn'));
  function setView(view) {
    switches.forEach(function (b) {
      var on = b.getAttribute('data-view') === view;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (reelView) reelView.hidden = view !== 'reel';
    if (gridView) gridView.hidden = view !== 'grid';
    ring.style.pointerEvents = view === 'reel' ? '' : 'none';
  }
  switches.forEach(function (b) {
    b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { computeGeometry(); render(); }, 120);
  });

  buildNodes();
  setView('reel');
  start();
})();
