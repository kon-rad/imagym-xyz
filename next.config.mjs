/** @type {import('next').NextConfig} */
// Static export: the site is one prerendered page served by Caddy on the droplet (see deploy.sh).
// The images in public/ are already sized WebP, so the image optimizer is off.
export default { output: "export", images: { unoptimized: true } };
