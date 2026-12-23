import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import {
  setlistsApi,
  showsApi,
  songsApi,
} from "../services/api";

import { normalizeSearch } from "../services/text";

import type {
  ApiSetlist,
  ApiSetlistItem,
  ApiShow,
  ApiSong,
} from "../services/api";

import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Clock3,
  Music2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

type Song = {
  id: number;
  title: string;
  artist: string;
  bpm: number;
  key: string;
  tuning: string;
  duration: string;
  status: string;
};

type SetlistEntry = Song & {
  itemId: number;
};

type Show = {
  id: number;
  name: string;
  venue: string;
  city: string;
  date: string;
  showTime: string;
  loadIn: string;
  soundcheck: string;
  duration: number;
  status: string;
  notes: string;
};

type SetlistsProps = {
  showId: number | null;
};

function convertSong(song: ApiSong): Song {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist ?? "",
    bpm: song.bpm ?? 0,
    key: song.key ?? "",
    tuning: song.tuning ?? "",
    duration:
      song.duration == null
        ? "0:00"
        : `${Math.floor(song.duration / 60)}:${String(
            song.duration % 60
          ).padStart(2, "0")}`,
    status: song.status,
  };
}

function convertSetlistEntry(
  item: ApiSetlistItem
): SetlistEntry {
  return {
    ...convertSong(item.song),
    itemId: item.id,
  };
}

function convertShow(show: ApiShow): Show {
  return {
    id: show.id,
    name: show.name,
    venue: show.venue,
    city: show.city ?? "",
    date: show.date.slice(0, 10),
    showTime: show.showTime ?? "",
    loadIn: show.loadIn ?? "",
    soundcheck: show.soundcheck ?? "",
    duration: show.duration ?? 60,
    status: show.status,
    notes: show.notes ?? "",
  };
}

/**
 * Regra única para localizar a setlist de um show.
 * `showId === null` significa a setlist geral da banda.
 * Havendo mais de uma, escolhe a de menor ID (a mais antiga).
 */
function findSetlistForShow(
  setlists: ApiSetlist[],
  showId: number | null
): ApiSetlist | null {
  const candidates = setlists.filter((item) =>
    showId === null
      ? item.showId === null
      : item.showId === showId
  );

  return (
    candidates.sort((a, b) => a.id - b.id)[0] ??
    null
  );
}

function durationToSeconds(
  duration: string
) {
  const parts =
    duration.split(":");

  if (parts.length !== 2) {
    return 0;
  }

  const minutes =
    Number(parts[0]);

  const seconds =
    Number(parts[1]);

  if (
    Number.isNaN(minutes) ||
    Number.isNaN(seconds)
  ) {
    return 0;
  }

  return (
    minutes * 60 +
    seconds
  );
}

