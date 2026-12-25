# Unlit

Token rewards on BNB Chain with public rules and private amounts.

When a token rewards its holders today, everyone can see who got what. Big holders become targets, and nobody can easily tell whether insiders took extra. Unlit keeps the rules public and the amounts private.

**Built for the BNB Chain Privacy Hackathon. Runs on BNB Smart Chain testnet (chain 97). Not audited.**

Live app: https://unlit-five.vercel.app

| Contract (BNB testnet) | Address |
|---|---|
| Reward vault | [`0x534eB562028D526921c6cCbd1a56589aBfbD11F6`](https://testnet.bscscan.com/address/0x534eB562028D526921c6cCbd1a56589aBfbD11F6) |
| Private BNB (cWBNB) | [`0xFc50F9F599a852f5C2e1e55cC85a337B76189660`](https://testnet.bscscan.com/address/0xFc50F9F599a852f5C2e1e55cC85a337B76189660) |

## Who can see what

| | Everyone | The holder | The project |
|---|---|---|---|
| Limit per wallet, declared insiders, paid wallets | Yes | Yes | Yes |
| Total paid and insiders' total, once a drop closes | Yes | Yes | Yes |
| One holder's amount | No | Their own | Yes |

## How it works

1. BNB arrives in the vault and is wrapped into private BNB, an ERC-7984 token (`contracts/PrivateBNB.sol`).
2. The project declares insiders and opens a drop with a fixed public limit.
3. Amounts are encrypted in the browser with Zama. The contract compares each one with the limit while it stays encrypted. Over the limit pays 0, and the transaction looks the same from outside (`contracts/RewardVault.sol`).
4. Each holder signs once to decrypt their own amount.
5. Closing the drop opens two totals: everything paid, and what insiders got.

## Limits to know about

- Only declared insiders are counted. Each drop page points out paid wallets with public signs worth a question: the team's own wallet, wallets that never sent a transaction, contracts, and wallets that hold none of the launched token. These are hints, not proof.
- If a drop pays a single insider, the insiders' total is that insider's amount.
- A drop needs 3 paid holders before it can close, because the total of a smaller one would give amounts away.
- Turning private BNB back into normal BNB makes that amount public.
- If the pot is short, a payment sends 0. Check the pot first.

## Private connection (Nym)

Private amounts don't help if a server can tie your wallet to your IP address. Before anything that names a wallet, the page opens a tunnel through the Nym mixnet with `@nymproject/mix-fetch` and sends its requests through it. If the tunnel doesn't open, the action stops. It never switches to a direct connection by itself.

| Flow | Route | Code |
|---|---|---|
| Encrypting rewards (Zama relayer) | Nym | `web/src/chain.js` `encrypt` |
| Opening a reward (Zama relayer) | Nym | `web/src/chain.js` `decrypt` |
| Wallet reads and transaction checks (BNB testnet) | Nym | `web/src/chain.js` `write`, `topUp` |
| Checking Zama's keys against their onchain record | Nym | done by Zama's SDK, routed in `web/src/nym.js` |

The Privacy page in the app shows every request of the visit and its route, compares the address other sites see, and counts direct requests from the browser's own log.

A connection can die while a tab sits idle. Before using one that has been quiet for 45 seconds, the page asks it a small question. With no answer in 15 seconds it opens a new connection and sends the waiting request through that, never directly (`web/src/nym.js`, `alive`). Tested on the live site on Dec 25, 2026 by killing the connection: a new one was up 31 seconds after the page gave up on the old one, the request was answered, and 0 requests went direct.

Measured on the live site on Dec 23, 2026: 34 seconds to connect, 0 direct requests, drop totals opened, and 2 amounts encrypted in 98 seconds (about 35 without Nym).

What still goes direct:

- Drop lists on public pages, before the tunnel is open. They are the same for everyone and name no visitor's wallet.
- The wallet app's own traffic. It sends transactions through its own server.
- The visit to this site. Its host also serves Zama's key files, which are too big for the mixnet. The SDK checks them against Zama's onchain record.

## Launching through Flap (Pool Launch)

Put `LaunchVaultFactory` in a launch's VAULT fee slot and the token is born with its own reward vault. Flap's Portal calls `newVault` during the launch, and from then on pays the vault its share of trading tax in BNB.

| Piece | File |
|---|---|
| Factory called by Flap's Portal (`pl-v1`) | `contracts/LaunchVaultFactory.sol` |
| Vault of one token, with Flap's `description()` and `vaultUISchema()` | `contracts/LaunchVault.sol` |
| Private rewards and limits | `contracts/RewardVault.sol` |
| Flap's interfaces, copied with relative imports | `contracts/flap/` |
| Launch page and rehearsal | `web/src/launch.js`, `contracts/rehearsal/Rehearsal.sol` |

- The creator is always a declared insider, and more can be named at launch.
- Only the Portal can create vaults. Launches in another currency or with reserved tokens are refused.
- Vaults can't be upgraded. Flap's Guardian has no role in them, so this factory would need changes for Flap's low-risk badge.

**Rehearsal.** Flap needs $750 of liquidity per launch (1.25 test BNB at its testnet price). The app can run the whole launch as a read-only call against the live Portal and pool on BNB testnet: launch, trades, and tax reaching the vault. On Dec 24, 2026, 0.76 BNB of trades at 5% tax put 0.032 BNB in the vault.

## Interface

Every reward is a card. A sealed card looks the same whatever is inside it, and only the holder's own card opens (`web/src/ui.js`, `card`). Real drops, the payment preview on Run a drop and the home page all use it.

The home page compares a normal airdrop with the same sample drop on Unlit, using one draggable line that also works from the keyboard. Plain HTML, CSS and SVG, with no 3D or animation library, so it loads fast on slow devices. Reduced motion is respected.

## Not built yet

- A real Flap launch on testnet. The launch page is ready, but so far it has only run as a rehearsal.

## Run it

```bash
npm install && npm test        # contracts, against Zama's local test contracts
npm run build && node scripts/export-abi.js
cd web && npm install && npm run dev
```

## License

MIT
