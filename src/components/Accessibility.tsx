import { useId, useRef } from "react";
import { PersonStanding, X } from "lucide-react";

import {
  resetPreferences,
  setPreferences,
  useMotion,
  usePreferences,
  type Effects,
  type TextSize,
} from "../services/preferences";

const EFFECTS: { value: Effects; label: string }[] = [
  { value: "auto", label: "Seguir o aparelho" },
  { value: "on", label: "Ligados" },
  { value: "off", label: "Desligados" },
];

const SIZES: { value: TextSize; label: string }[] = [
  { value: 100, label: "Normal" },
  { value: 115, label: "Grande" },
  { value: 130, label: "Maior" },
];

function Accessibility({ className }: { className: string }) {
  const preferences = usePreferences();
  const motion = useMotion();
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();

  return (
    <>
      <button
        type="button"
        className={className}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <PersonStanding size={19} aria-hidden="true" />
        Acessibilidade
      </button>

      <dialog
        ref={dialog}
        className="a11y-dialog"
        aria-labelledby={`${id}-title`}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="a11y-content">
          <div className="a11y-header">
            <h2 id={`${id}-title`}>Acessibilidade</h2>

            <button
              type="button"
              className="close-button"
              aria-label="Fechar"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <fieldset>
            <legend>Animações e efeitos 3D</legend>

            <div className="a11y-options">
              {EFFECTS.map((option) => (
                <label key={option.value}>
                  <input
                    type="radio"
                    name={`${id}-effects`}
                    checked={preferences.effects === option.value}
                    onChange={() => setPreferences({ effects: option.value })}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>

            {preferences.effects === "auto" && !motion && (
              <p className="a11y-note">
                As animações estão desligadas neste aparelho, por isso o site
                fica parado. Escolha "Ligados" para ver os efeitos.
              </p>
            )}
          </fieldset>

          <fieldset>
            <legend>Tamanho do texto</legend>

            <div className="a11y-options">
              {SIZES.map((option) => (
                <label key={option.value}>
                  <input
                    type="radio"
                    name={`${id}-size`}
                    checked={preferences.textSize === option.value}
                    onChange={() => setPreferences({ textSize: option.value })}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Leitura</legend>

            <label className="a11y-check">
              <input
                type="checkbox"
                checked={preferences.contrast}
                onChange={(event) =>
                  setPreferences({ contrast: event.target.checked })
                }
              />
              <span>Alto contraste</span>
            </label>

            <label className="a11y-check">
              <input
                type="checkbox"
                checked={preferences.spacing}
                onChange={(event) =>
                  setPreferences({ spacing: event.target.checked })
                }
              />
              <span>Mais espaço entre letras e linhas</span>
            </label>
          </fieldset>

          <div className="a11y-footer">
            <p>As escolhas ficam salvas neste aparelho.</p>

            <button
              type="button"
              className="secondary-button"
              onClick={resetPreferences}
            >
              Restaurar padrão
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

export default Accessibility;
