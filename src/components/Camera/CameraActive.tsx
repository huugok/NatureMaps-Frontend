import React, { useRef, useState, useEffect } from 'react';
import { ArrowLeft, Zap, ZapOff, Image as ImageIcon, Landmark, ScanSearch } from 'lucide-react';
import type { CameraMode, SavedPhoto } from './types';
import { useApp } from '../../context/useApp';
import { NatureMapsMark } from '../ui/NatureMapsMark';
import { IDENTIFICATION_UNREACHABLE } from '../../services/identify';
import type { PlantIdentification, PlantMatch } from '../../types/identify';
import { CameraIdentificationResult } from './CameraIdentificationResult';

type IdentificationStatus = 'idle' | 'identifying' | 'completed' | 'error';

export interface CameraActiveProps {
  mode: CameraMode;
  onModeChange?: (mode: CameraMode) => void;
  onClose: () => void;
  onSelectFromGallery: () => void;
  onPhotoCaptured?: (dataUrl: string, mode: CameraMode) => void;
  onIdentifyPhoto?: (dataUrl: string, mode: CameraMode) => void;
  /** Abre la ficha de la especie indicada (PA 1250). */
  onOpenSpecies?: (match: PlantMatch, photo: string | null) => void;
  /** Guarda la foto de la muestra en la ficha de la especie (PA 2941). */
  onSavePhotoToFicha?: (match: PlantMatch, photo: string | null) => void;
  onSavePhoto?: (photo: SavedPhoto) => boolean;
  identificationStatus: IdentificationStatus;
  identificationResults: PlantIdentification | null;
  identificationError: string | null;
  /** Foto capturada o elegida de la galería; `null` si todavía no hay ninguna. */
  photo: string | null;
  /** Cambia la foto activa (captura, galería o descarte). */
  onPhotoChange: (photo: string | null) => void;
  /** Entrega (una sola vez) el stream que ya se abrió al pedir el permiso. */
  takeInitialStream?: () => MediaStream | null;
}

