// node --test app.test.mjs  (loads ../apex-telemetry/index.html, or the path in APP)
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './harness.mjs';

const APP = process.env.APP || new URL('../index.html', import.meta.url).pathname;
const NOW = Date.parse('2026-12-30T21:00:00Z');
const rows = (names) => names.map((n, i) => ({ pos: i + 1, driver: n, team: 'Team ' + n, number: String(i + 10), status: i ? '+' + i + 's' : 'Winner' }));
const monza = () => ({
  id: 'sdb-wec-1', key: 'WEC|race|2026-11-08|monza', series: 'WEC', sessionType: 'race', title: '6 Hours of Monza',
  session: 'Round 8 · Race', sessionLabel: 'Round 8 · Race', startIso: '2026-11-08T11:00:00.000Z', durationMin: 360,
  circuit: 'Autodromo Nazionale Monza, Monza, Italy', statusOverride: 'FINISHED', resultsFinal: true,
  fullResults: rows(['Aitken', 'Buemi', 'Estre']),
  resultClasses: [{ name: 'HYPERCAR', rows: rows(['Aitken', 'Buemi', 'Estre']) }, { name: 'LMGT3', rows: rows(['Shahin', 'Pera']) }],
  resultSummary: '1. Aitken'
});

test('the replay button searches YouTube for series, year, event and session', () => {
  const { apex } = loadApp(APP, { now: NOW });
  const q = (ev) => decodeURIComponent(apex.Utils.buildHighlightsSearchUrl(ev).split('search_query=')[1]);
  assert.equal(q(monza()), 'WEC 2026 6 Hours of Monza Race highlights');
  assert.equal(q({ series: 'F1', title: 'Abu Dhabi Grand Prix', sessionLabel: 'Round 24 · Qualifying', startIso: '2026-12-05T14:00:00Z' }), 'F1 2026 Abu Dhabi Grand Prix Qualifying highlights');
  assert.equal(q({ series: 'F1', title: 'Abu Dhabi Grand Prix', sessionLabel: 'Round 24 · Grand Prix', startIso: '2026-12-06T13:00:00Z' }), 'F1 2026 Abu Dhabi Grand Prix highlights');
  // A video link from a source is never used any more.
  assert.match(apex.Utils.buildHighlightsSearchUrl({ ...monza(), highlightUrl: 'https://www.youtube.com/watch?v=abcdefghijk' }), /^https:\/\/www\.youtube\.com\/results\?search_query=/);
});

test('the highlights link shows once a session has started, and warns about spoilers', () => {
  const { apex } = loadApp(APP, { now: NOW });
  assert.equal(apex.Highlights.button({ ...monza(), startIso: '2027-01-16T17:00:00Z' }, 'x'), '');
  apex.prefs.shield = true;
  assert.match(apex.Highlights.button(monza(), 'x'), /href="https:\/\/www\.youtube\.com\/results\?search_query=WEC%202026%206%20Hours%20of%20Monza%20Race%20highlights"[^>]*>Highlights on YouTube \(titles may spoil\)</);
  apex.prefs.shield = false;
  assert.doesNotMatch(apex.Highlights.button(monza(), 'x'), /may spoil/);
});

test('no in-app player and no YouTube status entry are left', () => {
  const { apex, el } = loadApp(APP, { now: NOW });
  apex.state.events = [monza()];
  apex.ModalService.openSessionModal('sdb-wec-1');
  const body = el('sessionModalBody').innerHTML;
  assert.doesNotMatch(body, /data-video|youtube-nocookie|<iframe/);
  assert.match(body, /Highlights on YouTube/);
});

test('the session popup shows one class at a time, with a switch', () => {
  const { apex, el, listeners } = loadApp(APP, { now: NOW });
  apex.prefs.shield = false;
  apex.state.events = [monza()];
  apex.ModalService.openSessionModal('sdb-wec-1');
  let body = el('sessionModalBody').innerHTML;
  assert.match(body, /Results by class/);
  assert.match(body, /data-result-class="0" aria-pressed="true"[^>]*>HYPERCAR <span class="ax-count">3<\/span>/);
  assert.match(body, /data-result-class="1" aria-pressed="false"[^>]*>LMGT3 <span class="ax-count">2<\/span>/);
  assert.match(body, /Aitken/);
  assert.doesNotMatch(body, /Shahin/);

  // A tap on LMGT3, through the page's own click handler.
  const button = { getAttribute: (k) => (k === 'data-result-class' ? '1' : null) };
  const target = { closest: (sel) => (sel === '[data-result-class]' ? button : null), matches: () => false };
  for (const fn of listeners.click || []) fn({ target, preventDefault() {}, stopPropagation() {} });
  body = el('sessionModalBody').innerHTML;
  assert.match(body, /data-result-class="1" aria-pressed="true"/);
  assert.match(body, /Shahin/);
  assert.doesNotMatch(body, /Aitken/);
});

test('a race with one class looks as before', () => {
  const { apex, el } = loadApp(APP, { now: NOW });
  apex.prefs.shield = false;
  apex.state.events = [{ ...monza(), resultClasses: null }];
  apex.ModalService.openSessionModal('sdb-wec-1');
  const body = el('sessionModalBody').innerHTML;
  assert.match(body, /Results \(3\)/);
  assert.doesNotMatch(body, /data-result-class/);
});

