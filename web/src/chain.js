// Everything that touches the wallet, BNB testnet or Zama.
import { createPublicClient, createWalletClient, custom, http, getAddress, formatUnits, parseUnits, parseAbi, BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { bscTestnet } from "viem/chains";
import C from "./contracts.json";
import live from "./deployed.json";
import { goPrivate } from "./nym.js";

export const RPC = "https://bsc-testnet-rpc.publicnode.com";
export const WBNB = "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd";
export const EXPLORER = "https://testnet.bscscan.com";
export const pub = createPublicClient({ chain: bscTestnet, transport: http(RPC, { fetchFn: (u, o) => fetch(u, o), timeout: 60_000, batch: true }) });
export const units = (text) => { const t = String(text).trim(); if (!/^\d+(\.\d{1,6})?$/.test(t)) return null; return parseUnits(t, 6); };
export const bnb = (u) => `${formatUnits(u, 6)} BNB`;
export const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

// Wallets announce themselves (EIP-6963), so several can live in one browser and the person picks.
const found = new Map(), finders = new Set(), LAST = "unlit.wallet";
addEventListener("eip6963:announceProvider", (e) => { const { info, provider } = e.detail || {}; if (!info?.rdns || !provider) return; const isNew = !found.has(info.rdns); found.set(info.rdns, { id: info.rdns, name: info.name, icon: info.icon, provider }); if (isNew) finders.forEach((f) => f()); });
export const lookForWallets = () => dispatchEvent(new Event("eip6963:requestProvider"));
export const onFound = (f) => { finders.add(f); return () => finders.delete(f); };
lookForWallets();
export function wallets() {
  if (!found.size && window.ethereum) return [{ id: "injected", name: window.ethereum.isMetaMask ? "MetaMask" : "Browser wallet", provider: window.ethereum }];
  return [...found.values()].sort((x, y) => x.name.localeCompare(y.name));
}
const remember = (id) => { try { localStorage.setItem(LAST, id); } catch {} };

export const wallet = { address: null, client: null, name: null };
const changed = new Set(), bound = new Set();
export const onWallet = (fn) => changed.add(fn);
let current = null;
function use(w, accounts) {
  current = w?.provider || null; const p = current;
  wallet.address = accounts?.[0] ? getAddress(accounts[0]) : null; wallet.name = wallet.address ? w.name : null;
  wallet.client = wallet.address ? createWalletClient({ account: wallet.address, chain: bscTestnet, transport: custom(p) }) : null;
  sdkFor = null;
  if (p && !bound.has(p)) { bound.add(p); p.on?.("accountsChanged", (a) => { if (current === p) use(w, a); }); }
  changed.forEach((f) => f());
}
export async function connectTo(w) {
  const a = await w.provider.request({ method: "eth_requestAccounts" });
  if (!a?.length) throw new Error("The wallet didn't share an address. Unlock it and try again.");
  remember(w.id); use(w, a);
  await rightChain();
}
/** Zama's SDK keeps the signed permission (for up to 30 days) and opened amounts in this browser. Emptying its store means the next reward needs a new signature. */
const forget = () => new Promise((ok, no) => {
  const q = indexedDB.open("CredentialStore"); let fresh = false;
  q.onupgradeneeded = () => { fresh = true; q.transaction.abort(); }; // nothing was ever saved, so don't leave an empty store behind
  q.onerror = () => (fresh ? ok() : no(q.error));
  q.onsuccess = () => {
    const db = q.result, names = [...db.objectStoreNames]; if (!names.length) { db.close(); return ok(); }
    const t = db.transaction(names, "readwrite"); names.forEach((n) => t.objectStore(n).clear());
    t.oncomplete = () => { db.close(); ok(); }; t.onabort = () => { db.close(); no(t.error); };
  };
});
/** Forgets the wallet here, what it signed, and asks the wallet app to forget this site. Not every wallet app supports the last part. */
export async function disconnect() {
  const p = current; remember("none"); use(null, null);
  await forget().catch((e) => console.error("Couldn't clear the saved permission.", e));
  await p?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => {});
}
export async function reconnect() {
  await new Promise((r) => setTimeout(r, 150));
  let last = null; try { last = localStorage.getItem(LAST); } catch {}
  if (last === "none") return;
  const all = wallets(), w = last ? all.find((x) => x.id === last) : all.find((x) => x.id === "io.rabby") || all[0]; if (!w) return;
  try { const a = await w.provider.request({ method: "eth_accounts" }); if (a?.length) use(w, a); } catch {}
}
async function rightChain() {
  if ((await wallet.client.getChainId()) === bscTestnet.id) return;
  try { await wallet.client.switchChain({ id: bscTestnet.id }); }
  catch (e) { if (e instanceof UserRejectedRequestError) throw e; await wallet.client.addChain({ chain: bscTestnet }); await wallet.client.switchChain({ id: bscTestnet.id }); }
}

