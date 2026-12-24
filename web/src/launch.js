// Launching a token on Flap with an Unlit vault, for real or as a free rehearsal.
import { parseAbi, encodeAbiParameters, encodeDeployData, keccak256, toHex, formatEther, parseEther, zeroAddress, zeroHash, getAddress, isAddress, maxUint256 } from "viem";
import F from "./flap.json";
import * as chain from "./chain.js";
import { goPrivate } from "./nym.js";
import { connect } from "./wallets.js";
import { $, esc, tx, addr, shell, act, step, view, rose } from "./ui.js";

const PORTAL = "0x000042108465206185A077Edc3F3fd2b49060000", TOKEN_IMPL = "0x7777c57ff7dc441c1715b2e36fa581c48B782222";
const ROUTER = "0xc9D63ddCB9549578057EAB6A83a543DdFEE2b8c3";
const FLOOR_USD = 750; // Flap's minimum when the whole supply goes into the pool
const portalAbi = parseAbi([
  "function launchTaxTokenV2((string name,string symbol,string meta,uint256 totalSupply,bytes32 salt,address quoteToken,uint8 dexId,uint256 poolQuote,uint256 poolToken,uint16 buyTaxRate,uint16 sellTaxRate,uint32 taxDuration,uint32 antiFarmerDuration,(uint8 feeType,uint16 bps,bytes configData)[] feeConfigs,uint8 antiSniperMode,uint32 exemptWindow,address[] exemptAddrs,uint256 creatorBuyQuote,bytes32 extensionID,bytes extensionData,address commissionReceiver) p,(uint8 target,address strategy,uint128 amount,bytes configData) d,(uint256 minOutputAmount,bytes permitData) b) payable returns (address token,address pool)",
  "function launchQuoteConfig(uint8,address) view returns (uint256 enabled,uint256 usd)", "function getLaunchVault(address) view returns (address vault,address factory)", "error LaunchLiquidityTooLow(uint256 have,uint256 need)", "error CreationPaused()"]);
const tokenAbi = parseAbi(["function name() view returns (string)", "function symbol() view returns (string)", "function taxProcessor() view returns (address)", "function taxToken() view returns (address)", "function marketQuoteBalance() view returns (uint256)", "function dispatch()", "function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)",
  "function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256,address[],address,uint256) payable", "function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256,uint256,address[],address,uint256)"]);
const FKEY = "unlit.factory.v1";
const factory = () => { try { return chain.launchFactory || JSON.parse(localStorage.getItem(FKEY)); } catch { return chain.launchFactory; } };
const bnb = (wei, n = 4) => `${Number(formatEther(wei)).toFixed(n).replace(/\.?0+$/, "")} BNB`;

/** Flap only accepts token addresses that end in 7777, so try salts until one does. */
async function mineSalt() {
  const init = keccak256(`0x3d602d80600a3d3981f3363d3d373d3d3d363d73${TOKEN_IMPL.slice(2)}5af43d82803e903d91602b57fd5bf3`).slice(2), head = `0xff${PORTAL.slice(2).toLowerCase()}`;
  const seed = BigInt(toHex(crypto.getRandomValues(new Uint8Array(24)))) << 64n;
  for (let i = 0n; ; i++) {
    const salt = keccak256(toHex(seed + i, { size: 32 })), hash = keccak256(`${head}${salt.slice(2)}${init}`);
    if (hash.endsWith("7777")) return { salt, token: getAddress(`0x${hash.slice(26)}`) };
    if (i % 3000n === 2999n) await new Promise((r) => setTimeout(r));
  }
}
const params = (f, salt, liquidity, vaultFactory) => ({
  name: f.name, symbol: f.symbol, meta: "", totalSupply: parseEther("1000000"), salt, quoteToken: zeroAddress, dexId: 0, poolQuote: liquidity, poolToken: parseEther("1000000"),
  buyTaxRate: f.tax, sellTaxRate: f.tax, taxDuration: 365 * 86400, antiFarmerDuration: 86400,
  feeConfigs: [{ feeType: 4, bps: 10000, configData: encodeAbiParameters([{ type: "tuple", components: [{ type: "address" }, { type: "bytes" }] }], [[vaultFactory, encodeAbiParameters([{ type: "address[]" }], [f.insiders])]]) }],
  antiSniperMode: 0, exemptWindow: 0, exemptAddrs: [], creatorBuyQuote: 0n, extensionID: zeroHash, extensionData: "0x", commissionReceiver: zeroAddress });
