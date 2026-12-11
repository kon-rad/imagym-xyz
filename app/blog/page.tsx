import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../../components/PostView";
import { allPosts, type Post } from "../../lib/series";

export const metadata: Metadata = { title: "Blog | Imagym", description: "Practical guides and research notes on mental imagery, visualization and reaching your goals.", alternates: { canonical: "https://imagym.xyz/blog" } };

type Item = { href: string; title: string; description: string; thumb: string };
const toItem = (p: Post): Item => ({ href: p.href, title: p.title, description: p.description, thumb: `/blog/thumbs/${p.slug}.jpg` });
const GUIDE: Item = { href: "/blog/how-to-visualize", title: "How to build a useful visualization practice", description: "A practical guide to using Imagym, writing a vivid future scene, and understanding the evidence behind mental imagery practice.", thumb: "/blog/thumbs/how-to-visualize-guide.jpg" };

function Cards({ items }: { items: Item[] }) {
  return <ul className="post-grid">{items.map((p) => <li key={p.href}><Link href={p.href} className="post-card"><Image src={p.thumb} alt="" width={480} height={274} /><span className="post-card__title">{p.title}</span><span className="post-card__desc">{p.description}</span></Link></li>)}</ul>;
}

export default function Blog() {
  return <><SiteHeader />
    <main className="article article--wide"><Link className="article__back" href="/">← Back to Imagym</Link>
      <header><p className="eyebrow">Blog</p><h1>Visualization, with the evidence.</h1><p className="lede">Practical guides for turning one intention into a rehearsal, and a series on what research says about mental imagery and reaching goals.</p></header>
      <section className="post-section"><h2>Start here</h2><Cards items={[GUIDE]} /></section>
      <section className="post-section"><h2>How visualization helps you reach goals</h2><Cards items={allPosts("series").map(toItem)} /></section>
      <section className="post-section"><h2>Practical guides</h2><Cards items={allPosts("guides").map(toItem)} /></section>
    </main>
    <SiteFooter /></>;
}
