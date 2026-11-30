/* ============================================================
   CircularCarousel · 作品集圆柱轮播（原生实现，复刻 React Bits CircularCarousel）
   用法示例参数：preset=cylinder / intro=rise / cardWidth=220 / gap=96
                 speed=14(°/s) / captions=true / autoplay=drift
   用户要求：图片比例 16:9；点击卡片跳转作品详情
   静态站无 React 构建链，故用 CSS 3D transform + rAF 原生复刻
   cylinder 预设：axis=y / tilt=-5 / perspective=2500 / curve=1 / spread=1
                  inward=false / billboard=false / depthFade=0.55 / parallax=0.3
   ============================================================ */
(function () {
  'use strict';
  if (!document.body.classList.contains('works')) return;

  var CFG = {
    cardWidth: 220,
    aspect: 16 / 9,       // 用户要求 16:9
    gap: 52,
    speed: 14,            // 度/秒 drift
    intro: 'rise',
    tilt: -5,
    perspective: 2500,
    curve: 1,
    spread: 1,
    depthFade: 0.55,
    parallax: 0.3,
    stretch: 0.5,
    momentum: 0.6,
    cornerRadius: 12,
    captions: true,
    direction: 'left'
  };
  var TO_RAD = Math.PI / 180;
  var INTRO_MS = { rise: 1400, assemble: 1500, spin: 1800, none: 0 };
  var CAPTION_SPACE = 76;
  var DRAG_THRESHOLD = 5;

  var root = document.getElementById('circularCarousel');
  var view = document.getElementById('ccView');
  var stage = document.getElementById('ccStage');
  var camera = document.getElementById('ccCamera');
  var ring = document.getElementById('ccRing');
  var capTitle = document.getElementById('ccTitle');
  var capSub = document.getElementById('ccSub');
  var countEl = document.getElementById('ccCount');
  var captionEl = document.getElementById('ccCaption');
  var live = document.getElementById('ccLive');
  if (!root || !stage || !camera || !ring) return;

  var sourceCards = Array.prototype.slice.call(document.querySelectorAll('.grid-view .work-card[data-cat]'));
  var allItems = sourceCards.map(function (card) {
    var img = card.querySelector('img');
    return {
      href: card.getAttribute('href') || '',
      cat: (card.getAttribute('data-cat') || '').split(',')[0].trim(),
      src: img ? img.getAttribute('src') : '',
      alt: img ? img.getAttribute('alt') : '',
      title: (card.querySelector('.work-card__title') || {}).textContent || '',
      meta: (card.querySelector('.work-card__meta') || {}).textContent || '',
      tag: (card.querySelector('.work-card__tag-label') || {}).textContent || ''
    };
  });
  var items = allItems.slice();
  var cardEls = [];

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var step = 0, radius = 0, cardW = CFG.cardWidth, cardH = 0;

  var state = {
    angle: 0, velocity: 0, target: null, dir: CFG.direction === 'right' ? 1 : -1,
    press: null, drag: false, hover: false, suppressClick: false,
    pointer: { inside: false, x: 0, y: 0 }, yaw: 0, pitch: 0,
    introStart: 0, introDone: false, holdUntil: 0,
    fit: 1, shift: 0, last: 0, active: -1,
    downCard: null
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function wrap(deg) { return ((((deg + 180) % 360) + 360) % 360) - 180; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 4); }
  function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }
  function pad2(n) { return ('0' + n).slice(-2); }
  function rotX(p, deg) {
    var r = deg * TO_RAD, c = Math.cos(r), s = Math.sin(r);
    return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
  }
  function rotY(p, deg) {
    var r = deg * TO_RAD, c = Math.cos(r), s = Math.sin(r);
    return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  }

  function computeRadius() {
    var n = Math.max(items.length, 3);
    var pitchLen = (cardW + CFG.gap) * CFG.spread;
    var chord = pitchLen / (2 * Math.sin(Math.PI / n));
    var arc = (n * pitchLen) / (2 * Math.PI);
    radius = Math.max(chord + (arc - chord) * CFG.curve, cardW * 0.6);
    step = 360 / Math.max(items.length, 1);
  }

  // 背景框撑满首屏，但为底部 CTA「聊聊合作」栏留出空间，让二者同处首屏
  function fitViewportHeight() {
    var panel = document.querySelector('.reel-view');
    if (!panel || panel.offsetParent === null) return;
    var cta = document.querySelector('.cta-block');
    var content = document.querySelector('.works .content');
    var gap = content ? (parseFloat(getComputedStyle(content).rowGap) || 40) : 40;
    var ctaH = cta ? cta.getBoundingClientRect().height : 0;
    var docTop = root.getBoundingClientRect().top + window.pageYOffset;
    var bottomBreath = 20;
    var h = Math.round(window.innerHeight - docTop - gap - ctaH - bottomBreath);
    root.style.height = Math.max(280, h) + 'px';
  }

  function measure() {
    fitViewportHeight();
    var rect = root.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var room = CFG.captions ? CAPTION_SPACE : 0;
    // 留出左右边距，图片稍微收小：降低容器利用率（下方仍放开 fit 上限）
    var width = rect.width * 0.88;
    var height = (rect.height - room) * 0.90;
    var P = CFG.perspective;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    var corners = [
      [-cardW / 2, -cardH / 2], [cardW / 2, -cardH / 2],
      [-cardW / 2, cardH / 2], [cardW / 2, cardH / 2]
    ];
    for (var a = -180; a <= 180; a += 180 / 24) {
      for (var k = 0; k < corners.length; k++) {
        var p = rotX(rotY([corners[k][0], corners[k][1], radius], a), CFG.tilt);
        p = [p[0], p[1], p[2] - radius];
        if (p[2] >= P * 0.95) continue;
        var factor = P / (P - p[2]);
        minX = Math.min(minX, p[0] * factor); maxX = Math.max(maxX, p[0] * factor);
        minY = Math.min(minY, p[1] * factor); maxY = Math.max(maxY, p[1] * factor);
      }
    }
    var spanX = Math.max(maxX - minX, 1);
    var spanY = Math.max(maxY - minY, 1);
    // 不再限制 fit<=1，让圆柱按容器宽高等比放大到撑满
    var fit = Math.min(width / spanX, height / spanY);
    state.fit = fit;
    state.shift = -((minY + maxY) / 2) * fit - room / 2;
    stage.style.perspective = P + 'px';
    stage.style.transform = 'translate3d(0,' + state.shift.toFixed(2) + 'px,0) scale(' + fit.toFixed(4) + ')';
  }

  function buildNodes() {
    ring.innerHTML = '';
    cardEls = [];
    cardW = CFG.cardWidth;
    cardH = cardW / CFG.aspect;
    computeRadius();

    items.forEach(function (item, index) {
      var card = document.createElement('div');
      card.className = 'cc-card';
      card.setAttribute('data-cc-index', String(index));
      card.setAttribute('role', 'group');
      card.setAttribute('aria-roledescription', 'slide');
      card.setAttribute('aria-label', (item.title || item.alt || ('Image ' + (index + 1))) + ', ' + (index + 1) + ' of ' + items.length);

      var face = document.createElement('div');
      face.className = 'cc-face';
      face.style.width = cardW + 'px';
      face.style.height = cardH + 'px';
      face.style.left = (-cardW / 2) + 'px';
      face.style.top = (-cardH / 2) + 'px';
      face.style.borderRadius = CFG.cornerRadius + 'px';

      var img = document.createElement('img');
      img.className = 'cc-img';
      img.src = item.src;
      img.alt = '';
      img.draggable = false;
      img.decoding = 'async';
      face.appendChild(img);

      var shade = document.createElement('div');
      shade.className = 'cc-shade';
      face.appendChild(shade);

      // 直接给卡片绑定点击：3D transform 下事件 target 可能落到 stage，直接绑定更可靠
      (function (idx) {
        card.addEventListener('click', function (e) {
          e.stopPropagation();
          if (state.suppressClick) return;
          var href = items[idx] && items[idx].href;
          if (href) window.location.href = href;
        });
      })(index);

      card.appendChild(face);
      ring.appendChild(card);
      cardEls.push({ el: card, shade: shade, face: face });
    });
    resizeFix();
    measure();
  }

  function resizeFix() {
    root.style.setProperty('--cc-radius', CFG.cornerRadius + 'px');
    root.style.setProperty('--cc-fade', '#000000');
  }

  var captionTimer = null;
  function updateCaption(index, immediate) {
    var it = items[index];
    if (!it) return;
    var apply = function () {
      if (capTitle) capTitle.textContent = it.title || it.alt;
      if (capSub) capSub.textContent = it.meta + ' · ' + it.tag;
      if (countEl) countEl.textContent = pad2(index + 1) + ' / ' + pad2(items.length);
      if (live) live.textContent = (it.title || it.alt) + ', ' + (index + 1) + ' of ' + items.length;
      if (captionEl) captionEl.classList.remove('is-fading');
    };
    clearTimeout(captionTimer);
    if (immediate || !captionEl) { apply(); return; }
    // 先淡出旧信息，再更新内容并淡入
    captionEl.classList.add('is-fading');
    captionTimer = setTimeout(apply, 260);
  }

  function introLift(base, elapsed) {
    if (!CFG.intro || CFG.intro === 'none' || state.introDone) return 0;
    if (reduce) { state.introDone = true; return 0; }
    var introType = CFG.intro;
    var reach = Math.abs(wrap(base + state.angle));
    var delay = (reach / 180) * 480;
    if (introType === 'rise') {
      var p = easeOutQuint(clamp((elapsed - delay) / 900, 0, 1));
      return (1 - p) * (root.clientHeight * 0.55 + cardH);
    }
    return 0;
  }

  function render(now) {
    var n = items.length;
    if (!n) return;
    var introType = reduce ? 'none' : CFG.intro;
    var introLen = INTRO_MS[introType] || 0;
    if (!state.introDone) {
      if (!state.introStart) state.introStart = now;
      if (introLen === 0 || now - state.introStart >= introLen) state.introDone = true;
    }
    var elapsed = state.introStart ? now - state.introStart : 0;

    var swell = 1 + CFG.stretch * 0.12 * Math.min(1, Math.abs(state.velocity) / 420);
    var R = radius * swell;

    camera.style.transform = 'translate3d(0,0,' + (-R).toFixed(2) + 'px) rotateX(' +
      (CFG.tilt + state.pitch).toFixed(2) + 'deg) rotateY(' + state.yaw.toFixed(2) + 'deg)';
    ring.style.transform = 'rotateY(' + state.angle.toFixed(3) + 'deg)';

    for (var i = 0; i < n; i++) {
      var base = i * step;
      var lift = introLift(base, elapsed);
      var transform = 'rotateY(' + base.toFixed(3) + 'deg) translateZ(' + R.toFixed(2) + 'px)';
      if (lift) transform += ' translateY(' + lift.toFixed(2) + 'px)';
      var rec = cardEls[i];
      rec.el.style.transform = transform;

      var world = wrap(base + state.angle);
      var facing = Math.cos(world * TO_RAD);
      // 背面（facing<0）保留可见图案，仅适度压暗，避免黑漆漆一片
      var fade = facing < 0
        ? 0.24 + 0.22 * Math.pow(-facing, 0.8)
        : CFG.depthFade * Math.pow((1 - facing) / 2, 1.25);
      rec.shade.style.setProperty('--cc-depth', fade.toFixed(3));
      rec.el.style.pointerEvents = facing > 0.15 ? 'auto' : 'none';
      rec.el.classList.toggle('is-front', facing > 0.85);
    }

    var idx = ((Math.round(-state.angle / step) % n) + n) % n || 0;
    if (idx !== state.active) {
      state.active = idx;
      updateCaption(idx);
    }
  }

  function advance(dt, now) {
    var paused = (state.hover && !state.drag) || now < state.holdUntil;
    var cruise = !paused && !state.drag && state.introDone ? (reduce ? 0 : CFG.speed * state.dir) : 0;
    var busy = !state.introDone || state.drag;

    if (state.drag) {
      // velocity 由拖拽采样设置
    } else if (state.target !== null) {
      var remaining = dt;
      var SPRING = 118;
      var damping = 2 * Math.sqrt(SPRING);
      while (remaining > 0) {
        var h = Math.min(remaining, 1 / 240);
        var accel = SPRING * (state.target - state.angle) - damping * state.velocity;
        state.velocity += accel * h;
        state.angle += state.velocity * h;
        remaining -= h;
      }
      if (Math.abs(state.target - state.angle) < 0.004 && Math.abs(state.velocity) < 0.03) {
        state.angle = state.target; state.velocity = 0; state.target = null;
      }
      busy = true;
    } else {
      var tau = 0.18 + CFG.momentum * 1.5;
      state.velocity += (cruise - state.velocity) * (1 - Math.exp(-dt / tau));
      state.angle += state.velocity * dt;
      busy = busy || cruise !== 0 || Math.abs(state.velocity) > 0.01;
    }
    if (now < state.holdUntil) busy = true;

    var ease = 1 - Math.exp(-dt / 0.35);
    var aimYaw = state.pointer.inside ? state.pointer.x * CFG.parallax * 9 : 0;
    var aimPitch = state.pointer.inside ? -state.pointer.y * CFG.parallax * 6 : 0;
    state.yaw += (aimYaw - state.yaw) * ease;
    state.pitch += (aimPitch - state.pitch) * ease;
    if (Math.abs(aimYaw - state.yaw) > 0.01 || Math.abs(aimPitch - state.pitch) > 0.01) busy = true;
    return busy;
  }

  var raf = 0, visible = true;
  function frame(now) {
    raf = 0;
    var dt = state.last ? Math.min((now - state.last) / 1000, 0.05) : 1 / 60;
    state.last = now;
    var busy = advance(dt, now);
    render(now);
    if (busy && visible && !document.hidden) raf = requestAnimationFrame(frame);
    else state.last = 0;
  }
  function wake() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }

  function nearest(angle) { return Math.round(angle / step) * step; }

  function updatePointer(e) {
    var rect = root.getBoundingClientRect();
    state.pointer.x = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    state.pointer.y = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  }

  function onPointerDown(e) {
    state.suppressClick = false;
    if (e.button !== 0) return;
    state.downCard = e.target.closest ? e.target.closest('.cc-card') : null;
    state.press = {
      id: e.pointerId, x: e.clientX, y: e.clientY, angle: state.angle,
      moved: false, samples: [{ time: performance.now(), angle: state.angle }]
    };
  }
  function onPointerMove(e) {
    if (e.pointerType === 'mouse') { state.pointer.inside = true; updatePointer(e); }
    var press = state.press;
    if (!press || press.id !== e.pointerId) { wake(); return; }
    var delta = e.clientX - press.x;
    var cross = e.clientY - press.y;
    if (!press.moved) {
      if (Math.abs(delta) < DRAG_THRESHOLD) return;
      press.moved = true;
      state.drag = true; state.target = null; state.velocity = 0;
      root.classList.add('is-dragging');
      try { root.setPointerCapture(e.pointerId); } catch (err) {}
    }
    var perPixel = 180 / (Math.PI * radius * state.fit);
    state.angle = press.angle + delta * perPixel;
    var now = performance.now();
    press.samples.push({ time: now, angle: state.angle });
    while (press.samples.length > 2 && now - press.samples[0].time > 110) press.samples.shift();
    wake();
  }
  function releasePointer(e) {
    var press = state.press;
    if (!press || press.id !== e.pointerId) return;
    state.press = null;
    if (!press.moved) return;
    state.drag = false;
    root.classList.remove('is-dragging');
    state.suppressClick = true;
    var first = press.samples[0], last = press.samples[press.samples.length - 1];
    var span = (last.time - first.time) / 1000;
    var velocity = span > 0.008 ? clamp((last.angle - first.angle) / span, -1400, 1400) : 0;
    state.velocity = velocity;
    if (Math.abs(velocity) > 60) state.dir = Math.sign(velocity);
    var coasting = !state.hover;
    state.target = nearest(state.angle + velocity * (0.18 + CFG.momentum * 1.5) * 0.55);
    if (coasting) state.holdUntil = performance.now() + 900;
    wake();
  }
  function onPointerEnter(e) { if (e.pointerType === 'mouse') { state.hover = true; wake(); } }
  function onPointerLeave(e) {
    if (e.pointerType === 'mouse') { state.hover = false; state.pointer.inside = false; }
    wake();
  }

  function onClick(e) {
    if (state.suppressClick) { state.suppressClick = false; return; }
    var card = state.downCard || (e.target.closest ? e.target.closest('.cc-card') : null);
    state.downCard = null;
    if (card) {
      var idx = parseInt(card.getAttribute('data-cc-index'), 10) || 0;
      var href = items[idx] && items[idx].href;
      if (href) window.location.href = href;
      return;
    }
    // 3D 变换下部分浏览器命中目标落到 stage：仅当点击落在前卡可见包围区时才兜底跳转
    var front = document.querySelector('.cc-card.is-front .cc-face');
    if (front) {
      var b = front.getBoundingClientRect();
      var pad = 30;
      if (e.clientX >= b.left - pad && e.clientX <= b.right + pad &&
          e.clientY >= b.top - pad && e.clientY <= b.bottom + pad) {
        var fhref = items[state.active] && items[state.active].href;
        if (fhref) window.location.href = fhref;
      }
    }
  }

  function onWheel(e) {
    var delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.deltaY);
    if (!delta) return;
    e.preventDefault();
    var perPixel = 180 / (Math.PI * radius * state.fit);
    state.target = null;
    state.angle -= delta * perPixel;
    state.velocity = -delta * perPixel * 30;
    state.holdUntil = performance.now() + 1200;
    wake();
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); focusBy(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); focusBy(-1); }
    else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
    else if (e.key === 'End') { e.preventDefault(); goTo(items.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      var href = items[state.active] && items[state.active].href;
      if (href) window.location.href = href;
    }
  }
  function focusBy(delta) {
    var base = state.target !== null ? state.target : nearest(state.angle);
    state.target = base - delta * step;
    state.holdUntil = performance.now() + 2800;
    wake();
  }
  function goTo(index) {
    var target = -index * step;
    target += 360 * Math.round((state.angle - target) / 360);
    state.target = target;
    state.holdUntil = performance.now() + 2800;
    wake();
  }

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('pointermove', onPointerMove);
  root.addEventListener('pointerup', releasePointer);
  root.addEventListener('pointercancel', releasePointer);
  root.addEventListener('pointerenter', onPointerEnter);
  root.addEventListener('pointerleave', onPointerLeave);
  root.addEventListener('click', onClick);
  root.addEventListener('wheel', onWheel, { passive: false });
  root.addEventListener('keydown', onKeyDown);

  // 分类筛选联动
  function applyFilter(f) {
    items = (f === 'all') ? allItems.slice() : allItems.filter(function (it) { return it.cat === f; });
    state.angle = 0; state.velocity = 0; state.target = null; state.active = -1;
    state.introStart = 0; state.introDone = false;
    buildNodes();
    updateCaption(0, true);
    wake();
  }
  var filterRow = document.querySelector('.works-toolbar .filter-row');
  if (filterRow) {
    filterRow.addEventListener('click', function (e) {
      var pill = e.target.closest('.filter-pill[data-filter]');
      if (pill) applyFilter(pill.getAttribute('data-filter') || 'all');
    });
  }

  // 视图切换：圆柱轮播 <-> 宫格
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
    if (view === 'reel') { measure(); wake(); }
  }
  switches.forEach(function (b) {
    b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
  });

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measure, 120);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; state.last = 0; }
    else wake();
  });
  var io = new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
    if (visible) wake();
    else { cancelAnimationFrame(raf); raf = 0; state.last = 0; }
  });
  io.observe(root);

  buildNodes();
  updateCaption(0, true);
  setView('reel');
  state.last = performance.now();
  raf = requestAnimationFrame(frame);

  // 字体/图片加载会改变标题区高度 → 框顶位置变化，需重算撑满高度
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { measure(); });
  }
  window.addEventListener('load', function () { measure(); });
})();