const factoryArgs = () => ({ abi: F.LaunchVaultFactory.abi, bytecode: F.LaunchVaultFactory.bytecode, args: [chain.WBNB, chain.privateToken] });
async function minimum() {
  const [on, usd] = await chain.pub.readContract({ address: PORTAL, abi: portalAbi, functionName: "launchQuoteConfig", args: [0, zeroAddress] });
  if (!on || !usd) throw new Error("Flap isn't taking launches in BNB right now.");
  return (parseEther(String(FLOOR_USD)) * 10n ** 18n) / usd;
}
function explain(e) {
  const d = e?.walk?.((x) => x?.data?.errorName)?.data;
  if (d?.errorName === "LaunchLiquidityTooLow") return new Error("Flap wants more BNB in the trading pool for this launch.");
  if (d?.errorName === "CreationPaused") return new Error("Flap has paused new launches.");
  return e;
}

// Fixed stand-in addresses. They only exist inside the simulated call.
const STAGE = getAddress("0x00000000000000000000000000000000000e4ea1"), STAGE_FACTORY = getAddress("0x00000000000000000000000000000000000f1a90");
let code = null;
async function rehearse(form, say) {
  if (form.insiders.length) await goPrivate(say);
  say("Finding a token address that Flap accepts.");
  const [{ salt }, min, block] = await Promise.all([mineSalt(), minimum(), chain.pub.getBlockNumber()]);
  say("Launching and trading against Flap's live contracts.");
  code ||= await Promise.all([chain.pub.call({ data: encodeDeployData(factoryArgs()) }), chain.pub.call({ data: F.Rehearsal.bytecode })]).then((x) => x.map((r) => r.data)).catch((e) => { code = null; throw e; });
  const { result } = await chain.pub.simulateContract({ address: STAGE, abi: F.Rehearsal.abi, functionName: "run", args: [PORTAL, ROUTER, chain.WBNB, params(form, salt, min, STAGE_FACTORY), parseEther("0.5"), 10n], gas: 45_000_000n,
    stateOverride: [{ address: STAGE, code: code[1], balance: parseEther("1000") }, { address: STAGE_FACTORY, code: code[0] }] }).catch((e) => { throw explain(e); });
  return { ...result, min, block };
}

function readForm() {
  const blank = ["#name", "#symbol"].map((q) => $(q)).find((el) => !el.value.trim()); blank?.focus();
  const need = (x, m) => { if (!x) throw new Error(m); return x; };
  const name = need($("#name").value.trim(), "Give the token a name."), symbol = need($("#symbol").value.trim(), "Give the token a symbol.");
  need(name.length <= 40 && /^[\x20-\x7e]+$/.test(name), "Use up to 40 plain letters, numbers or spaces for the name."); need(/^[A-Za-z0-9]{2,12}$/.test(symbol), "Use 2 to 12 letters or numbers for the symbol.");
  const t = $("#tax").value.trim(); need(/^\d+(\.\d)?$/.test(t) && +t >= 1 && +t <= 10, "Set the tax between 1 and 10 percent.");
  const list = $("#insiders").value.split(/[\s,;]+/).filter(Boolean); list.forEach((a) => need(isAddress(a, { strict: false }) && BigInt(a), `${a} isn't a wallet address.`)); need(list.length <= 20, "Name up to 20 insiders.");
  return { name, symbol, tax: Math.round(+t * 100), insiders: [...new Set(list.map((a) => getAddress(a)))] };
}

async function realLaunch(form, say) {
  await goPrivate(say);
  const min = await minimum(), have = await chain.pub.getBalance({ address: chain.wallet.address });
  if (have < min + parseEther("0.004")) throw new Error(`Flap needs ${bnb(min)} in the trading pool. This wallet has ${bnb(have)}. The rehearsal works without any.`);
  let f = factory();
  if (!f) {
    say("Approval 1 of 2: create the vault factory. This happens once.");
    const r = await chain.create(factoryArgs(), (h) => say(`Creating the factory. ${tx(h)}`)); f = getAddress(r.contractAddress);
    try { localStorage.setItem(FKEY, JSON.stringify(f)); } catch {}
  }
  say("Finding a token address that Flap accepts."); const { salt, token } = await mineSalt();
  say(`Approve the launch in your wallet. It puts ${bnb(min)} into the token's trading pool for good.`);
  await chain.send({ address: PORTAL, abi: portalAbi, functionName: "launchTaxTokenV2", args: [params(form, salt, min, f), { target: 0, strategy: zeroAddress, amount: 0n, configData: "0x" }, { minOutputAmount: 0n, permitData: "0x" }], value: min }, (h) => say(`Launching. ${tx(h)}`)).catch((e) => { throw explain(e); });
  const [vault] = await chain.pub.readContract({ address: PORTAL, abi: portalAbi, functionName: "getLaunchVault", args: [token] });
  location.hash = `#/t/${vault}/project`;
}

