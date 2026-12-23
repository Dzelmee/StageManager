const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();

// Em produção o site e a API ficam no mesmo endereço.
export const API_URL = (
  configuredApiUrl ||
  (import.meta.env.PROD ? "" : "http://localhost:3333")
).replace(/\/+$/, "");

