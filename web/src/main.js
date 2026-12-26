import "@fontsource-variable/schibsted-grotesk";
import "./style.css";
import { isAddress, getAddress, zeroHash } from "viem";
import * as chain from "./chain.js";
import { nym, onNym, wanted, want, goPrivate, leaks, compareRoutes } from "./nym.js";
import { $, esc, tx, addr, shell, act, step, view, nymLine, intro, card } from "./ui.js";
import { connect } from "./wallets.js";
import { home } from "./home.js";
import { how } from "./how.js";

// ---------- a real drop ----------
const kept = new Map(); // a closed drop never changes, so read it once
async function loadDrop(id) {
  const key = `${chain.vault().vault}/${id}`; if (kept.has(key)) return kept.get(key);
  const d = await readDrop(id); if (d.closed) kept.set(key, d); return d;
}
async function readDrop(id) {
  const [d, wallets, insiders, project] = await Promise.all([chain.read("getDrop", [id]), chain.read("walletsOf", [id]), chain.read("insiders"), chain.read("project")]);
  const handles = await Promise.all(wallets.map((w) => chain.read("amountOf", [id, w])));
  return { id, ...d, wallets, handles, insiderSet: new Set(insiders), project };
}
const empty = (title, text, extra = "") => shell("rewards", `<div class="w pg">${intro(title, text)}<div class="row" style="margin-top:28px">${extra}</div></div>`);
async function rewards(pick) {
  const v = view.visit;
  if (!chain.vault()) return empty("No drops yet.", "Rewards show up here once a project has sent its first drop on BNB testnet.", `<a class="btn main" href="${chain.base()}project">Run a drop</a>`);
  empty("Finding drops.", "Reading them from BNB testnet.");
  const count = Number(await chain.read("dropCount")); if (v !== view.visit) return;
  if (!count) return empty("No drops yet.", "This vault is ready, but nothing has been sent from it.", `<a class="btn main" href="${chain.base()}project">Run a drop</a>`);
  let id = pick;
  if (id == null || id >= count) { id = count - 1; if (chain.wallet.address) for (let i = count - 1; i >= Math.max(0, count - 20); i--) if ((await chain.read("walletsOf", [BigInt(i)])).includes(chain.wallet.address)) { id = i; break; } } // reads whole lists, so nobody learns which wallet is looking
  const d = await loadDrop(BigInt(id)); if (v !== view.visit) return;
  const me = chain.wallet.address, mine = me ? d.wallets.indexOf(me) : -1, runs = me && me === d.project;
  if (!d.wallets.length) return empty(`Drop ${id + 1} is open.`, "Nobody has been paid in it yet.", runs ? `<a class="btn main" href="${chain.base()}project">Pay holders</a>` : "");
  const known = new Map(); let mode = mine >= 0 ? "holder" : "public";
  const limit = d.limit, SHOW = 8, order = d.wallets.map((_, i) => i); if (mine > 0) { order.splice(mine, 1); order.unshift(mine); }
  const tab = (m, t) => `<button class="btn tab" data-mode="${m}">${t}</button>`;
  shell("rewards", `<section class="band mint rewards"><div class="w"><div class="look"><div><h1></h1><p class="lead"></p></div>${mine >= 0 || runs ? `<div class="row tabs" role="group" aria-label="Look at this drop as">${tab("public", "Public")}${mine >= 0 ? tab("holder", "My reward") : ""}${runs ? tab("project", "Team") : ""}</div>` : ""}</div>
    <div class="cards"></div>${d.wallets.length > SHOW ? `<p style="margin-top:18px">And ${d.wallets.length - SHOW} more, all listed below.</p>` : ""}
    <div class="after"><div class="do"><span data-goes></span><p class="status" role="status"></p></div><div class="facts"></div></div>
    <p class="small" style="margin-top:20px">Drop ${id + 1}, ${d.wallets.length} wallets.${count > 1 ? ` Other drops: ${Array.from({ length: count }, (_, i) => i).filter((i) => i !== id).slice(-6).map((i) => `<a href="${chain.base()}rewards/${i}">${i + 1}</a>`).join(", ")}` : ""}</p></div></section>
    <section class="w pg"><h2>Check this drop yourself</h2><p class="lead">This is everything a stranger can see. Each amount is a sealed code that only the holder and the team can open.</p><div data-paid style="margin-top:32px"></div></section>`);
  paid(d, v);
  let totals = `<span>${d.closed ? "Opening the totals." : "Totals open when the drop closes."}</span>`;
  const cards = () => order.slice(0, SHOW).map((i) => {
    const w = d.wallets[i], a = known.get(i), me = i === mine && mode !== "public", show = a != null && (mode === "project" || (mode === "holder" && i === mine)), zero = show && a === 0n;
    return card(me ? "You" : chain.short(w), show ? chain.bnb(a) : "Sealed", zero ? "Over the limit, paid 0" : show ? (mode === "project" ? "Within the limit" : "Opened by you") : d.insiderSet.has(w) ? "Named insider" : "Paid", zero ? "no" : show ? "lit" : "");
  }).join("");
  const draw = (msg = "", bad) => {
    const open = mode === "holder" && known.has(mine), all = known.size === d.wallets.length, goes = $("[data-goes]");
    $("h1").textContent = mode === "public" ? "Everyone looks the same." : mode === "project" ? "Nobody breaks the limit." : open ? `You got ${chain.bnb(known.get(mine))}.` : "You have a reward.";
    $(".look .lead").textContent = mode === "public" ? "You can see who was paid and the limit. The amounts are private." : mode === "project" ? (all ? "These are the amounts this wallet sent. The public can't see them." : "Unlock the amounts this wallet sent.") : open ? "It is already in your wallet as private BNB. Only you and the team can see how much." : "Sign once to see how much. It costs nothing and the public learns nothing.";
    document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode));
    $(".cards").innerHTML = cards();
    goes.innerHTML = open ? `<a class="btn main" href="${share()}" target="_blank" rel="noreferrer">Share without the amount</a>` : (mode === "public" ? me : mode === "project" && all) ? "" : `<button class="btn main" data-go>${mode === "public" ? "Connect to find mine" : mode === "holder" ? "Open my reward" : "Unlock amounts"}</button>`;
    const s = $(".after .status"); s.innerHTML = msg || (mode === "public" && me && mine < 0 ? "This wallet isn't in this drop." : ""); s.classList.toggle("bad", !!bad);
    $(".facts").innerHTML = `<span>Limit <strong>${chain.bnb(limit)}</strong></span>${totals}`;
    const go = $("[data-go]"); if (go) go.onclick = start;
  };
  document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { if (busy) return; mode = b.dataset.mode; draw(); }));
  let busy = false;
  const start = async (e) => {
    if (mode === "public") return act(e.currentTarget, "Connecting", connect, (m) => draw(m));
    busy = true; const tell = (m) => { if (v === view.visit) $(".after .status").textContent = m; };
    await act(e.currentTarget, "Opening", async () => {
      await goPrivate(tell); if (v !== view.visit) return;
      const want = mode === "holder" ? [mine] : d.wallets.map((_, i) => i);
      tell("Sign the message in your wallet. Opening can take up to a minute the first time.");
      const out = await chain.decrypt(want.map((i) => ({ handle: d.handles[i], contract: chain.vault().vault }))); if (v !== view.visit) return;
      want.forEach((i) => known.set(i, BigInt(out[d.handles[i]]))); draw();
    }, (m, bad) => v === view.visit && draw(m, bad)); busy = false;
  };
  draw();
  if (d.closed) {
    try { const t = await chain.openTotals([d.total, d.insiderTotal]); totals = `<span>Total <strong>${chain.bnb(BigInt(t[d.total]))}</strong></span><span>To insiders <strong>${chain.bnb(BigInt(t[d.insiderTotal]))}</strong></span>`; }
    catch (e) { console.error(e); totals = "<span>The totals couldn't be opened just now. Reload to try again.</span>"; }
    if (v === view.visit) $(".facts").innerHTML = `<span>Limit <strong>${chain.bnb(limit)}</strong></span>${totals}`;
  }
}

