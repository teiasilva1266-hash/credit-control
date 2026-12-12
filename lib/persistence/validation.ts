import type { AccountData } from "./contracts";

export class PersistenceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PersistenceValidationError";
  }
}

/** Firebase UIDs are opaque identifiers; never accept email or display name as a path key. */
export function requireOwnerId(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new PersistenceValidationError("Identificador de usuário inválido.");
  }
  return value;
}

export function requireExpectedVersion(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new PersistenceValidationError("Versão dos dados inválida.");
  }
  return value as number;
}

/**
 * Validates the stable top-level account envelope only. Domain-specific
 * financial validation remains in lib/credit.ts and existing business rules.
 */
export function requireAccountData(value: unknown): AccountData {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new PersistenceValidationError("Dados da conta inválidos.");
  }
  const data = value as Record<string, unknown>;
  for (const key of ["clients", "loans", "payments"]) {
    if (!Array.isArray(data[key])) {
      throw new PersistenceValidationError("Dados da conta incompletos.");
    }
  }
  for (const key of ["agreements", "audit"]) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      throw new PersistenceValidationError("Dados da conta inválidos.");
    }
  }
  return data as AccountData;
}

/** Rejects oversized Firestore documents before any network write is attempted. */
export function requireFirestoreDocumentSize(
  serialized: string,
  maxBytes = 900_000,
): string {
  if (typeof serialized !== "string") {
    throw new PersistenceValidationError("Conteúdo da conta inválido.");
  }
  const bytes = new TextEncoder().encode(serialized).byteLength;
  if (bytes > maxBytes) {
    throw new PersistenceValidationError(
      "A conta excede o limite seguro de tamanho para um documento Firestore.",
    );
  }
  return serialized;
}
