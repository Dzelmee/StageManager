import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  Boxes,
  Edit3,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import LoadStatus from "../components/LoadStatus";
import { equipmentApi, membersApi } from "../services/api";
import type {
  ApiEquipment,
  ApiMember,
  EquipmentStatus,
} from "../services/api";
import { errorMessage, useResource } from "../services/useResource";

const NO_EQUIPMENT: ApiEquipment[] = [];
const NO_MEMBERS: ApiMember[] = [];

const emptyForm = {
  name: "",
  category: "",
  quantity: "1",
  responsibleId: "",
  status: "OK" as EquipmentStatus,
  notes: "",
};


function Equipment() {
  const {
    data: equipment,
    setData: setEquipment,
    loading,
    error,
    reload,
  } = useResource(equipmentApi.list, NO_EQUIPMENT);

  const { data: members } = useResource(membersApi.list, NO_MEMBERS);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [modalOpen, setModalOpen] =
    useState(false);

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [deleteId, setDeleteId] =
    useState<number | null>(null);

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
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalOpen, deleteId]);

  function openNewEquipment() {
    setEditingId(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEditEquipment(
    item: ApiEquipment
  ) {
    setEditingId(item.id);

    setForm({
      name: item.name,
      category: item.category,
      quantity: String(item.quantity),
      responsibleId: item.responsibleId
        ? String(item.responsibleId)
        : "",
      status: item.status,
      notes: item.notes ?? "",
    });

    setModalOpen(true);
  }

  // Fechar durante o envio apagaria o formulário antes da resposta.
  function dismissModal() {
    if (!savingRef.current) closeModal();
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      !form.name.trim() ||
      !form.category.trim()
    ) {
      return;
    }

    const quantity = Number(form.quantity);

    // quantidade é contagem de unidades, então só aceita inteiros
    if (
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return;
    }

    const responsibleId =
      form.responsibleId === ""
        ? null
        : Number(form.responsibleId);

    if (savingRef.current) {
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const input = {
        name: form.name.trim(),
        category: form.category.trim(),
        quantity,
        responsibleId,
        status: form.status,
        notes: form.notes.trim(),
      };

      if (editingId !== null) {
        const saved = await equipmentApi.update(editingId, input);
        setEquipment((current) =>
          current.map((item) => (item.id === editingId ? saved : item))
        );
      } else {
        const created = await equipmentApi.create(input);
        setEquipment((current) => [...current, created]);
      }

      closeModal();
    } catch (error) {
      alert(errorMessage(error));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (deleteId === null || savingRef.current) {
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      await equipmentApi.remove(deleteId);
      setEquipment((current) =>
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

  function getResponsibleName(
    responsibleId: number | null
  ) {
    if (responsibleId === null) {
      return "Sem responsável";
    }

    const member = members.find(
      (item) =>
        item.id === responsibleId
    );

    return member?.name ?? "—";
  }

  const totalUnits =
    equipment.reduce(
      (total, item) =>
        total + item.quantity,
      0
    );

  const okCount =
    equipment.filter(
      (item) =>
        item.status === "OK"
    ).length;

  const maintenanceCount =
    equipment.filter(
      (item) =>
        item.status === "Manutenção"
    ).length;

  return (
    <div>

      {/* HEADER */}

      <header className="page-header">

        <div>
          <span className="eyebrow">
            INVENTÁRIO
          </span>

          <h1>Equipamentos</h1>

          <p>
            Controle equipamentos,
            responsáveis e condições
            de uso.
          </p>
        </div>

        <button
          className="primary-button"
          onClick={openNewEquipment}
        >
          <Plus size={16} />
          Novo Equipamento
        </button>

      </header>

      {/* RESUMO */}

      <section className="equipment-summary">

        <div>
          <span>ITENS</span>
          <strong>
            {equipment.length}
          </strong>
        </div>

        <div>
          <span>UNIDADES</span>
          <strong>
            {totalUnits}
          </strong>
        </div>

        <div>
          <span>OK</span>
          <strong>
            {okCount}
          </strong>
        </div>

        <div>
          <span>MANUTENÇÃO</span>
          <strong>
            {maintenanceCount}
          </strong>
        </div>

      </section>

      <LoadStatus loading={loading} error={error} onRetry={reload} />

      {/* EQUIPAMENTOS */}

      <section className="equipment-grid">

        {equipment.map((item) => (

          <article
            className="equipment-card"
            key={item.id}
          >

            <div className="equipment-card-header">

              <div className="equipment-icon">
                <Boxes size={19} />
              </div>

              <div className="equipment-actions">

                <button
                  title="Editar equipamento"
                  aria-label={`Editar ${item.name}`}
                  onClick={() =>
                    openEditEquipment(item)
                  }
                >
                  <Edit3 size={14} />
                </button>

                <button
                  className="danger"
                  title="Excluir equipamento"
                  aria-label={`Excluir ${item.name}`}
                  onClick={() =>
                    setDeleteId(item.id)
                  }
                >
                  <Trash2 size={14} />
                </button>

              </div>

            </div>

            <span
              className={`equipment-status ${
                item.status === "OK"
                  ? "ok"
                  : item.status ===
                    "Manutenção"
                  ? "maintenance"
                  : "unavailable"
              }`}
            >
              {item.status}
            </span>

            <h2>
              {item.name}
            </h2>

            <span className="equipment-category">
              {item.category}
            </span>

            <div className="equipment-information">

              <div>
                <span>QUANTIDADE</span>

                <strong>
                  {item.quantity}
                </strong>
              </div>

              <div>
                <span>RESPONSÁVEL</span>

                <strong>
                  {getResponsibleName(
                    item.responsibleId
                  )}
                </strong>
              </div>

            </div>

            {item.notes && (
              <p className="equipment-notes">
                {item.notes}
              </p>
            )}

          </article>

        ))}

        {equipment.length === 0 && (

          <div className="equipment-empty">

            <Boxes size={36} />

            <strong>
              Nenhum equipamento cadastrado
            </strong>

            <span>
              Monte o inventário técnico
              da banda.
            </span>

            <button
              className="primary-button"
              onClick={openNewEquipment}
            >
              <Plus size={15} />
              Adicionar equipamento
            </button>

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
            aria-labelledby="equipment-modal-title"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >

            <div className="modal-header">

              <div>
                <span className="eyebrow">
                  INVENTÁRIO
                </span>

                <h2 id="equipment-modal-title">
                  {editingId !== null
                    ? "Editar Equipamento"
                    : "Novo Equipamento"}
                </h2>

                <p>
                  Informações do item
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

                  <label htmlFor="equipment-name">
                    Equipamento
                  </label>

                  <input
                    id="equipment-name"
                    type="text"
                    autoFocus
                    placeholder="Ex: Shure SM58"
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

                  <label htmlFor="equipment-category">
                    Categoria
                  </label>

                  <input
                    id="equipment-category"
                    type="text"
                    placeholder="Ex: Microfone"
                    value={form.category}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        category:
                          event.target.value,
                      })
                    }
                    required
                  />

                </div>

              </div>

              <div className="form-row">

                <div className="form-group">

                  <label htmlFor="equipment-quantity">
                    Quantidade
                  </label>

                  <input
                    id="equipment-quantity"
                    type="number"
                    min="1"
                    step="1"
                    value={form.quantity}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        quantity:
                          event.target.value,
                      })
                    }
                    required
                  />

                </div>

                <div className="form-group">

                  <label htmlFor="equipment-responsible">
                    Responsável
                  </label>

                  <select
                    id="equipment-responsible"
                    value={
                      form.responsibleId
                    }
                    onChange={(event) =>
                      setForm({
                        ...form,
                        responsibleId:
                          event.target.value,
                      })
                    }
                  >
                    <option value="">
                      Sem responsável
                    </option>

                    {members.map(
                      (member) => (
                        <option
                          key={member.id}
                          value={member.id}
                        >
                          {member.name}
                          {" — "}
                          {member.role}
                        </option>
                      )
                    )}

                  </select>

                </div>

              </div>

              <div className="form-group">

                <label htmlFor="equipment-status">Status</label>

                <select
                  id="equipment-status"
                  value={form.status}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status:
                        event.target
                          .value as EquipmentStatus,
                    })
                  }
                >
                  <option value="OK">
                    OK
                  </option>

                  <option value="Manutenção">
                    Manutenção
                  </option>

                  <option value="Indisponível">
                    Indisponível
                  </option>
                </select>

              </div>

              <div className="form-group">

                <label htmlFor="equipment-notes">
                  Observações
                </label>

                <textarea
                  id="equipment-notes"
                  className="form-textarea"
                  placeholder="Modelo, patrimônio, case, cabos necessários..."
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
                    : "Adicionar Equipamento"}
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
            aria-labelledby="equipment-delete-title"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >

            <div className="delete-icon">
              <Trash2 size={22} />
            </div>

            <h2 id="equipment-delete-title">
              Excluir equipamento?
            </h2>

            <p>
              O item será removido do
              inventário da banda.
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

export default Equipment;