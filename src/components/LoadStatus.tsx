type LoadStatusProps = {
  loading: boolean;
  error: string;
  onRetry: () => void;
};

function LoadStatus({ loading, error, onRetry }: LoadStatusProps) {
  if (loading) {
    return (
      <p className="load-status" role="status">
        Carregando...
      </p>
    );
  }

  if (error) {
    return (
      <div className="load-status load-status-error" role="alert">
        <span>{error}</span>
        <button
          type="button"
          className="secondary-button"
          onClick={onRetry}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return null;
}

export default LoadStatus;
