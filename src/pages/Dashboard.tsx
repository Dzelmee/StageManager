import { useEffect, type CSSProperties } from "react";
import { Check, MapPin } from "lucide-react";

import LoadStatus from "../components/LoadStatus";
import { setStage } from "../effects/view";
import {
  equipmentApi,
  membersApi,
  showsApi,
  songsApi,
  technicalFilesApi,
} from "../services/api";
import type {
  ApiEquipment,
  ApiMember,
  ApiShow,
  ApiSong,
  ApiTechnicalFile,
} from "../services/api";
import { daysUntil, formatSeconds, formatTotal, todayIso } from "../services/format";
import { useResource } from "../services/useResource";

const PREPARATION_ITEMS = 5;

type DashboardProps = {
  onNavigate: (page: string, showId?: number) => void;
};

type DashboardData = {
  songs: ApiSong[];
  shows: ApiShow[];
  members: ApiMember[];
  equipment: ApiEquipment[];
  files: ApiTechnicalFile[];
  nextShow: ApiShow | null;
  checkedCount: number;
};

const NO_DATA: DashboardData = {
  songs: [],
  shows: [],
  members: [],
  equipment: [],
  files: [],
  nextShow: null,
  checkedCount: 0,
};

function findNextShow(shows: ApiShow[]): ApiShow | null {
  const today = todayIso();

  return (
    shows
      .filter(
        (show) =>
          show.date.slice(0, 10) >= today &&
          show.status !== "Cancelado" &&
          show.status !== "Realizado"
      )
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.showTime ?? "").localeCompare(b.showTime ?? "")
      )[0] ?? null
  );
}

