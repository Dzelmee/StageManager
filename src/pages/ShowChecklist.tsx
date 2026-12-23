import { useCallback, useMemo, useRef, useState } from "react";

import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  MapPin,
  PackageCheck,
  RotateCcw,
} from "lucide-react";

import LoadStatus from "../components/LoadStatus";
import { equipmentApi, membersApi, showsApi } from "../services/api";
import type { ApiEquipment, ApiMember, ApiShow } from "../services/api";
import { formatDate } from "../services/format";
import { errorMessage, useResource } from "../services/useResource";

type ChecklistState = {
  [equipmentId: string]: boolean;
};

type ShowChecklistProps = {
  showId: number;
  onBack: () => void;
};

type ChecklistData = {
  show: ApiShow | null;
  equipment: ApiEquipment[];
  members: ApiMember[];
  checklist: ChecklistState;
};

const NO_DATA: ChecklistData = {
  show: null,
  equipment: [],
  members: [],
  checklist: {},
};

async function loadChecklist(
  showId: number,
  signal: AbortSignal
): Promise<ChecklistData> {
  const [shows, equipment, members] = await Promise.all([
    showsApi.list(signal),
    equipmentApi.list(signal),
    membersApi.list(signal),
  ]);

  const show = shows.find((item) => item.id === showId) ?? null;

  if (!show) {
    return NO_DATA;
  }

  const { equipmentIds } = await showsApi.checklist(showId, signal);

  return {
    show,
    equipment,
    members,
    checklist: Object.fromEntries(equipmentIds.map((id) => [id, true])),
  };
}