const share = () => `https://x.com/intent/post?text=${encodeURIComponent("I just got a token reward on BNB testnet and nobody can see how much. Private rewards, public rules.")}&url=${encodeURIComponent(location.origin)}`;

/** Every paid wallet, what the chain stores for it, and public signs that it may belong to the team. */
async function paid(d, v, all) {
  const SHOW = 25, list = all ? d.wallets : d.wallets.slice(0, SHOW), el = $("[data-paid]");
  const draw = (facts) => {
    let flagged = 0;
    const rows = list.map((w, i) => {
      const f = facts?.[i], named = d.insiderSet.has(w), signs = [];
      if (!named && w === d.project) signs.push("This is the team's own wallet");
      if (f && !named) { if (f.contract) signs.push("A contract, not a person's wallet"); else if (!f.uses) signs.push("Never sent a transaction"); if (f.holds === false) signs.push("Holds none of this token"); }
      if (signs.length) flagged++;
      return `<tr><th scope="row">${addr(w)}</th><td><code class="code">${d.handles[i].slice(0, 10)}…</code></td><td>${named ? "Named insider" : signs.length ? `<strong>${signs.join(". ")}</strong>` : facts ? "Nothing unusual" : "Checking"}</td></tr>`;
    }).join("");
    el.innerHTML = `<div class="tablebox"><table class="paid"><thead><tr><th scope="col">Paid wallet</th><th scope="col">Amount, as stored onchain</th><th scope="col">Public signs</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${facts ? `<p style="margin-top:22px;max-width:60ch">${flagged ? `${flagged} ${flagged === 1 ? "wallet has a sign" : "wallets have signs"} worth asking the team about.` : "None of these wallets stands out."} Signs are hints, not proof. New users have fresh wallets too.</p>` : ""}${list.length < d.wallets.length ? `<button class="btn" data-all style="margin-top:22px">Show all ${d.wallets.length} wallets</button>` : ""}`;
    const more = $("[data-all]", el); if (more) more.onclick = () => paid(d, v, true);
  };
  draw();
  try { const f = await chain.facts(list); if (v === view.visit && el.isConnected) draw(f); }
  catch (e) { console.error(e); if (v === view.visit) el.insertAdjacentHTML("beforeend", `<p class="small">The wallet checks didn't load. Reload to try again.</p>`); }
}

