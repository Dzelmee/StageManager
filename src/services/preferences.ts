import { useSyncExternalStore } from "react";

export type Effects = "auto" | "on" | "off";
export type TextSize = 100 | 115 | 130;

export type Preferences = {
  effects: Effects;
  contrast: boolean;
  textSize: TextSize;
  spacing: boolean;
};

const KEY = "stagemanager:acessibilidade";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const moreContrast = window.matchMedia("(prefers-contrast: more)");

function defaults(): Preferences {
  return {
    effects: "auto",
    contrast: moreContrast.matches,
    textSize: 100,
    spacing: false,
  };
}

function read(): Preferences {
  const base = defaults();

  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};

    return {
      effects: ["auto", "on", "off"].includes(saved.effects)
        ? saved.effects
        : base.effects,
      contrast:
        typeof saved.contrast === "boolean" ? saved.contrast : base.contrast,
      textSize: [100, 115, 130].includes(saved.textSize)
        ? saved.textSize
        : base.textSize,
      spacing: saved.spacing === true,
    };
  } catch {
    return base;
  }
}

let current = read();
const listeners = new Set<() => void>();

export function motionEnabled() {
  return (
    current.effects === "on" ||
    (current.effects === "auto" && !reducedMotion.matches)
  );
}

function apply() {
  const root = document.documentElement;

  root.dataset.motion = motionEnabled() ? "on" : "off";
  root.dataset.contrast = current.contrast ? "high" : "normal";
  root.dataset.spacing = current.spacing ? "wide" : "normal";
  root.style.fontSize = current.textSize === 100 ? "" : `${current.textSize}%`;

  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function startPreferences() {
  apply();
  reducedMotion.addEventListener("change", apply);
}

export function setPreferences(change: Partial<Preferences>) {
  current = { ...current, ...change };

  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // sem espaço ou navegação privada: vale só até recarregar
  }

  apply();
}

export function resetPreferences() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // idem
  }

  current = defaults();
  apply();
}

export function usePreferences() {
  return useSyncExternalStore(subscribe, () => current);
}

export function useMotion() {
  return useSyncExternalStore(subscribe, motionEnabled);
}