test('the podium on a card names its class', () => {
  const { apex } = loadApp(APP, { now: NOW });
  assert.match(apex.UI.renderPreviousResultBlock(monza()), /Podium · HYPERCAR/);
  assert.match(apex.UI.renderPreviousResultBlock({ ...monza(), resultClasses: null }), />Podium</);
});

test('a new pin order is saved, and pins hidden by the series filter keep their places', () => {
  const { apex, store } = loadApp(APP, { now: NOW });
  apex.prefs.fans = ['F1|Lando Norris', 'WEC|Toyota', 'F1|Max Verstappen', 'F1|Oscar Piastri'];
  apex.prefs.pins = ['F1|Lando Norris', 'WEC|Toyota', 'F1|Max Verstappen', 'F1|Oscar Piastri'];
  apex.Drivers.setOrder(['F1|Oscar Piastri', 'F1|Lando Norris', 'F1|Max Verstappen']);
  assert.deepEqual([...apex.prefs.pins], ['F1|Oscar Piastri', 'WEC|Toyota', 'F1|Lando Norris', 'F1|Max Verstappen']);
  const saved = JSON.parse([...store.entries()].find(([, v]) => v.includes('Oscar'))[1]);
  assert.deepEqual(saved.pins, ['F1|Oscar Piastri', 'WEC|Toyota', 'F1|Lando Norris', 'F1|Max Verstappen']);
  // Something that does not match the pins changes nothing.
  apex.Drivers.setOrder(['F1|Someone Else']);
  assert.equal(apex.prefs.pins[0], 'F1|Oscar Piastri');
});

test('only pinned cards get a handle, and only when there are two or more', () => {
  const { apex } = loadApp(APP, { now: NOW });
  apex.prefs.fans = ['F1|Lando Norris', 'F1|Max Verstappen', 'F1|Oscar Piastri'];
  apex.prefs.pins = ['F1|Max Verstappen', 'F1|Lando Norris'];
  apex.prefs.rankMode = 'mine';
  apex.state.selectedRankingSeries = 'ALL';
  let html = apex.Drivers.view();
  assert.equal((html.match(/data-grip="/g) || []).length, 2);
  assert.ok(html.indexOf('data-grip="F1|Max Verstappen"') < html.indexOf('data-grip="F1|Lando Norris"'));
  apex.prefs.pins = ['F1|Max Verstappen'];
  html = apex.Drivers.view();
  assert.equal((html.match(/data-grip="/g) || []).length, 0);
});

test('dragging a card down past another reorders the pins', () => {
  const { apex, store } = loadApp(APP, { now: NOW });
  apex.prefs.fans = ['F1|A', 'F1|B', 'F1|C'];
  apex.prefs.pins = ['F1|A', 'F1|B', 'F1|C'];
  // A stand-in list of three cards, 100px tall each, that moves cards like the real page.
  const list = { children: [], hasAttribute: (k) => k === 'data-pinned-list',
    insertBefore(card, before) { this.children.splice(this.children.indexOf(card), 1); this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, card); },
    querySelectorAll() { return this.children.map((c) => c.grip); } };
  const make = (id) => {
    const card = { style: {}, classList: { add() {}, remove() {} }, parentNode: list,
      getBoundingClientRect() { const shift = Number(/-?[\d.]+/.exec(card.style.transform || '0')?.[0] || 0); return { top: list.children.indexOf(card) * 100 + shift, height: 100 }; } };
    Object.defineProperty(card, 'nextElementSibling', { get: () => list.children[list.children.indexOf(card) + 1] || null });
    card.grip = { getAttribute: () => id, closest: (sel) => (sel === '[data-grip]' ? card.grip : card), setPointerCapture() {} };
    return card;
  };
  list.children = ['F1|A', 'F1|B', 'F1|C'].map(make);
  const a = list.children[0];
  const ev = (y, extra = {}) => ({ pointerId: 1, pointerType: 'touch', clientY: y, target: a.grip, preventDefault() {}, ...extra });
  apex.Drivers.dragStart(ev(50));
  assert.ok(apex.Drivers.drag);
  const move = (y) => apex.Drivers.dragMove(ev(y));
  move(120); move(180); move(260);
  apex.Drivers.dragEnd(ev(260));
  assert.deepEqual([...apex.prefs.pins], ['F1|B', 'F1|C', 'F1|A']);
  assert.ok([...store.values()].some((v) => v.includes('"pins":["F1|B","F1|C","F1|A"]')));
});

test('a tap on the handle without moving changes nothing', () => {
  const { apex } = loadApp(APP, { now: NOW });
  apex.prefs.pins = ['F1|A', 'F1|B'];
  apex.prefs.fans = ['F1|A', 'F1|B'];
  const list = { children: [], hasAttribute: () => true, querySelectorAll() { return []; } };
  const card = { style: {}, classList: { add() {}, remove() {} }, parentNode: list };
  const grip = { closest: (sel) => (sel === '[data-grip]' ? grip : card), setPointerCapture() {} };
  apex.Drivers.dragStart({ pointerId: 2, pointerType: 'touch', clientY: 10, target: grip, preventDefault() {} });
  apex.Drivers.dragEnd({ pointerId: 2, clientY: 11 });
  assert.deepEqual([...apex.prefs.pins], ['F1|A', 'F1|B']);
  assert.equal(apex.Drivers.drag, null);
});
