/**
 * Lightweight floating popover menu for compact Elis control groups.
 * Handles mouse, touch, keyboard (Tab / Arrow / Escape), outside dismiss,
 * and viewport/container clamping without pushing layout.
 */

export function createPopoverMenu({
  document,
  toggle,
  menu,
  getBoundary,
  preferUp = () => false,
  onBeforeOpen = null,
}) {
  if (!toggle || !menu) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => false,
      reposition: () => {},
    };
  }

  let openedByKeyboard = false;

  function visibleItems() {
    return [...menu.querySelectorAll('button')].filter((btn) => !btn.hidden && !btn.disabled);
  }

  function isOpen() {
    return !menu.hidden;
  }

  function reposition() {
    if (menu.hidden) return;
    const win = document.defaultView;
    const vw = win?.innerWidth ?? 1366;
    const vh = win?.innerHeight ?? 768;
    const boundaryEl = typeof getBoundary === 'function' ? getBoundary() : null;
    const bRect = boundaryEl?.getBoundingClientRect?.();
    const minLeft = bRect && bRect.width > 0 ? Math.max(6, bRect.left + 6) : 6;
    const maxRight = bRect && bRect.width > 0 ? Math.min(vw - 6, bRect.right - 6) : vw - 6;
    const minTop = bRect && bRect.height > 0 ? Math.max(6, bRect.top + 6) : 6;
    const maxBottom = bRect && bRect.height > 0 ? Math.min(vh - 6, bRect.bottom - 6) : vh - 6;

    menu.dataset.align = 'end';
    menu.style.setProperty('--popover-shift-x', '0px');
    menu.style.removeProperty('max-height');

    const toggleRect = toggle.getBoundingClientRect();
    const spaceBelow = Math.max(0, maxBottom - (toggleRect.bottom + 6));
    const spaceAbove = Math.max(0, (toggleRect.top - 6) - minTop);
    const wantUp = Boolean(preferUp());
    menu.dataset.placement = wantUp ? 'up' : 'down';

    let rect = menu.getBoundingClientRect();
    if (!wantUp && rect.bottom > maxBottom && spaceAbove > spaceBelow) {
      menu.dataset.placement = 'up';
      rect = menu.getBoundingClientRect();
    } else if (wantUp && rect.top < minTop && spaceBelow > spaceAbove) {
      menu.dataset.placement = 'down';
      rect = menu.getBoundingClientRect();
    }

    const availHeight = Math.floor(menu.dataset.placement === 'up' ? spaceAbove : spaceBelow);
    if (availHeight > 0 && rect.height > availHeight) {
      menu.style.maxHeight = `${Math.min(280, availHeight)}px`;
      rect = menu.getBoundingClientRect();
    }

    if (rect.left < minLeft) {
      menu.dataset.align = 'start';
      rect = menu.getBoundingClientRect();
    }
    let shiftX = 0;
    if (rect.right > maxRight) shiftX -= (rect.right - maxRight);
    if (rect.left + shiftX < minLeft) shiftX += (minLeft - (rect.left + shiftX));
    if (Math.abs(shiftX) >= 0.5) {
      menu.style.setProperty('--popover-shift-x', `${Math.round(shiftX)}px`);
    }
  }

  function open({ focusFirst = false } = {}) {
    if (toggle.disabled) return;
    onBeforeOpen?.();
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    reposition();
    if (focusFirst) {
      const first = visibleItems()[0];
      first?.focus({ preventScroll: true });
    }
  }

  function close({ restoreFocus = false } = {}) {
    if (menu.hidden) return false;
    menu.hidden = true;
    menu.style.removeProperty('--popover-shift-x');
    menu.style.removeProperty('max-height');
    toggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus && !toggle.hidden && !toggle.disabled) {
      toggle.focus({ preventScroll: true });
    }
    return true;
  }

  toggle.addEventListener('pointerdown', () => {
    openedByKeyboard = false;
  });

  toggle.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' || event.key === ' ') {
      openedByKeyboard = true;
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openedByKeyboard = true;
      open({ focusFirst: true });
      return;
    }
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
    }
  });

  toggle.addEventListener('click', () => {
    if (isOpen()) {
      close({ restoreFocus: false });
    } else {
      const shouldFocusFirst = openedByKeyboard;
      openedByKeyboard = false;
      open({ focusFirst: shouldFocusFirst });
    }
  });

  menu.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close({ restoreFocus: true });
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = visibleItems();
      if (!items.length) return;
      event.preventDefault();
      const idx = items.indexOf(document.activeElement);
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = items[(idx + delta + items.length) % items.length];
      next?.focus({ preventScroll: true });
    }
  });

  menu.addEventListener('click', (event) => {
    const btn = event.target?.closest?.('button');
    if (!btn || btn.disabled) return;
    const active = document.activeElement;
    const focusStayedInMenu = Boolean(active && menu.contains(active));
    close({ restoreFocus: focusStayedInMenu });
  });

  const win = document.defaultView;
  const IframeCtor = win?.HTMLIFrameElement ?? HTMLIFrameElement;

  function dismissIfFocusedInIframe() {
    if (!isOpen()) return;
    const active = document.activeElement;
    if (active && (menu.contains(active) || toggle.contains(active))) return;
    if (active instanceof IframeCtor) {
      close({ restoreFocus: false });
    }
  }

  function handleFocusOut(event) {
    if (!isOpen()) return;
    const next = event.relatedTarget;
    if (!next) {
      queueMicrotask(dismissIfFocusedInIframe);
      return;
    }
    if (!menu.contains(next) && !toggle.contains(next)) {
      close({ restoreFocus: false });
    }
  }
  toggle.addEventListener('focusout', handleFocusOut);
  menu.addEventListener('focusout', handleFocusOut);
  win?.addEventListener('blur', dismissIfFocusedInIframe);

  function handleOutside(event) {
    if (!isOpen()) return;
    const target = event.target;
    if (target instanceof document.defaultView.Node && (menu.contains(target) || toggle.contains(target))) return;
    close({ restoreFocus: false });
  }

  document.addEventListener('pointerdown', handleOutside, true);
  document.addEventListener('click', handleOutside, true);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing && isOpen()) {
      event.preventDefault();
      close({ restoreFocus: true });
    }
  });
  document.defaultView?.addEventListener('resize', () => {
    if (isOpen()) reposition();
  });

  return { isOpen, open, close, reposition };
}
