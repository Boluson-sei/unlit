import { shell, card, intro } from "./ui.js";
const STEPS = [
  ["sun", "Launch a token on Flap", "The token is created with its own reward vault. The team names its insider wallets for everyone to see.",
    "Flap creates the token and its trading pool in one transaction, and calls Unlit's factory to create the vault. Nobody can upgrade the vault, and BNB can only leave it as rewards.",
    `<div class="slip fit"><strong style="font-size:34px;letter-spacing:-.05em">HARBOR</strong><div class="line"><span>Tax on each trade</span><strong>5%</strong></div><div class="line"><span>Goes to</span><strong>Reward vault</strong></div></div>`],
  ["green", "Trading fills the pot", "A share of the tax on every trade goes to the vault in BNB. It can only leave as rewards.",
    "Anyone can press the button that turns the tax into private BNB.",
    `<div class="fit"><div class="bars">${[12, 22, 31, 43, 56, 68, 82, 100].map((h) => `<i style="height:${h}%"></i>`).join("")}</div><div class="line"><span>Pot after 10 rounds of trades</span><strong style="white-space:nowrap">0.0324 BNB</strong></div></div>`],
  ["mint", "The team sets a limit", "It is the most one wallet can get. Once a drop opens, nobody can change it.",
    "The insider list is locked until the drop closes, and nobody can be taken off it.",
    `<div class="fit"><div class="line" style="font-size:20px"><span>Limit per wallet</span><strong>0.10 BNB</strong></div><div class="knobline"><i></i></div><p style="font-size:17px;font-weight:600;margin:0">Locked while the drop is open</p></div>`],
  ["blue", "Rewards go out sealed", "Amounts are encrypted in the browser. The contract checks the limit without ever seeing a number. Anything over it pays 0.",
    "A refused reward looks exactly like a paid one from outside: same steps, same traces onchain. So it tells the public nothing.",
    `<div class="three">${["0xb5…20f", "0x4c…e71", "0xd1…4b5"].map((w) => card(w, "Sealed")).join("")}</div>`],
  ["dark", "You open yours", "Sign once and your amount appears on your screen. When the drop closes, both totals open to everyone.",
    "A drop needs at least 3 paid holders before it can close. With fewer, the total would give individual amounts away.",
    card("Your reward", "0.084 BNB", "", "lit solo")],
];
const SEES = [["Which wallets were paid", "Yes", "Yes", "Yes"], ["The limit per wallet", "Yes", "Yes", "Yes"], ["Your amount", "Yes", "Yes", "No"], ["Other people's amounts", "No", "Yes", "No"], ["Total and insider total", "After close", "Yes", "After close"]];
const yn = (x) => `<span class="yn ${x === "Yes" ? "y" : x === "No" ? "n" : ""}">${x}</span>`;
export function how() {
  shell("how", `<section class="w pg" style="padding-bottom:40px">${intro("How Unlit works", "Follow one reward from a trade to your wallet. No technical knowledge needed.")}
      <ol class="trail">${STEPS.map(([look, t, x, deep, art], i) => `<li><div class="pan ${look}"${look === "green" ? ' style="background:var(--g);color:#fff"' : ""} aria-hidden="true">${art}</div><div><span class="num">${i + 1}</span><h2>${t}</h2><p>${x}</p><p class="deep">${deep}</p></div></li>`).join("")}</ol></section>
    <section class="w" style="padding-top:clamp(20px,5vw,60px);padding-bottom:clamp(60px,7vw,90px)"><h2>Who sees what</h2><div class="tablebox" style="margin-top:28px"><table class="sees"><thead><tr><td></td><th scope="col">You</th><th scope="col">The team</th><th scope="col">Everyone</th></tr></thead><tbody>${SEES.map(([h, ...c]) => `<tr><th scope="row">${h}</th>${c.map((x, i) => `<td data-in="${["You", "The team", "Everyone"][i]}">${yn(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
    <section class="band mint"><div class="w"><h2>Three tools, one job each</h2><dl class="parts">
      <div><dt>Flap launches the token</dt><dd>It pays trading tax into the vault. Without it, the team would have to fund rewards by hand, and could simply stop.</dd></div>
      <div><dt>Zama hides the amounts</dt><dd>It lets the contract add and compare encrypted numbers. Without it, the limit could only be checked by showing every amount.</dd></div>
      <div><dt>Nym hides where you are</dt><dd>It mixes your requests with other people's. Without it, the servers that answer you could tie your wallet to your IP address.</dd></div></dl></div></section>
    <section class="w pg two" style="gap:30px 70px;min-height:0"><div><h2>What it can't do</h2><p class="lead">Good to know before you rely on it.</p><div class="row" style="margin-top:28px"><a class="btn main" href="#/rewards">Look at a real drop</a><a class="btn" href="#/launch">Rehearse a launch</a></div></div>
      <ul class="plain" style="font-size:18px"><li>It can't catch an insider the team didn't name. Each drop page points out paid wallets that look unusual, but those are hints.</li><li>Your wallet still shows up as paid. Only the amount is private.</li><li>Turning private BNB back into normal BNB makes that amount public.</li><li>The team can see every amount it sent.</li></ul></section>`);
}
