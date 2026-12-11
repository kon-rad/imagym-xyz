import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { allPosts, getPost } from "../../../../lib/series";

const APP_STORE_URL = "https://apps.apple.com/app/imagym-ai-visualization/id6746975853";

export const dynamicParams = false;
export function generateStaticParams() {
  return allPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getPost((await params).slug);
  if (!post) return {};
  const url = `https://imagym.xyz/blog/how-to-visualize/${post.slug}`;
  return {
    title: `${post.title} | Imagym`,
    description: post.description,
    alternates: { canonical: url },
    openGraph: { title: post.title, description: post.description, url, type: "article", images: [`https://imagym.xyz/blog/${post.slug}.jpg`] },
  };
}

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const post = getPost((await params).slug);
  if (!post) notFound();
  const posts = allPosts();
  const i = posts.findIndex((p) => p.slug === post.slug);
  const prev = posts[i - 1], next = posts[i + 1];
  return <><header className="nav shell"><Link className="brand" href="/">IMAGYM</Link><nav aria-label="Primary"><Link href="/#how">How it works</Link><Link href="/blog/how-to-visualize">Blog</Link><Link href="/contact">Contact</Link><a className="button button--small" href={APP_STORE_URL}>Get the app</a></nav></header>
    <main className="article"><Link className="article__back" href="/blog/how-to-visualize">← Back to the practice guide</Link>
      <header><p className="eyebrow">How visualization helps you reach goals</p><h1>{post.title}</h1><p className="article__meta">{post.minutes} minute read · December 12, 2026</p></header>
      <div className="article-hero"><Image src={`/blog/${post.slug}.jpg`} alt="" width={1344} height={768} priority /></div>
      <article className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
      <p className="prose"><a className="button" href={APP_STORE_URL}>Start with one intention</a></p>
      <nav className="series-nav" aria-label="More in this series">
        <h2>More in this series</h2>
        <ul>{posts.map((p) => <li key={p.slug}>{p.slug === post.slug ? <strong>{p.title}</strong> : <Link href={`/blog/how-to-visualize/${p.slug}`}>{p.title}</Link>}</li>)}</ul>
        <p className="series-nav__step">{prev && <Link href={`/blog/how-to-visualize/${prev.slug}`}>← {prev.title}</Link>}{next && <Link href={`/blog/how-to-visualize/${next.slug}`}>{next.title} →</Link>}</p>
      </nav>
    </main>
    <footer className="footer shell"><Link className="brand" href="/">IMAGYM</Link><nav><Link href="/blog/how-to-visualize">Blog</Link><Link href="/contact">Contact</Link><Link href="/">Home</Link></nav><p>Made with intention by <a href="https://x.com/konrad_gnat">Konrad Gnat</a></p></footer></>;
}
