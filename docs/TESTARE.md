# Ghid de testare

## Pe scurt

| Nivel | Comanda | Rezultat la 28 decembrie 2026 |
|---|---|---|
| Contracte: unitare, fuzz, invarianți, stres | `forge test` în `contracts/` | 89 din 89 |
| Contracte: încărcare pe Anvil | `node stress/load.mjs` în `contracts/` | toate verificările trec |
| Site: unitare | `npm test` în `web/` | 89 din 89 |
| Site: în browser | `npm run e2e` în `web/` | 66 din 66 |

Contractele și site-ul sunt verificate și de GitHub Actions la fiecare push. Testele vizuale și cel de stres al interfeței rulează doar local.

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

## Verificare manuală

Nu este acoperită de testele automate și trebuie făcută cu MetaMask real:

- [ ] Conectare, apoi schimbarea contului: adresa și soldul se schimbă.
- [ ] Cumpărare confirmată, apoi una refuzată în MetaMask.
- [ ] Revânzare între două conturi, urmată de retragerea banilor.
- [ ] Codul de intrare scanat de pe telefon cu camera laptopului.
- [ ] Anulare și rambursare.
- [ ] Aceiași pași pe Sepolia, cu linkul către Etherscan.
