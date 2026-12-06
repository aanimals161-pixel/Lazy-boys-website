/**
 * Minimal Supabase REST client for server-side use.
 *
 * The service-role key stays on the server. Public visitors only talk to our
 * Next.js routes, which keep admin authentication and payment verification in
 * one place. No local database files or runtime filesystem writes are used.
 */

export class SupabaseRequestError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "SupabaseRequestError";
    this.status = status;
    this.code = code;
  }
}

type SupabaseErrorBody = {
  message?: string;
  details?: string;
  code?: string;
};

function config(): { url: string; key: string } {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_KEY ?? "").trim();

  if (!url || !key) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return { url: url.replace(/\/+$/, ""), key };
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  prefer = "return=representation",
): Promise<T> {
  const { url, key } = config();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  headers.set("Prefer", prefer);

  const response = await fetch(`${url}/rest/v1${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    let body: SupabaseErrorBody = {};
    try {
      body = (await response.json()) as SupabaseErrorBody;
    } catch {
      // Keep the HTTP status as the useful error when the body is not JSON.
    }
    const detail = body.details ? ` ${body.details}` : "";
    throw new SupabaseRequestError(
      body.message ? `${body.message}${detail}` : `Supabase request failed (${response.status}).`,
      response.status,
      body.code,
    );
  }

  if (response.status === 204) return [] as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : []) as T;
}

export function eq(column: string, value: string | number): string {
  return `${column}=eq.${encodeURIComponent(String(value))}`;
}

export function selectRows<T>(table: string, filters: string[] = []): Promise<T[]> {
  const query = filters.length ? `?select=*&${filters.join("&")}` : "?select=*";
  return request<T[]>(`/${table}${query}`, { method: "GET" });
}

export function insertRows<T>(table: string, rows: unknown[]): Promise<T[]> {
  return request<T[]>(`/${table}`, {
    method: "POST",
    body: JSON.stringify(rows),
  });
}

export function upsertRows<T>(
  table: string,
  rows: unknown[],
  onConflict: string,
): Promise<T[]> {
  return request<T[]>(
    `/${table}?on_conflict=${encodeURIComponent(onConflict)}`,
    { method: "POST", body: JSON.stringify(rows) },
    "resolution=merge-duplicates,return=representation",
  );
}

export function updateRows<T>(
  table: string,
  filters: string[],
  values: Record<string, unknown>,
  returning = true,
): Promise<T[]> {
  const query = filters.length ? `?${filters.join("&")}` : "";
  return request<T[]>(
    `/${table}${query}`,
    { method: "PATCH", body: JSON.stringify(values) },
    returning ? "return=representation" : "return=minimal",
  );
}

export function deleteRows<T>(table: string, filters: string[]): Promise<T[]> {
  const query = filters.length ? `?${filters.join("&")}` : "";
  return request<T[]>(`/${table}${query}`, { method: "DELETE" }, "return=representation");
}

export function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  return request<T>(
    `/rpc/${encodeURIComponent(fn)}`,
    { method: "POST", body: JSON.stringify(args) },
    "return=representation",
  );
}
