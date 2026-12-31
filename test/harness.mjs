// Loads the app's script with a stand-in page, so its own functions can be called from node.
import fs from 'node:fs';
import vm from 'node:vm';

export function loadApp(htmlPath, { now = Date.now(), prefs = null } = {}) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const code = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const hooked = code.replace(/\}\)\(\);\s*$/, 'globalThis.__apex = { Utils, Drivers, Highlights, UI, ModalService, prefs, state, Spoilers, savePrefs }; })();');
  const elements = new Map();
  const listeners = {};
  const classList = () => {
    const set = new Set();
    return { add: (...c) => c.forEach((x) => set.add(x)), remove: (...c) => c.forEach((x) => set.delete(x)), contains: (c) => set.has(c), toggle: (c, on) => ((on ?? !set.has(c)) ? set.add(c) : set.delete(c)) };
  };
  const el = (id) => {
    if (!elements.has(id)) {
      const e = {
        id, innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, children: [], scrollTop: 0, scrollLeft: 0, offsetWidth: 0, offsetLeft: 0, clientLeft: 0,
        classList: classList(), className: '', attrs: {},
        setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; }, removeAttribute(k) { delete this.attrs[k]; },
        addEventListener() {}, removeEventListener() {}, focus() {}, click() {}, appendChild(c) { return c; }, remove() {},
        querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; }, contains() { return false; },
        getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }, setPointerCapture() {}, scrollTo() {}, scrollIntoView() {}
      };
      elements.set(id, e);
    }
    return elements.get(id);
  };
  const store = new Map(prefs ? [['apex_prefs', JSON.stringify(prefs)]] : []);
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const document = {
    getElementById: el, querySelector: () => null, querySelectorAll: () => [], createElement: (t) => el('new-' + t + Math.random()),
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); }, body: Object.assign(el('body'), { contains: () => true }), documentElement: el('html'), hidden: false,
    fonts: { ready: Promise.resolve() }
  };
  const RealDate = Date;
  class FakeDate extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const window = {
    location: { hostname: 'boos1212.github.io', search: '', pathname: '/apex-telemetry/', href: 'https://boos1212.github.io/apex-telemetry/' },
    localStorage, sessionStorage: localStorage, addEventListener: (type, fn) => { (listeners['w:' + type] ||= []).push(fn); },
    matchMedia: () => ({ matches: false, addEventListener() {} }), history: { replaceState() {} }, scrollTo() {}, setTimeout, clearTimeout,
    requestAnimationFrame: (f) => setTimeout(f, 0), CSS: { escape: (s) => s }, navigator: {}, innerWidth: 390, innerHeight: 844
  };
  const context = {
    window, document, localStorage, navigator: { onLine: true, userAgent: 'iPhone' }, console, URLSearchParams, URL, Intl, Math, JSON, Promise,
    setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, Date: FakeDate, fetch: () => new Promise(() => {}),
    AbortController, Blob, File: class {}, Notification: undefined, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} }, MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: undefined, CSS: window.CSS, structuredClone, encodeURIComponent, decodeURIComponent
  };
  context.globalThis = context;
  Object.assign(window, { document });
  vm.createContext(context);
  vm.runInContext(hooked, context, { filename: 'index.html' });
  return { apex: context.__apex, el, listeners, store };
}
