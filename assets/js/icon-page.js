/* ============================================================
   图标资源页交互：网格渲染 / 搜索 / 分类 / 视图 / 属性联动
   数据源 window.ICON_DATA 由 Ardot 设计稿 226:1 导出
   ============================================================ */
(function () {
  'use strict';

  function init() {
    var grid = document.getElementById('icGrid');
    if (!grid || !window.ICON_DATA) return;

    // IconPark 官方 8 个颜色设置，四种主题各自引用不同字段
    // 白色通道随站点明暗主题自适应：夜间=纯白（设计稿），日间=深灰（浅底可见）
    function themeInk() {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? '#FFFFFF' : '#22262D';
    }
    // 需要随主题联动的字段（描边/填充主色）；固定彩（蓝/青）不联动
    var THEME_INK_FIELDS = ['lineColor','fillColor','twoStrokeColor','outStrokeColor','innerStrokeColor'];
    function makeDefaults() {
      var ink = themeInk();
      return {
        lineColor: ink,             // 线性：描边颜色
        fillColor: ink,             // 填充：填充颜色
        twoStrokeColor: ink,        // 双色：描边颜色
        twoFillColor: '#2F88FF',    // 双色：填充颜色
        outStrokeColor: ink,        // 多色：外部描边
        outFillColor: '#2F88FF',    // 多色：外部填充
        innerStrokeColor: ink,      // 多色：内部描边
        innerFillColor: '#43CCF8'   // 多色：内部填充
      };
    }
    var DEFAULT_COLORS = makeDefaults();
    var state = {
      size: 24, stroke: 2,
      colors: Object.assign({}, DEFAULT_COLORS),
      view: 'grid', cat: '全部', style: 'outline',
      linecap: 'round', linejoin: 'round'
    };
    // 每种主题显示的颜色控件（key → 文案），与官方 opt_* 标签一致
    var STYLE_FIELDS = {
      outline: [{ key: 'lineColor', label: '描边颜色' }],
      filled: [{ key: 'fillColor', label: '填充颜色' }],
      'two-tone': [{ key: 'twoStrokeColor', label: '描边颜色' }, { key: 'twoFillColor', label: '填充颜色' }],
      'multi-color': [
        { key: 'outStrokeColor', label: '外部描边颜色' },
        { key: 'outFillColor', label: '外部填充颜色' },
        { key: 'innerStrokeColor', label: '内部描边颜色' },
        { key: 'innerFillColor', label: '内部填充颜色' }
      ]
    };
    var query = '';
    var pageSize = 240;      // 每批渲染数量，避免一次性插入 2658 张卡片卡顿
    var renderCount = pageSize;

    function escapeHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    // 取所选颜色的反色，作为填充主题下内部描边的「相反颜色」
    function invertColor(hex) {
      var h = String(hex).replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      if (isNaN(n)) return '#FFFFFF';
      var r = 255 - ((n >> 16) & 255);
      var g = 255 - ((n >> 8) & 255);
      var b = 255 - (n & 255);
      return '#' + ('000000' + ((r << 16) | (g << 8) | b).toString(16)).slice(-6).toUpperCase();
    }

    // IconPark 官方模板：同一套形状通过 colors[0..3] 切换四种主题。
    // c0/c1 主体跟随所选颜色；填充主题下 c2/c3 内部描边取反色；尺寸由外层 svg 控制，粗细由 applyStroke 缩放。
    var STYLE_COLORS = {
      outline: function (c) { return [c.lineColor, 'none', c.lineColor, 'none']; },
      filled: function (c) { var inv = invertColor(c.fillColor); return [c.fillColor, c.fillColor, inv, inv]; },
      'two-tone': function (c) { return [c.twoStrokeColor, c.twoFillColor, c.twoStrokeColor, c.twoFillColor]; },
      'multi-color': function (c) { return [c.outStrokeColor, c.outFillColor, c.innerStrokeColor, c.innerFillColor]; }
    };
    function renderSvg(raw, key) {
      var palette = STYLE_COLORS[state.style] || STYLE_COLORS.outline;
      var colors = palette(state.colors);
      return raw
        .replace(/\{\{c0\}\}/g, colors[0])
        .replace(/\{\{c1\}\}/g, colors[1])
        .replace(/\{\{c2\}\}/g, colors[2])
        .replace(/\{\{c3\}\}/g, colors[3])
        .replace(/\{\{id\}\}/g, 'clip-' + key);
    }

    // 分类列表：全部 + 各分类（按图标数降序）
    var catOrder = ['全部'];
    (function () {
      var counts = {};
      window.ICON_DATA.forEach(function (it) { counts[it.cat] = (counts[it.cat] || 0) + 1; });
      Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (c) { catOrder.push(c); });
    })();

    function buildCats() {
      var box = document.getElementById('icCats');
      if (!box) return;
      box.innerHTML = '';
      catOrder.forEach(function (cat) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'icon-cat' + (cat === state.cat ? ' is-active' : '');
        btn.setAttribute('data-cat', cat);
        btn.textContent = cat;
        btn.addEventListener('click', function () {
          state.cat = cat;
          renderCount = pageSize;
          buildCats();
          buildCards({ resetScroll: true });
        });
        box.appendChild(btn);
      });
    }

    function filteredData() {
      var q = query.toLowerCase();
      return window.ICON_DATA.filter(function (it) {
        if (state.cat !== '全部' && it.cat !== state.cat) return false;
        if (!q) return true;
        var hay = (it.cn + ' ' + it.py + ' ' + it.key + ' ' + it.cat + ' ' + (it.tag || []).join(' ')).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    }

    function makeCard(it) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'icon-card';
      card.setAttribute('data-key', it.key);
      card.setAttribute('aria-label', it.cn + ' ' + it.py);
      card.innerHTML =
        '<span class="icon-card__glyph"><svg viewBox="0 0 48 48" width="' + state.size + '" height="' + state.size + '" fill="none" aria-hidden="true">' + renderSvg(it.svg, it.key) + '</svg></span>' +
        '<span class="icon-card__name">' + escapeHtml(it.cn) + '<em>' + escapeHtml(it.py) + '</em></span>' +
        '<span class="icon-card__more" role="button" tabindex="-1" aria-label="更多操作" data-key="' + escapeHtml(it.key) + '"><i></i><i></i><i></i></span>';
      return card;
    }

    function buildCards(opts) {
      opts = opts || {};
      var scroller = document.getElementById('icScroll');
      // 全量重建会让容器高度瞬间塌陷，先记住滚动位置，重建后恢复；
      // 这样切换风格/尺寸/颜色或自动加载时都停留在原位，只有切分类和搜索才回到顶部。
      var prevTop = scroller ? scroller.scrollTop : 0;
      grid.innerHTML = '';
      var list = filteredData();
      var slice = list.slice(0, renderCount);
      var frag = document.createDocumentFragment();
      slice.forEach(function (it) { frag.appendChild(makeCard(it)); });
      grid.appendChild(frag);

      var empty = document.getElementById('icEmpty');
      if (empty) empty.hidden = list.length > 0;
      var title = document.getElementById('icGroupTitle');
      if (title) title.textContent = '▾ ' + state.cat + ' (' + list.length + ')';
      var more = document.getElementById('icLoadMore');
      if (more) more.hidden = true; // 改为滚动到底自动加载，不再显示手动「加载更多」按钮
      // 卡片重建后重新套用当前线条粗细（搜索/视图/尺寸变化都会走到这里）
      applyStroke();
      if (scroller) scroller.scrollTop = opts.resetScroll ? 0 : prevTop;
    }

    buildCats();
    buildCards();

    // 滚动到底自动加载（替代原「加载更多」按钮）
    (function () {
      var scroller = document.getElementById('icScroll');
      if (!scroller) return;
      var loading = false;
      function maybeLoad() {
        if (loading) return;
        var total = filteredData().length;
        if (renderCount >= total) return;
        var remain = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
        if (remain > 320) return; // 距底部 320px 内开始预加载
        loading = true;
        renderCount = Math.min(renderCount + pageSize, total);
        buildCards(); // 保留当前滚动位置，新卡片追加在下方
        loading = false;
      }
      scroller.addEventListener('scroll', maybeLoad, { passive: true });
      maybeLoad(); // 内容不足一屏时补足
    })();

    // 搜索
    var search = document.getElementById('icSearch');
    if (search) {
      search.addEventListener('input', function () {
        query = (this.value || '').trim().toLowerCase();
        renderCount = pageSize;
        buildCards({ resetScroll: true });
      });
    }

    // 视图切换
    Array.prototype.forEach.call(document.querySelectorAll('.icon-view'), function (btn) {
      btn.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.icon-view'), function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        state.view = btn.getAttribute('data-view');
        grid.classList.toggle('is-list', state.view === 'list');
      });
    });

    // 滑块进度色：按 min/max 实时计算填充百分比，写入 --fill
    function paintSlider(el) {
      if (!el) return;
      var min = parseFloat(el.min) || 0;
      var max = parseFloat(el.max) || 100;
      var val = parseFloat(el.value) || 0;
      var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
      el.style.setProperty('--fill', pct.toFixed(2) + '%');
    }

    // 属性：图标大小
    var size = document.getElementById('icSize');
    var sizeStep = document.getElementById('icSizeStep');
    function setSize(v) {
      var n = Math.max(12, Math.min(48, parseInt(v, 10) || 12));
      state.size = n;
      if (size) { size.value = n; paintSlider(size); }
      if (sizeStep) sizeStep.textContent = n;
      buildCards();
    }
    if (size) {
      size.addEventListener('input', function () { setSize(this.value); });
      paintSlider(size);
    }

    // 属性：线条粗细（描边最大 4px）
    var stroke = document.getElementById('icStroke');
    var strokeStep = document.getElementById('icStrokeStep');
    function setStroke(v) {
      var n = Math.max(1, Math.min(4, parseInt(v, 10) || 1));
      state.stroke = n;
      if (stroke) { stroke.value = n; paintSlider(stroke); }
      if (strokeStep) strokeStep.textContent = n;
      applyStroke();
    }
    if (stroke) {
      stroke.addEventListener('input', function () { setStroke(this.value); });
      paintSlider(stroke);
    }

    // 数字步进器：点击上/下箭头加减数值
    Array.prototype.forEach.call(document.querySelectorAll('.prop-stepper'), function (box) {
      var targetId = box.getAttribute('data-input');
      Array.prototype.forEach.call(box.querySelectorAll('.prop-stepper__hit'), function (hit) {
        hit.addEventListener('click', function () {
          var input = document.getElementById(targetId);
          if (!input) return;
          var step = parseInt(hit.getAttribute('data-step'), 10) || 1;
          var next = (parseInt(input.value, 10) || 0) + step;
          if (targetId === 'icSize') setSize(next);
          else if (targetId === 'icStroke') setStroke(next);
        });
      });
    });
    function applyStroke() {
      // 端点/拐点类型：IconPark 通过 strokeLinecap / strokeLinejoin 控制，覆盖模板里的固定值
      Array.prototype.forEach.call(grid.querySelectorAll('svg [stroke]'), function (el) {
        var strokeVal = (el.getAttribute('stroke') || '').toLowerCase();
        if (!strokeVal || strokeVal === 'none' || strokeVal === 'transparent') return;
        el.setAttribute('stroke-linecap', state.linecap);
        el.setAttribute('stroke-linejoin', state.linejoin);
      });

      // 描边元素：官方包 stroke-width 4（viewBox 48），以 4 档为基准等比缩放
      var f = state.stroke / 4;
      Array.prototype.forEach.call(grid.querySelectorAll('svg [stroke-width]'), function (el) {
        var base = parseFloat(el.getAttribute('data-base'));
        if (isNaN(base)) { base = parseFloat(el.getAttribute('stroke-width')); el.setAttribute('data-base', String(base)); }
        if (!isNaN(base)) el.setAttribute('stroke-width', (base * f).toFixed(2));
      });

      // 实心填充元素：仅线性主题下需要模拟线条变细；其他主题的形状面积不应随描边缩放。
      // 先清掉上一次追加的缩放，避免多次调节累积。
      var solidScale = 0.55 + 0.45 * f;
      Array.prototype.forEach.call(grid.querySelectorAll('svg [fill]'), function (el) {
        var fill = (el.getAttribute('fill') || '').toLowerCase();
        if (!fill) return;
        var baseTransform = (el.getAttribute('transform') || '').replace(
          /\s*translate\([^)]*\)\s*scale\([^)]*\)\s*translate\([^)]*\)\s*$/, ''
        );
        el.setAttribute('transform', baseTransform);
        if (state.style !== 'outline' || fill === 'none' || fill === 'transparent') return;
        if (solidScale >= 0.999) return;
        var box;
        try { box = el.getBBox(); } catch (e) { return; }
        if (!box || !box.width || !box.height) return;
        var cx = box.x + box.width / 2;
        var cy = box.y + box.height / 2;
        el.setAttribute('transform', baseTransform +
          ' translate(' + cx.toFixed(2) + ' ' + cy.toFixed(2) + ')' +
          ' scale(' + solidScale.toFixed(3) + ')' +
          ' translate(' + (-cx).toFixed(2) + ' ' + (-cy).toFixed(2) + ')');
      });
    }

    // 属性：图标颜色控件 / 取色面板
    var controlsBox = document.getElementById('icColorControls');
    var activeColor = 'lineColor'; // 取色面板当前编辑的颜色字段 key
    var colorFields = {};          // key -> { field, swatch, input }
    var pop = document.getElementById('icColorPopover');
    var arrow = document.getElementById('icColorArrow');
    var sv = document.getElementById('icColorSV');
    var cursor = document.getElementById('icColorCursor');
    var hue = document.getElementById('icColorHue');
    var hueThumb = document.getElementById('icColorHueThumb');
    var preview = document.getElementById('icColorPreview');
    var hexInput = document.getElementById('icColorHex');
    var rInput = document.getElementById('icColorR');
    var gInput = document.getElementById('icColorG');
    var bInput = document.getElementById('icColorB');
    var presetsBox = document.getElementById('icColorPresets');
    var hsv = { h: 0, s: 0, v: 100 };
    var buildQueued = false;

    function currentFieldEntry() { return colorFields[activeColor]; }
    function currentHex() { return state.colors[activeColor]; }

    // 按当前主题重建颜色控件：线性 1 / 填充 1 / 双色 2 / 多色 4
    function buildColorControls() {
      if (!controlsBox) return;
      colorFields = {};
      controlsBox.innerHTML = '';
      var fields = STYLE_FIELDS[state.style] || STYLE_FIELDS.outline;
      fields.forEach(function (f) {
        var group = document.createElement('div');
        group.className = 'prop-color-group';
        var title = document.createElement('span');
        title.className = 'prop-title';
        title.textContent = f.label;
        var field = document.createElement('div');
        field.className = 'prop-color';
        field.setAttribute('data-color-key', f.key);
        var swatch = document.createElement('span');
        swatch.className = 'prop-color__swatch';
        swatch.style.background = state.colors[f.key];
        var input = document.createElement('input');
        input.className = 'prop-color__input';
        input.type = 'text';
        input.value = state.colors[f.key];
        input.setAttribute('aria-label', f.label + '值');
        field.appendChild(swatch);
        field.appendChild(input);
        group.appendChild(title);
        group.appendChild(field);
        controlsBox.appendChild(group);
        colorFields[f.key] = { field: field, swatch: swatch, input: input };

        input.addEventListener('input', function () {
          activeColor = f.key;
          applyColor(this.value);
        });
        field.addEventListener('click', function () {
          if (pop && pop.hidden) openPicker(f.key);
        });
      });
    }

    function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
    function normalizeHex(v) {
      var m = /^#?([0-9a-fA-F]{6})$/.exec(String(v || '').trim());
      return m ? '#' + m[1].toUpperCase() : null;
    }
    function hexToRgb(hex) {
      var s = normalizeHex(hex) || '#FFFFFF';
      return {
        r: parseInt(s.slice(1, 3), 16),
        g: parseInt(s.slice(3, 5), 16),
        b: parseInt(s.slice(5, 7), 16)
      };
    }
    function rgbToHex(r, g, b) {
      return '#' + [r, g, b].map(function (n) {
        return clamp(Math.round(n), 0, 255).toString(16).toUpperCase().padStart(2, '0');
      }).join('');
    }
    function rgbToHsv(r, g, b) {
      r /= 255; g /= 255; b /= 255;
      var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, h = 0;
      if (d) {
        if (max === r) h = 60 * (((g - b) / d) % 6);
        else if (max === g) h = 60 * ((b - r) / d + 2);
        else h = 60 * ((r - g) / d + 4);
      }
      if (h < 0) h += 360;
      return { h: h, s: max === 0 ? 0 : d / max * 100, v: max * 100 };
    }
    function hsvToRgb(h, s, v) {
      h = ((h % 360) + 360) % 360; s /= 100; v /= 100;
      var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
      var rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
                h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
      return { r: Math.round((rgb[0] + m) * 255), g: Math.round((rgb[1] + m) * 255), b: Math.round((rgb[2] + m) * 255) };
    }
    function queueBuild() {
      if (buildQueued) return;
      buildQueued = true;
      requestAnimationFrame(function () { buildQueued = false; buildCards(); });
    }
    function syncPicker(hex) {
      var rgb = hexToRgb(hex);
      hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
      if (sv) sv.style.background = 'linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,hsl(' + hsv.h.toFixed(1) + ',100%,50%))';
      if (cursor) { cursor.style.left = hsv.s.toFixed(2) + '%'; cursor.style.top = (100 - hsv.v).toFixed(2) + '%'; }
      if (hueThumb) hueThumb.style.left = (hsv.h / 360 * 100).toFixed(2) + '%';
      var entry = currentFieldEntry();
      if (entry) entry.swatch.style.background = hex;
      if (preview) preview.style.background = hex;
      if (hexInput) hexInput.value = hex;
      if (rInput) rInput.value = rgb.r;
      if (gInput) gInput.value = rgb.g;
      if (bInput) bInput.value = rgb.b;
    }
    function applyColor(v) {
      var hex = normalizeHex(v);
      if (!hex) return;
      state.colors[activeColor] = hex;
      var entry = currentFieldEntry();
      if (entry) entry.input.value = hex;
      syncPicker(hex);
      queueBuild();
    }

    // 预设色板
    var PRESETS = ['#EF4444','#F59E0B','#FACC15','#A16207','#84CC16','#16A34A','#A855F7','#D946EF',
                   '#3B82F6','#06B6D4','#A3E635','#000000','#3F3F46','#71717A','#FFFFFF','#9EFF00'];
    if (presetsBox) {
      PRESETS.forEach(function (c) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cp-swatch';
        btn.style.background = c;
        btn.title = c;
        btn.setAttribute('aria-label', '选择颜色 ' + c);
        btn.addEventListener('click', function () { applyColor(c); });
        presetsBox.appendChild(btn);
      });
    }

    function updateSV(e) {
      if (!sv) return;
      var r = sv.getBoundingClientRect();
      var s = clamp((e.clientX - r.left) / r.width, 0, 1) * 100;
      var v = (1 - clamp((e.clientY - r.top) / r.height, 0, 1)) * 100;
      var rgb = hsvToRgb(hsv.h, s, v);
      applyColor(rgbToHex(rgb.r, rgb.g, rgb.b));
    }
    function updateHue(e) {
      if (!hue) return;
      var r = hue.getBoundingClientRect();
      var h = clamp((e.clientX - r.left) / r.width, 0, 1) * 360;
      var rgb = hsvToRgb(h, hsv.s, hsv.v);
      applyColor(rgbToHex(rgb.r, rgb.g, rgb.b));
    }
    if (sv) {
      sv.addEventListener('pointerdown', function (e) { try { sv.setPointerCapture(e.pointerId); } catch (err) {} updateSV(e); });
      sv.addEventListener('pointermove', function (e) { if (sv.hasPointerCapture(e.pointerId)) updateSV(e); });
    }
    if (hue) {
      hue.addEventListener('pointerdown', function (e) { try { hue.setPointerCapture(e.pointerId); } catch (err) {} updateHue(e); });
      hue.addEventListener('pointermove', function (e) { if (hue.hasPointerCapture(e.pointerId)) updateHue(e); });
    }
    if (hexInput) hexInput.addEventListener('input', function () { applyColor(this.value); });
    [rInput, gInput, bInput].forEach(function (input) {
      if (!input) return;
      input.addEventListener('change', function () {
        applyColor(rgbToHex(parseInt(rInput.value, 10) || 0, parseInt(gInput.value, 10) || 0, parseInt(bInput.value, 10) || 0));
      });
    });

    function openPicker(which) {
      activeColor = which;
      var entry = colorFields[which];
      var field = entry ? entry.field : null;
      if (!pop || !field) return;
      pop.hidden = false;
      field.classList.add('is-open');
      var r = field.getBoundingClientRect();
      var pw = pop.offsetWidth, ph = pop.offsetHeight;
      var left = r.left - pw - 12, side = 'left';
      if (left < 12) {
        left = r.right + 12;
        if (left + pw > window.innerWidth - 12) left = Math.max(12, window.innerWidth - pw - 12);
        side = 'right';
      }
      var top = clamp(r.top - 8, 12, Math.max(12, window.innerHeight - ph - 12));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      pop.classList.toggle('is-left', side === 'left');
      pop.classList.toggle('is-right', side === 'right');
      if (arrow) arrow.style.top = clamp(r.top + r.height / 2 - top - 5, 12, ph - 22) + 'px';
      syncPicker(currentHex());
    }
    function closePicker() {
      if (pop) pop.hidden = true;
      Object.keys(colorFields).forEach(function (k) { colorFields[k].field.classList.remove('is-open'); });
    }
    document.addEventListener('pointerdown', function (e) {
      if (!pop || pop.hidden) return;
      if (pop.contains(e.target)) return;
      var entry = colorFields[activeColor];
      if (entry && entry.field.contains(e.target)) return;
      closePicker();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && pop && !pop.hidden) closePicker();
    });
    buildColorControls();
    syncPicker(state.colors[activeColor]);

    // 风格 / 端点按钮组
    function bindGroup(selector, onChange) {
      Array.prototype.forEach.call(document.querySelectorAll(selector), function (btn) {
        btn.addEventListener('click', function () {
          Array.prototype.forEach.call(document.querySelectorAll(selector), function (b) { b.classList.remove('is-active'); });
          btn.classList.add('is-active');
          if (onChange) onChange(btn);
        });
      });
    }
    bindGroup('.prop-style', function (btn) {
      state.style = btn.getAttribute('data-style') || 'outline';
      closePicker();
      buildColorControls();
      activeColor = (STYLE_FIELDS[state.style] || STYLE_FIELDS.outline)[0].key;
      syncPicker(state.colors[activeColor]);
      buildCards();
    });
    // 端点类型：strokeLinecap = round / square / butt（IconPark 官方取值）
    bindGroup('.prop-end[data-linecap]', function (btn) {
      state.linecap = btn.getAttribute('data-linecap') || 'round';
      applyStroke();
    });
    // 拐点类型：strokeLinejoin = round / miter / bevel（IconPark 官方取值）
    bindGroup('.prop-end[data-linejoin]', function (btn) {
      state.linejoin = btn.getAttribute('data-linejoin') || 'round';
      applyStroke();
    });

    // 清空配置
    var reset = document.getElementById('icReset');
    if (reset) {
      reset.addEventListener('click', function () {
        state = { size: 24, stroke: 2, colors: makeDefaults(), view: state.view, cat: state.cat, style: 'outline', linecap: 'round', linejoin: 'round' };
        activeColor = 'lineColor';
        closePicker();
        setSize(24);
        setStroke(2);
        buildColorControls();
        syncPicker(state.colors[activeColor]);
        // 每组按钮各自恢复第一个（round）为选中态
        ['.prop-style', '.prop-end[data-linecap]', '.prop-end[data-linejoin]'].forEach(function (sel) {
          Array.prototype.forEach.call(document.querySelectorAll(sel), function (b, i) {
            b.classList.toggle('is-active', i === 0);
          });
        });
        buildCards();
      });
    }

    // ===== 站点主题联动：图标默认描边/填充色随明暗主题切换 =====
    // 仅同步仍等于"上一个默认 ink"的字段，用户自定义颜色保持不变。
    (function () {
      var prevInk = themeInk(); // shell.js 先执行，此处已反映初始主题
      document.addEventListener('lambo:themechange', function () {
        var nextInk = themeInk();
        if (nextInk === prevInk) return;
        var oldL = prevInk.toLowerCase();
        THEME_INK_FIELDS.forEach(function (key) {
          if ((state.colors[key] || '').toLowerCase() === oldL) state.colors[key] = nextInk;
        });
        DEFAULT_COLORS = makeDefaults(); // 清空配置将使用新主题默认色
        prevInk = nextInk;
        buildColorControls();
        activeColor = (STYLE_FIELDS[state.style] || STYLE_FIELDS.outline)[0].key;
        syncPicker(state.colors[activeColor]);
        buildCards();
      });
    })();

    // ===== 卡片「三个点」操作菜单：复制/下载 SVG、PNG =====
    (function () {
      var menu = document.getElementById('icActionMenu');
      var toastEl = document.getElementById('icToast');
      if (!menu) return;
      var activeCard = null;   // 当前操作的卡片
      var activeDot = null;    // 当前激活的三个点元素
      var toastTimer = null;

      function showToast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.hidden = false;
        // 强制回流以触发过渡
        void toastEl.offsetWidth;
        toastEl.classList.add('is-show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
          toastEl.classList.remove('is-show');
          setTimeout(function () { toastEl.hidden = true; }, 220);
        }, 1800);
      }

      function closeMenu() {
        menu.hidden = true;
        if (activeDot) activeDot.classList.remove('is-open');
        activeDot = null;
        activeCard = null;
      }

      function openMenu(dot, card) {
        if (activeDot && activeDot !== dot) activeDot.classList.remove('is-open');
        activeDot = dot;
        activeCard = card;
        dot.classList.add('is-open');
        menu.hidden = false;

        var r = dot.getBoundingClientRect();
        var pw = menu.offsetWidth, ph = menu.offsetHeight;
        var left = r.right + 6;
        if (left + pw > window.innerWidth - 10) left = r.left - pw - 6;
        left = clamp(left, 10, Math.max(10, window.innerWidth - pw - 10));
        var top = clamp(r.top - 6, 10, Math.max(10, window.innerHeight - ph - 10));
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';
      }

      // 从当前卡片渲染后的 svg 生成独立、可用的 SVG 字符串（所见即所得：颜色/描边/端点/拐点已固化）
      function getSvgString() {
        if (!activeCard) return '';
        var svg = activeCard.querySelector('.icon-card__glyph svg');
        if (!svg) return '';
        var clone = svg.cloneNode(true);
        clone.removeAttribute('aria-hidden');
        clone.removeAttribute('width');
        clone.removeAttribute('height');
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        clone.setAttribute('width', '48');
        clone.setAttribute('height', '48');
        // 清理 applyStroke 写入的辅助属性，clip id 已由 renderSvg 按 key 唯一化，独立打开无冲突
        Array.prototype.forEach.call(clone.querySelectorAll('[data-base]'), function (el) {
          el.removeAttribute('data-base');
        });
        return new XMLSerializer().serializeToString(clone);
      }

      function svgToPngBlob(svgString, size) {
        return new Promise(function (resolve, reject) {
          var blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var img = new Image();
          img.onload = function () {
            try {
              var canvas = document.createElement('canvas');
              canvas.width = size;
              canvas.height = size;
              var ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, size, size);
              URL.revokeObjectURL(url);
              canvas.toBlob(function (b) { b ? resolve(b) : reject(new Error('toBlob failed')); }, 'image/png');
            } catch (e) { URL.revokeObjectURL(url); reject(e); }
          };
          img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('svg load failed')); };
          img.src = url;
        });
      }

      function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text);
        }
        return new Promise(function (resolve, reject) {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); resolve(); } catch (e) { reject(e); }
          document.body.removeChild(ta);
        });
      }

      function copyPng(blob) {
        if (navigator.clipboard && window.ClipboardItem && navigator.clipboard.write) {
          return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        }
        return Promise.reject(new Error('clipboard image unsupported'));
      }

      function downloadBlob(blob, filename) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      }

      function fileBase() {
        if (!activeCard) return 'icon';
        var key = activeCard.getAttribute('data-key') || 'icon';
        return key.replace(/[^A-Za-z0-9_\-]/g, '_');
      }

      function handleAction(act) {
        if (!activeCard) return;
        var base = fileBase();
        var svgString = getSvgString();
        if (!svgString) { showToast('生成失败'); closeMenu(); return; }

        if (act === 'copy-svg') {
          copyText(svgString).then(function () { showToast('SVG 代码已复制'); })
            .catch(function () { showToast('复制失败，请重试'); });
        } else if (act === 'download-svg') {
          downloadBlob(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }), base + '.svg');
          showToast('SVG 已下载');
        } else if (act === 'copy-png' || act === 'download-png') {
          svgToPngBlob(svgString, 256).then(function (blob) {
            if (act === 'download-png') {
              downloadBlob(blob, base + '.png');
              showToast('PNG 已下载');
            } else {
              return copyPng(blob).then(
                function () { showToast('PNG 已复制'); },
                function () { showToast('当前环境不支持复制图片，请用下载 PNG'); }
              );
            }
          }).catch(function () { showToast('PNG 生成失败'); });
        }
        closeMenu();
      }

      // 事件委托：卡片内的三个点（卡片会被重建，故绑定在 grid 上）
      grid.addEventListener('click', function (e) {
        var dot = e.target.closest ? e.target.closest('.icon-card__more') : null;
        if (!dot) {
          if (!menu.hidden) closeMenu();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        var card = dot.closest('.icon-card');
        if (!card) return;
        if (!menu.hidden && activeDot === dot) { closeMenu(); return; }
        openMenu(dot, card);
      });

      menu.addEventListener('click', function (e) {
        var item = e.target.closest ? e.target.closest('.icon-action-menu__item') : null;
        if (!item) return;
        e.stopPropagation();
        handleAction(item.getAttribute('data-act'));
      });

      document.addEventListener('pointerdown', function (e) {
        if (menu.hidden) return;
        if (menu.contains(e.target)) return;
        if (e.target.closest && e.target.closest('.icon-card__more')) return;
        closeMenu();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !menu.hidden) closeMenu();
      });
      var scroller = document.getElementById('icScroll');
      if (scroller) scroller.addEventListener('scroll', function () { if (!menu.hidden) closeMenu(); }, { passive: true });
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
