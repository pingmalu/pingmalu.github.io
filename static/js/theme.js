(function () {
  var KEY = 'lab-theme';
  var COOKIE_DOMAIN = /(?:^|\.)malu\.me$/i.test(location.hostname) ? '; domain=.malu.me' : '';
  var MOON_SVG = '<svg class="lab-icon-moon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  var SUN_SVG = '<svg class="lab-icon-sun" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

  var mql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var resolved = resolve();

  function readCookie() {
    try {
      var m = document.cookie.match(/(?:^|;\s*)lab-theme=(light|dark)(?:;|$)/);
      return m ? m[1] : null;
    } catch (e) {}
    return null;
  }

  function writeCookie(val) {
    try {
      document.cookie = KEY + '=' + val + '; path=/; max-age=31536000; SameSite=Lax' + COOKIE_DOMAIN;
    } catch (e) {}
  }

  function getSaved() {
    var c = readCookie();
    if (c) return c;
    var p;
    try {
      p = localStorage.getItem(KEY);
    } catch (e) {}
    if (p === 'light' || p === 'dark') {
      writeCookie(p);
      return p;
    }
    return null;
  }

  function resolve() {
    var saved = getSaved();
    if (saved) return saved;
    return mql && mql.matches ? 'dark' : 'light';
  }

  function syncButtons() {
    var dark = resolved === 'dark';
    var label = dark ? '切换浅色模式' : '切换深色模式';
    var btns = document.querySelectorAll('.lab-theme-toggle');
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    }
  }

  function emitChange() {
    var detail = { theme: resolved };
    var evt;
    try {
      if (typeof CustomEvent === 'function') {
        evt = new CustomEvent('lab-themechange', { detail: detail });
      } else {
        evt = document.createEvent('CustomEvent');
        evt.initCustomEvent('lab-themechange', false, false, detail);
      }
      window.dispatchEvent(evt);
    } catch (e) {}
  }

  function apply(theme) {
    resolved = theme === 'dark' ? 'dark' : 'light';
    var r = document.documentElement;
    r.setAttribute('data-theme', resolved);
    r.style.colorScheme = resolved;
    syncButtons();
    emitChange();
  }

  function clearSwitching() {
    var r = document.documentElement;
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          r.classList.remove('lab-theme-switching');
        });
      });
    } else {
      setTimeout(function () {
        r.classList.remove('lab-theme-switching');
      }, 32);
    }
  }

  function setTheme(next) {
    var target = next === 'dark' ? 'dark' : 'light';
    writeCookie(target);
    try {
      localStorage.setItem(KEY, target);
    } catch (e) {}
    document.documentElement.classList.add('lab-theme-switching');
    apply(target);
    clearSwitching();
  }

  function toggle() {
    setTheme(resolved === 'dark' ? 'light' : 'dark');
  }

  function injectStyle() {
    if (document.getElementById('lab-theme-style')) return;
    // 按钮外框一律透明（保留 1px 占位，尺寸不跳）；只靠背景/图标颜色区分状态。
    // 键盘聚焦仍保留 outline，可访问性不受影响。
    var css =
      'html.lab-theme-switching *{transition:none!important}' +
      '.lab-theme-toggle{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;margin:0;box-sizing:border-box;line-height:1;border-radius:8px;border:1px solid transparent;background:rgba(255,255,255,.85);color:#52525b;cursor:pointer;vertical-align:middle;outline:none;transition:color .15s ease,background-color .15s ease}' +
      '.lab-theme-toggle:hover{color:#111;border-color:transparent;background:#fff}' +
      '.lab-theme-toggle:focus-visible{outline:2px solid #2c6cb0;outline-offset:2px}' +
      '.lab-theme-toggle svg{display:block;pointer-events:none}' +
      '.lab-theme-toggle .lab-icon-sun{display:none}' +
      'html[data-theme="dark"] .lab-theme-toggle .lab-icon-sun{display:block}' +
      'html[data-theme="dark"] .lab-theme-toggle .lab-icon-moon{display:none}' +
      'html[data-theme="dark"] .lab-theme-toggle,.lab-theme-toggle--on-dark{background:rgba(255,255,255,.06);border-color:transparent;color:#a1a1aa}' +
      'html[data-theme="dark"] .lab-theme-toggle:hover,.lab-theme-toggle--on-dark:hover{color:#fff;border-color:transparent;background:rgba(255,255,255,.12)}' +
      '.lab-theme-toggle--on-dark{width:24px;height:24px;border-radius:6px}' +
      '.lab-theme-float{position:fixed;left:12px;bottom:12px;z-index:2147483000}';
    var style = document.createElement('style');
    style.id = 'lab-theme-style';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function createToggle(onDark) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lab-theme-toggle' + (onDark ? ' lab-theme-toggle--on-dark' : '');
    btn.innerHTML = MOON_SVG + SUN_SVG;
    btn.addEventListener('click', toggle);
    return btn;
  }

  function mount() {
    injectStyle();
    var slots = document.querySelectorAll('[data-lab-theme-slot]');
    if (slots.length > 0) {
      for (var i = 0; i < slots.length; i++) {
        var slot = slots[i];
        if (slot.querySelector('.lab-theme-toggle')) continue;
        var onDark = slot.getAttribute('data-lab-theme-slot') === 'dark';
        slot.appendChild(createToggle(onDark));
      }
    } else if (document.body && !document.querySelector('.lab-theme-float')) {
      var holder = document.createElement('div');
      holder.className = 'lab-theme-float';
      holder.appendChild(createToggle(false));
      document.body.appendChild(holder);
    }
    syncButtons();
  }

  apply(resolved);

  if (mql) {
    var onSystemChange = function () {
      if (getSaved() === null) {
        apply(mql.matches ? 'dark' : 'light');
      }
    };
    if (mql.addEventListener) {
      mql.addEventListener('change', onSystemChange);
    } else if (mql.addListener) {
      mql.addListener(onSystemChange);
    }
  }

  function syncFromStorage() {
    var next = resolve();
    if (next !== resolved) {
      apply(next);
    }
  }

  window.addEventListener('storage', function (e) {
    if (!e || e.key === KEY || e.key === null) {
      apply(resolve());
    }
  });

  window.addEventListener('focus', syncFromStorage);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncFromStorage();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  window.LabTheme = {
    get: function () {
      return resolved;
    },
    set: setTheme,
    toggle: toggle,
    theme: function () {
      return resolved;
    }
  };
})();
