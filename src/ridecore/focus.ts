/**
 * The handlebar's focus: away from the dash, its up and down move a lime ring from key
 * to key on the screen in view, and OK presses the one ringed, as a car's controller
 * works its screen. One key at a time; the ring goes once the screen is touched.
 */

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href]';
const MARK = 'data-module-focus';

let ringed: HTMLElement | null = null;

/** Where a step lands: the first or last with nothing ringed yet, else one along, kept to the ends. */
export function stepIndex(at: number, delta: number, length: number): number {
  if (length === 0) return -1;
  if (at < 0) return delta > 0 ? 0 : length - 1;
  return Math.min(length - 1, Math.max(0, at + delta));
}

/** The keys on a screen, in reading order: those across the screen in view, not hidden. */
function keysIn(screen: HTMLElement): HTMLElement[] {
  const width = window.innerWidth;
  return Array.from(screen.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.closest('[aria-hidden="true"], [inert]')) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.left >= -1 && box.right <= width + 1;
  });
}

export function clearFocus(): void {
  ringed?.removeAttribute(MARK);
  ringed = null;
}

/** Moves the ring one key along on this screen. */
export function moveFocus(screen: HTMLElement, delta: number): void {
  const keys = keysIn(screen);
  const at = stepIndex(ringed ? keys.indexOf(ringed) : -1, delta, keys.length);
  const next = keys[at];
  if (!next) return;
  clearFocus();
  ringed = next;
  next.setAttribute(MARK, 'true');
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Presses the ringed key, if there is one on screen. */
export function pressFocus(): boolean {
  if (!ringed || !ringed.isConnected) {
    clearFocus();
    return false;
  }
  ringed.click();
  return true;
}