export const CameraActive: React.FC<CameraActiveProps> = ({
  mode,
  onClose,
  onSelectFromGallery,
  onPhotoCaptured,
  onIdentifyPhoto,
  onOpenSpecies,
  onSavePhotoToFicha,
  identificationStatus,
  identificationResults,
  identificationError,
  photo,
  onPhotoChange,
  takeInitialStream,
}) => {
  const { t } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [flashOn, setFlashOn] = useState(false);
  const [hasRealStream, setHasRealStream] = useState(false);
  const isBackendConnectionError = identificationError === IDENTIFICATION_UNREACHABLE;

  useEffect(() => {
    // Al elegir una foto de la galería se identifica sin abrir la cámara.
    if (photo !== null) {
      return;
    }

    let cancelled = false;

    async function initCamera() {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        return;
      }

      try {
        const stream = takeInitialStream?.() ?? await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasRealStream(true);
      } catch {
        if (!cancelled) {
          setHasRealStream(false);
        }
      }
    }

    void initCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [photo]);

  const handleToggleFlash = async () => {
    const newFlashState = !flashOn;
    setFlashOn(newFlashState);

    if (streamRef.current) {
      const track = streamRef.current.getVideoTracks()[0];
      if (track) {
        try {
          await track.applyConstraints({
            advanced: [{ torch: newFlashState } as MediaTrackConstraintSet],
          });
        } catch {
          // Si no está soportado el torch en el dispositivo
        }
      }
    }
  };

  const handleTakePhoto = () => {
    if (videoRef.current && hasRealStream) {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        onPhotoChange(dataUrl);
        onPhotoCaptured?.(dataUrl, mode);
        if (mode === 'planta') onIdentifyPhoto?.(dataUrl, mode);
        return;
      }
    }

    // Captura simulada para entornos sin webcam física
    const dummyCanvas = document.createElement('canvas');
    dummyCanvas.width = 400;
    dummyCanvas.height = 400;
    const ctx = dummyCanvas.getContext('2d');
    if (ctx) {
      const palette = getComputedStyle(document.documentElement);
      ctx.fillStyle = palette
        .getPropertyValue(mode === 'planta' ? '--color-night' : '--color-ink-2')
        .trim();
      ctx.fillRect(0, 0, 400, 400);
      ctx.fillStyle = palette.getPropertyValue('--color-on-accent').trim();
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(mode === 'planta' ? 'Foto de Planta' : 'Foto de Monumento', 200, 200);
      const dataUrl = dummyCanvas.toDataURL('image/jpeg');
      onPhotoChange(dataUrl);
      onPhotoCaptured?.(dataUrl, mode);
      if (mode === 'planta') onIdentifyPhoto?.(dataUrl, mode);
    }
  };

  const handleDiscardPhoto = () => {
    onPhotoChange(null);
    // Reinicia el estado de identificación en App: la siguiente foto empieza
    // limpia aunque la anterior se quedara en error.
    onPhotoCaptured?.('', mode);
  };

  const handleIdentify = () => {
    if (photo && identificationStatus !== 'identifying' && identificationStatus !== 'completed') {
      onIdentifyPhoto?.(photo, mode);
    }
  };

  const identificationResult = {
    status: identificationStatus,
    mode,
    results: identificationResults,
    error: identificationError,
    photo,
    onRetry: handleIdentify,
    onOpenSpecies: (match: PlantMatch) => {
      if (onSavePhotoToFicha) onSavePhotoToFicha(match, photo);
      else onOpenSpecies?.(match, photo);
    },
    onSavePhoto: (match: PlantMatch) => onSavePhotoToFicha?.(match, photo),
    // Volver desde el resultado devuelve a la cámara con la foto descartada,
    // no cierra el escáner entero: el usuario sigue en el mismo flujo.
    onBack: handleDiscardPhoto,
    onRepeatPhoto: handleDiscardPhoto,
  };

  return (
    <div className="absolute inset-0 z-[60] flex h-full min-h-0 w-full flex-col bg-night text-white overflow-hidden select-none">
      {/* 1. ZONA SUPERIOR: MEDIA PANTALLA CON CÁMARA Y CORCHETES BIEN CENTRADOS */}
      <div className="absolute inset-0 w-full h-full bg-night overflow-hidden flex flex-col">
        {/* Stream de video de la cámara */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            hasRealStream ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Fallback visual mientras inicia la cámara o si no hay hardware físico */}
        {!hasRealStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-catalog-night">
            <div className="mb-3 grid size-20 place-items-center rounded-[22px] bg-catalog-teal/15 ring-1 ring-catalog-line/25">
              <NatureMapsMark size={48} className="text-catalog-line animate-pulse" />
            </div>
            <p className="text-caption font-medium text-catalog-soft/85">
              {t('camera.active')}
            </p>
          </div>
        )}

        {/* Destello de flash si está activo */}
        {flashOn && (
          <div className="absolute inset-0 bg-warm/15 pointer-events-none" />
        )}

        {/* Cabecera mínima: volver y flash. */}
        <div className="relative z-20 flex flex-col pt-[max(28px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] px-4 pb-2 bg-gradient-to-b from-black/80 via-black/30 to-transparent">
          <div className="flex items-center justify-between w-full mb-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.back')}
              className="flex items-center justify-center w-11 h-11 rounded-full bg-black/50 hover:bg-black/65 text-white transition-colors cursor-pointer"
            >
              <ArrowLeft size={20} strokeWidth={2.2} />
            </button>

            <span aria-hidden="true" />

            <button
              type="button"
              onClick={() => void handleToggleFlash()}
              aria-label={flashOn ? t('camera.flashOff') : t('camera.flashOn')}
              className={`flex items-center justify-center w-11 h-11 rounded-full transition-colors cursor-pointer ${
                flashOn
                  ? 'bg-warm text-night font-bold'
                  : 'bg-black/40 hover:bg-black/60 text-white'
              }`}
            >
              {flashOn ? <Zap size={18} fill="currentColor" /> : <ZapOff size={18} />}
            </button>
          </div>

        </div>

        <div className="pointer-events-none absolute inset-x-5 top-[22%] z-10 text-center">
          <p className="font-display text-heading font-semibold text-white drop-shadow-sm">
            {mode === 'monumento' ? t('camera.hintMonument') : t('camera.hint')}
          </p>
          <p className="mt-1 text-small text-white/85 drop-shadow-sm">
            {mode === 'monumento' ? t('camera.hintMonumentSub') : t('camera.hintSub')}
          </p>
        </div>

        {/* Marco de encuadre centrado en la zona visible de la cámara */}
        <div className="relative z-10 flex-1 flex items-center justify-center pointer-events-none pb-4">
          <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
            {/* 4 corchetes esquineros en amarillo bien visibles */}
            <div className="absolute top-0 left-0 w-8 h-8 border-t-3 border-l-3 border-warm rounded-tl-xl shadow-xs" />
            <div className="absolute top-0 right-0 w-8 h-8 border-t-3 border-r-3 border-warm rounded-tr-xl shadow-xs" />
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-3 border-l-3 border-warm rounded-bl-xl shadow-xs" />
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-3 border-r-3 border-warm rounded-br-xl shadow-xs" />
          </div>
        </div>

        {/* Degradado a negro empezando justo debajo del marco de encuadre */}
        <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-b from-transparent via-black/80 to-black pointer-events-none" />
      </div>

      {/* Disparador y galería sobre la barra de navegación inferior. */}
      <div className="absolute z-10 bottom-0 left-0 right-0 flex flex-col justify-end bg-gradient-to-t from-black via-black/75 to-transparent px-6 pt-16 pb-[calc(max(16px,env(safe-area-inset-bottom,0px)+8px)+76px)]">
        <div className="relative flex items-center justify-center px-4 pb-1">
          {/* Botón disparador: captura e identifica de inmediato. */}
          <button
            type="button"
            onClick={handleTakePhoto}
            aria-label={t('camera.takePhoto')}
            className="group relative flex h-20 w-20 items-center justify-center rounded-full border-[6px] border-catalog-teal bg-white p-1 transition-transform cursor-pointer active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <span className="h-full w-full rounded-full bg-white shadow-inner" />
          </button>

          {/* Galería a la derecha, sin desplazar el disparador del centro. */}
          <button
            type="button"
            onClick={onSelectFromGallery}
            aria-label={t('camera.galleryButton')}
            className="absolute right-8 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/65 bg-white/30 text-white shadow-raised transition-colors hover:bg-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ImageIcon size={24} strokeWidth={1.7} />
          </button>

        </div>
      </div>

      {/* Vista previa y opciones de guardado */}
      {photo && (
        <div className="absolute inset-0 z-30 bg-night text-white">
          <img src={photo} alt={t('camera.photoPreviewAlt')} className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/75 pointer-events-none" />

          <header className="absolute top-0 left-0 right-0 z-10 grid grid-cols-[44px_1fr_44px] items-center px-4 pt-[max(28px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] pb-4">
            <button
              type="button"
              onClick={handleDiscardPhoto}
              aria-label={t('camera.pendingBackAria')}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white transition-colors active:bg-black/65 cursor-pointer"
            >
              <ArrowLeft size={20} strokeWidth={2.2} />
            </button>
            <span className="flex justify-center text-catalog-line drop-shadow-sm" aria-label={mode === 'planta' ? t('camera.modePlant') : t('camera.modeMonument')}>
              {mode === 'planta' ? <NatureMapsMark size={26} /> : <Landmark size={19} className="text-white" />}
            </span>
            <span aria-hidden="true" />
          </header>

          {identificationStatus === 'completed' && <CameraIdentificationResult {...identificationResult} />}

          {identificationStatus === 'identifying' && (
            <div
              role="status"
              aria-label={t('camera.identifying')}
              className="absolute inset-x-0 bottom-24 z-20 flex justify-center"
            >
              <span className="h-10 w-10 animate-spin rounded-full border-[3px] border-catalog-line/35 border-t-catalog-teal" />
            </div>
          )}
          {!isBackendConnectionError && identificationStatus === 'error' && (
            <div className="absolute inset-x-5 bottom-20 z-20 rounded-card bg-surface p-4 text-ink shadow-float">
              <CameraIdentificationResult {...identificationResult} />
              <button type="button" onClick={handleDiscardPhoto} className="mt-2 min-h-11 w-full rounded-card text-body font-semibold text-accent">
                {t('result.none')}
              </button>
            </div>
          )}

          {/* Sin conexión con el backend se muestra una respuesta honesta:
              la foto se conserva y se puede reintentar sin perder el flujo. */}
          {isBackendConnectionError && identificationStatus === 'error' && mode === 'planta' && (
            <section className="absolute inset-0 z-40 flex flex-col overflow-y-auto overscroll-contain bg-surface text-ink">
              <div className="relative h-72 w-full shrink-0 overflow-hidden bg-catalog-soft/50">
                <img
                  src={photo}
                  alt={t('camera.pendingPhotoAlt')}
                  className="h-full w-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(180deg,transparent_0%,color-mix(in_oklch,var(--color-surface)_50%,transparent)_48%,color-mix(in_oklch,var(--color-surface)_90%,transparent)_82%,var(--color-surface)_100%)]"
                />
                <header className="absolute inset-x-0 top-0 flex items-center gap-3 px-4 pt-[max(20px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] pb-4">
                  <button
                    type="button"
                    onClick={handleDiscardPhoto}
                    aria-label={t('camera.pendingBackAria')}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface/95 text-catalog-dark shadow-raised transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                  >
                    <ArrowLeft size={20} aria-hidden="true" />
                  </button>
                  <h1 className="font-display rounded-full bg-surface/95 px-4 py-1.5 text-heading text-ink shadow-raised">
                    {t('camera.pendingTitle')}
                  </h1>
                </header>
              </div>

              <div className="relative z-10 -mt-8 flex flex-1 flex-col px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
                <div className="rounded-[24px] bg-surface p-6 text-center shadow-catalog-card ring-1 ring-black/[0.04]">
                  <span
                    aria-hidden="true"
                    className="mx-auto flex size-14 items-center justify-center rounded-full bg-catalog-soft text-catalog-dark"
                  >
                    <ScanSearch size={26} />
                  </span>
                  <h2 className="font-display mt-3.5 text-heading text-ink">{t('camera.pendingHeading')}</h2>
                  <p className="mt-2 text-small text-muted text-pretty">{t('camera.pendingDesc')}</p>
                  <button
                    type="button"
                    onClick={handleIdentify}
                    className="mt-6 flex min-h-12 w-full items-center justify-center rounded-full bg-catalog-dark px-5 text-body font-semibold text-on-accent shadow-catalog-card transition-all hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal focus-visible:ring-offset-2"
                  >
                    {t('camera.pendingRetry')}
                  </button>
                  <button
                    type="button"
                    onClick={handleDiscardPhoto}
                    className="mt-2.5 flex min-h-12 w-full items-center justify-center rounded-full bg-catalog-soft/80 px-5 text-body font-semibold text-catalog-dark transition-colors hover:bg-catalog-soft active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catalog-teal"
                  >
                    {t('camera.pendingBack')}
                  </button>
                </div>

                <div aria-hidden="true" className="mt-auto flex justify-center pt-6 pb-2">
                  <NatureMapsMark size={38} className="text-catalog-line" />
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
