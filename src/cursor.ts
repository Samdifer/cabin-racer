const PICK = "button:enabled, input:enabled, summary", LIT = "seat-focus";
const box = (e: HTMLElement) => (e.closest(".fast") ?? e).getBoundingClientRect();
const visible = (e: HTMLElement) => e.getClientRects().length > 0 && (e.checkVisibility?.({ visibilityProperty: true }) ?? true);
export const targets = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(PICK)].filter(visible);
export function nearest(root: HTMLElement, from: HTMLElement, dx: number, dy: number): HTMLElement | null {
  const list = root.querySelector<HTMLElement>(".build > .opts");
  if (list?.contains(from)) {
    const option = nearest(list, from, dx, dy);
    if (option || dx) return option;
  }
  const clip = list?.getBoundingClientRect();
  const mid = (e: HTMLElement) => {
    const r = box(e), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!clip || !list?.contains(e)) return [x, y, r.width / 2, r.height / 2, 0];
    const limit = (v: number) => Math.min(clip.bottom, Math.max(clip.top, v)), top = limit(r.top), bottom = limit(r.bottom), at = (top + bottom) / 2;
    return [x, at, r.width / 2, (bottom - top) / 2, Math.abs(y - at)];
  };
  const [ax, ay, aw, ah] = mid(from); let best: HTMLElement | null = null, low = 1e9;
  for (const e of targets(root)) {
    const [x, y, w, h, hidden] = mid(e), along = (x - ax) * dx + (y - ay) * dy, off = dx ? Math.max(0, Math.abs(y - ay) - (h + ah) * 0.5) : Math.max(0, Math.abs(x - ax) - (w + aw) * 0.5);
    if (e === from || along < 6 || (dx && off > 0)) continue;
    const s = along + off * 0.6 + Math.abs(dx ? y - ay : x - ax) * 0.05 + hidden; if (s < low) { low = s; best = e; }
  }
  return best;
}
export function slide(e: HTMLElement | null, x: number): boolean {
  if (!x || !(e instanceof HTMLInputElement) || e.type !== "range") return false;
  if (x > 0) e.stepUp(2); else e.stepDown(2);
  e.dispatchEvent(new Event("input", { bubbles: true })); return true;
}
export const canMoveFocus = (e: HTMLElement, x: number) => e.matches(PICK) && !(e instanceof HTMLInputElement && (e.type === "text" || (x !== 0 && /^(range|radio)$/.test(e.type))));
export function cycleTabFocus(root: HTMLElement, by: 1 | -1) {
  const all = [...root.querySelectorAll<HTMLElement>(`${PICK}, a[href], .map-paper, .book-body`)].filter(visible), was = document.activeElement;
  let i = all.findIndex(e => e === was); if (i < 0 && by < 0) i = 0;
  for (let n = 0; n < all.length; n++) {
    i = (i + by + all.length) % all.length; all[i].focus();
    if (document.activeElement === all[i]) return;
  }
}
export function press(e: HTMLElement) {
  if (e instanceof HTMLInputElement && e.type === "text") e.dispatchEvent(new Event("padtype", { bubbles: true })); else e.click();
}
/** Scrolls whatever holds `e`, up to and including `root`, and nothing outside it. */
export function reveal(e: HTMLElement, root: HTMLElement) {
  for (let p = e.parentElement; p && root.contains(p); p = p.parentElement) {
    const r = box(e), f = p.getBoundingClientRect(), by = (a: number, b: number, lo: number, hi: number) => a < lo + 8 ? a - lo - 8 : b > hi - 8 ? Math.min(b - hi + 8, a - lo - 8) : 0;
    if (p.scrollHeight > p.clientHeight) p.scrollTop += by(r.top, r.bottom, f.top, f.bottom);
    if (p.scrollWidth > p.clientWidth) p.scrollLeft += by(r.left, r.right, f.left, f.right);
  }
}

export class Cursor {
  private marks = new WeakMap<HTMLElement, { at: HTMLElement; id: string; n: number }>(); private lit: HTMLElement | null = null;
  constructor(readonly root: HTMLElement, private first?: string) {}
  private scope() { return [...this.root.querySelectorAll<HTMLElement>(".sheet")].filter(visible).at(-1) ?? this.root; }
  at(): HTMLElement | null {
    const scope = this.scope(), was = this.marks.get(scope); let now = was?.at ?? null;
    if (!now || !scope.contains(now) || !now.matches(PICK) || !visible(now)) {
      const all = targets(scope), id = was ? was.id : this.first;
      now = all.find(e => id && e.id === id) ?? (was ? all[Math.min(was.n, all.length - 1)] : scope === this.root ? all.find(e => e.matches("button.main")) : undefined) ?? all[0] ?? null;
      if (now) this.marks.set(scope, { at: now, id: now.id, n: all.indexOf(now) });
    }
    if (this.lit !== now) this.hide();
    this.lit = now; if (now && !now.classList.contains(LIT)) now.classList.add(LIT);
    return now;
  }
  take(e: HTMLElement) {
    const scope = this.scope(), all = targets(scope), n = all.indexOf(e);
    if (n >= 0) { this.marks.set(scope, { at: e, id: e.id, n }); this.at(); }
  }
  move(x: number, y: number) {
    const now = this.at(); if (!now || slide(now, x)) return;
    const list = now.closest<HTMLElement>(".opts"), dx = y ? 0 : x, next = (list && nearest(list, now, dx, y)) ?? nearest(this.scope(), now, dx, y); if (next) { this.take(next); reveal(next, this.root); }
  }
  press() { const now = this.at(); if (now) press(now); }
  tap(selector: string) { [...this.scope().querySelectorAll<HTMLElement>(selector)].find(e => e.matches(PICK) && visible(e))?.click(); }
  hide() { this.lit?.classList.remove(LIT); this.lit = null; }
}
