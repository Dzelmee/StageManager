export function formatDate(date: string) {
  if (!date) {
    return "";
  }

  const [year, month, day] = date.slice(0, 10).split("-");

  // texto fora do padrão AAAA-MM-DD aparece como veio, em vez de "undefined/undefined"
  if (!year || !month || !day) {
    return date;
  }

  return `${day}/${month}/${year}`;
}

/** Dia, mês curto e dia da semana, para o canhoto do ingresso. */
export function dateParts(date: string) {
  const day = new Date(`${date.slice(0, 10)}T12:00`);
  const valid = !Number.isNaN(day.getTime());
  // data quebrada vira vazio, em vez de "Invalid Date" no ingresso
  const part = (options: Intl.DateTimeFormatOptions) =>
    valid ? day.toLocaleDateString("pt-BR", options).replace(".", "") : "";

  return {
    day: part({ day: "2-digit" }),
    month: part({ month: "short" }),
    weekday: part({ weekday: "short" }),
    year: part({ year: "numeric" }),
  };
}

export function daysUntil(date: string) {
  const from = Date.parse(`${todayIso()}T12:00:00Z`);
  const to = Date.parse(`${date.slice(0, 10)}T12:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

// toISOString usaria UTC e viraria o dia antes da hora
export function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${now.getFullYear()}-${month}-${day}`;
}

// 3:42 ou 1:02:05
export function formatSeconds(totalSeconds: number) {
  // NaN ou Infinity viravam "NaN:NaN" na tela
  const safe = Number.isFinite(totalSeconds)
    ? Math.max(0, Math.floor(totalSeconds))
    : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = String(safe % 60).padStart(2, "0");

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

// 4h 03m ou 12 min
export function formatTotal(totalSeconds: number) {
  const totalMinutes = Number.isFinite(totalSeconds)
    ? Math.max(0, Math.round(totalSeconds / 60))
    : 0;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return hours > 0
    ? `${hours}h ${String(minutes).padStart(2, "0")}m`
    : `${minutes} min`;
}

export function formatBytes(bytes: number) {
  // NaN ou Infinity viravam "NaN MB" na lista de arquivos
  if (!Number.isFinite(bytes)) {
    return "0 KB";
  }

  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
