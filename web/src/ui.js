// Shared page parts.
import * as chain from "./chain.js";
import { nym, wanted } from "./nym.js";
import { connect, account } from "./wallets.js";

export const $ = (q, el = document) => el.querySelector(q);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const app = $("#app");
const LOGO = `<a class="logo" href="#/" aria-label="Unlit, home"><svg class="mark" aria-hidden="true" viewBox="0 0 120 120"><rect width="120" height="120" rx="27"/><path d="M60 13 84 26 60 39 36 26Z" fill="#FFD65C"/><path d="M36 26 60 39V58L36 45Z" fill="#E2AA26"/><path d="M84 26 60 39V58L84 45Z" fill="#B88214"/><path d="M60 63 84 76 60 89 36 76Z" fill="#F3D5E3"/><path d="M36 76 60 89V109L36 96Z" fill="#C795AC"/><path d="M84 76 60 89V109L84 96Z" fill="#94607A"/></svg><span>unl<i>ı<svg aria-hidden="true" viewBox="0 0 40 46"><path d="M20 0 40 11 20 22 0 11Z" fill="#FFD65C"/><path d="M0 11 20 22V46L0 35Z" fill="#E2AA26"/><path d="M40 11 20 22V46L40 35Z" fill="#A87210"/></svg></i>t</span></a>`;
export const tx = (h) => `<a href="${chain.EXPLORER}/tx/${h}" target="_blank" rel="noreferrer">See it on the explorer</a>`;
export const addr = (a) => `<a href="${chain.EXPLORER}/address/${a}" target="_blank" rel="noreferrer">${chain.short(a)}</a>`;
export const view = { city: null, visit: 0 };
export const REPO = "https://github.com/Boluson-sei/unlit";
/** A page heading with a live 3D scene beside it. */
export const head = (title, text, label) => `<div class="head"><div><h1>${title}</h1><p>${text}</p></div><div class="vig"><canvas role="img" aria-label="${label}"></canvas></div></div>`;
export const step = (title, text, body) => `<section class="step"><div><h2>${title}</h2><p>${text}</p></div><div class="do">${body}</div></section>`;

export function shell(here, tone, body) {
  document.body.dataset.tone = tone;
  view.clean?.(); view.clean = null; view.city?.destroy(); view.city = null;
  const at = (p) => (here === p ? ' aria-current="page"' : "");
  const link = (p, href, text) => `<a href="${href}"${at(p)}>${text}</a>`, b = chain.base(), v = chain.vault();
  app.innerHTML = `<header class="top">${LOGO}<nav aria-label="Main">${link("how", "#/how", "How it works")}${link("rewards", `${b}rewards`, "My reward")}${link("project", `${b}project`, "Run a drop")}${link("launch", "#/launch", "Launch a token")}${link("privacy", "#/privacy", "Privacy")}</nav>
    <button class="btn" data-connect>${chain.wallet.address ? chain.short(chain.wallet.address) : "Connect wallet"}</button></header>${body}
    <footer class="end"><div><p class="big">Private rewards, public rules.</p><p>Runs on BNB testnet with test money. The contracts have not been audited.</p></div>
    <nav aria-label="More">${link("how", "#/how", "How it works")}<a href="#/launch">Launch a token</a><a href="${REPO}" target="_blank" rel="noreferrer">Code on GitHub</a>${v ? `<a href="${chain.EXPLORER}/address/${v.vault}" target="_blank" rel="noreferrer">Vault contract</a>` : ""}<a href="#/privacy" data-nym></a></nav></footer>`;
  nymLine();
  $("[data-connect]").onclick = () => (chain.wallet.address ? account() : connect());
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
