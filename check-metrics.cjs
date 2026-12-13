// Offline regression test. The browser's fetch is replaced with a recorder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const script = read('tingsted-metrics.js');
const page = 'the-tingsted-cipher.html';
const home = 'index.html';
const version = JSON.parse(read('site-version.json')).version;
const rotation = read(page).match(/<script id="cover-rotation">([\s\S]*?)<\/script>/)[1];
const names = ['B-vellum', 'C-manuscript', 'D-alien-city', 'E-gold'];
assert.ok(read(page).includes('data-cover="A-published"'));
assert.ok(!read(home).includes('cover-rotation'));

// Drive the actual image callbacks, timer and animation without waiting 9.5 seconds.
function makeCover(random, reduced = false) {
  const fade = {};
  const published = {
    complete: true, naturalWidth: 1335, style: {},
    animate(frames, options) {
      assert.equal(frames[0].opacity, 0);
      assert.equal(frames[1].opacity, 1);
      assert.equal(options.duration, 1500);
      return fade;
    },
    addEventListener(type, fn) { assert.equal(type, 'load'); this.loaded = fn; }
  };
  const frame = {
    dataset: {cover: 'A-published'}, published, fade,
    querySelector() { return published; },
    prepend(img) { this.opening = img; }
  };
  vm.runInNewContext(rotation, {
    document: {currentScript: {parentElement:frame}},
    window: {matchMedia: () => ({matches:reduced})},
    Image: class { remove() { this.removed = true; } },
    Math: {random: () => random, floor: Math.floor},
    setTimeout(fn, delay) { assert.equal(delay, 8000); frame.reveal = fn; }
  });
  assert.equal(frame.reveal, undefined);
  assert.equal(published.style.opacity, '0');
  return frame;
}
for (const name of fs.readdirSync(__dirname).filter(n => n.endsWith('.html'))) {
  const includes = read(name).match(/<script[^>]+src="tingsted-metrics\.js[^"]*">/g) || [];
  assert.deepEqual(includes, [home, page].includes(name)
    ? [`<script defer src="tingsted-metrics.js?v=${version}">`] : [], name);
}