const draft = {};
export async function launch() {
  const v = view.visit;
  shell("launch", `<section class="w pg"><div class="make"><div><h1>Launch a token with fair rewards</h1><p class="lead">It launches on Flap with its own reward vault. Trading tax pays for the rewards, and nobody can go over the limit.</p>
      <div class="pair"><label class="field">Name<input id="name" maxlength="40" autocomplete="off"></label><label class="field">Symbol<input id="symbol" maxlength="12" autocomplete="off" autocapitalize="characters"></label></div>
      <label class="field"><span class="line"><span>Tax on each trade</span><output data-tax></output></span><input id="tax" type="range" min="1" max="10" step="0.5" value="5"></label>
      <label class="field">Insider wallets, one per line<textarea id="insiders" style="min-height:104px" spellcheck="false" placeholder="Leave empty if there are none"></textarea><span class="small" style="font-weight:400">You always count as an insider yourself. Everyone can see this list.</span></label>
      <div class="do"><div class="row"><button class="btn main" data-try>Rehearse the launch</button><span>Free, and no wallet needed</span></div><p class="status" role="status"></p></div></div>
    <div><div class="rc lit ticket">${rose}<span class="line"><span data-name></span><span>1,000,000 tokens</span></span><span><strong class="big" data-symbol></strong><span class="note" data-pays></span></span></div>
      <section class="pan mint" data-result><h3>Try it before you spend anything</h3><p style="margin-top:12px">A rehearsal runs the whole launch and some trades against Flap's live testnet contracts, then throws the result away. You see how much tax would reach the vault.</p></section></div></div></section>
    <section class="band sun"><div class="w" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:26px 60px"><div style="flex:1 1 420px"><h2>Ready for the real one?</h2><p data-need style="margin-top:16px;max-width:48ch;font-size:19px">Checking what Flap needs.</p></div><div class="do"><button class="btn ink" data-real>${chain.wallet.address ? "Launch on testnet" : "Connect wallet"}</button><p class="status" role="status" style="max-width:44ch"></p></div></div></section>
    <div data-tokens></div>`);
  const paint = () => { const s = $("#symbol").value.trim(); $("[data-name]").textContent = $("#name").value.trim(); $("[data-symbol]").textContent = s || "\u00a0"; /* blank until someone types */ $("[data-symbol]").classList.toggle("long", s.length > 7); $("[data-tax]").textContent = `${$("#tax").value}%`; $("[data-pays]").textContent = `${$("#tax").value}% tax on every trade pays for rewards`; };
  for (const id of ["name", "symbol", "tax", "insiders"]) { const el = $(`#${id}`); if (draft[id] != null) el.value = draft[id]; el.oninput = () => { draft[id] = el.value; paint(); }; } // connecting a wallet redraws the page
  paint();
  const say = (b) => { const s = $(".status", b.closest(".do")); return (m, bad) => { if (v !== view.visit) return; s.innerHTML = m; s.classList.toggle("bad", !!bad); }; };
  $("[data-try]").onclick = (e) => { const out = $("[data-result]"), tell = say(e.currentTarget); act(e.currentTarget, "Rehearsing", async () => {
    const form = readForm(), r = await rehearse(form, tell); if (v !== view.visit) return; tell("");
    out.innerHTML = `<h3>The rehearsal worked</h3><ol class="run"><li class="line"><span>Into the trading pool</span><strong>${bnb(r.min)}</strong></li><li class="line"><span>Reward vault</span><strong>Created by Flap</strong></li><li class="line"><span>Insiders on record, with you</span><strong>${form.insiders.length + 1}</strong></li>
      <li class="line"><span>Traded at ${form.tax / 100}% tax</span><strong>${bnb(r.traded, 2)}</strong></li><li class="line sum"><span>Reached the vault</span><strong>${r.tax ? `+${bnb(r.tax)}` : "0 BNB"}</strong></li></ol>
      <p class="small">${r.tax ? "" : "Flap collects tax in batches, so this rate needs more trading first. "}Simulated at block ${r.block} of BNB testnet. Nothing was spent and no token was created.</p>`;
    if (innerWidth < 960) out.scrollIntoView({ block: "center" });
  }, tell); };
  $("[data-real]").onclick = (e) => act(e.currentTarget, "Working", chain.wallet.address ? () => realLaunch(readForm(), say($("[data-real]"))) : connect, say(e.currentTarget));
  minimum().then((m) => { if (v === view.visit) $("[data-need]").innerHTML = `Flap needs at least <strong>${bnb(m)}</strong> for the trading pool, and it stays there for good. You'll approve ${factory() ? "once" : "twice"}.`; }).catch((e) => { console.error(e); if (v === view.visit) $("[data-need]").textContent = chain.explain(e); });
  const f = factory(); if (f) try {
    const list = await chain.pub.readContract({ address: f, abi: F.LaunchVaultFactory.abi, functionName: "tokens" }); const last = [...list].reverse().slice(0, 8);
    const rows = await Promise.all(last.map(async (t) => [t, await chain.pub.readContract({ address: t, abi: tokenAbi, functionName: "name" }), await chain.pub.readContract({ address: f, abi: F.LaunchVaultFactory.abi, functionName: "vaultOf", args: [t] })]));
    if (v === view.visit && rows.length) $("[data-tokens]").innerHTML = `<section class="w" style="padding-top:80px;padding-bottom:90px"><h2>Launched here</h2><p class="lead">Each token has its own vault and drops.</p><ul class="plain" style="margin-top:22px">${rows.map(([t, n, x]) => `<li><a href="#/t/${x}/rewards">${esc(n)}</a>, token ${addr(t)}</li>`).join("")}</ul></section>`;
  } catch (e) { console.error(e); }
}