async function loadDashboard(signal: AbortSignal): Promise<DashboardData> {
  const [songs, shows, members, equipment, files] = await Promise.all([
    songsApi.list(signal),
    showsApi.list(signal),
    membersApi.list(signal),
    equipmentApi.list(signal),
    technicalFilesApi.list(signal),
  ]);

  const nextShow = findNextShow(shows);
  const checklist = nextShow
    ? await showsApi.checklist(nextShow.id, signal)
    : null;

  return {
    songs,
    shows,
    members,
    equipment,
    files,
    nextShow,
    checkedCount: checklist?.equipmentIds.length ?? 0,
  };
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

function totalDuration(songs: ApiSong[]) {
  return songs.reduce((total, song) => total + (song.duration ?? 0), 0);
}

function getSetlistSongs(show: ApiShow | null) {
  const [setlist] = [...(show?.setlists ?? [])].sort((a, b) => a.id - b.id);
  return setlist?.songs.map((item) => item.song) ?? [];
}

function getPreparation(
  { equipment, files, nextShow, checkedCount }: DashboardData,
  onNavigate: DashboardProps["onNavigate"]
) {
  if (!nextShow) return [];

  const setlistSongs = getSetlistSongs(nextShow);
  const hasRider = files.some(
    (file) =>
      file.category === "Rider Técnico" &&
      file.size !== null &&
      (file.showId === null || file.showId === nextShow.id)
  );
  const unavailable = equipment.filter(
    (item) => item.status !== "OK"
  ).length;
  const rehearsing = setlistSongs.filter(
    (song) => song.status !== "Pronta"
  ).length;

  return [
    {
      label: "Setlist",
      done: setlistSongs.length > 0,
      detail:
        setlistSongs.length > 0
          ? plural(setlistSongs.length, "música", "músicas")
          : "Nenhuma música ainda",
      open: () => onNavigate("setlists", nextShow.id),
    },
    {
      label: "Ensaio",
      done: setlistSongs.length > 0 && rehearsing === 0,
      detail:
        setlistSongs.length === 0
          ? "Monte a setlist primeiro"
          : rehearsing === 0
            ? "Todas as músicas prontas"
            : `${plural(rehearsing, "música", "músicas")} fora do status Pronta`,
      open: () => onNavigate("repertoire"),
    },
    {
      label: "Checklist técnico",
      done:
        equipment.length > 0 && checkedCount >= equipment.length,
      detail:
        equipment.length > 0
          ? `${checkedCount} de ${plural(equipment.length, "item conferido", "itens conferidos")}`
          : "Nenhum equipamento cadastrado",
      open: () => onNavigate("checklist", nextShow.id),
    },
    {
      label: "Equipamentos",
      done: equipment.length > 0 && unavailable === 0,
      detail:
        equipment.length === 0
          ? "Nenhum equipamento cadastrado"
          : unavailable === 0
            ? "Tudo em condições de uso"
            : `${plural(unavailable, "item", "itens")} em manutenção ou indisponível`,
      open: () => onNavigate("equipment"),
    },
    {
      label: "Rider técnico",
      done: hasRider,
      detail: hasRider ? "Arquivo disponível" : "Nenhum rider enviado",
      open: () => onNavigate("files"),
    },
  ];
}

function longDate(date: string) {
  return new Date(`${date.slice(0, 10)}T12:00`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function countdown(date: string) {
  const days = daysUntil(date);
  if (Number.isNaN(days)) return "";
  if (days <= 0) return "É hoje";
  return days === 1 ? "É amanhã" : `Faltam ${days} dias`;
}

function Dashboard({ onNavigate }: DashboardProps) {
  const { data, loading, error, reload } = useResource(
    loadDashboard,
    NO_DATA
  );

  const preparation = getPreparation(data, onNavigate);
  const lit = preparation.map((item) => Number(item.done)).join("");

  useEffect(() => {
    if (loading || error) return;
    setStage({
      lights: Array.from({ length: PREPARATION_ITEMS }, (_, i) => lit[i] === "1"),
      // sem show marcado, a cortina fica quase fechada
      curtain: lit ? 1 : 0.12,
    });
  }, [loading, error, lit]);

  useEffect(() => () => setStage(null), []);

  const header = (
    <header className="page-header hero">
      <div>
        <h1>Dashboard</h1>
        <p>Acompanhe shows, repertório e preparação da banda.</p>
      </div>

      <button
        type="button"
        className="primary-button"
        onClick={() => onNavigate("shows")}
      >
        Ver shows
      </button>
    </header>
  );

  // evita mostrar tudo zerado enquanto carrega
  if (loading || error) {
    return (
      <div className="dashboard">
        {header}
        <LoadStatus loading={loading} error={error} onRetry={reload} />
      </div>
    );
  }

  const { songs, shows, members, nextShow } = data;

  const doneCount = shows.filter(
    (show) => show.status === "Realizado"
  ).length;
  const activeMembers = members.filter(
    (member) => member.status === "Ativo"
  ).length;

  const setlistSongs = getSetlistSongs(nextShow);
  const setlistSeconds = totalDuration(setlistSongs);
  const longest = Math.max(0, ...setlistSongs.map((song) => song.duration ?? 0));
  const readyCount = preparation.filter((item) => item.done).length;

  return (
    <div className="dashboard">
      {nextShow ? (
        <>
          <header className="page-header hero">
            <div>
              <h1 className={nextShow.name.length > 24 ? "long-name" : undefined}>{nextShow.name}</h1>
              <p className="hero-when">
                {longDate(nextShow.date)}
                {nextShow.showTime && `, às ${nextShow.showTime}`}
              </p>
              <p className="hero-where">
                <MapPin size={16} aria-hidden="true" />
                {[nextShow.venue, nextShow.city].filter(Boolean).join(", ")}
                <span className={`show-badge ${nextShow.status.toLowerCase()}`}>
                  {nextShow.status}
                </span>
              </p>
            </div>

            <div className="show-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => onNavigate("setlists", nextShow.id)}
              >
                Abrir setlist
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => onNavigate("stage")}
              >
                Modo Palco
              </button>
              <span className="hero-countdown">{countdown(nextShow.date)}</span>
            </div>
          </header>

          <section className="preparation" aria-labelledby="preparo">
            <div className="preparation-title">
              <h2 id="preparo">O que falta para o show</h2>
              <p>
                {readyCount} de {preparation.length} refletores acesos. Cada
                item pronto acende um.
              </p>
            </div>

            <div className="lamps">
              {preparation.map((item) => (
                <button
                  type="button"
                  className={item.done ? "lamp lamp-on" : "lamp"}
                  key={item.label}
                  onClick={item.open}
                >
                  <span
                    className="lamp-bulb"
                    aria-label={item.done ? "Pronto" : "Pendente"}
                    role="img"
                  >
                    {item.done && <Check size={16} aria-hidden="true" />}
                  </span>
                  <strong>{item.label}</strong>
                  <small>{item.detail}</small>
                </button>
              ))}
            </div>
          </section>

          {setlistSongs.length > 0 && (
            <section className="programme" aria-labelledby="programa">
              <div className="programme-title">
                <h2 id="programa">Programa da noite</h2>
                <p>
                  {plural(setlistSongs.length, "música", "músicas")}
                  {setlistSeconds > 0 && `, ${formatTotal(setlistSeconds)}`}
                </p>
              </div>

              <ol className="programme-songs">
                {setlistSongs.map((song, index) => (
                  <li
                    key={`${song.id}-${index}`}
                    style={
                      {
                        "--share": (song.duration ?? 0) / Math.max(1, longest),
                      } as CSSProperties
                    }
                  >
                    <span className="programme-name">{song.title}</span>
                    <span className="programme-key">
                      {[song.key, song.bpm && `${song.bpm} BPM`]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                    <span className="programme-time">
                      {formatSeconds(song.duration ?? 0)}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      ) : (
        <header className="page-header hero">
          <div>
            <h1>Nenhum show marcado</h1>
            <p>
              Cadastre a próxima apresentação e a cortina abre: a preparação da
              banda aparece aqui.
            </p>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={() => onNavigate("shows")}
          >
            Cadastrar show
          </button>
        </header>
      )}

      <dl className="band-numbers">
        <div>
          <dt>Músicas no repertório</dt>
          <dd>{songs.length}</dd>
        </div>
        <div>
          <dt>Tempo total de repertório</dt>
          <dd>{formatTotal(totalDuration(songs))}</dd>
        </div>
        <div>
          <dt>Shows cadastrados</dt>
          <dd>
            {shows.length} <small>{plural(doneCount, "realizado", "realizados")}</small>
          </dd>
        </div>
        <div>
          <dt>Integrantes ativos</dt>
          <dd>{activeMembers}</dd>
        </div>
      </dl>
    </div>
  );
}

export default Dashboard;
