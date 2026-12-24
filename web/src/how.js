import { shell, step } from "./ui.js";
const STEPS = [
  ["launch", "Launch a token on Flap", "The token is created with its own reward vault. The team names its insider wallets for everyone to see."],
  ["tax", "Trading fills the pot", "A share of the tax on every trade goes to the vault in BNB. It can only leave as rewards."],
  ["rules", "The team sets a limit", "It is the most one wallet can get. Once a drop opens, nobody can change it."],
  ["seal", "Rewards go out sealed", "Amounts are encrypted in the browser. The contract checks the limit without ever seeing a number. Anything over it pays 0."],
  ["open", "You open yours", "Sign once and your amount appears for you alone. When the drop closes, both totals open to everyone."],
];

const DETAIL = [
  "Flap creates the token and its trading pool in one transaction, and calls Unlit's factory to create the vault. Nobody can upgrade the vault, and BNB can only leave it as rewards.",
  "Flap sends the tax to the vault as BNB. Anyone can press the button that turns it into private BNB, which can only be sent on as rewards.",
  "The limit is stored in the contract when the drop opens. The insider list is locked until the drop closes, and nobody can be taken off it.",
  "A reward that is refused looks exactly like one that was paid: same steps, same traces onchain. So a refusal tells the public nothing.",
  "A drop needs at least 3 paid holders before it can close. With fewer, the total would give individual amounts away.",
];
const SEES = [
  ["Which wallets were paid", "Yes", "Yes", "Yes"], ["The limit per wallet", "Yes", "Yes", "Yes"], ["Your amount", "Yes", "Yes", "No"], ["Other people's amounts", "No", "Yes", "No"],
  ["Total and insider total", "When it closes", "Yes", "When it closes"],
];
export function how() {
  shell("how", "public", `<main class="page how"><h1>How Unlit works</h1><p>Follow one reward from a trade to your wallet. No technical knowledge needed.</p>
    <ol class="trail">${STEPS.map(([a, t, x], i) => `<li><img src="/art/${a}.webp" loading="lazy" alt=""><div><h2>${t}</h2><p>${x}</p><p class="deep">${DETAIL[i]}</p></div></li>`).join("")}</ol>
    ${step("Who sees what", "The same drop, seen by three different people.", `<div class="tablebox"><table><thead><tr><td></td><th scope="col">You</th><th scope="col">The team</th><th scope="col">Everyone</th></tr></thead><tbody>${SEES.map(([h, ...c]) => `<tr><th scope="row">${h}</th>${c.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`)}
    ${step("What each part does", "Three tools, one job each. Take one away and something leaks.", `<dl class="parts">
      <div><dt>Flap launches the token</dt><dd>It pays trading tax into the vault. Without it, the team would have to fund rewards by hand, and could simply stop.</dd></div>
      <div><dt>Zama hides the amounts</dt><dd>It lets the contract add and compare encrypted numbers. Without it, the limit could only be checked by showing every amount.</dd></div>
      <div><dt>Nym hides where you are</dt><dd>It mixes your requests with other people's. Without it, the servers that answer you could tie your wallet to your IP address.</dd></div></dl>`)}
    ${step("What it can't do", "Good to know before you rely on it.", `<ul><li>It can't catch an insider the team didn't name. Each drop page points out paid wallets that look unusual, but those are hints.</li><li>Your wallet still shows up as paid. Only the amount is private.</li><li>Turning private BNB back into normal BNB makes that amount public.</li><li>The team can see every amount it sent.</li></ul>`)}
    <div class="row" style="margin-top:44px"><a class="btn main" href="#/rewards">Look at a real drop</a><a class="btn" href="#/launch">Rehearse a launch</a></div></main>`);
}
