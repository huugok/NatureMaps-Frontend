import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../../context/useApp';
import { AdventureShell } from '../Adventure/AdventureShell';
import { LANGUAGES, LANGUAGE_NAMES, type Language } from '../../types/language';

export interface LanguagePageProps {
  language: Language;
  onBack: () => void;
  onSave: (language: Language) => void;
}

export function LanguagePage({ language, onBack, onSave }: LanguagePageProps) {
  const { t, mode } = useApp();
  const [draft, setDraft] = useState<Language>(language);

  const handleSave = () => {
    onSave(draft);
    onBack();
  };

  const body = (
    <>
      <p className="mb-4 text-small text-muted text-pretty">{t('language.description')}</p>

      <fieldset className="overflow-hidden rounded-panel bg-surface shadow-raised ring-1 ring-hero-mist/80">
        <legend className="sr-only">{t('language.title')}</legend>
        {LANGUAGES.map((option, index) => (
          <label
            key={option}
            className={`flex min-h-14 cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-hero-mist/25 ${
              index > 0 ? 'border-t border-line' : ''
            }`}
          >
            <input
              type="radio"
              name="language"
              value={option}
              checked={draft === option}
              onChange={() => setDraft(option)}
              className="h-5 w-5 accent-[var(--color-hero-teal)]"
            />
            <span className="text-body text-ink">{LANGUAGE_NAMES[option]}</span>
          </label>
        ))}
      </fieldset>

      <button
        type="button"
        onClick={handleSave}
        className="mt-6 min-h-12 w-full cursor-pointer rounded-full bg-hero-teal px-4 py-3 text-body font-semibold text-on-accent shadow-raised transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-teal focus-visible:ring-offset-2"
      >
        {t('common.save')}
      </button>
    </>
  );

  // En el modo aventura la pantalla se viste con los colores del juego; en los demás modos no cambia.
  if (mode === 'aventura') {
    return (
      <AdventureShell title={t('language.title')} back={onBack}>
        <div className="adv-skin flex flex-col gap-3">{body}</div>
      </AdventureShell>
    );
  }

  return (
    <section className="w-full px-4 pt-[max(28px,calc(env(safe-area-inset-top)+var(--app-top-inset)))] pb-[calc(24px+env(safe-area-inset-bottom,0px))]">
      <header className="mb-6 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('common.back')}
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hero-teal"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>
        <h1 className="font-display text-title text-balance text-ink">{t('language.title')}</h1>
      </header>

      {body}
    </section>
  );
}
