(function () {
  try {
    if (localStorage.getItem('pf-design-version')) {
      localStorage.removeItem('pf-design-version');
      localStorage.removeItem('app_theme');
      localStorage.removeItem('pf-theme');
      localStorage.removeItem('pf-accent-rgb');
      localStorage.removeItem('pf-accent');
    }
    var root = document.documentElement;
    var saved = localStorage.getItem('app_theme') || localStorage.getItem('pf-theme') || localStorage.getItem('theme') || 'system';
    var dark = saved === 'dark' || (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', dark);
    var accent = localStorage.getItem('pf-accent-rgb') || '3 129 254';
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-rgb', accent);
    root.dataset.private = localStorage.getItem('pf-privacy') === '1' ? 'true' : 'false';
    var motion = localStorage.getItem('pf-motion-preference') || 'full';
    root.dataset.motion = motion;
  } catch (e) {}
})();
