// Zama's public keys are the same for everyone and up to 4.6 MB, too big for the mixnet.
// The build saves a copy with the site, so opening a reward never fetches them from Zama's storage.
import { mkdir, writeFile } from "node:fs/promises";
const dir = new URL("../public/zama/", import.meta.url);
await mkdir(dir, { recursive: true });
const map = {};
try {
  const info = await (await fetch("https://relayer.testnet.zama.org/v2/keyurl", { signal: AbortSignal.timeout(20000) })).json();
  const urls = [...new Set(JSON.stringify(info).match(/https:\/\/[^"\\]+/g) || [])];
  for (const [i, url] of urls.entries()) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    const body = Buffer.from(await r.arrayBuffer());
    await writeFile(new URL(`key-${i}.bin`, dir), body); map[url] = `/zama/key-${i}.bin`;
    console.log(`saved key-${i}.bin, ${body.length} bytes`);
  }
} catch (e) { console.warn("Zama keys not saved, the app will fetch them itself:", e.message); }
await writeFile(new URL("keys.json", dir), JSON.stringify(map));
