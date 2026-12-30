import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

export function QrCodeBox({ value, size = 168 }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: '#111318',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div
      className="mx-auto inline-flex items-center justify-center rounded-2xl bg-white p-2.5 shadow-lg shadow-black/40"
      style={{ width: size + 20, height: size + 20 }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR code for deposit address ${value}`}
          width={size}
          height={size}
          className="h-full w-full rounded-lg object-contain"
        />
      ) : (
        <div className="h-full w-full rounded-lg bg-slate-200 animate-pulse" />
      )}
    </div>
  );
}
