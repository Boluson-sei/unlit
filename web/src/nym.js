// Private connection. Once it is on, every request this page makes to another site goes through the Nym mixnet.
const direct = globalThis.fetch.bind(globalThis);
export const RPC_HOST = "bsc-testnet-rpc.publicnode.com", ZAMA_HOST = "relayer.testnet.zama.org";
const NAMES = { [RPC_HOST]: "BNB testnet", [ZAMA_HOST]: "Zama", "ethereum-sepolia-rpc.publicnode.com": "Zama's onchain key record", "api.ipify.org": "ipify.org" };
const nameOf = (host) => NAMES[host] || (/^zama-.*amazonaws\.com$/.test(host) ? "Zama key files" : host);
const PREF = "unlit.private";
export const nym = { state: "off", onAt: null, setupMs: null, log: [] };
const watchers = new Set();
export const onNym = (f) => { watchers.add(f); return () => watchers.delete(f); };
const tell = () => watchers.forEach((f) => f());
export const wanted = () => { try { return localStorage.getItem(PREF) !== "off"; } catch { return true; } };
export function want(on) { try { localStorage.setItem(PREF, on ? "on" : "off"); } catch {} if (!on && nym.state === "on") location.reload(); tell(); }

let mix = null, keys = {}, starting = null;
async function record(url, via, run) {
  const e = { site: nameOf(url.host), host: url.host, via, at: performance.now(), ms: null, ok: null };
  nym.log.push(e); if (nym.log.length > 400) nym.log.shift();
  try { const r = await run(); e.ok = true; return r; } catch (x) { e.ok = false; throw x; } finally { e.ms = Math.round(performance.now() - e.at); tell(); }
}
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url ?? input, location.href);
  if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return direct(input, init);
  if (keys[url.href]) return record(url, "copy", () => direct(keys[url.href], { method: init?.method, signal: init?.signal }));
  if (nym.state === "on") return record(url, "nym", () => mix.mixFetch(input, init));
  return record(url, "direct", () => direct(input, init));
};

/** Turns the private connection on, once per visit. Never falls back to a direct one by itself. */
export function goPrivate(say) {
  if (!wanted() || nym.state === "on") return Promise.resolve();
  say?.("Connecting privately through Nym. This takes up to a minute, once per visit.");
  return (starting ||= (async () => {
    const t = performance.now(); nym.state = "connecting"; tell();
    try {
      const limit = new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 120000));
      await Promise.race([limit, (async () => {
        const [m, k] = await Promise.all([import("./mix.js"), direct("/zama/keys.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
        await m.setupMixTunnel();
        // The first request to each site is slow, so make it here and not in the middle of an action.
        await Promise.all([
          m.mixFetch(`https://${ZAMA_HOST}/v2/keyurl`).then((r) => r.text()),
          m.mixFetch(`https://${RPC_HOST}`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' }).then((r) => r.text()),
        ]);
        mix = m; keys = k;
      })()]);
      nym.state = "on"; nym.onAt = performance.now(); nym.setupMs = Math.round(nym.onAt - t);
    } catch (e) {
      console.error(e); nym.state = "failed";
      throw new Error("The private connection didn't start, so nothing was sent. Try again, or turn it off on the Privacy page.");
    } finally { starting = null; tell(); }
  })());
}

/** What the browser itself says it sent straight to any other site since the private connection came on. The address check is meant to be direct, so it is left out. */
export function leaks() {
  if (nym.onAt == null) return null;
  return performance.getEntriesByType("resource").filter((r) => r.startTime > nym.onAt && ![location.host, "api.ipify.org"].includes(new URL(r.name).host) && /^https?:/.test(r.name)).length;
}
/** Asks an outside site which address it sees, once directly and once through Nym. */
export async function compareRoutes() {
  const ask = async (f) => (await (await f("https://api.ipify.org?format=json")).json()).ip;
  const [mine, exit] = [await ask(direct), await ask(mix.mixFetch)];
  return { different: mine !== exit, exit };
}
performance.setResourceTimingBufferSize?.(2000);
