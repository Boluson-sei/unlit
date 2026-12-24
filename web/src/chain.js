// Everything that touches the wallet, BNB testnet or Zama.
import { createPublicClient, createWalletClient, custom, http, getAddress, formatUnits, parseUnits, BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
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

// Wallets announce themselves (EIP-6963), so Rabby is found even next to MetaMask.
const found = new Map();
addEventListener("eip6963:announceProvider", (e) => found.set(e.detail.info.rdns, e.detail));
dispatchEvent(new Event("eip6963:requestProvider"));
const provider = () => (found.get("io.rabby") || [...found.values()][0])?.provider || window.ethereum;

export const wallet = { address: null, client: null };
const changed = new Set();
export const onWallet = (fn) => changed.add(fn);
let bound = null;
function use(p, accounts) {
  wallet.address = accounts?.[0] ? getAddress(accounts[0]) : null;
  wallet.client = wallet.address ? createWalletClient({ account: wallet.address, chain: bscTestnet, transport: custom(p) }) : null;
  sdkFor = null;
  if (bound !== p) { bound = p; p.on?.("accountsChanged", (a) => use(p, a)); }
  changed.forEach((f) => f());
}
export async function connect() {
  const p = provider();
  if (!p) throw new Error("No wallet found. Install Rabby in this browser, then reload the page.");
  use(p, await p.request({ method: "eth_requestAccounts" }));
  await rightChain();
}
export async function reconnect() {
  await new Promise((r) => setTimeout(r, 150));
  const p = provider(); if (!p) return;
  try { const a = await p.request({ method: "eth_accounts" }); if (a?.length) use(p, a); } catch {}
}
async function rightChain() {
  if ((await wallet.client.getChainId()) === bscTestnet.id) return;
  try { await wallet.client.switchChain({ id: bscTestnet.id }); }
  catch (e) { if (e instanceof UserRejectedRequestError) throw e; await wallet.client.addChain({ chain: bscTestnet }); await wallet.client.switchChain({ id: bscTestnet.id }); }
}

// --- contracts ---
const KEY = "unlit.vault.v1";
let chosen = null; // the vault of a launched token, when one is open
export const useVault = (address) => { chosen = address ? getAddress(address) : null; };
export const base = () => (chosen ? `#/t/${chosen}/` : "#/");
export const isLaunch = () => !!chosen;
export function vault() { if (chosen) return { vault: chosen, bnbToken: live.bnbToken }; try { return live.vault ? live : JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
async function done(hash, onHash) {
  onHash?.(hash);
  const r = await pub.waitForTransactionReceipt({ hash, confirmations: 2 });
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
export const read = (functionName, args = []) => pub.readContract({ address: vault().vault, abi: C.RewardVault.abi, functionName, args });
export async function write(functionName, args, onHash, say) {
  await goPrivate(say);
  await rightChain();
  const call = { address: vault().vault, abi: C.RewardVault.abi, functionName, args, account: wallet.address };
  await pub.simulateContract(call); // catches a refusal before the wallet opens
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
  await pub.simulateContract(full);
  return done(await wallet.client.writeContract({ ...full, chain: bscTestnet }), onHash);
}
export async function create(contract, onHash) { await rightChain(); return done(await wallet.client.deployContract(contract), onHash); }
export const launchFactory = live.factory || null;
export const privateToken = live.bnbToken;
export const waiting = () => pub.getBalance({ address: vault().vault });
export const potHandle = () => pub.readContract({ address: vault().bnbToken, abi: C.PrivateBNB.abi, functionName: "confidentialBalanceOf", args: [vault().vault] });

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
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled it in your wallet. Nothing changed.";
    const r = e.walk((x) => x instanceof ContractFunctionRevertedError); if (r?.data?.errorName) return WORDS[r.data.errorName] || r.data.errorName;
    if (/insufficient funds/i.test(e.message)) return "Your wallet doesn't have enough test BNB for this.";
    return e.shortMessage || e.message;
  }
  if (e?.code === 4001 || /reject|denied/i.test(e?.message || "")) return "You cancelled it in your wallet. Nothing changed.";
  return e?.message || "Something went wrong. Try again.";
}
