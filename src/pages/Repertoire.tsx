
import { songsApi } from "../services/api";

import { normalizeSearch } from "../services/text";

import type {

  ApiSong,

  SongStatus,

} from "../services/api";
import { trapFocus } from "../services/focusTrap";



import {

  type CSSProperties,

  useEffect,

  useRef,
  useState,

} from "react";



import type {

  FormEvent,

} from "react";



import {

  Edit3,

  Music2,

  Plus,

  Search,

  Trash2,

  X,

} from "lucide-react";



type Song = {

  id: number;

  title: string;

  artist: string;

  bpm: number;

  key: string;

  tuning: string;

  duration: string;

  status: SongStatus;

};



function convertApiSong(song: ApiSong): Song {

  const seconds = song.duration ?? 0;



  const minutes = Math.floor(seconds / 60);

  const remainingSeconds = seconds % 60;



  return {

    id: song.id,

    title: song.title,

    artist: song.artist ?? "",

    bpm: song.bpm ?? 0,

    key: song.key ?? "",

    tuning: song.tuning ?? "Standard",

    duration: `${minutes}:${String(remainingSeconds).padStart(2, "0")}`,

    status: song.status,

  };

}



function durationToSeconds(duration: string): number {

  const parts = duration.trim().split(":").map(Number);



  if (

    parts.length !== 2 ||

    parts.some((part) => !Number.isInteger(part) || part < 0) ||

    parts[1] >= 60

  ) {

    throw new Error("Duração inválida. Use o formato minutos:segundos.");

  }



  return parts[0] * 60 + parts[1];

}



async function saveSongToApi(
  form: typeof emptyForm,
  editingId: number | null
): Promise<ApiSong> {
  const payload = {
    title: form.title.trim(),
    artist: form.artist.trim(),
    bpm: Number(form.bpm),
    key: form.key.trim(),
    tuning: form.tuning,
    duration: durationToSeconds(form.duration),
    status: form.status,
  };

  return editingId !== null
    ? songsApi.update(editingId, payload)
    : songsApi.create(payload);
}



async function deleteSongFromApi(id: number): Promise<void> {
  await songsApi.remove(id);
}



async function fetchSongsFromApi(): Promise<Song[]> {
  const data = await songsApi.list();

  return data.map(convertApiSong);
}



const emptyForm = {

  title: "",

  artist: "",

  bpm: "",

  key: "",

  tuning: "Standard",

  duration: "",

  status: "Nova" as SongStatus,

};



