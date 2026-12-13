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
for (const name of fs.readdirSync(__dirname).filter(n => n.endsWith('.html'))) {
  const includes = read(name).match(/<script[^>]+src="tingsted-metrics\.js[^"]*">/g) || [];
  assert.deepEqual(includes, [home, page].includes(name)
    ? [`<script defer src="tingsted-metrics.js?v=${version}">`] : [], name);
}

async function simulate(protocol, scenario, prerendering = false, name = page, hash = '', expected = 'NoHashTag') {
  const html = read(name);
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
    assert.equal(body.get('adid'), expected);
  }
  if (scenario === 'stalled') {
    await new Promise(resolve => setTimeout(resolve, 3200));
    assert.equal(requests.length, 1 + editions.length);
    assert.deepEqual(aborted, events);
  }
  return events;
}
async function run() {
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
