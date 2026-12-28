# Ghid de utilizare

## 1. Instalează

- **Foundry** (`forge`, `anvil`, `cast`). Pe macOS sau Linux:

  ```bash
  curl -L https://getfoundry.sh/install | bash
  foundryup
  ```

  Proiectul este verificat cu versiunea 1.11.0.
- **Node.js 24**.
- **MetaMask**, ca extensie în browser.

```bash
git clone --recurse-submodules https://github.com/tudorb02/Blockchain-Ticketing-NFT.git
cd Blockchain-Ticketing-NFT
```

Dacă ai clonat fără `--recurse-submodules`, rulează `git submodule update --init --recursive`.

## 2. Pornește local

Pe macOS sau Linux:

```bash
./scripts/blockchain up
```

Comanda pornește Anvil, publică contractele, pornește site-ul, îl deschide în browser și afișează cheile de test pentru MetaMask. `Ctrl+C` oprește tot. Ca să o poți rula de oriunde ca `blockchain up`, leag-o într-un folder din PATH, de exemplu `ln -s "$PWD/scripts/blockchain" ~/.local/bin/blockchain`.

Aceiași pași, manual:

Terminalul 1, lasă-l deschis:

```bash
anvil
```

Terminalul 2, din folderul proiectului:

```bash
cd contracts
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast \
  --unlocked --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
cd ../web
npm ci
npm run sync-contracts
npm run dev
```

Deschide http://localhost:5173. Scriptul creează trei evenimente. „Seară de jazz” începe peste o oră, deci intrarea este deja deschisă.

`sync-contracts` copiază în site ABI-ul și adresa contractului. Rulează-l după fiecare publicare.

## 3. Pregătește MetaMask

Folosește un profil de browser separat, doar pentru teste.

1. În terminalul cu `anvil` apar zece conturi cu cheile lor. Importă în MetaMask primele trei: contul 0 (administrator și organizator), contul 1 și contul 2 (spectatori).
2. Pe site, apasă butonul de conectare. Site-ul îi cere lui MetaMask să adauge rețeaua Anvil și să treacă pe ea.

Cheile Anvil sunt publice. Nu trimite niciodată ETH real la aceste conturi.

## 4. Folosește site-ul

| Vreau să | Unde | Pași |
|---|---|---|
| Cumpăr un bilet | Evenimente, apoi evenimentul | Vezi prețul și comisionul estimat, semnezi, aștepți confirmarea |
| Revând un bilet | Biletele mele, „Vinde biletul” | Alegi prețul, cel mult plafonul. Biletul rămâne la tine până la plată. După vânzare, retragi banii din „Bani de retras” |
| Cumpăr un bilet revândut | Pagina evenimentului, „Bilete la revânzare” | La fel ca un bilet nou |
| Intru la eveniment | Biletele mele | Codul apare cu 2 ore înainte de început. Semnarea este gratuită. Codul expiră în 2 minute, dar poți genera altul |
| Primesc banii înapoi | Biletele mele, la un eveniment anulat | Două semnături: cererea, apoi retragerea. Te poți opri între ele |
| Creez un eveniment | Organizator | Contul trebuie aprobat de administrator |
| Aprob un organizator | Organizator, cu contul administratorului | Introduci adresa lui |
| Verific un bilet | Intrare, cu contul organizatorului | Scanezi codul QR sau lipești textul. Omul intră doar când apare „Poate intra” |
| Îmi iau încasările | Organizator, după finalul evenimentului | Ceri încasările, apoi le retragi |

## 5. Afișe pe IPFS

Evenimentele de probă au afișele incluse, deci merg și fără internet. Pentru un eveniment nou cu afiș propriu, pornește [IPFS Desktop](https://docs.ipfs.tech/install/ipfs-desktop/) înainte să completezi formularul. Fără el, alege „Fără detalii”: site-ul desenează un afiș.

Fișierul este vizibil pentru alții doar cât timp nodul tău este pornit și accesibil sau dacă îl fixează (pin) alt nod.

## 6. Publică pe Sepolia

Folosește un portofel separat, doar cu ETH de test. Cheia privată nu se scrie în fișierele proiectului: Foundry o păstrează criptată, cu parolă, în folderul tău de utilizator.

```bash
cast wallet import organizator --interactive   # lipești cheia și alegi o parolă
cd contracts
forge script script/Deploy.s.sol --rpc-url https://ethereum-sepolia-rpc.publicnode.com \
  --account organizator --sender <adresa-ta> --broadcast
cd ../web
npm run sync-contracts 11155111
echo "VITE_CHAIN_ID=11155111" > .env.local
npm run dev
```

- Contul care publică devine administrator și organizator aprobat. Pe Sepolia nu se creează evenimente de probă.
- Publicarea folosește aproximativ 32 de milioane de gas. La prețul măsurat pe 28 decembrie 2026 înseamnă sub 0,001 ETH de test, dar prețul variază.
- Comanda `sync-contracts` scrie adresa în `web/src/contracts/deployments.json`. Fă commit la acest fișier, ca și colegii să folosească același contract.
- Ca să revii la rețeaua locală, șterge `web/.env.local`.

## Dacă ceva nu merge

| Ce vezi | Ce faci |
|---|---|
| Nodul nu răspunde | Verifică dacă `anvil` rulează în terminalul 1 |
| Contractul nu există la adresă | Publică din nou, apoi `npm run sync-contracts` |
| MetaMask și rețeaua nu mai sunt sincronizate | Apare după ce repornești Anvil. În MetaMask: Setări, Avansat, șterge datele din fila Activitate |
| Codul de intrare nu apare | Apare cu 2 ore înainte de început, doar pentru contul care are biletul |
| Camera nu pornește | Lipește textul de sub codul QR |
