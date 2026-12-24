// Copies ABIs and bytecode from the Hardhat build into the web app. Launch contracts load only on launch pages.
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const pick = (file, names) => fs.writeFileSync(path.join(root, "web/src", file), JSON.stringify(Object.fromEntries(names.map((n) => {
  const a = JSON.parse(fs.readFileSync(path.join(root, `artifacts/contracts/${n}.sol/${n.split("/").pop()}.json`)));
  return [n.split("/").pop(), { abi: a.abi, bytecode: a.bytecode }];
}))));
pick("contracts.json", ["PrivateBNB", "RewardVault"]);
pick("flap.json", ["LaunchVaultFactory", "rehearsal/Rehearsal"]);
