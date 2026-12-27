import { useRef, useState, useSyncExternalStore } from "react";
import {
  CalendarDays,
  FileText,
  Guitar,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Menu,
  Music2,
  Radio,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import Accessibility from "./Accessibility";
import Logo from "./Logo";

type SidebarProps = {
  page: string;
  setPage: (page: string) => void;
};

const ITEMS = [
  { page: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { page: "shows", label: "Shows", Icon: CalendarDays },
  { page: "setlists", label: "Setlists", Icon: ListMusic },
  { page: "repertoire", label: "Repertório", Icon: Music2 },
  { page: "members", label: "Integrantes", Icon: Users },
  { page: "equipment", label: "Equipamentos", Icon: Guitar },
  { page: "files", label: "Arquivos", Icon: FileText },
];

// no celular só estas ficam na barra; o resto abre em "Mais"
const IN_BAR = 4;

const phone = window.matchMedia("(max-width: 720px)");

function watchPhone(notify: () => void) {
  phone.addEventListener("change", notify);
  return () => phone.removeEventListener("change", notify);
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function MenuItems({ items, page, setPage }: SidebarProps & { items: typeof ITEMS }) {
  return items.map(({ page: target, label, Icon }) => (
    <button
      key={target}
      type="button"
      className={page === target ? "menu-item active" : "menu-item"}
      onClick={() => setPage(target)}
      aria-current={page === target ? "page" : undefined}
    >
      <Icon size={19} aria-hidden="true" />
      {label}
    </button>
  ));
}

function StageButton({ page, setPage }: SidebarProps) {
  return (
    <button
      type="button"
      className="stage-mode-button"
      onClick={() => setPage("stage")}
      aria-current={page === "stage" ? "page" : undefined}
    >
      <Radio size={18} aria-hidden="true" />
      Modo Palco
    </button>
  );
}

function UserCard({ page, setPage }: SidebarProps) {
  const { user, logout } = useAuth();
  // guarda a URL que falhou, assim uma foto nova volta a ser tentada
  const [brokenAvatar, setBrokenAvatar] = useState("");
  if (!user) return null;

  return (
    <div className="sidebar-user">
      <button
        type="button"
        className={`sidebar-user-main${page === "profile" ? " active" : ""}`}
        onClick={() => setPage("profile")}
        aria-current={page === "profile" ? "page" : undefined}
        title="Abrir perfil"
      >
        <span className="sidebar-avatar">
          {user.avatarUrl && user.avatarUrl !== brokenAvatar ? (
            <img
              src={user.avatarUrl}
              alt=""
              onError={() => setBrokenAvatar(user.avatarUrl ?? "")}
            />
          ) : (
            initials(user.name) || <UserRound size={16} />
          )}
        </span>

        <span className="sidebar-user-text">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
        </span>
      </button>

      <button
        type="button"
        className="sidebar-logout"
        onClick={() => void logout()}
        title="Sair"
        aria-label="Sair"
      >
        <LogOut size={17} aria-hidden="true" />
      </button>
    </div>
  );
}

function PhoneBar({ page, setPage }: SidebarProps) {
  const more = useRef<HTMLDialogElement>(null);
  const inMore = !ITEMS.slice(0, IN_BAR).some((item) => item.page === page);

  function go(target: string) {
    more.current?.close();
    setPage(target);
  }

  return (
    <>
      <nav className="tab-bar" aria-label="Principal">
        <MenuItems items={ITEMS.slice(0, IN_BAR)} page={page} setPage={setPage} />

        <button
          type="button"
          className={inMore ? "menu-item active" : "menu-item"}
          aria-haspopup="dialog"
          onClick={() => more.current?.showModal()}
        >
          <Menu size={19} aria-hidden="true" />
          Mais
        </button>
      </nav>

      <dialog
        ref={more}
        className="more-sheet"
        aria-label="Mais opções"
        onClick={(event) => {
          if (event.target === event.currentTarget) more.current?.close();
        }}
      >
        <div className="more-content">
          <div className="more-top">
            <Logo />

            <button
              type="button"
              className="close-button"
              aria-label="Fechar"
              onClick={() => more.current?.close()}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <MenuItems items={ITEMS.slice(IN_BAR)} page={page} setPage={go} />
          <Accessibility className="menu-item" />
          <StageButton page={page} setPage={go} />
          <UserCard page={page} setPage={go} />
        </div>
      </dialog>
    </>
  );
}

function Sidebar({ page, setPage }: SidebarProps) {
  const onPhone = useSyncExternalStore(watchPhone, () => phone.matches);

  if (onPhone) return <PhoneBar page={page} setPage={setPage} />;

  return (
    <aside className="sidebar">
      <Logo />

      <nav className="menu" aria-label="Principal">
        <MenuItems items={ITEMS} page={page} setPage={setPage} />
      </nav>

      <Accessibility className="menu-item sidebar-a11y" />
      <StageButton page={page} setPage={setPage} />
      <UserCard page={page} setPage={setPage} />
    </aside>
  );
}

export default Sidebar;
