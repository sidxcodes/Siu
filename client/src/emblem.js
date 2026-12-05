// Draws a small machine as SVG: gears, a dial and orbiting ideas. No images, every project gets its own.
const HUES = {
  copper: ["#A04A1E", "#D7814F", "#EDBB98", "#F8E4D3"],
  steel: ["#3E5A72", "#7F9AB0", "#BCCBD7", "#E4EBF1"],
  brass: ["#8E6A2C", "#C49C55", "#E2CC9C", "#F5ECD6"],
  teal: ["#2F6B6A", "#6FA3A0", "#B1D0CC", "#DFEEEB"],
};
const f = (n) => n.toFixed(1);
const pt = (a, r) => `${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`;

// A gear outline with n teeth, outer radius r and tooth depth d
function gear(n, r, d) {
  const s = (Math.PI * 2) / n, b = r - d;
  let p = `M${pt(-s * 0.3, b)}`;
  for (let i = 0; i < n; i++) {
    const a = i * s;
    p += `L${pt(a - s * 0.17, r)}L${pt(a + s * 0.17, r)}L${pt(a + s * 0.3, b)}A${b} ${b} 0 0 1 ${pt(a + s * 0.7, b)}`;
  }
  return p + "Z";
}

export function emblem({ teeth = 12, rings = 3, hue = "copper", stand = true } = {}) {
  const c = HUES[hue] || HUES.copper;
  let i = 0;
  const part = (cls, body) => `<g class="part ${cls}" style="--i:${i++}">${body}</g>`;
  let out = "";
  // The orbit: three small ideas circling the machine
  if (rings >= 4) out += part("orbit", `<circle r="102" fill="none" stroke="${c[0]}" stroke-opacity=".3" stroke-dasharray="3 7"/>${[0, 2.1, 4.2].map((a, k) => `<circle cx="${f(Math.cos(a) * 102)}" cy="${f(Math.sin(a) * 102)}" r="${k ? 4 : 6}" fill="${k ? c[1] : c[0]}"/>`).join("")}`);
  // The big gear with lightening holes
  const holes = Array.from({ length: 5 }, (_, k) => { const a = (k * Math.PI * 2) / 5 - Math.PI / 2; return `<circle cx="${f(Math.cos(a) * 46)}" cy="${f(Math.sin(a) * 46)}" r="12.5" fill="${c[3]}" stroke="${c[0]}" stroke-opacity=".3" stroke-width=".8"/>`; }).join("");
  out += part("cw", `<path d="${gear(teeth, 92, 12)}" fill="${c[2]}" stroke="${c[0]}" stroke-opacity=".45" stroke-width=".9"/><circle r="70" fill="none" stroke="${c[0]}" stroke-opacity=".25" stroke-width=".8"/>${holes}`);
  // A dial of fine ticks, turning the other way
  if (rings >= 2) out += part("ccw slow", Array.from({ length: 48 }, (_, k) => { const a = (k * Math.PI * 2) / 48, l = k % 4 ? 3 : 7; return `<path d="M${pt(a, 77)}L${pt(a, 77 - l)}"/>`; }).join("").replace(/<path /g, `<path stroke="${c[0]}" stroke-opacity=".45" stroke-width="1" `));
  // A small gear in the middle
  if (rings >= 3) out += part("ccw", `<path d="${gear(Math.max(6, Math.round(teeth * 0.6)), 31, 7)}" fill="${c[1]}" stroke="${c[0]}" stroke-opacity=".5" stroke-width=".8"/>`);
  out += part("hub", `<circle r="12" fill="#1B2A41"/><circle r="4.5" fill="${c[2]}"/>`);

  // In the hero the machine stands on a circuit trace, like a chip on a board
  const base = stand ? `<g class="stand" fill="none" stroke="#4A6274" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M0 96V150L-22 172V250"/></g>
    <g class="pad" style="--x:0px;--y:128px"><path d="M0 0H30L42 -12" fill="none" stroke="#4A6274" stroke-width="2"/><circle cx="42" cy="-12" r="6" fill="${c[1]}" stroke="#4A6274" stroke-width="1.5"/></g>
    <g class="pad" style="--x:-22px;--y:206px"><path d="M0 0H-32L-42 10" fill="none" stroke="#4A6274" stroke-width="2"/><circle cx="-42" cy="10" r="6" fill="${c[2]}" stroke="#4A6274" stroke-width="1.5"/></g>
    <g class="pad" style="--x:-22px;--y:250px"><rect x="-26" y="0" width="52" height="10" rx="2" fill="#1B2A41"/></g>` : "";
  return `<svg class="emblem" viewBox="${stand ? "-110 -110 220 372" : "-108 -108 216 216"}" aria-hidden="true">${base}<g class="head">${out}</g></svg>`;
}
