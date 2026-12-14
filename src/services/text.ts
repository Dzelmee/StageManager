// Busca sem diferenciar maiúsculas nem acentos ("coracao" acha "Coração").
export function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}