// ---------- run a drop ----------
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
// Nobody holds the keys to the four test wallets. They only receive test money.
const TEST = { a: "0xf25AaeDafBF14EEcCAAE5bf4082F969C8d66c1d4", b: "0x9676853588e0C384f6B178A1f208b6D9Ba889406", c: "0xE2a6cC8A056279edB952aCD8771D8959Aad22A19", insider: "0x8a91C2C1060863F85AEE34cBA77a7dD75002D23F" };
async function until(check) { for (let i = 0; i < 40; i++) { if (await check().catch((e) => { if (i > 36) throw e; })) return; await new Promise((r) => setTimeout(r, 1500)); } throw new Error("BNB testnet is slow to update. Wait a moment, then press the button again."); }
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
    // Closing takes 3 holders, and insiders don't count. Whoever launches a token is always one of its insiders, so pay one more wallet then.
    const more = await chain.read("isInsider", [chain.wallet.address]), e = await chain.encrypt([4000n, 3000n, 2000n, 50000n, ...(more ? [2000n] : [])]);
    n(5, "Sealed. Approve the payment."); await chain.write("send", [[chain.wallet.address, TEST.a, TEST.b, TEST.insider, ...(more ? [TEST.c] : [])], e.encryptedValues, e.inputProof], wait(5)); await until(async () => (await chain.read("walletsOf", [0n])).length);
  }
  const d = await drop();
  if (!d.closed && d.holders < 3) {
    n(5, "One more holder is needed before closing. Sealing 0.002 BNB for a third test wallet. This can take 2 minutes.");
    await new Promise((r) => setTimeout(r, 200));
    const e = await chain.encrypt([2000n]); n(5, "Sealed. Approve the payment."); await chain.write("send", [[TEST.c], e.encryptedValues, e.inputProof], wait(5)); await until(async () => (await drop()).holders >= 3);
  }
  if (!(await drop()).closed) { n(6, "Last one. Approve closing the drop, which opens its totals."); await chain.write("closeDrop", [], wait(6)); await until(async () => (await drop()).closed); }
}
const TICK = `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9.5 7.2 13.5 15 5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
let picked = null; // the step the team last chose, kept while the page redraws
async function project() {
  const v = view.visit, me = chain.wallet.address; let tokenName = "";
  const frame = (body) => shell("project", `<div class="w pg">${intro(tokenName ? `Run a drop for ${esc(tokenName)}` : "Run a drop", "This page is for the team. Set the rules in public, then pay holders amounts the public can't see.")}${body}</div>`);
  const alone = (...a) => frame(`<div class="desk"><div>${step(...a, "mint")}</div></div>`);
  if (!me) { alone("Connect", "Use the wallet that will run the vault.", `<button class="btn main" data-c>Connect wallet</button><p class="status" role="status"></p>`); $("[data-c]").onclick = (e) => act(e.currentTarget, "Connecting", connect, (m) => ($(".status").innerHTML = m)); return; }
  if (!chain.vault()) {
    alone("Create the vault", "Two approvals in your wallet. Together they use about 0.0005 test BNB.", `<button class="btn main" data-c>Create the vault</button><p class="status" role="status"></p>`);
    $("[data-c]").onclick = (e) => act(e.currentTarget, "Creating", async (say) => { await chain.deploy(say); route(); }, (m) => { const s = $(".status"); if (s) s.innerHTML = m; });
    return;
  }
  alone("Loading", "Reading the vault from BNB testnet.", "");
  const [runner, count, waiting, insiders, pot] = await Promise.all([chain.read("project"), chain.read("dropCount"), chain.waiting(), chain.read("insiders"), chain.potHandle()]); if (v !== view.visit) return;
  const V = chain.vault();
  if (runner !== me) return alone("Another wallet runs this vault", "Switch to it in your wallet to send drops.", `<p>It is run by ${addr(runner)}. You are using ${addr(me)}.</p>`);
  const last = count ? await loadDrop(count - 1n) : null; if (v !== view.visit) return;
  const open = last && !last.closed, limit = last?.limit, filled = pot !== zeroHash, enough = open && last.holders >= 3;
  const tax = chain.isLaunch() ? await (await import("./launch.js")).taxStep() : null; if (v !== view.visit) return;
  tokenName = tax?.name || "";
  const testing = count === 0n || (count === 1n && open), wait4 = waiting >= 10n ** 12n;
  const steps = [
    tax && ["tax", "Collect trading tax", "It fills the pot", false, tax.html],
    ["pot", "Fill the pot", wait4 ? "BNB waiting to be made private" : filled ? "Filled" : "Empty", filled, step("Fill the pot", tax ? "Trading tax lands here by itself. You can also add test BNB." : "Add test BNB for the rewards. A token launched here gets it from trading tax instead.", `<p>Vault ${addr(V.vault)}. Waiting to be made private: <strong>${chain.bnb(waiting / 10n ** 12n)}</strong></p>
      <label class="field">Test BNB to add<input id="add" inputmode="decimal" value="0.01"></label><div class="row"><button class="btn main" data-add>Add to the pot</button>${wait4 ? `<button class="btn" data-fund>Make it private</button>` : ""}<button class="btn" data-pot>Check the pot</button></div><p class="status" role="status"></p>`)],
    ["ins", "Name the insiders", insiders.length ? `${insiders.length} ${insiders.length === 1 ? "wallet" : "wallets"} named` : "None named yet", insiders.length > 0, step("Name the insiders", "Everyone can see this list. Once added, a wallet stays on it.", `${insiders.length ? `<p>${insiders.map(addr).join(", ")}</p>` : `<p>None declared yet.</p>`}
      ${open ? `<p>You can add more after this drop closes.</p>` : `<label class="field">Wallets, one per line<textarea id="ins" style="min-height:96px" spellcheck="false"></textarea></label><button class="btn main" data-ins>Declare insiders</button>`}<p class="status" role="status"></p>`)],
    ["open", "Open a drop", open ? `Limit ${chain.bnb(limit)}` : `Drop ${Number(count) + 1} is next`, !!open, open ? step("Open a drop", `Drop ${count} is open with a limit of ${chain.bnb(limit)} per wallet. It can't change now.`, "") : step("Open a drop", "Set the most one wallet can get. It can't change once the drop is open.", `<label class="field">Limit per wallet in BNB<input id="lim" inputmode="decimal" value="0.005"></label><button class="btn main" data-open>Open drop ${Number(count) + 1}</button><p class="status" role="status"></p>`)],
    ["pay", "Pay holders", open ? `${last.wallets.length} paid so far` : "Needs an open drop", !!enough, open ? step(`Pay holders in drop ${count}`, `Limit ${chain.bnb(limit)} per wallet. Anything over it pays 0.`, `<label class="field">Wallet and amount in BNB, one per line<textarea id="list" spellcheck="false" placeholder="0x1234…abcd 0.004"></textarea></label><div class="tablebox preview" data-preview></div><div class="row"><button class="btn main" data-send>Seal and send</button><span data-sum></span></div><p class="status" role="status"></p>`)
      + `<section class="pan dark" data-public hidden><h3>What the public will see</h3><p style="margin:8px 0 24px">The same card for everyone, even for a wallet that gets 0.</p><div class="minis"></div></section>` : step("Pay holders", "Open a drop first. Then you can paste your list here.", "")],
    ["close", "Close the drop", open ? (enough ? "Opens the totals" : "Needs 3 paid holders") : last ? `Drop ${count} is closed` : "Opens the totals", false, last ? step(open ? "Close the drop" : "Last drop", open ? "This opens the two totals to everyone. It needs at least 3 paid holders." : `Drop ${count} is closed.`, `<p>${last.wallets.length} wallets paid, ${last.insiders} of them insiders.</p><div class="row">${open ? `<button class="btn main" data-close>Close drop ${count}</button>` : ""}<a class="btn" href="${chain.base()}rewards/${Number(count) - 1}">See this drop</a></div><p class="status" role="status"></p>`) : step("Close the drop", "Nothing to close yet.", "")],
  ].filter(Boolean);
  const now = !filled ? steps[0][0] : !open ? "open" : enough ? "close" : "pay";
  frame(`${testing ? `<div style="margin-top:40px">${step("Run a test drop", "Everything is filled in. You only approve in your wallet.", `<p style="max-width:64ch">It pays you 0.004 BNB and ${tax ? "three test wallets 0.003, 0.002 and 0.002" : "two test wallets 0.003 and 0.002"}. A test insider asks for 0.05, which is over the 0.005 limit, so the contract pays it 0. ${tax ? "Trading tax pays for it. If less than 0.02 BNB is waiting, you add 0.02 first. Up to 6 approvals." : "Up to 6 approvals, about 0.024 test BNB in all."} If you stop halfway, press the button again to carry on.</p><button class="btn ink" data-test>Run the test drop</button><p class="status" role="status"></p>`, "sun")}</div>` : ""}
    <div class="desk"${testing ? ' style="margin-top:18px"' : ""}><ol class="rail">${steps.map(([k, t, n, done], i) => `<li><button data-step="${k}"${done ? ' class="done"' : ""}><i>${done ? TICK : i + 1}</i><span><strong>${t}</strong><small>${n}</small></span></button></li>`).join("")}</ol><div>${steps.map(([k, , , , html]) => `<div data-panel="${k}" style="display:grid;gap:18px">${html}</div>`).join("")}</div></div>`);
  const pick = (k) => { document.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== k)); document.querySelectorAll("[data-step]").forEach((b) => (b.dataset.step === k ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"))); };
  document.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => { picked = b.dataset.step; pick(picked); if (innerWidth < 960 && innerWidth > 720) $(`[data-panel="${picked}"]`).scrollIntoView({ block: "start" }); }));
  pick(steps.some(([k]) => k === picked) ? picked : now);
  const on = (q, busy, fn) => { const b = $(q); if (b) b.onclick = () => { const s = $(".status", b.closest(".do")); act(b, busy, async (say) => { await goPrivate(say); return fn(say); }, (m, bad) => { s.innerHTML = m; s.classList.toggle("bad", !!bad); }); }; };
  const need = (x, m) => { if (!x) throw new Error(m); return x; };
  const wait = (say) => (h) => say(`Confirming on BNB testnet. ${tx(h)}`);
  const again = (m, stay) => { flash = m; if (!stay) picked = null; route(); };
  on("[data-add]", "Adding", async (say) => { const a = need(chain.units($("#add").value), "Enter an amount like 0.01."); say("Approval 1 of 2: send the test BNB."); await chain.topUp(a, wait(say)); say("Approval 2 of 2: make it private."); await chain.write("fund", [], wait(say)); again("The pot is topped up."); });
  on("[data-trade]", "Trading", async (say) => { await tax.trade(say); again("The trade went through.", true); });
  on("[data-collect]", "Collecting", async (say) => { await tax.collect(say); again("The tax is in the pot."); });
  on("[data-test]", "Running", async (say) => { await testDrop(say); location.hash = `${chain.base()}rewards/0`; });
  on("[data-fund]", "Working", async (say) => { say("Approve it in your wallet."); await chain.write("fund", [], wait(say)); again("The pot is topped up."); });
  on("[data-pot]", "Checking", async (say) => { const h = await chain.potHandle(); if (h === zeroHash) return say("The pot is empty."); say("Sign the message in your wallet. The first check can take up to a minute."); const o = await chain.decrypt([{ handle: h, contract: V.bnbToken }]); say(`The pot holds <strong>${chain.bnb(BigInt(o[h]))}</strong>. Only you can see this.`); });
  on("[data-ins]", "Declaring", async (say) => { const list = $("#ins").value.split(/[\s,;]+/).filter(Boolean); need(list.length, "Add at least one wallet."); list.forEach((a) => need(isAddress(a, { strict: false }), `${a} isn't a wallet address.`)); say("Approve it in your wallet."); await chain.write("declareInsiders", [list.map((a) => getAddress(a))], wait(say)); again("Insiders declared."); });
  on("[data-open]", "Opening", async (say) => { const l = need(chain.units($("#lim").value), "Enter a limit like 0.005."); say("Approve it in your wallet."); await chain.write("openDrop", [l], wait(say)); again("The drop is open."); });
  on("[data-close]", "Closing", async (say) => { say("Approve it in your wallet."); await chain.write("closeDrop", [], wait(say)); again("The drop is closed. Its totals are public."); });
  const list = $("#list"), preview = $("[data-preview]"), KEEP = `unlit.list.${V.vault}.${count}`;
  if (list) {
    const isIn = new Set(insiders);
    const show = () => {
      const rows = parseList(list.value, limit); try { sessionStorage.setItem(KEEP, list.value); } catch {}
      const name = (r) => (r.ok ? chain.short(r.who) : esc(String(r.who).slice(0, 16))), good = rows.filter((r) => !r.problem);
      preview.innerHTML = rows.length ? `<table><thead><tr><th scope="col">Wallet</th><th scope="col">Amount</th><th scope="col">What happens</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${name(r)}${isIn.has(r.who) ? " (insider)" : ""}</th><td>${r.amount == null ? "" : chain.bnb(r.amount)}</td><td class="${r.problem || r.over ? "bad" : "ok"}">${r.problem || (r.over ? "Over the limit, pays 0" : "Paid in full")}</td></tr>`).join("")}</tbody></table>` : "";
      $("[data-sum]").textContent = good.length ? `Pays out ${chain.bnb(good.reduce((n, r) => n + (r.over ? 0n : r.amount), 0n))} in all` : "";
      $("[data-public]").hidden = !good.length; $(".minis").innerHTML = good.slice(0, 8).map((r) => card(name(r), "Sealed")).join("") + (good.length > 8 ? `<p style="align-self:center">and ${good.length - 8} more</p>` : "");
    };
    try { list.value = sessionStorage.getItem(KEEP) || ""; } catch {} list.oninput = show; show();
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
  if (flash) { const p = document.createElement("p"); p.className = "pan mint"; p.style.cssText = "margin-top:24px;padding:16px 22px;font-weight:600"; p.setAttribute("role", "status"); p.textContent = flash; flash = null; $(".pg > .lead").after(p); }
}
let flash = null;

// ---------- privacy ----------
function privacy() {
  shell("privacy", `<div class="w pg">${intro("Who can link you?", "Opening a reward means asking servers about your wallet. Through Nym, they see a wallet, but not where it came from.")}<div data-live></div></div>`);
  const live = $("[data-live]"); let route = "";
  const draw = () => {
    const on = nym.state === "on", off = !wanted(), busy = nym.state === "connecting", by = new Map();
    for (const e of nym.log) { const k = e.site + e.via, x = by.get(k) || { ...e, n: 0 }; x.n++; by.set(k, x); }
    const via = { nym: "Through Nym", copy: "This site's own copy", direct: "Direct" };
    const title = off ? "Private connection is off" : on ? "Private connection is on" : busy ? "Private connection is starting" : nym.state === "failed" ? "It didn't connect" : "Private connection is ready";
    const say = off ? "You turned it off. Zama and the BNB testnet server can see your IP address." : on ? `It took ${Math.round(nym.setupMs / 1000)} seconds to connect.` : busy ? "This takes up to a minute." : nym.state === "failed" ? "Nothing that names your wallet is sent until it does. Try again." : "It starts by itself before anything that names your wallet.";
    live.innerHTML = `<section class="pan blue link3 ${off ? "off" : ""}"><div class="line" style="align-items:center"><h2 style="font-size:28px;letter-spacing:-.035em;color:inherit">${title}</h2><button class="sw" role="switch" aria-checked="${!off}" aria-label="Private connection" data-pref><i></i></button></div>
      <div class="boxes"><div><strong>You</strong><p>Your wallet and your IP address</p></div><div class="mid"><strong>${off ? "Straight through" : "Nym mixnet"}</strong><p>${off ? "Nothing in between" : "Mixes your request with other people's"}</p></div><div><strong>Zama and BNB servers</strong><p class="see">${off ? "See your wallet and your IP address together" : "See a wallet, but not your address"}</p></div></div>
      <div class="row"><p role="status" style="flex:1 1 300px">${say}</p>${!off && !on ? `<button class="btn main" data-on ${busy ? "disabled" : ""}>Connect now</button>` : ""}${on ? `<button class="btn" data-check>Compare addresses</button>` : ""}</div>${route ? `<p style="margin-top:14px">${route}</p>` : on ? `<p class="small" style="margin-top:14px">Asks ipify.org which address it sees, once directly and once through Nym.</p>` : ""}</section>
      <div class="two after2"><section><h2>This visit</h2><p style="margin-top:14px">Every request this page made to another site.</p>${by.size ? `<div class="tablebox" style="margin-top:22px"><table><thead><tr><th scope="col">Site</th><th scope="col">Route</th><th scope="col">Requests</th></tr></thead><tbody>${[...by.values()].map((e) => `<tr><td style="overflow-wrap:anywhere">${esc(e.site)}</td><td>${via[e.via]}</td><td>${e.n}</td></tr>`).join("")}</tbody></table></div>` : `<p style="margin-top:14px"><strong>None yet.</strong></p>`}${on ? `<p style="margin-top:18px">Your browser's own log shows <strong>${leaks()}</strong> direct requests to other sites since the private connection came on.</p>` : ""}</section>
      <section><h2>What it can't hide</h2><ul class="plain" style="margin-top:22px"><li>Public pages load drop lists directly. Those requests are the same for everyone and don't name your wallet.</li><li>Your wallet app sends transactions through its own server, outside this page.</li><li>This site's host sees that you visited, like any website.</li><li>Zama's public key file is too big for the mixnet, so this site serves its own copy. Your browser checks that copy against Zama's onchain record before using it.</li></ul></section></div>`;
    const c = $("[data-on]"); if (c) c.onclick = () => goPrivate().catch(() => {});
    const k = $("[data-check]"); if (k) k.onclick = async () => { k.disabled = true; k.textContent = "Checking"; try { const x = await compareRoutes(); route = x.different ? `Through Nym, sites see <strong>${esc(x.exit)}</strong>. That is not your address.` : "Both routes showed the same address, so something is wrong."; } catch (e) { console.error(e); route = "The check didn't finish. Try again."; } draw(); };
    $("[data-pref]").onclick = () => { want(!wanted()); draw(); $("[data-pref]").focus(); };
  };
  const stop = onNym(() => (live.isConnected ? draw() : stop())); draw();
}