/** The extra step on a launched token's page: make trades and collect the tax. */
export async function taxStep() {
  const token = await chain.pub.readContract({ address: chain.vault().vault, abi: tokenAbi, functionName: "taxToken" });
  const read = (address, functionName, args = []) => chain.pub.readContract({ address, abi: tokenAbi, functionName, args });
  const [name, processor] = await Promise.all([read(token, "name"), read(token, "taxProcessor")]), ready = await read(processor, "marketQuoteBalance");
  const path = [chain.WBNB, token], soon = () => BigInt(Math.floor(Date.now() / 1000) + 1200), hit = (say) => (h) => say(`Confirming on BNB testnet. ${tx(h)}`);
  return { name, html: step("Collect trading tax", `${esc(name)} pays its tax to this vault.`, `<p>Token ${addr(token)}. Ready to collect: <strong>${bnb(ready)}</strong></p>
      <label class="field">Test BNB to trade with<input id="trade" inputmode="decimal" value="0.1"></label><p class="small">This buys the token and sells it straight back, so most of the BNB returns to you. Flap collects tax in batches, so it can take a few rounds.</p>
      <div class="row"><button class="btn main" data-trade>Make a test trade</button><button class="btn" data-collect ${ready ? "" : "disabled"}>Collect the tax</button></div><p class="status" role="status"></p>`),
    trade: async (say) => {
      const a = chain.units($("#trade").value); if (!a) throw new Error("Enter an amount like 0.1.");
      const me = chain.wallet.address; say("Approve the buy.");
      await chain.send({ address: ROUTER, abi: tokenAbi, functionName: "swapExactETHForTokensSupportingFeeOnTransferTokens", args: [0n, path, me, soon()], value: a * 10n ** 12n }, hit(say));
      if (!(await read(token, "allowance", [me, ROUTER]))) { say("Approve letting the exchange sell your tokens."); await chain.send({ address: token, abi: tokenAbi, functionName: "approve", args: [ROUTER, maxUint256] }, hit(say)); }
      say("Approve the sale."); await chain.send({ address: ROUTER, abi: tokenAbi, functionName: "swapExactTokensForETHSupportingFeeOnTransferTokens", args: [await read(token, "balanceOf", [me]), 0n, [...path].reverse(), me, soon()] }, hit(say));
    },
    collect: async (say) => { say("Approve moving the tax to the vault."); await chain.send({ address: processor, abi: tokenAbi, functionName: "dispatch" }, hit(say)); say("Approve making it private."); await chain.write("fund", [], hit(say)); } };
}
