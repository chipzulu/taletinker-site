(() => {
  const select = document.getElementById('amazon-store');
  if (!select) return;
  const storageKey = 'taletinker-amazon-store';
  const allowed = Array.from(select.options, option => option.value);

  function applyStore() {
    const host = select.value;
    for (const link of document.querySelectorAll('[data-edition]')) {
      const url = new URL(link.dataset.href || link.href);
      url.hostname = host;
      if (link.dataset.href) link.dataset.href = url.href;
      if (link.hasAttribute('href')) link.href = url.href;
    }
  }

  function suggestedStore() {
    const zone = window.Intl?.DateTimeFormat().resolvedOptions().timeZone || '';
    if (['Europe/London', 'GB', 'GB-Eire'].includes(zone)) return 'www.amazon.co.uk';
    const usCities = [
      'New_York', 'Chicago', 'Denver', 'Los_Angeles', 'Phoenix', 'Anchorage',
      'Detroit', 'Boise', 'Juneau', 'Sitka', 'Nome', 'Adak', 'Yakutat',
      'Metlakatla', 'Indiana', 'Kentucky', 'North_Dakota', 'Indianapolis', 'Louisville'
    ];
    const [region, city] = zone.split('/');
    if (region === 'US' || zone === 'Pacific/Honolulu' ||
        (region === 'America' && usCities.includes(city))) {
      return 'www.amazon.com';
    }
    return /-GB(?:-|$)/i.test(navigator.language) ? 'www.amazon.co.uk' : 'www.amazon.com';
  }

  function restoreStore() {
    let saved;
    try {
      if (!window.tingstedRedirect) saved = localStorage.getItem(storageKey);
    } catch (_) {
      // Private browsers can block storage.
    }
    const host = allowed.includes(saved) ? saved : suggestedStore();
    if (allowed.includes(host)) select.value = host;
    applyStore();
  }
  restoreStore();
  select.closest('.amazon-store').hidden = false;
  select.addEventListener('change', () => {
    applyStore();
    try { localStorage.setItem(storageKey, select.value); } catch (_) {}
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) restoreStore();
  });
})();
