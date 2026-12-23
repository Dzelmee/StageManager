import { motionEnabled } from "../services/preferences";

const CARDS =
  ".lamp, .show-item, .equipment-card, .member-card, .stage-show-card, .technical-file-card";
const MAX_ANGLE = 9;

/** Um listener só para a página toda, em vez de um por cartão. */
export function startTilt() {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  let card: HTMLElement | null = null;
  let box: DOMRect | null = null;
  let frame = 0;
  let x = 0;
  let y = 0;

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    card?.classList.remove("is-tilting");
    card = null;
  }

  function paint() {
    frame = 0;
    if (!card || !box) return;

    const px = Math.min(1, Math.max(0, (x - box.left) / box.width));
    const py = Math.min(1, Math.max(0, (y - box.top) / box.height));

    // cartão largo inclina menos, senão a ponta salta da tela
    const angle = Math.min(MAX_ANGLE, 2600 / box.width);

    card.style.setProperty("--tilt-x", `${(0.5 - py) * 2 * angle}deg`);
    card.style.setProperty("--tilt-y", `${(px - 0.5) * 2 * angle}deg`);
    card.style.setProperty("--light-x", `${px * 100}%`);
    card.style.setProperty("--light-y", `${py * 100}%`);
  }

  document.addEventListener(
    "pointermove",
    (event) => {
      const target =
        motionEnabled() && event.target instanceof Element
          ? event.target.closest<HTMLElement>(CARDS)
          : null;

      if (target !== card) {
        clear();
        card = target;
        // medido antes de inclinar, senão o cartão persegue o mouse
        box = target?.getBoundingClientRect() ?? null;
        target?.classList.add("is-tilting");
      }

      if (!card) return;

      x = event.clientX;
      y = event.clientY;
      frame ||= requestAnimationFrame(paint);
    },
    { passive: true }
  );

  document.documentElement.addEventListener("pointerleave", clear);
  window.addEventListener("scroll", clear, { passive: true, capture: true });
}
