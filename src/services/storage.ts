import type { ApiShow } from "./api";

/*
  O banco é a fonte dos dados. O navegador guarda só o que o Modo Palco
  precisa: a última cópia dos shows, para a setlist abrir mesmo se a
  internet do local cair, e a música em que a banda parou.
*/

const SHOWS_PREFIX = "stagemanager-stage-shows-";
const POSITION_PREFIX = "stagemanager-stage-position-";

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Armazenamento cheio ou bloqueado: o app segue sem a cópia local.
    console.error(`Erro ao salvar "${key}" no storage:`, error);
  }
}

// A chave leva o ID da banda para uma conta nunca ver a cópia de outra.
export function getCachedShows(bandId: number): ApiShow[] | null {
  const saved = read(`${SHOWS_PREFIX}${bandId}`);
  return Array.isArray(saved) ? (saved as ApiShow[]) : null;
}

export function cacheShows(bandId: number, shows: ApiShow[]) {
  write(`${SHOWS_PREFIX}${bandId}`, shows);
}

/** Ao sair, nada da banda fica num computador compartilhado. */
export function clearStageCache() {
  try {
    Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith(SHOWS_PREFIX) || key.startsWith(POSITION_PREFIX)
      )
      .forEach((key) => localStorage.removeItem(key));
  } catch (error) {
    console.error("Erro ao limpar o storage:", error);
  }
}

export function getStagePosition(showId: number): number {
  const saved = read(`${POSITION_PREFIX}${showId}`);
  return typeof saved === "number" && Number.isInteger(saved) ? saved : 0;
}

export function saveStagePosition(showId: number, position: number) {
  write(`${POSITION_PREFIX}${showId}`, position);
}
