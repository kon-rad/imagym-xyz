import Image from "next/image";
import Link from "next/link";
import { allPosts, type Post } from "../lib/series";

const APP_STORE_URL = "https://apps.apple.com/app/imagym-ai-visualization/id6746975853";

export function SiteHeader() {
  return <header className="nav shell"><Link className="brand" href="/">IMAGYM</Link><nav aria-label="Primary"><Link href="/#how">How it works</Link><Link href="/blog">Blog</Link><Link href="/contact">Contact</Link><a className="button button--small" href={APP_STORE_URL}>Get the app</a></nav></header>;
}
export function SiteFooter() {
  return <footer className="footer shell"><Link className="brand" href="/">IMAGYM</Link><nav><Link href="/blog">Blog</Link><Link href="/contact">Contact</Link><Link href="/">Home</Link></nav><p>Made with intention by <a href="https://x.com/konrad_gnat">Konrad Gnat</a></p></footer>;
}

export function PostView({ post }: { post: Post }) {
  const posts = allPosts(post.kind);
  const i = posts.findIndex((p) => p.slug === post.slug);
  const prev = posts[i - 1], next = posts[i + 1];
  const eyebrow = post.kind === "series" ? "How visualization helps you reach goals" : "Practical guide";
  const heading = post.kind === "series" ? "More in this series" : "More practical guides";
  return <><SiteHeader />
    <main className="article"><Link className="article__back" href="/blog">← All posts</Link>
      <header><p className="eyebrow">{eyebrow}</p><h1>{post.title}</h1><p className="article__meta">{post.minutes} minute read · December 12, 2026</p></header>
      <div className="article-hero"><Image src={`/blog/${post.slug}.jpg`} alt="" width={1344} height={768} priority /></div>
      <article className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
      <p className="prose"><a className="button" href={APP_STORE_URL}>Start with one intention</a></p>
      <nav className="series-nav" aria-label={heading}>
        <h2>{heading}</h2>
        <ul>{posts.map((p) => <li key={p.slug}>{p.slug === post.slug ? <strong>{p.title}</strong> : <Link href={p.href}>{p.title}</Link>}</li>)}</ul>
        <p className="series-nav__step">{prev ? <Link href={prev.href}>← {prev.title}</Link> : <span />}{next && <Link href={next.href}>{next.title} →</Link>}</p>
      </nav>
    </main>
    <SiteFooter /></>;
}

export function postMetadata(post: Post) {
  const url = `https://imagym.xyz${post.href}`;
  return {
    title: `${post.title} | Imagym`,
    description: post.description,
    alternates: { canonical: url },
    openGraph: { title: post.title, description: post.description, url, type: "article" as const, images: [`https://imagym.xyz/blog/${post.slug}.jpg`] },
  };
}
