import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Stage, sampleCols } from "./stage.js";
import * as chain from "./chain.js";
import { $, addr, shell, view, REPO } from "./ui.js";
gsap.registerPlugin(ScrollTrigger);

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
// Each part of the story is one state of the same city.
const STORY = [
  { id: "top", mode: "holder", see: { reveal: null, cap: 0, el: 0.6, dist: 1.03 } },
  { id: "public", mode: "public", see: { reveal: 1, cap: 0, el: 0.5, dist: 1.06 }, h: "A normal airdrop shows everyone what you got.", p: "Every amount is public. The biggest winners become targets for scammers." },
  { id: "hidden", mode: "public", see: { reveal: 0, glow: 0, cap: 0, under: 1, el: 0.07, dist: 1.02, y: -0.1 }, h: "Hide it all, and the team can cheat underneath.", p: "Nobody can see it paying its friends far more than you." },
  { id: "limit", mode: "project", see: { reveal: 1, glow: 0, cap: 1, el: 0.42, dist: 1.08 }, h: "Unlit puts one lid on everyone.", p: "The team sets a public limit. The contract checks every amount against it while the numbers stay encrypted with Zama. Ask for more and you get 0." },
  { id: "tax", mode: "project", see: { reveal: 1, glow: 0, cap: 0, coins: 1, el: 0.36, dist: 1.12, y: 0.06 }, h: "Trading pays for the rewards.", p: "Launch a token on Flap, and tax from every trade falls into its reward vault. It can only leave as rewards." },
  { id: "mist", mode: "holder", see: { reveal: null, cap: 0, mist: 1, el: 0.32, dist: 1.06 }, h: "Nobody sees where you are.", p: "Opening a reward goes through the Nym mixnet, so no server can tie your wallet to your IP address." },
];
const REST = { reveal: null, glow: 1, cap: 0, ceil: 1, under: 0, coins: 0, mist: 0, y: 0 };

