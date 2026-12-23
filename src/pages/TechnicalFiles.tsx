import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import LoadStatus from "../components/LoadStatus";
import {
  MAX_FILE_BYTES,
  showsApi,
  technicalFilesApi,
} from "../services/api";
import type {
  ApiShow,
  ApiTechnicalFile,
  FileCategory,
} from "../services/api";
import { formatBytes } from "../services/format";
import { errorMessage, useResource } from "../services/useResource";

import "./TechnicalFiles.css";

import {
  Download,
  Edit3,
  File,
  FileText,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";

const NO_FILES: ApiTechnicalFile[] = [];
const NO_SHOWS: ApiShow[] = [];

const emptyForm = {
  name: "",
  category: "Rider Técnico" as FileCategory,
  fileName: "",
  showId: "",
  notes: "",
};

function TechnicalFiles() {
  const {
    data: files,
    setData: setFiles,
    loading,
    error,
    reload,
  } = useResource(technicalFilesApi.list, NO_FILES);

  const { data: shows } = useResource(showsApi.list, NO_SHOWS);

  // Arquivo escolhido no formulário, enviado só ao salvar.
  const [upload, setUpload] = useState<File | null>(null);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [modalOpen, setModalOpen] =
    useState(false);

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [deleteId, setDeleteId] =
    useState<number | null>(null);

  const [filter, setFilter] =
    useState("Todos");

  const [form, setForm] =
    useState(emptyForm);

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

      setModalOpen(false);
      setEditingId(null);
      setForm(emptyForm);
      setUpload(null);
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalOpen, deleteId]);

  const categories: FileCategory[] = [
    "Rider Técnico",
    "Stage Plot",
    "Input List",
    "Patch List",
    "Playback",
    "Iluminação",
    "Outro",
  ];

  const filteredFiles =
    useMemo(() => {
      if (filter === "Todos") {
        return files;
      }

      return files.filter(
        (file) =>
          file.category === filter
      );
    }, [files, filter]);

  function openNewFile() {
    setEditingId(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEditFile(
    file: ApiTechnicalFile
  ) {
    setEditingId(file.id);

    setForm({
      name: file.name,
      category: file.category,
      fileName: file.fileName ?? "",
      showId: file.showId ? String(file.showId) : "",
      notes: file.notes ?? "",
    });

    setModalOpen(true);
  }

  // Fechar durante o envio apagaria o formulário antes da resposta.
  function dismissModal() {
    if (!savingRef.current) closeModal();
  }

  function closeModal() {
    setUpload(null);
    setModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!form.name.trim()) {
      return;
    }

    const showId =
      form.showId === ""
        ? null
        : Number(form.showId);

    if (savingRef.current) {
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const input = {
        name: form.name.trim(),
        category: form.category,
        showId,
        notes: form.notes.trim(),
      };

      let saved =
        editingId !== null
          ? await technicalFilesApi.update(editingId, input)
          : await technicalFilesApi.create(input);

      // Se o envio falhar, o cadastro já existe: tentar de novo edita
      // este registro em vez de criar outro.
      setEditingId(saved.id);
      storeFile(saved);

      if (upload) {
        saved = await technicalFilesApi.upload(saved.id, upload);
        storeFile(saved);
      }

      closeModal();
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function storeFile(saved: ApiTechnicalFile) {
    setFiles((current) =>
      current.some((file) => file.id === saved.id)
        ? current.map((file) => (file.id === saved.id ? saved : file))
        : [...current, saved]
    );
  }

  async function confirmDelete() {
    if (deleteId === null || savingRef.current) {
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      await technicalFilesApi.remove(deleteId);
      setFiles((current) =>
        current.filter((item) => item.id !== deleteId)
      );
      setDeleteId(null);
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function getShowName(
    showId: number | null
  ) {
    if (showId === null) {
      return "Arquivo geral";
    }

    const show = shows.find(
      (item) =>
        item.id === showId
    );

    return (
      show?.name ??
      "Show"
    );
  }

  function formatUpdatedAt(
    value: string
  ) {
    try {
      return new Intl.DateTimeFormat(
        "pt-BR",
        {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        }
      ).format(new Date(value));
    } catch {
      return "—";
    }
  }

  return (
<div className="technical-files-page">

<header className="technical-files-header">

        <div>
        <span className="technical-files-eyebrow">
            PRODUÇÃO
          </span>

          <h1>
            Arquivos Técnicos
          </h1>

          <p className="technical-files-subtitle">
  Organize riders, stage plots, input lists e documentos da banda.
</p>
        </div>

        <button
          className="technical-primary-button"
          onClick={openNewFile}
        >
          <Plus size={16} />

          Novo Arquivo
        </button>

      </header>

      {/* RESUMO */}

      <section className="technical-summary">

      <div className="technical-stat-card">
  <span className="technical-stat-label">
    ARQUIVOS
  </span>

  <strong className="technical-stat-value">
    {files.length}
  </strong>
</div>

<div className="technical-stat-card">
  <span className="technical-stat-label">
    RIDERS
  </span>

  <strong className="technical-stat-value">
    {
      files.filter(
        (file) =>
          file.category ===
          "Rider Técnico"
      ).length
    }
  </strong>
</div>

<div className="technical-stat-card">
  <span className="technical-stat-label">
    STAGE PLOTS
  </span>

  <strong className="technical-stat-value">
    {
      files.filter(
        (file) =>
          file.category ===
          "Stage Plot"
      ).length
    }
  </strong>
</div>

<div className="technical-stat-card">
  <span className="technical-stat-label">
    SHOWS VINCULADOS
  </span>

  <strong className="technical-stat-value">
    {
      new Set(
        files
          .filter(
            (file) =>
              file.showId !== null
          )
          .map(
            (file) =>
              file.showId
          )
      ).size
    }
  </strong>
</div>

      </section>

      {/* FILTROS */}

      <section className="technical-filters">

        {[
          "Todos",
          ...categories,
        ].map((category) => (

<button
  key={category}
  className={`technical-filter-button ${
    filter === category
      ? "active"
      : ""
  }`}
  onClick={() =>
    setFilter(category)
  }
>
  {category}
</button>

        ))}

      </section>

      <LoadStatus loading={loading} error={error} onRetry={reload} />

      {/* ARQUIVOS */}

      <section className="technical-files-grid">

        {filteredFiles.map(
          (file) => (

            <article
              className="technical-file-card"
              key={file.id}
            >

              <div className="technical-file-top">

                <div className="technical-file-icon">
                  <FileText
                    size={20}
                  />
                </div>

                <div className="technical-file-actions">

                  {file.size !== null && (
                    <a
                      href={technicalFilesApi.downloadUrl(file.id)}
                      title="Baixar"
                      aria-label={`Baixar ${file.name}`}
                    >
                      <Download size={14} />
                    </a>
                  )}

                  <button
                    title="Editar"
                    aria-label={`Editar ${file.name}`}
                    onClick={() =>
                      openEditFile(
                        file
                      )
                    }
                  >
                    <Edit3
                      size={14}
                    />
                  </button>

                  <button
                    className="danger"
                    title="Excluir"
                    aria-label={`Excluir ${file.name}`}
                    onClick={() =>
                      setDeleteId(
                        file.id
                      )
                    }
                  >
                    <Trash2
                      size={14}
                    />
                  </button>

                </div>

              </div>

              <span className="technical-file-category">
                {file.category}
              </span>

              <h2>
                {file.name}
              </h2>

              <div className="technical-file-name">

                <File size={12} />

                {file.fileName && file.size !== null
                  ? `${file.fileName} (${formatBytes(file.size)})`
                  : "Nenhum arquivo enviado"}

              </div>

              <div className="technical-file-info">

                <div>
                  <span>
                    VINCULADO A
                  </span>

                  <strong>
                    {getShowName(
                      file.showId
                    )}
                  </strong>
                </div>

                <div>
                  <span>
                    ATUALIZADO
                  </span>

                  <strong>
                    {formatUpdatedAt(
                      file.updatedAt
                    )}
                  </strong>
                </div>

              </div>

              {file.notes && (

                <p className="technical-file-notes">
                  {file.notes}
                </p>

              )}

            </article>

          )
        )}

{!loading && !error && filteredFiles.length === 0 && (
  <div className="technical-empty">
    <div className="technical-empty-content">
      <FolderOpen
        className="technical-empty-icon"
        size={38}
      />

      <h3>
        {files.length === 0
          ? "Nenhum arquivo cadastrado"
          : "Nenhum arquivo nesta categoria"}
      </h3>

      <p>
        {files.length === 0
          ? "Adicione documentos técnicos da banda."
          : "Escolha outro filtro para ver os demais arquivos."}
      </p>

      <button
        className="technical-primary-button"
        onClick={openNewFile}
      >
        <Plus size={15} />
        Novo arquivo
      </button>
    </div>
  </div>
)}

      </section>

      {/* MODAL */}

      {modalOpen && (

        <div
          className="modal-overlay"
          onMouseDown={dismissModal}
        >

          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="technical-file-modal-title"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >

            <div className="modal-header">

              <div>

                <span className="eyebrow">
                  PRODUÇÃO
                </span>

                <h2 id="technical-file-modal-title">
                  {editingId !== null
                    ? "Editar Arquivo"
                    : "Novo Arquivo"}
                </h2>

                <p>
                  Cadastre um documento
                  técnico.
                </p>

              </div>

              <button
                type="button"
                className="close-button"
                aria-label="Fechar formulário"
                onClick={dismissModal}
              >
                <X size={20} />
              </button>

            </div>

            <form
              className="song-form"
              onSubmit={handleSubmit}
            >

              <div className="form-row">

                <div className="form-group">

                  <label htmlFor="technical-file-name">
                    Nome
                  </label>

                  <input
                    id="technical-file-name"
                    type="text"
                    placeholder="Ex: Rider Técnico 2026"
                    value={form.name}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        name:
                          event.target.value,
                      })
                    }
                    required
                  />

                </div>

                <div className="form-group">

                  <label htmlFor="technical-file-category">
                    Categoria
                  </label>

                  <select
                    id="technical-file-category"
                    value={form.category}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        category:
                          event.target
                            .value as FileCategory,
                      })
                    }
                  >

                    {categories.map(
                      (category) => (
                        <option
                          key={category}
                          value={category}
                        >
                          {category}
                        </option>
                      )
                    )}

                  </select>

                </div>

              </div>

              <div className="form-group">

                <label htmlFor="technical-file-upload">
                  Arquivo
                </label>

                <label className="technical-upload">

                  <Upload
                    size={18}
                  />

                  <div>

                    <strong>
                      {form.fileName ||
                        "Selecionar arquivo"}
                    </strong>

                    <span>
                      PDF, imagem,
                      planilha ou
                      documento, até 10 MB
                    </span>

                  </div>

                  <input
                    id="technical-file-upload"
                    type="file"
                    onChange={(event) => {

                      const selected =
                        event.target
                          .files?.[0];

                      if (!selected) {
                        return;
                      }

                      if (selected.size > MAX_FILE_BYTES) {
                        event.target.value = "";
                        alert("O arquivo deve ter no máximo 10 MB.");
                        return;
                      }

                      setUpload(selected);
                      setForm({
                        ...form,
                        fileName:
                          selected.name,
                      });
                    }}
                  />

                </label>

              </div>

              <div className="form-group">

                <label htmlFor="technical-file-show">
                  Vincular ao show
                </label>

                <select
                  id="technical-file-show"
                  value={form.showId}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      showId:
                        event.target.value,
                    })
                  }
                >

                  <option value="">
                    Arquivo geral
                  </option>

                  {shows.map(
                    (show) => (

                      <option
                        key={show.id}
                        value={show.id}
                      >
                        {show.name}
                      </option>

                    )
                  )}

                </select>

              </div>

              <div className="form-group">

                <label htmlFor="technical-file-notes">
                  Observações
                </label>

                <textarea
                  id="technical-file-notes"
                  className="form-textarea"
                  placeholder="Ex: versão atual enviada para produção..."
                  value={form.notes}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      notes:
                        event.target.value,
                    })
                  }
                />

              </div>

              <div className="form-actions">

                <button
                  type="button"
                  className="secondary-button"
                  onClick={dismissModal}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  {saving
                    ? "Salvando..."
                    : editingId !== null
                    ? "Salvar Alterações"
                    : "Adicionar Arquivo"}
                </button>

              </div>

            </form>

          </div>

        </div>

      )}

      {/* EXCLUSÃO */}

      {deleteId !== null && (

        <div
          className="modal-overlay"
          onMouseDown={() =>
            setDeleteId(null)
          }
        >

          <div
            className="delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="technical-file-delete-title"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >

            <div className="delete-icon">
              <Trash2 size={22} />
            </div>

            <h2 id="technical-file-delete-title">
              Excluir arquivo?
            </h2>

            <p>
              O documento será apagado
              e não poderá ser recuperado.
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
                disabled={saving}
                onClick={confirmDelete}
              >
                Excluir
              </button>

            </div>

          </div>

        </div>

      )}

    </div>
  );
}

export default TechnicalFiles;