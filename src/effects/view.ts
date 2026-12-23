import { useSyncExternalStore } from "react";

export type Stage = { lights: boolean[]; curtain: number };

const REST: Stage = { lights: [], curtain: 0.12 };

let stage = REST;
const listeners = new Set<() => void>();

/** O Dashboard conta aqui o que está pronto; o cenário lá no fundo acende. */
export function setStage(next: Stage | null) {
  stage = next ?? REST;
  listeners.forEach((listener) => listener());
}

export function useStage() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => stage
  );
}
