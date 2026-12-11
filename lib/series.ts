import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";

const DIR = path.join(process.cwd(), "content", "how-to-visualize");

export type Post = { slug: string; order: number; title: string; description: string; html: string; minutes: number };

function parse(file: string): Post {
  const raw = fs.readFileSync(path.join(DIR, file), "utf8");
  const order = parseInt(file.slice(0, 2), 10);
  const slug = file.replace(/^\d+-/, "").replace(/\.md$/, "");
  const title = raw.match(/^# (.+)$/m)![1].trim();
  // Drop the title and the metadata block above the first rule; the body follows it.
  const body = raw.slice(raw.indexOf("\n---\n") + 5).trim();
  const firstPara = body.split("\n\n").find((p) => p && !p.startsWith("#"))!;
  const description = firstPara.replace(/[*_`]/g, "").slice(0, 200).trim();
  const words = body.split(/\s+/).length;
  return { slug, order, title, description, html: marked.parse(body, { async: false }) as string, minutes: Math.max(3, Math.round(words / 220)) };
}

export function allPosts(): Post[] {
  return fs.readdirSync(DIR).filter((f) => /^\d+-.+\.md$/.test(f)).sort().map(parse);
}
export function getPost(slug: string): Post | undefined {
  return allPosts().find((p) => p.slug === slug);
}
