// Limite da coluna Int do banco: acima disso o Prisma falha com 500.
export const MAX_INT = 2_147_483_647;

export function isValidId(value: unknown): value is number {
  const id = value as number;
  return Number.isInteger(id) && id > 0 && id <= MAX_INT;
}

// Texto opcional: tira espaços das pontas e grava vazio como null,
// para " " não aparecer como artista/tom/afinação preenchidos.
export function optionalText(value: string | null | undefined) {
  return value?.trim() || null;
}
