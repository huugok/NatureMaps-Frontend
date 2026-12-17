import React from 'react';
import { ArrowLeft, CameraOff, Image } from 'lucide-react';
import { useApp } from '../../context/useApp';
import type { CameraMode } from './types';

export interface CameraPermissionDeniedProps {
  mode: CameraMode;
  onModeChange: (mode: CameraMode) => void;
  onOpenSettings: () => void;
  onSelectFromGallery: () => void;
  onBack: () => void;
}

export const CameraPermissionDenied: React.FC<CameraPermissionDeniedProps> = ({
  mode,
  onModeChange,
  onOpenSettings,
  onSelectFromGallery,
  onBack,
}) => {
  const { t } = useApp();
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-y-auto overscroll-contain bg-[#3c3e3d] px-5 pt-[max(32px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] pb-[calc(max(16px,env(safe-area-inset-bottom,0px)+8px)+68px)] text-white">
      <div className="relative z-10 flex w-full items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back')}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-white/25 text-white transition-colors hover:bg-white/35"
        >
          <ArrowLeft size={20} strokeWidth={2.2} />
        </button>

        <div className="inline-flex items-center rounded-full border border-white/15 bg-black/25 p-1 text-caption font-medium">
          <button
            type="button"
            onClick={() => onModeChange('planta')}
            className={`min-h-10 cursor-pointer rounded-full px-3 transition duration-150 ${
              mode === 'planta'
                ? 'bg-surface font-bold text-ink shadow-xs'
                : 'text-white/80 hover:text-white'
            }`}
          >
            {t('camera.modePlant')}
          </button>
          <button
            type="button"
            onClick={() => onModeChange('monumento')}
            className={`min-h-10 cursor-pointer rounded-full px-3 transition duration-150 ${
              mode === 'monumento'
                ? 'bg-surface font-bold text-ink shadow-xs'
                : 'text-white/80 hover:text-white'
            }`}
          >
            {t('camera.modeMonument')}
          </button>
        </div>

        <div className="w-11" />
      </div>

      <div className="relative z-10 mx-auto my-auto w-full max-w-[310px] rounded-[28px] bg-white px-6 py-7 text-center text-ink shadow-float">
        <div className="mx-auto mb-4 grid size-24 place-items-center rounded-full bg-warm/15 text-warm-strong shadow-xs">
          <CameraOff size={38} strokeWidth={1.7} aria-hidden="true" />
        </div>

        <h2 className="font-display text-[23px] leading-tight text-balance text-ink">{t('camera.deniedTitle')}</h2>

        <p className="mt-2 mb-5 text-small text-pretty text-muted">{t('camera.deniedDesc')}</p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-12 w-full cursor-pointer rounded-full bg-hero-teal px-4 text-small font-semibold text-on-accent shadow-raised transition hover:brightness-95 active:scale-[0.98]"
          >
            {t('camera.openSettings')}
          </button>

          <button
            type="button"
            onClick={onSelectFromGallery}
            className="min-h-12 w-full cursor-pointer rounded-full border border-hero-teal/45 bg-white px-4 text-small font-semibold text-hero-ink transition hover:bg-hero-mist/30 active:scale-[0.98]"
          >
            {t('camera.galleryButton')}
          </button>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-center pt-3">
        <div
          aria-hidden="true"
          className="size-16 cursor-not-allowed rounded-full border-2 border-white/25 bg-white/10 opacity-45"
        />
        <button
          type="button"
          onClick={onSelectFromGallery}
          aria-label={t('camera.galleryButton')}
          className="absolute right-4 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-white/25 text-white transition-colors hover:bg-white/35 active:scale-95"
        >
          <Image size={20} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
};
