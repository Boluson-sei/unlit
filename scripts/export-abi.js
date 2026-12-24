// Copies ABIs and bytecode from the Hardhat build into the web app.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const out = {};
for (const n of ["PrivateBNB", "RewardVault", "LaunchVaultFactory", "Rehearsal"]) {
  const a = JSON.parse(fs.readFileSync(path.join(root, `artifacts/contracts/${n === "Rehearsal" ? "rehearsal/" : ""}${n}.sol/${n}.json`)));
  out[n] = { abi: a.abi, bytecode: a.bytecode };
}
fs.writeFileSync(path.join(root, "web/src/contracts.json"), JSON.stringify(out));
