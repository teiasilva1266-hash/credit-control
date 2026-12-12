import type { IncidentRecord, IncidentRepository } from "./contracts";
import { requireOwnerId } from "./validation";

type FirestoreDoc = {
  name?: string;
  updateTime?: string;
  fields?: Record<string, any>;
};

const enc = (value: string) => encodeURIComponent(value);
const value = (v: any): any => {
  if (v === null) return { nullValue: "NULL_VALUE" };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "number" && Number.isInteger(v)) return { integerValue: String(v) };
  if (typeof v === "number") return { doubleValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  throw new Error("Valor Firestore não suportado.");
};
const decode = (v: any): any => {
  if (v?.stringValue !== undefined) return v.stringValue;
  if (v?.integerValue !== undefined) return Number(v.integerValue);
  if (v?.doubleValue !== undefined) return v.doubleValue;
  if (v?.booleanValue !== undefined) return v.booleanValue;
  if (v?.nullValue !== undefined) return null;
  return undefined;
};

export class FirestoreIncidentRepository implements IncidentRepository {
  private readonly root: string;
  private readonly token: () => Promise<string>;
  private readonly fetcher: typeof fetch;

  constructor(options: { projectId: string; getAccessToken: () => Promise<string>; fetchImpl?: typeof fetch }) {
    if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(options.projectId)) throw new Error("Projeto Firebase inválido.");
    this.root = `https://firestore.googleapis.com/v1/projects/${options.projectId}/databases/(default)/documents`;
    this.token = options.getAccessToken;
    this.fetcher = options.fetchImpl ?? fetch;
  }

  private collection(ownerId: string) {
    return `${this.root}/users/${enc(requireOwnerId(ownerId))}/incidents`;
  }

  private async request(url: string, init: RequestInit = {}) {
    const token = await this.token();
    if (!token) throw new Error("Token Firestore indisponível.");
    return this.fetcher(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
      cache: "no-store",
    });
  }

  async record(ownerId: string, incident: Omit<IncidentRecord, "id" | "occurrences" | "firstSeen" | "lastSeen" | "reviewedAt">): Promise<string> {
    if (!/^[a-z]+$/.test(incident.code) || !["tela", "dados", "backups"].includes(incident.area)) throw new Error("Incidente inválido.");
    const status = [0, 401, 403, 409, 500, 502, 503, 504].includes(incident.status) ? incident.status : 0;
    const id = `${incident.code}_${incident.area}_${status}`;
    const url = `${this.collection(ownerId)}/${id}`;
    const current = await this.request(url);
    const now = new Date().toISOString();
    if (current.status === 404) {
      const created = await this.request(url + "?currentDocument.exists=false", {
        method: "PATCH",
        body: JSON.stringify({ fields: {
          id: value(id), code: value(incident.code), area: value(incident.area), status: value(status),
          occurrences: value(1), firstSeen: value(now), lastSeen: value(now), reviewedAt: value(null),
        } }),
      });
      if (created.ok) return id;
      if (created.status !== 409 && created.status !== 400) throw new Error("Falha ao registrar incidente.");
    } else if (!current.ok) throw new Error("Falha ao consultar incidente.");
    const latestResponse = await this.request(url);
    if (!latestResponse.ok) throw new Error("Falha ao confirmar incidente.");
    const latest = await latestResponse.json() as FirestoreDoc;
    if (!latest.updateTime) throw new Error("Versão do incidente indisponível.");
    const fields = latest.fields ?? {};
    const updated = await this.request(url + "?updateMask.fieldPaths=occurrences&updateMask.fieldPaths=lastSeen&updateMask.fieldPaths=reviewedAt&currentDocument.updateTime=" + enc(latest.updateTime), {
      method: "PATCH",
      body: JSON.stringify({ fields: {
        occurrences: value(Number(decode(fields.occurrences) ?? 0) + 1),
        lastSeen: value(now), reviewedAt: value(null),
      } }),
    });
    if (!updated.ok) throw new Error("Falha ao atualizar incidente.");
    return id;
  }

  async list(ownerId: string): Promise<IncidentRecord[]> {
    const parent = `${this.root}/users/${enc(requireOwnerId(ownerId))}`;
    const response = await this.request(this.root + ":runQuery", {
      method: "POST",
      body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId: "incidents" }],
        parent: parent,
        orderBy: [{ field: { fieldPath: "lastSeen" }, direction: "DESCENDING" }],
        limit: 200,
      } }),
    });
    if (!response.ok) throw new Error("Falha ao listar incidentes.");
    const rows = await response.json() as Array<{ document?: FirestoreDoc }>;
    return rows.flatMap(row => {
      const f = row.document?.fields;
      if (!f) return [];
      return [{
        id: String(decode(f.id)), code: String(decode(f.code)), area: decode(f.area),
        status: Number(decode(f.status)), occurrences: Number(decode(f.occurrences)),
        firstSeen: String(decode(f.firstSeen)), lastSeen: String(decode(f.lastSeen)),
        reviewedAt: decode(f.reviewedAt),
      } as IncidentRecord];
    });
  }

  async review(ownerId: string, incidentId: string, expectedLastSeen: string): Promise<boolean> {
    if (!/^[a-z]+_(tela|dados|backups)_\d+$/.test(incidentId)) return false;
    const url = `${this.collection(ownerId)}/${enc(incidentId)}`;
    const response = await this.request(url);
    if (response.status === 404) return false;
    if (!response.ok) throw new Error("Falha ao consultar incidente.");
    const doc = await response.json() as FirestoreDoc;
    if (decode(doc.fields?.lastSeen) !== expectedLastSeen || !doc.updateTime) return false;
    const updated = await this.request(url + "?updateMask.fieldPaths=reviewedAt&currentDocument.updateTime=" + enc(doc.updateTime), {
      method: "PATCH",
      body: JSON.stringify({ fields: { reviewedAt: value(new Date().toISOString()) } }),
    });
    if (updated.status === 409 || updated.status === 400) return false;
    if (!updated.ok) throw new Error("Falha ao revisar incidente.");
    return true;
  }
}
