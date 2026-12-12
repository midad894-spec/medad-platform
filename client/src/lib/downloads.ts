export function appDownloadUrl(url: string | null | undefined, filename?: string) {
  if (!url) return "";
  if (!url.startsWith("/manus-storage/")) return url;
  const params = new URLSearchParams({ download: "1" });
  if (filename) params.set("filename", filename);
  return `${url}${url.includes("?") ? "&" : "?"}${params.toString()}`;
}