export function home() {
  const base = sampleCols(), v = view.visit; let at = 0, mode = "holder", opened = false, broke = "no", timer, cap = 100;
  shell("", "holder", `<main><section class="story"><div class="pin"><canvas role="img" aria-label="A city of 169 blocks, one for each rewarded wallet. It changes as you read."></canvas></div>
    <div class="chaps"><div class="chap first" data-at="0"><div class="say"><h1>Private rewards. Public rules.</h1><p>Token airdrops where nobody sees what you got, and everybody can check that the team didn't cheat.</p>
      <div class="row"><button class="btn main" data-try>Try to break it</button><a class="btn" href="#/launch">Launch a token</a></div></div></div>
    ${STORY.slice(1).map((c, i) => `<div class="chap" data-at="${i + 1}"><div class="say"><h2>${c.h}</h2><p>${c.p}</p></div></div>`).join("")}
    <div class="chap last" data-at="${STORY.length}" id="try"><div class="say"><h2>Now try to break it.</h2><p class="hint" role="status"></p>
      <div class="row" role="group" aria-label="Look at this sample drop as">${[["holder", "Holder"], ["public", "Public"], ["project", "Team"]].map(([m, t]) => `<button class="btn" data-mode="${m}">${t}</button>`).join("")}</div>
      <label class="slide" hidden>Limit per wallet <output></output><input type="range" min="30" max="100" step="5" value="100"></label>
      <button class="btn main" data-go></button><div class="facts"></div></div></div></div></section>

    <section class="band pink"><div class="in"><h2>Side by side</h2>
      <div class="tablebox"><table class="compare"><thead><tr><td></td><th scope="col">Normal airdrop</th><th scope="col">Fully hidden airdrop</th><th scope="col">Unlit</th></tr></thead><tbody>
      ${COMPARE.map(([h, ...c]) => `<tr><th scope="row">${h}</th>${c.map((x, i) => `<td data-in="${["Normal", "Fully hidden", "Unlit"][i]}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div></section>

    <section class="band plum"><div class="in duo" data-live><div><h2>Real, on BNB testnet</h2><p>Reading the vault.</p></div></div></section>

    <section class="band sun"><div class="in split"><h2>Questions</h2><div class="faq">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div></section></main>`);

  const narrow = () => innerWidth <= 820, frame = () => (narrow() ? { x: 0, y: -0.2 } : { x: 0.175, y: 0.02 });
  const big = [...base].filter((c) => !c.me).sort((a, b) => b.amount - a.amount).filter((c, i, l) => l.findIndex((o) => Math.abs(o.amount - c.amount) < 1 && Math.hypot(...[base.indexOf(o) - base.indexOf(c)].map((d) => [Math.trunc(d / 13), d % 13]).flat()) < 4) === i).slice(0, 3);
  const secrets = base.filter((c) => c.insider), canvas = $(".pin canvas");
  const story = (i) => base.map((c) => ({ ...c, share: c.me && i === 0 && !opened ? null : c.bad && i === 3 ? 0 : c.share, alert: c.bad && i === 3 ? "Asked for 0.50, paid 0" : null, label: c.me ? (i === 1 ? "You got 0.084 BNB" : "0.084 BNB") : c.label,
    secret: i === 2 && c.insider ? 0.62 + 0.3 * secrets.indexOf(c) / 2 : 0, secretTag: c.bad ? "Team's friend: 0.50 BNB" : null, tag: i === 1 && big.includes(c) ? `${c.who} got ${c.label}` : null }));
  const city = (view.city = new Stage(canvas, story(0), "holder", "Limit 0.10 BNB", { host: $(".story"), rise: true, view: { ...REST, ...STORY[0].see, ...frame() } }));
  const show = (i) => {
    at = i; const last = i === STORY.length; document.querySelectorAll(".chap").forEach((c) => c.classList.toggle("on", +c.dataset.at === i));
    if (last) return play();
    const c = STORY[i], f = frame(); document.body.dataset.tone = c.mode; city.limitText = "Limit 0.10 BNB"; city.setCols(story(i)); city.setMode(c.mode); city.set({ ...REST, ...c.see, x: f.x, y: f.y + (c.see.y || 0) });
  };
  // The sample at the end: look as a holder, the public or the team.
  const play = () => {
    const L = mode === "project" ? cap : 100, over = base.filter((c) => c.amount > L).length, f = frame(), trying = broke === "trying";
    document.body.dataset.tone = mode; document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    $(".slide").hidden = mode !== "project" || trying; $(".slide output").textContent = `${(L / 1000).toFixed(3)} BNB`; city.limitText = `Limit ${(L / 1000).toFixed(3)} BNB`;
    $(".hint").textContent = mode === "holder" ? (opened ? "You got 0.084 BNB. To everyone else, your block looks like the rest." : "One of these blocks is yours. Open it.")
      : mode === "public" ? (broke === "zero" ? "An insider was just refused, and nothing here looks different." : "You can check the limit and the totals. You can never tell who got what.")
      : trying ? `The team asks for 0.50 for an insider. The limit is ${L / 1000}.` : broke === "zero" ? "The contract paid 0. Now look at it as the public." : cap < 100 ? (over ? `${over} rewards are over this limit, so they pay 0.` : "Every reward fits under this limit.") : "Move the limit, or try to overpay an insider.";
    const go = $("[data-go]"); go.hidden = mode === "public" || trying; go.textContent = mode === "holder" ? (opened ? "Close it again" : "Open the sample reward") : broke === "zero" ? "Try again" : "Overpay an insider";
    const paid = (c) => ((c.bad && broke !== "no") || c.amount > L ? 0 : c.amount), sum = (t) => (base.filter(t).reduce((n, c) => n + paid(c), 0) / 1000).toFixed(2);
    $(".facts").innerHTML = `<span>Total <strong>${sum(() => true)} BNB</strong></span><span>Insiders <strong>${sum((c) => c.insider)} BNB</strong></span>`;
    city.setCols(base.map((c) => (c.me && mode === "holder" ? { ...c, share: opened ? c.share : null } : c.bad && broke !== "no" ? { ...c, share: trying ? 1.45 : 0, label: "0 BNB", alert: trying ? "Insider asks for 0.50" : "Paid 0" } : mode === "project" ? (c.amount > L ? { ...c, share: 0, label: "0 BNB", over: true } : { ...c, share: c.amount / L }) : c)));
    city.setMode(mode); city.set({ ...REST, cap: 1, el: 0.56, dist: 1.1, glow: mode === "holder" ? 1 : 0, ...f });
  };
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.mode; play(); }));
  $(".slide input").oninput = (e) => { cap = +e.target.value; play(); };
  const toggle = () => { opened = !opened; at === STORY.length ? play() : show(at); };
  $("[data-go]").onclick = () => { if (mode === "holder") return toggle(); clearTimeout(timer); broke = "trying"; play(); timer = setTimeout(() => { if (v === view.visit) { broke = "zero"; at === STORY.length && play(); } }, 1700); };
  $("[data-try]").onclick = () => $("#try").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  $(".story").onclick = (e) => { if (!e.target.closest("button,a,label") && city.pick()?.me && (at === 0 || (at === STORY.length && mode === "holder"))) toggle(); };
  // Scrolling picks the scene and slowly walks the camera around the city.
  const turn = { a: 0 }, marks = [...document.querySelectorAll(".chap")].map((el, i) => ScrollTrigger.create({ trigger: el, start: "top 55%", end: "bottom 55%", onToggle: (s) => s.isActive && show(i) }));
  const walk = gsap.to(turn, { a: 1, ease: "none", scrollTrigger: { trigger: ".story", start: "top top", end: "bottom bottom", scrub: 0.8 }, onUpdate: () => city.set({ az: 0.785 + turn.a * Math.PI }) });
  view.clean = () => { marks.forEach((m) => m.kill()); walk.scrollTrigger?.kill(); walk.kill(); clearTimeout(timer); };
  $(".chap.first").classList.add("on"); setTimeout(() => { if (v === view.visit && at === 0 && !opened) toggle(); }, 1700);
  live(v);
}

