const { ethers, network } = require("hardhat"); const { expect } = require("assert") && { expect: null }; const assert = require("assert");
const path = require("path"), fs = require("fs"); const P = path.join(__dirname, "../node_modules/@fhevm/host-contracts-cleartext");
const stack = require(P + "/ts/_cjs/index.js");
const { DEFAULT_COPROCESSOR_PK } = require(P + "/ts/_cjs/signers/defaultCoprocessorSigners.js");
const h = (t, v) => ethers.solidityPackedKeccak256(t, v);
let S, iv, db;
function adapters() {
  const pr = ethers.provider;
  const utils = { getContractAddress: ({ from, nonce }) => ethers.getCreateAddress({ from, nonce }),
    encodeCall: async ({ abi, functionName, args = [] }) => new ethers.Interface(abi).encodeFunctionData(functionName, args) };
  const prov = { setCodeAt: ({ address, bytecode }) => network.provider.send("hardhat_setCode", [address, bytecode]),
    getCodeAt: ({ address }) => pr.getCode(address), getTransactionCount: ({ address }) => pr.getTransactionCount(address),
    readContract: async ({ address, abi, functionName, args = [] }) => { const r = await new ethers.Contract(address, abi, pr)[functionName](...args); return r; } };
  const signer = (w) => { let n; const next = async () => (n = n === undefined ? await pr.getTransactionCount(w.address) : n + 1);
    return { getAddress: async () => w.address,
      deploy: async ({ abi = [], bytecode, args = [] }) => { const f = new ethers.ContractFactory(abi, bytecode, w); const c = await f.deploy(...args, { nonce: await next() }); await c.waitForDeployment(); return { contractAddress: await c.getAddress() }; },
      writeContract: async ({ address, abi, functionName, args = [] }) => { const tx = await new ethers.Contract(address, abi, w)[functionName](...args, { nonce: await next() }); return tx.wait(); } }; };
  return { utils, prov, signer };
}
async function enc(vals, contract, user) {
  const acl = S.aclAddress, cid = 31337n;
  const blob = ethers.concat(vals.map(v => ethers.concat([ethers.randomBytes(8), ethers.solidityPacked(["address","address","address","uint256"],[contract,user,acl,cid]), ethers.toBeHex(v,32)])));
  const bh = ethers.keccak256(ethers.concat([ethers.toUtf8Bytes("ZK-w_rct"), blob]));
  const handles = vals.map((_, i) => { const k = BigInt(h(["bytes8","bytes32","uint8","address","uint256"],[ethers.hexlify(ethers.toUtf8Bytes("ZK-w_hdl")),bh,i,acl,cid]));
    return ethers.toBeHex(((k >> 88n) << 88n) | (BigInt(i) << 80n) | (cid << 16n) | (5n << 8n), 32); });
  const extra = ethers.concat([...vals.map(v => ethers.toBeHex(v,32)), "0x00"]);
  const [digest, signers, th] = await iv.inputProof(handles, user, contract, extra);
  const keys = DEFAULT_COPROCESSOR_PK.map(k => new ethers.SigningKey(k)); const sigs = [];
  for (const s of signers.slice(0, Number(th))) { const k = keys.find(k => ethers.computeAddress(k.publicKey) === s); sigs.push(k.sign(digest).serialized); }
  return { handles, proof: ethers.concat([ethers.toBeHex(vals.length,1), ethers.toBeHex(th,1), ...handles, ...sigs, extra]) };
}
describe("Reward vault", () => {
  let project, alice, bob, carol, insider, stranger, more, w, c, v, va, acl;
  const LIMIT = 100000n; // 0.10 BNB
  before(async () => {
    const { utils, prov, signer } = adapters();
    const src = fs.readFileSync(P + "/forge/src/_internal/LocalHostAddresses.sol", "utf8"); const mn = src.match(/MNEMONIC =\s*"([^"]+)"/)[1];
    const d = ethers.HDNodeWallet.fromPhrase(mn, undefined, "m/44'/60'/0'/0/5").connect(ethers.provider);
    [project, alice, bob, carol, insider, stranger, ...more] = await ethers.getSigners();
    await network.provider.send("hardhat_setBalance", [d.address, "0x3635C9ADC5DEA00000"]);
    const sg = signer(d); const out = await stack.deploy({ ethProvider: prov, ethUtils: utils, deployer: sg, admin: sg });
    S = { ...out, ...(out.fhevmAddresses || {}), ...(out.cleartextAddresses || {}) };
    iv = new ethers.Contract(S.inputVerifierAddress, JSON.parse(fs.readFileSync(P + "/abi/CleartextInputVerifier.json")).abi || JSON.parse(fs.readFileSync(P + "/abi/CleartextInputVerifier.json")), ethers.provider);
    db = new ethers.Contract(S.cleartextDbAddress, ["function get(bytes32) view returns(uint256)"], ethers.provider);
    acl = new ethers.Contract(S.aclAddress, ["function persistAllowed(bytes32,address) view returns(bool)", "function isAllowedForDecryption(bytes32) view returns(bool)"], ethers.provider);
    w = await (await ethers.getContractFactory("MockWBNB")).deploy();
    c = await (await ethers.getContractFactory("PrivateBNB")).deploy(await w.getAddress());
  });
  beforeEach(async () => { v = await (await ethers.getContractFactory("RewardVault")).deploy(await w.getAddress(), await c.getAddress(), project.address); va = await v.getAddress(); });
  const fund = async (bnb) => { await project.sendTransaction({ to: va, value: ethers.parseEther(bnb) }); return (await v.connect(stranger).fund()).wait(); };
  const send = async (people, vals, opt = {}) => { const e = await enc(vals, va, project.address); return (await v.send(people.map(p => p.address), e.handles, e.proof, opt)).wait(); };
  const got = async (id, p) => db.get(await v.amountOf(id, p.address));
  const fails = (p, name) => assert.rejects(p, (e) => String(e.message).includes(name) || (console.log(e.message), false));

  it("pays in full, zeroes the oversized insider, opens the right totals", async () => {
    await fund("1"); await v.declareInsiders([insider.address]); await v.openDrop(LIMIT);
    await send([alice, bob, carol, insider], [40000n, 100000n, 20000n, 500000n]);
    assert.deepEqual([await got(0, alice), await got(0, bob), await got(0, carol), await got(0, insider)], [40000n, 100000n, 20000n, 0n]);
    const before = await v.getDrop(0); assert.equal(await acl.isAllowedForDecryption(before.total), false);
    await v.closeDrop(); const d = await v.getDrop(0);
    assert.equal(await db.get(d.total), 160000n); assert.equal(await db.get(d.insiderTotal), 0n);
    assert.equal(await acl.isAllowedForDecryption(d.total), true); assert.equal(await acl.isAllowedForDecryption(d.insiderTotal), true); });
  it("only the wallet and the project can decrypt an amount", async () => {
    await fund("1"); await v.openDrop(LIMIT); await send([alice, bob, carol], [1n, 2n, 3n]); await v.closeDrop(); const hd = await v.amountOf(0, alice.address);
    assert.equal(await acl.persistAllowed(hd, alice.address), true); assert.equal(await acl.persistAllowed(hd, project.address), true);
    for (const p of [bob, stranger]) assert.equal(await acl.persistAllowed(hd, p.address), false); assert.equal(await acl.isAllowedForDecryption(hd), false); });
  it("a refused reward leaves the same public trace as a paid one", async () => {
    await fund("1"); await v.openDrop(LIMIT); const r = await send([alice, bob], [40000n, 500000n]);
    const shape = (p) => r.logs.filter(l => [va, c.target].includes(l.address)).map(l => (l.address === va ? v : c).interface.parseLog(l)).filter(x => x.args.some(a => a === p.address)).map(x => x.name);
    assert.deepEqual(shape(alice), shape(bob)); assert.ok(shape(bob).length >= 2); });
  it("can't pass the limit with several sends, or by repeating a wallet in one send", async () => {
    await fund("1"); await v.openDrop(LIMIT); await send([alice], [70000n]); await send([alice], [40000n]); assert.equal(await got(0, alice), 70000n);
    await send([alice, alice], [30000n, 1n]); assert.equal(await got(0, alice), 100000n); });
  it("huge numbers don't wrap around the limit", async () => { await fund("1"); await v.openDrop(LIMIT); await send([alice], [5n]); await send([alice, bob], [2n ** 64n - 1n, 2n ** 64n - 3n]); assert.equal(await got(0, alice), 5n); assert.equal(await got(0, bob), 0n); });
  it("records 0, not the promise, when the pot is short", async () => { await fund("0.01"); await v.openDrop(LIMIT); await send([alice, bob], [50000n, 8000n]); assert.equal(await got(0, alice), 0n); assert.equal(await got(0, bob), 8000n); });
  it("the project can read the pot", async () => { await fund("1"); const b = await c.confidentialBalanceOf(va); assert.equal(await acl.persistAllowed(b, project.address), true); assert.equal(await db.get(b), 1000000n); });
  it("each drop starts fresh", async () => { await fund("1"); for (let i = 0; i < 2; i++) { await v.openDrop(LIMIT); await send([alice, bob, carol], [100000n, 1n, 1n]); await v.closeDrop(); } assert.equal(await got(1, alice), 100000n); assert.equal(await v.dropCount(), 2n); });
  it("won't close with fewer than three holders, insiders don't count", async () => { await fund("1"); await v.declareInsiders([insider.address]); await v.openDrop(LIMIT); await send([alice, bob, insider], [1n, 1n, 1n]); await fails(v.closeDrop(), "TooFewHolders"); await send([alice], [1n]); await fails(v.closeDrop(), "TooFewHolders"); await send([carol], [1n]); await v.closeDrop(); });
  it("only the project runs drops", async () => { const x = v.connect(stranger); await fails(x.openDrop(1n), "NotProject"); await fails(x.declareInsiders([alice.address]), "NotProject"); await fails(x.closeDrop(), "NotProject"); await v.openDrop(LIMIT); const e = await enc([1n], va, stranger.address); await fails(x.send([alice.address], e.handles, e.proof), "NotProject"); });
  it("keeps rules fixed while a drop is open", async () => { await v.openDrop(LIMIT); await fails(v.openDrop(LIMIT), "DropStillOpen"); await fails(v.declareInsiders([alice.address]), "DropStillOpen"); });
  it("rejects bad input", async () => { await fails(v.openDrop(0n), "BadLimit"); await fails(v.closeDrop(), "NoOpenDrop"); await fails(v.fund(), "NothingToFund"); const e = await enc([1n], va, project.address); await fails(v.send([alice.address], e.handles, e.proof), "NoOpenDrop"); await v.openDrop(LIMIT); await fails(v.send([], [], "0x"), "BadBatch"); await fails(v.send([ethers.ZeroAddress], e.handles, e.proof), "BadWallet"); await assert.rejects(v.connect(project).send([alice.address], e.handles, "0x")); });
  it("a full batch of insiders fits", async () => { await fund("1"); const ten = Array.from({ length: 10 }, () => ethers.Wallet.createRandom()); await v.declareInsiders(ten.map(t => t.address)); await v.openDrop(LIMIT); const r1 = await send(ten, ten.map(() => 10n)); const r2 = await send(ten, ten.map(() => 10n)); console.log("      gas: first", r1.gasUsed, "repeat", r2.gasUsed); });
  it("a holder can turn private BNB back into WBNB", async () => { await fund("1"); await v.openDrop(LIMIT); await send([more[0]], [40000n]); const bh = await c.confidentialBalanceOf(more[0].address);
    await (await c.connect(more[0])["unwrap(address,address,bytes32)"](more[0].address, more[0].address, bh)).wait(); assert.equal(await db.get(await c.confidentialBalanceOf(more[0].address)), 0n); });
  it("lists each paid wallet and insider once", async () => { await fund("1"); await v.declareInsiders([insider.address, insider.address]); await v.openDrop(LIMIT); await send([alice, bob], [1n, 1n]); await send([alice, insider], [1n, 1n]); assert.deepEqual([...await v.walletsOf(0)], [alice, bob, insider].map(p => p.address)); assert.deepEqual([...await v.insiders()], [insider.address]); });
  it("deploy costs", async () => { for (const [n, a] of [["PrivateBNB", [w.target]], ["RewardVault", [w.target, c.target, project.address]]]) { const f = await ethers.getContractFactory(n); const t = await f.deploy(...a); const r = await t.deploymentTransaction().wait(); console.log("     ", n, "gas", r.gasUsed, "bytes", (await ethers.provider.getCode(t.target)).length / 2 - 1); } });
  // ---- Flap: `hub` plays the Flap Portal ----
  describe("Launched through Flap", () => {
    let f, hub, token; const coder = ethers.AbiCoder.defaultAbiCoder();
    const P_TYPE = "tuple(string,string,string,uint256,bytes32,address,uint8,uint256,uint256,uint16,uint16,uint32,uint32,tuple(uint8,uint16,bytes)[],uint8,uint32,address[],uint256,bytes32,bytes,address)", D_TYPE = "tuple(uint8,address,uint128,bytes)";
    const params = async ({ insiders = [], quote = ethers.ZeroAddress, target = 0, data, slots = 1 } = {}) => {
      const slot = [4, 10000, coder.encode(["tuple(address,bytes)"], [[await f.getAddress(), data ?? coder.encode(["address[]"], [insiders])]])];
      return coder.encode([P_TYPE, D_TYPE], [["A", "B", "", 1n, ethers.ZeroHash, quote, 0, 1n, 1n, 500, 500, 1, 1, Array(slots).fill(slot), 0, 0, [], 0n, ethers.ZeroHash, "0x", ethers.ZeroAddress], [target, ethers.ZeroAddress, 0n, "0x"]]);
    };
    const launch = async (opt = {}) => { await (await f.connect(hub).newVault(token, project.address, opt.kind ?? 0, await params(opt))).wait(); return ethers.getContractAt("LaunchVault", await f.vaultOf(token)); };
    beforeEach(async () => { hub = more[1]; token = ethers.Wallet.createRandom().address; f = await (await ethers.getContractFactory("TestLaunchFactory")).deploy(w.target, c.target, hub.address); });

    it("gives the token its own vault, run by the creator, with insiders on record", async () => { const x = await launch({ insiders: [insider.address] });
      assert.equal(await x.project(), project.address); assert.equal(await x.taxToken(), token); assert.deepEqual([...await x.insiders()], [project.address, insider.address]); assert.deepEqual([...await f.tokens()], [token]); });
    it("tax that arrives becomes private rewards within the limit", async () => { const x = await launch({ insiders: [insider.address] }); v = x; va = await x.getAddress();
      await hub.sendTransaction({ to: va, value: ethers.parseEther("0.03"), gasLimit: 30000 }); await x.connect(stranger).fund(); await x.openDrop(5000n);
      await send([alice, bob, carol, insider], [4000n, 3000n, 2000n, 50000n]); await x.closeDrop(); const d = await x.getDrop(0); assert.equal(await db.get(d.total), 9000n); assert.equal(await db.get(d.insiderTotal), 0n); });
    it("a creator who pays himself shows up in the insider total", async () => { const x = await launch(); v = x; va = await x.getAddress();
      await hub.sendTransaction({ to: va, value: ethers.parseEther("0.03") }); await x.fund(); await x.openDrop(5000n); await send([project, alice, bob, carol], [5000n, 1n, 1n, 1n]); await x.closeDrop(); assert.equal(await db.get((await x.getDrop(0)).insiderTotal), 5000n); });
    it("only the Portal can create vaults", async () => { await fails(f.connect(stranger).newVault(token, project.address, 0, await params()), "NotHub"); });
    it("refuses launches it can't serve", async () => { const go = async (o) => f.connect(hub).newVault(token, project.address, o.kind ?? 0, await params(o));
      await fails(go({ quote: alice.address }), "UnsupportedQuoteToken"); await fails(go({ target: 2 }), "UnexpectedDistributionTarget"); await fails(go({ slots: 0 }), "MissingVaultSlot"); await fails(go({ slots: 2 }), "DuplicateVaultSlot"); await fails(go({ kind: 1 }), "UnsupportedLaunchKind");
      await fails(go({ data: ethers.concat([coder.encode(["address[]"], [[]]), "0x00"]) }), "InvalidVaultData"); await fails(go({ insiders: Array(21).fill(alice.address) }), "InvalidVaultData"); await fails(go({ insiders: [ethers.ZeroAddress] }), "BadWallet"); });
    it("nobody can upgrade it, and it describes itself", async () => { await fails(f.upgradeVaultImplementation(alice.address), "NotUpgradeable"); const x = await launch(); assert.match(await x.description(), /private rewards by 0x[0-9a-f]{40}/); const u = await x.vaultUISchema();
      for (const m of u.methods) assert.ok(x.interface.getFunction(m.name), m.name); assert.equal(await f.factorySpecVersion(), "pl-v1"); });
  });
});
