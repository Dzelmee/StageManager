const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

// quando a janela monta, o autoFocus já mudou o foco; por isso guarda antes
let lastOutside: HTMLElement | null = null;

function remember(target: Element | null) {
  if (target instanceof HTMLElement && !target.closest('[aria-modal="true"]')) {
    lastOutside = target;
  }
}

document.addEventListener("focusin", (event) =>
  remember(event.target as Element)
);

// no Safari o clique não dá foco ao botão
document.addEventListener(
  "click",
  (event) => remember((event.target as Element).closest("button, a[href]")),
  true
);

/** Usar como `ref` na janela: prende o Tab dentro dela e devolve o foco ao fechar. */
export function trapFocus(dialog: HTMLElement | null) {
  if (!dialog) return;

  const opener = lastOutside;

  function items() {
    return [...dialog!.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (item) => item.getClientRects().length > 0
    );
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key !== "Tab") return;

    const list = items();
    const first = list[0];
    const last = list[list.length - 1];

    if (!first) {
      event.preventDefault();
      return;
    }

    const active = document.activeElement;
    const outside = !dialog!.contains(active);

    if (event.shiftKey && (active === first || outside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || outside)) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!dialog.contains(document.activeElement)) {
    items()[0]?.focus();
  }

  document.addEventListener("keydown", handleKeyDown);
  document.body.classList.add("dialog-open");

  return () => {
    document.removeEventListener("keydown", handleKeyDown);
    document.body.classList.remove("dialog-open");

    if (opener?.isConnected) {
      opener.focus();
    } else {
      document.querySelector<HTMLElement>("main")?.focus();
    }
  };
}
