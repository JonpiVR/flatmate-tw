// Photo finder agent: posts often link their pictures (Flickr albums, Google Photos, short links) instead of
// embedding them. It finds those links and gets the pictures only where the site allows it:
//   imgur            → direct image files, saved
//   reurl.cc etc.    → one request to see where the short link points (robots.txt allows it)
//   Flickr           → robots.txt blocks crawlers, so only through the official API (FLICKR_API_KEY, free);
//                      without a key the album link is kept and shown as "See photos"
//   Google Photos    → link kept, never scraped
// Result: listing.photos = [{ src } for pictures] + [{ link, site } for albums we only link to].
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { politeFetch, UA } from "./lib.mjs";

const SHORTENERS = /^https?:\/\/(reurl\.cc|bit\.ly|tinyurl\.com|ppt\.cc|goo\.gl(?!\/maps)|lihi\d?\.cc)\//i;

// Photo hosts seen in real PTT posts. Anything here that we can't fetch by the site's rules becomes a link.
const PHOTO_HOSTS = /imgur\.com|flickr\.com|flic\.kr|photos\.app\.goo\.gl|photos\.google\.com|pixnet\.net\/album|postimg\.cc|ibb\.co|imgbb\.com/;
const SITE_NAMES = [[/flickr|flic\.kr/, "Flickr"], [/google|goo\.gl/, "Google Photos"], [/pixnet/, "PIXNET"], [/postimg/, "postimg"], [/ibb\.co|imgbb/, "ImgBB"], [/imgur/, "imgur"]];
const siteName = (u) => SITE_NAMES.find(([re]) => re.test(u))?.[1] ?? new URL(u).hostname;

export function findPhotoLinks(text) {
  return [...new Set(text.match(/https?:\/\/[^\s"'<>）)]+/g) ?? [])].filter((u) => PHOTO_HOSTS.test(u) || SHORTENERS.test(u));
}

/** Where does a short link point? One HEAD request, no page is read. */
async function resolve(url) {
  if (!SHORTENERS.test(url)) return url;
  try {
    await new Promise((r) => setTimeout(r, 3000)); // stay slow on short-link services too
    for (const method of ["HEAD", "GET"]) {
      const res = await fetch(url, { method, redirect: "manual", headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000) });
      const loc = res.headers.get("location");
      if (loc) return new URL(loc, url).href;
    }
    return url;
  } catch {
    return url;
  }
}

async function flickrAlbum(url) {
  const key = process.env.FLICKR_API_KEY;
  const m = url.match(/flickr\.com\/photos\/([^/]+)\/(?:albums|sets)\/(\d+)/);
  if (!key || !m) return null;
  const api = `https://api.flickr.com/services/rest/?method=flickr.photosets.getPhotos&api_key=${key}&photoset_id=${m[2]}&user_id=${encodeURIComponent(m[1])}&extras=url_z&per_page=8&format=json&nojsoncallback=1`;
  const j = JSON.parse(await politeFetch(api));
  return (j.photoset?.photo ?? []).map((p) => p.url_z).filter(Boolean);
}

// The website shows imgur pictures straight from imgur (photos[].src), so by default nothing is downloaded:
// no request per picture. EXPLORER_SAVE_PHOTOS=1 still saves copies under data/explorer/photos.
const SAVE = process.env.EXPLORER_SAVE_PHOTOS === "1";

export async function findPhotos(listing, post, dir, max = 4, { save = SAVE } = {}) {
  const photos = [];
  const links = [];
  const imgur = new Set();
  for (const raw of findPhotoLinks(post.text)) {
    const url = await resolve(raw);
    const im = url.match(/https?:\/\/(?:i\.)?imgur\.com\/([A-Za-z0-9]{5,8})(\.(?:jpe?g|png|webp))?(?:$|[?#])/);
    if (im) { imgur.add(`https://i.imgur.com/${im[1]}${im[2] ?? ".jpg"}`); continue; }
    if (/flickr\.com|flic\.kr/.test(url)) {
      const srcs = await flickrAlbum(url).catch(() => null);
      if (srcs?.length) photos.push(...srcs.slice(0, max).map((src) => ({ src, via: "flickr-api" })));
      else links.push({ link: url, site: "Flickr" });
      continue;
    }
    if (PHOTO_HOSTS.test(url)) links.push({ link: url, site: siteName(url) }); // link only: not scraped
  }
  if (!save) photos.push(...[...imgur].slice(0, max).map((src) => ({ src, via: "imgur" })));
  // imgur pictures are saved only on request (direct image files, allowed)
  for (const [i, src] of (save ? [...imgur].slice(0, max) : []).entries()) {
    try {
      const { buf, type } = await politeFetch(src, { binary: true });
      if (!type.startsWith("image/") || buf.length > 8_000_000) continue;
      const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
      mkdirSync(join(dir, listing.id), { recursive: true });
      const file = join(dir, listing.id, `${i}.${ext}`);
      writeFileSync(file, buf);
      photos.push({ src, file, via: "imgur" });
    } catch (e) {
      console.error(`  photo skipped: ${e.message}`);
    }
  }
  listing.photos = [...photos.slice(0, max), ...links];
  const found = photos.length ? `${photos.length} photos` : links.length ? `${links.length} album link(s), no API key` : "no photos";
  console.log(`  photo finder: ${found}`);
  return listing.photos;
}