function ShowChecklistContent({
  showId,
  onBack,
}: ShowChecklistProps) {
  const load = useCallback(
    (signal: AbortSignal) => loadChecklist(showId, signal),
    [showId]
  );
  const { data, setData, loading, error, reload } = useResource(
    load,
    NO_DATA
  );
  const { show: selectedShow, equipment, members, checklist } = data;

  const [saveError, setSaveError] = useState("");
  const pendingSave = useRef<Promise<void>>(Promise.resolve());

  function updateChecklist(updated: ChecklistState) {
    setData((current) => ({ ...current, checklist: updated }));

    const ids = Object.keys(updated)
      .filter((id) => updated[id])
      .map(Number);

    // Em fila: toques rápidos chegam ao servidor na ordem em que foram
    // dados, e o último estado é o que fica.
    pendingSave.current = pendingSave.current.then(async () => {
      try {
        await showsApi.saveChecklist(showId, ids);
        setSaveError("");
      } catch (reason) {
        setSaveError(
          `A última marcação não foi salva. ${errorMessage(reason)}`
        );
      }
    });
  }

  const completedCount =
    equipment.filter(
      (item) =>
        checklist[String(item.id)] ===
        true
    ).length;

  const progress =
    equipment.length > 0
      ? Math.round(
          (completedCount /
            equipment.length) *
            100
        )
      : 0;

  const categories = useMemo(() => {
    const values = equipment.map(
      (item) => item.category
    );

    return [...new Set(values)].sort();
  }, [equipment]);

  function toggleItem(
    equipmentId: number
  ) {
    const key =
      String(equipmentId);

    updateChecklist({ ...checklist, [key]: !checklist[key] });
  }

  function markAll() {
    const updated: ChecklistState =
      {};

    equipment.forEach((item) => {
      updated[String(item.id)] =
        true;
    });

    updateChecklist(updated);
  }

  function resetChecklist() {
    if (
      !window.confirm(
        "Deseja desmarcar todo o checklist deste show?"
      )
    ) {
      return;
    }

    updateChecklist({});
  }

  function getResponsible(
    responsibleId: number | null
  ) {
    if (responsibleId === null) {
      return "Sem responsável";
    }

    const member = members.find(
      (item) =>
        item.id === responsibleId
    );

    return (
      member?.name ??
      "—"
    );
  }

  if (loading || error) {
    return <LoadStatus loading={loading} error={error} onRetry={reload} />;
  }

  if (!selectedShow) {
    return (
      <div className="checklist-empty-page">

        <PackageCheck size={40} />

        <h1>
          Show não encontrado
        </h1>

        <button
          type="button"
          className="secondary-button"
          onClick={onBack}
        >
          <ArrowLeft size={15} />
          Voltar
        </button>

      </div>
    );
  }

  return (
    <div>

      <header className="page-header">

        <div>

          <button
            type="button"
            className="checklist-back"
            onClick={onBack}
          >
            <ArrowLeft size={14} />
            Shows
          </button>

          <span className="eyebrow">
            PRODUÇÃO
          </span>

          <h1>
            Checklist Técnico
          </h1>

          <p>
            {selectedShow.name}
          </p>

        </div>

        <div className="checklist-header-actions">

          <button
            type="button"
            className="secondary-button"
            onClick={resetChecklist}
          >
            <RotateCcw size={14} />
            Resetar
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={markAll}
          >
            <Check size={15} />
            Marcar tudo
          </button>

        </div>

      </header>

      {saveError && (
        <LoadStatus
          loading={false}
          error={saveError}
          onRetry={() => updateChecklist(checklist)}
        />
      )}

      {/* SHOW */}

      <section className="checklist-show-info">

        <div>
          <CalendarDays size={15} />

          <span>DATA</span>

          <strong>
            {formatDate(
              selectedShow.date
            )}
          </strong>
        </div>

        <div>
          <MapPin size={15} />

          <span>LOCAL</span>

          <strong>
            {selectedShow.venue}
          </strong>
        </div>

        <div>
          <span>CIDADE</span>

          <strong>
            {selectedShow.city}
          </strong>
        </div>

        <div>
          <span>SHOW</span>

          <strong>
            {selectedShow.showTime}
          </strong>
        </div>

      </section>

      {/* PROGRESSO */}

      <section className="checklist-progress-card">

        <div className="checklist-progress-info">

          <div>
            <span>
              PREPARAÇÃO DO SHOW
            </span>

            <strong>
              {completedCount} de{" "}
              {equipment.length} itens
            </strong>
          </div>

          <strong className="checklist-percent">
            {progress}%
          </strong>

        </div>

        <div
          className="checklist-progress-track"
          role="progressbar"
          aria-label="Preparação do show"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-valuetext={`${completedCount} de ${equipment.length} itens`}
        >

          <div
            className="checklist-progress-fill"
            style={{
              width: `${progress}%`,
            }}
          />

        </div>

        {progress === 100 &&
          equipment.length > 0 && (

          <div className="checklist-ready">

            <CheckCircle2
              size={15}
            />

            Equipamentos preparados
            para o show

          </div>

        )}

      </section>

      {/* LISTA */}

      <section className="checklist-content">

        {categories.map(
          (category) => {

            const categoryItems =
              equipment.filter(
                (item) =>
                  item.category ===
                  category
              );

            const categoryDone =
              categoryItems.filter(
                (item) =>
                  checklist[
                    String(item.id)
                  ]
              ).length;

            return (
              <div
                className="checklist-category"
                key={category}
              >

                <div className="checklist-category-header">

                  <div>
                    <span>
                      CATEGORIA
                    </span>

                    <h2>
                      {category}
                    </h2>
                  </div>

                  <span className="checklist-category-count">
                    {categoryDone}/
                    {categoryItems.length}
                  </span>

                </div>

                <div className="checklist-items">

                  {categoryItems.map(
                    (item) => {

                      const checked =
                        checklist[
                          String(
                            item.id
                          )
                        ] === true;

                      return (
                        <button
                          type="button"
                          key={item.id}
                          aria-pressed={checked}
                          className={`checklist-item ${
                            checked
                              ? "checked"
                              : ""
                          }`}
                          onClick={() =>
                            toggleItem(
                              item.id
                            )
                          }
                        >

                          <div className="checklist-checkbox">

                            {checked ? (
                              <CheckCircle2
                                size={22}
                              />
                            ) : (
                              <Circle
                                size={22}
                              />
                            )}

                          </div>

                          <div className="checklist-item-main">

                            <strong>
                              {item.name}
                            </strong>

                            <span>
                              Responsável:{" "}
                              {getResponsible(
                                item.responsibleId
                              )}
                            </span>

                          </div>

                          <div className="checklist-item-meta">

                            <span>
                              QTD
                            </span>

                            <strong>
                              {item.quantity}
                            </strong>

                          </div>

                          <div
                            className={`checklist-equipment-status ${
                              item.status ===
                              "OK"
                                ? "ok"
                                : item.status ===
                                  "Manutenção"
                                ? "maintenance"
                                : "unavailable"
                            }`}
                          >
                            {item.status}
                          </div>

                        </button>
                      );
                    }
                  )}

                </div>

              </div>
            );
          }
        )}

        {equipment.length === 0 && (

          <div className="checklist-no-equipment">

            <PackageCheck
              size={38}
            />

            <strong>
              Inventário vazio
            </strong>

            <span>
              Cadastre equipamentos
              antes de montar o
              checklist do show.
            </span>

          </div>

        )}

      </section>

    </div>
  );
}

function ShowChecklist(props: ShowChecklistProps) {
  return <ShowChecklistContent key={props.showId} {...props} />;
}

export default ShowChecklist;