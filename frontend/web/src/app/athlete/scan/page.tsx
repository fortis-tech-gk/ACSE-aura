'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { ApiError } from '@/lib/athlete-app/api';
import { Button } from '../_components/ui';

const VIEW_ID = 'aa-scan-view';

/** Log in by scanning the signed QR (AURA26.<id>.<sig>) printed on the athlete's own ID card */
export default function ScanLogin() {
  const { login } = useAthleteSession();
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const handled = useRef(false);
  const loginRef = useRef(login);
  useEffect(() => {
    loginRef.current = login;
  }, [login]);

  useEffect(() => {
    let scanner: import('html5-qrcode').Html5Qrcode | null = null;
    let stopped = false;

    async function onScanned(data: string) {
      if (handled.current) return;
      handled.current = true;
      if (!/^AURA26\./.test(data)) {
        setMessage('That is not an AURA athlete ID card. Scan the QR code printed on your own ID card.');
        setTimeout(() => (handled.current = false), 1500);
        return;
      }
      setMessage('Logging in…');
      try {
        await loginRef.current({ qrToken: data });
        await scanner?.stop().catch(() => {});
        router.replace('/athlete/pass');
      } catch (e) {
        setMessage(e instanceof ApiError ? e.message : 'Could not log in. Please try again.');
        setTimeout(() => (handled.current = false), 1500);
      }
    }

    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      if (stopped) return;
      scanner = new Html5Qrcode(VIEW_ID, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
      try {
        await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (text) => onScanned(text), () => {});
        if (stopped) scanner.stop().catch(() => {});
      } catch {
        setMessage('Camera access needed. AURA Athletes uses the camera only to read the QR code on your ID card — allow it in your browser settings, or log in with your bib number.');
      }
    })();

    return () => {
      stopped = true;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, [router]);

  return (
    <div className="aa-scan">
      <div style={{ color: '#fff', fontSize: 22, fontWeight: 800 }}>Scan your ID card</div>
      <div id={VIEW_ID} className="aa-scan-view" />
      <div style={{ color: '#fff', fontSize: 15, textAlign: 'center', background: 'rgba(0,0,0,0.55)', padding: 12, borderRadius: 12, maxWidth: 420 }}>
        {message || 'Point the camera at the QR code on your AURA ID card.'}
      </div>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <Button title="Cancel" variant="secondary" onPress={() => (window.history.length > 1 ? router.back() : router.replace('/athlete/login'))} />
      </div>
    </div>
  );
}
