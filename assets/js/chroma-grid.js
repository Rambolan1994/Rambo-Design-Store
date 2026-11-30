/* ============================================================
   ChromaGrid · 作品集宫格视图（原生实现，复刻 React Bits ChromaGrid）
   默认图黑白，彩色聚光灯跟随鼠标；每张卡有独立 accent 色从底部发光、边框发光
   每张卡独立追踪光标与明暗，互不串联（修复跨卡串光 bug）
   参数：columns=3 / minCardWidth=180 / gap=12 / radius=260 / damping=0.45 / fadeOut=0.6
   静态站无 React 构建链，故用原生 CSS 变量 + rAF 复刻
   ============================================================ */
(function () {
  'use strict';
  var root = document.querySelector('.grid-view .chroma-grid');
  if (!root) return;

  var CFG = { damping: 0.45, fadeOut: 0.6, spotlight: true };
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var raf = 0, last = 0;
  var cards = [];

  // 每张卡独立的动画状态
  function makeCard(el) {
    var media = el.querySelector('[data-chroma-area]');
    return {
      el: el,
      media: media,
      ox: 0, oy: 0,
      x: 0, y: 0, tx: 0, ty: 0,
      power: 0, target: 0,
      primed: false
    };
  }

  // 计算图片区域相对卡片的偏移，供图片层 mask 的局部坐标换算
  function place() {
    if (!root || root.offsetParent === null) return;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c.media) continue;
      var cb = c.el.getBoundingClientRect();
      var mb = c.media.getBoundingClientRect();
      c.ox = mb.left - cb.left;
      c.oy = mb.top - cb.top;
    }
  }

  function paint(c) {
    c.el.style.setProperty('--chroma-x', c.x.toFixed(2) + 'px');
    c.el.style.setProperty('--chroma-y', c.y.toFixed(2) + 'px');
    c.el.style.setProperty('--chroma-ix', (c.x - c.ox).toFixed(2) + 'px');
    c.el.style.setProperty('--chroma-iy', (c.y - c.oy).toFixed(2) + 'px');
    c.el.style.setProperty('--chroma-power', c.power.toFixed(4));
  }

  function frame(now) {
    raf = 0;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    var follow = reduce ? 1 : 1 - Math.exp(-dt / Math.max(0.01, CFG.damping * 0.32));
    var active = false;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      // 已静止且处于熄灭状态的卡片跳过，避免无谓重绘
      if (c.power <= 0.0001 && c.target === 0 && Math.abs(c.tx - c.x) < 0.1) continue;
      c.x += (c.tx - c.x) * follow;
      c.y += (c.ty - c.y) * follow;
      var span = c.target > c.power ? 0.1 : Math.max(0.02, CFG.fadeOut * 0.35);
      c.power += (c.target - c.power) * (reduce ? 1 : 1 - Math.exp(-dt / span));
      if (Math.abs(c.tx - c.x) < 0.1 && Math.abs(c.ty - c.y) < 0.1 && Math.abs(c.target - c.power) < 0.002) {
        c.x = c.tx; c.y = c.ty; c.power = c.target;
      } else {
        active = true;
      }
      paint(c);
    }
    if (active) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  function onMove(c, e) {
    if (!CFG.spotlight) return;
    var rect = c.el.getBoundingClientRect();
    c.tx = e.clientX - rect.left;
    c.ty = e.clientY - rect.top;
    if (!c.primed || c.power < 0.02) {
      c.x = c.tx; c.y = c.ty; c.primed = true;
    }
    c.target = 1;
    wake();
  }
  function onLeave(c) { c.target = 0; wake(); }

  function bind() {
    var nodes = root.querySelectorAll('.chroma-card');
    cards = [];
    for (var i = 0; i < nodes.length; i++) {
      var c = makeCard(nodes[i]);
      cards.push(c);
      (function (card) {
        card.el.addEventListener('pointermove', function (e) { onMove(card, e); });
        card.el.addEventListener('pointerdown', function (e) { onMove(card, e); });
        card.el.addEventListener('pointerenter', function (e) { onMove(card, e); });
        card.el.addEventListener('pointerleave', function () { onLeave(card); });
        card.el.addEventListener('pointercancel', function () { onLeave(card); });
      })(c);
    }
    place();
  }

  bind();

  if (window.ResizeObserver) new ResizeObserver(function () { place(); }).observe(root);
  window.addEventListener('resize', place);

  // 筛选 / 视图切换改变可见卡片后重算偏移
  var filterRow = document.querySelector('.works-toolbar .filter-row');
  if (filterRow) filterRow.addEventListener('click', function () { setTimeout(place, 0); });
  document.querySelectorAll('.view-switch__btn').forEach(function (b) {
    b.addEventListener('click', function () { setTimeout(place, 0); });
  });
})();
