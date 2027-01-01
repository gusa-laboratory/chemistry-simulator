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

  /* 長い説明は「くわしく」にたたみ、画面には図・値・式だけを残す。
     対象は右の列の .note・.verdict・.real-note と、ページ側で .fold を付けた要素。
     いつも見せたいものには .keep を付ける。要素は移すだけなので、ページのスクリプトからは今までどおり書きかえられる */
  const foldInto = (parent, els) => {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    details.className = 'more';
    summary.textContent = 'くわしく';
    details.append(summary, ...els);
    parent.append(details);
  };
  const canFold = el => !el.matches('.keep') && !el.closest('details, .print-only');
  const foldNotes = () => {
    // 右の列：説明を集めて、いちばん下の1枚のカードにまとめる
    document.querySelectorAll('.side').forEach(side => {
      const els = [];
      side.querySelectorAll(':scope > .card').forEach(card => {
        const notes = [...card.querySelectorAll('.note, .verdict, .real-note')].filter(canFold);
        if (!notes.length) return;
        // 見出しと説明しかないカードは、見出しごと移してカードを消す（id のある見出しは中身が変わるので残す）
        const rest = [...card.children].filter(el => !notes.includes(el));
        if (rest.every(el => el.matches('h2:not([id])'))) { els.push(...card.children); card.remove(); }
        else els.push(...notes);
      });
      if (!els.length) return;
      const card = document.createElement('div');
      card.className = 'card';
      foldInto(card, els);
      side.append(card);
    });
    // そのほか：.fold を付けた要素を、その場でたたむ
    const groups = new Map();
    document.querySelectorAll('.fold').forEach(el => {
      if (canFold(el)) groups.set(el.parentElement, [...(groups.get(el.parentElement) || []), el]);
    });
    groups.forEach((els, parent) => foldInto(parent, els));
  };
  // 印刷するときは、たたんだ説明も出す
  window.addEventListener('beforeprint', () => document.querySelectorAll('details.more:not([open])').forEach(d => { d.open = true; d.dataset.printed = ''; }));
  window.addEventListener('afterprint', () => document.querySelectorAll('details.more[data-printed]').forEach(d => { d.open = false; delete d.dataset.printed; }));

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
  foldNotes();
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