// --- contracts ---
const TOKEN = parseAbi(["function taxToken() view returns (address)", "function balanceOf(address) view returns (uint256)"]);
const KEY = "unlit.vault.v1";
let chosen = null; // the vault of a launched token, when one is open
export const useVault = (address) => { chosen = address ? getAddress(address) : null; };
export const base = () => (chosen ? `#/t/${chosen}/` : "#/");
export const isLaunch = () => !!chosen;
export function vault() { if (chosen) return { vault: chosen, bnbToken: live.bnbToken }; try { return live.vault ? live : JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
async function done(hash, onHash) {
  onHash?.(hash);
  const r = await pub.waitForTransactionReceipt({ hash, confirmations: 2, retryCount: 12, timeout: 240_000 }); sentAt = Date.now();
  if (r.status !== "success") throw new Error("The network rejected this transaction. Nothing changed.");
  return r;
}
export async function deploy(step) {
  await goPrivate(step);
  await rightChain();
  const half = JSON.parse(sessionStorage.getItem(KEY + ".half") || "null");
  let bnbToken = half;
  if (!bnbToken) {
    step("Approve step 1 of 2 in your wallet: the private BNB contract.");
    const r = await done(await wallet.client.deployContract({ ...C.PrivateBNB, args: [WBNB] }), () => step("Step 1 of 2 is being confirmed."));
    bnbToken = getAddress(r.contractAddress); sessionStorage.setItem(KEY + ".half", JSON.stringify(bnbToken));
  }
  step("Approve step 2 of 2 in your wallet: the reward vault.");
  const r = await done(await wallet.client.deployContract({ ...C.RewardVault, args: [WBNB, bnbToken, wallet.address] }), () => step("Step 2 of 2 is being confirmed."));
  const v = { vault: getAddress(r.contractAddress), bnbToken }; save(v); sessionStorage.removeItem(KEY + ".half"); return v;
}
/** Checks a call before the wallet opens. The testnet answers from many servers, and one can lag a few seconds behind your last transaction, so a refusal right after one is asked again. */
let sentAt = 0;
async function dryRun(call) {
  for (let i = 0; ; i++) {
    try { return await pub.simulateContract(call); }
    catch (e) { const refused = e instanceof BaseError && e.walk((x) => x instanceof ContractFunctionRevertedError); if (i >= 4 || (refused && Date.now() - sentAt > 30_000)) throw e; await new Promise((r) => setTimeout(r, 2500)); }
  }
}
export const read = (functionName, args = []) => pub.readContract({ address: vault().vault, abi: C.RewardVault.abi, functionName, args });
export async function write(functionName, args, onHash, say) {
  await goPrivate(say);
  await rightChain();
  const call = { address: vault().vault, abi: C.RewardVault.abi, functionName, args, account: wallet.address };
  await dryRun(call); // catches a refusal before the wallet opens
  return done(await wallet.client.writeContract({ ...call, chain: bscTestnet }), onHash);
}
export async function topUp(amount, onHash, say) {
  await goPrivate(say);
  await rightChain();
  return done(await wallet.client.sendTransaction({ to: vault().vault, value: amount * 10n ** 12n }), onHash);
}
export async function send(call, onHash) {
  await rightChain();
  const full = { ...call, account: wallet.address };
  await dryRun(full);
  return done(await wallet.client.writeContract({ ...full, chain: bscTestnet }), onHash);
}
export async function create(contract, onHash) { await rightChain(); return done(await wallet.client.deployContract(contract), onHash); }
export const launchFactory = live.factory || null;
export const privateToken = live.bnbToken;
export const waiting = () => pub.getBalance({ address: vault().vault });
export const potHandle = () => pub.readContract({ address: vault().bnbToken, abi: C.PrivateBNB.abi, functionName: "confidentialBalanceOf", args: [vault().vault] });

/** Public facts about paid wallets. They can hint at an insider nobody named, and never prove it. */
export async function facts(list) {
  const token = chosen ? await pub.readContract({ address: chosen, abi: TOKEN, functionName: "taxToken" }) : null;
  return Promise.all(list.map(async (address) => {
    const [uses, code, held] = await Promise.all([pub.getTransactionCount({ address }), pub.getCode({ address }), token ? pub.readContract({ address: token, abi: TOKEN, functionName: "balanceOf", args: [address] }) : null]);
    return { uses, contract: !!code && !code.startsWith("0xef0100"), holds: held == null ? null : held > 0n }; // 0xef0100 marks a normal wallet with smart features
  }));
}

// --- Zama ---
let sdkFor = null;
async function zama() {
  if (sdkFor) return sdkFor;
  const [{ ZamaSDK }, { web }, { createConfig }, { bscTestnet: fhe }] = await Promise.all([import("@zama-fhe/sdk"), import("@zama-fhe/sdk/web"), import("@zama-fhe/sdk/viem"), import("@zama-fhe/sdk/chains")]);
  // Encryption stays on the main thread, so its requests go through nym.js like all the others.
  const config = createConfig({ chains: [{ ...fhe, network: RPC }], publicClient: pub, walletClient: wallet.client || createWalletClient({ chain: bscTestnet, transport: http(RPC) }), relayers: { [fhe.id]: web({ offloadEncrypt: false }) } });
  return (sdkFor = new ZamaSDK(config));
}
export async function encrypt(values, say) {
  await goPrivate(say);
  const sdk = await zama();
  return sdk.encrypt({ values: values.map((value) => ({ value, type: "euint64" })), contractAddress: vault().vault, userAddress: wallet.address });
}
/** items: [{ handle, contract }] */
export async function decrypt(items, say) {
  await goPrivate(say);
  await rightChain();
  const sdk = await zama();
  return sdk.decryption.decryptValues(items.map((i) => ({ encryptedValue: i.handle, contractAddress: i.contract })));
}
export async function openTotals(handles) {
  const key = "unlit.totals." + handles.join("."); // public and final, so one read is enough
  try { const old = JSON.parse(localStorage.getItem(key)); if (old) return old; } catch {}
  const sdk = await zama(), out = await sdk.decryption.decryptPublicValues(handles, { proof: false });
  const plain = Object.fromEntries(handles.map((h) => [h, String(out[h])]));
  try { localStorage.setItem(key, JSON.stringify(plain)); } catch {}
  return plain;
}
/** Loads Zama's code early, so the first encryption or decryption starts sooner. */
export const warm = () => Promise.all([import("@zama-fhe/sdk"), import("@zama-fhe/sdk/web"), import("@zama-fhe/sdk/viem"), import("@zama-fhe/sdk/chains")]).catch(() => {});

const WORDS = {
  NotProject: "Only the wallet that runs this vault can do that.", DropStillOpen: "Close the open drop first.", NoOpenDrop: "Open a drop first.",
  TooFewHolders: "Pay at least 3 holders before closing. With fewer, the total would give amounts away.", NothingToFund: "There is no BNB waiting in the vault.",
  BadBatch: "Send between 1 and 10 wallets at a time.", BadWallet: "One of the wallets isn't valid.", BadLimit: "The limit has to be more than 0.",
};
export function explain(e) {
  if (/tx ?pool|pool (is )?full|pool overflow/i.test(`${e?.message} ${e?.details}`)) return "BNB testnet is busy, so nothing was sent. Wait a minute and try again.";
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled it in your wallet. Nothing changed.";
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError); if (r?.data?.errorName) return WORDS[r.data.errorName] || r.data.errorName;
    if (/insufficient funds/i.test(e.message)) return "Your wallet doesn't have enough test BNB for this.";
    return e.shortMessage || e.message;
  }
  if (e?.code === 4001 || /reject|denied/i.test(e?.message || "")) return "You cancelled it in your wallet. Nothing changed.";
  return e?.message || "Something went wrong. Try again.";
}
