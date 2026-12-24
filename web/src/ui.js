// Shared page parts.
import * as chain from "./chain.js";
import { nym, wanted } from "./nym.js";
import { connect, account } from "./wallets.js";

export const $ = (q, el = document) => el.querySelector(q);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const app = $("#app");
const cube = (y, a, b, c) => `<path d="M60 ${y} 84 ${y + 13} 60 ${y + 26} 36 ${y + 13}Z" fill="${a}"/><path d="M36 ${y + 13} 60 ${y + 26}V${y + 45}L36 ${y + 32}Z" fill="${b}"/><path d="M84 ${y + 13} 60 ${y + 26}V${y + 45}L84 ${y + 32}Z" fill="${c}"/>`;
const LOGO = `<a class="logo" href="#/" aria-label="Unlit, home"><svg aria-hidden="true" viewBox="26 8 68 106">${cube(13, "#FFD02E", "#E0AE12", "#B98B05")}${cube(63, "#0B4D38", "#0F6B4D", "#07382A")}</svg>unlit</a>`;
// The line pattern on every card, like the ones that make banknotes hard to copy.
const ROSE = Array.from({ length: 9 }, (_, k) => "M" + Array.from({ length: 41 }, (_, i) => { const t = (i / 20) * Math.PI, r = (62 + 14 * Math.sin(6 * t + k * 0.7)) * (1 - k * 0.055); return `${(125 + r * Math.cos(t)).toFixed(0)} ${(150 + r * Math.sin(t)).toFixed(0)}`; }).join(" L") + "Z").join("");
export const rose = `<svg class="rose" aria-hidden="true" viewBox="40 65 170 170"><use href="#rose"/></svg>`;
/** A reward card. Text must already be safe HTML. look: "" sealed, "lit" opened, "no" refused. */
export const card = (who, big, note = "", look = "") => `<div class="rc ${look}">${rose}<span class="who">${who}</span><span><strong class="big">${big}</strong>${note ? `<span class="small">${note}</span>` : ""}</span></div>`;
export const tx = (h) => `<a href="${chain.EXPLORER}/tx/${h}" target="_blank" rel="noreferrer">See it on the explorer</a>`;
export const addr = (a) => `<a href="${chain.EXPLORER}/address/${a}" target="_blank" rel="noreferrer">${chain.short(a)}</a>`;
export const view = { visit: 0, clean: null };
export const REPO = "https://github.com/Boluson-sei/unlit";
export const intro = (title, text) => `<h1>${title}</h1><p class="lead">${text}</p>`;
export const step = (title, text, body, look = "edge") => `<section class="pan ${look} do"><h2>${title}</h2>${text ? `<p>${text}</p>` : ""}${body}</section>`;

export function shell(here, body) {
  view.clean?.(); view.clean = null;
  const at = (p) => (here === p ? ' aria-current="page"' : "");
  const link = (p, href, text) => `<a href="${href}"${at(p)}>${text}</a>`, b = chain.base(), v = chain.vault();
  const links = `${link("how", "#/how", "How it works")}${link("rewards", `${b}rewards`, "My reward")}${link("project", `${b}project`, "Run a drop")}${link("launch", "#/launch", "Launch a token")}${link("privacy", "#/privacy", "Privacy")}`;
  app.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><path id="rose" d="${ROSE}" fill="none" stroke="currentColor"/></defs></svg>
    <header class="w top">${LOGO}<nav class="links" aria-label="Main">${links}</nav>
    <button class="btn ink" data-connect>${chain.wallet.address ? chain.short(chain.wallet.address) : `Connect<span class="long">&nbsp;wallet</span>`}</button><details class="menu"><summary><svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true"><path d="M1 2h18M1 8h18M1 14h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg><span>Menu</span></summary><nav aria-label="Main">${links}</nav></details></header>
    <main>${body}</main>
    <footer class="foot"><div class="w"><div><p class="big">Private rewards. Public rules.</p><p>Runs on BNB testnet with test money. The contracts have not been audited.</p></div>
    <nav aria-label="More"><a href="${REPO}" target="_blank" rel="noreferrer">Code on GitHub</a>${v ? `<a href="${chain.EXPLORER}/address/${v.vault}" target="_blank" rel="noreferrer">Vault contract</a>` : ""}<a href="#/privacy" data-nym></a></nav></div></footer>`;
  nymLine();
  $("[data-connect]").onclick = () => (chain.wallet.address ? account() : connect());
  $(".menu").onclick = (e) => { if (e.target.closest("a")) $(".menu").open = false; };
}
/** Runs one action: locks its button, shows progress, always ends in a clear message. */
export async function act(btn, busy, fn, say) {
  const label = btn.textContent, tell = say;
  btn.disabled = true; btn.textContent = busy;
  try { await fn(tell); } catch (e) { console.error(e); tell(esc(chain.explain(e)), true); }
  finally { if (btn.isConnected) { btn.disabled = false; if (btn.textContent === busy) btn.textContent = label; } }
}

/** The footer always says whether the private connection is on. */
export function nymLine() {
  const el = $("[data-nym]"); if (!el) return;
  el.textContent = !wanted() ? "Private connection: off" : { on: "Private connection: on", connecting: "Private connection: connecting", failed: "Private connection: failed", off: "Private connection: ready" }[nym.state];
}
