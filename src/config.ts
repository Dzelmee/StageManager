const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

/**
 * Base da API. Em produção a própria API entrega o SPA, então o padrão é
 * a mesma origem. `VITE_API_URL` aponta para outro host/porta.
 */
export const API_URL = (
  configuredApiUrl ||
  (import.meta.env.PROD ? "" : "http://localhost:3333")
).replace(/\/+$/, "");

