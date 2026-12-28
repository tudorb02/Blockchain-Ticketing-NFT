import { useEffect, useRef, useState } from 'react';

const SCAN_EVERY_MS = 250;

/** Citește coduri QR cu camera, prin BarcodeDetector din browser (Chrome pe macOS, Android). */
export default function QrScanner({ onCode, onClose }) {
  const videoRef = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let stream;
    let timer;
    let active = true;
    const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

    async function scan() {
      const [found] = await detector.detect(videoRef.current).catch(() => []); // cadrul poate să nu fie gata
      if (!active) return;
      if (found) onCode(found.rawValue);
      else timer = setTimeout(scan, SCAN_EVERY_MS);
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!active) return stop(); // închis cât timp browserul cerea permisiunea
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        scan();
      } catch {
        if (active) setError('Camera nu poate fi folosită. Permite accesul din browser sau lipește codul ca text.');
      }
    }

    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    start();
    return () => {
      active = false;
      clearTimeout(timer);
      stop();
    };
  }, [onCode]);

  return (
    <div className="scanner">
      {error ? <p role="alert">{error}</p> : <video ref={videoRef} muted playsInline aria-label="Imaginea camerei" />}
      <button type="button" className="button button--quiet" onClick={onClose}>
        Închide camera
      </button>
    </div>
  );
}

export const canScan = () => 'BarcodeDetector' in window && Boolean(navigator.mediaDevices);
