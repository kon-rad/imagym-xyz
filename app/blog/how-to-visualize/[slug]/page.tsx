import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostView, postMetadata } from "../../../../components/PostView";
import { allPosts, getPost } from "../../../../lib/series";

export const dynamicParams = false;
export function generateStaticParams() {
  return allPosts("series").map((p) => ({ slug: p.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getPost((await params).slug, "series");
  return post ? postMetadata(post) : {};
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const post = getPost((await params).slug, "series");
  if (!post) notFound();
  return <PostView post={post} />;
}
