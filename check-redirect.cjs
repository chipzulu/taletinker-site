// Offline. Run the scripts from the packaged pages with a stub browser and no network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const metrics = read('tingsted-metrics.js');
const version = JSON.parse(read('site-version.json')).version;
const campaign = '#HashTagInterrest';
const pages = ['index.html', 'the-tingsted-cipher.html'];
const token = metrics.match(/const metricsToken = '([^']*)'/)[1];
const scripts = pages.map(name => {
  const html = read(name);
  const match = html.match(/<script id="campaign-redirect">([\s\S]*?)<\/script>/);
  assert.ok(match && match.index === html.indexOf('<script'));
  assert.ok(match.index < html.indexOf('<link') && match.index < html.indexOf('<body'));
  assert.ok(match[1].includes("const metricsToken = '" + token + "'"));
  assert.ok(html.includes('site-update.js?v=' + version));
  return match[1];
});
assert.equal(scripts[0], scripts[1]);
const tags = {
  'com/8797617652': 'F357833BCA8FBFFC898B1025EF7A29AC',
  'com/B0HQ6XC98V': '547CD8FDDE1C4C8D99242FD4F1C45A21',
  'co.uk/8797617652': 'B17CC5278B34F22916B52C0A0711AE6A',
  'co.uk/B0HQ6XC98V': 'A9C1EF1E7BD52AA9C1B138ED0800394C'
};
assert.equal(new Set(Object.values(tags)).size, 4);
function expectedLink(host, asin = '8797617652') {
  const tag = tags[host + '/' + asin];
  assert.ok(tag);
  return `https://www.amazon.${host}/dp/${asin}?maas=maas_adg_${tag}_afap_abs&ref_=aa_maas&tag=maas`;
}
for (const name of fs.readdirSync(__dirname).filter(n => n.endsWith('.html'))) {
  const ordinaryPage = read(name).replace(scripts[0], '');
  assert.ok(!ordinaryPage.includes('maas_adg_'), 'Campaign tag outside the redirect in ' + name);
}
const rotation = read(pages[1]).match(/<script id="cover-rotation">([\s\S]*?)<\/script>/)[1];

function visit({hash = campaign, zone = 'Europe/London', roll = 0, protocol = 'https:',
                fail, prerendering = false} = {}) {
  const trace = [];
  const style = {};
  const timers = [];
  const document = {
    prerendering, documentElement: {style},
    addEventListener(name, fn, options) {
      assert.equal(name, 'prerenderingchange');
      assert.equal(options.once, true);
      this.activate = fn;
    }
  };
  const location = {
    hash, protocol,
    replace(url) {
      trace.push({url, display: style.display});
      if (fail === 'navigation') throw new Error('Blocked');
    }
  };
  const fetch = fail === 'missing' ? undefined : (endpoint, opts) => {
    trace.push({endpoint, opts});
    if (fail === 'throws') throw new Error('Blocked');
    if (fail === 'offline') return Promise.reject(new Error('Offline'));
    return new Promise(() => {}); // The redirect must happen synchronously anyway.
  };
  const window = {location, fetch};
  const context = vm.createContext({
    window, document, location, fetch, URLSearchParams, Math: {random: () => roll},
    Intl: {DateTimeFormat() {
      if (fail === 'zone') throw new Error('Unsupported');
      return {resolvedOptions: () => ({timeZone: zone})};
    }},
    setTimeout(fn, delay) { timers.push({fn, delay}); }
  });
  vm.runInContext(scripts[0], context);
  if (hash !== campaign) {
    assert.deepEqual(trace, []);
    assert.deepEqual(style, {});
    assert.equal(window.tingstedRedirect, undefined);
    return;
  }
  assert.equal(window.tingstedRedirect, true);
  // Even if parsing continues while Amazon loads, the usual handlers must stand down.
  vm.runInContext(metrics, context);
  vm.runInContext(rotation, context);
  vm.runInContext(read('site-update.js'), context);
  if (prerendering) {
    assert.deepEqual(trace, []);
    document.activate();
  }
  const tracking = protocol !== 'file:' && fail !== 'missing';
  assert.equal(trace.length, tracking ? 2 : 1);
  if (tracking) {
    const {endpoint, opts} = trace[0];
    assert.equal(endpoint, 'https://cphelweg.pythonanywhere.com/count');
    const {body, ...settings} = opts;
    assert.deepEqual(settings, {method: 'POST', mode: 'no-cors', credentials: 'omit',
      referrerPolicy: 'no-referrer', keepalive: true});
    assert.deepEqual([...body], [['fgi', token], ['metric', 'landing'],
      ['adid', 'HashTagInterrest_Redirect']]);
  }
  assert.equal(trace.at(-1).display, 'none');
  if (fail === 'navigation') assert.equal(style.display, '');
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 8000);
  timers[0].fn();
  assert.equal(style.display, '');
  return trace.at(-1).url;
}

for (const hash of ['', '#', '#TikTokOrganic', '#hashtaginterrest', '#HashTagInterrest2',
                    '#HashTagInterrest_Redirect', '#HashTagInterrest&other', '#synopsis']) visit({hash});
for (const [zone, host] of [['Europe/London', 'co.uk'], ['Europe/Belfast', 'co.uk'],
    ['GB', 'co.uk'], ['GB-Eire', 'co.uk'], ['America/New_York', 'com'],
    ['Europe/Dublin', 'com'], ['Europe/Copenhagen', 'com'], ['Asia/Tokyo', 'com'], ['', 'com']]) {
  for (const [roll, asin] of [[0, '8797617652'], [0.499999, '8797617652'],
                              [0.5, 'B0HQ6XC98V'], [0.999999, 'B0HQ6XC98V']]) {
    assert.equal(visit({zone, roll}), expectedLink(host, asin));
  }
}
for (const fail of ['missing', 'throws', 'offline', 'navigation']) {
  assert.equal(visit({fail}), expectedLink('co.uk'));
}
assert.equal(visit({fail: 'zone'}), expectedLink('com'));
assert.equal(visit({protocol: 'file:'}), expectedLink('co.uk'));
assert.equal(visit({prerendering: true}), expectedLink('co.uk'));
console.log('Passed: exact Amazon Attribution URLs for four routes, one POST, failures, fallback and untagged ordinary links.');
