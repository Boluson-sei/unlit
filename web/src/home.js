import { City, sampleCols } from "./city.js";
import { art } from "./iso.js";
import * as chain from "./chain.js";
import { $, addr, shell, view, REPO } from "./ui.js";

const LOOK = {
  holder: "You see your own reward and nobody else's.",
  public: "You can check the limit and the totals. You can never tell who got what.",
  project: "The team sees what it set, but the contract has the last word on the limit.",
};
export const STEPS = [
  ["launch", "Launch a token on Flap", "The token is created with its own reward vault. The team names its insider wallets for everyone to see."],
  ["tax", "Trading fills the pot", "A share of the tax on every trade goes to the vault in BNB. It can only leave as rewards."],
  ["rules", "The team sets a limit", "It is the most one wallet can get. Once a drop opens, nobody can change it."],
  ["seal", "Rewards go out sealed", "Amounts are encrypted in the browser. The contract checks the limit without ever seeing a number. Anything over it pays 0."],
  ["open", "You open yours", "Sign once and your amount appears for you alone. When the drop closes, both totals open to everyone."],
];
const COMPARE = [
  ["Your amount", "Everyone sees it", "Hidden", "Only you and the team see it"],
  ["Limit per wallet", "The team's word", "The team's word", "Fixed by the contract"],
  ["Total paid", "Public", "Hidden", "Public when the drop closes"],
  ["Paid to insiders", "Public, if you know their wallets", "Hidden", "Public total for named insiders"],
];
const FAQ = [
  ["Can the team still cheat?", "It can't go over the limit or change it during a drop. It could leave an insider off the list, and no contract can catch that. But every paid wallet is public, and each drop page points out the ones that look unusual. On tokens launched here, the creator always counts as an insider."],
  ["Who can see my reward?", "You and the team that sent it. It stays private while you hold it as private BNB. If you turn it back into normal BNB, that amount becomes public."],
  ["Is this real money?", "No. Unlit runs on BNB testnet, where BNB has no value. The contracts have not been audited."],
  ["Why does opening a reward take a while?", "Your request goes through Nym first, so the servers that answer it can't see where you are. Connecting takes about 30 seconds, once per visit."],
  ["What do I need to use it?", "To look around, nothing. To open a reward or run a drop, a browser wallet such as Rabby or MetaMask, and a little test BNB."],
];

