// Draws assets/stats.svg (repos, stars, downloads, top languages) for the profile README.
// Runs inside the Download stats workflow, so it needs no third-party image service.
import { readFileSync, writeFileSync } from "node:fs";

const USER = "mcozcan";
const headers = { Accept: "application/vnd.github+json", "User-Agent": "profile-card" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const get = async (url) => {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

const repos = (await get(`https://api.github.com/users/${USER}/repos?type=owner&per_page=100`)).filter((r) => !r.fork && !r.private);
const stars = repos.reduce((s, r) => s + r.stargazers_count, 0);
const langs = {};
for (const r of repos) {
  const l = await get(`https://api.github.com/repos/${USER}/${r.name}/languages`);
  for (const [k, v] of Object.entries(l)) langs[k] = (langs[k] || 0) + v;
}
const SKIP = new Set(["HTML", "CSS", "Blade", "SCSS", "JavaScript"]); // markup and vendored web libraries drown out the real code
const top = Object.entries(langs).filter(([k]) => !SKIP.has(k)).sort((a, b) => b[1] - a[1]).slice(0, 6);
const sum = top.reduce((a, [, v]) => a + v, 0) || 1;
let downloads = 0;
try { downloads = JSON.parse(readFileSync("stats/summary.json", "utf8")).total || 0; } catch {}

const COLORS = { Rust: "#dea584", "C#": "#9b6cff", Swift: "#ff7a59", Python: "#4f9bff", PHP: "#8892bf", JavaScript: "#f7df1e", "C++": "#f34b7d", C: "#9aa4b2", HTML: "#e34c26", CSS: "#a56cf7", Blade: "#f7523f", TypeScript: "#3178c6" };
const fmt = (n) => n.toLocaleString("en-US");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const tile = (x, label, value) => `
  <text x="${x}" y="78" fill="#e6edf7" font-size="30" font-weight="700">${fmt(value)}</text>
  <text x="${x}" y="100" fill="#8b9bb4" font-size="13">${label}</text>`;

let bar = "", legend = "", x = 0;
const W = 700;
top.forEach(([name, v], i) => {
  const w = Math.max(4, Math.round((v / sum) * W));
  bar += `<rect x="${24 + x}" y="152" width="${Math.min(w, W - x)}" height="10" fill="${COLORS[name] || "#6b7a90"}"/>`;
  x += w;
  const col = i % 3, row = Math.floor(i / 3);
  legend += `
  <circle cx="${32 + col * 232}" cy="${190 + row * 26}" r="5" fill="${COLORS[name] || "#6b7a90"}"/>
  <text x="${44 + col * 232}" y="${195 + row * 26}" fill="#c3cfe2" font-size="13">${esc(name)} <tspan fill="#8b9bb4">${((v / sum) * 100).toFixed(1)}%</tspan></text>`;
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="748" height="260" viewBox="0 0 748 260" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#101a33"/><stop offset="1" stop-color="#0b1020"/></linearGradient>
  <clipPath id="c"><rect x="24" y="152" width="${W}" height="10" rx="5"/></clipPath></defs>
  <rect width="748" height="260" rx="14" fill="url(#g)" stroke="#22304f"/>
  <text x="24" y="34" fill="#7fb2ff" font-size="12" font-weight="700" letter-spacing="1.4">GITHUB · ${USER.toUpperCase()}</text>
  ${tile(24, "public repositories", repos.length)}${tile(264, "stars earned", stars)}${tile(480, "app downloads", downloads)}
  <text x="24" y="136" fill="#7fb2ff" font-size="12" font-weight="700" letter-spacing="1.4">TOP LANGUAGES</text>
  <g clip-path="url(#c)">${bar}</g>${legend}
</svg>
`;
writeFileSync("assets/stats.svg", svg);
console.log({ repos: repos.length, stars, downloads, top });
