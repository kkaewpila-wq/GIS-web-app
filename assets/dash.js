/*
 * dash.js — ตัวรันแดชบอร์ดแบบไฟล์นิ่ง (static) สำหรับเว็บแอพนี้
 * จำลองคำสั่ง dash.* ที่แดชบอร์ดใน Claude ใช้ (data, calc, loader, draw, onData,
 * params, colors) ให้ทำงานบน GitHub Pages ได้ โดยอ่านข้อมูลจากไฟล์ CSV/JSON ในโฟลเดอร์ data/
 *
 * แต่ละหน้ากำหนด window.DASH_CONFIG = { datasets: { id: { url, format } }, params: {...} }
 * ก่อนโหลดไฟล์นี้
 */
(function () {
  'use strict';
  const cfg = window.DASH_CONFIG || { datasets: {} };
  const sources = {};      // id -> {status, data, message}
  const calcs = {};        // id -> {inputs, fn}
  const loaders = {};      // id -> fn
  const draws = new Map(); // name -> spec
  const dataListeners = [];
  let started = false;
  let params = Object.assign({}, cfg.params || {});
  let redrawQueued = false;

  // อ่านค่าตัวกรองจาก URL (#zone=...) เพื่อให้ลิงก์ที่คัดลอกไปเปิดหน้าเดิมได้
  try {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    for (const [k, v] of h) {
      if (k in params) params[k] = v === 'true' ? true : v === 'false' ? false : v;
    }
  } catch (e) { /* ignore */ }

  const palette = ['#2f6fb0', '#d9822b', '#3a9a5b', '#c4473f', '#7b5ea7', '#8c6a3f', '#d36fa5', '#6b7785', '#a6a23a', '#2a9ea6'];

  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/, 1)[0] || '';
    const count = (c) => first.split(c).length - 1;
    const delims = [[',', count(',')], [';', count(';')], ['\t', count('\t')]].sort((a, b) => b[1] - a[1]);
    const delim = delims[0][1] > 0 ? delims[0][0] : ',';
    const rows = d3.dsvFormat(delim).parse(text);
    for (const r of rows) for (const k in r) if (r[k] === '') r[k] = null;
    return rows;
  }

  function toRows(x) {
    if (Array.isArray(x)) return x;
    if (x && typeof x === 'object') {
      for (const k of ['rows', 'data', 'results']) if (Array.isArray(x[k])) return x[k];
    }
    return x;
  }

  function load(id) {
    if (sources[id]) return;
    const spec = cfg.datasets[id];
    if (!spec) { sources[id] = { status: 'missing', data: [], message: 'ไม่พบชุดข้อมูล ' + id }; return; }
    sources[id] = { status: 'loading', data: [] };
    fetch(spec.url).then((r) => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then((text) => {
      let data;
      if (spec.format === 'json') data = JSON.parse(text);
      else if (spec.format === 'text') data = text;
      else data = parseCSV(text);
      let columns = data && data.columns;
      if (loaders[id]) data = loaders[id](data);
      else if (spec.format === 'json') data = toRows(data);
      if (Array.isArray(data) && !data.columns) {
        data.columns = columns || (data.length && typeof data[0] === 'object' ? Object.keys(data[0]) : []);
      }
      sources[id] = { status: 'ok', data, columns: data && data.columns, refreshing: false, truncated: false };
      Object.keys(calcCache).forEach((k) => delete calcCache[k]);
      changed();
    }).catch((e) => {
      console.error('โหลดข้อมูลไม่สำเร็จ', id, e);
      sources[id] = { status: 'error', data: [], message: String(e && e.message || e) };
      changed();
    });
  }

  const calcCache = {};
  function calcValue(id) {
    if (calcCache[id]) return calcCache[id];
    const c = calcs[id];
    const ins = c.inputs.map((i) => api.data(i));
    const bad = ins.find((d) => d.status !== 'ok');
    if (bad) return { status: bad.status === 'missing' ? 'error' : bad.status, data: null, message: bad.message };
    let res;
    try {
      const v = c.fn(...ins.map((d) => d.data));
      if (Array.isArray(v) && !v.columns) v.columns = v.length && typeof v[0] === 'object' ? Object.keys(v[0]) : [];
      res = { status: 'ok', data: v, columns: v && v.columns };
    } catch (e) {
      console.error('คำนวณไม่สำเร็จ', id, e);
      res = { status: 'error', data: null, message: String(e && e.message || e) };
    }
    calcCache[id] = res;
    return res;
  }

  function changed() {
    if (!started) return;
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => { redrawQueued = false; runAll(); });
  }

  function isHidden(el) {
    for (let n = el; n && n !== document; n = n.parentElement) {
      if (n.hidden) return true;
    }
    return false;
  }

  function runDraw(name) {
    const spec = draws.get(name);
    if (!spec) return;
    const els = document.querySelectorAll('[data-draw="' + CSS.escape(name) + '"]');
    for (const el of els) {
      if (isHidden(el)) continue;
      // ข้ามการวาดที่อยู่ภายในการวาดอื่น
      const outer = el.parentElement && el.parentElement.closest('[data-draw]');
      if (outer && draws.has(outer.getAttribute('data-draw'))) continue;
      try {
        if (typeof spec === 'function') {
          spec(el);
        } else {
          let st = el.__dashMade;
          if (!st) {
            el.replaceChildren();
            st = el.__dashMade = { made: spec.mount ? spec.mount(el) : undefined };
          }
          if (spec.update) spec.update(el, st.made);
        }
        el.classList.remove('dash-skeleton');
      } catch (e) {
        console.error('วาดส่วน "' + name + '" ไม่สำเร็จ', e);
        if (typeof spec !== 'function') {
          try { spec.unmount && spec.unmount(el, el.__dashMade && el.__dashMade.made); } catch (_) {}
          el.__dashMade = null;
        }
      }
    }
  }

  function runAll() {
    Object.keys(calcCache).forEach((k) => delete calcCache[k]);
    for (const fn of dataListeners) { try { fn(); } catch (e) { console.error(e); } }
    for (const name of draws.keys()) runDraw(name);
  }

  const api = {
    colors: palette,
    data(id) {
      if (calcs[id]) return calcValue(id);
      load(id);
      const s = sources[id];
      const out = { status: s.status, data: s.data, message: s.message, refreshing: false, truncated: false, meta: null };
      if (s.status === 'ok') out.columns = s.columns;
      return out;
    },
    calc(id, spec) { calcs[id] = { inputs: spec.inputs || [], fn: spec.fn, title: spec.title }; changed(); },
    loader(id, spec) { loaders[id] = spec.fn; },
    draw(name, spec) {
      if (spec === undefined) { runDraw(name); return; }
      draws.set(name, spec);
      if (started) runDraw(name);
    },
    onData(fn) { dataListeners.push(fn); if (started) { try { fn(); } catch (e) { console.error(e); } } },
    params() { return Object.assign({}, params); },
    setParams(p) {
      for (const k in p) { if (p[k] === null || p[k] === undefined) delete params[k]; else params[k] = p[k]; }
      try {
        const h = new URLSearchParams();
        for (const k in params) if (params[k] !== '' && params[k] !== false && params[k] != null) h.set(k, params[k]);
        history.replaceState(null, '', h.toString() ? '#' + h.toString() : location.pathname + location.search);
      } catch (e) {}
      changed();
    },
    resetParams() { params = Object.assign({}, cfg.params || {}); changed(); },
    setLink() {},
    refresh(id) { delete sources[id]; load(id); },
    _start() {
      started = true;
      runAll();
      // วาดใหม่เมื่อความกว้างจอเปลี่ยน หรือเมื่อมีการเปิด/ปิดแท็บ (hidden)
      let w = window.innerWidth;
      window.addEventListener('resize', () => { if (window.innerWidth !== w) { w = window.innerWidth; changed(); } });
      new MutationObserver((muts) => {
        if (muts.some((m) => m.attributeName === 'hidden')) changed();
      }).observe(document.getElementById('dash-root') || document.body, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
    },
  };
  window.dash = api;

  // หน้าเดิมบางหน้าเรียก claude.use(...) ซึ่งมีเฉพาะใน Claude: ที่นี่รองรับแค่ "ดาวน์โหลดไฟล์"
  if (!window.claude) {
    window.claude = {
      use: async (name) => {
        if (name === 'downloads') {
          return {
            save: async ({ filename, data }) => {
              const blob = data instanceof Blob ? data : new Blob([data]);
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = filename || 'download';
              document.body.appendChild(a); a.click(); a.remove();
              setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            },
          };
        }
        return null;
      },
    };
  }
})();
