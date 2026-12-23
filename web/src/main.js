import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { isAddress, getAddress, zeroHash } from "viem";
import { City, sampleCols } from "./city.js";
import * as chain from "./chain.js";
import { nym, onNym, wanted, want, goPrivate, leaks, compareRoutes } from "./nym.js";

const $ = (q, el = document) => el.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const app = $("#app");
const LOGO = `<a class="logo" href="#/" aria-label="Unlit, home"><svg class="mark" aria-hidden="true" viewBox="0 0 120 120"><rect width="120" height="120" rx="27"/><path d="M60 13 84 26 60 39 36 26Z" fill="#FFD65C"/><path d="M36 26 60 39V58L36 45Z" fill="#E2AA26"/><path d="M84 26 60 39V58L84 45Z" fill="#B88214"/><path d="M60 63 84 76 60 89 36 76Z" fill="#F3D5E3"/><path d="M36 76 60 89V109L36 96Z" fill="#C795AC"/><path d="M84 76 60 89V109L84 96Z" fill="#94607A"/></svg><span>unl<i>ı<svg aria-hidden="true" viewBox="0 0 40 46"><path d="M20 0 40 11 20 22 0 11Z" fill="#FFD65C"/><path d="M0 11 20 22V46L0 35Z" fill="#E2AA26"/><path d="M40 11 20 22V46L40 35Z" fill="#A87210"/></svg></i>t</span></a>`;
const tx = (h) => `<a href="${chain.EXPLORER}/tx/${h}" target="_blank" rel="noreferrer">See it on the explorer</a>`;
const addr = (a) => `<a href="${chain.EXPLORER}/address/${a}" target="_blank" rel="noreferrer">${chain.short(a)}</a>`;
let city = null, visit = 0;

function shell(here, tone, body) {
  document.body.dataset.tone = tone;
  city?.destroy(); city = null;
  const at = (p) => (here === p ? ' aria-current="page"' : "");
  app.innerHTML = `<header class="top">${LOGO}<nav><a href="#/rewards"${at("rewards")}>My reward</a><a href="#/project"${at("project")}>Run a drop</a><a href="#/privacy"${at("privacy")}>Privacy</a></nav>
    <button class="btn" data-connect>${chain.wallet.address ? chain.short(chain.wallet.address) : "Connect wallet"}</button></header>${body}`;
  $("[data-connect]").onclick = (e) => act(e.currentTarget, "Connecting", chain.connect, null);
}
/** Runs one action: locks its button, shows progress, always ends in a clear message. */
async function act(btn, busy, fn, say) {
  const label = btn.textContent, tell = say || ((m) => alert(m.replace(/<[^>]+>/g, "")));
  btn.disabled = true; btn.textContent = busy;
  try { await fn(tell); } catch (e) { console.error(e); tell(esc(chain.explain(e)), true); }
  finally { if (btn.isConnected) { btn.disabled = false; if (btn.textContent === busy) btn.textContent = label; } }
}

