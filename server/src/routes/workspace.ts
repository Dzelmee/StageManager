import express, { Router } from "express";
import type { Request, Response } from "express";

import { prisma } from "../lib/prisma";
import { MAX_INT, isValidId, optionalText } from "../lib/validation";

/**
 * Integrantes, equipamentos, checklist e arquivos técnicos.
 *
 * Montado depois de `requireAuth`: toda consulta filtra pela banda da
 * sessão, e registro de outra banda responde 404.
 */
const router = Router();

const MEMBER_STATUSES = ["Ativo", "Convidado", "Inativo"];
const EQUIPMENT_STATUSES = ["OK", "Manutenção", "Indisponível"];
const FILE_CATEGORIES = [
  "Rider Técnico",
  "Stage Plot",
  "Input List",
  "Patch List",
  "Playback",
  "Iluminação",
  "Outro",
];

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_BAND_BYTES = 200 * 1024 * 1024;

/** Erro de validação: vira a resposta 4xx com a mensagem para a tela. */
class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

type Handler = (request: Request, response: Response) => Promise<void>;

function handle(handler: Handler): Handler {
  return async (request, response) => {
    try {
      await handler(request, response);
    } catch (error) {
      if (error instanceof RequestError) {
        response.status(error.status).json({ error: error.message });
        return;
      }

      throw error;
    }
  };
}

function paramId(request: Request): number {
  const id = Number(request.params.id);

  if (!isValidId(id)) {
    throw new RequestError(400, "ID inválido.");
  }

  return id;
}

function requiredText(value: unknown, label: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new RequestError(400, `${label} é obrigatório.`);
  }

  return limitedText(value, label, max)!;
}

function limitedText(
  value: unknown,
  label: string,
  max: number
): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new RequestError(400, `${label} deve ser um texto.`);
  }

  if (value.trim().length > max) {
    throw new RequestError(
      400,
      `${label} deve ter no máximo ${max} caracteres.`
    );
  }

  return optionalText(value);
}

function oneOf(value: unknown, options: string[], label: string): string {
  if (typeof value !== "string" || !options.includes(value)) {
    throw new RequestError(400, `${label} inválido.`);
  }

  return value;
}

/* INTEGRANTES */

function memberData(body: Record<string, unknown> = {}) {
  return {
    name: requiredText(body.name, "Nome", 80),
    role: requiredText(body.role, "Função", 60),
    email: limitedText(body.email, "E-mail", 254),
    phone: limitedText(body.phone, "Telefone", 40),
    equipment: limitedText(body.equipment, "Equipamento", 120),
    status: oneOf(body.status ?? "Ativo", MEMBER_STATUSES, "Status"),
    notes: limitedText(body.notes, "Observações", 2000),
  };
}

async function findMember(id: number, bandId: number) {
  const member = await prisma.bandMember.findFirst({
    where: { id, bandId },
  });

  if (!member) {
    throw new RequestError(404, "Integrante não encontrado.");
  }

  return member;
}

router.get(
  "/members",
  handle(async (request, response) => {
    response.json(
      await prisma.bandMember.findMany({
        where: { bandId: request.auth!.bandId },
        orderBy: { id: "asc" },
      })
    );
  })
);

router.post(
  "/members",
  handle(async (request, response) => {
    const member = await prisma.bandMember.create({
      data: { ...memberData(request.body), bandId: request.auth!.bandId },
    });

    response.status(201).json(member);
  })
);

router.put(
  "/members/:id",
  handle(async (request, response) => {
    const id = paramId(request);
    const data = memberData(request.body);
    await findMember(id, request.auth!.bandId);

    response.json(await prisma.bandMember.update({ where: { id }, data }));
  })
);

router.delete(
  "/members/:id",
  handle(async (request, response) => {
    const id = paramId(request);
    const member = await findMember(id, request.auth!.bandId);

    // Este vínculo é o que dá acesso ao workspace: sem ele a conta
    // ficaria trancada do lado de fora.
    if (member.userId) {
      throw new RequestError(
        409,
        "Este integrante tem uma conta vinculada. Para removê-lo, exclua a conta no Perfil."
      );
    }

    await prisma.bandMember.delete({ where: { id } });
    response.status(204).send();
  })
);

