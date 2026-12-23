import { useCallback, useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

type Resource<T> = {
  data: T;
  setData: Dispatch<SetStateAction<T>>;
  loading: boolean;
  error: string;
  reload: () => void;
};

// load precisa ser fixo (fora do componente ou useCallback), senão entra em loop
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
