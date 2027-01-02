import { API_URL } from "../config";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);

    this.name = "ApiError";
    this.status = status;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const hasBody = options.body !== undefined;
  const isFile = options.body instanceof Blob;

  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers: hasBody
        ? {
            "Content-Type": isFile
              ? "application/octet-stream"
              : "application/json",
          }
        : undefined,
      body: isFile
        ? (options.body as Blob)
        : hasBody
          ? JSON.stringify(options.body)
          : undefined,
      // A sessão vive em cookie HttpOnly: o navegador só o envia
      // quando pedimos credenciais explicitamente.
      credentials: "include",
      signal: options.signal,
    });
  } catch (error) {
    // Cancelamento é intencional: quem chamou decide o que fazer.
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    // Sem isso a tela mostraria "Failed to fetch" quando a API
    // está fora do ar ou a conexão caiu.
    throw new ApiError(
      0,
      "Não foi possível conectar ao servidor. Verifique sua conexão."
    );
  }

  if (!response.ok) {
    const payload = (await response
      .json()
      .catch(() => null)) as { error?: string } | null;

    // Sessão expirada em qualquer chamada: a aplicação volta
    // para a tela de login.
    if (response.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new Event("sm:unauthorized"));
    }

    throw new ApiError(
      response.status,
      typeof payload?.error === "string"
        ? payload.error
        : `Erro da API (HTTP ${response.status}).`
    );
  }

  // O DELETE de música responde 204, sem corpo.
  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch {
    // proxy ou página de erro respondendo 200 com HTML: sem isso a tela
    // mostraria "Unexpected token '<'"
    throw new ApiError(response.status, "Resposta inesperada do servidor.");
  }
}

/**
 * Cliente HTTP fino: um único lugar para URL base, headers e erros.
 * As páginas devem falar com `api.ts`, nunca com `fetch` diretamente.
 */
export const http = {
  get: <T>(path: string, signal?: AbortSignal) =>
    request<T>(path, { signal }),

  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body }),

  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body }),

  upload: <T>(path: string, file: Blob) =>
    request<T>(path, { method: "PUT", body: file }),

  delete: <T = void>(path: string, body?: unknown) =>
    request<T>(path, { method: "DELETE", body }),
};

export { API_URL };
