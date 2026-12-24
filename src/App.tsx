import { useEffect, useRef } from "react";

import { useAuth } from "./auth/AuthContext";
import { CurtainMark } from "./components/Logo";
import Scenery from "./components/Scenery";
import Sidebar from "./components/Sidebar";
import type { View } from "./effects/palco/engine";
import { useStage } from "./effects/view";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Equipment from "./pages/Equipment";
import Members from "./pages/Members";
import Profile from "./pages/Profile";
import Repertoire from "./pages/Repertoire";
import Setlists from "./pages/Setlists";
import ShowChecklist from "./pages/ShowChecklist";
import Shows from "./pages/Shows";
import StageMode from "./pages/StageMode";
import TechnicalFiles from "./pages/TechnicalFiles";
import { useHashRoute } from "./services/navigation";

const TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  repertoire: "Repertório",
  shows: "Shows",
  setlists: "Setlists",
  checklist: "Checklist do show",
  members: "Integrantes",
  equipment: "Equipamentos",
  files: "Arquivos técnicos",
  profile: "Perfil",
  stage: "Modo Palco",
};

// cada tela tem o seu objeto; com a música aberta no Modo Palco ele some (ver cards.css)
const VIEWS: Record<string, View> = {
  dashboard: { scene: "palco", shift: 0.36, lift: 0.3, zoom: 0.92 },
  shows: { scene: "globo", shift: 0.46, lift: 0.36, zoom: 0.74 },
  setlists: { scene: "piano", shift: 0.44, lift: 0.4, zoom: 0.86 },
  repertoire: { scene: "vinil", shift: 0.44, lift: 0.42, zoom: 0.86 },
  members: { scene: "microfones", shift: 0.46, lift: 0.4, zoom: 0.72 },
  equipment: { scene: "guitarra", shift: 0.44, lift: 0.38, zoom: 0.64 },
  files: { scene: "cabos", shift: 0.46, lift: 0.4, zoom: 0.7 },
  checklist: { scene: "cabos", shift: 0.46, lift: 0.4, zoom: 0.7 },
  profile: { scene: "microfones", shift: 0.46, lift: 0.4, zoom: 0.72 },
  stage: { scene: "palco", shift: 0.36, lift: 0.3, zoom: 0.92 },
};

function App() {
  const { user, loading } = useAuth();

  const { page, showId: selectedShowId, navigate } = useHashRoute();

  const main = useRef<HTMLElement>(null);
  const lastPage = useRef(page);
  const stage = useStage();
  const view = VIEWS[page];
  const title = TITLES[page] ?? TITLES.dashboard;
  const signedIn = user !== null;

  useEffect(() => {
    document.title = signedIn ? `${title} | StageManager` : "StageManager";
  }, [title, signedIn]);

  // sem recarregar a página, o leitor de tela não percebe que a tela mudou
  useEffect(() => {
    if (lastPage.current === page) return;
    lastPage.current = page;
    main.current?.focus({ preventScroll: true });
  }, [page]);

  if (loading) {
    return (
      <div className="auth-screen">
        <div className="auth-card auth-card-loading">
          <CurtainMark size={48} />
          <p role="status">Carregando os dados da banda...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Auth />;
  }

  function renderPage() {
    switch (page) {
      case "dashboard":
        return <Dashboard onNavigate={navigate} />;

      case "repertoire":
        return <Repertoire />;

      case "shows":
        return (
          <Shows
            onOpenSetlist={(id) => navigate("setlists", id)}
            onOpenChecklist={(id) => navigate("checklist", id)}
          />
        );

      case "setlists":
        // A key recria a tela ao trocar de setlist, sem herdar as músicas da anterior.
        return (
          <Setlists
            key={selectedShowId ?? "geral"}
            showId={selectedShowId}
          />
        );

      case "checklist":
        if (selectedShowId === null) {
          return <Dashboard onNavigate={navigate} />;
        }

        return (
          <ShowChecklist
            showId={selectedShowId}
            onBack={() => navigate("shows")}
          />
        );

      case "members":
        return <Members />;

      case "equipment":
        return <Equipment />;

      case "files":
        return <TechnicalFiles />;

      case "profile":
        return <Profile />;

      case "stage":
        return <StageMode />;

      default:
        return <Dashboard onNavigate={navigate} />;
    }
  }

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#conteudo"
        onClick={(event) => {
          // o hash é a rota, não pode mudar aqui
          event.preventDefault();
          main.current?.focus();
        }}
      >
        Pular para o conteúdo
      </a>

      <Sidebar
        page={page}
        setPage={navigate}
      />

      <main
        ref={main}
        id="conteudo"
        className="main-content"
        tabIndex={-1}
        aria-label={title}
      >
        {view && (
          <Scenery
            className={`scenery-page scenery-${view.scene}`}
            view={page === "dashboard" ? { ...view, ...stage } : view}
          />
        )}

        <div key={page} className={page === "stage" ? "page-stage" : "page-enter"}>
          {renderPage()}
        </div>
      </main>
    </div>
  );
}

export default App;
