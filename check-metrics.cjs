// Offline regression test. The browser's fetch is replaced with a recorder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const script = read('tingsted-metrics.js');
const page = 'the-tingsted-cipher.html';
for (const name of fs.readdirSync(__dirname).filter(n => n.endsWith('.html'))) {
  assert.equal((read(name).match(/src="tingsted-metrics\.js/g) || []).length,
    name === page ? 1 : 0, name);
}
const editions = [...read(page).matchAll(/data-edition="([^"]+)"/g)].map(m => m[1]);
assert.deepEqual(editions.map(s => s.toLowerCase()).sort(), ['hardcover','kindle','paperback']);

async function simulate(protocol, scenario, prerendering = false) {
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
      assert.equal(selector, '.edition-options a[data-edition]');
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
  vm.runInNewContext(script, {document, location:{protocol}, window:{fetch}, fetch,
    URLSearchParams, AbortController, setTimeout, clearTimeout});
  if (protocol === 'file:') return events;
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
    assert.ok(body instanceof URLSearchParams && body.get('fgi'));
    assert.deepEqual([...body.keys()], ['fgi', 'metric']);
  }
  if (scenario === 'stalled') {
    await new Promise(resolve => setTimeout(resolve, 3200));
    assert.equal(requests.length, 4);
    assert.deepEqual(aborted, events);
  }
  return events;
}
async function run() {
  assert.deepEqual(await simulate('file:'), []);
  const events = await simulate('https:', 'success');
  assert.deepEqual(await simulate('https:', 'success', true), events);
  for (const scenario of ['throws', 'offline', 'stalled']) {
    assert.deepEqual(await simulate('https:', scenario), events);
    console.log('Passed:', scenario, '- one landing and three uninterrupted clicks');
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
