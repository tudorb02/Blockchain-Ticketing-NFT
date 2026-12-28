# Ghid de testare

## Pe scurt

| Nivel | Comanda | Rezultat la 28 decembrie 2026 |
|---|---|---|
| Contracte: unitare, fuzz, invarianți, stres | `forge test` în `contracts/` | 89 din 89 |
| Contracte: încărcare pe Anvil | `node stress/load.mjs` în `contracts/` | toate verificările trec |
| Site: unitare | `npm test` în `web/` | 89 din 89 |
| Site: în browser | `npm run e2e` în `web/` | 66 din 66 |

Contractele și site-ul sunt verificate și de GitHub Actions la fiecare push. Testele vizuale și cel de stres al interfeței rulează doar local.

## Scenariile platformei

Fiecare scenariu are cel puțin un test automat. „site” duce la testul din browser, „contract” la testul Foundry.

### 1. Conectare și navigare

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 1.1 | Deschizi site-ul fără MetaMask | evenimentele se văd; pentru cumpărare ți se cere portofelul | [site](../web/tests/e2e/1-cumparare.spec.js#L7) |
| 1.2 | Conectezi contul, apoi îl schimbi | adresa și soldul din antet se actualizează | [site](../web/tests/e2e/1-cumparare.spec.js#L15) |
| 1.3 | Refuzi conectarea | mesaj clar, poți reîncerca | [site](../web/tests/e2e/1-cumparare.spec.js#L30) |
| 1.4 | MetaMask este pe altă rețea | avertisment și buton de schimbare | [site](../web/tests/e2e/1-cumparare.spec.js#L135) |
| 1.5 | Cauți un eveniment; deschizi unul inexistent | rezultatele se filtrează; mesaj cu legătură înapoi | [site](../web/tests/e2e/1-cumparare.spec.js#L168), [site](../web/tests/e2e/1-cumparare.spec.js#L161) |

### 2. Vânzarea inițială

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 2.1 | Cumperi un bilet | vezi prețul, comisionul și limita de gas înainte de semnare; biletul NFT ajunge în contul tău, banii rămân în contract | [site](../web/tests/e2e/1-cumparare.spec.js#L37), [contract](../contracts/test/unit/TicketPlatform.t.sol#L139) |
| 2.2 | Refuzi semnătura | nu se cumpără nimic, poți reîncerca | [site](../web/tests/e2e/1-cumparare.spec.js#L78) |
| 2.3 | Nu ai destul ETH | afli înainte de semnare | [site](../web/tests/e2e/1-cumparare.spec.js#L93) |
| 2.4 | Trimiți altă sumă decât prețul | contractul refuză: `WrongPayment` | [contract](../contracts/test/unit/TicketPlatform.t.sol#L162) |
| 2.5 | Biletele s-au epuizat | contractul refuză: `SoldOut`, mesaj în română | [site](../web/tests/e2e/1-cumparare.spec.js#L104), [contract](../contracts/test/unit/TicketPlatform.t.sol#L185) |
| 2.6 | Depășești limita pentru un cont | contractul refuză: `WalletLimitReached` | [contract](../contracts/test/unit/TicketPlatform.t.sol#L196) |
| 2.7 | Cumperi după începerea evenimentului | contractul refuză: `SalesClosed` | [contract](../contracts/test/unit/TicketPlatform.t.sol#L172) |
| 2.8 | Cumperi într-o fereastră, privești în alta | locurile scad fără reîncărcare | [site](../web/tests/e2e/1-cumparare.spec.js#L119) |

### 3. Revânzarea

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 3.1 | Pui biletul la vânzare, schimbi prețul, altcineva îl cumpără | biletul se mută, vânzătorul își retrage banii | [site](../web/tests/e2e/2-revanzare.spec.js#L14), [contract](../contracts/test/unit/Resale.t.sol#L117) |
| 3.2 | Ceri mai mult decât plafonul | site-ul și contractul refuză: `InvalidResalePrice` | [site](../web/tests/e2e/2-revanzare.spec.js#L14), [contract](../contracts/test/unit/Resale.t.sol#L39) |
| 3.3 | Revinzi un bilet cumpărat deja la revânzare | plafonul se calculează tot din prețul inițial | [contract](../contracts/test/unit/Resale.t.sol#L158) |
| 3.4 | Transferi biletul direct, pe lângă platformă | contractul refuză: `TransferOnlyViaPlatform` | [contract](../contracts/test/unit/TicketNFT.t.sol#L68) |
| 3.5 | Retragi biletul de la vânzare | dispare din lista de revânzare | [site](../web/tests/e2e/2-revanzare.spec.js#L66), [contract](../contracts/test/unit/Resale.t.sol#L90) |
| 3.6 | Vrei să îți cumperi propriul bilet | site-ul nu oferă butonul, contractul refuză | [site](../web/tests/e2e/2-revanzare.spec.js#L77), [contract](../contracts/test/unit/Resale.t.sol#L144) |
| 3.7 | Vinzi sau cumperi după anulare ori după final | listările dispar, contractul refuză | [site](../web/tests/e2e/2-revanzare.spec.js#L91), [contract](../contracts/test/unit/Cancellation.t.sol#L82), [contract](../contracts/test/unit/Resale.t.sol#L76) |

### 4. Organizatorul

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 4.1 | Administratorul aprobă sau retrage un organizator | formularul apare sau dispare fără reîncărcare | [site](../web/tests/e2e/3-organizator.spec.js#L64), [contract](../contracts/test/unit/TicketPlatform.t.sol#L11) |
| 4.2 | Un cont neaprobat creează un eveniment | contractul refuză: `OrganizerNotApproved` | [contract](../contracts/test/unit/TicketPlatform.t.sol#L54) |
| 4.3 | Publici un eveniment | apare imediat în program | [site](../web/tests/e2e/3-organizator.spec.js#L27), [contract](../contracts/test/unit/TicketPlatform.t.sol#L29) |
| 4.4 | Completezi greșit formularul | fiecare câmp arată ce trebuie corectat; nu se deschide MetaMask | [site](../web/tests/e2e/3-organizator.spec.js#L46) |
| 4.5 | Alegi un plafon în afara intervalului 100-125% | contractul refuză: `InvalidEventParams` | [contract](../contracts/test/unit/TicketPlatform.t.sol#L118) |
| 4.6 | Ceri încasările după final | suma intră în „Bani de retras”, apoi o retragi; a doua cerere este refuzată | [site](../web/tests/e2e/3-organizator.spec.js#L139), [contract](../contracts/test/unit/Cancellation.t.sol#L160) |

### 5. Anulare și rambursare

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 5.1 | Organizatorul anulează | vânzarea și revânzarea se opresc | [site](../web/tests/e2e/3-organizator.spec.js#L90), [contract](../contracts/test/unit/Cancellation.t.sol#L33) |
| 5.2 | Deținătorul își cere banii | primește prețul inițial, în doi pași | [site](../web/tests/e2e/3-organizator.spec.js#L90), [contract](../contracts/test/unit/Cancellation.t.sol#L101) |
| 5.3 | Biletul fusese revândut | banii merg la deținătorul actual, nu la vânzător | [contract](../contracts/test/unit/Cancellation.t.sol#L117) |
| 5.4 | Te oprești după primul pas | poți retrage mai târziu | [site](../web/tests/e2e/3-organizator.spec.js#L120) |
| 5.5 | Ceri banii de două ori | contractul refuză: `AlreadyRefunded` | [contract](../contracts/test/unit/Cancellation.t.sol#L137) |
| 5.6 | Un contract atacator retrage repetat (reentrancy) | este plătit o singură dată | [contract](../contracts/test/unit/Withdraw.t.sol#L54) |
| 5.7 | Un cont refuză ETH | se blochează doar pe el, nu pe ceilalți | [contract](../contracts/test/unit/Withdraw.t.sol#L69) |

### 6. Intrarea

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 6.1 | Deținătorul arată codul, organizatorul confirmă | apare „Poate intra” abia după confirmarea din contract | [site](../web/tests/e2e/4-intrare.spec.js#L29), [contract](../contracts/test/unit/CheckIn.t.sol#L56) |
| 6.2 | Același cod este prezentat din nou | „Deja folosit” | [site](../web/tests/e2e/4-intrare.spec.js#L187), [contract](../contracts/test/unit/CheckIn.t.sol#L70) |
| 6.3 | Codul a expirat | „Cod expirat”; deținătorul semnează altul | [site](../web/tests/e2e/4-intrare.spec.js#L76), [contract](../contracts/test/unit/CheckIn.t.sol#L132) |
| 6.4 | Fostul deținător vine cu un cod vechi | „Codul altcuiva” | [site](../web/tests/e2e/4-intrare.spec.js#L58), [contract](../contracts/test/unit/CheckIn.t.sol#L143) |
| 6.5 | Prea devreme, eveniment anulat, bilet inexistent, text oarecare | fiecare are mesajul lui | [site](../web/tests/e2e/4-intrare.spec.js#L107), [contract](../contracts/test/unit/CheckIn.t.sol#L116) |
| 6.6 | Alt organizator încearcă să confirme | nu poate | [site](../web/tests/e2e/4-intrare.spec.js#L130), [contract](../contracts/test/unit/CheckIn.t.sol#L79) |
| 6.7 | Scanezi codul QR cu camera | codul este citit; fără cameră, îl poți lipi | [site](../web/tests/e2e/4-intrare.spec.js#L139), [site](../web/tests/e2e/4-intrare.spec.js#L178) |

### 7. Rețea, oracol și IPFS

| Nr. | Ce se întâmplă | Rezultatul așteptat | Test |
|---|---|---|---|
| 7.1 | Nodul cade și revine | avertisment, apoi datele pierdute se recuperează | [site](../web/tests/e2e/5-erori-ipfs.spec.js#L23), [site](../web/tests/e2e/5-erori-ipfs.spec.js#L13) |
| 7.2 | Tranzacția este accelerată sau anulată din MetaMask | site-ul spune ce s-a întâmplat de fapt | [site](../web/tests/e2e/5-erori-ipfs.spec.js#L80), [site](../web/tests/e2e/5-erori-ipfs.spec.js#L88) |
| 7.3 | Reîncarci pagina cu o tranzacție în așteptare | ți se amintește să nu o trimiți din nou | [site](../web/tests/e2e/1-cumparare.spec.js#L191) |
| 7.4 | Prețul Chainlink este vechi sau lipsește | dispare doar valoarea în dolari; cumpărarea merge | [site](../web/tests/e2e/5-erori-ipfs.spec.js#L48), [contract](../contracts/test/unit/Oracle.t.sol#L40) |
| 7.5 | Publici un eveniment cu afiș pe IPFS | adresa `ipfs://` ajunge în contract | [site](../web/tests/e2e/5-erori-ipfs.spec.js#L143), [contract](../contracts/test/unit/TicketNFT.t.sol#L32) |
| 7.6 | Metadatele lipsesc sau sunt rău intenționate | site-ul desenează un afiș și afișează doar text | [site](../web/tests/e2e/5-erori-ipfs.spec.js#L97), [site](../web/tests/e2e/5-erori-ipfs.spec.js#L104) |

Pe lângă aceste scenarii, toate cele 26 de erori și toate cele 11 evenimente ale contractului sunt verificate de cel puțin un test.

## Traseul manual

Un singur parcurs, cu MetaMask real, care arată toate cerințele aplicației. Durează aproximativ 20 de minute. Pornește de la zero cu `./scripts/blockchain up` și ajungi la pasul 7 în mai puțin de o oră, pentru că atunci se închide vânzarea la „Seară de jazz”.

Conturi: **O** = organizator (și administrator), **S1** și **S2** = spectatori.

| Pas | Cont | Ce faci | Ce trebuie să vezi | Cerința arătată |
|---|---|---|---|---|
| 1 | niciunul | Deschizi site-ul înainte de conectare | trei evenimente, cu afișe și prețuri în ETH și USD | citire prin provider, oracol, IPFS |
| 2 | S1, apoi S2 | Conectezi, apoi schimbi contul în MetaMask | adresa și soldul din antet se schimbă | conectare, adresă, sold |
| 3 | S1 | La „Concert în aer liber”, cumperi și refuzi în MetaMask | „Ai refuzat cererea în MetaMask” | tratarea excepțiilor |
| 4 | S1 | Cumperi din nou și accepți, cu a doua fereastră deschisă | comisionul și limita de gas, apoi „Trimisă”, „Confirmată”; locurile scad și în a doua fereastră | tranzacții, `payable`, gas, stări, events |
| 5 | S1 | La „Biletele mele”, ceri 0,07 ETH, apoi 0,06 ETH | 0,07 este refuzat; 0,06 este acceptat | plafonul la revânzare |
| 6 | S2, S1 | S2 cumpără biletul revândut; S1 apasă „Retrage” | biletul trece la S2, S1 primește 0,06 ETH | interacțiune între contracte, transfer de ETH, Withdrawal Pattern |
| 7 | S1, O | S1 cumpără la „Seară de jazz” și arată codul; O îl verifică la „Intrare” și confirmă | „Cod valid”, apoi „Poate intra” | semnătura EIP-712 |
| 8 | O | Verifici din nou același cod | „Deja folosit” | regula este în contract |
| 9 | O | Aprobi S1 ca organizator, apoi S1 publică un eveniment | formularul apare la S1, evenimentul apare în program | modifiers, administrare |
| 10 | O, S2 | O anulează concertul; S2 își cere banii | două semnături; S2 primește 0,05 ETH, nu 0,06 | anulare și rambursare |
| 11 | O | Muți ceasul cu comanda de mai jos, apoi ceri încasările de la „Seară de jazz” și le retragi | 0,03 ETH în „Bani de retras”, apoi în cont | încasări doar după final |
| 12 | oricare | Rulezi `pkill anvil` | „Nodul Anvil (local) nu răspunde”; site-ul rămâne deschis | nodul căzut |

Comanda pentru pasul 11, într-un al doilea terminal:

```bash
cast rpc evm_increaseTime 15000 && cast rpc evm_mine
```

După pasul 12, oprește cu `Ctrl+C` și pornește din nou.

Două verificări nu se pot face pe rețeaua locală:

- [ ] scanarea codului QR de pe telefon, cu camera laptopului;
- [ ] pașii 2-10 pe Sepolia, unde apare și legătura către Etherscan. Acolo creezi singur evenimentele, iar pasul 11 se poate face doar după finalul real al evenimentului.

## Cum se testează fiecare cerință a proiectului

| Cerința | Scenarii | Pas manual | Comandă |
|---|---|---|---|
| `mapping`, `address` | 2.1, 2.6, 3.1 | 4 | `forge test --match-contract TicketPlatformTest` |
| Events | 2.8, 4.3 | 4 | la fel; testele verifică fiecare eveniment emis |
| Modifiers | 4.1, 4.2, 6.6 | 9 | la fel |
| Tipuri de funcții | 2.1 (`payable`), 3.2 (`pure`), 6.1 (`view`) | 4, 5, 7 | `forge test` |
| Transfer de ETH | 3.1, 5.2, 5.6 | 6, 10 | `forge test --match-path test/unit/Withdraw.t.sol` |
| Interacțiune între contracte | 2.1, 3.1, 3.4 | 6 | `forge test --match-path test/unit/TicketNFT.t.sol` |
| Deploy | toate testele din browser publică întâi contractele | 1 | `./scripts/blockchain up` |
| Librării | 3.2, 3.3, 7.4 | 5 | `forge test --match-test 'PriceCap\|RoundsDown'` |
| Teste | toate | | `forge test` |
| Pattern-uri (Withdrawal, CEI) | 5.6, 5.7 | 6 | `forge test --match-path test/unit/Withdraw.t.sol` |
| Standarde ERC (721, EIP-712) | 3.4, 6.1, 6.4 | 7 | `forge test --match-path test/unit/CheckIn.t.sol` |
| Oracol | 7.4 | 1 | `forge test --match-path test/unit/Oracle.t.sol` |
| IPFS | 7.5, 7.6 | 1 | `npm run ipfs-demo` și `npx playwright test 5-` în `web/` |
| Provider, adresă, sold | 1.1, 1.2, 1.4 | 1, 2 | `npx playwright test 1-` |
| Inițierea de tranzacții | 2.1, 3.1, 4.3, 5.1 | 4, 6, 9, 10 | `npx playwright test 1- 2- 3-` |
| Observer | 2.8, 4.1, 7.1 | 4 | `npm test` și `npx playwright test 1-` |
| Costul de gas, limita | 2.1, 2.3 | 4 | `npm test` |
| Starea tranzacțiilor, excepții | 2.2, 2.5, 7.2, 7.3 | 3, 4, 12 | `npx playwright test 1- 5-` |

## Contracte

```bash
cd contracts
forge build
forge test
forge fmt --check
forge coverage --ir-minimum --no-match-coverage '(test|script|lib)/'
```

Acoperirea contractelor din `src/` este de 98,8% din linii și 97,4% din ramuri.

| Fel de test | Ce verifică | Exemplu |
|---|---|---|
| Unitar | o regulă și limita ei exactă | [`test_CancelStopsExactlyWhenProceedsOpen`](../contracts/test/unit/Cancellation.t.sol#L67) |
| Atac | un contract rău intenționat încearcă să retragă de două ori | [`test_ReentrancyGetsPaidOnlyOnce`](../contracts/test/unit/Withdraw.t.sol#L54) |
| Fuzz | regula ține pentru valori alese la întâmplare | [`testFuzz_PriceCapIsEnforced`](../contracts/test/unit/Resale.t.sol#L39) |
| Invariant | după orice șir de operații, soldul contractului este exact cât datorează | [`invariant_BalanceEqualsDebt`](../contracts/test/invariant/Money.t.sol#L153) |
| Stres | 1.000 de bilete, multe evenimente, un bilet revândut de 100 de ori; costul nu crește cu numărul de bilete | [Stress.t.sol](../contracts/test/stress/Stress.t.sol) |

Pentru un singur test, cu toate apelurile afișate:

```bash
forge test --match-test test_ReentrancyGetsPaidOnlyOnce -vvvv
```

### Încărcare

`node stress/load.mjs` pornește propriul Anvil pe portul 38545 și îl oprește la final. Simulează:

- 300 de portofele pentru 100 de locuri: exact 100 cumpără, 200 primesc `SoldOut`;
- 200 de cumpărători pentru 10 bilete revândute: exact 10 reușesc;
- toate rambursările cerute deodată, inclusiv de mai multe ori: contractul rămâne cu 0 ETH.

### Analiză statică

[Slither](https://github.com/crytic/slither) se instalează separat (`pip install slither-analyzer`):

```bash
slither . --filter-paths "lib|test|script"
```

Rămân 13 observații, de șase feluri, verificate una câte una. Niciuna nu este o problemă reală:

| Observație | De ce o acceptăm |
|---|---|
| `timestamp` | orele evenimentelor sunt în ore; validatorii pot influența cel mult secunde |
| apel de nivel jos | este `withdraw`, unde rezultatul este verificat |
| reentrancy fără efect (`benign`, `events`) | apelurile merg doar către contractul NFT creat de platformă, care nu apelează mai departe |
| rezultat nefolosit | din răspunsul Chainlink ne trebuie doar prețul și ora |
| lipsa verificării adresei zero | contractul NFT este creat doar de platformă, cu propria adresă |

## Site

```bash
cd web
npm ci
npm run lint
npm test
npm run build
npx playwright install chromium   # o singură dată
npm run e2e
```

Pentru `npm run e2e`, `forge` și `anvil` trebuie să fie în PATH. Testele pornesc propriul Anvil și propriul site, pe alte porturi, și publică contractele reale. Portofelul este simulat, dar tranzacțiile și semnăturile sunt reale.

Toată suita durează aproximativ 2 minute. Pentru mai puțin, rulează grupuri în paralel, fiecare cu alt `E2E_SLOT` (are porturile lui): `E2E_SLOT=1 npx playwright test 1- 2-` într-un terminal, `E2E_SLOT=2 npx playwright test 3- 4-` în altul.

| Fișier | Ce verifică |
|---|---|
| [1-cumparare](../web/tests/e2e/1-cumparare.spec.js) | conectare, cumpărare, refuz, fonduri insuficiente, rețea greșită, două ferestre deodată, reîncărcare în timpul unei tranzacții |
| [2-revanzare](../web/tests/e2e/2-revanzare.spec.js) | listare, schimbarea prețului, cumpărare, retragerea banilor |
| [3-organizator](../web/tests/e2e/3-organizator.spec.js) | creare, aprobare, anulare, rambursare în doi pași, încasări |
| [4-intrare](../web/tests/e2e/4-intrare.spec.js) | codul semnat, citirea QR, toate motivele de refuz, același cod prezentat de două ori |
| [5-erori-ipfs](../web/tests/e2e/5-erori-ipfs.spec.js) | nod căzut, tranzacții înlocuite, metadate lipsă sau rău intenționate |
| [accesibilitate](../web/tests/e2e/accesibilitate.spec.js) | WCAG 2.2 AA la 1440 și 320 px, cumpărare doar cu tastatura |
| [visual](../web/tests/e2e/visual.spec.js) | compară paginile cu imaginile aprobate din [imagini/](../web/tests/e2e/imagini), pe desktop și mobil |
| [stres](../web/tests/e2e/stres.spec.js) | 250 de evenimente și 100 de cumpărări în rafală, cu 3 ferestre deschise |

Imaginile de referință sunt făcute pe macOS. După o schimbare de aspect voită, le refaci cu `npx playwright test visual --update-snapshots` și le verifici înainte de commit.
