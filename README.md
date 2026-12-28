# Blockchain Ticketing NFT

Platformă de bilete pentru evenimente. Fiecare bilet este un NFT (ERC-721), se cumpără cu ETH, se revinde doar prin platformă și se verifică la intrare prin semnătura deținătorului.

## Partea 1: contractele

Contractele sunt în `contracts/`, scrise în Solidity 0.8.28 cu [Foundry](https://getfoundry.sh).

```bash
git clone --recurse-submodules https://github.com/tudorb02/Blockchain-Ticketing-NFT.git
cd Blockchain-Ticketing-NFT/contracts
forge build
forge test
```

Dacă ai clonat fără `--recurse-submodules`, rulează `git submodule update --init --recursive`.

| Dependență | Versiune | Pentru ce |
|---|---|---|
| OpenZeppelin Contracts | 5.6.1 | ERC-721, EIP-712, `Ownable`, `ReentrancyGuard` |
| Chainlink | 1.3.0 | Interfața feed-ului de preț ETH/USD |
| forge-std | 1.18.0 | Funcțiile folosite în teste |

Momentan există doar interfețele. Contractele se adaugă pe etape.
