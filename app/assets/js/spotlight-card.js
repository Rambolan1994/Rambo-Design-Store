/* ============================================================
   SpotlightCard · 网站收藏 / 知识库卡片聚光灯（原生实现，复刻 React Bits）
   忠实参数：theme=dark / spotlightColor=#ffffff / intensity=0.15
   spotlightSize=240 / softness=0.7 / shape=circle / borderGlow=0.6
   proximity=80 / smoothing=0.3 / grain=0 / ambient=false / flare
   仅叠加光效层，不改动卡片间距/边距/布局/字体/颜色
   ============================================================ */
(function () {
  'use strict';
  // 页面 → 容器 + 卡片选择器。两处共用同一套光效与参数
  var TARGETS = [
    { root: '.bookmarks .site-grid', card: '.site-card' },
    { root: '.kb .grid-3', card: '.article-card' }
  ];
  var roots = [];
  for (var t = 0; t < TARGETS.length; t++) {
    var node = document.querySelector(TARGETS[t].root);
    if (node) roots.push({ el: node, card: TARGETS[t].card });
  }
  if (!roots.length) return;

  var CFG = {
    color: '#ffffff',
    intensity: 0.15,
    size: 240,
    softness: 0.7,
    borderGlow: 0.6,
    proximity: 80,
    smoothing: 0.3,
    flare: true,
    ambient: false
  };
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // 与官方 falloff 完全一致的衰减曲线（softness 控制核心亮度与边缘平滑）
  function falloff(color, softness) {
    var soft = clamp(softness, 0, 1);
    var core = Math.pow(1 - soft, 1.5) * 0.85;
    function stop(alpha, at) {
      return 'color-mix(in srgb, ' + color + ' ' + (alpha * 100).toFixed(2) + '%, transparent) ' + (at * 100).toFixed(2) + '%';
    }
    var list = [stop(1, 0)];
    for (var i = 0; i <= 14; i++) {
      var t = core + ((1 - core) * i) / 14;
      var g = (t - core) / (1 - core);
      var smooth = 1 - g * g * (3 - 2 * g);
      var glow = Math.exp(-4.6 * g * g) * (1 - Math.pow(g, 6));
      list.push(stop(smooth + (glow - smooth) * soft, t));
    }
    return list.join(', ');
  }

  var FILL = falloff(CFG.color, CFG.softness);
  var EDGE = falloff(CFG.color, 1);
  var state = { x: 0, y: 0, presence: 0, flare: 0, pressed: false, time: Math.random() * 60, visible: true };
  var pointer = { x: 0, y: 0, active: false };
  var focus = null;
  var keyboardNav = false;
  var cards = [];
  var raf = 0, last = 0, alive = true;

  // 卡片自身状态（每张独立，避免串光）
  function makeCard(el) {
    return { el: el, x: 0, y: 0, presence: 0, flare: 0, pressed: false, time: Math.random() * 60,
      drawnLight: '', drawnEdge: '', primed: false };
  }

  function gradient(size, x, y, stops) {
    return 'radial-gradient(circle ' + size.toFixed(1) + 'px at ' + x.toFixed(1) + 'px ' + y.toFixed(1) + 'px, ' + stops + ')';
  }

  function paint(c) {
    var size = CFG.size * (1 + 0.2 * c.flare);
    var boost = 1 + 0.7 * c.flare;
    var fill = gradient(size, c.x, c.y, FILL);
    var rim = gradient(CFG.size * 0.6, c.x, c.y, EDGE);
    if (fill !== c.drawnLight) {
      c.drawnLight = fill;
      c.el.style.setProperty('--sp-light-bg', fill);
    }
    if (rim !== c.drawnEdge) {
      c.drawnEdge = rim;
      c.el.style.setProperty('--sp-edge-bg', rim);
    }
    c.el.style.setProperty('--sp-light-op', String(Math.min(1, c.presence * CFG.intensity * boost)));
    c.el.style.setProperty('--sp-edge-op', String(Math.min(1, c.presence * CFG.borderGlow * boost)));
  }

  function tick(now) {
    raf = 0;
    if (!alive) return;
    var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;

    var active = false;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      var el = c.el;
      if (el.offsetParent === null) continue; // 被筛选隐藏的卡片跳过
      var rect = el.getBoundingClientRect();
      var tx = c.x, ty = c.y, target = 0;

      if (focus && el.contains(focus)) {
        var box = focus.getBoundingClientRect();
        tx = box.left + box.width / 2 - rect.left;
        ty = box.top + box.height / 2 - rect.top;
        target = 1;
      } else if (pointer.active) {
        tx = pointer.x - rect.left;
        ty = pointer.y - rect.top;
        var gap = Math.hypot(Math.max(0, -tx, tx - rect.width), Math.max(0, -ty, ty - rect.height));
        if (gap === 0) target = 1;
        else if (CFG.proximity > 0) target = Math.pow(Math.max(0, 1 - gap / CFG.proximity), 2);
      }

      if (c.presence < 0.02 && target > 0 && !CFG.ambient) { c.x = tx; c.y = ty; }
      var follow = reduce || CFG.smoothing === 0 ? 1 : 1 - Math.exp(-dt / (0.015 + CFG.smoothing * 0.22));
      c.x += (tx - c.x) * follow;
      c.y += (ty - c.y) * follow;
      var fade = reduce ? 1 : 1 - Math.exp(-dt / (target > c.presence ? 0.1 : 0.32));
      c.presence += (target - c.presence) * fade;
      if (Math.abs(target - c.presence) < 0.002) c.presence = target;

      var press = c.pressed && CFG.flare && !reduce ? 1 : 0;
      c.flare += (press - c.flare) * (1 - Math.exp(-dt / (press ? 0.05 : 0.28)));
      if (Math.abs(press - c.flare) < 0.002) c.flare = press;

      paint(c);
      var moving = Math.abs(tx - c.x) > 0.1 || Math.abs(ty - c.y) > 0.1;
      if (moving || c.presence !== target || c.flare !== press) active = true;
    }
    if (active) raf = requestAnimationFrame(tick);
    else last = 0;
  }

  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  // 为每张卡片绑定独立状态
  function makeCardBound(el) {
    var c = makeCard(el);
    el.addEventListener('pointerdown', function (e) {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
      c.pressed = true; wake();
    });
    el.addEventListener('pointerenter', function (e) {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true; wake();
    });
    el.addEventListener('focusin', function (e) {
      if (!(e.target && e.target.matches && e.target.matches(':focus-visible'))) return;
      // 锚点导航（如 knowledge.html#zhailu）会自动把焦点给目标卡片，
      // 这不是用户主动聚焦，忽略以免光效卡在卡片上不灭；键盘 Tab 仍保留聚焦光效
      var anchored = !keyboardNav && location.hash && location.hash === '#' + e.target.id;
      keyboardNav = false;
      if (anchored) return;
      focus = e.target; wake();
    });
    el.addEventListener('focusout', function (e) {
      if (el.contains(e.relatedTarget)) return;
      focus = null; wake();
    });
    return c;
  }

  // 统一的全局事件
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Tab' || e.keyCode === 9) keyboardNav = true;
  }, true);
  window.addEventListener('pointermove', function (e) {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
    // 官方逻辑：proximity>0 时任意移动都唤醒（ambient 关闭时无需 visible 门控）
    if (state.presence > 0 || CFG.proximity > 0) wake();
  }, { passive: true });
  document.addEventListener('pointerout', function (e) {
    if (e.relatedTarget) return;
    pointer.active = false; wake();
  });
  window.addEventListener('pointerup', function (e) {
    if (e.pointerType !== 'mouse') pointer.active = false;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].pressed) { cards[i].pressed = false; wake(); }
    }
  });
  window.addEventListener('scroll', function () { if (pointer.active) wake(); }, { capture: true, passive: true });

  // 页面切换 / 后退恢复 / 锚点变化时强制熄灭，避免焦点或指针状态残留导致常亮
  function resetGlow() {
    focus = null;
    pointer.active = false;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      c.pressed = false; c.presence = 0; c.flare = 0; c.x = 0; c.y = 0;
      c.el.style.setProperty('--sp-light-op', '0');
      c.el.style.setProperty('--sp-edge-op', '0');
    }
    wake();
  }
  window.addEventListener('hashchange', resetGlow);
  window.addEventListener('pageshow', resetGlow);

  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) state.visible = true;
      }
      if (state.visible) wake();
    });
    for (var k = 0; k < roots.length; k++) io.observe(roots[k].el);
  }

  function collect() {
    var out = [];
    for (var i = 0; i < roots.length; i++) {
      var nodes = roots[i].el.querySelectorAll(roots[i].card);
      for (var j = 0; j < nodes.length; j++) out.push(makeCardBound(nodes[j]));
    }
    return out;
  }
  function count() {
    var n = 0;
    for (var i = 0; i < roots.length; i++) n += roots[i].el.querySelectorAll(roots[i].card).length;
    return n;
  }

  // 初始化绑定
  cards = collect();

  // 动态新增的卡片（本地存储恢复 / 筛选）也能获得效果
  if (window.MutationObserver) {
    var mo = new MutationObserver(function () {
      if (count() === cards.length) return;
      cards = collect(); wake();
    });
    for (var m = 0; m < roots.length; m++) mo.observe(roots[m].el, { childList: true, subtree: true });
  }

  wake();
})();
