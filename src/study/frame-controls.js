// @ts-check

const DEFAULT_HIDE_DELAY_MS = 2500;
const DEFAULT_LEAVE_DELAY_MS = 350;

/**
 * Auto-hide controller for the Elis video frame controls dock
 * (#learning-frame-dock: faint top-edge handle + Fullscreen / Study Options buttons).
 *
 * Designed strictly outside the cross-origin YouTube iframe:
 * - Never relies on mousemove inside the iframe.
 * - Never covers the iframe with an invisible hit-testing layer.
 * - Keeps actions open while Study Options is pinned or keyboard focus is inside.
 * - Cleans up all timers on reset() and destroy().
 *
 * @param {{
 *   document: Document,
 *   dock: HTMLElement,
 *   handle: HTMLButtonElement,
 *   panel: HTMLElement,
 *   videoControls: HTMLElement,
 *   watchBar?: HTMLElement | null,
 *   isFullscreen?: () => boolean,
 *   hideDelayMs?: number,
 *   leaveDelayMs?: number,
 * }} options
 */
export function createFrameControls({
  document,
  dock,
  handle,
  panel,
  videoControls,
  watchBar = null,
  isFullscreen = () => false,
  hideDelayMs = DEFAULT_HIDE_DELAY_MS,
  leaveDelayMs = DEFAULT_LEAVE_DELAY_MS,
}) {
  const win = document.defaultView;
  const NodeCtor = win?.Node ?? Node;
  const HtmlElementCtor = win?.HTMLElement ?? HTMLElement;
  const IframeCtor = win?.HTMLIFrameElement ?? HTMLIFrameElement;
  const safeHideDelay = Number.isFinite(hideDelayMs) && hideDelayMs > 0 ? hideDelayMs : DEFAULT_HIDE_DELAY_MS;
  const safeLeaveDelay = Number.isFinite(leaveDelayMs) && leaveDelayMs >= 0 ? leaveDelayMs : DEFAULT_LEAVE_DELAY_MS;

  let available = false;
  let hasActions = false;
  let open = false;
  let pinned = false;
  let pointerInside = false;
  let hoveringActions = false;
  let keyboardActive = false;
  let recentPointerInput = false;
  /** @type {number | null} */
  let hideTimer = null;
  let destroyed = false;

  function clearTimer() {
    if (hideTimer !== null) {
      win?.clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function isWatchSubmenuOpen() {
    return Boolean(isFullscreen() && watchBar && !watchBar.hidden && watchBar.querySelector('.popover-menu:not([hidden])'));
  }

  function hasActiveFocus() {
    const active = document.activeElement;
    if (!(active instanceof NodeCtor)) return false;
    return dock.contains(active)
      || (isFullscreen() && Boolean(watchBar && !watchBar.hidden && watchBar.contains(active)))
      || (pinned && videoControls.contains(active));
  }

  function render() {
    const canOpen = available && hasActions;
    const submenuOpen = isWatchSubmenuOpen();
    const effectiveOpen = canOpen && (open || pinned || keyboardActive || submenuOpen);
    dock.dataset.available = String(available);
    dock.dataset.hasActions = String(canOpen);
    dock.dataset.open = String(effectiveOpen);
    handle.hidden = !canOpen;
    handle.disabled = !canOpen;
    panel.inert = !effectiveOpen;
    handle.setAttribute('aria-expanded', String(effectiveOpen));
    if (watchBar) {
      const fs = Boolean(isFullscreen());
      watchBar.dataset.fsOpen = String(effectiveOpen);
      watchBar.inert = fs && !effectiveOpen;
    }
  }

  function scheduleHide(delay) {
    clearTimer();
    if (destroyed || !available || !hasActions || !open || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
    if (!win) return;
    hideTimer = win.setTimeout(() => {
      hideTimer = null;
      if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
      open = false;
      pointerInside = false;
      render();
    }, delay);
  }

  function show({ autoHide = true } = {}) {
    if (destroyed || !available || !hasActions) return;
    open = true;
    render();
    if (autoHide && !pinned && !keyboardActive) scheduleHide(safeHideDelay);
    else clearTimer();
  }

  function hide({ force = false } = {}) {
    clearTimer();
    if (destroyed) return;
    if (!force && (pinned || keyboardActive)) {
      render();
      return;
    }
    open = false;
    pointerInside = false;
    hoveringActions = false;
    render();
  }

  function setAvailable(next, { actions = Boolean(next) } = {}) {
    available = Boolean(next);
    hasActions = available && Boolean(actions);
    if (!hasActions) {
      clearTimer();
      open = false;
      pinned = false;
      pointerInside = false;
      hoveringActions = false;
      keyboardActive = false;
    }
    render();
  }

  function setPinned(next) {
    pinned = Boolean(next);
    if (pinned && available) {
      clearTimer();
      open = true;
      render();
      return;
    }
    keyboardActive = keyboardActive && hasActiveFocus();
    render();
    if (!pinned && open && !keyboardActive) {
      scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
    }
  }

  function reset() {
    clearTimer();
    pointerInside = false;
    hoveringActions = false;
    if (!pinned) {
      keyboardActive = keyboardActive && hasActiveFocus();
      if (!keyboardActive) open = false;
    }
    render();
  }

  /** @param {PointerEvent} event */
  function onDockPointerEnter(event) {
    if (!available || event.pointerType !== 'mouse') return;
    pointerInside = true;
    show({ autoHide: true });
  }

  /** @param {PointerEvent} event */
  function onDockPointerMove(event) {
    if (!available || event.pointerType !== 'mouse') return;
    pointerInside = true;
    if (!open) show({ autoHide: true });
    else if (!pinned && !keyboardActive) scheduleHide(safeHideDelay);
  }

  /** @param {PointerEvent} event */
  function onDockPointerLeave(event) {
    if (event.pointerType !== 'mouse') return;
    pointerInside = false;
    hoveringActions = false;
    if (open && !pinned && !keyboardActive) scheduleHide(safeLeaveDelay);
  }

  /** @param {PointerEvent} event */
  function onActionsPointerEnter(event) {
    if (!available || !open || event.pointerType !== 'mouse') return;
    hoveringActions = true;
    clearTimer();
  }

  /** @param {PointerEvent} event */
  function onActionsPointerLeave(event) {
    if (event.pointerType !== 'mouse') return;
    hoveringActions = false;
    scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
  }

  /** @param {MouseEvent} event */
  function onDockMouseDown(event) {
    if (document.activeElement instanceof HtmlElementCtor && document.activeElement.id === 'learning-draft') {
      event.preventDefault();
    }
  }

  /** @param {MouseEvent} event */
  function onHandleClick(event) {
    if (!available) return;
    const keyboardClick = event.detail === 0;
    const mouseClick = 'pointerType' in event && event.pointerType === 'mouse';
    if (open && !pinned && !mouseClick) {
      keyboardActive = false;
      hide({ force: true });
      return;
    }
    if (keyboardClick) keyboardActive = true;
    show({ autoHide: !keyboardClick });
  }

  function onFocusIn() {
    if (!available) return;
    if (!hasActiveFocus()) return;
    keyboardActive = !recentPointerInput;
    if (keyboardActive) show({ autoHide: false });
  }

  /** @param {FocusEvent} event */
  function onFocusOut(event) {
    const next = event.relatedTarget;
    if (next instanceof NodeCtor && (
      dock.contains(next)
      || (isFullscreen() && Boolean(watchBar && watchBar.contains(next)))
      || (pinned && videoControls.contains(next))
    )) return;
    keyboardActive = false;
    if (pinned) {
      render();
      return;
    }
    if (isWatchSubmenuOpen()) {
      render();
      if (!next) {
        queueMicrotask(() => {
          if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
          if (open) scheduleHide(pointerInside ? safeHideDelay : safeLeaveDelay);
        });
      }
      return;
    }
    if (pointerInside) {
      render();
      scheduleHide(safeHideDelay);
    } else {
      hide({ force: true });
    }
  }

  function onWindowBlur() {
    if (destroyed || !isFullscreen()) return;
    const active = document.activeElement;
    if (!(active instanceof IframeCtor)) return;
    keyboardActive = false;
    hoveringActions = false;
    pointerInside = false;
    queueMicrotask(() => {
      if (destroyed || pinned || keyboardActive || hoveringActions || isWatchSubmenuOpen()) return;
      if (open) scheduleHide(safeLeaveDelay);
    });
  }

  /** @param {PointerEvent} event */
  function onDocumentPointerDown(event) {
    recentPointerInput = true;
    if (!open || pinned) return;
    const target = event.target;
    if (target instanceof NodeCtor && (dock.contains(target) || videoControls.contains(target) || (isFullscreen() && Boolean(watchBar?.contains(target))))) {
      if (!keyboardActive && !isWatchSubmenuOpen()) scheduleHide(safeHideDelay);
      return;
    }
    keyboardActive = false;
    hide({ force: true });
  }

  /** @param {KeyboardEvent} event */
  function onWatchBarKeyDown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (!isFullscreen() || pinned || isWatchSubmenuOpen()) return;
    if (!open) return;
    event.preventDefault();
    handle.focus({ preventScroll: true });
    keyboardActive = false;
    hide({ force: true });
  }

  /** @param {KeyboardEvent} event */
  function onDocumentKeyDown(event) {
    // Tab can move focus into the dock. Escape may only restore the focus
    // that opened Study Options, so keep its original input modality.
    if (event.key === 'Tab') recentPointerInput = false;
  }

  /** @param {KeyboardEvent} event */
  function onDockKeyDown(event) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    if (pinned || isFullscreen()) return;
    if (!open) return;
    event.preventDefault();
    handle.focus({ preventScroll: true });
    keyboardActive = false;
    hide({ force: true });
  }

  dock.addEventListener('pointerenter', onDockPointerEnter);
  dock.addEventListener('pointermove', onDockPointerMove);
  dock.addEventListener('pointerleave', onDockPointerLeave);
  panel.addEventListener('pointerenter', onActionsPointerEnter);
  panel.addEventListener('pointerleave', onActionsPointerLeave);
  dock.addEventListener('focusin', onFocusIn);
  dock.addEventListener('focusout', onFocusOut);
  dock.addEventListener('keydown', onDockKeyDown);
  videoControls.addEventListener('focusin', onFocusIn);
  videoControls.addEventListener('focusout', onFocusOut);
  watchBar?.addEventListener('pointerenter', onActionsPointerEnter);
  watchBar?.addEventListener('pointerleave', onActionsPointerLeave);
  watchBar?.addEventListener('focusin', onFocusIn);
  watchBar?.addEventListener('focusout', onFocusOut);
  watchBar?.addEventListener('keydown', onWatchBarKeyDown);
  dock.addEventListener('mousedown', onDockMouseDown);
  handle.addEventListener('click', onHandleClick);
  document.addEventListener('pointerdown', onDocumentPointerDown, true);
  document.addEventListener('keydown', onDocumentKeyDown, true);
  win?.addEventListener('blur', onWindowBlur);

  render();

  return {
    setAvailable,
    setPinned,
    reset,
    destroy() {
      destroyed = true;
      clearTimer();
      dock.removeEventListener('pointerenter', onDockPointerEnter);
      dock.removeEventListener('pointermove', onDockPointerMove);
      dock.removeEventListener('pointerleave', onDockPointerLeave);
      panel.removeEventListener('pointerenter', onActionsPointerEnter);
      panel.removeEventListener('pointerleave', onActionsPointerLeave);
      dock.removeEventListener('focusin', onFocusIn);
      dock.removeEventListener('focusout', onFocusOut);
      dock.removeEventListener('keydown', onDockKeyDown);
      videoControls.removeEventListener('focusin', onFocusIn);
      videoControls.removeEventListener('focusout', onFocusOut);
      watchBar?.removeEventListener('pointerenter', onActionsPointerEnter);
      watchBar?.removeEventListener('pointerleave', onActionsPointerLeave);
      watchBar?.removeEventListener('focusin', onFocusIn);
      watchBar?.removeEventListener('focusout', onFocusOut);
      watchBar?.removeEventListener('keydown', onWatchBarKeyDown);
      dock.removeEventListener('mousedown', onDockMouseDown);
      handle.removeEventListener('click', onHandleClick);
      document.removeEventListener('pointerdown', onDocumentPointerDown, true);
      document.removeEventListener('keydown', onDocumentKeyDown, true);
      win?.removeEventListener('blur', onWindowBlur);
    },
  };
}
