// Generates the PWA icons from an inline SVG: node scripts/make-icons.mjs
import sharp from "sharp";
const icon = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${pad ? 0 : 112}" fill="#0f766e"/>
<g transform="translate(256 270) scale(${pad ? 0.72 : 0.9}) translate(-256 -270)">
<path d="M96 250 L256 120 L416 250" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M136 230 V400 H376 V230" fill="none" stroke="#fff" stroke-width="34" stroke-linejoin="round"/>
<circle cx="210" cy="285" r="30" fill="#fdba74"/><circle cx="302" cy="285" r="30" fill="#fff"/>
<path d="M160 392 c0-50 22-72 50-72 s50 22 50 72z" fill="#fdba74"/><path d="M252 392 c0-50 22-72 50-72 s50 22 50 72z" fill="#fff"/>
</g></svg>`;
const og = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#0f766e"/>
<text x="600" y="300" font-family="sans-serif" font-size="96" font-weight="700" fill="#fff" text-anchor="middle">Roomie TW</text>
<text x="600" y="400" font-family="sans-serif" font-size="44" fill="#ccfbf1" text-anchor="middle">Find your next flatmate in Taiwan</text></svg>`;
const out = "public/icons";
await sharp(Buffer.from(icon(false))).resize(192).png().toFile(`${out}/icon-192.png`);
await sharp(Buffer.from(icon(false))).resize(512).png().toFile(`${out}/icon-512.png`);
await sharp(Buffer.from(icon(true))).resize(512).png().toFile(`${out}/icon-maskable-512.png`);
await sharp(Buffer.from(icon(true))).resize(180).png().toFile(`${out}/apple-touch-icon.png`);
await sharp(Buffer.from(icon(false))).resize(48).png().toFile(`${out}/favicon-48.png`);
await sharp(Buffer.from(og)).png().toFile(`${out}/og.png`);
console.log("icons done");
