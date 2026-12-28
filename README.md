# Cotor: bilete NFT pentru evenimente

Platformă de bilete pe Ethereum. Fiecare bilet este un NFT (ERC-721): se cumpără cu ETH, se revinde doar prin platformă, la cel mult 125% din prețul inițial, și se verifică la intrare prin semnătura deținătorului. Dacă evenimentul se anulează, fiecare deținător își retrage banii din contract.

![Lista de evenimente](web/tests/e2e/imagini/evenimente-desktop.png)

## Documente

| Document | Ce găsești |
|---|---|
| [Cerințele proiectului](docs/CERINTE.md) | Cum și unde în cod este rezolvată fiecare cerință |
| [Ghid de utilizare](docs/UTILIZARE.md) | Instalare, rulare locală, MetaMask, Sepolia, IPFS |
| [Ghid de testare](docs/TESTARE.md) | Ce verifică testele și cum le rulezi |

## Pornire rapidă

Ai nevoie de [Foundry](https://getfoundry.sh), Node.js 24 și MetaMask.

```bash
git clone --recurse-submodules https://github.com/tudorb02/Blockchain-Ticketing-NFT.git
cd Blockchain-Ticketing-NFT
```

Pe macOS sau Linux, o singură comandă pornește rețeaua, contractele și site-ul. `Ctrl+C` le oprește pe toate:

```bash
./scripts/blockchain up
```

Sau pas cu pas. Terminalul 1, rețeaua locală:

```bash
anvil
```

Terminalul 2, publicarea contractelor și site-ul:

```bash
cd contracts
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
cd ../web
npm ci
npm run sync-contracts
npm run dev
```

Site-ul este la http://localhost:5173, cu trei evenimente de probă. Pașii pentru MetaMask sunt în [ghidul de utilizare](docs/UTILIZARE.md#3-pregătește-metamask).

## Cum este construit

```mermaid
flowchart LR
  U[Utilizator + MetaMask] -->|semnează| W[Aplicația web<br>React + ethers.js]
  W -->|tranzacții și citiri| P[TicketPlatform<br>reguli și bani]
  P -->|events| W
  P -->|creează și mută bilete| N[TicketNFT<br>ERC-721]
  P -->|preț ETH/USD, doar afișat| C[Chainlink]
  W -->|afiș și descriere| I[IPFS]
```

| Folder | Conținut |
|---|---|
| `contracts/src` | `TicketPlatform` (vânzare, revânzare, anulare, intrare), `TicketNFT` (biletele), `PriceLib` (calcule de preț) |
| `contracts/test`, `contracts/stress` | teste unitare, fuzz, invarianți, stres |
| `contracts/script` | publicarea pe Anvil și Sepolia |
| `web/src/chain` | tot codul care vorbește cu rețeaua, fără React |
| `web/src/state`, `pages`, `components` | starea și interfața |
| `web/tests` | teste unitare și teste în browser, inclusiv vizuale |

| Dependență | Versiune | Pentru ce |
|---|---|---|
| Solidity | 0.8.28 | contractele |
| OpenZeppelin Contracts | 5.6.1 | ERC-721, EIP-712, `Ownable`, `ReentrancyGuard` |
| Chainlink | 1.3.0 | interfața feed-ului de preț ETH/USD |
| forge-std | 1.18.0 | funcțiile folosite în teste |
| ethers.js | 6 | legătura site-ului cu rețeaua |
| React, Vite | 19, 7 | interfața |

## Reguli

- Doar un organizator aprobat de administrator poate crea evenimente.
- Un bilet nu poate fi transferat în afara platformei. Prețul de revânzare este limitat de organizator, între 100% și 125% din prețul inițial.
- Banii din vânzarea inițială rămân în contract până la finalul evenimentului.
- La anulare, deținătorul actual primește prețul inițial. Diferența plătită la revânzare nu se returnează.
- Intrarea se deschide cu 2 ore înainte de început. Codul semnat este valabil 2 minute, iar biletul poate fi folosit o singură dată.

## Limite cunoscute

- Contractul nu poate opri o plată suplimentară făcută în afara platformei sau predarea cheii private.
- Un organizator necinstit poate cumpăra cu alt cont, revinde la 125% și apoi anula evenimentul: diferența de 25% îi rămâne. De aceea organizatorii sunt aprobați de administrator.
- Conturile care sunt contracte (de exemplu Safe) nu pot semna codul de intrare.
- Contractele nu au trecut printr-un audit extern. Proiectul este făcut pentru rețele de test, nu pentru bani reali.
