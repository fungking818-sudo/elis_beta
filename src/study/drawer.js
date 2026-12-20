const MIN_WIDTH = 240;
const MAX_WIDTH = 480;
const DEFAULT_WIDTH = 320;

/** @param {Document} document */
export function createPracticeDrawer(document) {
  const drawer = document.getElementById('learning-drawer');
  const toggle = document.getElementById('learning-drawer-toggle');
  const panel = document.getElementById('learning-sidebar');
  const header = panel.querySelector('.learning-sidebar-header');
  const resizeHandle = document.getElementById('learning-drawer-resize');
  const player = document.getElementById('player');
  let preferredWidth = DEFAULT_WIDTH;
  let drag;

  function limits() {
    const maximum = Math.min(MAX_WIDTH, Math.max(96, player.clientWidth - 38));
    return { minimum: Math.min(MIN_WIDTH, maximum), maximum };
  }

  function renderWidth() {
    const { minimum, maximum } = limits();
    const width = Math.max(minimum, Math.min(maximum, Math.round(preferredWidth)));
    player.style.setProperty('--drawer-width', `${width}px`);
    resizeHandle.setAttribute('aria-valuemin', String(minimum));
    resizeHandle.setAttribute('aria-valuemax', String(maximum));
    resizeHandle.setAttribute('aria-valuenow', String(width));
  }

  function setOpen(open) {
    const refocus = document.activeElement === toggle;
    const host = open ? header : drawer;
    if (toggle.parentElement !== host) host.append(toggle);
    panel.hidden = !open;
    const label = open ? 'Collapse panel' : 'Open practice panel';
    toggle.setAttribute('aria-label', label);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = label;
    if (open) renderWidth();
    if (refocus) toggle.focus({ preventScroll: true });
  }

  function setAvailable(available) {
    drawer.hidden = !available;
    if (!available) setOpen(false);
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  document.defaultView.addEventListener('resize', () => {
    if (!drawer.hidden && !panel.hidden) renderWidth();
  });
  resizeHandle.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    resizeHandle.focus({ preventScroll: true });
    resizeHandle.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, x: event.clientX, width: panel.getBoundingClientRect().width };
  });
  resizeHandle.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    preferredWidth = drag.width + drag.x - event.clientX;
    renderWidth();
  });
  resizeHandle.addEventListener('lostpointercapture', () => { drag = undefined; });
  resizeHandle.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    preferredWidth = Number(resizeHandle.getAttribute('aria-valuenow')) + (event.key === 'ArrowLeft' ? 16 : -16);
    renderWidth();
  });

  return { setAvailable, setOpen, isOpen: () => !panel.hidden };
}
