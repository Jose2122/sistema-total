import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import jsQR from 'jsqr';
import { ScanBarcode, X, Flashlight } from 'lucide-react';

const BARCODE_FORMATS = [
  'code_128',
  'code_39',
  'code_93',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'itf',
  'codabar',
  'qr_code',
  'data_matrix',
  'pdf417',
];

function limpiarSerialEscaneado(rawValue) {
  let s = String(rawValue || '').trim();
  if (!s) return '';
  // Si es una etiqueta tipo "S/N: 5CG72449HP" o "SN:2248254A00661", extraer el valor limpio
  const matchPrefix = s.match(/(?:S\/N|SN|SERIAL|SERVICE\s*TAG|ST)\s*[:#=\-\s]\s*([A-Z0-9._/-]+)/i);
  if (matchPrefix?.[1]) {
    s = matchPrefix[1].trim();
  }
  return s.toUpperCase();
}

export default function ITSerialScannerModal({ open, onClose, onDetected }) {
  const [status, setStatus] = useState('Activando cámara...');
  const [error, setError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const detenerCamara = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      toast.error('No se pudo activar la linterna en este dispositivo.', { id: 'sitc-serial-torch' });
    }
  };

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    let detected = false;
    let timerId = null;

    const iniciar = async () => {
      setError('');
      setStatus('Activando cámara...');

      if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setError('Tu navegador no permite acceso a la cámara. Escribe el serial manualmente.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks?.()[0];
        setTorchSupported(Boolean(track?.getCapabilities?.()?.torch));
        setTorchOn(false);

        const videoEl = videoRef.current;
        if (!videoEl) return;
        videoEl.srcObject = stream;
        videoEl.setAttribute('playsinline', 'true');
        await videoEl.play();

        let detector = null;
        if (typeof window.BarcodeDetector !== 'undefined') {
          try {
            const supported = await window.BarcodeDetector.getSupportedFormats();
            const usable = BARCODE_FORMATS.filter((f) => supported.includes(f));
            detector = new window.BarcodeDetector({ formats: usable.length ? usable : ['code_128', 'code_39', 'qr_code'] });
          } catch {
            detector = new window.BarcodeDetector();
          }
        }

        setStatus(
          detector
            ? 'Apunta al código de barras o QR del serial...'
            : 'Apunta al código QR del serial (código de barras 1D requiere Chrome/Edge Android)...'
        );

        const finalizarDeteccion = (raw) => {
          if (detected) return true;
          const clean = limpiarSerialEscaneado(raw);
          if (!clean) return false;
          detected = true;
          if (timerId) {
            clearInterval(timerId);
            timerId = null;
          }
          if (navigator.vibrate) navigator.vibrate(70);
          detenerCamara();
          if (onDetected) onDetected(clean);
          toast.success(`Serial escaneado: ${clean}`, { id: 'sitc-serial-scan', duration: 2200 });
          if (onClose) onClose();
          return true;
        };

        timerId = setInterval(async () => {
          if (cancelled || detected || !videoRef.current || videoRef.current.readyState < 2) return;
          const v = videoRef.current;
          if (!v.videoWidth || !v.videoHeight) return;

          // 1. Detector nativo (1D Code128 / Code39 / EAN / DataMatrix / QR)
          if (detector) {
            try {
              const codes = await detector.detect(v);
              if (codes?.length > 0 && codes[0].rawValue) {
                if (finalizarDeteccion(codes[0].rawValue)) return;
              }
            } catch {
              // continuar con jsQR
            }
          }

          // 2. Respaldo universal jsQR para códigos QR de seriales
          try {
            const canvas = canvasRef.current;
            if (canvas) {
              const scale = Math.min(1, 640 / v.videoWidth);
              const w = Math.floor(v.videoWidth * scale);
              const h = Math.floor(v.videoHeight * scale);
              if (canvas.width !== w) canvas.width = w;
              if (canvas.height !== h) canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              ctx.drawImage(v, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
              if (qr?.data) finalizarDeteccion(qr.data);
            }
          } catch {
            // ignorar frame
          }
        }, 180);
      } catch {
        if (!cancelled) {
          setError('No se pudo activar la cámara. Verifica los permisos de cámara del dispositivo.');
        }
      }
    };

    iniciar();

    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
      detenerCamara();
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        background: 'rgba(5, 8, 16, 0.96)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '90vw',
          maxWidth: 400,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontWeight: 800, color: '#ffffff', fontSize: '1.02rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ScanBarcode size={20} color="#38bdf8" /> Escanear Serial
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                style={{
                  height: 38,
                  padding: '0 11px',
                  borderRadius: 11,
                  background: torchOn ? 'rgba(245, 158, 11, 0.28)' : 'rgba(255,255,255,0.1)',
                  border: torchOn ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.18)',
                  color: torchOn ? '#fde68a' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Flashlight size={16} />
                <span>{torchOn ? 'Luz ON' : 'Linterna'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                detenerCamara();
                if (onClose) onClose();
              }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 11,
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={19} />
            </button>
          </div>
        </div>

        {error ? (
          <div
            style={{
              width: '100%',
              background: 'rgba(239, 68, 68, 0.14)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: 16,
              color: '#fca5a5',
              padding: 18,
              fontSize: '0.88rem',
              textAlign: 'center',
              lineHeight: 1.5,
            }}
          >
            {error}
          </div>
        ) : (
          <>
            <div
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: '4 / 3',
                borderRadius: 18,
                overflow: 'hidden',
                border: '2.5px solid #38bdf8',
                background: '#000',
              }}
            >
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <canvas ref={canvasRef} style={{ display: 'none' }} />
              {/* Banda horizontal guía para códigos de barras de seriales */}
              <div
                style={{
                  position: 'absolute',
                  left: '8%',
                  right: '8%',
                  top: '28%',
                  bottom: '28%',
                  border: '2px solid #38bdf8',
                  borderRadius: 12,
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.42)',
                  pointerEvents: 'none',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: '12%',
                  right: '12%',
                  top: '50%',
                  height: 2,
                  background: 'rgba(239, 68, 68, 0.75)',
                  pointerEvents: 'none',
                }}
              />
            </div>
            <div style={{ fontSize: '0.84rem', color: '#cbd5e1', fontWeight: 600, textAlign: 'center' }}>
              {status}
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => {
            detenerCamara();
            if (onClose) onClose();
          }}
          style={{
            flex: 'none',
            width: '100%',
            height: 46,
            borderRadius: 14,
            background: 'rgba(239, 68, 68, 0.18)',
            border: '1.5px solid rgba(239, 68, 68, 0.42)',
            color: '#fca5a5',
            fontSize: '0.92rem',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