function formatSeconds(
  totalSeconds: number
) {
  const safeSeconds =
    Math.max(
      0,
      Math.floor(totalSeconds)
    );

  const hours =
    Math.floor(
      safeSeconds / 3600
    );

  const minutes =
    Math.floor(
      (safeSeconds % 3600) /
        60
    );

  const seconds =
    safeSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(
      minutes
    ).padStart(
      2,
      "0"
    )}m ${String(
      seconds
    ).padStart(
      2,
      "0"
    )}s`;
  }

  return `${minutes}:${String(
    seconds
  ).padStart(
    2,
    "0"
  )}`;
}

// só entra o que foi preenchido, para não sobrar ponto solto
function songDetails(...details: string[]) {
  return details.filter(Boolean).join(" • ");
}

function formatShowDate(
  date: string
) {
  if (!date) {
    return "";
  }

  const [
    year,
    month,
    day,
  ] = date.split("-");

  return `${day}/${month}/${year}`;
}

function Setlists({
  showId,
}: SetlistsProps) {
  const [repertoire, setRepertoire] = useState<Song[]>([]);
  const [repertoireError, setRepertoireError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSongsFromApi() {
      try {
        const data = await songsApi.list();

        if (active) {
          setRepertoire(data.map(convertSong));
          setRepertoireError("");
        }
      } catch (error) {
        console.error("Erro ao carregar repertório:", error);

        if (active) {
          setRepertoireError(
            "Não foi possível carregar as músicas do servidor."
          );
        }
      }
    }

    void loadSongsFromApi();

    return () => {
      active = false;
    };
  }, []);

  const [shows, setShows] = useState<Show[]>([]);

  const [setlist, setSetlist] = useState<SetlistEntry[]>([]);
  const [setlistId, setSetlistId] = useState<number | null>(null);
  const [setlistLoading, setSetlistLoading] = useState(true);
  const [setlistError, setSetlistError] = useState("");
  const [showLimit, setShowLimit] = useState(60);
  const [adding, setAdding] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const addingRef = useRef(false);
  const movingRef = useRef(false);
    
    useEffect(() => {
      let active = true;

      async function loadSetlistFromApi() {
        setSetlistLoading(true);
        setSetlistError("");

        try {
          const [lists, showsData] = await Promise.all([
            setlistsApi.list(),
            showsApi.list(),
          ]);

          const selectedSetlist = findSetlistForShow(
            lists,
            showId
          );

          if (active) {
            setShows(showsData.map(convertShow));
            setShowLimit(showsData.find((show) => show.id === showId)?.duration ?? 60);
            setSetlistId(selectedSetlist?.id ?? null);
            setSetlist(
              selectedSetlist
                ? selectedSetlist.songs.map(
                    convertSetlistEntry
                  )
                : []
            );
          }
        } catch (error) {
          console.error("Erro ao carregar setlist:", error);

          if (active) {
            setSetlistError(
              "Não foi possível carregar a setlist do servidor."
            );
          }
        } finally {
          if (active) {
            setSetlistLoading(false);
          }
        }
      }

      void loadSetlistFromApi();

      return () => {
        active = false;
      };
    }, [showId]);

  const [search, setSearch] =
    useState("");

  const [
    extraMinutes,
    setExtraMinutes,
  ] = useState(5);

  const selectedShow =
    showId === null
      ? null
      : shows.find(
          (show) =>
            show.id === showId
        ) ?? null;

  const availableSongs =
    repertoire.filter(
      (song) => {
        const alreadyAdded =
          setlist.some(
            (item) =>
              item.id ===
              song.id
          );

        const term =
          normalizeSearch(search);

        const matchesSearch =
          normalizeSearch(song.title)
            .includes(term) ||
          normalizeSearch(song.artist)
            .includes(term);

        return (
          !alreadyAdded &&
          matchesSearch
        );
      }
    );

  const musicSeconds =
    setlist.reduce(
      (total, song) =>
        total +
        durationToSeconds(
          song.duration
        ),
      0
    );

  const extraSeconds =
    extraMinutes * 60;

  const totalSeconds =
    musicSeconds +
    extraSeconds;

  const limitSeconds =
    showLimit * 60;

  const difference =
    limitSeconds -
    totalSeconds;

  const isOverLimit =
    difference < 0;

  // onde cai o limite do show na régua; passando dele, a régua encolhe
  const limitShare = Math.min(
    100,
    (limitSeconds / Math.max(1, totalSeconds)) * 100
  );

  async function addSong(song: Song) {
    // Dois cliques seguidos numa setlist ainda não criada gerariam duas.
    if (addingRef.current) return;

    // O backend também recusa duplicata (409), mas evitamos a viagem.
    if (setlist.some((item) => item.id === song.id)) {
      alert("Esta música já está na setlist.");
      return;
    }

    addingRef.current = true;
    setAdding(true);

    try {
      let targetSetlistId = setlistId;

      // Cria a setlist do show (ou a geral) na primeira música.
      if (targetSetlistId === null) {
        const created = await setlistsApi.create({
          name: selectedShow
            ? `Setlist — ${selectedShow.name}`
            : "Setlist geral",
          showId,
        });

        targetSetlistId = created.id;
        setSetlistId(created.id);
      }

      const savedItem = await setlistsApi.addSong(
        targetSetlistId,
        song.id
      );

      setSetlist((current) => [
        ...current,
        {
          ...song,
          itemId: savedItem.id,
        },
      ]);
    } catch (error) {
      console.error("Erro ao adicionar música:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível adicionar a música."
      );
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  }


  async function removeSong(entry: SetlistEntry) {
    if (setlistId === null) {
      return;
    }

    const confirmed = window.confirm(
      "Deseja remover esta música da setlist? Ela continuará no Repertório."
    );

    if (!confirmed) return;

    try {
      await setlistsApi.removeSong(
        setlistId,
        entry.itemId
      );

      setSetlist((current) =>
        current.filter(
          (song) => song.itemId !== entry.itemId
        )
      );
    } catch (error) {
      console.error("Erro ao remover música:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível remover a música."
      );
    }
  }

  async function moveSong(from: number, to: number) {
    if (from === to || to < 0 || to >= setlist.length) return;

    // Outro clique antes da resposta partiria da ordem antiga.
    if (movingRef.current) return;
    movingRef.current = true;

    const updated = [...setlist];
    updated.splice(to, 0, ...updated.splice(from, 1));

    try {
      if (setlistId !== null) {
        await setlistsApi.reorder(
          setlistId,
          updated.map((entry) => entry.itemId)
        );
      }

      // Atualiza a interface após o banco confirmar.
      setSetlist(updated);
    } catch (error) {
      console.error("Erro ao reorganizar músicas:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Não foi possível reorganizar as músicas."
      );
    } finally {
      movingRef.current = false;
    }
  }

  async function clearSetlist() {
    if (setlist.length === 0) {
      return;
    }

    const confirmed = window.confirm(
      "Deseja remover todas as músicas desta setlist? As músicas continuarão no Repertório."
    );

    if (!confirmed) {
      return;
    }

    try {
      if (setlistId !== null) {
        // Sequencial de propósito: o backend reorganiza as posições
        // restantes a cada remoção.
        for (const entry of setlist) {
          await setlistsApi.removeSong(
            setlistId,
            entry.itemId
          );

          // Se uma remoção falhar no meio, a tela já reflete as anteriores.
          setSetlist((current) =>
            current.filter((song) => song.itemId !== entry.itemId)
          );
        }
      }

      setSetlist([]);

      alert("Setlist limpa com sucesso!");
    } catch (error) {
      console.error("Erro ao limpar setlist:", error);

      alert(
        "Não foi possível concluir a limpeza. Atualize a página para conferir o estado salvo no banco."
      );
    }
  }

  return (
    <div>

      {/* ERRO AO CARREGAR REPERTÓRIO */}
      {repertoireError && (
        <p
          role="alert"
          style={{
            color: "var(--red)",
            marginBottom: 16,
          }}
        >
          {repertoireError}
        </p>
      )}

{setlistLoading && (
  <p role="status">
    Carregando setlist do servidor...
  </p>
)}

{setlistError && (
  <p
    role="alert"
    style={{
      color: "var(--red)",
      marginBottom: 16,
    }}
  >
    {setlistError}
  </p>
)}

      {/* HEADER */}

      <header className="page-header">

        <div>


          <h1>
            {selectedShow
              ? selectedShow.name
              : "Setlist"}
          </h1>

          <p>
            {selectedShow
              ? `${selectedShow.venue} • ${selectedShow.city}`
              : "Monte a ordem do show usando seu repertório."}
          </p>

        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={
            clearSetlist
          }
        >
          <Trash2 size={14} />

          Limpar Setlist
        </button>

      </header>

      {/* INFORMAÇÕES DO SHOW */}

      {selectedShow && (

        <section className="setlist-show-context">

          <div>

            <CalendarDays
              size={16}
            />

            <span>
              Data
            </span>

            <strong>
              {formatShowDate(
                selectedShow.date
              )}
            </strong>

          </div>

          <div>

            <Clock3
              size={16}
            />

            <span>
              Show
            </span>

            <strong>
              {
                selectedShow.showTime
              }
            </strong>

          </div>

          <div>

            <Clock3
              size={16}
            />

            <span>
              Limite
            </span>

            <strong>
              {
                selectedShow.duration
              }{" "}
              min
            </strong>

          </div>

          <div className="setlist-context-name">

            <span>
              Local
            </span>

            <strong>
              {
                selectedShow.venue
              }
            </strong>

          </div>

        </section>

      )}

      {/* RESUMO */}

      <section className="setlist-summary">

        <div className="setlist-stat">

          <span>
            Músicas
          </span>

          <strong>
            {setlist.length}
          </strong>

        </div>

        <div className="setlist-stat">

          <span>
            Tempo de música
          </span>

          <strong>
            {formatSeconds(
              musicSeconds
            )}
          </strong>

        </div>

        <div className="setlist-stat">

          <span>
            Tempo extra
          </span>

          <strong>
            {extraMinutes} min
          </strong>

        </div>

        <div className="setlist-stat highlight">

          <span>
            Duração do show
          </span>

          <strong>
            {formatSeconds(
              totalSeconds
            )}
          </strong>

        </div>

      </section>

      {setlist.length > 0 && (
        <div className="set-timeline" aria-hidden="true">
          <div
            className="set-timeline-track"
            style={{ "--limit": `${limitShare}%` } as CSSProperties}
          >
            {setlist.map((song, index) => (
              <span
                key={song.itemId}
                style={{ flexGrow: Math.max(1, durationToSeconds(song.duration)) }}
              >
                <b>{index + 1}</b> <i>{song.title}</i>
              </span>
            ))}
            {extraSeconds > 0 && (
              <span className="set-timeline-extra" style={{ flexGrow: extraSeconds }}>
                <i>Falas</i>
              </span>
            )}
            {!isOverLimit && difference > 0 && (
              <span className="set-timeline-free" style={{ flexGrow: difference }} />
            )}
          </div>
        </div>
      )}

      {/* BUILDER */}

      <section className="setlist-builder">

        {/* REPERTÓRIO */}

        <div className="setlist-panel">

          <div className="setlist-panel-header">

            <div>


              <h2>
                Adicionar músicas
              </h2>

            </div>

            <span className="setlist-count">
              {
                availableSongs.length
              }
            </span>

          </div>

          <div className="setlist-search">

            <Search size={16} />

            <input
              type="text"
              aria-label="Buscar música"
              placeholder="Buscar música..."
              value={search}
              onChange={(
                event
              ) =>
                setSearch(
                  event.target.value
                )
              }
            />

          </div>

          <div className="available-songs">

            {availableSongs.map(
              (song) => (

                <div
                  className="available-song"
                  key={song.id}
                >

                  <div className="available-song-info">

                    <strong>
                      {song.title}
                    </strong>

                    <span>
                      {song.artist}
                    </span>

                    <small>
                      {songDetails(
                        song.bpm ? `${song.bpm} BPM` : "",
                        song.key,
                        song.duration === "0:00" ? "" : song.duration
                      )}
                    </small>

                  </div>

                  <button
                    type="button"
                    className="add-setlist-button"
                    title="Adicionar ao setlist"
                    aria-label={`Adicionar ${song.title} ao setlist`}
                    disabled={adding}
                    onClick={() =>
                      addSong(song)
                    }
                  >
                    <Plus
                      size={16}
                    />
                  </button>

                </div>

              )
            )}

            {availableSongs.length ===
              0 && (

              <div className="setlist-empty-small">

                <Music2
                  size={25}
                />

                <span>
                  Nenhuma música
                  disponível.
                </span>

              </div>

            )}

          </div>

        </div>

        {/* SETLIST */}

        <div className="setlist-panel main-setlist">

          <div className="setlist-panel-header">

            <div>


              <h2>
                {selectedShow
                  ? selectedShow.name
                  : "Setlist atual"}
              </h2>

            </div>

            <span className="setlist-count">
              {setlist.length}
            </span>

          </div>

          <div className="current-setlist">

            {setlist.map(
              (
                song,
                index
              ) => (

                <div
                  className={
                    "setlist-song" +
                    (dragged === index ? " is-dragged" : "") +
                    (dropAt === index && dragged !== null && dragged !== index
                      ? dragged > index
                        ? " drop-before"
                        : " drop-after"
                      : "")
                  }
                  key={song.itemId}
                  // com o mouse dá para arrastar; no teclado e no toque ficam as setas
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", song.title);
                    setDragged(index);
                  }}
                  onDragOver={(event) => {
                    if (dragged === null) return;
                    event.preventDefault();
                    setDropAt(index);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged !== null) void moveSong(dragged, index);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setDropAt(null);
                  }}
                >

                  <div className="setlist-position">

                    {String(
                      index + 1
                    ).padStart(
                      2,
                      "0"
                    )}

                  </div>

                  <div className="setlist-song-info">

                    <strong>
                      {song.title}
                    </strong>

                    <span>
                      {song.artist}
                    </span>

                    <small>
                      {songDetails(
                        song.key,
                        song.bpm ? `${song.bpm} BPM` : "",
                        song.tuning
                      )}
                    </small>

                  </div>

                  <div className="setlist-duration">
                    {song.duration}
                  </div>

                  <div className="setlist-actions">

                    <button
                      type="button"
                      title="Mover para cima"
                      aria-label={`Mover ${song.title} para cima`}
                      disabled={
                        index === 0
                      }
                      onClick={() =>
                        moveSong(index, index - 1)
                      }
                    >
                      <ArrowUp
                        size={14}
                      />
                    </button>

                    <button
                      type="button"
                      title="Mover para baixo"
                      aria-label={`Mover ${song.title} para baixo`}
                      disabled={
                        index ===
                        setlist.length -
                          1
                      }
                      onClick={() =>
                        moveSong(index, index + 1)
                      }
                    >
                      <ArrowDown
                        size={14}
                      />
                    </button>

                    <button
                      type="button"
                      className="remove"
                      title="Remover"
                      aria-label={`Remover ${song.title} do setlist`}
                      onClick={() =>
                        removeSong(
                          song
                        )
                      }
                    >
                      <Trash2
                        size={14}
                      />
                    </button>

                  </div>

                </div>

              )
            )}

            {setlist.length ===
              0 && (

              <div className="setlist-empty">

                <Music2
                  size={32}
                />

                <strong>
                  Seu setlist está
                  vazio
                </strong>

                <span>
                  Adicione músicas
                  usando o repertório.
                </span>

              </div>

            )}

          </div>

        </div>

        {/* TEMPO */}

        <aside className="setlist-panel time-panel">

          <div className="setlist-panel-header">

            <div>


              <h2>
                Show
              </h2>

            </div>

            <Clock3 size={18} />

          </div>

          <div className="time-form">

            <label htmlFor="setlist-show-limit">
              Limite do show
            </label>

            <div className="time-input">

              <input
                id="setlist-show-limit"
                type="number"
                min="1"
                // 0 é o campo vazio, enquanto o número é redigitado.
                value={
                  showLimit || ""
                }
                onChange={(
                  event
                ) =>
                  setShowLimit(
                    Math.max(
                      0,
                      Number(
                        event.target
                          .value
                      )
                    )
                  )
                }
              />

              <span>
                min
              </span>

            </div>

            <label htmlFor="setlist-extra-minutes">
              Falas / pausas /
              trocas
            </label>

            <div className="time-input">

              <input
                id="setlist-extra-minutes"
                type="number"
                min="0"
                value={
                  extraMinutes
                }
                onChange={(
                  event
                ) =>
                  setExtraMinutes(
                    Math.max(
                      0,
                      Number(
                        event.target
                          .value
                      )
                    )
                  )
                }
              />

              <span>
                min
              </span>

            </div>

          </div>

          <div className="time-breakdown">

            <div>

              <span>
                Músicas
              </span>

              <strong>
                {formatSeconds(
                  musicSeconds
                )}
              </strong>

            </div>

            <div>

              <span>
                Extras
              </span>

              <strong>
                {extraMinutes} min
              </strong>

            </div>

            <div className="time-total">

              <span>
                Total
              </span>

              <strong>
                {formatSeconds(
                  totalSeconds
                )}
              </strong>

            </div>

          </div>

          <div
            className={
              isOverLimit
                ? "time-status over"
                : "time-status good"
            }
          >

            {isOverLimit ? (
              <>

                <strong>
                  Limite ultrapassado
                </strong>

                <span>
                  +
                  {formatSeconds(
                    Math.abs(
                      difference
                    )
                  )}
                </span>

              </>
            ) : (
              <>

                <strong>
                  Dentro do limite
                </strong>

                <span>
                  {formatSeconds(
                    difference
                  )}{" "}
                  disponíveis
                </span>

              </>
            )}

          </div>

        </aside>

      </section>

    </div>
  );
}

export default Setlists;