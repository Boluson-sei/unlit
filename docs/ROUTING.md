# Routing report

What Unlit sends through the Nym mixnet, what it doesn't, and how that was checked. Measured on the live site, https://unlit-five.vercel.app, on December 26, 2026.

## Every outbound flow

| Flow | Sent to | Route |
|---|---|---|
| Encrypting rewards | Zama relayer | Mixnet |
| Opening a reward or a drop's totals | Zama relayer | Mixnet |
| Wallet reads, checks before a payment, receipts | BNB testnet RPC | Mixnet |
| Checking Zama's keys against their onchain record | Ethereum Sepolia RPC | Mixnet |
| Public drop lists, before the connection is up | BNB testnet RPC | Clearnet |
| A launch rehearsal with no insider wallets typed in, before the connection is up | BNB testnet RPC | Clearnet |
| Signed transactions | The wallet app's own server | Clearnet |
| The site and Zama's key files | The site's host | Clearnet |
| The "with my own address" half of the address check | ipify.org | Clearnet, on purpose |

## Why each clearnet exception exists

- **Public drop lists.** They are the same for every visitor and name no visitor's wallet, so the page shows them while Nym connects. Once Nym is on, they go through it too.
- **Launch rehearsals.** Without typed wallets the request names nobody. With any insider wallet in the form, it waits for Nym.
- **Signed transactions.** The wallet app sends them, and a web page can't change that route.
- **Zama's key files.** They are too big for the mixnet, so the site serves its own copy. Zama's SDK checks that copy against Zama's onchain record.
- **The address check.** It has to ask once directly, or there is nothing to compare.

## Source address, with and without Nym

**Compare addresses** on the [Privacy page](https://unlit-five.vercel.app/#/privacy) asks ipify.org which address it sees, once directly and once through Nym. On December 26 the two were different, and the one seen through Nym was a Nym exit's address. Anyone can press it and check their own.

## Preventing a bypass

- `web/src/nym.js` replaces the page's `fetch`. Once Nym is on, a request to another site goes through the mixnet or fails. Nothing falls back to a direct connection.
- Every action that names a wallet waits for `goPrivate()`. If Nym can't connect, the action stops and nothing is sent. The only way around it is a visitor turning the private connection off on the Privacy page.
- A connection that dies while a tab is idle is noticed with a small test request, then replaced. The waiting request goes through the new one.
- The Privacy page counts direct requests from the browser's own network log (`leaks()`), not from the app's own notes. It showed **0** after the 15 requests below.

## Speed, with and without Nym

Five requests per flow, one after another, from the same browser and minute. Times are in milliseconds.

| Flow | Direct, middle value | Nym, middle value | Nym, fastest to slowest |
|---|---|---|---|
| Read a wallet's balance (BNB testnet) | 235 | 682 | 488 to 2,199 |
| Read a transaction's receipt (BNB testnet) | 164 | 2,431 | 906 to 3,121 |
| Ask Zama which key to use (Zama relayer) | 168 | 1,318 | 643 to 2,918 |

<details><summary>All 30 measurements</summary>

| Flow | Direct | Nym |
|---|---|---|
| Balance | 351, 695, 235, 147, 151 | 1043, 682, 658, 488, 2199 |
| Receipt | 164, 151, 151, 165, 177 | 3121, 906, 2431, 2618, 2378 |
| Zama key | 542, 165, 158, 177, 168 | 1318, 2654, 2918, 643, 1196 |

</details>

The longest action, sealing two amounts, took 98 seconds through Nym and about 35 without it (measured December 23).

## Connecting

Nym routes vary a lot. In a test with three connections opened together, one was ready in 42 seconds, one in 82, and one never answered. So the page tries two routes at once, adds a third after 20 seconds, replaces any that fail, up to six in all, and keeps the first that has answered a real request to both Zama and BNB testnet. The next three visits connected in 28, 35 and 37 seconds.
