import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import type { Engine, View } from "../effects/palco/engine";
import {
  setPreferences,
  useMotion,
  usePreferences,
} from "../services/preferences";

type SceneryProps = {
  view: View;
  className?: string;
};

const NARROW = "(max-width: 1100px)";

/** Cenário 3D. Para leitor de tela é enfeite: tudo que ele conta está em texto na página. */
function Scenery({ view, className = "" }: SceneryProps) {
  const motion = useMotion();
  const preferences = usePreferences();
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [paused, setPaused] = useState(false);
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);

  useEffect(() => {
    const query = window.matchMedia(NARROW);
    const update = () => setNarrow(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let created: Engine | null = null;
    let cancelled = false;

    import("../effects/palco/engine")
      .then(({ createEngine }) => {
        if (cancelled || !host.current) return;
        created = createEngine(host.current);
        setEngine(created);
      })
      .catch(() => {
        // sem o arquivo fica só o fundo liso, a página funciona igual
      });

    return () => {
      cancelled = true;
      created?.destroy();
      setEngine(null);
    };
  }, []);

  const { scene, lights, curtain, shift, lift, zoom } = view;
  // o aparelho pede menos movimento e a pessoa ainda não escolheu nada aqui
  const silenced = !motion && preferences.effects === "auto";
  const lit = lights?.map(Number).join("") ?? "";

  useEffect(() => {
    engine?.setRunning(motion && !paused);
  }, [engine, motion, paused]);

  useEffect(() => {
    engine?.show({
      scene,
      lights: lit ? [...lit].map((value) => value === "1") : undefined,
      curtain,
      shift,
      lift,
      zoom,
      top: narrow,
    });
  }, [engine, scene, lit, curtain, shift, lift, zoom, narrow]);

  // a cena apaga conforme a página desce, para o conteúdo ficar à frente
  useEffect(() => {
    let frame = 0;

    function dim() {
      frame = 0;
      const gone = Math.min(1, window.scrollY / (window.innerHeight * 0.55));
      host.current?.style.setProperty("--scene-light", String(1 - gone * 0.8));
    }

    function handleScroll() {
      frame ||= requestAnimationFrame(dim);
    }

    dim();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    engine?.refreshColors();
  }, [engine, preferences.contrast]);

  return (
    <div className={`scenery ${className}`}>
      <div ref={host} className="scenery-canvas" aria-hidden="true" />

      {engine && (motion || silenced) && (
        <button
          type="button"
          className={`scenery-toggle${silenced ? " scenery-start" : ""}`}
          aria-label={
            silenced
              ? undefined
              : paused
                ? "Retomar animação"
                : "Pausar animação"
          }
          onClick={() => {
            if (silenced) setPreferences({ effects: "on" });
            else setPaused(!paused);
          }}
        >
          {silenced || paused ? (
            <Play size={15} aria-hidden="true" />
          ) : (
            <Pause size={15} aria-hidden="true" />
          )}
          {silenced && "Ligar animações"}
        </button>
      )}
    </div>
  );
}

export default Scenery;