/* EQUIPAMENTOS */

async function equipmentData(
  body: Record<string, unknown> = {},
  bandId: number
) {
  const quantity = body.quantity ?? 1;

  if (
    !Number.isInteger(quantity) ||
    (quantity as number) < 1 ||
    (quantity as number) > MAX_INT
  ) {
    throw new RequestError(
      400,
      "A quantidade deve ser um inteiro positivo."
    );
  }

  const responsibleId = body.responsibleId ?? null;

  if (responsibleId !== null) {
    if (!isValidId(responsibleId)) {
      throw new RequestError(400, "Responsável inválido.");
    }

    await findMember(responsibleId, bandId);
  }

  return {
    name: requiredText(body.name, "Nome", 120),
    category: requiredText(body.category, "Categoria", 60),
    quantity: quantity as number,
    status: oneOf(body.status ?? "OK", EQUIPMENT_STATUSES, "Status"),
    notes: limitedText(body.notes, "Observações", 2000),
    responsibleId,
  };
}

async function assertEquipment(id: number, bandId: number) {
  const found = await prisma.equipment.count({ where: { id, bandId } });

  if (!found) {
    throw new RequestError(404, "Equipamento não encontrado.");
  }
}

router.get(
  "/equipment",
  handle(async (request, response) => {
    response.json(
      await prisma.equipment.findMany({
        where: { bandId: request.auth!.bandId },
        orderBy: { id: "asc" },
      })
    );
  })
);

router.post(
  "/equipment",
  handle(async (request, response) => {
    const bandId = request.auth!.bandId;
    const data = await equipmentData(request.body, bandId);

    response
      .status(201)
      .json(await prisma.equipment.create({ data: { ...data, bandId } }));
  })
);

router.put(
  "/equipment/:id",
  handle(async (request, response) => {
    const id = paramId(request);
    const bandId = request.auth!.bandId;
    const data = await equipmentData(request.body, bandId);
    await assertEquipment(id, bandId);

    response.json(await prisma.equipment.update({ where: { id }, data }));
  })
);

router.delete(
  "/equipment/:id",
  handle(async (request, response) => {
    const id = paramId(request);
    await assertEquipment(id, request.auth!.bandId);
    await prisma.equipment.delete({ where: { id } });
    response.status(204).send();
  })
);

/* CHECKLIST DO SHOW */

async function assertShow(id: number, bandId: number) {
  const found = await prisma.show.count({ where: { id, bandId } });

  if (!found) {
    throw new RequestError(404, "Show não encontrado.");
  }
}

router.get(
  "/shows/:id/checklist",
  handle(async (request, response) => {
    const showId = paramId(request);
    await assertShow(showId, request.auth!.bandId);

    const items = await prisma.checklistItem.findMany({
      where: { showId },
      orderBy: { equipmentId: "asc" },
    });

    response.json({ equipmentIds: items.map((item) => item.equipmentId) });
  })
);

// Recebe a lista completa de itens marcados e substitui a anterior.
router.put(
  "/shows/:id/checklist",
  handle(async (request, response) => {
    const showId = paramId(request);
    const bandId = request.auth!.bandId;
    const received: unknown = request.body?.equipmentIds;

    if (!Array.isArray(received) || !received.every(isValidId)) {
      throw new RequestError(
        400,
        "Informe equipmentIds: lista de IDs de equipamentos."
      );
    }

    await assertShow(showId, bandId);

    const equipmentIds = [...new Set<number>(received)];
    const owned = await prisma.equipment.count({
      where: { bandId, id: { in: equipmentIds } },
    });

    if (owned !== equipmentIds.length) {
      throw new RequestError(404, "Equipamento não encontrado.");
    }

    await prisma.$transaction([
      prisma.checklistItem.deleteMany({ where: { showId } }),
      prisma.checklistItem.createMany({
        data: equipmentIds.map((equipmentId) => ({ showId, equipmentId })),
        skipDuplicates: true,
      }),
    ]);

    response.json({ equipmentIds });
  })
);

