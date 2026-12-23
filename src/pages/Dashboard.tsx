import {
  CalendarDays,
  Clock3,
  MapPin,
  Music2,
  Users,
} from "lucide-react";

import LoadStatus from "../components/LoadStatus";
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
import { formatDate, formatTotal, todayIso } from "../services/format";
import { useResource } from "../services/useResource";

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
  /** Equipamentos já conferidos no checklist do próximo show. */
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

function Dashboard({ onNavigate }: DashboardProps) {
  const { data, loading, error, reload } = useResource(
    loadDashboard,
    NO_DATA
  );

  const header = (
    <header className="page-header">
      <div>
        <span className="eyebrow">VISÃO GERAL</span>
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

  // Sem os dados, os cartões mostrariam zeros que não são reais.
  if (loading || error) {
    return (
      <div className="dashboard">
        {header}
        <LoadStatus loading={loading} error={error} onRetry={reload} />
      </div>
    );
  }

  const { songs, shows, members, equipment, files, nextShow } = data;

  const doneCount = shows.filter(
    (show) => show.status === "Realizado"
  ).length;
  const activeMembers = members.filter(
    (member) => member.status === "Ativo"
  ).length;

  const [setlist] = [...(nextShow?.setlists ?? [])].sort(
    (a, b) => a.id - b.id
  );
  const setlistSongs = setlist?.songs.map((item) => item.song) ?? [];
  const setlistSeconds = totalDuration(setlistSongs);

  const hasRider = files.some(
    (file) =>
      file.category === "Rider Técnico" &&
      file.size !== null &&
      (file.showId === null || file.showId === nextShow?.id)
  );
  const unavailable = equipment.filter(
    (item) => item.status !== "OK"
  ).length;
  const rehearsing = setlistSongs.filter(
    (song) => song.status !== "Pronta"
  ).length;

  const preparation = nextShow
    ? [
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
            equipment.length > 0 && data.checkedCount >= equipment.length,
          detail:
            equipment.length > 0
              ? `${data.checkedCount} de ${plural(equipment.length, "item conferido", "itens conferidos")}`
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
      ]
    : [];

  return (
    <div className="dashboard">
      {header}

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon">
            <Music2 size={20} />
          </div>
          <span>Repertório</span>
          <strong>{songs.length}</strong>
          <small>
            {songs.length === 1 ? "música cadastrada" : "músicas cadastradas"}
          </small>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <CalendarDays size={20} />
          </div>
          <span>Shows</span>
          <strong>{shows.length}</strong>
          <small>{plural(doneCount, "realizado", "realizados")}</small>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <Clock3 size={20} />
          </div>
          <span>Repertório total</span>
          <strong>{formatTotal(totalDuration(songs))}</strong>
          <small>tempo disponível</small>
        </div>

        <div className="stat-card">
          <div className="stat-icon">
            <Users size={20} />
          </div>
          <span>Integrantes</span>
          <strong>{activeMembers}</strong>
          <small>{activeMembers === 1 ? "membro ativo" : "membros ativos"}</small>
        </div>
      </section>

      {nextShow ? (
        <section className="dashboard-content">
          <div className="panel next-show">
            <div className="panel-header">
              <div>
                <span className="eyebrow">PRÓXIMO SHOW</span>
                <h2>{nextShow.name}</h2>
                <div className="show-location">
                  <MapPin size={14} />
                  {[nextShow.venue, nextShow.city].filter(Boolean).join(" • ")}
                </div>
              </div>

              <span className={`show-badge ${nextShow.status.toLowerCase()}`}>
                {nextShow.status}
              </span>
            </div>

            <div className="show-details">
              <div>
                <span>DATA</span>
                <strong>{formatDate(nextShow.date)}</strong>
              </div>
              <div>
                <span>SHOW</span>
                <strong>{nextShow.showTime || "—"}</strong>
              </div>
              <div>
                <span>SETLIST</span>
                <strong>
                  {plural(setlistSongs.length, "música", "músicas")}
                </strong>
              </div>
              <div>
                <span>DURAÇÃO</span>
                <strong>
                  {setlistSeconds > 0 ? formatTotal(setlistSeconds) : "—"}
                </strong>
              </div>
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
            </div>
          </div>

          <div className="panel preparation">
            <span className="eyebrow">PREPARAÇÃO</span>
            <h2>Status do show</h2>

            <div className="checklist">
              {preparation.map((item) => (
                <button
                  type="button"
                  className="check-item"
                  key={item.label}
                  onClick={item.open}
                >
                  <span
                    className={`check ${item.done ? "success" : "warning"}`}
                    aria-label={item.done ? "Pronto" : "Pendente"}
                    role="img"
                  >
                    {item.done ? "✓" : "!"}
                  </span>
                  <span className="check-item-text">
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="panel dashboard-empty">
          <CalendarDays size={34} />
          <h2>Nenhum show marcado</h2>
          <p>
            Cadastre a próxima apresentação para acompanhar a preparação da
            banda por aqui.
          </p>
          <button
            type="button"
            className="primary-button"
            onClick={() => onNavigate("shows")}
          >
            Cadastrar show
          </button>
        </section>
      )}
    </div>
  );
}

export default Dashboard;
