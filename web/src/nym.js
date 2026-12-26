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
export function want(on) { try { localStorage.setItem(PREF, on ? "on" : "off"); } catch {} if (!on && nym.onAt != null) location.reload(); tell(); }

let mix = null, copy = null, keys = {}, starting = null, again = 0, checking = null, okAt = 0, inFlight = 0;
const FRESH = 45_000, WAIT = 15_000;
async function record(url, via, run) {
  const e = { site: nameOf(url.host), host: url.host, via, at: performance.now(), ms: null, ok: null };
  nym.log.push(e); if (nym.log.length > 400) nym.log.shift();
  try { const r = await run(); e.ok = true; return r; } catch (x) { e.ok = false; throw x; } finally { e.ms = Math.round(performance.now() - e.at); tell(); }
}
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url ?? input, location.href);
  if (!/^https?:$/.test(url.protocol) || url.origin === location.origin) return direct(input, init);
  if (keys[url.href]) return record(url, "copy", () => direct(keys[url.href], { method: init?.method, signal: init?.signal }));
  // Once private, always private for this visit: a dead connection is replaced or the request fails. It never goes direct.
  if (nym.onAt != null) return alive().then(() => record(url, "nym", async () => {
    inFlight++;
    try { const r = await mix.mixFetch(input, init); okAt = performance.now(); return r; } catch (e) { okAt = 0; throw e; } finally { inFlight--; }
  }));
  return record(url, "direct", () => direct(input, init));
};

const ping = () => record(new URL(`https://${RPC_HOST}`), "nym", () => mix.mixFetch(`https://${RPC_HOST}`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}', signal: AbortSignal.timeout(WAIT) }).then((r) => r.text()));
/** A connection can die while the tab sits idle and still say it is on. Before using one that has been quiet, ask it a small question, and replace it if there is no answer. */
export function alive() {
  if (nym.state !== "on") return goPrivate(null, true);
  if (inFlight || performance.now() - okAt < FRESH) return Promise.resolve(); // a request under way (a sealed amount can take over a minute) must not be cut off
  return (checking ||= ping().then(() => { okAt = performance.now(); }, () => { if (nym.state === "on") nym.state = "lost"; return goPrivate(null, true); }).finally(() => (checking = null)));
}
const check = () => { if (nym.state === "on" && !document.hidden) alive().catch(() => {}); };
document.addEventListener("visibilitychange", check); addEventListener("online", check); setInterval(check, 60_000);

/** One attempt at a connection, with its own copy of the library and its own identity. */
async function join() {
  const n = again++;
  const limit = new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 75_000));
  await Promise.race([limit, (async () => {
    // The library can't restart once it stops, so a new connection needs a new copy of it. The # makes the browser load one without downloading it again.
    const old = copy, first = await import("./mix.js"), fresh = n ? import(/* @vite-ignore */ `${first.here}#${n}`) : first;
    if (old) old.disconnectMixTunnel().catch(() => {});
    const [m, k] = await Promise.all([fresh, direct("/zama/keys.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
    copy = m; await m.setupMixTunnel(n ? { clientId: `unlit-${n}` } : undefined);
    // The first request to each site is slow, so make it here and not in the middle of an action.
    await Promise.all([
      m.mixFetch(`https://${ZAMA_HOST}/v2/keyurl`).then((r) => r.text()),
      m.mixFetch(`https://${RPC_HOST}`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' }).then((r) => r.text()),
    ]);
    if (n !== again - 1) return; // a later attempt took over
    mix = m; keys = k; okAt = performance.now();
  })()]);
}

/** Turns the private connection on, once per visit. Never falls back to a direct one by itself. */
export function goPrivate(say, must) {
  if (!must && !wanted() && nym.onAt == null) return Promise.resolve();
  if (nym.state === "on") return alive();
  say?.("Connecting privately through Nym. This takes up to a minute, once per visit.");
  return (starting ||= (async () => {
    const t = performance.now(); nym.state = "connecting"; tell();
    try {
      // Some gateways drop the connection or never answer, so try a different one before giving up.
      for (let left = 2; ; left--) try { await join(); break; } catch (e) { if (!left) throw e; console.warn("Nym didn't connect, trying another gateway.", e); await new Promise((f) => setTimeout(f, 1000)); }
      nym.state = "on"; nym.onAt ??= performance.now(); nym.setupMs = Math.round(performance.now() - t);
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
  await alive();
  const ask = async (f) => (await (await f("https://api.ipify.org?format=json")).json()).ip;
  const [mine, exit] = [await ask(direct), await ask(mix.mixFetch)];
  return { different: mine !== exit, exit };
}
performance.setResourceTimingBufferSize?.(2000);
