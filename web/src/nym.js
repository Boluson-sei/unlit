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

let loading = Promise.resolve();
/** One attempt at a connection, with its own copy of the library and its own identity. It counts only once a real request to each site has come back. */
async function join() {
  const n = again++;
  // The library can't restart once it stops, so a new connection needs a new copy of it. The # makes the browser load one without downloading it again.
  // One at a time, because two loads at the same moment can come back as the same copy.
  const m = await (loading = loading.catch(() => {}).then(async () => { const first = await import("./mix.js"); return n ? import(/* @vite-ignore */ `${first.here}#${n}`) : first; }));
  try {
    const limit = new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 90_000));
    await Promise.race([limit, (async () => {
      await m.setupMixTunnel(n ? { clientId: `unlit-${n}` } : undefined);
      // The first request to each site is slow, so make it here and not in the middle of an action.
      await Promise.all([
        m.mixFetch(`https://${ZAMA_HOST}/v2/keyurl`).then((r) => r.text()),
        m.mixFetch(`https://${RPC_HOST}`, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' }).then((r) => r.text()),
      ]);
    })()]);
    return m;
  } catch (e) { drop(m); throw e; }
}
const drop = (m) => { try { m?.disconnectMixTunnel().catch(() => {}); } catch {} };

/** Many Nym routes are slow or dead at any moment. So try two at once, add a third after 20 seconds, replace the ones that fail, and keep the first that works. */
function race(most = 6) {
  return new Promise((ok, no) => {
    let tried = 0, open = 0, won = false, late = null;
    const go = () => {
      if (won || tried >= most) return;
      tried++; open++;
      join().then((m) => { open--; if (won) return drop(m); won = true; clearTimeout(late); ok(m); }, (e) => { open--; console.warn("A Nym route didn't work.", e); if (won) return; if (tried < most) go(); else if (!open) { won = true; clearTimeout(late); no(e); } });
    };
    go(); go(); late = setTimeout(go, 20_000);
  });
}

/** Turns the private connection on, once per visit. Never falls back to a direct one by itself. */
export function goPrivate(say, must) {
  if (!must && !wanted() && nym.onAt == null) return Promise.resolve();
  if (nym.state === "on") return alive();
  say?.("Connecting privately through Nym. This takes up to a minute, once per visit.");
  return (starting ||= (async () => {
    const t = performance.now(); nym.state = "connecting"; tell();
    try {
      drop(copy); copy = null;
      const [m, k] = await Promise.all([race(), direct("/zama/keys.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
      copy = mix = m; keys = k; okAt = performance.now();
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
