import { useCallback, useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

type Resource<T> = {
  data: T;
  setData: Dispatch<SetStateAction<T>>;
  loading: boolean;
  error: string;
  reload: () => void;
};

/**
 * Carrega dados da API ao abrir a tela, com erro e nova tentativa.
 * `load` e `initial` precisam ser estáveis (definidos fora do componente
 * ou memoizados), senão a busca se repete a cada renderização.
 */
export function useResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  initial: T
): Resource<T> {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    load(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorMessage(reason));
        setLoading(false);
      });

    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError("");
    setAttempt((current) => current + 1);
  }, []);

  return { data, setData, loading, error, reload };
}

export function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Não foi possível concluir a operação.";
}
