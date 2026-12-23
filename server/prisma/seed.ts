import "dotenv/config";

import { createAccount } from "../src/auth/account";
import { CONSENT_VERSION, IS_PRODUCTION } from "../src/auth/config";
import { hashPassword } from "../src/auth/crypto";
import { prisma } from "../src/lib/prisma";

/**
 * Cria uma conta de demonstração com uma banda fictícia, para abrir o
 * app já com dados. Só para desenvolvimento: a senha é pública.
 * Rodar de novo não duplica nada.
 */
const DEMO_EMAIL = "demo@stagemanager.test";
const DEMO_PASSWORD = "demo-stagemanager";

function daysFromNow(days: number) {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

async function main() {
  if (IS_PRODUCTION) {
    throw new Error("O seed de demonstração não roda em produção.");
  }

  const existing = await prisma.user.findUnique({
    where: { email: DEMO_EMAIL },
  });

  if (existing) {
    console.log(`Conta de demonstração já existe: ${DEMO_EMAIL}`);
    return;
  }

  const { band } = await createAccount({
    name: "Banda Demo",
    email: DEMO_EMAIL,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    emailVerified: true,
    consentVersion: CONSENT_VERSION,
  });
  const bandId = band.id;

  const songs = await prisma.song.createManyAndReturn({
    data: [
      { title: "Luzes da Avenida", bpm: 128, key: "Em", duration: 222 },
      { title: "Último Trem", bpm: 96, key: "G", duration: 251 },
      { title: "Maré Alta", bpm: 140, key: "Am", duration: 198 },
      { title: "Sinal Aberto", bpm: 110, key: "D", duration: 235 },
      {
        title: "Quase Domingo",
        bpm: 82,
        key: "C",
        duration: 274,
        status: "Ensaiando",
      },
    ].map((song) => ({
      artist: "Banda Demo",
      tuning: "Padrão",
      ...song,
      bandId,
    })),
  });

  const [bass, drums] = await prisma.bandMember.createManyAndReturn({
    data: [
      { name: "Ana Ribeiro", role: "Baixo", bandId },
      { name: "Leo Matos", role: "Bateria", bandId },
      { name: "Bia Nunes", role: "Teclado", status: "Convidado", bandId },
    ],
  });

  const equipment = await prisma.equipment.createManyAndReturn({
    data: [
      {
        name: "Amplificador de baixo",
        category: "Backline",
        responsibleId: bass.id,
        bandId,
      },
      {
        name: "Kit de pratos",
        category: "Bateria",
        responsibleId: drums.id,
        bandId,
      },
      { name: "Cabo P10", category: "Cabos", quantity: 8, bandId },
      {
        name: "Microfone de voz",
        category: "Microfones",
        quantity: 3,
        status: "Manutenção",
        bandId,
      },
    ],
  });

  const show = await prisma.show.create({
    data: {
      name: "Festival de Verão",
      venue: "Praça Central",
      city: "Niterói",
      date: daysFromNow(12),
      showTime: "21:00",
      loadIn: "16:00",
      soundcheck: "17:30",
      duration: 60,
      status: "Confirmado",
      bandId,
      setlists: {
        create: {
          name: "Setlist — Festival de Verão",
          bandId,
          songs: {
            create: songs.slice(0, 4).map((song, index) => ({
              songId: song.id,
              position: index + 1,
            })),
          },
        },
      },
      checklistItems: {
        create: equipment
          .slice(0, 2)
          .map((item) => ({ equipmentId: item.id })),
      },
    },
  });

  await prisma.show.create({
    data: {
      name: "Noite Autoral",
      venue: "Casa do Som",
      city: "Rio de Janeiro",
      date: daysFromNow(-20),
      showTime: "22:00",
      duration: 45,
      status: "Realizado",
      bandId,
    },
  });

  console.log(`Conta criada: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`Próximo show: ${show.name}`);
}

main()
  .catch((error) => {
    console.error("Erro ao executar o seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
