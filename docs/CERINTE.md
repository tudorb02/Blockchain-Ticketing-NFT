# Cerințele proiectului: cum și unde

Tema 17, bilete NFT pentru evenimente. Fiecare rând trimite la locul din cod unde este rezolvată cerința.

## Tema

| Cerința temei | Cum | Unde |
|---|---|---|
| Biletele sunt NFT-uri | ERC-721, un token pentru fiecare bilet | [TicketNFT.sol](../contracts/src/TicketNFT.sol#L11) |
| Preț maxim la revânzare | Plafonul se calculează mereu din prețul inițial, iar transferul direct este blocat, ca regula să nu poată fi ocolită | [`listTicket`](../contracts/src/TicketPlatform.sol#L143), [`_update`](../contracts/src/TicketNFT.sol#L49) |
| Banii înapoi la anulare | Banii stau în contract; fiecare deținător cere rambursarea și o retrage singur | [`claimRefund`](../contracts/src/TicketPlatform.sol#L209), [`withdraw`](../contracts/src/TicketPlatform.sol#L234) |
| Verificare la intrare prin semnătură | Deținătorul semnează un mesaj EIP-712 cu termen scurt; contractul compară semnatarul cu proprietarul din acel moment | [`verifyCheckIn`](../contracts/src/TicketPlatform.sol#L264), [`checkIn`](../contracts/src/TicketPlatform.sol#L186) |

## Partea 1, obligatoriu: smart contracte

| Cerința | Cum | Unde |
|---|---|---|
| Tipuri specifice Solidity | `mapping` simplu și imbricat, `address`, `struct`, `enum`, `bytes32`, `immutable` | [TicketPlatform.sol, liniile 16-48](../contracts/src/TicketPlatform.sol#L16-L48) |
| Events | 11 events, cu câmpuri `indexed` pentru filtrare | [ITicketPlatform.sol](../contracts/src/interfaces/ITicketPlatform.sol#L50-L62), emise de exemplu [la vânzare](../contracts/src/TicketPlatform.sol#L139) |
| Modifiers | 6 în platformă, unul în NFT, plus `onlyOwner` și `nonReentrant` din OpenZeppelin | [TicketPlatform.sol](../contracts/src/TicketPlatform.sol#L50-L78), [`onlyPlatform`](../contracts/src/TicketNFT.sol#L19) |
| Toate tipurile de funcții | vezi tabelul de mai jos | |
| Transfer de ETH | plata intră prin funcții `payable`; banii ies doar prin `withdraw`, cu `call` și rezultat verificat | [`buyTicket`](../contracts/src/TicketPlatform.sol#L119), [`withdraw`](../contracts/src/TicketPlatform.sol#L239) |
| Interacțiune între contracte | platforma creează contractul NFT și îi apelează `mint` și `platformTransfer`; citește prețul din contractul Chainlink | [constructor](../contracts/src/TicketPlatform.sol#L86), [`mint`](../contracts/src/TicketPlatform.sol#L137), [`platformTransfer`](../contracts/src/TicketPlatform.sol#L181), [oracol](../contracts/src/libraries/PriceLib.sol#L24) |
| Deploy | același script pentru Anvil și Sepolia; orice altă rețea este refuzată | [Deploy.s.sol](../contracts/script/Deploy.s.sol#L20) |

Tipurile de funcții:

| Tip | Exemplu |
|---|---|
| `external` | [`createEvent`](../contracts/src/TicketPlatform.sol#L94) |
| `external payable` | [`buyTicket`](../contracts/src/TicketPlatform.sol#L119), [`buyResale`](../contracts/src/TicketPlatform.sol#L168) |
| `public view` | [`verifyCheckIn`](../contracts/src/TicketPlatform.sol#L264), apelată și din exterior, și din `checkIn` |
| `external view` | [`getEvent`](../contracts/src/TicketPlatform.sol#L248) |
| `external pure` | [`maxResalePrice`](../contracts/src/TicketPlatform.sol#L300) |
| `internal` | [`_update`](../contracts/src/TicketNFT.sol#L49), suprascrisă din OpenZeppelin |
| `private` | [`_credit`](../contracts/src/TicketPlatform.sol#L304) |

## Partea 1, opțional

| Cerința | Cum | Unde |
|---|---|---|
| Librării | `PriceLib`, scrisă de noi; OpenZeppelin și Chainlink | [PriceLib.sol](../contracts/src/libraries/PriceLib.sol#L8) |
| Teste | 89 de teste: unitare, fuzz, invarianți, stres; plus un test de încărcare | [TESTARE.md](TESTARE.md) |
| OOP și pattern-uri | Withdrawal, Checks-Effects-Interactions, Library, controlul accesului, interfețe, moștenire multiplă, suprascriere | [`withdraw`](../contracts/src/TicketPlatform.sol#L232), [moștenirea](../contracts/src/TicketPlatform.sol#L15) |
| Standarde ERC | ERC-721 cu extensiile Enumerable și Metadata; EIP-712 pentru semnătură | [TicketNFT.sol](../contracts/src/TicketNFT.sol#L11), [tipul semnat](../contracts/src/TicketPlatform.sol#L30) |
| Oracles | Chainlink ETH/USD, cu verificarea vechimii prețului. Este folosit doar pentru afișare: dacă oracolul cade, vânzarea merge | [PriceLib.sol](../contracts/src/libraries/PriceLib.sol#L19), [`weiToUsdCents`](../contracts/src/TicketPlatform.sol#L294) |
| IPFS | afișul și descrierea stau pe IPFS, iar `tokenURI` întoarce adresa lor | [`tokenURI`](../contracts/src/TicketNFT.sol#L43), [ipfs.js](../web/src/chain/ipfs.js#L69) |

Nu am folosit Proxy: un contract care poate fi înlocuit de administrator ar contrazice ideea că regulile de vânzare și rambursare sunt garantate.

## Partea 2, obligatoriu: aplicația web

| Cerința | Cum | Unde |
|---|---|---|
| Librărie web3 și provider | ethers.js 6: `JsonRpcProvider` pentru citiri, `BrowserProvider` (MetaMask) pentru semnare | [provider.js](../web/src/chain/provider.js#L6), [`getSigner`](../web/src/chain/provider.js#L43) |
| Adresa și soldul contului | în antetul fiecărei pagini, actualizate la schimbarea contului și după tranzacții | [WalletProvider.jsx](../web/src/state/WalletProvider.jsx#L21), [Layout.jsx](../web/src/components/Layout.jsx#L53) |
| Inițierea de tranzacții | toate trec prin același loc | [`sendTransaction`](../web/src/chain/transactions.js#L33) |

Tranzacțiile din interfață:

| Acțiune | Funcția din contract | Unde |
|---|---|---|
| Cumpără bilet | `buyTicket` | [EventPage.jsx](../web/src/pages/EventPage.jsx#L130) |
| Cumpără de la revânzare | `buyResale` | [EventPage.jsx](../web/src/pages/EventPage.jsx#L199) |
| Pune la vânzare sau retrage | `listTicket`, `cancelListing` | [MyTicketsPage.jsx](../web/src/pages/MyTicketsPage.jsx#L219), [linia 186](../web/src/pages/MyTicketsPage.jsx#L186) |
| Cere rambursarea | `claimRefund`, apoi `withdraw` | [MyTicketsPage.jsx](../web/src/pages/MyTicketsPage.jsx#L138) |
| Retrage banii | `withdraw` | [usePendingMoney.js](../web/src/state/usePendingMoney.js#L22) |
| Creează eveniment | `createEvent` | [CreateEventForm.jsx](../web/src/components/CreateEventForm.jsx#L54) |
| Anulează, cere încasările | `cancelEvent`, `claimProceeds` | [OrganizerPage.jsx](../web/src/pages/OrganizerPage.jsx#L109), [linia 116](../web/src/pages/OrganizerPage.jsx#L116) |
| Aprobă un organizator | `setOrganizerApproval` | [ApproveOrganizer.jsx](../web/src/components/ApproveOrganizer.jsx#L41) |
| Confirmă intrarea | `checkIn` | [CheckInPage.jsx](../web/src/pages/CheckInPage.jsx#L140) |

## Partea 2, opțional

| Cerința | Cum | Unde |
|---|---|---|
| Events, Observer Pattern | un singur subiect citește evenimentele contractului și anunță toate componentele abonate; pagina se schimbă fără reîncărcare | [events.js, `subscribe`](../web/src/chain/events.js#L34), [useChainData.js](../web/src/state/useChainData.js#L13) |
| Costul de gas | estimare înainte de semnare, afișată în ETH și USD, și limită trimisă cu tranzacția (estimarea + 20%) | [`estimateCost`](../web/src/chain/transactions.js#L14), [`addGasMargin`](../web/src/chain/transactions.js#L8), [afișarea](../web/src/components/TransactionDialog.jsx#L180) |
| Starea tranzacțiilor și excepțiile | se calculează, gata de semnat, așteaptă semnătura, trimisă, întârziată, confirmată, eșuată; tratează și tranzacțiile accelerate sau anulate din MetaMask | [stările](../web/src/components/TransactionDialog.jsx#L34), [`waitForConfirmation`](../web/src/chain/transactions.js#L45) |
| Mesaje de eroare | fiecare eroare a contractului, a portofelului și a nodului are un mesaj în română care spune ce urmează | [errors.js](../web/src/chain/errors.js#L7) |

## Ce am făcut peste cerințe

- **Bilet greu de copiat:** o captură de ecran nu ajunge la intrare. Codul este semnat pe loc, expiră în 2 minute și este legat de bilet, de contract și de rețea ([checkin.js](../web/src/chain/checkin.js#L31)).
- **Banii sunt verificați ca invariant:** după orice șir de operații, soldul contractului este exact cât datorează ([Money.t.sol](../contracts/test/invariant/Money.t.sol#L153)).
- **Teste de stres și încărcare:** 300 de portofele se întrec pentru 100 de locuri ([load.mjs](../contracts/stress/load.mjs)); interfața este testată cu 250 de evenimente ([stres.spec.js](../web/tests/e2e/stres.spec.js)).
- **Accesibilitate:** paginile sunt verificate automat după WCAG 2.2 AA, iar cumpărarea se poate face doar cu tastatura ([accesibilitate.spec.js](../web/tests/e2e/accesibilitate.spec.js)).
- **Verificare la fiecare push:** două fluxuri GitHub Actions, pentru [contracte](../.github/workflows/contracts.yml) și [site](../.github/workflows/web.yml).
