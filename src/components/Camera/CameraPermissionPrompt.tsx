import React from 'react';
import { ArrowLeft, Camera, Image, Zap } from 'lucide-react';
import { useApp } from '../../context/useApp';

export interface CameraPermissionPromptProps {
  onAllow: () => void;
  onDeny: () => void;
  onSelectFromGallery: () => void;
  onBack: () => void;
}

export const CameraPermissionPrompt: React.FC<CameraPermissionPromptProps> = ({
  onAllow,
  onDeny,
  onSelectFromGallery,
  onBack,
}) => {
  const { t } = useApp();
  return (
    <div className="flex h-full w-full flex-col justify-between bg-[#3c3e3d] px-5 pt-[max(32px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] pb-[calc(max(16px,env(safe-area-inset-bottom,0px)+8px)+68px)] text-white overflow-y-auto overscroll-contain">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back')}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-white/25 text-white transition-colors hover:bg-white/35"
        >
          <ArrowLeft size={20} strokeWidth={2.2} />
        </button>

        <span
          aria-hidden="true"
          className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-white/20 text-white/75"
        >
          <Zap size={18} strokeWidth={2} />
        </span>
      </div>

      <p className="mx-auto mt-3 max-w-[220px] text-center font-display text-[20px] leading-snug text-white/95 text-balance">
        {t('camera.hint')}
      </p>

      <div className="mx-auto my-auto w-full max-w-[310px] rounded-[28px] bg-white px-6 py-7 text-center text-ink shadow-float">
        <div className="mx-auto mb-4 grid size-24 place-items-center rounded-full bg-hero-mist/85 text-hero-teal shadow-xs">
          <Camera size={40} strokeWidth={1.7} aria-hidden="true" />
        </div>

        <h1 className="mb-2 font-display text-[23px] leading-tight text-balance text-ink">
          {t('camera.promptTitle')}
        </h1>

        <p className="mx-auto mb-5 max-w-[230px] text-small text-pretty text-muted">
          {t('camera.promptShortDesc')}
        </p>

        <button
          type="button"
          onClick={onAllow}
          className="min-h-12 w-full cursor-pointer rounded-full bg-hero-teal px-4 text-small font-semibold text-on-accent shadow-raised transition hover:brightness-95 active:scale-[0.98]"
        >
          {t('camera.allowButton')}
        </button>

        <button
          type="button"
          onClick={onSelectFromGallery}
          className="mt-2.5 min-h-12 w-full cursor-pointer rounded-full border border-hero-teal/45 bg-white px-4 text-small font-semibold text-hero-ink transition hover:bg-hero-mist/30 active:scale-[0.98]"
        >
          {t('camera.galleryButton')}
        </button>

        <button
          type="button"
          onClick={onDeny}
          className="mt-2 min-h-10 w-full cursor-pointer rounded-full px-4 text-caption font-medium text-muted transition hover:text-ink"
        >
          {t('camera.denyButton')}
        </button>
      </div>

      <div className="relative flex items-center justify-center pt-3">
        <div
          aria-hidden="true"
          className="size-16 rounded-full bg-white/95 opacity-85 ring-4 ring-hero-mist/80"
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
