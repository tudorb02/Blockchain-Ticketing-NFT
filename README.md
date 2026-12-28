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

### Ce este gata

- `TicketNFT`: biletele ERC-721. Doar platforma le poate crea și muta.
- `TicketPlatform`: aprobarea organizatorilor, crearea evenimentelor și cumpărarea biletelor. Banii rămân în contract.

Revânzarea, anularea cu rambursare și intrarea cu semnătură se adaugă în etapele următoare. Până la etapa cu încasarea și rambursarea, ETH-ul plătit nu poate fi scos din contract, deci folosește-l doar pe o rețea locală.

### Rulare pe rețeaua locală

Pornește Anvil într-un terminal:

```bash
anvil
```

În alt terminal, din `contracts/`, publică platforma cu primul cont Anvil:

```bash
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
```

Scriptul afișează adresele contractelor, aprobă contul ca organizator și creează două evenimente de probă.
