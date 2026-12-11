import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../../components/PostView";
import { allPosts } from "../../lib/series";

export const metadata: Metadata = { title: "Blog | Imagym", description: "Practical guides and research notes on mental imagery, visualization and reaching your goals.", alternates: { canonical: "https://imagym.xyz/blog" } };

export default function Blog() {
  return <><SiteHeader />
    <main className="article"><Link className="article__back" href="/">← Back to Imagym</Link>
      <header><p className="eyebrow">Blog</p><h1>Visualization, with the evidence.</h1><p className="lede">Practical guides for turning one intention into a rehearsal, and a series on what research says about mental imagery and reaching goals.</p></header>
      <article className="prose">
        <h2>Start here</h2>
        <ul><li><Link href="/blog/how-to-visualize">How to build a useful visualization practice</Link></li></ul>
        <h2>How visualization helps you reach goals</h2>
        <ul>{allPosts("series").map((p) => <li key={p.slug}><Link href={p.href}>{p.title}</Link></li>)}</ul>
        <h2>Practical guides</h2>
        <ul>{allPosts("guides").map((p) => <li key={p.slug}><Link href={p.href}>{p.title}</Link></li>)}</ul>
      </article>
    </main>
    <SiteFooter /></>;
}
