import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Expand,
  MapPin,
  Music2,
  RotateCcw,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import LoadStatus from "../components/LoadStatus";
import { showsApi } from "../services/api";
import type { ApiShow, ApiSong } from "../services/api";
import { formatDate, formatSeconds, todayIso } from "../services/format";
import {
  cacheShows,
  getCachedShows,
  getStagePosition,
  saveStagePosition,
} from "../services/storage";
import { useResource } from "../services/useResource";

type StageData = {
  shows: ApiShow[];
  /** Veio da cópia do navegador porque o servidor não respondeu. */
  offline: boolean;
};

const NO_DATA: StageData = { shows: [], offline: false };

/** Mesma regra da tela Setlists: vale a setlist mais antiga do show. */
function setlistSongs(show: ApiShow): ApiSong[] {
  const [setlist] = [...(show.setlists ?? [])].sort((a, b) => a.id - b.id);

  return setlist?.songs.map((item) => item.song) ?? [];
}

/** Próximos shows primeiro; os que já passaram vão para o fim. */
function sortForStage(shows: ApiShow[]): ApiShow[] {
  const today = todayIso();
  const isPast = (show: ApiShow) => show.date.slice(0, 10) < today;

  return [
    ...shows.filter((show) => !isPast(show)),
    ...shows.filter(isPast).reverse(),
  ];
}

