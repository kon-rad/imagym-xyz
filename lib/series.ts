import fs from "node:fs";
import path from "node:path";
import { marked } from "marked";

export type Kind = "series" | "guides";
export type Post = { kind: Kind; slug: string; order: number; title: string; description: string; html: string; minutes: number; href: string };

const DIRS: Record<Kind, string> = { series: "how-to-visualize", guides: "guides" };

function parse(kind: Kind, file: string): Post {
  const raw = fs.readFileSync(path.join(process.cwd(), "content", DIRS[kind], file), "utf8");
  const order = parseInt(file.slice(0, 2), 10);
  const slug = file.replace(/^\d+-/, "").replace(/\.md$/, "");
  const title = raw.match(/^# (.+)$/m)![1].trim();
  // Series files carry a metadata block between the title and the first rule; guides go straight from title to body.
  const afterTitle = raw.slice(raw.indexOf("\n", raw.indexOf("# ")) + 1);
  const body = (kind === "series" ? afterTitle.slice(afterTitle.indexOf("\n---\n") + 5) : afterTitle).trim();
  const paras = body.split("\n\n").filter((p) => p && !p.startsWith("#"));
  const firstPara = paras.find((p) => p.length >= 80) ?? paras[0];
  const description = firstPara.replace(/[*_`]/g, "").slice(0, 200).trim();
  const words = body.split(/\s+/).length;
  const href = kind === "series" ? `/blog/how-to-visualize/${slug}` : `/blog/${slug}`;
  return { kind, slug, order, title, description, html: marked.parse(body, { async: false }) as string, minutes: Math.max(2, Math.round(words / 220)), href };
}

export function allPosts(kind: Kind = "series"): Post[] {
  const dir = path.join(process.cwd(), "content", DIRS[kind]);
  return fs.readdirSync(dir).filter((f) => /^\d+-.+\.md$/.test(f)).sort().map((f) => parse(kind, f));
}
export function getPost(slug: string, kind: Kind = "series"): Post | undefined {
  return allPosts(kind).find((p) => p.slug === slug);
}
