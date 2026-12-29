import { getCollection } from 'astro:content';
import { byNewest, tagSlug } from '../lib/site';

function escapeXml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function GET(context) {
  const site = context.site ?? new URL('https://naft.ing');
  const postsEn = byNewest(await getCollection('posts'));
  const postsRu = byNewest(await getCollection('postsRu'));

  const entries = [
    { path: '/' },
    { path: '/about/' },
    { path: '/blog/' },
    { path: '/tags/' },
    { path: '/jxl-blind-test/' },
    { path: '/ru/' },
    { path: '/ru/about/' },
    { path: '/ru/blog/' },
    { path: '/ru/tags/' },
  ];

  for (const post of postsEn) {
    entries.push({
      path: `/posts/${post.slug}/`,
      lastmod: post.data.pubDate.toISOString().slice(0, 10),
    });
  }

  for (const post of postsRu) {
    entries.push({
      path: `/ru/posts/${post.slug}/`,
      lastmod: post.data.pubDate.toISOString().slice(0, 10),
    });
  }

  const enTags = new Set(postsEn.flatMap((p) => p.data.tags ?? []).map(tagSlug));
  for (const tag of enTags) {
    entries.push({ path: `/tags/${tag}/` });
  }

  const ruTags = new Set(postsRu.flatMap((p) => p.data.tags ?? []).map(tagSlug));
  for (const tag of ruTags) {
    entries.push({ path: `/ru/tags/${tag}/` });
  }

  const urls = entries
    .map(({ path, lastmod }) => {
      const loc = escapeXml(new URL(path, site).toString());
      return lastmod
        ? `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`
        : `  <url><loc>${loc}</loc></url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
