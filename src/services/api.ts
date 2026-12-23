import { API_URL, http } from "./http";

export type ApiHealth = {
  status: string;
  application: string;
  timestamp: string;
};

export async function getApiHealth(
  signal?: AbortSignal
): Promise<ApiHealth> {
  return http.get<ApiHealth>("/api/health", signal);
}

/* =====================================
   CONTA E AUTENTICAÇÃO
   ===================================== */

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  avatarUrl: string | null;
  instrument: string | null;
  consentVersion: string | null;
  consentedAt: string | null;
  marketingOptIn: boolean;
  createdAt: string;
  bandId: number;
};

export type AuthProviders = {
  password: boolean;
  google: boolean;
  apple: boolean;
  consentVersion: string;
  termsVersion: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type RegisterInput = LoginInput & {
  name: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
  marketingOptIn?: boolean;
};

export type ProfileInput = {
  name?: string;
  instrument?: string | null;
  avatarUrl?: string | null;
  marketingOptIn?: boolean;
};

export type ApiSession = {
  id: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  current: boolean;
};

export type DeleteAccountInput = {
  confirmation: string;
  email: string;
  password: string;
};

export const authApi = {
  providers: () => http.get<AuthProviders>("/api/auth/providers"),

  me: () => http.get<{ user: PublicUser }>("/api/auth/me"),

  login: (input: LoginInput) =>
    http.post<{ user: PublicUser }>("/api/auth/login", input),

  register: (input: RegisterInput) =>
    http.post<{ user: PublicUser; verificationToken?: string }>(
      "/api/auth/register",
      input
    ),

  logout: () => http.post<void>("/api/auth/logout"),

  updateProfile: (input: ProfileInput) =>
    http.put<{ user: PublicUser }>("/api/auth/me", input),

  changePassword: (currentPassword: string, newPassword: string) =>
    http.post<void>("/api/auth/me/password", {
      currentPassword,
      newPassword,
    }),

  sessions: () =>
    http.get<{ sessions: ApiSession[] }>("/api/auth/me/sessions"),

  revokeSession: (id: string) =>
    http.delete(`/api/auth/me/sessions/${encodeURIComponent(id)}`),

  logoutAll: () => http.post<void>("/api/auth/logout-all"),

  forgotPassword: (email: string) =>
    http.post<{ message: string }>("/api/auth/forgot-password", {
      email,
    }),

  resetPassword: (token: string, newPassword: string) =>
    http.post<void>("/api/auth/reset-password", {
      token,
      newPassword,
    }),

  deleteAccount: (input: DeleteAccountInput) =>
    http.delete<void>("/api/auth/me", input),

  /**
   * Baixa o arquivo JSON de portabilidade (LGPD).
   * Usa `fetch` direto porque o conteúdo é um download, não JSON
   * de resposta para a interface.
   */
  async exportData(): Promise<void> {
    const response = await fetch(`${API_URL}/api/auth/me/export`, {
      credentials: "include",
    });

    if (!response.ok) {
      // Mesmo comportamento do cliente http: sessão expirada volta ao login.
      if (response.status === 401) {
        window.dispatchEvent(new Event("sm:unauthorized"));
      }

      throw new Error(
        "Não foi possível gerar o arquivo dos seus dados."
      );
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "stagemanager-meus-dados.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revogar no mesmo tick pode cancelar o download no Firefox/Safari.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

/* =====================================
   DADOS DO WORKSPACE
   ===================================== */

export type SongStatus = "Pronta" | "Ensaiando" | "Nova" | "Pausada";

export type ApiSong = {
  id: number;
  title: string;
  artist: string | null;
  bpm: number | null;
  key: string | null;
  tuning: string | null;
  duration: number | null;
  status: SongStatus;
  bandId: number;
  createdAt: string;
  updatedAt: string;
};

export type SongInput = {
  title: string;
  artist?: string | null;
  bpm?: number | null;
  key?: string | null;
  tuning?: string | null;
  duration?: number | null;
  status?: SongStatus;
};

export type ShowStatus =
  | "Confirmado"
  | "Pendente"
  | "Realizado"
  | "Cancelado";

export type ApiShow = {
  id: number;
  name: string;
  venue: string;
  city: string | null;
  date: string;
  showTime: string | null;
  loadIn: string | null;
  soundcheck: string | null;
  duration: number | null;
  status: ShowStatus;
  notes: string | null;
  bandId: number;
  createdAt: string;
  updatedAt: string;
  setlists?: ApiSetlist[];
};

export type ShowInput = {
  name: string;
  venue: string;
  city?: string | null;
  date: string;
  showTime?: string | null;
  loadIn?: string | null;
  soundcheck?: string | null;
  duration?: number | null;
  status?: ShowStatus;
  notes?: string | null;
};

export type ApiSetlistItem = {
  id: number;
  position: number;
  setlistId: number;
  songId: number;
  song: ApiSong;
};

export type ApiSetlist = {
  id: number;
  name: string;
  bandId: number;
  showId: number | null;
  createdAt: string;
  updatedAt: string;
  songs: ApiSetlistItem[];
  show?: ApiShow | null;
};

export type SetlistInput = {
  name: string;
  showId?: number | null;
};

export type SetlistDuration = {
  setlistId: number;
  name: string;
  totalSongs: number;
  totalSeconds: number;
  formattedDuration: string;
};

export const songsApi = {
  list: (signal?: AbortSignal) =>
    http.get<ApiSong[]>("/api/songs", signal),

  create: (input: SongInput) =>
    http.post<ApiSong>("/api/songs", input),

  update: (id: number, input: Partial<SongInput>) =>
    http.put<ApiSong>(`/api/songs/${id}`, input),

  remove: (id: number) => http.delete(`/api/songs/${id}`),
};

export const showsApi = {
  list: (signal?: AbortSignal) =>
    http.get<ApiShow[]>("/api/shows", signal),

  create: (input: ShowInput) =>
    http.post<ApiShow>("/api/shows", input),

  update: (id: number, input: Partial<ShowInput>) =>
    http.put<ApiShow>(`/api/shows/${id}`, input),

  remove: (id: number) => http.delete(`/api/shows/${id}`),

  checklist: (id: number, signal?: AbortSignal) =>
    http.get<{ equipmentIds: number[] }>(
      `/api/shows/${id}/checklist`,
      signal
    ),

  saveChecklist: (id: number, equipmentIds: number[]) =>
    http.put<{ equipmentIds: number[] }>(`/api/shows/${id}/checklist`, {
      equipmentIds,
    }),
};

export const setlistsApi = {
  list: (signal?: AbortSignal) =>
    http.get<ApiSetlist[]>("/api/setlists", signal),

  create: (input: SetlistInput) =>
    http.post<ApiSetlist>("/api/setlists", input),

  addSong: (setlistId: number, songId: number) =>
    http.post<ApiSetlistItem>(`/api/setlists/${setlistId}/songs`, {
      songId,
    }),

  removeSong: (setlistId: number, itemId: number) =>
    http.delete(`/api/setlists/${setlistId}/songs/${itemId}`),

  reorder: (setlistId: number, itemIds: number[]) =>
    http.put<ApiSetlistItem[]>(`/api/setlists/${setlistId}/reorder`, {
      itemIds,
    }),

  duration: (setlistId: number) =>
    http.get<SetlistDuration>(`/api/setlists/${setlistId}/duration`),
};

export type MemberStatus = "Ativo" | "Convidado" | "Inativo";

export type MemberInput = {
  name: string;
  role: string;
  email: string | null;
  phone: string | null;
  equipment: string | null;
  status: MemberStatus;
  notes: string | null;
};

export type ApiMember = MemberInput & {
  id: number;
  /** Preenchido quando o integrante é o dono de uma conta. */
  userId: string | null;
};

export type EquipmentStatus = "OK" | "Manutenção" | "Indisponível";

export type EquipmentInput = {
  name: string;
  category: string;
  quantity: number;
  responsibleId: number | null;
  status: EquipmentStatus;
  notes: string | null;
};

export type ApiEquipment = EquipmentInput & { id: number };

export type FileCategory =
  | "Rider Técnico"
  | "Stage Plot"
  | "Input List"
  | "Patch List"
  | "Playback"
  | "Iluminação"
  | "Outro";

export type TechnicalFileInput = {
  name: string;
  category: FileCategory;
  showId: number | null;
  notes: string | null;
};

export type ApiTechnicalFile = TechnicalFileInput & {
  id: number;
  fileName: string | null;
  size: number | null;
  updatedAt: string;
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const membersApi = {
  list: (signal?: AbortSignal) =>
    http.get<ApiMember[]>("/api/members", signal),

  create: (input: MemberInput) =>
    http.post<ApiMember>("/api/members", input),

  update: (id: number, input: MemberInput) =>
    http.put<ApiMember>(`/api/members/${id}`, input),

  remove: (id: number) => http.delete(`/api/members/${id}`),
};

export const equipmentApi = {
  list: (signal?: AbortSignal) =>
    http.get<ApiEquipment[]>("/api/equipment", signal),

  create: (input: EquipmentInput) =>
    http.post<ApiEquipment>("/api/equipment", input),

  update: (id: number, input: EquipmentInput) =>
    http.put<ApiEquipment>(`/api/equipment/${id}`, input),

  remove: (id: number) => http.delete(`/api/equipment/${id}`),
};

export const technicalFilesApi = {
  list: (signal?: AbortSignal) =>
    http.get<ApiTechnicalFile[]>("/api/technical-files", signal),

  create: (input: TechnicalFileInput) =>
    http.post<ApiTechnicalFile>("/api/technical-files", input),

  update: (id: number, input: TechnicalFileInput) =>
    http.put<ApiTechnicalFile>(`/api/technical-files/${id}`, input),

  remove: (id: number) => http.delete(`/api/technical-files/${id}`),

  upload: (id: number, file: File) =>
    http.upload<ApiTechnicalFile>(
      `/api/technical-files/${id}/content?fileName=${encodeURIComponent(file.name)}`,
      file
    ),

  /** A API responde como anexo, então o link baixa sem sair da tela. */
  downloadUrl: (id: number) =>
    `${API_URL}/api/technical-files/${id}/content`,
};
