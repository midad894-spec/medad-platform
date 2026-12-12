import { describe, expect, it } from "vitest";
import { buildRobotsTxt, buildSitemapXml, getRequestBaseUrl } from "./seo";

describe("SEO helpers", () => {
  it("builds the public base URL from forwarded proxy headers", () => {
    expect(getRequestBaseUrl({ protocol: "http", headers: { "x-forwarded-proto": "https", "x-forwarded-host": "medad.example" } })).toBe("https://medad.example");
  });

  it("creates robots rules with the actual sitemap URL", () => {
    const robots = buildRobotsTxt("https://medad.example/");
    expect(robots).toContain("Disallow: /admin");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Sitemap: https://medad.example/sitemap.xml");
  });

  it("creates a deduplicated XML sitemap and escapes paths", () => {
    const xml = buildSitemapXml("https://medad.example/", [
      { path: "/" },
      { path: "articles/a&b" },
      { path: "/articles/a&b" },
      { path: "/articles/old", lastmod: "2026-12-10T12:00:00.000Z" },
    ]);
    expect(xml).toContain("<loc>https://medad.example/articles/a&amp;b</loc>");
    expect(xml.match(/<loc>/g)).toHaveLength(3);
    expect(xml).toContain("<lastmod>2026-12-10</lastmod>");
  });
});
