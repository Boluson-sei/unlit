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

- Only declared insiders are counted. Undeclared wallets are not detected.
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

Measured on the live site on Dec 23, 2026: 34 seconds to connect, 0 direct requests, drop totals opened, and 2 amounts encrypted in 98 seconds (about 35 without Nym).

What still goes direct:

- Drop lists on public pages, before the tunnel is open. They are the same for everyone and name no visitor's wallet.
- The wallet app's own traffic. It sends transactions through its own server.
- The visit to this site. Its host also serves Zama's key files, which are too big for the mixnet. The SDK checks them against Zama's onchain record.

## Not built yet

- Flap: the pot is filled by hand, not by a token's trading tax.
- A warning for wallets linked to the project but not declared.

## Run it

```bash
npm install && npm test        # contracts, against Zama's local test contracts
npm run build && node scripts/export-abi.js
cd web && npm install && npm run dev
```

## License

MIT