export function home() {
  let mode = "holder", opened = false, broke = "no", timer, cap = 100; const cols = sampleCols(), v = view.visit;
  shell("", mode, `<main><section class="stage"><canvas role="img"></canvas><div class="say"><h1>Private rewards. Public rules.</h1><p>Token airdrops where nobody sees what you got, and everybody can check that the team didn't cheat.</p>
    <div class="row lead"><a class="btn main" href="#/how">See how it works</a><a class="btn" href="#/launch">Launch a token</a></div></div>
    <div class="foot"><div><p class="note" style="margin-bottom:10px">Try this sample drop as</p><div class="row" role="group" aria-label="Try this sample drop as">
    ${[["holder", "Holder"], ["public", "Public"], ["project", "Team"]].map(([m, t]) => `<button class="btn" data-mode="${m}">${t}</button>`).join("")}</div></div>
    <div class="side"><p class="note" role="status"></p><label class="slide" hidden>Limit per wallet <output></output><input type="range" min="30" max="100" step="5" value="100"></label><button class="btn main" data-go></button><div class="facts"></div></div></div></section>

    <section class="band pink"><div class="in"><h2>Airdrops make you pick between private and fair.</h2>
      <p class="lede">If amounts are public, a big reward makes you a target. If they are hidden, the team can quietly pay its friends the most. Unlit hides the amounts and proves the rules.</p>
      <div class="tablebox"><table class="compare"><thead><tr><td></td><th scope="col">Normal airdrop</th><th scope="col">Fully hidden airdrop</th><th scope="col">Unlit</th></tr></thead><tbody>
      ${COMPARE.map(([h, ...c]) => `<tr><th scope="row">${h}</th>${c.map((x, i) => `<td data-in="${["Normal", "Fully hidden", "Unlit"][i]}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div></section>

    <section class="band sun"><div class="in"><h2>From a trade to your reward</h2>
      <ol class="path">${STEPS.map(([a, t, x]) => `<li>${art[a]()}<h3>${t}</h3><p>${x}</p></li>`).join("")}</ol>
      <a class="btn" href="#/how">Read the details</a></div></section>

    <section class="band pink"><div class="in split"><h2>What keeps it private</h2><div class="who">
      <div><h3>Zama</h3><p>Hides the amounts. The contract checks the limit on encrypted numbers, so not even BNB Chain sees them.</p></div>
      <div><h3>Nym</h3><p>Hides where you are. Requests about your wallet are mixed with other people's before they reach a server.</p></div>
      <div><h3>Flap</h3><p>Launches the token and sends its trading tax to the rewards, without the team in between.</p></div></div></div></section>

    <section class="band plum"><div class="in"><h2>Live on BNB testnet</h2><div data-live><p>Reading the vault.</p></div></div></section>

    <section class="band sun"><div class="in split"><h2>Who it's for</h2><div class="who">
      <div><h3>Holders</h3><p>Get paid without showing the world how much.</p><a href="#/rewards">Find my reward</a></div>
      <div><h3>Teams</h3><p>Reward supporters and prove you didn't favour yourselves.</p><a href="#/launch">Launch a token</a></div>
      <div><h3>Everyone else</h3><p>Check any drop's limit, totals and insiders without a wallet.</p><a href="#/rewards">Look at a drop</a></div></div></div></section>

    <section class="band night"><div class="in split"><h2>Questions</h2><div class="faq">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div></section></main>`);
  const city = (view.city = new City($("canvas"), cols, mode, "Limit 0.10 BNB"));
  const draw = () => {
    document.body.dataset.tone = mode; const L = mode === "project" ? cap : 100, over = cols.filter((c) => c.amount > L).length;
    $(".slide").hidden = mode !== "project" || broke === "trying"; $(".slide output").textContent = `${(L / 1000).toFixed(3)} BNB`; view.city.limitText = `Limit ${(L / 1000).toFixed(3)} BNB`;
    document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    $("canvas").setAttribute("aria-label", `A sample city of ${cols.length} blocks, one per rewarded wallet. ${LOOK[mode]}`);
    $(".side .note").textContent = mode === "holder" ? (opened ? "You got 0.084 BNB. To everyone else, your block looks like the rest." : "One of these blocks is yours. Open it.")
      : mode === "public" ? (broke === "zero" ? "An insider was just refused, and nothing here looks different." : LOOK.public)
      : broke === "trying" ? `The team asks for 0.50 for an insider. The limit is ${L / 1000}.` : broke === "zero" ? "The contract paid 0. Now look at it as the public." : cap < 100 ? (over ? `${over} rewards are over this limit, so they pay 0.` : "Every reward fits under this limit.") : "Move the limit, or try to overpay an insider.";
    const go = $("[data-go]"); go.hidden = mode === "public" || broke === "trying";
    go.textContent = mode === "holder" ? (opened ? "Close it again" : "Open the sample reward") : broke === "zero" ? "Try again" : "Overpay an insider";
    const paid = (c) => ((c.bad && broke !== "no") || c.amount > L ? 0 : c.amount), sum = (f) => (cols.filter(f).reduce((n, c) => n + paid(c), 0) / 1000).toFixed(2);
    $(".facts").innerHTML = `<span>Total <strong>${sum(() => true)} BNB</strong></span><span>Insiders <strong>${sum((c) => c.insider)} BNB</strong></span>`;
    city.setCols(cols.map((c) => (c.me && mode === "holder" && !opened ? { ...c, share: null } : c.bad && broke !== "no" ? { ...c, share: broke === "trying" ? 1 : 0, label: "0 BNB", alert: broke === "trying" ? "Insider asks for 0.50" : "Paid 0" } : mode === "project" ? (c.amount > L ? { ...c, share: 0, label: "0 BNB", over: true } : { ...c, share: c.amount / L }) : c)));
    city.setMode(mode);
  };
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.mode; draw(); }));
  $(".slide input").oninput = (e) => { cap = +e.target.value; draw(); };
  $("[data-go]").onclick = () => {
    if (mode === "holder") { opened = !opened; return draw(); }
    clearTimeout(timer); broke = "trying"; draw(); timer = setTimeout(() => { if (v === view.visit) { broke = "zero"; draw(); } }, 1500);
  };
  draw(); live(v);
}

async function live(v) {
  const el = $("[data-live]"), V = chain.vault(); if (!V) return (el.innerHTML = "<p>No vault yet.</p>");
  try {
    const [count, insiders] = await Promise.all([chain.read("dropCount"), chain.read("insiders")]);
    const drops = await Promise.all(Array.from({ length: Math.min(20, Number(count)) }, (_, i) => chain.read("getDrop", [count - 1n - BigInt(i)])));
    if (v !== view.visit) return;
    const wallets = drops.reduce((n, d) => n + d.holders + d.insiders, 0), last = drops[0];
    const id = count - 1n, some = last ? (await chain.read("walletsOf", [id])).slice(0, 4) : [], sealed = await Promise.all(some.map((w) => chain.read("amountOf", [id, w]))); if (v !== view.visit) return;
    el.innerHTML = `<p class="lede">These numbers come straight from the contract, not from us.</p><dl class="nums">
      <div><dt>${count === 1n ? "Drop" : "Drops"} sent</dt><dd>${count}</dd></div><div><dt>Rewards paid</dt><dd>${wallets}</dd></div>
      <div><dt>Insiders named</dt><dd>${insiders.length}</dd></div>${last ? `<div><dt>Latest limit</dt><dd>${chain.bnb(last.limit)}</dd></div>` : ""}</dl>
      ${some.length ? `<div class="tablebox"><table class="raw"><caption>What the chain really stores for the latest drop</caption><thead><tr><th scope="col">Wallet</th><th scope="col">Amount</th></tr></thead><tbody>${some.map((w, i) => `<tr><th scope="row">${addr(w)}</th><td><code>${sealed[i].slice(0, 26)}…</code></td></tr>`).join("")}</tbody></table></div>` : ""}
      <div class="row">${last ? `<a class="btn main" href="#/rewards">See the latest drop</a>` : ""}<a class="btn" href="${REPO}" target="_blank" rel="noreferrer">Read the code</a></div><p class="small">Vault ${addr(V.vault)}</p>`;
  } catch (e) { console.error(e); if (v === view.visit) el.innerHTML = "<p>BNB testnet didn't answer. Reload to try again.</p>"; }
}