async function live(v) {
  const el = $("[data-live]"), V = chain.vault(), title = "<h2>Real, on BNB testnet</h2>"; if (!V) return (el.innerHTML = `<div>${title}<p>No vault yet.</p></div>`);
  try {
    const [count, insiders] = await Promise.all([chain.read("dropCount"), chain.read("insiders")]);
    const drops = await Promise.all(Array.from({ length: Math.min(20, Number(count)) }, (_, i) => chain.read("getDrop", [count - 1n - BigInt(i)])));
    if (v !== view.visit) return;
    const wallets = drops.reduce((n, d) => n + d.holders + d.insiders, 0), last = drops[0];
    const id = count - 1n, some = last ? (await chain.read("walletsOf", [id])).slice(0, 5) : [], sealed = await Promise.all(some.map((w) => chain.read("amountOf", [id, w]))); if (v !== view.visit) return;
    el.innerHTML = `<div>${title}<p class="lede">Unlit has sent ${count} ${count === 1n ? "drop" : "drops"} with ${wallets} sealed rewards, and ${insiders.length} ${insiders.length === 1 ? "insider is" : "insiders are"} named in public.${last ? ` The latest limit was ${chain.bnb(last.limit)}.` : ""}</p>
      <div class="row">${last ? `<a class="btn main" href="#/rewards">Check the latest drop</a>` : ""}<a class="btn" href="${REPO}" target="_blank" rel="noreferrer">Read the code</a></div><p class="small">Vault ${addr(V.vault)}</p></div>
      ${some.length ? `<div class="slip"><h3>What the chain stores</h3><table class="raw"><thead><tr><th scope="col">Wallet</th><th scope="col">Amount</th></tr></thead><tbody>${some.map((w, i) => `<tr><th scope="row">${addr(w)}</th><td><code>${sealed[i].slice(0, 22)}</code></td></tr>`).join("")}</tbody></table><p class="small">Each amount is a sealed code. Only its holder and the team can open it.</p></div>` : ""}`;
    ScrollTrigger.refresh();
  } catch (e) { console.error(e); if (v === view.visit) el.innerHTML = `<div>${title}<p>BNB testnet didn't answer. Reload to try again.</p></div>`; }
}
