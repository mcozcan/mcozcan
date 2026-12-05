// Counts release downloads of every public repo of the account and writes shields.io
// endpoint badges to stats/: total.json, <repo>.json, and per platform for ByteBroom
// (bytebroom-mac.json, -windows.json, -linux.json). Run by the Download stats workflow.
import { mkdirSync, writeFileSync } from "node:fs";

const USER = "mcozcan";
const headers = { Accept: "application/vnd.github+json", "User-Agent": "download-stats" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function all(url) {
  const out = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const items = await res.json();
    out.push(...items);
    if (items.length < 100) return out;
  }
}

// Update metadata, not something a person downloads.
const ignored = (name) => /\.sig$|latest\.json$|\.app\.tar\.gz$/i.test(name);
const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
const badge = (label, n, color) => ({ schemaVersion: 1, label, message: short(n), color });

const repos = (await all(`https://api.github.com/users/${USER}/repos?type=owner`)).filter((r) => !r.fork && !r.private);
const perRepo = {};
const assets = {};
for (const r of repos) {
  const releases = await all(`https://api.github.com/repos/${USER}/${r.name}/releases`);
  const list = releases.flatMap((rel) => rel.assets).filter((a) => !ignored(a.name));
  if (!list.length) continue;
  assets[r.name] = list;
  perRepo[r.name] = list.reduce((s, a) => s + a.download_count, 0);
}

const total = Object.values(perRepo).reduce((a, b) => a + b, 0);
mkdirSync("stats", { recursive: true });
writeFileSync("stats/total.json", JSON.stringify(badge("total downloads", total, "22E3FF")));
for (const [name, n] of Object.entries(perRepo)) {
  writeFileSync(`stats/${name.toLowerCase()}.json`, JSON.stringify(badge("downloads", n, "4F7BFF")));
}

const bb = assets.ByteBroom || [];
const count = (re) => bb.filter((a) => re.test(a.name)).reduce((s, a) => s + a.download_count, 0);
writeFileSync("stats/bytebroom-mac.json", JSON.stringify(badge("macOS downloads", count(/\.dmg$/i), "4F7BFF")));
writeFileSync("stats/bytebroom-windows.json", JSON.stringify(badge("Windows downloads", count(/\.(exe|msi)$/i), "0A84FF")));
writeFileSync("stats/bytebroom-linux.json", JSON.stringify(badge("Linux downloads", count(/\.(appimage|deb|rpm)$/i), "FF7A59")));
writeFileSync("stats/summary.json", JSON.stringify({ total, perRepo, updated: new Date().toISOString() }, null, 2));
console.log({ total, perRepo });