function StageMode() {
  const bandId = useAuth().user?.bandId ?? 0;

  const load = useCallback(
    async (signal: AbortSignal): Promise<StageData> => {
      try {
        const shows = await showsApi.list(signal);
        cacheShows(bandId, shows);
        return { shows: sortForStage(shows), offline: false };
      } catch (error) {
        const cached = getCachedShows(bandId);

        if (signal.aborted || !cached) {
          throw error;
        }

        return { shows: sortForStage(cached), offline: true };
      }
    },
    [bandId]
  );

  const {
    data: { shows, offline },
    loading,
    error,
    reload,
  } = useResource(load, NO_DATA);

  const [
    selectedShowId,
    setSelectedShowId,
  ] = useState<number | null>(
    null
  );

  const [songs, setSongs] =
    useState<ApiSong[]>([]);

  const [
    currentIndex,
    setCurrentIndex,
  ] = useState(0);

  const selectedShow =
    shows.find(
      (show) =>
        show.id ===
        selectedShowId
    ) ?? null;

  function selectShow(show: ApiShow) {
    const loadedSongs = setlistSongs(show);
    const position = getStagePosition(show.id);

    setSongs(loadedSongs);
    setCurrentIndex(
      position >= 0 && position < loadedSongs.length ? position : 0
    );
    setSelectedShowId(show.id);
  }

  function backToShows() {
    setSelectedShowId(null);
    setSongs([]);
    setCurrentIndex(0);
  }

  /*
    Salva a posição atual.
  */

  useEffect(() => {
    if (
      selectedShowId === null ||
      songs.length === 0
    ) {
      return;
    }

    saveStagePosition(
      selectedShowId,
      currentIndex
    );
  }, [
    currentIndex,
    selectedShowId,
    songs.length,
  ]);

  const currentSong =
    songs[currentIndex] ??
    null;

  const nextSong =
    songs[currentIndex + 1] ??
    null;

  const previousSong =
    songs[currentIndex - 1] ??
    null;

  const remainingSeconds =
    useMemo(() => {
      if (
        songs.length === 0
      ) {
        return 0;
      }

      return songs
        .slice(currentIndex)
        .reduce(
          (total, song) =>
            total +
            (song.duration ?? 0),
          0
        );
    }, [
      songs,
      currentIndex,
    ]);

  const completedPercent =
    songs.length > 0
      ? ((currentIndex + 1) /
          songs.length) *
        100
      : 0;

  function next() {
    setCurrentIndex((current) => Math.min(current + 1, songs.length - 1));
  }

  function previous() {
    setCurrentIndex(
      (current) =>
        Math.max(
          current - 1,
          0
        )
    );
  }

  function restart() {
    setCurrentIndex(0);
  }

  async function enterFullscreen() {
    try {
      if (
        !document.fullscreenElement
      ) {
        await document.documentElement
          .requestFullscreen();
      } else {
        await document
          .exitFullscreen();
      }
    } catch {
      // Alguns navegadores podem
      // bloquear tela cheia.
    }
  }

  /*
    Atalhos de teclado.
  */

  useEffect(() => {
    function handleKeyDown(
      event: KeyboardEvent
    ) {
      if (
        selectedShowId === null ||
        songs.length === 0
      ) {
        return;
      }

      // Não intercepta setas usadas em campos editáveis.
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [contenteditable='true']"))
      ) {
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        setCurrentIndex((current) => Math.min(current + 1, songs.length - 1));
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setCurrentIndex((current) => Math.max(current - 1, 0));
      }
    }

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
    };
  }, [
    selectedShowId,
    songs.length,
  ]);

  /*
    Tela inicial:
    escolha do show.
  */

  if (
    selectedShowId === null
  ) {
    return (
      <div>

        <header className="page-header">

          <div>

            <span className="eyebrow">
              LIVE PERFORMANCE
            </span>

            <h1>
              Modo Palco
            </h1>

            <p>
              Escolha um show para
              abrir o setlist em modo
              de apresentação.
            </p>

          </div>

        </header>

        <LoadStatus loading={loading} error={error} onRetry={reload} />

        {offline && (
          <p className="load-status" role="status">
            Sem conexão com o servidor. Mostrando a última cópia salva neste
            navegador.
          </p>
        )}

        <section className="stage-show-selector">

          {shows.map(
            (show) => {

              const showSongs =
                setlistSongs(show);

              return (
                <button
                  type="button"
                  key={show.id}
                  className="stage-show-card"
                  onClick={() => selectShow(show)}
                >

                  <div className="stage-show-card-top">

                    <span>
                      {show.status}
                    </span>

                    <strong>
                      {
                        showSongs.length
                      }{" "}
                      músicas
                    </strong>

                  </div>

                  <h2>
                    {show.name}
                  </h2>

                  <div className="stage-show-location">

                    <MapPin
                      size={14}
                    />

                    {show.venue}

                    <span>•</span>

                    {show.city}

                  </div>

                  <div className="stage-show-details">

                    <div>

                      <CalendarDays
                        size={14}
                      />

                      <span>
                        {formatDate(
                          show.date
                        )}
                      </span>

                    </div>

                    <div>

                      <Clock3
                        size={14}
                      />

                      <span>
                        {
                          show.showTime
                        }
                      </span>

                    </div>

                  </div>

                  <div className="stage-open">

                    Abrir Modo Palco

                    <ArrowRight
                      size={15}
                    />

                  </div>

                </button>
              );
            }
          )}

          {!loading && !error && shows.length === 0 && (

            <div className="stage-no-shows">

              <Music2
                size={35}
              />

              <strong>
                Nenhum show
                cadastrado
              </strong>

              <span>
                Cadastre um show e
                monte seu setlist
                primeiro.
              </span>

            </div>

          )}

        </section>

      </div>
    );
  }

  /*
    Existe show, mas ele ainda
    não possui setlist.
  */

  if (
    selectedShow &&
    songs.length === 0
  ) {
    return (
      <div className="stage-empty-screen">

        <button
          type="button"
          className="stage-back-button"
          onClick={backToShows}
        >
          <ArrowLeft
            size={16}
          />

          Shows
        </button>

        <Music2
          size={42}
        />

        <span className="eyebrow">
          MODO PALCO
        </span>

        <h1>
          {selectedShow.name}
        </h1>

        <p>
          Este show ainda não
          possui músicas no
          setlist.
        </p>

      </div>
    );
  }

  if (
    !selectedShow ||
    !currentSong
  ) {
    return null;
  }

  return (
    <div className="stage-mode">

      {/* TOPO */}

      <header className="stage-topbar">

        <button
          type="button"
          className="stage-back-button"
          onClick={backToShows}
        >
          <ArrowLeft
            size={16}
          />

          Shows
        </button>

        <div className="stage-show-title">

          <span>
            MODO PALCO
          </span>

          <strong>
            {selectedShow.name}
          </strong>

        </div>

        <div className="stage-top-actions">

          <button
            type="button"
            title="Reiniciar setlist"
            aria-label="Reiniciar setlist"
            onClick={
              restart
            }
          >
            <RotateCcw
              size={17}
            />
          </button>

          <button
            type="button"
            title="Tela cheia"
            aria-label="Alternar tela cheia"
            onClick={
              enterFullscreen
            }
          >
            <Expand
              size={17}
            />
          </button>

        </div>

      </header>

      {/* PROGRESSO */}

      <div
        className="stage-progress"
        role="progressbar"
        aria-label="Progresso do setlist"
        aria-valuemin={1}
        aria-valuemax={songs.length}
        aria-valuenow={currentIndex + 1}
        aria-valuetext={`Música ${currentIndex + 1} de ${songs.length}`}
      >

        <div
          className="stage-progress-bar"
          style={{
            width:
              `${completedPercent}%`,
          }}
        />

      </div>

      {/* CONTEÚDO */}

      <main className="stage-current">

        <div className="stage-position">

          <span>
            MÚSICA
          </span>

          <strong>
            {String(
              currentIndex + 1
            ).padStart(
              2,
              "0"
            )}

            <small>
              /
              {String(
                songs.length
              ).padStart(
                2,
                "0"
              )}
            </small>

          </strong>

        </div>

        <div className="stage-song-main">

          <span className="stage-artist">
            {currentSong.artist}
          </span>

          <h1>
            {currentSong.title}
          </h1>

          <div className="stage-song-data">

            <div>

              <span>
                TOM
              </span>

              <strong>
                {currentSong.key ||
                  "—"}
              </strong>

            </div>

            <div>

              <span>
                BPM
              </span>

              <strong>
                {currentSong.bpm ||
                  "—"}
              </strong>

            </div>

            <div>

              <span>
                AFINAÇÃO
              </span>

              <strong>
                {currentSong.tuning ||
                  "—"}
              </strong>

            </div>

            <div>

              <span>
                DURAÇÃO
              </span>

              <strong>
                {currentSong.duration
                  ? formatSeconds(currentSong.duration)
                  : "—"}
              </strong>

            </div>

          </div>

        </div>

        {/* PRÓXIMA */}

        <div className="stage-next">

          <span>
            PRÓXIMA
          </span>

          {nextSong ? (
            <>

              <strong>
                {nextSong.title}
              </strong>

              <small>
                {[
                  nextSong.key,
                  // Música sem BPM chega como 0.
                  nextSong.bpm ? `${nextSong.bpm} BPM` : "",
                  nextSong.tuning,
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </small>

            </>
          ) : (
            <strong>
              Fim do set
            </strong>
          )}

        </div>

      </main>

      {/* INFORMAÇÕES INFERIORES */}

      <section className="stage-footer-info">

        <div>

          <span>
            RESTANTE
          </span>

          <strong>
            {formatSeconds(
              remainingSeconds
            )}
          </strong>

        </div>

        <div>

          <span>
            LOCAL
          </span>

          <strong>
            {selectedShow.venue}
          </strong>

        </div>

        <div>

          <span>
            HORÁRIO
          </span>

          <strong>
            {
              selectedShow.showTime
            }
          </strong>

        </div>

      </section>

      {/* CONTROLES */}

      <footer className="stage-controls">

        <button
          type="button"
          onClick={
            previous
          }
          disabled={
            !previousSong
          }
        >

          <ChevronLeft
            size={22}
          />

          <span>
            ANTERIOR
          </span>

        </button>

        <div className="stage-keyboard-hint">
          ← / → teclado
        </div>

        <button
          type="button"
          className="stage-next-button"
          onClick={
            next
          }
          disabled={
            !nextSong
          }
        >

          <span>
            PRÓXIMA
          </span>

          <ChevronRight
            size={22}
          />

        </button>

      </footer>

    </div>
  );
}

export default StageMode;