function Repertoire() {

  const [songs, setSongs] =

  useState<Song[]>([]);

  const [search, setSearch] =

    useState("");



  const [modalOpen, setModalOpen] =

    useState(false);



  const [editingId, setEditingId] =

    useState<number | null>(null);



  const [deleteId, setDeleteId] =

    useState<number | null>(null);



  const [form, setForm] =

    useState(emptyForm);



  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

    const [apiLoading, setApiLoading] = useState(true);

const [apiError, setApiError] = useState("");



useEffect(() => {

  let active = true;



  async function loadSongs() {

    try {

      const apiSongs = await fetchSongsFromApi();



      if (active) {

        setSongs(apiSongs);

        setApiError("");

      }

    } catch (error) {

      console.error("Erro ao carregar repertório:", error);



      if (active) {

        setApiError("Não foi possível carregar o repertório da API.");

      }

    } finally {

      if (active) {

        setApiLoading(false);

      }

    }

  }



  loadSongs();



  return () => {

    active = false;

  };

}, []);






  const filteredSongs =

    songs.filter((song) => {

      const term =

        normalizeSearch(search);



      return (

        normalizeSearch(song.title)

          .includes(term) ||

        normalizeSearch(song.artist)

          .includes(term) ||

        normalizeSearch(song.key)

          .includes(term) ||

        normalizeSearch(song.tuning)

          .includes(term)

      );

    });



  function openNewSong() {

    setEditingId(null);



    setForm(emptyForm);



    setModalOpen(true);

  }



  function openEditSong(

    song: Song

  ) {

    setEditingId(song.id);



    setForm({

      title: song.title,

      artist: song.artist,

      bpm: String(song.bpm),

      key: song.key,

      tuning: song.tuning,

      duration: song.duration,

      status: song.status,

    });



    setModalOpen(true);

  }



  function closeModal() {

    setModalOpen(false);



    setEditingId(null);



    setForm(emptyForm);

  }

  useEffect(() => {
    if (!modalOpen && deleteId === null) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || savingRef.current) {
        return;
      }

      if (deleteId !== null) {
        setDeleteId(null);
        return;
      }

      closeModal();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalOpen, deleteId]);



  async function handleSubmit(

    event: FormEvent<HTMLFormElement>

  ) {

    event.preventDefault();
    if (savingRef.current) return;



    if (

      !form.title.trim() ||

      !form.artist.trim() ||

      !form.bpm ||

      !form.key.trim() ||

      !form.duration.trim()

    ) {

      return;

    }



    const bpm = Number(form.bpm);



    // a API só aceita BPM inteiro
    if (

      !Number.isInteger(bpm) ||

      bpm < 1 ||

      bpm > 400

    ) {

      return;

    }



    savingRef.current = true;
    setSaving(true);

    try {

      const savedSong = await saveSongToApi(form, editingId);

      const convertedSong = convertApiSong(savedSong);



      setSongs((currentSongs) => {

        if (editingId !== null) {

          return currentSongs.map((song) =>

            song.id === editingId ? convertedSong : song

          );

        }



        return [...currentSongs, convertedSong];

      });



      closeModal();

    } catch (error) {

      console.error("Erro ao salvar música:", error);



      alert(

        error instanceof Error

          ? error.message

          : "Não foi possível salvar a música."

      );

    } finally {
      savingRef.current = false;
      setSaving(false);
    }

  }



  async function confirmDelete() {

    if (deleteId === null) {

      return;

    }



    try {

      await deleteSongFromApi(deleteId);



      setSongs((currentSongs) =>

        currentSongs.filter((song) => song.id !== deleteId)

      );



      setDeleteId(null);

    } catch (error) {

      console.error("Erro ao excluir música:", error);



      alert(

        error instanceof Error

          ? error.message

          : "Não foi possível excluir a música."

      );

    }

  }



  return (

    <div>



{apiLoading && (

  <p role="status">

    Carregando repertório do servidor...

  </p>

)}



{apiError && (

  <p role="alert" style={{ color: "var(--red)" }}>

    {apiError}

  </p>

)}



      {/* HEADER */}



      <header className="page-header">



        <div>




          <h1>

            Repertório

          </h1>



          <p>

            Gerencie todas as músicas

            da banda.

          </p>

        </div>



        <button

          className="primary-button"

          onClick={openNewSong}

        >

          <Plus size={16} />



          Nova Música

        </button>



      </header>



      {/* BUSCA */}



      <div className="repertoire-toolbar">



        <div className="search-box">



          <Search size={17} />



          <input

            type="text"

            aria-label="Buscar música, artista ou tom"

            placeholder="Buscar música, artista, tom..."

            value={search}

            onChange={(event) =>

              setSearch(

                event.target.value

              )

            }

          />



        </div>



        <div className="song-counter">



          {filteredSongs.length}



          {filteredSongs.length === 1

            ? " música"

            : " músicas"}



        </div>



      </div>



      {/* TABELA */}



      <div className="songs-table-container">



        <table className="songs-table" role="table">



          <thead role="rowgroup">



            <tr role="row">

              <th role="columnheader">Música</th>

              <th role="columnheader">BPM</th>

              <th role="columnheader">Tom</th>

              <th role="columnheader">Afinação</th>

              <th role="columnheader">Duração</th>

              <th role="columnheader">Status</th>

              <th role="columnheader">Ações</th>

            </tr>



          </thead>



          <tbody role="rowgroup">



            {filteredSongs.map(

              (song) => (

                <tr key={song.id} role="row">



                  <td role="cell" className="song-cell-name">

                    <div
                      className="song-name"
                      style={{ "--beat": `${60 / Math.max(40, song.bpm || 90)}s` } as CSSProperties}
                    >
                      <span className="song-disc" aria-hidden="true" />



                      <strong>

                        {song.title}

                      </strong>



                      <span>

                        {song.artist}

                      </span>



                    </div>

                  </td>



                  <td role="cell" className="song-cell-info" data-label="BPM">

                    <span className="bpm">

                      {song.bpm}

                    </span>

                  </td>



                  <td role="cell" className="song-cell-info" data-label="Tom">

                    {song.key}

                  </td>



                  <td role="cell" className="song-cell-info" data-label="Afinação">

                    {song.tuning}

                  </td>



                  <td role="cell" className="song-cell-info" data-label="Duração">

                    {song.duration}

                  </td>



                  <td role="cell" className="song-cell-status">



                    <span

                      className={`song-status ${

                        song.status ===

                        "Pronta"

                          ? "ready"

                          : song.status ===

                            "Ensaiando"

                          ? "rehearsal"

                          : song.status ===

                            "Nova"

                          ? "new"

                          : "paused"

                      }`}

                    >

                      {song.status}

                    </span>



                  </td>



                  <td role="cell" className="song-cell-actions">



                    <div className="song-actions">



                      <button

                        className="icon-button"

                        title="Editar música"

                        onClick={() =>

                          openEditSong(

                            song

                          )

                        }

                      >

                        <Edit3

                          size={15}

                        />

                      </button>



                      <button

                        className="icon-button danger"

                        title="Excluir música"

                        onClick={() =>

                          setDeleteId(

                            song.id

                          )

                        }

                      >

                        <Trash2

                          size={15}

                        />

                      </button>



                    </div>



                  </td>



                </tr>

              )

            )}



          </tbody>



        </table>



        {!apiLoading && filteredSongs.length ===

          0 && (

          <div className="no-results">



            <Music2 size={30} />



            <strong>

              {songs.length === 0
                ? "Nenhuma música cadastrada"
                : "Nenhuma música encontrada"}

            </strong>



            <span>

              {songs.length === 0
                ? "Adicione a primeira música da banda."
                : "Tente buscar outro nome, artista, tom ou afinação."}

            </span>



          </div>

        )}



      </div>



      {/* MODAL CRIAR / EDITAR */}



      {modalOpen && (

        <div

          className="modal-overlay"

          onMouseDown={

            closeModal

          }

        >



          <div

            ref={trapFocus}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="song-modal-title"

            onMouseDown={(

              event

            ) =>

              event.stopPropagation()

            }

          >



            <div className="modal-header">



              <div>






                <h2 id="song-modal-title">

                  {editingId !== null

                    ? "Editar Música"

                    : "Nova Música"}

                </h2>



                <p>

                  {editingId !== null

                    ? "Atualize as informações da música."

                    : "Adicione uma música ao repertório."}

                </p>



              </div>



              <button

                type="button"

                className="close-button"
                aria-label="Fechar formulário"

                onClick={

                  closeModal

                }

              >

                <X size={20} />

              </button>



            </div>



            <form

              className="song-form"

              onSubmit={

                handleSubmit

              }

            >



              {/* NOME */}



              <div className="form-group full">



                <label htmlFor="song-title">

                  Nome da música

                </label>



                <input id="song-title"

                  type="text"

                  maxLength={120}

                  autoFocus

                  placeholder="Ex: Faint"

                  value={

                    form.title

                  }

                  onChange={(

                    event

                  ) =>

                    setForm({

                      ...form,

                      title:

                        event.target

                          .value,

                    })

                  }

                  required

                />



              </div>



              {/* ARTISTA */}



              <div className="form-group full">



                <label htmlFor="song-artist">

                  Artista

                </label>



                <input id="song-artist"

                  type="text"

                  maxLength={120}

                  placeholder="Ex: Linkin Park"

                  value={

                    form.artist

                  }

                  onChange={(

                    event

                  ) =>

                    setForm({

                      ...form,

                      artist:

                        event.target

                          .value,

                    })

                  }

                  required

                />



              </div>



              {/* BPM + TOM */}



              <div className="form-row">



                <div className="form-group">



                  <label htmlFor="song-bpm">

                    BPM

                  </label>



                  <input id="song-bpm"

                    type="number"

                    min="1"

                    max="400"

                    placeholder="135"

                    value={

                      form.bpm

                    }

                    onChange={(

                      event

                    ) =>

                      setForm({

                        ...form,

                        bpm:

                          event.target

                            .value,

                      })

                    }

                    required

                  />



                </div>



                <div className="form-group">



                  <label htmlFor="song-key">

                    Tom

                  </label>



                  <input id="song-key"

                    type="text"

                    maxLength={20}

                    placeholder="Ex: C#m"

                    value={

                      form.key

                    }

                    onChange={(

                      event

                    ) =>

                      setForm({

                        ...form,

                        key:

                          event.target

                            .value,

                      })

                    }

                    required

                  />



                </div>



              </div>



              {/* AFINAÇÃO + DURAÇÃO */}



              <div className="form-row">



                <div className="form-group">



                  <label htmlFor="song-tuning">

                    Afinação

                  </label>



                  <select id="song-tuning"

                    value={

                      form.tuning

                    }

                    onChange={(

                      event

                    ) =>

                      setForm({

                        ...form,

                        tuning:

                          event.target

                            .value,

                      })

                    }

                  >



                    <option>

                      Standard

                    </option>



                    <option>

                      Drop D

                    </option>



                    <option>

                      Drop C#

                    </option>



                    <option>

                      Drop C

                    </option>



                    <option>

                      Drop B

                    </option>



                    <option>

                      Drop A

                    </option>



                    <option>

                      Outra

                    </option>



                  </select>



                </div>



                <div className="form-group">



                  <label htmlFor="song-duration">

                    Duração

                  </label>



                  <input id="song-duration"

                    type="text"

                    placeholder="Ex: 3:45"

                    value={

                      form.duration

                    }

                    onChange={(

                      event

                    ) =>

                      setForm({

                        ...form,

                        duration:

                          event.target

                            .value,

                      })

                    }

                    required

                  />



                </div>



              </div>



              {/* STATUS */}



              <div className="form-group full">



                <label htmlFor="song-status">

                  Status

                </label>



                <select id="song-status"

                  value={

                    form.status

                  }

                  onChange={(

                    event

                  ) =>

                    setForm({

                      ...form,



                      status:

                        event.target

                          .value as SongStatus,

                    })

                  }

                >



                  <option value="Pronta">

                    Pronta

                  </option>



                  <option value="Ensaiando">

                    Ensaiando

                  </option>



                  <option value="Nova">

                    Nova

                  </option>



                  <option value="Pausada">

                    Pausada

                  </option>



                </select>



              </div>



              {/* BOTÕES */}



              <div className="form-actions">



                <button

                  type="button"

                  className="secondary-button"

                  onClick={

                    closeModal

                  }

                >

                  Cancelar

                </button>



                <button

                  type="submit"

                  className="primary-button"

                  disabled={saving}

                >



                  {saving ? "Salvando..." : editingId !== null

                    ? "Salvar Alterações"

                    : "Adicionar Música"}



                </button>



              </div>



            </form>



          </div>



        </div>

      )}



      {/* CONFIRMAÇÃO EXCLUSÃO */}



      {deleteId !== null && (

        <div

          className="modal-overlay"

          onMouseDown={() =>

            setDeleteId(null)

          }

        >



          <div

            ref={trapFocus}
            className="delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="song-delete-title"

            onMouseDown={(

              event

            ) =>

              event.stopPropagation()

            }

          >



            <div className="delete-icon">

              <Trash2 size={22} />

            </div>



            <h2 id="song-delete-title">

              Excluir música?

            </h2>



            <p>

              Essa ação removerá a música

              do repertório.

            </p>



            <div className="delete-actions">



              <button

                className="secondary-button"

                onClick={() =>

                  setDeleteId(null)

                }

              >

                Cancelar

              </button>



              <button

                className="delete-button"

                onClick={

                  confirmDelete

                }

              >

                Excluir Música

              </button>



            </div>



          </div>



        </div>

      )}



    </div>

  );

}



export default Repertoire;