// ---------- routes ----------
async function route() {
  view.visit++; const v = view.visit; let [, page, id, ...more] = location.hash.split("/");
  const token = page === "t" && isAddress(id || "", { strict: false }); chain.useVault(token ? id : null);
  if (token) [page = "rewards", id] = more;
  if (page) warmUp();
  try { if (page === "rewards") await rewards(/^\d+$/.test(id || "") ? Number(id) : null); else if (page === "project") await project(); else if (page === "privacy") privacy(); else if (page === "how") how(); else if (page === "launch") await (await import("./launch.js")).launch(); else home(); }
  catch (e) { console.error(e); if (v !== view.visit) return; shell(page, `<div class="w pg">${intro("That didn't load.", esc(chain.explain(e)))}<div class="row" style="margin-top:28px"><button class="btn main" data-r>Try again</button></div></div>`); $("[data-r]").onclick = route; }
}
// A tab left open across an update asks for files that no longer exist. Reload it once.
addEventListener("vite:preloadError", (e) => { try { if (Date.now() - Number(sessionStorage.getItem("unlit.reload") || 0) > 60000) { e.preventDefault(); sessionStorage.setItem("unlit.reload", Date.now()); location.reload(); } } catch {} });
addEventListener("hashchange", () => { scrollTo(0, 0); route(); });
/** Connects through Nym in the background, so most of the wait is over before anyone clicks. */
let warmed = false;
function warmUp() {
  if (warmed || navigator.connection?.saveData) return; warmed = true;
  const go = (again) => goPrivate().then(chain.warm).catch(() => again && setTimeout(go, 5000)); // Nym gateways sometimes drop the first try
  setTimeout(() => go(true), 1500);
}
onNym(nymLine);
chain.onWallet(route);
route(); chain.reconnect();
