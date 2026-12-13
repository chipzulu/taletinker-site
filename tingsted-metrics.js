(() => {
  // This value is public in the browser. Use a token limited to counting.
  const metricsToken = 'test';
  if (!metricsToken || location.protocol === 'file:' || !window.fetch) return;

  // Keep the arrival campaign even if an in-page link changes the hash later.
  const campaign = window.location.hash.substring(1).trim();
  const adid = campaign || 'NoHashTag';
  if (campaign) {
    for (const link of document.querySelectorAll('a[href="the-tingsted-cipher.html"]')) {
      link.hash = '#' + campaign;
    }
  }

  // Only this background task waits. Page rendering and links never wait for it.
  async function countMetric(metric) {
    let timer;
    try {
      const request = new AbortController();
      timer = setTimeout(() => request.abort(), 3000);
      await fetch('https://cphelweg.pythonanywhere.com/count', {
        method: 'POST',
        mode: 'no-cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true,
        signal: request.signal,
        body: new URLSearchParams({ fgi: metricsToken, metric, adid })
      });
    } catch {
      // A missed count needs no message or retry.
    } finally {
      clearTimeout(timer);
    }
  }

  // Both screen layouts share one document. A restored page doesn't rerun this script.
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', () => countMetric('landing'), { once: true });
  } else {
    countMetric('landing');
  }

  for (const link of document.querySelectorAll('a[data-edition]')) {
    const metric = link.dataset.edition.toLowerCase();
    if (!['kindle', 'paperback', 'hardcover'].includes(metric)) continue;

    function countPurchase(event) {
      if (event.defaultPrevented || !link.hasAttribute('href') ||
          link.getAttribute('aria-disabled') === 'true') return;
      if (event.type === 'auxclick' && event.button !== 1) return;
      countMetric(metric);
    }

    link.addEventListener('click', countPurchase);
    link.addEventListener('auxclick', countPurchase);
  }
})();