async function simulate(protocol, scenario, prerendering = false, name = page, hash = '', expected = 'NoHashTag', index = 0) {
  const html = read(name);
  const cover = name === page ? makeCover(index / 4) : null;
  const initialId = cover ? expected + '_' + names[index] : expected;
  const editions = [...html.matchAll(/<a [^>]*data-edition="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...new Set(editions)].sort(), ['Hardcover','Kindle','Paperback']);
  const bookLinks = [...html.matchAll(/<a [^>]*href="the-tingsted-cipher\.html"/g)]
    .map(() => new URL(page, 'https://www.taletinker.com/'));
  assert.equal(bookLinks.length, name === home ? 3 : 0);
  const events = [];
  const requests = [];
  const aborted = [];
  const links = editions.map(edition => ({
    dataset: {edition}, active: true,
    getAttribute: () => null, hasAttribute() { return this.active; },
    addEventListener(type, callback) { this[type] = callback; }
  }));
  const document = {
    prerendering,
    querySelector(selector) {
      assert.equal(selector, '.tingsted-cover[data-cover]');
      return cover;
    },
    addEventListener(type, callback, options) {
      assert.equal(type, 'prerenderingchange');
      assert.equal(options.once, true);
      this.activate = callback;
    },
    querySelectorAll(selector) {
      if (selector === 'a[href="the-tingsted-cipher.html"]') return bookLinks;
      assert.equal(selector, 'a[data-edition]');
      return links;
    }
  };
  function fetch(url, opts) {
    requests.push({url, opts});
    events.push(opts.body.toString());
    if (scenario === 'throws') throw new Error('Blocked');
    if (scenario === 'offline') return Promise.reject(new Error('Offline'));
    if (scenario === 'stalled') {
      return new Promise((resolve, reject) => {
        opts.signal.addEventListener('abort', () => {
          aborted.push(opts.body.toString());
          reject(new Error('Timed out'));
        });
      });
    }
    return Promise.resolve({type:'opaque'});
  }
  const location = {protocol, hash};
  vm.runInNewContext(script, {document, location, window:{fetch, location}, fetch,
    URLSearchParams, AbortController, setTimeout, clearTimeout});
  if (protocol === 'file:') return events;
  location.hash = name === home ? '#about' : '#synopsis';
  for (const link of bookLinks) {
    assert.equal(link.hash, hash.substring(1).trim() ? '#' + expected : '');
  }
  if (prerendering) {
    assert.equal(events.length, 0);
    document.activate();
  }
  assert.equal(events.length, 1);
  for (const link of links) {
    link.active = false;
    link.click({type:'click'});
    link.active = true;
    link.auxclick({type:'auxclick', button:2});
    link.click({type:'click', defaultPrevented:true});
    const click = {type:'click', defaultPrevented:false,
      preventDefault() { this.defaultPrevented = true; }};
    assert.equal(link.click(click), undefined);
    assert.equal(click.defaultPrevented, false);
  }
  // All three clicks must go through before the first response or timeout.
  assert.deepEqual(events.map(s => new URLSearchParams(s).get('metric')),
    ['landing', ...editions.map(s => s.toLowerCase())]);
  assert.equal(aborted.length, 0);
  for (const {url, opts} of requests) {
    assert.equal(url, 'https://cphelweg.pythonanywhere.com/count');
    const {body, signal, ...settings} = opts;
    assert.ok(signal instanceof AbortSignal);
    assert.deepEqual(settings, {method:'POST', mode:'no-cors', credentials:'omit',
      referrerPolicy:'no-referrer', keepalive:true});
    assert.ok(body instanceof URLSearchParams);
    assert.equal(body.get('fgi'), 'test');
    assert.deepEqual([...body.keys()], ['fgi', 'metric', 'adid']);
    assert.equal(body.get('adid'), initialId);
  }
  if (scenario === 'fade') {
    cover.opening.onload();
    cover.reveal();
    for (const link of links) link.click({type:'click'});
    assert.equal(cover.dataset.cover, names[index]);
    cover.fade.onfinish();
    assert.equal(cover.dataset.cover, 'A-published');
    assert.equal(cover.opening.removed, true);
    assert.equal(cover.published.style.opacity, '1');
    for (const link of links) link.click({type:'click'});
    assert.deepEqual(events.map(s => new URLSearchParams(s).get('adid')),
      [...Array(7).fill(initialId), ...Array(3).fill(expected + '_A-published')]);
    assert.deepEqual(events.slice(4).map(s => new URLSearchParams(s).get('metric')),
      [...editions, ...editions].map(s => s.toLowerCase()));
  }
  if (scenario === 'stalled') {
    await new Promise(resolve => setTimeout(resolve, 3200));
    assert.equal(requests.length, 1 + editions.length);
    assert.deepEqual(aborted, events);
  }
  return events;
}
async function run() {
  for (const [i, name] of names.entries()) {
    for (const value of [i / 4, (i+1) / 4 - Number.EPSILON]) {
      const cover = makeCover(value);
      assert.equal(cover.dataset.cover, name);
      assert.equal(cover.opening.src, 'assets/' + name + '.jpg?v=' + version);
      assert.ok(fs.statSync(path.join(__dirname, 'assets', name + '.jpg')).size > 0);
    }
    await simulate('https:', 'fade', false, page, '#HashTagInterrest', 'HashTagInterrest', i);
    await simulate('https:', 'fade', false, page, '', 'NoHashTag', i);
  }
  const failed = makeCover(0);
  failed.opening.onerror();
  assert.equal(failed.dataset.cover, 'A-published');
  const slow = makeCover(0.75, true);
  slow.published.complete = false;
  slow.opening.onload();
  slow.reveal();
  assert.equal(slow.dataset.cover, 'E-gold');
  slow.published.complete = true;
  slow.published.loaded();
  assert.equal(slow.dataset.cover, 'A-published');
  console.log('Passed: four equal ranges, tags, all buttons before/during/after fade and image fallbacks');
  assert.deepEqual(await simulate('file:'), []);
  for (const name of [home, page]) {
    for (const [hash, expected] of [['', 'NoHashTag'], ['#', 'NoHashTag'], ['#  ', 'NoHashTag'],
        ['#Facebook01', 'Facebook01'], ['#Instagram02', 'Instagram02'], ['#GoogleAds01', 'GoogleAds01'],
        ['#HashTagInterrest', 'HashTagInterrest'], ['#A&B=1+2', 'A&B=1+2']]) {
      await simulate('https:', 'success', false, name, hash, expected);
      await simulate('https:', 'success', true, name, hash, expected);
    }
    console.log('Passed:', name, '- original adid on every event, fallback and link checks');
  }
  const events = await simulate('https:', 'success');
  assert.deepEqual(await simulate('https:', 'success', true), events);
  for (const scenario of ['throws', 'offline', 'stalled']) {
    assert.deepEqual(await simulate('https:', scenario), events);
    console.log('Passed:', scenario, '- one landing and three uninterrupted clicks');
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
