// Aceeași ordine ca în enum-ul CheckInStatus din contract.
export const CHECK_IN_RESULTS = [
  { title: 'Cod valid', advice: 'Încă nu lăsa persoana să intre: confirmă întâi intrarea.' },
  { title: 'Bilet inexistent', advice: 'Niciun bilet nu are acest număr. Cere din nou codul.' },
  { title: 'Eveniment anulat', advice: 'Nu se intră. Posesorul își poate cere banii înapoi din „Biletele mele”.' },
  { title: 'Prea devreme', advice: 'Intrarea se deschide cu 2 ore înainte de începerea evenimentului.' },
  { title: 'Eveniment încheiat', advice: 'Intrarea s-a închis la ora de sfârșit a evenimentului.' },
  { title: 'Deja folosit', advice: 'Cu acest bilet s-a intrat deja. Nu lăsa încă o persoană să intre cu el.' },
  { title: 'Cod expirat', advice: 'Codul e valabil 2 minute. Cere-i posesorului să genereze unul nou.' },
  { title: 'Codul altcuiva', advice: 'Codul nu este semnat de posesorul actual. Poate că biletul a fost revândut.' },
];
