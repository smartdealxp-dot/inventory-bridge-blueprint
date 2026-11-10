// Client for the existing Express inventory API (inventory-core).
// Responses use the envelope { status, message, data } — status !== 200 is an error.

const URL_KEY = "inv_api_url";
const TOKEN_KEY = "inv_token";
const USER_KEY = "inv_user";

export type ApiUser = {
  id: number;
  name: string;
  email: string;
  mobile?: string;
  role?: string; // "Admin" | "Store manager" | "User"
  department?: string;
  status?: number;
  profile?: string;
};

const isBrowser = () => typeof window !== "undefined";

export function getApiUrl(): string {
  const saved = isBrowser() ? localStorage.getItem(URL_KEY) : null;
  const env = (import.meta.env["VITE_INVENTORY_API_URL"] as string | undefined) ?? "";
  return (saved || env).replace(/\/+$/, "");
}
export function setApiUrl(url: string) {
  localStorage.setItem(URL_KEY, url.trim().replace(/\/+$/, ""));
}
export function getToken() {
  return isBrowser() ? localStorage.getItem(TOKEN_KEY) : null;
}
export function getStoredUser(): ApiUser | null {
  if (!isBrowser()) return null;
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) ?? "null");
  } catch {
    return null;
  }
}
export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(
  path: string,
  opts: { method?: string; body?: unknown; query?: Record<string, string | number | undefined> } = {},
): Promise<T> {
  const base = getApiUrl();
  if (!base) throw new ApiError("Set your API address on the sign-in page first.", 0);
  const qs = opts.query
    ? "?" +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join("&")
    : "";
  const token = getToken();
  const res = await fetch(`${base}${path}${qs}`, {
    method: opts.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  let json: { status?: number; message?: string; data?: unknown };
  try {
    json = await res.json();
  } catch {
    throw new ApiError(`Server returned ${res.status}`, res.status);
  }
  const status = json.status ?? res.status;
  if (status === 401 && isBrowser()) clearSession();
  if (status !== 200) throw new ApiError(json.message || `Request failed (${status})`, status);
  return json.data as T;
}

export async function login(email: string, password: string) {
  const data = await api<ApiUser & { token: string }>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  const { token, ...user } = data;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

/** Fetch every row from a paginated list endpoint ({ rows, total }). */
export async function listAll<T = Record<string, unknown>>(path: string, query: Record<string, string> = {}) {
  const per = 500;
  let page = 1;
  const out: T[] = [];
  for (;;) {
    const d = await api<{ rows: T[]; total: number }>(path, { query: { ...query, page, per_page: per } });
    out.push(...(d.rows ?? []));
    if (out.length >= (d.total ?? 0) || !(d.rows ?? []).length) break;
    page++;
  }
  return out;
}

export function roleFromApi(role?: string): "admin" | "store_manager" | "user" {
  const r = (role ?? "").toLowerCase();
  if (r === "admin") return "admin";
  if (r.includes("store")) return "store_manager";
  return "user";
}
