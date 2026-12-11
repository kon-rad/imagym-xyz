import type { MetadataRoute } from "next";
import { allPosts } from "../lib/series";

export const dynamic = "force-static";
const BASE = "https://imagym.xyz";
const LAST = new Date("2026-12-12");

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/blog", "/blog/how-to-visualize", "/contact", "/privacy", "/terms"];
  const posts = [...allPosts("series"), ...allPosts("guides")].map((p) => p.href);
  return [...pages, ...posts].map((path) => ({ url: BASE + (path === "/" ? "" : path), lastModified: LAST }));
}
