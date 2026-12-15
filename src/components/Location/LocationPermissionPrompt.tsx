import React from 'react';
import { ArrowLeft, MapPin } from 'lucide-react';
import { useApp } from '../../context/useApp';

export interface LocationPermissionPromptProps {
  /** El usuario acepta dar acceso a su ubicación. */
  onAllow: () => void;
  /** El usuario rechaza el permiso: se sigue sin plantas cercanas. */
  onDeny: () => void;
  /** Si se pasa, flecha para volver a la pantalla anterior sin decidir todavía. */
  onBack?: () => void;
}

/**
 * Aviso previo al permiso de ubicación del navegador, con fondo oscuro translúcido,
 * medalla de vidrio central y píldoras de acción redondeadas.
 */
export const LocationPermissionPrompt: React.FC<LocationPermissionPromptProps> = ({ onAllow, onDeny, onBack }) => {
  const { t } = useApp();
  return (
    <div className="relative flex h-full w-full flex-col justify-between bg-[#434543]/95 p-6 pt-[max(40px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] text-white backdrop-blur-sm overflow-y-auto overscroll-contain">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back')}
          className="absolute left-4 top-[max(16px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] flex size-11 items-center justify-center rounded-full border border-white/30 bg-white/25 text-white shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
      )}
      <div className="mx-auto my-auto flex max-w-xs flex-col items-center py-6 text-center">
        <div className="mb-6 grid size-24 place-items-center rounded-full border border-white/25 bg-white/15 shadow-float">
          <MapPin size={40} strokeWidth={1.7} aria-hidden="true" className="text-white" />
        </div>

        <h1 className="font-display text-[26px] leading-snug text-balance text-white">
          {t('location.promptTitle')}
        </h1>

        <p className="mt-2.5 max-w-[240px] text-small text-pretty text-white/75">
          {t('location.promptSetting')}
        </p>
      </div>

      <div className="mx-auto flex w-full max-w-sm flex-col gap-3 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
        <button
          type="button"
          onClick={onAllow}
          className="min-h-[52px] w-full cursor-pointer rounded-full border border-white/30 bg-white/40 px-5 text-body font-semibold text-white backdrop-blur-md transition hover:bg-white/50 active:scale-[0.98]"
        >
          {t('location.allowButton')}
        </button>

        <button
          type="button"
          onClick={onDeny}
          className="min-h-[52px] w-full cursor-pointer rounded-full border border-white/20 bg-white/10 px-5 text-body font-semibold text-white/95 transition hover:bg-white/20 active:scale-[0.98]"
        >
          {t('location.denyButton')}
        </button>
      </div>
    </div>
  );
};
