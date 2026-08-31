// Small shared UI helpers used across the shell and modules.

// Minimal element-creation helper: el('div', {class: 'x'}, ['text', childEl])
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(child));
  }
  return node;
}

// Dismissible banner anchored to the top of the page. Requires a
// `<div id="banner-root"></div>` in the page markup.
export function showBanner(message, { actionLabel, onAction } = {}) {
  const root = document.getElementById('banner-root');
  if (!root) return;
  root.innerHTML = '';
  const banner = el('div', { class: 'banner' }, [
    el('span', {}, message),
  ]);
  if (actionLabel && onAction) {
    banner.append(el('button', { class: 'banner-action', onclick: onAction }, actionLabel));
  }
  banner.append(
    el('button', {
      class: 'banner-dismiss',
      'aria-label': 'Dismiss',
      onclick: () => banner.remove(),
    }, '✕')
  );
  root.append(banner);
}

export function backToHome() {
  return el('a', { class: 'back-link', href: './index.html' }, '← Home');
}

export async function confirmDialog(message) {
  return window.confirm(message);
}

// Returns the trimmed input, or null if cancelled / left blank.
export async function promptDialog(message, defaultValue = '') {
  const value = window.prompt(message, defaultValue);
  return value?.trim() || null;
}

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}
