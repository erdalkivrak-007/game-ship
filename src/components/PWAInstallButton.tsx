import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isAndroid, isIOS, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Suppress install UI when already running as an installed Android/iOS standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonLabel = isIOS
    ? 'TELEFONA YÜKLE'
    : isAndroid || isInstallable
      ? "ANDROID'E YÜKLE"
      : "ANDROID'E YÜKLE";

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={handleClick}
        className="flex items-center gap-2 px-5 py-2 rounded bg-[#151b2b]/95 hover:bg-[#1e273d] text-[#38bdf8] font-black text-xs sm:text-sm tracking-widest uppercase border-2 border-[#38bdf8] shadow-[0_3px_0_rgba(0,0,0,0.55)] cursor-pointer transition-colors"
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" />
        )}
        <span>{buttonLabel}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-[#0b101d]/80 flex items-center justify-center p-4 pointer-events-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="android-install-title"
            className="w-full max-w-md rounded border-4 border-[#38bdf8] bg-[#151b2b] p-5 shadow-[0_8px_0_rgba(0,0,0,0.65)] text-left text-white"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#2e3a54] pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#facc15]" />
                <h2
                  id="android-install-title"
                  className="text-base sm:text-lg font-black tracking-wider text-[#facc15] uppercase"
                >
                  Android Kurulum Rehberi
                </h2>
              </div>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded bg-[#242c40] hover:bg-[#313c57] text-[#cbd5e1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3.5 space-y-3 text-xs sm:text-sm leading-relaxed text-[#e2e8f0]">
              {isIOS ? (
                <div className="rounded bg-[#1e2638] p-3 border border-[#334155]">
                  <p className="font-bold text-[#38bdf8] mb-1">
                    iOS Safari ile Ana Ekrana Ekle
                  </p>
                  <p>
                    1. Alt menüdeki <strong>Paylaş</strong> simgesine dokun.
                    <br />
                    2. <strong>Ana Ekrana Ekle</strong> seçeneğini onayla.
                  </p>
                </div>
              ) : (
                <div className="rounded bg-[#1e2638] p-3 border border-[#334155]">
                  <p className="font-bold text-[#38bdf8] mb-1">
                    1. Seçenek: Android Chrome ile Anında Yükle (Çevrimdışı)
                  </p>
                  <p>
                    Bu sayfayı Android telefonunda <strong>Chrome</strong> ile aç,
                    sağ üstteki <strong>⋮</strong> menüsünden{' '}
                    <strong>&ldquo;Uygulamayı yükle&rdquo;</strong> veya{' '}
                    <strong>&ldquo;Ana ekrana ekle&rdquo;</strong> seçeneğine
                    dokun. Tam ekran, titreşimli ve internetsiz çalışır.
                  </p>
                </div>
              )}

              <div className="rounded bg-[#1e2638] p-3 border border-[#334155]">
                <p className="font-bold text-[#4ade80] mb-1">
                  2. Seçenek: Yerel Android Studio APK (Kotlin + Compose)
                </p>
                <p>
                  Proje içindeki <code className="text-[#facc15]">android/</code>{' '}
                  klasörü tam yerel Kotlin + Jetpack Compose sürümünü içerir.
                  Android Studio ile açıp doğrudan telefona derleyebilirsin.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full py-2.5 rounded bg-[#facc15] hover:bg-[#fde047] text-[#111827] font-black tracking-wider uppercase border-2 border-[#111827] cursor-pointer"
            >
              ANLADIM
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-3 z-50 pointer-events-none flex items-center gap-1.5 rounded border-2 border-[#facc15] bg-[#151b2b]/95 px-2.5 py-1 text-[11px] font-black tracking-wider text-[#facc15] uppercase shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>ÇEVRİMDIŞI MOD</span>
    </div>
  );
};
