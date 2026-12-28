import { useState } from 'react';
import { getImageUrls } from '../chain/ipfs';

/** Afișul evenimentului de pe IPFS. Dacă nu se încarcă din nicio sursă, desenăm unul din numele lui. */
export default function Poster({ event, metadata, eager = false }) {
  const [failed, setFailed] = useState({ image: null, count: 0 });
  const image = metadata?.image ?? null;
  const attempt = failed.image === image ? failed.count : 0;
  const url = getImageUrls(image)[attempt];

  if (!url) return <GeneratedPoster event={event} />;
  return (
    <img
      className="poster"
      src={url}
      width="900"
      height="1200"
      loading={eager ? 'eager' : 'lazy'}
      // Lângă afiș stă mereu numele evenimentului, deci imaginea e decorativă.
      alt=""
      onError={() => setFailed({ image, count: attempt + 1 })}
    />
  );
}

// Un motiv de cercuri și linii, diferit pentru fiecare eveniment, dar mereu același pentru același id.
function GeneratedPoster({ event }) {
  const seed = event.id * 7919;
  const pick = (index, range) => ((seed >> index) + index * 31) % range;
  const centerX = 20 + pick(1, 50);
  const centerY = 25 + pick(3, 40);
  return (
    <svg className="poster poster--generated" viewBox="0 0 90 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="90" height="120" />
      {Array.from({ length: 7 }, (_, index) => (
        <circle key={index} cx={centerX} cy={centerY} r={6 + index * (8 + pick(2, 5))} />
      ))}
      <text x="14" y="111">
        {event.name.trim().charAt(0).toUpperCase()}
      </text>
    </svg>
  );
}
