import { useAuth } from "./auth/AuthContext";
import Sidebar from "./components/Sidebar";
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

function App() {
  const { user, loading } = useAuth();

  const { page, showId: selectedShowId, navigate } = useHashRoute();

  if (loading) {
    return (
      <div className="auth-screen">
        <div className="auth-card auth-card-loading">
          <div className="logo-icon">S</div>
          <p>Carregando seu workspace...</p>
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
      <Sidebar
        page={page}
        setPage={navigate}
      />

      <main className="main-content">{renderPage()}</main>
    </div>
  );
}

export default App;
