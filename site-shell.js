(() => {
  const tabsIn = tablist => [...tablist.querySelectorAll('[role="tab"]')]
    .filter(tab => !tab.disabled && tab.getAttribute('aria-disabled') !== 'true');

  const syncTabStops = tablist => {
    const tabs = tabsIn(tablist);
    if (!tabs.length) return;
    const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0];
    tabs.forEach(tab => { tab.tabIndex = tab === selected ? 0 : -1; });
  };

  const syncAllTabStops = () => {
    document.querySelectorAll('[role="tablist"]').forEach(syncTabStops);
  };

  document.addEventListener('keydown', event => {
    const current = event.target.closest('[role="tab"]');
    if (!current) return;
    const tablist = current.closest('[role="tablist"]');
    if (!tablist) return;
    const tabs = tabsIn(tablist);
    const index = tabs.indexOf(current);
    if (index < 0) return;

    let nextIndex = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
    requestAnimationFrame(() => syncTabStops(tablist));
  });

  document.addEventListener('click', event => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    const tablist = tab.closest('[role="tablist"]');
    if (tablist) requestAnimationFrame(() => syncTabStops(tablist));
  });

  /* タブの「① 題名」を番号と題名に分ける（全画面では番号だけを出すため。lab.css） */
  const splitTabNames = () => {
    document.querySelectorAll('header [role="tab"]').forEach(tab => {
      const first = tab.firstChild;
      const m = first?.nodeType === Node.TEXT_NODE && first.textContent.match(/^\s*([①-⑳])\s*/);
      if (!m) return;
      first.textContent = first.textContent.slice(m[0].length);
      const no = document.createElement('span');
      const name = document.createElement('span');
      no.className = 'tab-no';
      no.textContent = m[1];
      name.className = 'tab-name';
      name.append(' ', ...tab.childNodes);
      tab.title = name.textContent.trim();
      if (!tab.hasAttribute('aria-label')) tab.setAttribute('aria-label', `${m[1]} ${tab.title}`);
      tab.append(no, name);
    });
  };

  /* 右の説明の列を、スクロールが出ない範囲でいちばん大きくする */
  const fitSide = () => {
    const steps = innerWidth <= 760 ? [1]
      : document.body.classList.contains('is-fullscreen') ? [1.4, 1.3, 1.2, 1.1, 1]
      : [1.15, 1.08, 1];
    document.querySelectorAll('body.lab .side').forEach(side => {
      if (!side.offsetHeight) return;
      for (const zoom of steps) {
        side.style.setProperty('--side-zoom', zoom);
        if (side.scrollHeight <= side.clientHeight + 1 && side.scrollWidth <= side.clientWidth + 1) break;
      }
    });
  };
  // ページ側がタブの中身を描き終えてから測る
  const fitSoon = () => setTimeout(fitSide, 60);
  splitTabNames();
  fitSoon();
  document.addEventListener('click', event => { if (event.target.closest('[role="tab"]')) fitSoon(); });
  window.addEventListener('resize', fitSoon);
  document.addEventListener('fullscreenchange', fitSoon);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncAllTabStops, { once: true });
  } else {
    syncAllTabStops();
  }

})();
