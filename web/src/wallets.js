// The wallet menu: every wallet in this browser, plus ways to get one or open the site in a phone wallet.
import * as chain from "./chain.js";
import { $, esc } from "./ui.js";

const phone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
const site = () => location.origin + location.pathname, enc = encodeURIComponent;
const GET = [
  ["io.rabby", "Rabby", "https://rabby.io"], ["io.metamask", "MetaMask", "https://metamask.io/download"], ["com.okex.wallet", "OKX Wallet", "https://web3.okx.com/download"],
  ["com.trustwallet.app", "Trust Wallet", "https://trustwallet.com/browser-extension"],
];
const OPEN = [
  ["MetaMask", () => `https://link.metamask.io/dapp/${site().replace(/^https?:\/\//, "")}`],
  ["OKX Wallet", () => `https://web3.okx.com/download?deeplink=${enc(`okx://wallet/dapp/url?dappUrl=${enc(site())}`)}`],
  ["Trust Wallet", () => `https://link.trustwallet.com/open_url?coin_id=20000714&url=${enc(site())}`],
];
const face = (name, icon) => (/^data:image\//.test(icon || "") ? `<img src="${esc(icon)}" alt="">` : `<i aria-hidden="true">${esc(name[0])}</i>`);

function dialog(html) {
  const d = document.createElement("dialog"); d.className = "sheet"; d.setAttribute("aria-labelledby", "sheet-title");
  d.innerHTML = `<div class="sheet-in"><button class="x" data-x aria-label="Close"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 4 16 16M16 4 4 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>${html}</div>`;
  document.body.append(d); d.showModal();
  d.onclick = (e) => { if (e.target === d || e.target.closest("[data-x]")) d.close(); };
  return d;
}

/** Opens the menu. Resolves when a wallet is connected or the menu is closed. */
export function connect() {
  return new Promise((resolve) => {
    const d = dialog(`<h2 id="sheet-title">Connect a wallet</h2><div data-body></div><p class="status" role="status"></p>`), say = (m, bad) => { const s = $(".status", d); s.textContent = m; s.classList.toggle("bad", !!bad); };
    const draw = () => {
      const have = chain.wallets(), ids = new Set(have.map((w) => w.id)), mobile = phone();
      const missing = mobile ? OPEN.map(([n, u]) => [n, u(), "Open in app"]) : GET.filter(([id]) => !ids.has(id)).map(([, n, u]) => [n, u, "Install"]);
      $("[data-body]", d).innerHTML = `${have.length ? `<ul class="wallets">${have.map((w, i) => `<li><button data-w="${i}">${face(w.name, w.icon)}<span>${esc(w.name)}</span><small>Found</small></button></li>`).join("")}</ul>` : `<p>${mobile ? "Open Unlit inside your wallet app." : "There's no wallet in this browser. If you have one in another browser, open Unlit there, or add one here."}</p>`}
        ${have.length && mobile ? "" : `${have.length ? `<p class="small">Don't see yours?</p>` : ""}<ul class="wallets more">${missing.map(([n, u, t]) => `<li><a href="${u}" target="_blank" rel="noreferrer">${face(n)}<span>${n}</span><small>${t}</small></a></li>`).join("")}</ul>`}
        <div class="row"><button class="btn" data-copy>Copy site link</button>${have.length ? "" : `<button class="btn" data-again>Look again</button>`}</div><p class="small">Any browser wallet that supports BNB testnet works. You can look around without one.</p>`;
      d.querySelectorAll("[data-w]").forEach((b) => (b.onclick = async () => {
        const w = have[b.dataset.w]; d.querySelectorAll("[data-w]").forEach((x) => (x.disabled = true)); say(`Approve the connection in ${w.name}.`);
        try { await chain.connectTo(w); d.close(); }
        catch (e) { console.error(e); if (chain.wallet.address) return d.close(); say(e?.code === -32002 ? `${w.name} already has a request open. Open it and approve.` : chain.explain(e), true); d.querySelectorAll("[data-w]").forEach((x) => (x.disabled = false)); }
      }));
      $("[data-copy]", d).onclick = async () => { try { await navigator.clipboard.writeText(location.href); say("Link copied."); } catch { say(location.href); } };
      const again = $("[data-again]", d); if (again) again.onclick = () => { chain.lookForWallets(); setTimeout(() => { draw(); if (!chain.wallets().length) say("Still no wallet here. After installing one, reload this page."); }, 300); };
    };
    draw(); const stop = chain.onFound(draw);
    d.addEventListener("close", () => { stop(); d.remove(); resolve(); });
  });
}

/** The connected wallet: copy, switch or disconnect. */
export function account() {
  const a = chain.wallet.address, d = dialog(`<h2 id="sheet-title">Your wallet</h2><p class="mono">${a}</p><p>Connected with ${esc(chain.wallet.name || "your wallet")} on BNB testnet.</p>
    <div class="row"><button class="btn" data-copy>Copy address</button><a class="btn" href="${chain.EXPLORER}/address/${a}" target="_blank" rel="noreferrer">See it on the explorer</a></div>
    <div class="row"><button class="btn" data-switch>Use another wallet</button><button class="btn" data-off>Disconnect</button></div><p class="status" role="status"></p>`);
  d.addEventListener("close", () => d.remove());
  $("[data-copy]", d).onclick = async () => { try { await navigator.clipboard.writeText(a); $(".status", d).textContent = "Address copied."; } catch { $(".status", d).textContent = "Copying is blocked here. Select the address above."; } };
  $("[data-off]", d).onclick = () => { d.close(); chain.disconnect(); };
  $("[data-switch]", d).onclick = () => { d.close(); connect(); };
}
