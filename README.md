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

## Not built yet

- Nym: requests to Zama and the BNB testnet still go directly from the browser.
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
