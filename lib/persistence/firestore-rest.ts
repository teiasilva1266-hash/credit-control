import type {
  AccountData,
  AccountRepository,
  AccountSnapshot,
  SavedAccount,
  VersionedAccountWrite,
} from "./contracts";
import { requireAccountData, requireExpectedVersion, requireOwnerId, requireFirestoreDocumentSize } from "./validation";

type FirestoreDocument = {
  name?: string;
  updateTime?: string;
  fields?: {
    data?: { stringValue?: string };
    version?: { integerValue?: string };
    backupOwner?: { stringValue?: string };
    transferredOut?: { booleanValue?: boolean };
  };
};

export class FirestoreConflictError extends Error {
  constructor(message = "A conta foi alterada em outro dispositivo. Atualize e tente novamente.") {
    super(message);
    this.name = "FirestoreConflictError";
  }
}

export type FirestoreRestOptions = {
  projectId: string;
  getAccessToken: () => Promise<string>;
  fetchImpl?: typeof fetch;
  databaseId?: string;
};

const initialEnvelope = (data: AccountData, ownerId: string) => ({
  fields: {
    data: { stringValue: requireFirestoreDocumentSize(JSON.stringify(data)) },
    version: { integerValue: "0" },
    backupOwner: { stringValue: ownerId },
    transferredOut: { booleanValue: false },
  },
});

/**
 * Firestore REST account repository.
 *
 * The caller must provide a server-side Google OAuth access-token supplier.
 * Never pass a browser token supplier or a service-account private key from
 * client code. This adapter is intentionally not wired into production routes.
 */
export class FirestoreRestAccountRepository implements AccountRepository {
  private readonly projectId: string;
  private readonly getAccessToken: () => Promise<string>;
  private readonly fetchImpl: typeof fetch;
  private readonly databaseId: string;

  constructor(options: FirestoreRestOptions) {
    if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(options.projectId)) {
      throw new Error("FIREBASE_PROJECT_ID inválido.");
    }
    this.projectId = options.projectId;
    this.getAccessToken = options.getAccessToken;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.databaseId = options.databaseId ?? "(default)";
  }

  private documentUrl(ownerId: string): string {
    const uid = requireOwnerId(ownerId);
    return `https://firestore.googleapis.com/v1/projects/${this.projectId}/databases/${encodeURIComponent(this.databaseId)}/documents/accounts/${encodeURIComponent(uid)}`;
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.getAccessToken();
    if (!token?.trim()) throw new Error("Token de serviço Firestore indisponível.");
    return this.fetchImpl(url, {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...init.headers,
      },
      cache: "no-store",
    });
  }

  private decode(doc: FirestoreDocument): AccountSnapshot {
    const fields = doc.fields ?? {};
    const raw = fields.data?.stringValue;
    if (typeof raw !== "string") throw new Error("Documento Firestore sem dados válidos.");
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { throw new Error("Dados Firestore corrompidos."); }
    const version = Number(fields.version?.integerValue);
    if (!Number.isSafeInteger(version) || version < 0) throw new Error("Versão Firestore inválida.");
    const owner = fields.backupOwner?.stringValue;
    return {
      data: requireAccountData(parsed),
      version,
      backupOwner: owner ? requireOwnerId(owner) : "",
    };
  }

  async get(ownerId: string): Promise<AccountSnapshot | null> {
    const response = await this.request(this.documentUrl(ownerId));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Falha ao consultar Firestore (${response.status}).`);
    const snapshot = this.decode(await response.json() as FirestoreDocument);
    return { ...snapshot, backupOwner: snapshot.backupOwner || requireOwnerId(ownerId) };
  }

  async createIfAbsent(ownerId: string, initialData: AccountData): Promise<AccountSnapshot> {
    const uid = requireOwnerId(ownerId);
    const existing = await this.get(uid);
    if (existing) return existing;
    const url = this.documentUrl(uid) + "?currentDocument.exists=false";
    const response = await this.request(url, {
      method: "PATCH",
      body: JSON.stringify(initialEnvelope(requireAccountData(initialData), uid)),
    });
    if (response.ok) return this.decode(await response.json() as FirestoreDocument);
    if (response.status === 409 || response.status === 400) {
      const raced = await this.get(uid);
      if (raced) return raced;
    }
    throw new Error(`Falha ao criar conta Firestore (${response.status}).`);
  }

  async save(write: VersionedAccountWrite): Promise<SavedAccount> {
    const ownerId = requireOwnerId(write.ownerId);
    const expectedVersion = requireExpectedVersion(write.expectedVersion);
    const current = await this.get(ownerId);
    if (!current) throw new FirestoreConflictError("A conta ainda não existe no Firestore.");
    if (current.version !== expectedVersion) throw new FirestoreConflictError();
    const currentResponse = await this.request(this.documentUrl(ownerId));
    if (!currentResponse.ok) throw new Error("Não foi possível confirmar a versão atual no Firestore.");
    const latest = await currentResponse.json() as FirestoreDocument;
    if (!latest.updateTime) throw new Error("Firestore não retornou updateTime; gravação cancelada.");
    if (Number(latest.fields?.version?.integerValue) !== expectedVersion) throw new FirestoreConflictError();
    const nextVersion = expectedVersion + 1;
    if (!Number.isSafeInteger(nextVersion)) throw new Error("Limite de versões atingido.");
    const data = requireAccountData(write.data);
    const raw = requireFirestoreDocumentSize(JSON.stringify(data));
    const url = this.documentUrl(ownerId)
      + "?updateMask.fieldPaths=data&updateMask.fieldPaths=version"
      + "&currentDocument.updateTime=" + encodeURIComponent(latest.updateTime);
    const response = await this.request(url, {
      method: "PATCH",
      body: JSON.stringify({
        fields: {
          data: { stringValue: raw },
          version: { integerValue: String(nextVersion) },
        },
      }),
    });
    if (response.status === 409 || response.status === 400) throw new FirestoreConflictError();
    if (!response.ok) throw new Error(`Falha ao salvar no Firestore (${response.status}).`);
    return { data, version: nextVersion };
  }

  async wasTransferredOut(ownerId: string): Promise<boolean> {
    const snapshot = await this.get(ownerId);
    if (!snapshot) return false;
    const response = await this.request(this.documentUrl(ownerId));
    if (!response.ok) throw new Error("Não foi possível verificar a titularidade da conta.");
    const doc = await response.json() as FirestoreDocument;
    return doc.fields?.transferredOut?.booleanValue === true;
  }

  async getBackupOwner(ownerId: string): Promise<string> {
    const snapshot = await this.get(ownerId);
    return snapshot?.backupOwner || requireOwnerId(ownerId);
  }
}
