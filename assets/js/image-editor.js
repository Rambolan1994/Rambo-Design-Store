/* ============================================================
   图片编辑工具页 · 本地上传预览 / 画布缩放 / 裁剪工具
   所有处理在浏览器本地完成，不上传任何图片
   ============================================================ */
(function () {
  'use strict';

  var content = document.getElementById('ieContent');
  var stage = document.getElementById('ieStage');
  if (!content || !stage) return;
  var ieWork = document.getElementById('ieWork');
  var workOverhead = null;
  // 锁定工作区高度：所有工具画布共用同一个高度，上传后不因图片内容不同而收缩
  function lockWorkHeight() {
    if (!ieWork) return;
    if (workOverhead === null) {
      var natural = ieWork.getBoundingClientRect().height;
      if (natural > 0) workOverhead = window.innerHeight - natural;
    }
    if (workOverhead !== null) {
      ieWork.style.height = Math.max(520, Math.round(window.innerHeight - workOverhead)) + 'px';
    }
  }

  var fileInput = document.getElementById('ieFile');
  var image = document.getElementById('ieImage');
  var badge = document.getElementById('ieBadge');
  var sizeEl = document.getElementById('ieSize');
  var fileInfoEl = document.getElementById('ieFileInfo');
  var kicker = document.getElementById('ieKicker');
  var noteText = document.getElementById('ieNoteText');
  var tools = Array.prototype.slice.call(document.querySelectorAll('.ie-mini-btn'));
  var toolItems = Array.prototype.slice.call(document.querySelectorAll('.ie-tool'));
  var exportBtns = Array.prototype.slice.call(document.querySelectorAll('[data-export]'));
  var panelTitle = document.getElementById('iePanelTitle');
  var panelKicker = document.getElementById('iePanelKicker');
  var panelDesc = document.getElementById('iePanelDesc');
  var crumbCur = document.querySelector('.crumb__cur');

  // ---------- 每个工具独立的图片状态：上传与处理互不影响 ----------
  var VIEW_KEYS = ['list', 'crop', 'rotate', 'compress', 'format', 'cutout'];
  var CANVAS_BY_VIEW = {
    list: 'ieWorkList', crop: 'ieWorkCrop', rotate: 'ieWorkRotate',
    compress: 'ieWorkCompress', format: 'ieWorkFormat', cutout: 'ieWorkCutout'
  };
  var viewStates = {};
  VIEW_KEYS.forEach(function (k) { viewStates[k] = { src: '', w: 640, h: 400 }; });
  function currentView() { return content.getAttribute('data-view') || 'list'; }
  // workingSrc / srcW / srcH 是当前工具状态的镜像，供各工具内部函数继续按单图逻辑使用
  var scale = 1;
  var MIN = 0.3;
  var MAX = 3;
  var STEP = 0.1;

  function hasImage() { return !!viewStates[currentView()].src; }

  function applyScale() { image.style.transform = 'scale(' + scale + ')'; }
  function setScale(next) {
    scale = Math.max(MIN, Math.min(MAX, Math.round(next * 10) / 10));
    applyScale();
  }
  function updateButtons() {
    var ready = hasImage();
    tools.forEach(function (btn) {
      btn.disabled = !ready && btn.getAttribute('data-act') !== 'reset';
    });
    exportBtns.forEach(function (btn) { btn.disabled = !ready; });
  }

  // ---------- 上传 ----------
  var cropPhoto = document.getElementById('ieCropPhoto');
  var cropImage = document.getElementById('ieCropImage');
  var rotatePhoto = document.getElementById('ieRotatePhoto');
  var rotateImage = document.getElementById('ieRotateImage');

  function loadFile(file) {
    if (!file || !/^image\//.test(file.type)) { toast('请选择图片文件'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      var data = e.target.result;
      var probe = new Image();
      probe.onload = function () { adoptWorkingImage(data, probe.naturalWidth, probe.naturalHeight); };
      probe.onerror = function () { adoptWorkingImage(data, 640, 400); };
      probe.src = data;
    };
    reader.readAsDataURL(file);
  }

  fileInput.addEventListener('change', function () {
    if (fileInput.files && fileInput.files[0]) loadFile(fileInput.files[0]);
    fileInput.value = '';
  });

  // ---------- 统一上传入口：每个工具画布都可点击 / 拖入上传，粘贴为页面级监听 ----------
  var uploadSvg = '<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
    '<rect x="5" y="9" width="38" height="30" rx="5" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M5 32l9-9 7 7 6-6 16 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="33" cy="18" r="3" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M24 4v9M20 7l4-4 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var uploadStages = [
    { el: stage, label: '点击上传图片开始编辑' },
    { el: document.getElementById('ieCropStage'), label: '点击上传图片开始裁剪' },
    { el: document.querySelector('#ieWorkRotate .ie-rotate-stage'), label: '点击上传图片开始翻转' },
    { el: document.querySelector('#ieWorkCompress .ie-compress-stage'), label: '点击上传图片开始压缩' },
    { el: document.querySelector('#ieWorkFormat .ie-format-stage'), label: '点击上传图片开始转换' }
  ];
  uploadStages.forEach(function (item) {
    var s = item.el;
    if (!s) return;
    s.insertAdjacentHTML('afterbegin',
      '<div class="ie-upload" role="button" tabindex="0" aria-label="上传图片">' +
      '<span class="ie-upload__icon">' + uploadSvg + '</span>' +
      '<span class="ie-upload__title">' + item.label + '</span>' +
      '<span class="ie-upload__hint">也可以复制粘贴（⌘V）或将图片拖拽到此处</span></div>');
    var overlay = s.querySelector('.ie-upload');
    overlay.addEventListener('click', function (e) { e.stopPropagation(); fileInput.click(); });
    overlay.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (evt) {
      s.addEventListener(evt, function (e) { e.preventDefault(); s.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      s.addEventListener(evt, function (e) { e.preventDefault(); s.classList.remove('is-over'); });
    });
    s.addEventListener('drop', function (e) {
      e.stopPropagation();
      var dt = e.dataTransfer;
      if (dt && dt.files && dt.files[0]) loadFile(dt.files[0]);
    });
  });
  var existingCutoutUpload = document.getElementById('ieCutoutUpload');
  if (existingCutoutUpload) existingCutoutUpload.classList.add('ie-upload');

  tools.forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var act = btn.getAttribute('data-act');
      if (act === 'zoom-out') setScale(scale - STEP);
      else if (act === 'zoom-in') setScale(scale + STEP);
      else if (act === 'fit') setScale(1);
      else if (act === 'reset') clearWorkingImage();
    });
  });

  // ---------- 视图切换 ----------
  var VIEW_COPY = {
    list: {
      kicker: 'TOOLBOX / IMAGE EDITOR',
      panelKicker: 'EDIT TOOLS',
      crumb: '工具箱 / 图片编辑',
      title: '编辑工具',
      desc: '选择工具对当前图片进行处理',
      tool: '',
      note: '使用说明：每个工具独立使用自己的图片，上传与处理互不影响；所有处理均在浏览器本地完成，不会上传或存储任何图片。'
    },
    crop: {
      kicker: 'IMAGE EDITOR / CROP',
      panelKicker: 'EDIT TOOLS / CROP',
      crumb: '工具箱 / 图片编辑 / 裁剪',
      title: '裁剪',
      desc: '调整裁剪比例与选区范围，完成后点击「应用裁剪」',
      tool: '裁剪',
      note: '使用说明：拖拽裁剪框四角可调整选区，锁定比例后宽高将等比联动；点击「应用裁剪」完成操作，所有处理均在本地完成。'
    },
    rotate: {
      kicker: 'IMAGE EDITOR / ROTATE',
      panelKicker: 'EDIT TOOLS / ROTATE',
      crumb: '工具箱 / 图片编辑 / 翻转',
      title: '翻转',
      desc: '设置旋转角度与镜像方向，完成后点击「应用旋转」',
      tool: '翻转',
      note: '使用说明：输入角度或拖动滑条调整旋转，左旋 / 右旋按 90° 步进，镜像翻转可叠加；点击「应用旋转」完成操作，所有处理均在本地完成。'
    },
    compress: {
      kicker: 'IMAGE EDITOR / COMPRESS',
      panelKicker: 'EDIT TOOLS / COMPRESS',
      crumb: '工具箱 / 图片编辑 / 压缩',
      title: '图片压缩',
      desc: '调整压缩质量与输出尺寸，完成后点击「开始压缩」',
      tool: '压缩',
      note: '使用说明：调整图片质量与输出尺寸，左侧会实时预览压缩效果与体积变化；点击「开始压缩」完成操作，所有处理均在本地完成。'
    },
    format: {
      kicker: 'IMAGE EDITOR / FORMAT',
      panelKicker: 'EDIT TOOLS / FORMAT',
      crumb: '工具箱 / 图片编辑 / 转换',
      title: '转换设置',
      desc: '选择目标格式并查看原始与输出格式，完成后点击「开始转换」',
      tool: '转换',
      note: '使用说明：选择目标格式后，左侧会实时预览转换结果，右侧同步显示原始与输出格式；点击「开始转换」完成操作，所有处理均在本地完成。'
    },
    cutout: {
      kicker: 'IMAGE EDITOR / CUTOUT',
      panelKicker: 'EDIT TOOLS / CUTOUT',
      crumb: '工具箱 / 图片编辑 / 抠图',
      title: '抠图设置',
      desc: '一键去除背景生成透明图片，可用画笔微调边缘',
      tool: '抠图',
      note: '使用说明：点击「开始抠图」自动将与背景色接近的区域转为透明，可用画笔 / 橡皮微调边缘；点击「应用抠图」完成处理，所有操作均在本地完成。'
    }
  };
  var VIEW_BY_TOOL = { '抠图': 'cutout', '转换': 'format', '压缩': 'compress', '裁剪': 'crop', '翻转': 'rotate' };

  function switchView(name) {
    var copy = VIEW_COPY[name] || VIEW_COPY.list;
    content.setAttribute('data-view', name);
    kicker.textContent = copy.kicker;
    noteText.textContent = copy.note;
    // 面板头部文案固定（EDIT TOOLS / 编辑工具 / 选择工具对当前图片进行处理），不随工具切换
    if (panelKicker) panelKicker.textContent = 'EDIT TOOLS';
    if (panelTitle) panelTitle.textContent = '编辑工具';
    if (panelDesc) panelDesc.textContent = '选择工具对当前图片进行处理';
    if (crumbCur) crumbCur.textContent = copy.crumb;
    toolItems.forEach(function (item) {
      item.classList.toggle('is-active', item.getAttribute('data-tool') === copy.tool);
    });
    applyViewState(name);
  }
  // 切换工具时只恢复该工具自己的图片与状态
  function applyViewState(view) {
    var st = viewStates[view] || viewStates.list;
    workingSrc = st.src; srcW = st.w; srcH = st.h;
    var canvasId = CANVAS_BY_VIEW[view];
    Array.prototype.forEach.call(document.querySelectorAll('.ie-canvas'), function (c) {
      c.classList.toggle('has-image', c.id === canvasId && !!st.src);
    });
    if (view === 'list') {
      if (st.src) image.src = st.src; else image.removeAttribute('src');
      stage.classList.toggle('has-image', !!st.src);
      badge.textContent = st.src ? '已上传' : '等待上传';
      badge.classList.toggle('is-ready', !!st.src);
      sizeEl.textContent = st.src ? st.w + ' × ' + st.h + ' px' : '1920 × 1080 px';
      updateFileInfo();
      fitListImage();
    } else if (view === 'crop') {
      if (st.src) cropImage.src = st.src; else cropImage.removeAttribute('src');
      cropPhoto.classList.toggle('has-image', !!st.src);
      if (st.src) fitCropPhoto(st.w, st.h);
      syncCropToInputs();
      renderCrop();
    } else if (view === 'rotate') {
      if (st.src) rotateImage.src = st.src; else rotateImage.removeAttribute('src');
      rotatePhoto.classList.toggle('has-image', !!st.src);
      if (st.src) fitRotatePhoto(st.w, st.h);
      renderRotate();
    } else if (view === 'compress') {
      if (st.src) renderCompressPreview(); else clearCompress();
    } else if (view === 'format') {
      if (st.src) renderFormatPreview(); else clearFormat();
    } else if (view === 'cutout') {
      if (st.src) syncCutoutToWorking(!!st.cutoutDone); else clearCutout();
      updateCutoutDisplaySize();
    }
    scale = 1; applyScale();
    updateButtons();
  }
  window.addEventListener('resize', function () {
    lockWorkHeight();
    var view = currentView();
    if (view === 'cutout') updateCutoutDisplaySize();
    else if (view === 'list') fitListImage();
    else if (view === 'crop') fitCropPhoto(srcW, srcH);
    else if (view === 'rotate') fitRotatePhoto(srcW, srcH);
    else if (view === 'compress' || view === 'format') fitResultPhotos();
  });

  toolItems.forEach(function (item) {
    item.addEventListener('click', function () {
      var view = VIEW_BY_TOOL[item.getAttribute('data-tool')];
      if (view) switchView(view);
    });
  });

  // ---------- 裁剪框逻辑 ----------
  var photoW = 640, photoH = 400; // 当前预览容器显示尺寸
  var srcW = 640, srcH = 400; // 当前工作图片尺寸（像素）
  var workingSrc = ''; // 全工具共享的当前工作图片
  var crop = { x: 60, y: 54, w: 520, h: 292 };
  var activeRatio = 16 / 9;
  var box = document.getElementById('ieCropBox');
  var masks = {
    top: document.querySelector('.ie-crop-mask--top'),
    bottom: document.querySelector('.ie-crop-mask--bottom'),
    left: document.querySelector('.ie-crop-mask--left'),
    right: document.querySelector('.ie-crop-mask--right')
  };
  var wInput = document.getElementById('ieCropW');
  var hInput = document.getElementById('ieCropH');
  var lockInput = document.getElementById('ieCropLock');

  function pct(v, base) { return (v / base * 100) + '%'; }
  function renderCrop() {
    box.style.left = pct(crop.x, photoW);
    box.style.top = pct(crop.y, photoH);
    box.style.width = pct(crop.w, photoW);
    box.style.height = pct(crop.h, photoH);
    masks.top.style.cssText = 'left:0;top:0;width:100%;height:' + pct(crop.y, photoH);
    masks.bottom.style.cssText = 'left:0;top:' + pct(crop.y + crop.h, photoH) + ';width:100%;height:' + pct(photoH - crop.y - crop.h, photoH);
    masks.left.style.cssText = 'left:0;top:' + pct(crop.y, photoH) + ';width:' + pct(crop.x, photoW) + ';height:' + pct(crop.h, photoH);
    masks.right.style.cssText = 'left:' + pct(crop.x + crop.w, photoW) + ';top:' + pct(crop.y, photoH) + ';width:' + pct(photoW - crop.x - crop.w, photoW) + ';height:' + pct(crop.h, photoH);
  }
  function clampCrop() {
    crop.w = Math.max(40, Math.min(crop.w, photoW - crop.x));
    crop.h = Math.max(40, Math.min(crop.h, photoH - crop.y));
    crop.x = Math.max(0, Math.min(crop.x, photoW - crop.w));
    crop.y = Math.max(0, Math.min(crop.y, photoH - crop.h));
  }
  // 把 640×400 显示坐标换算成原图像素写回输入框
  function syncCropToInputs() {
    wInput.value = Math.round(crop.w / photoW * srcW);
    hInput.value = Math.round(crop.h / photoH * srcH);
  }
  // 预览容器按当前工作图片宽高比等比适配（保留设计稿画布上限）
  function fitOnePhoto(el, boxW, boxH, w, h) {
    var stage = el.parentElement;
    var rect = stage && stage.getBoundingClientRect();
    var availW = rect && rect.width > 0 ? rect.width : boxW;
    var availH = rect && rect.height > 0 ? rect.height : boxH;
    var s = Math.min(availW / w, availH / h);
    var dw = Math.max(1, Math.round(w * s));
    var dh = Math.max(1, Math.round(h * s));
    el.style.width = dw + 'px';
    el.style.height = dh + 'px';
    el.style.aspectRatio = dw + ' / ' + dh;
    return { w: dw, h: dh };
  }
  function fitCropPhoto(w, h) {
    var dim = fitOnePhoto(cropPhoto, 640, 400, w, h);
    photoW = dim.w; photoH = dim.h;
    clampCrop();
  }
  function fitRotatePhoto(w, h) {
    fitOnePhoto(rotatePhoto, 600, 360, w, h);
  }
  // 上传 / 应用后默认裁剪框：按图片比例回到设计稿初始选区
  function resetCropBox() {
    crop = {
      x: photoW * 60 / 640, y: photoH * 54 / 400,
      w: photoW * 520 / 640, h: photoH * 292 / 400
    };
    activeRatio = 16 / 9;
    lockInput.checked = true;
    Array.prototype.slice.call(document.querySelectorAll('.ie-crop-chip')).forEach(function (c) {
      c.classList.toggle('is-active', c.getAttribute('data-ratio') === '16:9');
    });
    clampCrop(); renderCrop(); syncCropToInputs();
  }
  // 压缩 / 格式转换：只显示结果图，按当前工具画布高度等比适配
  function fitResultPhotos() {
    if (!srcW || !srcH) return;
    var view = currentView();
    var items = [];
    if (view === 'compress') items = [{ photo: document.getElementById('ieAfterPhoto'), stage: document.querySelector('.ie-compress-stage') }];
    else if (view === 'format') items = [{ photo: document.getElementById('ieFormatToPhoto'), stage: document.querySelector('.ie-format-stage') }];
    items.forEach(function (item) {
      if (!item.photo || !item.stage) return;
      var rect = item.stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var s = Math.min(rect.width / srcW, rect.height / srcH);
      item.photo.style.width = Math.max(1, Math.round(srcW * s)) + 'px';
      item.photo.style.height = Math.max(1, Math.round(srcH * s)) + 'px';
    });
  }
  // 工具列表：图片按画布高度等比适配
  function fitListImage() {
    if (!image.naturalWidth || !image.naturalHeight) return;
    var rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var s = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
    image.style.width = Math.max(1, Math.round(image.naturalWidth * s)) + 'px';
    image.style.height = Math.max(1, Math.round(image.naturalHeight * s)) + 'px';
  }
  image.addEventListener('load', fitListImage);

  // 当前工作图的格式与体积（dataUrlBytes 复用压缩模块的 dataURL 字节换算）
  function formatLabel(src) {
    if (src.indexOf('data:image/png') === 0) return 'PNG';
    if (src.indexOf('data:image/webp') === 0) return 'WebP';
    if (src.indexOf('data:image/jpeg') === 0) return 'JPG';
    return 'JPG';
  }
  function humanSize(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  }
  function updateFileInfo() {
    if (!fileInfoEl) return;
    if (!workingSrc) {
      fileInfoEl.textContent = 'JPG · 2.4 MB';
      fileInfoEl.classList.remove('is-ready');
      return;
    }
    fileInfoEl.textContent = formatLabel(workingSrc) + ' · ' + humanSize(dataUrlBytes(workingSrc));
    fileInfoEl.classList.add('is-ready');
  }

  // 只把图片写入当前工具：其余工具的图片与状态保持不变
  function adoptWorkingImage(src, w, h, preserveCutout) {
    var view = currentView();
    var st = viewStates[view];
    st.src = src; st.w = w; st.h = h;
    workingSrc = src; srcW = w; srcH = h;
    var canvasId = CANVAS_BY_VIEW[view];
    Array.prototype.forEach.call(document.querySelectorAll('.ie-canvas'), function (c) {
      c.classList.toggle('has-image', c.id === canvasId && !!src);
    });
    if (view === 'list') {
      image.src = src;
      stage.classList.add('has-image');
      badge.textContent = '已上传'; badge.classList.add('is-ready');
      sizeEl.textContent = w + ' × ' + h + ' px';
      updateFileInfo(); fitListImage();
    } else if (view === 'crop') {
      cropImage.src = src;
      cropPhoto.classList.add('has-image');
      fitCropPhoto(w, h); resetCropBox();
    } else if (view === 'rotate') {
      rotateImage.src = src;
      rotatePhoto.classList.add('has-image');
      fitRotatePhoto(w, h); resetRotate();
    } else if (view === 'compress') {
      syncCompressToWorking();
    } else if (view === 'format') {
      syncFormatToWorking();
    } else if (view === 'cutout') {
      st.cutoutDone = !!preserveCutout;
      syncCutoutToWorking(preserveCutout);
    }
    scale = 1; applyScale();
    updateButtons();
  }

  // 重置只作用于当前工具画布
  function clearWorkingImage() {
    var view = currentView();
    var st = viewStates[view];
    st.src = ''; st.w = 640; st.h = 400;
    workingSrc = ''; srcW = 640; srcH = 400;
    // 只清空当前工具画布，其他工具的图片与状态保持不变
    var activeCanvas = document.getElementById(CANVAS_BY_VIEW[view]);
    if (activeCanvas) activeCanvas.classList.remove('has-image');
    if (view === 'list') {
      image.removeAttribute('src');
      stage.classList.remove('has-image');
      badge.textContent = '等待上传'; badge.classList.remove('is-ready');
      sizeEl.textContent = '1920 × 1080 px'; updateFileInfo();
    } else if (view === 'crop') {
      cropImage.removeAttribute('src');
      cropPhoto.classList.remove('has-image');
      cropPhoto.style.width = ''; cropPhoto.style.height = ''; cropPhoto.style.aspectRatio = '';
      photoW = 640; photoH = 400;
      resetCropBox(); resetTransform();
    } else if (view === 'rotate') {
      rotateImage.removeAttribute('src');
      rotatePhoto.classList.remove('has-image');
      rotatePhoto.style.width = ''; rotatePhoto.style.height = ''; rotatePhoto.style.aspectRatio = '';
      resetRotate();
    } else if (view === 'compress') clearCompress();
    else if (view === 'format') clearFormat();
    else if (view === 'cutout') clearCutout();
    scale = 1; applyScale();
    updateButtons();
  }

  // 四角拖拽 + 框体移动
  var dragging = null;
  function startDrag(e, mode) {
    e.preventDefault();
    e.stopPropagation();
    var rect = document.getElementById('ieCropStage').getBoundingClientRect();
    var photoRect = cropPhoto.getBoundingClientRect();
    dragging = {
      mode: mode,
      sx: e.clientX, sy: e.clientY,
      ox: crop.x, oy: crop.y, ow: crop.w, oh: crop.h,
      kx: photoW / photoRect.width, ky: photoH / photoRect.height
    };
    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', endDrag);
  }
  function onDrag(e) {
    if (!dragging) return;
    var dx = (e.clientX - dragging.sx) * dragging.kx;
    var dy = (e.clientY - dragging.sy) * dragging.ky;
    var m = dragging.mode;
    if (m === 'move') {
      crop.x = dragging.ox + dx; crop.y = dragging.oy + dy;
    } else {
      var x1 = dragging.ox, y1 = dragging.oy, x2 = dragging.ox + dragging.ow, y2 = dragging.oy + dragging.oh;
      if (m.indexOf('w') >= 0) x1 = dragging.ox + dx;
      if (m.indexOf('e') >= 0) x2 = dragging.ox + dragging.ow + dx;
      if (m.indexOf('n') >= 0) y1 = dragging.oy + dy;
      if (m.indexOf('s') >= 0) y2 = dragging.oy + dragging.oh + dy;
      crop.x = Math.min(x1, x2 - 40); crop.w = Math.abs(x2 - x1);
      crop.y = Math.min(y1, y2 - 40); crop.h = Math.abs(y2 - y1);
      if (lockInput.checked && activeRatio) {
        crop.h = crop.w / activeRatio;
        if (crop.y + crop.h > photoH) { crop.h = photoH - crop.y; crop.w = crop.h * activeRatio; }
      }
    }
    clampCrop();
    renderCrop();
    syncCropToInputs();
  }
  function endDrag() {
    dragging = null;
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', endDrag);
  }
  box.addEventListener('mousedown', function (e) {
    if (e.target.classList.contains('ie-crop-handle')) return;
    startDrag(e, 'move');
  });
  Array.prototype.slice.call(box.querySelectorAll('.ie-crop-handle')).forEach(function (h) {
    h.addEventListener('mousedown', function (e) { startDrag(e, h.getAttribute('data-h')); });
  });

  // 比例 chips
  document.getElementById('ieCropChips').addEventListener('click', function (e) {
    var chip = e.target.closest('.ie-crop-chip');
    if (!chip) return;
    Array.prototype.slice.call(this.querySelectorAll('.ie-crop-chip')).forEach(function (c) { c.classList.remove('is-active'); });
    chip.classList.add('is-active');
    var r = chip.getAttribute('data-ratio');
    if (r === 'free') { activeRatio = 0; lockInput.checked = false; return; }
    if (r === 'origin') { activeRatio = srcW / srcH; }
    else {
      var parts = r.split(':');
      activeRatio = parseInt(parts[0], 10) / parseInt(parts[1], 10);
    }
    lockInput.checked = true;
    // 以当前中心重设裁剪框尺寸
    var cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
    var w = Math.min(photoW * 0.8125, photoW - 20);
    var h = w / activeRatio;
    if (h > photoH - 20) { h = photoH - 20; w = h * activeRatio; }
    crop.w = w; crop.h = h;
    crop.x = cx - w / 2; crop.y = cy - h / 2;
    clampCrop(); renderCrop(); syncCropToInputs();
  });

  // 尺寸输入联动
  function onSizeInput(which) {
    var v = parseInt(which === 'w' ? wInput.value : hInput.value, 10);
    if (!v || v < 1) return;
    var px = which === 'w' ? v / srcW * photoW : v / srcH * photoH;
    if (lockInput.checked && activeRatio) {
      if (which === 'w') { crop.w = px; crop.h = px / activeRatio; }
      else { crop.h = px; crop.w = px * activeRatio; }
    } else {
      if (which === 'w') crop.w = px; else crop.h = px;
    }
    clampCrop(); renderCrop();
    if (which === 'w' && lockInput.checked && activeRatio) hInput.value = Math.round(crop.h / photoH * srcH);
    if (which === 'h' && lockInput.checked && activeRatio) wInput.value = Math.round(crop.w / photoW * srcW);
  }
  wInput.addEventListener('input', function () { onSizeInput('w'); });
  hInput.addEventListener('input', function () { onSizeInput('h'); });

  // 旋转翻转（作用于示例/已上传图片）
  var rot = 0, flipH = false, flipV = false;
  function resetTransform() { rot = 0; flipH = flipV = false; cropImage.style.transform = ''; }
  function applyTransform() {
    cropImage.style.transform = 'rotate(' + rot + 'deg) scaleX(' + (flipH ? -1 : 1) + ') scaleY(' + (flipV ? -1 : 1) + ')';
  }
  document.querySelector('.ie-crop-rotate').addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    var a = btn.getAttribute('data-rot');
    if (a === 'left') rot -= 90;
    else if (a === 'right') rot += 90;
    else if (a === 'hflip') flipH = !flipH;
    else if (a === 'vflip') flipV = !flipV;
    if (!cropPhoto.classList.contains('has-image')) { toast('上传图片后可查看旋转效果'); return; }
    applyTransform();
  });

  // 应用裁剪：本地生成裁剪结果并回到工具列表
  document.getElementById('ieCropApply').addEventListener('click', function () {
    if (!workingSrc || !cropImage.naturalWidth) { toast('请先上传一张图片'); return; }
    var sx = crop.x / photoW * cropImage.naturalWidth;
    var sy = crop.y / photoH * cropImage.naturalHeight;
    var sw = crop.w / photoW * cropImage.naturalWidth;
    var sh = crop.h / photoH * cropImage.naturalHeight;
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(sw); canvas.height = Math.round(sh);
    var ctx = canvas.getContext('2d');
    ctx.drawImage(cropImage, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    var result = canvas.toDataURL('image/png');
    adoptWorkingImage(result, canvas.width, canvas.height);
    toast('裁剪已应用');
  });

  renderCrop();
  updateButtons();

  // ---------- 旋转翻转逻辑 ----------
  var rotateAngle = 0, rotateFlipH = false, rotateFlipV = false;
  var angleInput = document.getElementById('ieRotateAngle');
  var angleSlider = document.getElementById('ieRotateSlider');
  var rotateBadge = document.getElementById('ieRotateBadge');
  var tickButtons = Array.prototype.slice.call(document.querySelectorAll('#ieRotateTicks button'));
  var flipButtons = Array.prototype.slice.call(document.querySelectorAll('.ie-rotate-flips button'));

  function renderRotate() {
    rotateAngle = Math.max(0, Math.min(360, Math.round(rotateAngle)));
    angleInput.value = rotateAngle;
    angleSlider.value = rotateAngle;
    angleSlider.style.setProperty('--fill', (rotateAngle / 360 * 100) + '%');
    rotateBadge.textContent = '旋转 ' + rotateAngle + '°';
    rotatePhoto.style.transform = 'rotate(' + rotateAngle + 'deg) scaleX(' + (rotateFlipH ? -1 : 1) + ') scaleY(' + (rotateFlipV ? -1 : 1) + ')';
    tickButtons.forEach(function (b) {
      b.classList.toggle('is-active', parseInt(b.getAttribute('data-angle'), 10) === rotateAngle);
    });
    flipButtons.forEach(function (b) {
      var on = b.getAttribute('data-flip') === 'h' ? rotateFlipH : rotateFlipV;
      b.classList.toggle('is-active', on);
    });
  }
  function setAngle(v) { rotateAngle = v; renderRotate(); }
  function resetRotate() {
    rotateAngle = 0; rotateFlipH = false; rotateFlipV = false;
    renderRotate();
  }

  angleInput.addEventListener('input', function () {
    var v = parseInt(angleInput.value, 10);
    if (!isNaN(v)) setAngle(v);
  });
  angleInput.addEventListener('blur', function () { angleInput.value = rotateAngle; });
  angleSlider.addEventListener('input', function () { setAngle(parseInt(angleSlider.value, 10)); });
  document.getElementById('ieRotateTicks').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) setAngle(parseInt(b.getAttribute('data-angle'), 10));
  });
  document.querySelector('.ie-rotate-quick').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var next = rotateAngle + (b.getAttribute('data-rot') === 'left' ? -90 : 90);
    setAngle((next + 360) % 360);
  });
  document.querySelector('.ie-rotate-flips').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.getAttribute('data-flip') === 'h') rotateFlipH = !rotateFlipH;
    else rotateFlipV = !rotateFlipV;
    renderRotate();
  });
  document.getElementById('ieRotateReset').addEventListener('click', function () {
    if (!workingSrc) { toast('请先上传一张图片'); return; }
    clearWorkingImage();
    toast('翻转已重置');
  });
  document.getElementById('ieRotateApply').addEventListener('click', function () {
    if (!workingSrc || !rotateImage.naturalWidth) { toast('请先上传一张图片'); return; }
    var w = rotateImage.naturalWidth, h = rotateImage.naturalHeight;
    var rad = rotateAngle * Math.PI / 180;
    var cw = Math.round(Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad)));
    var ch = Math.round(Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad)));
    var canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    var ctx = canvas.getContext('2d');
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(rad);
    ctx.scale(rotateFlipH ? -1 : 1, rotateFlipV ? -1 : 1);
    ctx.drawImage(rotateImage, -w / 2, -h / 2, w, h);
    var result = canvas.toDataURL('image/png');
    adoptWorkingImage(result, cw, ch);
    toast('旋转已应用');
  });

  renderRotate();

  // ---------- 图片压缩逻辑 ----------
  var qualitySlider = document.getElementById('ieQualitySlider');
  var qualityValue = document.getElementById('ieQualityValue');
  var compW = document.getElementById('ieCompressW');
  var compH = document.getElementById('ieCompressH');
  var beforePhoto = document.getElementById('ieBeforePhoto');
  var beforeImage = document.getElementById('ieBeforeImage');
  var beforeSize = document.getElementById('ieBeforeSize');
  var afterPhoto = document.getElementById('ieAfterPhoto');
  var afterImage = document.getElementById('ieAfterImage');
  var afterSize = document.getElementById('ieAfterSize');
  var originalSizeEl = document.getElementById('ieOriginalSize');
  var estimatedSizeEl = document.getElementById('ieEstimatedSize');
  var compressBadge = document.getElementById('ieCompressBadge');
  var previewCache = ''; // 当前预览所用的压缩结果

  // dataURL → 近似字节数（base64 每 4 字符 = 3 字节）
  function dataUrlBytes(url) {
    if (!url || url.indexOf(',') < 0) return 0;
    var b64 = url.slice(url.indexOf(',') + 1);
    return Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  }
  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }
  function compressAt(q, w, h) {
    if (!workingSrc || !beforeImage.naturalWidth) return '';
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(beforeImage, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', q / 100);
  }
  function renderCompressPreview() {
    qualityValue.textContent = qualitySlider.value + '%';
    qualitySlider.style.setProperty('--fill', qualitySlider.value + '%');
    if (!workingSrc) { clearCompress(); return; }
    if (beforeImage.getAttribute('src') !== workingSrc) beforeImage.src = workingSrc;
    // 图片尚未解码时等 onload 再渲染，避免按 0 尺寸生成空白预览
    if (!beforeImage.complete || !beforeImage.naturalWidth) {
      beforeImage.onload = renderCompressPreview;
      return;
    }
    beforePhoto.classList.add('has-image');
    var origBytes = dataUrlBytes(workingSrc);
    var w = Math.max(1, parseInt(compW.value, 10) || 1);
    var h = Math.max(1, parseInt(compH.value, 10) || 1);
    var out = compressAt(parseInt(qualitySlider.value, 10), w, h);
    previewCache = out;
    var outBytes = dataUrlBytes(out);
    afterImage.src = out;
    afterPhoto.classList.add('has-image');
    beforeSize.textContent = fmtSize(origBytes);
    afterSize.textContent = fmtSize(outBytes);
    originalSizeEl.textContent = '原始 ' + fmtSize(origBytes);
    estimatedSizeEl.textContent = '≈ ' + fmtSize(outBytes);
    var saved = origBytes ? Math.round((1 - outBytes / origBytes) * 100) : 0;
    compressBadge.textContent = '预计节省 ' + Math.max(0, saved) + '%';
    fitResultPhotos();
  }
  function clearCompress() {
    previewCache = '';
    beforeImage.removeAttribute('src'); afterImage.removeAttribute('src');
    beforePhoto.classList.remove('has-image'); afterPhoto.classList.remove('has-image');
    // 未上传时保留设计稿示例数值，上传后由真实数据覆盖
    beforeSize.textContent = '2.4 MB'; afterSize.textContent = '0.9 MB';
    originalSizeEl.textContent = '原始 2.4 MB'; estimatedSizeEl.textContent = '≈ 0.9 MB';
    compressBadge.textContent = '预计节省 62%';
  }
  function syncCompressToWorking() {
    compW.value = srcW;
    compH.value = srcH;
    qualitySlider.value = 75;
    renderCompressPreview();
  }

  qualitySlider.addEventListener('input', renderCompressPreview);
  compW.addEventListener('input', function () {
    var v = parseInt(compW.value, 10);
    if (v > 0 && srcW) compH.value = Math.max(1, Math.round(v * srcH / srcW));
    renderCompressPreview();
  });
  compH.addEventListener('input', function () {
    var v = parseInt(compH.value, 10);
    if (v > 0 && srcH) compW.value = Math.max(1, Math.round(v * srcW / srcH));
    renderCompressPreview();
  });
  document.getElementById('ieCompressApply').addEventListener('click', function () {
    if (!workingSrc || !previewCache) { toast('请先上传一张图片'); return; }
    var w = Math.max(1, parseInt(compW.value, 10) || 1);
    var h = Math.max(1, parseInt(compH.value, 10) || 1);
    adoptWorkingImage(previewCache, w, h);
    toast('压缩已应用');
  });

  // ---------- 格式转换逻辑 ----------
  var formatChips = Array.prototype.slice.call(document.querySelectorAll('.ie-format-chip'));
  var formatOriginalLabel = document.getElementById('ieFormatOriginal');
  var formatResultLabel = document.getElementById('ieFormatResult');
  var FORMAT_QUALITY = 90;
  var formatBadge = document.getElementById('ieFormatBadge');
  var fromPhoto = document.getElementById('ieFormatFromPhoto');
  var fromImage = document.getElementById('ieFormatFromImage');
  var fromPh = document.getElementById('ieFormatFromPh');
  var fromTag = document.getElementById('ieFormatFromTag');
  var toPhoto = document.getElementById('ieFormatToPhoto');
  var toImage = document.getElementById('ieFormatToImage');
  var toPh = document.getElementById('ieFormatToPh');
  var toTag = document.getElementById('ieFormatToTag');
  var targetFormat = 'WebP'; // 设计稿默认高亮 WebP
  var formatCache = '';

  var MIME = { JPG: 'image/jpeg', PNG: 'image/png', WebP: 'image/webp' };
  function sourceFormat() {
    if (!workingSrc) return 'JPG';
    if (workingSrc.indexOf('data:image/png') === 0) return 'PNG';
    if (workingSrc.indexOf('data:image/webp') === 0) return 'WebP';
    return 'JPG';
  }
  function convertAt(fmt, q) {
    if (!workingSrc || !fromImage.naturalWidth) return '';
    var canvas = document.createElement('canvas');
    canvas.width = fromImage.naturalWidth; canvas.height = fromImage.naturalHeight;
    var ctx = canvas.getContext('2d');
    // JPG 不支持透明，先铺白底
    if (fmt === 'JPG') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(fromImage, 0, 0);
    var url = canvas.toDataURL(MIME[fmt], q / 100);
    // 浏览器不支持的编码会回退到 PNG
    if (fmt === 'WebP' && url.indexOf('data:image/webp') !== 0) {
      toast('当前浏览器不支持 WebP，已回退为 PNG');
    }
    return url;
  }
  function renderFormatPreview() {
    var srcFmt = sourceFormat();
    if (formatOriginalLabel) formatOriginalLabel.textContent = '原始：' + srcFmt;
    if (formatResultLabel) formatResultLabel.textContent = '转换后：' + targetFormat;
    fromTag.textContent = srcFmt;
    toTag.textContent = targetFormat;
    formatBadge.textContent = srcFmt + ' → ' + targetFormat;
    if (!workingSrc) {
      fromPh.textContent = 'JPG 原图'; toPh.textContent = targetFormat + ' 结果';
      fromPhoto.classList.remove('has-image'); toPhoto.classList.remove('has-image');
      fromImage.removeAttribute('src'); toImage.removeAttribute('src');
      formatCache = '';
      return;
    }
    if (fromImage.getAttribute('src') !== workingSrc) fromImage.src = workingSrc;
    // 图片尚未解码时等 onload 再渲染，避免按 0 尺寸生成空白预览
    if (!fromImage.complete || !fromImage.naturalWidth) {
      fromImage.onload = renderFormatPreview;
      return;
    }
    fromPhoto.classList.add('has-image');
    fromPh.textContent = srcFmt + ' 原图';
    var out = convertAt(targetFormat, FORMAT_QUALITY);
    formatCache = out;
    if (out) { toImage.src = out; toPhoto.classList.add('has-image'); }
    toPh.textContent = targetFormat + ' 结果';
    fitResultPhotos();
  }
  function clearFormat() {
    formatCache = '';
    targetFormat = 'WebP';
    formatChips.forEach(function (c) { c.classList.toggle('is-active', c.getAttribute('data-format') === 'WebP'); });
    if (formatOriginalLabel) formatOriginalLabel.textContent = '原始：JPG';
    if (formatResultLabel) formatResultLabel.textContent = '转换后：WebP';
    fromPhoto.classList.remove('has-image'); toPhoto.classList.remove('has-image');
    fromImage.removeAttribute('src'); toImage.removeAttribute('src');
    fromTag.textContent = 'JPG'; toTag.textContent = 'WebP';
    fromPh.textContent = 'JPG 原图'; toPh.textContent = 'WebP 结果';
    formatBadge.textContent = 'JPG → WebP';
  }
  function syncFormatToWorking() {
    renderFormatPreview();
  }

  formatChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      targetFormat = chip.getAttribute('data-format');
      formatChips.forEach(function (c) { c.classList.toggle('is-active', c === chip); });
      renderFormatPreview();
    });
  });
  document.getElementById('ieFormatApply').addEventListener('click', function () {
    if (!workingSrc || !formatCache) { toast('请先上传一张图片'); return; }
    var w = cropImage.naturalWidth, h = cropImage.naturalHeight;
    adoptWorkingImage(formatCache, w, h);
    toast('已转换为 ' + targetFormat);
  });

  // ---------- 抠图逻辑（本地色键生成透明背景，画笔微调）----------
  var workCutout = document.getElementById('ieWorkCutout');
  var cutoutStage = document.getElementById('ieCutoutStage');
  var cutoutUpload = document.getElementById('ieCutoutUpload');
  var cutoutChecker = document.getElementById('ieCutoutChecker');
  var cutoutPhoto = document.getElementById('ieCutoutPhoto');
  var cutoutCanvas = document.getElementById('ieCutoutCanvas');
  var cutoutPh = document.getElementById('ieCutoutPh');
  var cutoutBadge = document.getElementById('ieCutoutBadge');
  var cutoutApplyBtn = document.getElementById('ieCutoutApply');
  var cutoutBrushBtns = Array.prototype.slice.call(document.querySelectorAll('.ie-cutout-tool'));
  var cutoutBrushSizeInput = document.getElementById('ieCutoutBrushSize');
  var cutoutBrushVal = document.getElementById('ieCutoutBrushVal');
  var cutoutCtx = cutoutCanvas.getContext('2d', { willReadFrequently: true });
  var cutoutBrush = 'restore';
  var cutoutBrushSize = 14;
  var cutoutDone = false;
  var cutoutBrushOn = false;
  // 全分辨率工作画布：左侧 canvas 只负责预览，画笔操作映射到这张画布，避免应用后画质降级
  var cutoutFull = document.createElement('canvas');
  var cutoutFullCtx = cutoutFull.getContext('2d', { willReadFrequently: true });
  var cutoutDecode = new Image(); // 抠图专用解码，避免依赖其他工具的图片元素
  function updateCutoutApplyLabel() {
    cutoutApplyBtn.textContent = cutoutDone ? '应用抠图' : '开始抠图';
  }

  // 抠图空状态上传：点击选择 / 拖入 / 复制粘贴，均走统一的 loadFile
  if (cutoutUpload && cutoutStage) {
    cutoutUpload.addEventListener('click', function () { fileInput.click(); });
    cutoutUpload.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (evt) {
      cutoutStage.addEventListener(evt, function (e) {
        e.preventDefault();
        if (!cutoutStage.classList.contains('has-image')) cutoutStage.classList.add('is-over');
      });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      cutoutStage.addEventListener(evt, function (e) {
        e.preventDefault();
        cutoutStage.classList.remove('is-over');
      });
    });
    cutoutStage.addEventListener('drop', function (e) {
      var dt = e.dataTransfer;
      if (dt && dt.files && dt.files[0]) loadFile(dt.files[0]);
    });
  }
  // 页面级粘贴：在图片编辑页任意位置粘贴剪贴板图片
  document.addEventListener('paste', function (e) {
    if (!document.body.classList.contains('image-editor')) return;
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf('image/') === 0) {
        var file = items[i].getAsFile();
        if (file) { e.preventDefault(); loadFile(file); return; }
      }
    }
  });

  // 采样四角像素求平均背景色
  function sampleBgColor(d) {
    var w = d.width, h = d.height, r = 0, g = 0, b = 0, n = 0;
    var pts = [[0, 0], [w - 4, 0], [0, h - 4], [w - 4, h - 4]];
    pts.forEach(function (p) {
      for (var y = p[1]; y < p[1] + 4; y++) {
        for (var x = p[0]; x < p[0] + 4; x++) {
          var i = (y * w + x) * 4;
          r += d.data[i]; g += d.data[i + 1]; b += d.data[i + 2]; n++;
        }
      }
    });
    return [r / n, g / n, b / n];
  }
  // 本地色键抠图：与背景色接近的像素设为透明，可选边缘羽化
  function keyOutBackground(d, bg, soften) {
    var data = d.data, w = d.width, h = d.height;
    var alpha = new Uint8ClampedArray(w * h);
    for (var i = 0, p = 0; i < data.length; i += 4, p++) {
      var dist = Math.sqrt(
        Math.pow(data[i] - bg[0], 2) + Math.pow(data[i + 1] - bg[1], 2) + Math.pow(data[i + 2] - bg[2], 2)
      );
      alpha[p] = dist < 62 ? 0 : 255;
    }
    if (soften) {
      var copy = new Uint8ClampedArray(alpha);
      for (var y = 1; y < h - 1; y++) {
        for (var x = 1; x < w - 1; x++) {
          var idx = y * w + x;
          if (copy[idx] === 255 && (
            copy[idx - 1] === 0 || copy[idx + 1] === 0 || copy[idx - w] === 0 || copy[idx + w] === 0
          )) {
            var sum = copy[idx - 1] + copy[idx + 1] + copy[idx - w] + copy[idx + w] + copy[idx];
            alpha[idx] = Math.round(sum / 5);
          }
        }
      }
    }
    for (var k = 0, q = 0; k < data.length; k += 4, q++) data[k + 3] = alpha[q];
  }
  function fitCutoutCanvas(w, h) {
    // 预览画布内部保持同比例（长边约 1200，保证画笔映射精度），显示尺寸按画布高度适配
    var s = Math.min(1200 / w, 1200 / h, 1);
    var cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
    cutoutCanvas.width = cw; cutoutCanvas.height = ch;
    updateCutoutDisplaySize();
    return { w: cw, h: ch };
  }
  // 图片按画布高度撑满，宽度按比例；仅在超宽时按宽度收敛，始终完整显示
  function updateCutoutDisplaySize() {
    if (!cutoutPhoto || !cutoutFull.width || !cutoutFull.height) return;
    if (!cutoutChecker || cutoutChecker.offsetParent === null) return;
    var rect = cutoutChecker.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var scale = Math.min(rect.width / cutoutFull.width, rect.height / cutoutFull.height);
    var dw = Math.max(1, Math.round(cutoutFull.width * scale));
    var dh = Math.max(1, Math.round(cutoutFull.height * scale));
    cutoutPhoto.style.aspectRatio = 'auto';
    cutoutPhoto.style.width = dw + 'px';
    cutoutPhoto.style.height = dh + 'px';
  }
  function drawCutoutPreview() {
    cutoutCtx.clearRect(0, 0, cutoutCanvas.width, cutoutCanvas.height);
    if (cutoutFull.width && cutoutFull.height) {
      cutoutCtx.drawImage(cutoutFull, 0, 0, cutoutCanvas.width, cutoutCanvas.height);
      cutoutPhoto.classList.add('has-image');
    } else {
      cutoutPhoto.classList.remove('has-image');
    }
  }
  function renderCutoutPreview() {
    drawCutoutPreview();
    if (!cutoutFull.width) cutoutPh.textContent = '抠图主体';
  }
  function syncCutoutToWorking(preserveCutout) {
    if (!workingSrc) { clearCutout(); return; }
    // 新 src 必须等专用图片元素真正解码后再绘制，避免沿用旧尺寸
    if (cutoutDecode.getAttribute('src') !== workingSrc) cutoutDecode.src = workingSrc;
    if (!cutoutDecode.complete || !cutoutDecode.naturalWidth) {
      cutoutDecode.onload = function () { syncCutoutToWorking(preserveCutout); };
      return;
    }
    // 工作区高度已在页面级锁定，这里只切换状态，不再单独固定画布高度
    if (workCutout) workCutout.classList.add('has-image');
    if (cutoutStage) cutoutStage.classList.add('has-image');
    var w = cutoutDecode.naturalWidth, h = cutoutDecode.naturalHeight;
    cutoutFull.width = w; cutoutFull.height = h;
    cutoutFullCtx.clearRect(0, 0, w, h);
    cutoutFullCtx.drawImage(cutoutDecode, 0, 0);
    fitCutoutCanvas(w, h);
    drawCutoutPreview();
    cutoutDone = !!preserveCutout;
    viewStates.cutout.cutoutDone = cutoutDone;
    cutoutBadge.textContent = preserveCutout ? '已抠图 · 透明背景' : '等待抠图';
    updateCutoutApplyLabel();
  }
  function clearCutout() {
    if (workCutout) workCutout.classList.remove('has-image');
    if (cutoutPhoto) { cutoutPhoto.style.width = ''; cutoutPhoto.style.height = ''; cutoutPhoto.style.aspectRatio = ''; }
    if (cutoutStage) cutoutStage.classList.remove('has-image');
    cutoutFull.width = 0; cutoutFull.height = 0;
    cutoutCtx.clearRect(0, 0, cutoutCanvas.width, cutoutCanvas.height);
    cutoutCanvas.width = 0; cutoutCanvas.height = 0;
    cutoutPhoto.classList.remove('has-image');
    cutoutBadge.textContent = '等待抠图';
    cutoutDone = false;
    viewStates.cutout.cutoutDone = false;
    updateCutoutApplyLabel();
  }
  function applyKeyOut() {
    if (!workingSrc || !cutoutFull.width) { toast('请先上传一张图片'); return; }
    var d = cutoutFullCtx.getImageData(0, 0, cutoutFull.width, cutoutFull.height);
    var bg = sampleBgColor(d);
    keyOutBackground(d, bg, true);
    cutoutFullCtx.putImageData(d, 0, 0);
    cutoutDone = true;
    viewStates.cutout.cutoutDone = true;
    cutoutBadge.textContent = '已抠图 · 透明背景';
    updateCutoutApplyLabel();
    drawCutoutPreview();
    toast('抠图完成，可用画笔 / 橡皮微调');
  }
  function exportCutout() {
    return cutoutFull.toDataURL('image/png');
  }

  cutoutBrushBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      cutoutBrush = btn.getAttribute('data-brush');
      cutoutBrushBtns.forEach(function (b) { b.classList.toggle('is-active', b === btn); });
    });
  });
  function renderBrushSize() {
    var v = parseInt(cutoutBrushSizeInput.value, 10) || 14;
    cutoutBrushSize = v;
    cutoutBrushVal.textContent = v + ' px';
    var fill = (v - Number(cutoutBrushSizeInput.min)) / (Number(cutoutBrushSizeInput.max) - Number(cutoutBrushSizeInput.min)) * 100;
    cutoutBrushSizeInput.style.setProperty('--fill', fill + '%');
  }
  cutoutBrushSizeInput.addEventListener('input', renderBrushSize);
  renderBrushSize();
  // 画笔 / 橡皮：在 canvas 上按笔刷半径恢复或擦除
  function cutoutPoint(e) {
    var r = cutoutCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width * cutoutCanvas.width,
      y: (e.clientY - r.top) / r.height * cutoutCanvas.height
    };
  }
  function paintCutout(e) {
    if (!cutoutBrushOn || !cutoutFull.width || !cutoutCanvas.width) return;
    var p = cutoutPoint(e);
    // 预览画布坐标映射回全分辨率画布
    var scale = cutoutFull.width / cutoutCanvas.width;
    var fx = p.x * scale, fy = p.y * scale, R = cutoutBrushSize * scale;
    var d = cutoutFullCtx.getImageData(0, 0, cutoutFull.width, cutoutFull.height);
    for (var y = Math.max(0, Math.floor(fy - R)); y < Math.min(d.height, fy + R); y++) {
      for (var x = Math.max(0, Math.floor(fx - R)); x < Math.min(d.width, fx + R); x++) {
        if (Math.pow(x - fx, 2) + Math.pow(y - fy, 2) > R * R) continue;
        var i = (y * d.width + x) * 4;
        if (cutoutBrush === 'erase') d.data[i + 3] = 0;
        else if (d.data[i + 3] === 0) d.data[i + 3] = 255;
      }
    }
    cutoutFullCtx.putImageData(d, 0, 0);
    drawCutoutPreview();
    cutoutDone = true;
    viewStates.cutout.cutoutDone = true;
    cutoutBadge.textContent = '已微调';
  }
  cutoutCanvas.addEventListener('mousedown', function (e) { cutoutBrushOn = true; paintCutout(e); });
  document.addEventListener('mousemove', paintCutout);
  document.addEventListener('mouseup', function () { cutoutBrushOn = false; });
  document.getElementById('ieCutoutReset').addEventListener('click', function () {
    if (!workingSrc) { toast('请先上传一张图片'); return; }
    clearWorkingImage();
    toast('抠图已重置');
  });
  cutoutApplyBtn.addEventListener('click', function () {
    if (!workingSrc || !cutoutFull.width) { toast('请先上传一张图片'); return; }
    if (!cutoutDone) { applyKeyOut(); return; }
    var result = exportCutout();
    var outW = cutoutFull.width, outH = cutoutFull.height;
    // 应用后停留在抠图面板，保留透明结果与微调能力
    adoptWorkingImage(result, outW, outH, true);
    toast('抠图已应用');
  });

  // 设计稿通用操作区：各工具重置
  document.getElementById('ieCropReset').addEventListener('click', function () {
    if (!workingSrc) { toast('请先上传一张图片'); return; }
    clearWorkingImage();
    toast('裁剪已重置');
  });
  document.getElementById('ieCompressReset').addEventListener('click', function () {
    if (!workingSrc) { toast('请先上传一张图片'); return; }
    clearWorkingImage();
    toast('压缩已重置');
  });
  document.getElementById('ieFormatReset').addEventListener('click', function () {
    if (!workingSrc) { toast('请先上传一张图片'); return; }
    clearWorkingImage();
    toast('转换已重置');
  });

  // ---------- 导出图片 ----------
  exportBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!workingSrc) { toast('请先上传一张图片'); return; }
      var ext = 'png';
      if (workingSrc.indexOf('data:image/jpeg') === 0) ext = 'jpg';
      else if (workingSrc.indexOf('data:image/webp') === 0) ext = 'webp';
      var a = document.createElement('a');
      a.href = workingSrc;
      a.download = 'rambo-image-' + Date.now() + '.' + ext;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast('图片已导出');
    });
  });

  // ---------- toast ----------
  var toastTimer;
  function toast(msg) {
    var el = document.querySelector('.ie-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'ie-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2200);
  }

  // 进入页面默认选中「抠图」，左右面板同步为抠图视图
  switchView('cutout');
  lockWorkHeight();
})();
