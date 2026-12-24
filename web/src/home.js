import * as chain from "./chain.js";
import KNOWN from "./deployed.json";
import { $, addr, shell, view, card, rose } from "./ui.js";

// One sample drop, seen as a normal airdrop and with Unlit. "hot" amounts draw attention.
const DROP = [["0xb5…20f", "0.084", 84, "Big reward, easy target", "hot"], ["0x4c…e71", "0.031", 31, "", ""], ["0xd1…4b5", "0.079", 79, "Big reward, easy target", "hot"], ["0x8a…23f", "0.500", 100, "Team's friend, nobody told you", "hot worst"],
  ["0x19…a02", "0.022", 22, "", ""], ["You", "0.084", 84, "Now everyone knows", "hot"], ["0x7e…c3d", "0.046", 46, "", ""]];
const open = DROP.map(([w, a, b, n, k]) => `<div class="r ${k}"><strong>${w}</strong><strong>${a}</strong><i style="width:${b}%"></i><em>${n}</em></div>`).join("");
const sealed = DROP.map(([w, a, , , k]) => { const me = w === "You"; return `<div class="r ${me ? "me" : ""}"><strong>${w}</strong><i></i><strong>${me ? a : "Sealed"}</strong><em>${me ? "The public can't see it" : k.includes("worst") ? "Named insider, same limit" : "Checked, within the limit"}</em></div>`; }).join("");
const arrow = (d) => `<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const tile = (look, title, text, body) => `<section class="pan tile ${look}"><div><h3>${title}</h3><p>${text}</p></div>${body}</section>`;

export function home() {
  const v = view.visit, side = (w) => card("Harbor Lights", "Sealed", w); let lit = false, timer;
  shell("", `<section class="hero"><div class="w"><h1>Private rewards. Public rules.</h1><p class="lead">Token airdrops where the public can't see what you got, but anyone can check that the team kept to its limit.</p><div class="row"><button class="btn main" data-flip></button><a class="btn" href="#/launch">Launch a token</a></div></div>
      <div class="fan">${side("0xb5…20f")}${side("0xea…53a")}<button class="rc mine" data-card aria-label="Your sample reward card. Press to open or seal it.">${rose}<span class="who">Your reward</span><span><strong class="big"></strong><span class="small"></span></span></button>${side("0xd1…4b5")}${side("0x8a…23f")}</div><div class="swipe"><button data-go="-1" aria-label="Previous card">${arrow("M12 4 6 10l6 6")}</button><span>Swipe to see all 5 cards</span><button data-go="1" aria-label="Next card">${arrow("M8 4l6 6-6 6")}</button></div></section>
    <section class="strip"><div class="w"><span class="what">What everyone can check on this sample drop</span><span>Limit <strong>0.10 BNB</strong></span><span>Wallets paid <strong>169</strong></span><span>Total <strong>8.31 BNB</strong></span><span>To insiders <strong>0.06 BNB</strong></span></div></section>
    <section class="w sec"><div class="duel-head"><h2 style="max-width:12em">Normal airdrops show everything</h2><p>Drag the line across the same drop. On the left, anyone can see who got rich. On the right, they can't.</p></div>
      <div class="duel"><div class="a"><div class="cap">Normal airdrop</div>${open}</div><div class="b"><div class="cap">With Unlit</div>${sealed}</div>
        <input type="range" min="0" max="100" value="50" aria-label="Compare a normal airdrop with Unlit"><div class="bar" aria-hidden="true"><div class="knob"><svg width="28" height="20" viewBox="0 0 28 20"><path d="M9 3 2 10l7 7M19 3l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div></div></section>
    <section class="w sec last"><h2 style="max-width:14em">The amounts stay sealed. The rules don't.</h2><div class="two" style="margin-top:44px">
      ${tile("dark", "One limit, for everyone", "The contract checks every sealed amount. Ask for too much and you get 0.", `<div class="stack"><div class="line small"><span>0xb5…20f</span><strong>Within the limit, paid</strong></div><div class="meter"><i style="width:84%"></i></div><div class="line small" style="margin-top:8px"><span>Insider asks for 0.50</span><strong style="color:var(--y)">Over the limit, paid 0</strong></div><div class="meter over"></div><div class="small" style="text-align:right">Limit 0.10 BNB</div></div>`)}
      ${tile("sun", "Trading pays for it", "Launch a token on Flap, and its trading tax fills the reward vault. It can only leave as rewards.", `<div class="slip"><div class="line"><span>Traded in our rehearsal</span><strong>0.76 BNB</strong></div><div class="line"><span>Tax on each trade</span><strong>5%</strong></div><div class="line sum"><span>Into the vault</span><strong>+0.0324 BNB</strong></div></div>`)}
      ${tile("mint short", "Insiders are named", "The team lists its own wallets. When a drop closes, everyone sees what they got in total.", `<div class="stack"><div class="line pill"><span>0x8a91…D23F</span><strong>Named insider</strong></div><div class="line pill"><span>Paid to all insiders</span><strong>0 BNB</strong></div></div>`)}
      ${tile("blue short", "Nobody sees where you are", "Opening a reward goes through the Nym mixnet, so servers can't tie your wallet to your IP address.", `<div class="route"><span>You</span><i></i><span class="nym">Nym</span><i></i><span>Server</span></div>`)}</div></section>
    <section class="band mint"><div class="w two live" data-live><div><h2>Real, on BNB testnet</h2><p>Reading the vault.</p></div></div></section>`);
  const draw = () => { const c = $("[data-card]"); c.classList.toggle("lit", lit); $(".big", c).textContent = lit ? "0.084" : "Sealed"; $(".small", c).textContent = lit ? "BNB. The public can't see it." : "Press to open"; $("[data-flip]").textContent = lit ? "Seal it again" : "Open the card"; };
  const flip = () => { clearTimeout(timer); lit = !lit; draw(); };
  $("[data-card]").onclick = $("[data-flip]").onclick = flip; draw(); timer = setTimeout(flip, 1100); // it opens once by itself, unless someone was faster
  const duel = $(".duel"), range = $(".duel input"), cut = (n) => { range.value = n; duel.style.setProperty("--cut", `${range.value}%`); };
  range.oninput = () => cut(range.value); // keyboard
  // Drag from anywhere on the table. A finger moving up or down still scrolls the page.
  let from = null; const at = (e) => { const b = duel.getBoundingClientRect(); cut(((e.clientX - b.left) / b.width) * 100); };
  duel.onpointerdown = (e) => { if (e.button) return; from = { x: e.clientX, moved: false }; if (e.pointerType === "mouse") { duel.setPointerCapture(e.pointerId); at(e); } };
  duel.onpointermove = (e) => { if (!from) return; if (!from.moved && Math.abs(e.clientX - from.x) > 5) { from.moved = true; duel.setPointerCapture(e.pointerId); } if (from.moved) at(e); };
  duel.onpointerup = (e) => { if (from && !from.moved) at(e); from = null; }; duel.onpointercancel = () => (from = null);
  const fan = $(".fan"), mine = $("[data-card]"); if (fan.scrollWidth > fan.clientWidth) fan.scrollLeft = mine.offsetLeft - fan.offsetLeft - (fan.clientWidth - mine.offsetWidth) / 2; // phones start on your card
  document.querySelectorAll(".swipe button").forEach((b) => (b.onclick = () => fan.scrollBy({ left: 215 * b.dataset.go, behavior: "smooth" })));
  view.clean = () => clearTimeout(timer);
  live(v);
}

async function live(v) {
  const el = $("[data-live]"), V = chain.vault(); if (!V) return (el.innerHTML = "<div><h2>Real, on BNB testnet</h2><p>No vault yet.</p></div>");
  try {
    const count = await chain.read("dropCount"); if (v !== view.visit) return;
    if (!count) return (el.innerHTML = `<div><h2>The vault is live on BNB testnet</h2><p>No drops have been sent from it yet.</p><a class="btn main" href="#/project">Run a drop</a></div>`);
    const id = count - 1n, [d, list] = await Promise.all([chain.read("getDrop", [id]), chain.read("walletsOf", [id])]), some = list.slice(0, 5);
    const codes = await Promise.all(some.map((w) => chain.read("amountOf", [id, w]))); if (v !== view.visit) return;
    const sums = V.vault === KNOWN.vault && KNOWN.totals?.[id]; // opened once and final, so the home page doesn't ask Zama again
    const n = list.length, words = ["No", "One", "Two", "Three", "Four", "Five"][n] || n;
    el.innerHTML = `<div><h2>${count === 1n ? "Our first drop is already onchain" : `${count} drops are already onchain`}</h2><p>${count === 1n ? "" : "In the latest, "}${count === 1n ? words : String(words).toLowerCase()} ${n === 1 ? "wallet was" : "wallets were"} paid on BNB testnet. You can see who${d.closed ? ", the limit and the totals" : " and the limit"}. The amounts are sealed codes.</p><a class="btn main" href="#/rewards">Check this drop</a></div>
      <div class="sheetlet"><table><thead><tr><th scope="col">Paid wallet</th><th scope="col">Amount onchain</th></tr></thead><tbody>${some.map((w, i) => `<tr><th scope="row">${addr(w)}</th><td><code class="code">${codes[i].slice(0, 10)}…</code></td></tr>`).join("")}</tbody></table>
      <div class="line">${sums ? `<span>Total <strong>${chain.bnb(BigInt(sums[0]))}</strong></span><span>Insiders <strong>${chain.bnb(BigInt(sums[1]))}</strong></span>` : `<span>Limit <strong>${chain.bnb(d.limit)}</strong></span><span>${n} paid</span>`}</div></div>`;
  } catch (e) { console.error(e); if (v === view.visit) el.innerHTML = "<div><h2>Real, on BNB testnet</h2><p>BNB testnet didn't answer. Reload to try again.</p></div>"; }
}