// ---------- home: the sample city ----------
const HOME = {
  public: ["Everyone looks the same.", "You can check the total and the limit. You can never tell who got what."],
  holder: ["Only you can see yours.", "Your reward lights up for you. To everyone else it is one more block."],
  project: ["Nobody breaks the limit.", "The project sees what it set. The contract still has the last word."],
};
function home() {
  let mode = "holder", broke = "no", timer; const cols = sampleCols();
  shell("", mode, `<main class="stage"><canvas role="img"></canvas><div class="say"><h1></h1><p></p></div>
    <div class="foot"><div><p class="note" style="margin-bottom:10px">Look at this sample drop as</p><div class="row" role="group" aria-label="Look at this sample drop as">
    ${Object.keys(HOME).map((m) => `<button class="btn" data-mode="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join("")}</div></div>
    <div class="side"><p class="note" role="status"></p><button class="btn main" data-go></button><div class="facts"></div></div></div></main>`);
  city = new City($("canvas"), cols, mode, "Limit 0.10 BNB");
  const draw = () => {
    document.body.dataset.tone = mode; $("h1").textContent = HOME[mode][0]; $(".say p").textContent = HOME[mode][1];
    document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    $("canvas").setAttribute("aria-label", `A sample city of ${cols.length} blocks, one per holder. ${HOME[mode][0]}`);
    $(".side .note").textContent = mode === "holder" ? "Yours is the one with the light on." : mode === "public" ? (broke === "zero" ? "An insider was just refused, and nothing here looks different." : "Every holder stays private.") : broke === "trying" ? "The insider is trying to go over the limit." : broke === "zero" ? "The contract paid nothing. Now look as the public." : "Try to pay an insider five times the limit.";
    $("[data-go]").textContent = mode === "project" ? (broke === "zero" ? "Try again" : "Overpay an insider") : "Open my reward";
    const paid = (c) => (c.bad && broke !== "no" ? 0 : c.amount), sum = (f) => (cols.filter(f).reduce((n, c) => n + paid(c), 0) / 1000).toFixed(2);
    $(".facts").innerHTML = `<span>Total <strong>${sum(() => true)} BNB</strong></span><span>Insiders <strong>${sum((c) => c.insider)} BNB</strong></span>`;
    city.setCols(cols.map((c) => (c.bad && broke !== "no" ? { ...c, share: broke === "trying" ? 1 : 0, label: "0 BNB", alert: broke === "trying" ? "Insider asks for 0.50" : "Paid 0" } : c)));
    city.setMode(mode);
  };
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.mode; draw(); }));
  $("[data-go]").onclick = () => {
    if (mode !== "project") return (location.hash = "#/rewards");
    clearTimeout(timer); broke = "trying"; draw(); const v = visit; timer = setTimeout(() => { if (v === visit) { broke = "zero"; draw(); } }, 1500);
  };
  draw();
}

// ---------- a real drop ----------
async function loadDrop(id) {
  const [d, wallets, insiders, project] = await Promise.all([chain.read("getDrop", [id]), chain.read("walletsOf", [id]), chain.read("insiders"), chain.read("project")]);
  const handles = await Promise.all(wallets.map((w) => chain.read("amountOf", [id, w])));
  return { id, ...d, wallets, handles, insiderSet: new Set(insiders), project };
}
const empty = (title, text, extra = "") => shell("rewards", "holder", `<main class="page"><h1>${title}</h1><p>${text}</p><div class="row" style="margin-top:28px">${extra}</div></main>`);
async function rewards(pick) {
  const v = visit;
  if (!chain.vault()) return empty("No drops yet.", "Rewards show up here once a project has sent its first drop on BNB testnet.", `<a class="btn main" href="#/project">Run a drop</a>`);
  empty("Finding drops.", "Reading them from BNB testnet.");
  const count = Number(await chain.read("dropCount")); if (v !== visit) return;
  if (!count) return empty("No drops yet.", "This vault is ready, but nothing has been sent from it.", `<a class="btn main" href="#/project">Run a drop</a>`);
  let id = pick;
  if (id == null || id >= count) { id = count - 1; if (chain.wallet.address) for (let i = count - 1; i >= Math.max(0, count - 20); i--) if ((await chain.read("walletsOf", [BigInt(i)])).includes(chain.wallet.address)) { id = i; break; } } // reads whole lists, so nobody learns which wallet is looking
  const d = await loadDrop(BigInt(id)); if (v !== visit) return;
  const me = chain.wallet.address, mine = me ? d.wallets.indexOf(me) : -1, runs = me && me === d.project;
  if (!d.wallets.length) return empty(`Drop ${id + 1} is open.`, "Nobody has been paid in it yet.", runs ? `<a class="btn main" href="#/project">Pay holders</a>` : "");
  const known = new Map(); let mode = mine >= 0 ? "holder" : "public";
  const limit = d.limit;
  shell("rewards", mode, `<main class="stage"><canvas role="img"></canvas><div class="say"><h1></h1><p></p></div><div class="foot">
    <div><p class="note" style="margin-bottom:10px">Drop ${id + 1}, ${d.wallets.length} wallets</p><div class="row" role="group" aria-label="Look at this drop as">
    <button class="btn" data-mode="public">Public</button>${mine >= 0 ? `<button class="btn" data-mode="holder">My reward</button>` : ""}${runs ? `<button class="btn" data-mode="project">Project</button>` : ""}</div>
    ${count > 1 ? `<p class="small" style="margin-top:12px">Other drops: ${Array.from({ length: count }, (_, i) => i).filter((i) => i !== id).slice(-6).map((i) => `<a href="#/rewards/${i}">${i + 1}</a>`).join(", ")}</p>` : ""}</div>
    <div class="side"><p class="note" role="status"></p><button class="btn main" data-go></button><div class="facts"></div></div></div></main>`);
  const cols = () => d.wallets.map((w, i) => { const a = known.get(i); return { who: chain.short(w), me: i === mine, share: a == null ? null : Number(a) / Number(limit), label: a == null ? "" : chain.bnb(a), alert: runs && a === 0n ? "Paid 0" : null }; });
  city = new City($("canvas"), cols(), mode, `Limit ${chain.bnb(limit)}`);
  const facts = $(".facts"); let totals = "Totals open when the drop closes.";
  const draw = (msg) => {
    document.body.dataset.tone = mode;
    const open = mode === "holder" && known.has(mine);
    $("h1").textContent = mode === "public" ? "Everyone looks the same." : mode === "project" ? "Nobody breaks the limit." : open ? "Your light is on." : "You have a reward.";
    $(".say p").textContent = mode === "public" ? "You can see who was paid and the limit. The amounts are private." : mode === "project" ? "Unlock the amounts this wallet sent." : open ? "It is already in your wallet as private BNB. Nobody else can see how much." : "Sign once to see how much. It costs nothing and nobody else learns the amount.";
    document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    $("canvas").setAttribute("aria-label", `A city of ${d.wallets.length} blocks, one per wallet in this drop.`);
    const go = $("[data-go]"); go.hidden = mode === "public" ? !!me : mode === "holder" ? open : known.size === d.wallets.length;
    go.textContent = mode === "public" ? "Connect to find mine" : mode === "holder" ? "Open my reward" : "Unlock amounts";
    if (msg !== undefined) $(".side .note").innerHTML = msg; else $(".side .note").textContent = mode === "public" && me && mine < 0 ? "This wallet isn't in this drop." : "";
    facts.innerHTML = totals; city.setCols(cols()); city.setMode(mode);
  };
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { mode = b.dataset.mode; draw(); }));
  $("[data-go]").onclick = (e) => {
    if (mode === "public") return act(e.currentTarget, "Connecting", chain.connect, (m) => draw(m));
    act(e.currentTarget, "Opening", async () => {
      await goPrivate((m) => ($(".side .note").textContent = m)); if (v !== visit) return;
      const want = mode === "holder" ? [mine] : d.wallets.map((_, i) => i);
      $(".side .note").textContent = "Sign the message in your wallet. Opening can take up to a minute the first time.";
      const out = await chain.decrypt(want.map((i) => ({ handle: d.handles[i], contract: chain.vault().vault }))); if (v !== visit) return;
      want.forEach((i) => known.set(i, BigInt(out[d.handles[i]]))); draw(mode === "holder" ? `You got <strong>${chain.bnb(known.get(mine))}</strong>.` : "");
    }, (m) => v === visit && draw(m));
  };
  draw();
  if (d.closed) { totals = "Opening the totals."; draw(); try { const t = await chain.openTotals([d.total, d.insiderTotal]); if (v !== visit) return; totals = `<span>Total <strong>${chain.bnb(BigInt(t[d.total]))}</strong></span><span>Insiders <strong>${chain.bnb(BigInt(t[d.insiderTotal]))}</strong></span>`; } catch (e) { console.error(e); totals = "The totals couldn't be opened just now. Reload to try again."; } if (v === visit) facts.innerHTML = totals; }
}

// ---------- run a drop ----------
const step = (title, text, body) => `<section class="step"><div><h2>${title}</h2><p>${text}</p></div><div class="do">${body}</div></section>`;
export function parseList(text, limit) {
  const rows = [], seen = new Set();
  for (const line of text.split("\n")) {
    if (!line.trim()) continue; const [a, b] = line.trim().split(/[\s,;]+/);
    const ok = isAddress(a || "", { strict: false }), amount = chain.units(b ?? ""), who = ok ? getAddress(a) : a;
    const problem = !ok ? "Not a wallet address" : seen.has(who) ? "Listed twice" : amount == null ? "Enter an amount like 0.04" : null;
    seen.add(who); rows.push({ who, ok, amount, problem, over: !problem && amount > limit });
  }
  return rows;
}
// The first drop, start to finish. Each step checks the chain first, so it can be resumed.
// Nobody holds the keys to the three test wallets. They only receive test money.
const TEST = { a: "0xf25AaeDafBF14EEcCAAE5bf4082F969C8d66c1d4", b: "0x9676853588e0C384f6B178A1f208b6D9Ba889406", insider: "0x8a91C2C1060863F85AEE34cBA77a7dD75002D23F" };
async function until(check) { for (let i = 0; i < 20; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 1500)); } throw new Error("BNB testnet is slow to update. Wait a moment, then press the button again."); }
async function testDrop(say) {
  const n = (i, m) => say(`Step ${i} of 6. ${m}`), wait = (i) => (h) => n(i, `Confirming on BNB testnet. ${tx(h)}`);
  const potEmpty = async () => (await chain.potHandle()) === zeroHash, count = () => chain.read("dropCount"), drop = () => chain.read("getDrop", [0n]);
  if (await potEmpty()) {
    if ((await chain.waiting()) < 20000n * 10n ** 12n) { n(1, "Approve sending 0.02 test BNB to the vault."); await chain.topUp(20000n, wait(1)); await until(async () => (await chain.waiting()) > 0n); }
    n(2, "Approve making it private."); await chain.write("fund", [], wait(2)); await until(async () => !(await potEmpty()));
  }
  if (!(await count())) {
    if (!(await chain.read("isInsider", [TEST.insider]))) { n(3, "Approve naming the test insider."); await chain.write("declareInsiders", [[TEST.insider]], wait(3)); await until(() => chain.read("isInsider", [TEST.insider])); }
    n(4, "Approve opening a drop with a 0.005 BNB limit."); await chain.write("openDrop", [5000n], wait(4)); await until(count);
  }
  if (!(await chain.read("walletsOf", [0n])).length) {
    n(5, "Sealing the amounts in your browser and sending them through Nym. This can take 2 minutes and the page may freeze. Your wallet opens after it.");
    await new Promise((r) => setTimeout(r, 200));
    const e = await chain.encrypt([4000n, 3000n, 2000n, 50000n]);
    n(5, "Sealed. Approve the payment."); await chain.write("send", [[chain.wallet.address, TEST.a, TEST.b, TEST.insider], e.encryptedValues, e.inputProof], wait(5)); await until(async () => (await chain.read("walletsOf", [0n])).length);
  }
  if (!(await drop()).closed) { n(6, "Last one. Approve closing the drop, which opens its totals."); await chain.write("closeDrop", [], wait(6)); await until(async () => (await drop()).closed); }
}
async function project() {
  const v = visit, me = chain.wallet.address;
  const frame = (body) => { shell("project", "project", `<main class="page"><h1>Run a drop</h1><p>Set public rules, seal the amounts, and pay holders in private BNB.</p>${body}</main>`); };
  if (!me) { frame(step("Connect", "Use the wallet that will run the vault.", `<button class="btn main" data-c>Connect wallet</button><p class="status" role="status"></p>`)); $("[data-c]").onclick = (e) => act(e.currentTarget, "Connecting", chain.connect, (m) => ($(".status").innerHTML = m)); return; }
  if (!chain.vault()) {
    frame(step("Create the vault", "Two approvals in your wallet. Together they use about 0.0005 test BNB.", `<button class="btn main" data-c>Create the vault</button><p class="status" role="status"></p>`));
    $("[data-c]").onclick = (e) => act(e.currentTarget, "Creating", async (say) => { await chain.deploy(say); route(); }, (m) => { const s = $(".status"); if (s) s.innerHTML = m; });
    return;
  }
  frame(step("Loading", "Reading the vault from BNB testnet.", ""));
  const [runner, count, waiting, insiders] = await Promise.all([chain.read("project"), chain.read("dropCount"), chain.waiting(), chain.read("insiders")]); if (v !== visit) return;
  const V = chain.vault();
  if (runner !== me) return frame(step("Another wallet runs this vault", "Switch to it in your wallet to send drops.", `<p>It is run by ${addr(runner)}. You are using ${addr(me)}.</p>`));
  const last = count ? await loadDrop(count - 1n) : null; if (v !== visit) return;
  const open = last && !last.closed, limit = last?.limit;
  const testing = count === 0n || (count === 1n && open);
  frame([
    testing ? step("Run a test drop", "Everything is filled in. You only approve in your wallet.", `<p>It pays you 0.004 BNB and two test wallets 0.003 and 0.002. A test insider asks for 0.05, which is over the 0.005 limit, so the contract pays it 0.</p><p>Up to 6 approvals, about 0.024 test BNB in all. If you stop halfway, press the button again to carry on.</p><button class="btn main" data-test>Run the test drop</button><p class="status" role="status"></p>`) : "",
    step("Fill the pot", "Trading tax will land here by itself once Flap is connected. For now, add test BNB.", `<p>Vault ${addr(V.vault)}. Waiting to be made private: <strong>${chain.bnb(waiting / 10n ** 12n)}</strong></p>
      <label class="field">Test BNB to add<input id="add" inputmode="decimal" value="0.01"></label><div class="row"><button class="btn main" data-add>Add to the pot</button>${waiting >= 10n ** 12n ? `<button class="btn" data-fund>Make it private</button>` : ""}<button class="btn" data-pot>Check the pot</button></div><p class="status" role="status"></p>`),
    step("Name the insiders", "Everyone can see this list. Once added, a wallet stays on it.", `${insiders.length ? `<p>${insiders.map(addr).join(", ")}</p>` : `<p>None declared yet.</p>`}
      ${open ? `<p>You can add more after this drop closes.</p>` : `<label class="field">Wallets, one per line<textarea id="ins" style="min-height:96px" spellcheck="false"></textarea></label><button class="btn" data-ins>Declare insiders</button>`}<p class="status" role="status"></p>`),
    open ? step(`Pay holders in drop ${count}`, `Limit ${chain.bnb(limit)} per wallet. Anything over it pays 0.`, `<label class="field" style="max-width:none">Wallet and amount in BNB, one per line<textarea id="list" spellcheck="false" placeholder="0x1234…abcd 0.004"></textarea></label><div class="tablebox" data-preview></div><button class="btn main" data-send>Seal and send</button><p class="status" role="status"></p>`)
      : step("Open a drop", "Set the most one wallet can get. It can't change once the drop is open.", `<label class="field">Limit per wallet in BNB<input id="lim" inputmode="decimal" value="0.005"></label><button class="btn main" data-open>Open drop ${Number(count) + 1}</button><p class="status" role="status"></p>`),
    last ? step(open ? "Close the drop" : "Last drop", open ? "This opens the two totals to everyone. It needs at least 3 paid holders." : `Drop ${count} is closed.`, `<p>${last.wallets.length} wallets paid, ${last.insiders} of them insiders.</p><div class="row">${open ? `<button class="btn" data-close>Close drop ${count}</button>` : ""}<a class="btn" href="#/rewards/${Number(count) - 1}">See the city</a></div><p class="status" role="status"></p>`) : "",
  ].join(""));
  const on = (q, busy, fn) => { const b = $(q); if (b) b.onclick = () => { const s = $(".status", b.closest(".do")); act(b, busy, async (say) => { await goPrivate(say); return fn(say); }, (m, bad) => { s.innerHTML = m; s.classList.toggle("bad", !!bad); }); }; };
  const need = (x, m) => { if (!x) throw new Error(m); return x; };
  const wait = (say) => (h) => say(`Confirming on BNB testnet. ${tx(h)}`);
  const again = (m) => { flash = m; route(); };
  on("[data-add]", "Adding", async (say) => { const a = need(chain.units($("#add").value), "Enter an amount like 0.01."); say("Approval 1 of 2: send the test BNB."); await chain.topUp(a, wait(say)); say("Approval 2 of 2: make it private."); await chain.write("fund", [], wait(say)); again("The pot is topped up."); });
  on("[data-test]", "Running", async (say) => { await testDrop(say); location.hash = "#/rewards/0"; });
  on("[data-fund]", "Working", async (say) => { say("Approve it in your wallet."); await chain.write("fund", [], wait(say)); again("The pot is topped up."); });
  on("[data-pot]", "Checking", async (say) => { const h = await chain.potHandle(); if (h === zeroHash) return say("The pot is empty."); say("Sign the message in your wallet. The first check can take up to a minute."); const o = await chain.decrypt([{ handle: h, contract: V.bnbToken }]); say(`The pot holds <strong>${chain.bnb(BigInt(o[h]))}</strong>. Only you can see this.`); });
  on("[data-ins]", "Declaring", async (say) => { const list = $("#ins").value.split(/[\s,;]+/).filter(Boolean); need(list.length, "Add at least one wallet."); list.forEach((a) => need(isAddress(a, { strict: false }), `${a} isn't a wallet address.`)); say("Approve it in your wallet."); await chain.write("declareInsiders", [list.map((a) => getAddress(a))], wait(say)); again("Insiders declared."); });
  on("[data-open]", "Opening", async (say) => { const l = need(chain.units($("#lim").value), "Enter a limit like 0.005."); say("Approve it in your wallet."); await chain.write("openDrop", [l], wait(say)); again("The drop is open."); });
  on("[data-close]", "Closing", async (say) => { say("Approve it in your wallet."); await chain.write("closeDrop", [], wait(say)); again("The drop is closed. Its totals are public."); });
  const list = $("#list"), preview = $("[data-preview]"), KEEP = `unlit.list.${V.vault}.${count}`;
  if (list) {
    const isIn = new Set(insiders);
    const show = () => { const rows = parseList(list.value, limit); try { sessionStorage.setItem(KEEP, list.value); } catch {} preview.innerHTML = rows.length ? `<table><thead><tr><th scope="col">Wallet</th><th scope="col">Amount</th><th scope="col">What happens</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${r.ok ? chain.short(r.who) : esc(String(r.who).slice(0, 16))}${isIn.has(r.who) ? " (insider)" : ""}</th><td>${r.amount == null ? "" : chain.bnb(r.amount)}</td><td class="${r.problem || r.over ? "bad" : ""}">${r.problem || (r.over ? "Over the limit, pays 0" : "Paid in full")}</td></tr>`).join("")}</tbody></table>` : ""; };
    list.value = sessionStorage.getItem(KEEP) || ""; list.oninput = show; show();
    on("[data-send]", "Sending", async (say) => {
      const rows = parseList(list.value, limit); need(rows.length, "Add at least one wallet and amount."); need(!rows.some((r) => r.problem), "Fix the lines marked in red first.");
      const batches = Math.ceil(rows.length / 10);
      for (let b = 0; b < batches; b++) {
        const part = rows.slice(b * 10, b * 10 + 10), of = batches > 1 ? ` (batch ${b + 1} of ${batches})` : "";
        say(`Sealing the amounts in your browser${of}. This can take 2 minutes and the page may freeze.`);
        const e = await chain.encrypt(part.map((r) => r.amount));
        say(`Sealed. Approve the payment in your wallet${of}.`);
        await chain.write("send", [part.map((r) => r.who), e.encryptedValues, e.inputProof], wait(say));
        list.value = rows.slice(b * 10 + 10).map((r) => `${r.who} ${chain.bnb(r.amount).replace(" BNB", "")}`).join("\n"); show(); // paid lines leave the list, so a retry can't pay them twice
      }
      again("Sent. Every payment looks the same from outside.");
    });
  }
  if (flash) { const p = document.createElement("p"); p.className = "note"; p.setAttribute("role", "status"); p.textContent = flash; flash = null; $(".page > p").after(p); }
}
let flash = null;

// ---------- privacy ----------
function privacy() {
  shell("privacy", "holder", `<main class="page"><h1>Who can link you?</h1><p>When you open a reward, Zama and the BNB testnet server have to be asked about your wallet. Without help they also see your IP address. Unlit sends those requests through Nym's mixnet, so they see a wallet, but not where it came from.</p><div data-live></div></main>`);
  const live = $("[data-live]"); let route = "";
  const draw = () => {
    const on = nym.state === "on", by = new Map();
    for (const e of nym.log) { const k = e.site + e.via, x = by.get(k) || { ...e, n: 0 }; x.n++; by.set(k, x); }
    const via = { nym: "Through Nym", copy: "This site's own copy", direct: "Direct" };
    live.innerHTML = step("Private connection", wanted() ? "It starts by itself before anything that names your wallet." : "You turned it off. Zama and the BNB testnet server can see your IP address.",
      `<p class="note" role="status">${!wanted() ? "Off." : on ? `On. It took ${Math.round(nym.setupMs / 1000)} seconds to connect.` : nym.state === "connecting" ? "Connecting. This takes up to a minute." : nym.state === "failed" ? "It didn't connect. Try again." : "Ready, not started yet."}</p><div class="row">${wanted() && !on ? `<button class="btn main" data-on ${nym.state === "connecting" ? "disabled" : ""}>Connect now</button>` : ""}${on ? `<button class="btn main" data-check>Compare addresses</button>` : ""}<button class="btn" data-pref>${wanted() ? "Turn off" : "Turn on"}</button></div>${route ? `<p>${route}</p>` : on ? `<p class="small">Asks ipify.org which address it sees, once directly and once through Nym.</p>` : ""}`)
      + step("This visit", "Every request this page made to another site.", `${by.size ? `<div class="tablebox"><table><thead><tr><th scope="col">Site</th><th scope="col">Route</th><th scope="col">Requests</th></tr></thead><tbody>${[...by.values()].map((e) => `<tr><th scope="row">${esc(e.site)}</th><td>${via[e.via]}</td><td>${e.n}</td></tr>`).join("")}</tbody></table></div>` : "<p>None yet.</p>"}${on ? `<p>Your browser's own log shows <strong>${leaks()}</strong> direct requests to other sites since the private connection came on.</p>` : ""}`)
      + step("What it can't hide", "So you know where the edges are.", `<ul><li>Public pages load drop lists directly. Those requests are the same for everyone and don't name your wallet.</li><li>Your wallet app sends transactions through its own server, outside this page.</li><li>This site's host sees that you visited, like any website.</li><li>Zama's public key file is too big for the mixnet, so this site serves its own copy. Your browser checks that copy against Zama's onchain record before using it.</li></ul>`);
    const c = $("[data-on]"); if (c) c.onclick = () => goPrivate().catch(() => {});
    const k = $("[data-check]"); if (k) k.onclick = async () => { k.disabled = true; k.textContent = "Checking"; try { const x = await compareRoutes(); route = x.different ? `Through Nym, sites see <strong>${esc(x.exit)}</strong>. That is not your address.` : "Both routes showed the same address, so something is wrong."; } catch (e) { console.error(e); route = "The check didn't finish. Try again."; } draw(); };
    $("[data-pref]").onclick = () => { want(!wanted()); draw(); };
  };
  const stop = onNym(() => (live.isConnected ? draw() : stop())); draw();
}

// ---------- routes ----------
async function route() {
  visit++; const v = visit, [, page, id] = location.hash.split("/");
  try { if (page === "rewards") await rewards(/^\d+$/.test(id || "") ? Number(id) : null); else if (page === "project") await project(); else if (page === "privacy") privacy(); else home(); }
  catch (e) { console.error(e); if (v !== visit) return; shell(page, "public", `<main class="page"><h1>That didn't load.</h1><p>${esc(chain.explain(e))}</p><div class="row" style="margin-top:28px"><button class="btn main" data-r>Try again</button></div></main>`); $("[data-r]").onclick = route; }
}
// A tab left open across an update asks for files that no longer exist. Reload it once.
addEventListener("vite:preloadError", (e) => { try { if (Date.now() - Number(sessionStorage.getItem("unlit.reload") || 0) > 60000) { e.preventDefault(); sessionStorage.setItem("unlit.reload", Date.now()); location.reload(); } } catch {} });
addEventListener("hashchange", () => { scrollTo(0, 0); route(); });
chain.onWallet(route);
route(); chain.reconnect();
