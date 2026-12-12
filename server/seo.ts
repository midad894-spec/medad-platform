export type SitemapEntry = {
  path: string;
  lastmod?: Date | string | null;
};

function escapeXml(value: string) {
  return value.replace(/[<>&'\"]/g, character => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    '"': "&quot;",
  })[character] ?? character);
}

export function getRequestBaseUrl(req: { headers: Record<string, unknown>; protocol?: string }) {
  const forwardedProto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "https").split(",")[0]?.trim();
  const forwardedHost = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost:3000").split(",")[0]?.trim();
  const protocol = forwardedProto === "http" ? "http" : "https";
  return `${protocol}://${forwardedHost}`;
}

export function buildRobotsTxt(baseUrl: string) {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, "");
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api/",
    "Disallow: /account",
    "Disallow: /learn",
    `Sitemap: ${normalizedBaseUrl}/sitemap.xml`,
    "",
  ].join("\n");
}

export function buildSitemapXml(baseUrl: string, entries: SitemapEntry[]) {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, "");
  const uniqueEntries = new Map<string, SitemapEntry>();
  for (const entry of entries) {
    const path = entry.path.startsWith("/") ? entry.path : `/${entry.path}`;
    if (!uniqueEntries.has(path)) uniqueEntries.set(path, { ...entry, path });
  }
  const urls = Array.from(uniqueEntries.values()).map(entry => {
    const lastmod = entry.lastmod ? new Date(entry.lastmod).toISOString().slice(0, 10) : null;
    return [
      "  <url>",
      `    <loc>${escapeXml(`${normalizedBaseUrl}${entry.path}`)}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      "  </url>",
    ].join("\n");
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
