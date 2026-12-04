/* ==========================================================
   海雾之声 / The Seventh Frequency —— 全局共用层
   经典脚本（非 module），file:// 与 http:// 双兼容
   ========================================================== */
(function (global) {
  'use strict';

  /* ---------- 1. 哈希（FNV-1a 32，与 tools/hash.py 一致） ---------- */
  var SALT = 'haiwu';

  function hwHash(str) {
    var s = SALT + ':' + str;
    // TextEncoder 在 file:// 下也可用
    var bytes = (typeof TextEncoder !== 'undefined')
      ? new TextEncoder().encode(s)
      : (function () { // 极老浏览器兜底
          var out = [];
          for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xff);
          return out;
        })();
    var h = 0x811c9dc5;
    for (var i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  function normalize(s) {
    return String(s).replace(/\s+/g, '').toUpperCase();
  }

  /* ---------- 2. 答案表（哈希由 tools/hash.py 生成） ---------- */
  var HASHES = {
    "p1": ["a5387ce7", "39fde8a8", "fb5b1775"],
    "p2": ["c1129d80", "acbd1792"],
    "p3": ["c1129d80", "acbd1792"],
    "p4": ["b1c7bd5a", "935fbd03", "c1ae312f"],
    "p3path": ["71b76656", "8fa625ff", "83c4df2e", "bba1ce3d", "6feb0e93"],

    /* ---- 第 2 章：三条路径（S4 海事局 / S5 博客 / S6 气象站） ---- */
    "c2msa":   ["0bdc07fa", "b243288e", "9ad44042"],
    "c2blog":  ["863c7293", "899b8c6d", "645072f6"],
    "c2meteo": ["370a26d4", "f59e9400", "2d6f4929"],

    /* ---- 第 2 章终局 ---- */
    "c2final": ["afbd1c4b", "d012b51d", "b1c7bd5a", "935fbd03"],

    /* ---- 第 3 章：两条线索 ---- */
    "c3hotline": ["1a03f1b4", "0b0adb9f", "17862a54"],
    "c3age":     ["59b37a19", "5fbed70f"],

    /* ---- 第 3 章终局 ---- */
    "c3final":   ["59b37a19", "5fbed70f"]
  };

  function check(id, input) {
    var h = hwHash(normalize(input));
    var list = HASHES[id] || [];
    return list.indexOf(h) !== -1;
  }

  /* ---------- 3. 进度（localStorage，file:// 下自动降级内存） ---------- */
  var KEY = 'hw_progress';
  var memFallback = null;

  function storage() {
    try {
      var t = '__hw_test__';
      global.localStorage.setItem(t, '1');
      global.localStorage.removeItem(t);
      return global.localStorage;
    } catch (e) {
      return null;
    }
  }
  var LS = storage();

  function load() {
    var raw = null;
    if (LS) {
      try { raw = LS.getItem(KEY); } catch (e) { raw = null; }
    } else {
      raw = memFallback;
    }
    var p = { ch: 1, flags: [] };
    if (raw) {
      try {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          p.ch = o.ch || 1;
          p.flags = Array.isArray(o.flags) ? o.flags : [];
        }
      } catch (e) { /* 坏存档直接重置 */ }
    }
    return p;
  }

  function save(p) {
    var raw = JSON.stringify(p);
    if (LS) { try { LS.setItem(KEY, raw); } catch (e) {} }
    else { memFallback = raw; }
  }

  var progress = {
    get: load,
    has: function (flag) { return load().flags.indexOf(flag) !== -1; },
    unlock: function (flag) {
      var p = load();
      if (p.flags.indexOf(flag) === -1) p.flags.push(flag);
      save(p);
      return p;
    },
    setChapter: function (n) {
      var p = load();
      if (n > p.ch) p.ch = n;
      save(p);
    },
    reset: function () { save({ ch: 1, flags: [] }); }
  };

  /* ---------- 4. 提示系统（三级渐进） ---------- */
  function makeHints(container, tiers, storageKey) {
    if (!container || !tiers || !tiers.length) return;
    var used = 0;
    try {
      used = parseInt(LS ? LS.getItem(storageKey) : '0', 10) || 0;
    } catch (e) { used = 0; }
    if (used > tiers.length) used = tiers.length;

    var box = document.createElement('div');
    box.className = 'hw-hints';
    var out = document.createElement('div');
    out.className = 'hw-hints-out';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hw-hints-btn';

    function render() {
      out.innerHTML = '';
      for (var i = 0; i < used; i++) {
        var p = document.createElement('p');
        p.className = 'hw-hint hw-hint-' + (i + 1);
        p.textContent = '提示 ' + (i + 1) + '：' + tiers[i];
        out.appendChild(p);
      }
      if (used >= tiers.length) {
        btn.disabled = true;
        btn.textContent = '没有更多提示了';
      } else {
        btn.textContent = '卡住了？看提示 (' + used + '/' + tiers.length + ')';
      }
    }

    btn.addEventListener('click', function () {
      used = Math.min(used + 1, tiers.length);
      if (LS) { try { LS.setItem(storageKey, String(used)); } catch (e) {} }
      render();
    });

    box.appendChild(btn);
    box.appendChild(out);
    container.appendChild(box);
    render();
  }

  /* ---------- 5. 答案表单挂载 ---------- */
  function bindAnswer(opts) {
    var form = document.querySelector(opts.form);
    if (!form) return;
    var input = form.querySelector('input[type="text"], input:not([type])');
    var msg = document.querySelector(opts.msg);
    var ok = document.querySelector(opts.ok);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = input ? input.value : '';
      if (!v.trim()) {
        if (msg) { msg.textContent = '还没填。'; msg.className = 'hw-msg hw-msg-warn'; }
        return;
      }
      if (check(opts.id, v)) {
        progress.unlock(opts.id);
        if (msg) { msg.textContent = opts.okText || '正确。'; msg.className = 'hw-msg hw-msg-ok'; }
        if (ok) { ok.hidden = false; }
        if (opts.onSuccess) opts.onSuccess();
      } else {
        if (msg) { msg.textContent = opts.failText || '不对。再想想。'; msg.className = 'hw-msg hw-msg-err'; }
      }
    });
  }

  /* ---------- 6. 音频倒放控件 ---------- */
  function bindReverse(audioForward, audioReverse, btnForward, btnReverse, label) {
    function stopAll() {
      [audioForward, audioReverse].forEach(function (a) {
        if (a) { a.pause(); a.currentTime = 0; }
      });
    }
    if (btnForward && audioForward) {
      btnForward.addEventListener('click', function () {
        stopAll(); audioForward.play();
        if (label) label.textContent = '正在播放：原速';
      });
    }
    if (btnReverse && audioReverse) {
      btnReverse.addEventListener('click', function () {
        stopAll(); audioReverse.play();
        if (label) label.textContent = '正在播放：倒放';
      });
    }
  }

  /* ---------- 7. 本地链接重写 ----------
     页面里的跨站链接写的是"真实"域名（bbs.haiwu-radio.net 等），
     本地跑的时候要改成本地地址，否则点不动。
     两种模式都支持：
       host 模式  radio.localhost:8080  ->  bbs.localhost:8080
       path 模式  localhost:8080/radio  ->  localhost:8080/bbs
  ------------------------------------------ */
  var CANON = [
    // [真实地址前缀, 站点名]
    ['http://bbs.haiwu-radio.net', 'bbs'],
    ['https://bbs.haiwu-radio.net', 'bbs'],
    ['http://archive.haiwu-radio.net', 'archive'],
    ['https://archive.haiwu-radio.net', 'archive'],
    ['http://tape7.haiwu-radio.net', 'tape7'],
    ['http://haiwu-radio.net/~tape7', 'tape7'],
    ['https://haiwu-radio.net/~tape7', 'tape7'],
    ['http://haiwu-radio.net/~voice', 'voice'],
    ['https://haiwu-radio.net/~voice', 'voice'],
    ['http://meteo-1998.haiwu-radio.net', 'meteo'],
    ['https://meteo-1998.haiwu-radio.net', 'meteo'],
    ['http://blog.oldfriend-haiwu.net', 'blog'],
    ['https://blog.oldfriend-haiwu.net', 'blog'],
    ['http://msa-haiwu.gov-mirror.net', 'msa'],
    ['https://msa-haiwu.gov-mirror.net', 'msa'],
    ['http://haiwu-radio.net', 'radio'],
    ['https://haiwu-radio.net', 'radio']
  ];

  var SITE_NAMES = ['radio', 'bbs', 'archive', 'tape7', 'voice', 'msa', 'blog', 'meteo'];

  /* 部署前缀探测：GitHub Pages 等子目录部署时 pathname 形如 /haiwu/radio/xxx.html
     返回 '/haiwu'（无尾斜杠）；根部署返回 '' */
  function detectBase() {
    var path = location.pathname || '/';
    var re = new RegExp('^(.*?)/(' + SITE_NAMES.join('|') + ')(/|$)');
    var m = path.match(re);
    if (m) return m[1].replace(/\/$/, '');
    // 入口页在 /haiwu/ 或 / 上
    var dir = path.replace(/\/[^/]*$/, '');
    if (dir && dir !== '') return dir.replace(/\/$/, '');
    return '';
  }

  var BASE = detectBase();

  function localMode() {
    var h = location.hostname || '';
    var m = h.match(/^([a-z0-9-]+)\.localhost$/i);
    if (m) return { mode: 'host', site: m[1], port: location.port, origin: location.origin };
    // path 模式：/radio/xxx 或 /haiwu/radio/xxx
    var pm = location.pathname.match(new RegExp('/(' + SITE_NAMES.join('|') + ')(/|$)'));
    if (pm) return { mode: 'path', site: pm[1], port: location.port, origin: location.origin, base: BASE };
    var qs = new URLSearchParams(location.search);
    if (qs.get('site')) {
      return { mode: 'path', site: qs.get('site'), port: location.port, origin: location.origin, base: BASE };
    }
    return { mode: 'path', site: 'radio', port: location.port, origin: location.origin, base: BASE };
  }

  function toLocal(site, rest) {
    var L = localMode();
    if (L.mode === 'host') {
      return 'http://' + site + '.localhost' + (L.port ? ':' + L.port : '') + (rest || '/');
    }
    var r = rest || '/';
    if (r.charAt(0) !== '/') r = '/' + r;
    return (L.base || '') + '/' + site + r;
  }

  function rewriteLinks(root) {
    var scope = root || document;
    var links = scope.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.getAttribute('href');
      if (!href || href.indexOf('http') !== 0) continue;
      // 已经指向本地了就别动
      if (href.indexOf('.localhost') !== -1) continue;
      for (var j = 0; j < CANON.length; j++) {
        var pre = CANON[j][0];
        if (href.indexOf(pre) === 0) {
          var rest = href.slice(pre.length) || '/';
          // 子路径站点：/~tape7/ 和 /~voice/ 本地都是 /tape7/ /voice/
          if (CANON[j][1] === 'tape7') {
            rest = rest.replace(/^\/~tape7/, '') || '/';
          } else if (CANON[j][1] === 'voice') {
            rest = rest.replace(/^\/~voice/, '') || '/';
          }
          var isExternalSite = (CANON[j][1] !== localMode().site);
          // 所有站点都已制作，直接重写成本地地址
          a.setAttribute('href', toLocal(CANON[j][1], rest));
          break;
        }
      }
    }
  }

  /* ---------- 导出 ---------- */
  global.HW = {
    hash: hwHash,
    normalize: normalize,
    check: check,
    hashes: HASHES,
    progress: progress,
    makeHints: makeHints,
    bindAnswer: bindAnswer,
    bindReverse: bindReverse,
    rewriteLinks: rewriteLinks,
    localMode: localMode
  };

  // 自动执行
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { rewriteLinks(); });
    } else {
      rewriteLinks();
    }
  }
})(typeof window !== 'undefined' ? window : this);
