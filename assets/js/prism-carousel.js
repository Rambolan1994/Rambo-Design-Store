/* ============================================================
   Prism Carousel · 作品集彩色覆盖流
   参考图效果：全程彩色卡片、扇形倾斜展开、底部分页圆点、左右圆形箭头、自动循环切换
   数据唯一来源：宫格卡片（.grid-view .work-card[data-cat]）
   交互：自动播放 4.5s / 拖拽惯性吸附 / 滚轮 / 方向键 / 箭头 / 圆点点击 / 点击卡片跳转
   筛选与宫格视图切换保持联动
   ============================================================ */
(function () {
  'use strict';
  if (!document.body.classList.contains('works')) return;

  var CFG = {
    aspect: 16 / 9,      // 卡片宽高比 16:9
    size: 0.60,          // 中心卡高度占图片区比例
    neighborScale: 0.76, // 相邻卡缩放基数（每远一层再递减）
    gap: 14,
    radius: 18,
    dim: 0.12,           // 远离中心的轻微变暗（不影响彩色）
    interval: 4.5,
    autoplay: true,
    loop: true
  };

  var root = document.getElementById('prismCarousel');
  var stage = document.getElementById('pcStage');
  var dotsBox = document.getElementById('pcDots');
  if (!root || !stage) return;

  var sourceCards = Array.prototype.slice.call(document.querySelectorAll('.grid-view .work-card[data-cat]'));
  var allItems = sourceCards.map(function (card) {
    var img = card.querySelector('img');
    return {
      href: card.getAttribute('href') || '',
      cat: (card.getAttribute('data-cat') || '').split(',')[0].trim(),
      src: img ? img.getAttribute('src') : '',
      alt: img ? img.getAttribute('alt') : '',
      title: (card.querySelector('.work-card__title') || {}).textContent || ''
    };
  });
  var items = allItems.slice();
  var nodes = [];
  var dotEls = [];

  var pos = 0, target = 0, velocity = 0, activeIndex = -1, autoAcc = 0;
  var dragging = false, moved = false, lastX = 0, lastT = 0;
  var downCard = null;   // pointerdown 命中的卡片（setPointerCapture 后 click 目标会变成容器）
  var hover = false, paused = false;
  var raf = 0, lastFrame = 0;
  var geo = { activeW: 300, activeH: 194, step: 230 };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrapOffset(raw, n) { return ((raw + n / 2) % n + n) % n - n / 2; }

  function buildNodes() {
    stage.innerHTML = '';
    nodes = [];
    if (dotsBox) dotsBox.innerHTML = '';
    dotEls = [];

    items.forEach(function (item, i) {
      var a = document.createElement('a');
      a.className = 'pc-card';
      a.href = item.href;
      a.setAttribute('aria-label', item.title);

      var media = document.createElement('div');
      media.className = 'pc-media';
      media.style.borderRadius = CFG.radius + 'px';
      var img = document.createElement('img');
      img.className = 'pc-img';
      img.src = item.src;
      img.alt = item.alt;
      img.draggable = false;
      media.appendChild(img);

      a.appendChild(media);

      var title = document.createElement('span');
      title.className = 'pc-title';
      title.textContent = item.title;
      a.appendChild(title);

      stage.appendChild(a);
      nodes.push({ el: a, img: img });

      if (dotsBox) {
        var dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'pc-dot';
        dot.setAttribute('data-index', String(i));
        dot.setAttribute('aria-label', '切换到第 ' + (i + 1) + ' 个作品：' + item.title);
        dotsBox.appendChild(dot);
        dotEls.push(dot);
      }
    });
    computeGeometry();
  }

  function computeGeometry() {
    var rect = root.getBoundingClientRect();
    var W = rect.width || 900;
    var H = rect.height || 460;
    var areaH = Math.max(180, H - 96); // 给底部圆点留空间
    var activeH = areaH * CFG.size;
    var activeW = activeH * CFG.aspect;
    var maxW = W * 0.40;
    if (activeW > maxW) { activeW = maxW; activeH = activeW / CFG.aspect; }
    geo.activeW = activeW;
    geo.activeH = activeH;
    geo.step = activeW * 0.92 + CFG.gap;   // 相邻卡中心距≈中心卡宽0.9倍（参考图比例）
    stage.style.perspective = (activeW * 2.8) + 'px';   // 缩短透视距离，强化扇形梯形感
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].el.style.width = activeW + 'px';
      nodes[i].el.style.height = activeH + 'px';
    }
  }

  function render() {
    var n = items.length;
    if (!n) return;
    var active = ((Math.round(pos) % n) + n) % n;

    if (active !== activeIndex) {
      activeIndex = active;
      for (var d = 0; d < dotEls.length; d++) {
        var on = d === active;
        dotEls[d].classList.toggle('is-active', on);
        dotEls[d].setAttribute('aria-selected', String(on));
      }
    }

    for (var i = 0; i < n; i++) {
      var off = wrapOffset(i - pos, n);
      var aOff = Math.abs(off);
      var scale = Math.max(0.45, 1 - aOff * 0.16);
      var x = off * geo.step;
      var z = -Math.min(aOff, 3) * geo.activeW * 0.28;
      var ry = -clamp(off, -2.5, 2.5) * 30;          // 扇形倾斜
      // 参考图：两侧卡片向下沉且向上+向外张开，形成弧线
      var arc = clamp(off, -3, 3);
      var y = arc * arc * 6;
      var rx = Math.abs(arc) > 0.1 ? -Math.min(Math.abs(arc), 2.5) * 2.2 : 0;
      var bright = 1 - CFG.dim * Math.min(aOff, 1.5);
      var op = aOff <= 2.2 ? 1 : clamp(3.2 - aOff, 0, 1);

      var el = nodes[i].el;
      el.style.transform = 'translate3d(' + (x - geo.activeW / 2).toFixed(2) + 'px,' +
        (y - geo.activeH / 2).toFixed(2) + 'px,' + z.toFixed(2) + 'px) rotateY(' + ry.toFixed(2) +
        'deg) rotateX(' + rx.toFixed(2) + 'deg) scale(' + scale.toFixed(3) + ')';
      el.style.opacity = op.toFixed(3);
      el.style.filter = 'brightness(' + bright.toFixed(3) + ')';
      el.style.zIndex = String(Math.round(100 - aOff * 10));
      el.style.pointerEvents = (aOff < 0.6 && op > 0.5) ? 'auto' : 'none';
      el.classList.toggle('is-active', i === active);
    }
  }

  function loop(now) {
    var dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    if (CFG.autoplay && !paused && !hover && !dragging && !document.hidden) {
      autoAcc += dt;
      if (autoAcc >= CFG.interval) { autoAcc = 0; target = Math.round(target) + 1; velocity = 0; }
    }
    if (!dragging) {
      if (Math.abs(target - pos) > 0.0005) pos += (target - pos) * Math.min(1, dt * 9);
      else pos = target;
      velocity *= Math.pow(0.02, dt);
      if (Math.abs(velocity) < 0.001) velocity = 0;
    }
    render();
    raf = requestAnimationFrame(loop);
  }

  function step(dir) { target = Math.round(pos) + dir; velocity = dir * 0.6; autoAcc = 0; }
  function goToIndex(idx) {
    var n = items.length || 1;
    var cur = Math.round(pos);
    target = cur + wrapOffset(idx - cur, n);
    velocity = 0; autoAcc = 0;
  }

  // 拖拽
  root.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.pc-arrow') || e.target.closest('.pc-dots')) return;
    dragging = true; moved = false;
    downCard = e.target.closest('.pc-card');
    lastX = e.clientX; lastT = performance.now();
    velocity = 0; autoAcc = 0;
    root.setPointerCapture && root.setPointerCapture(e.pointerId);
    root.classList.add('is-dragging');
  });
  root.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var now = performance.now();
    var dx = e.clientX - lastX;
    var dt = Math.max((now - lastT) / 1000, 0.001);
    if (Math.abs(dx) > 2) moved = true;
    var dpos = -dx / geo.step;
    pos += dpos; target = pos;
    velocity = velocity * 0.6 + (dpos / dt) * 0.4;
    lastX = e.clientX; lastT = now;
    render();
  });
  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    root.classList.remove('is-dragging');
    if (e && e.pointerId != null && root.releasePointerCapture) {
      try { root.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    velocity = clamp(velocity, -3, 3);
    target = Math.round(pos + velocity * 0.28);
  }
  root.addEventListener('pointerup', endDrag);
  root.addEventListener('pointercancel', endDrag);
  root.addEventListener('pointerenter', function () { hover = true; autoAcc = 0; });
  root.addEventListener('pointerleave', function () { hover = false; });

  root.addEventListener('click', function (e) {
    if (e.target.closest('.pc-arrow') || e.target.closest('.pc-dots')) return;
    if (moved) { moved = false; downCard = null; e.preventDefault(); return; }
    // setPointerCapture 后 click 的 target 会是容器，用 pointerdown 时记录的卡片
    var card = downCard || e.target.closest('.pc-card');
    downCard = null;
    if (card && card.getAttribute('href')) window.location.href = card.getAttribute('href');
  }, true);

  root.addEventListener('wheel', function (e) {
    e.preventDefault();
    step(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  root.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  // 箭头 + 圆点
  root.addEventListener('click', function (e) {
    var arrow = e.target.closest('.pc-arrow');
    if (arrow) {
      e.stopPropagation();
      step(arrow.getAttribute('data-act') === 'prev' ? -1 : 1);
      return;
    }
    var dot = e.target.closest('.pc-dot');
    if (dot) {
      e.stopPropagation();
      goToIndex(parseInt(dot.getAttribute('data-index'), 10) || 0);
    }
  });

  // 分类筛选联动
  function applyFilter(f) {
    items = (f === 'all') ? allItems.slice() : allItems.filter(function (it) { return it.cat === f; });
    pos = 0; target = 0; velocity = 0; activeIndex = -1; autoAcc = 0;
    buildNodes();
  }
  var filterRow = document.querySelector('.works-toolbar .filter-row');
  if (filterRow) {
    filterRow.addEventListener('click', function (e) {
      var pill = e.target.closest('.filter-pill[data-filter]');
      if (pill) applyFilter(pill.getAttribute('data-filter') || 'all');
    });
  }

  // 视图切换：覆盖流 <-> 宫格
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
    if (view === 'reel') { computeGeometry(); lastFrame = performance.now(); }
  }
  switches.forEach(function (b) {
    b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(computeGeometry, 120);
  });
  document.addEventListener('visibilitychange', function () { lastFrame = performance.now(); });

  buildNodes();
  setView('reel');
  lastFrame = performance.now();
  raf = requestAnimationFrame(loop);
})();
