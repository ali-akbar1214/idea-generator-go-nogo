export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return "";
  }
  const configured = window.__CONFIG__?.API_BASE_URL;
  if (!configured || typeof configured !== "string") {
    return "";
  }
  return configured.trim().replace(/\/+$/, "");
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}