/* ARQUIVOS TÉCNICOS */

async function fileData(body: Record<string, unknown> = {}, bandId: number) {
  const showId = body.showId ?? null;

  if (showId !== null) {
    if (!isValidId(showId)) {
      throw new RequestError(400, "Show inválido.");
    }

    await assertShow(showId, bandId);
  }

  return {
    name: requiredText(body.name, "Nome", 120),
    category: oneOf(body.category, FILE_CATEGORIES, "Tipo de arquivo"),
    notes: limitedText(body.notes, "Observações", 2000),
    showId,
  };
}

async function assertFile(id: number, bandId: number) {
  const found = await prisma.technicalFile.count({ where: { id, bandId } });

  if (!found) {
    throw new RequestError(404, "Arquivo não encontrado.");
  }
}

router.get(
  "/technical-files",
  handle(async (request, response) => {
    response.json(
      await prisma.technicalFile.findMany({
        where: { bandId: request.auth!.bandId },
        orderBy: { id: "asc" },
        omit: { content: true },
      })
    );
  })
);

router.post(
  "/technical-files",
  handle(async (request, response) => {
    const bandId = request.auth!.bandId;
    const data = await fileData(request.body, bandId);

    response.status(201).json(
      await prisma.technicalFile.create({
        data: { ...data, bandId },
        omit: { content: true },
      })
    );
  })
);

router.put(
  "/technical-files/:id",
  handle(async (request, response) => {
    const id = paramId(request);
    const bandId = request.auth!.bandId;
    const data = await fileData(request.body, bandId);
    await assertFile(id, bandId);

    response.json(
      await prisma.technicalFile.update({
        where: { id },
        data,
        omit: { content: true },
      })
    );
  })
);

router.delete(
  "/technical-files/:id",
  handle(async (request, response) => {
    const id = paramId(request);
    await assertFile(id, request.auth!.bandId);
    await prisma.technicalFile.delete({ where: { id } });
    response.status(204).send();
  })
);

// O corpo é o arquivo puro (application/octet-stream) e o nome vem em
// `?fileName=`, o que dispensa um parser de multipart.
router.put(
  "/technical-files/:id/content",
  express.raw({ type: "application/octet-stream", limit: MAX_FILE_BYTES }),
  handle(async (request, response) => {
    const id = paramId(request);
    const bandId = request.auth!.bandId;
    const fileName = requiredText(
      request.query.fileName,
      "Nome do arquivo",
      255
    );
    const content: unknown = request.body;

    if (!Buffer.isBuffer(content) || content.length === 0) {
      throw new RequestError(400, "O arquivo está vazio.");
    }

    await assertFile(id, bandId);

    const used = await prisma.technicalFile.aggregate({
      where: { bandId, id: { not: id } },
      _sum: { size: true },
    });

    if ((used._sum.size ?? 0) + content.length > MAX_BAND_BYTES) {
      throw new RequestError(
        413,
        "O espaço de arquivos da banda (200 MB) acabou. Exclua algum arquivo para continuar."
      );
    }

    response.json(
      await prisma.technicalFile.update({
        where: { id },
        data: {
          fileName,
          size: content.length,
          content: new Uint8Array(content),
        },
        omit: { content: true },
      })
    );
  })
);

router.get(
  "/technical-files/:id/content",
  handle(async (request, response) => {
    const id = paramId(request);
    const file = await prisma.technicalFile.findFirst({
      where: { id, bandId: request.auth!.bandId },
      select: { fileName: true, content: true },
    });

    if (!file?.content) {
      throw new RequestError(404, "Arquivo não encontrado.");
    }

    // Sempre como download e sem tipo: um HTML enviado por alguém nunca
    // é executado na origem do app.
    const fileName = encodeURIComponent(file.fileName ?? "arquivo").replace(
      /['()*]/g,
      (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
    );
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="arquivo"; filename*=UTF-8''${fileName}`
    );
    response.type("application/octet-stream");
    response.send(Buffer.from(file.content));
  })
);

export default router;
