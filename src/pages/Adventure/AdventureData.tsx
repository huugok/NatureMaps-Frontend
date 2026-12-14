import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useApp } from '../../context/useApp'
import { saveAdventureProfile } from '../../services/adventure'
import type { TitleForm } from '../../services/adventure'
import { AdventureButton, AdventureShell } from './AdventureShell'
import { useAdventureState } from './adventureState'
import { countryOptions } from './countries'
import { formText, rewardName } from './names'

const FORMS: TitleForm[] = ['ella', 'el', 'neutro']

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/**
 * «Antes de empezar» (pantalla 1b): país, fecha de nacimiento y cómo nombrar al jugador
 * en sus títulos, con confirmación. Si ya tiene perfil, sirve para cambiar los datos.
 */
export function AdventureData() {
  const { state, error } = useAdventureState()
  if (error === 401) return <Navigate to="/bienvenida" replace />
  if (!state && error === null) return <AdventureShell><span className="sr-only">…</span></AdventureShell>
  return <AdventureDataForm key={state?.profile ? 'edit' : 'new'} initial={state?.profile ?? null} />
}

function AdventureDataForm({ initial }: { initial: { country: string; birthDate: string; titleForm: TitleForm } | null }) {
  const { t, lang } = useApp()
  const navigate = useNavigate()
  const editing = initial !== null
  const [country, setCountry] = useState(initial?.country ?? 'ES')
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? '')
  const [titleForm, setTitleForm] = useState<TitleForm>(initial?.titleForm ?? 'neutro')
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const countries = useMemo(() => countryOptions(lang), [lang])
  const max = today()
  const validBirth = /^\d{4}-\d{2}-\d{2}$/.test(birthDate) && birthDate >= '1900-01-01' && birthDate <= max

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!validBirth) { setMessage(t('adv.data.invalidBirth')); return }
    setSaving(true)
    setMessage(null)
    try {
      await saveAdventureProfile({ country, birthDate, titleForm, confirm: true })
      navigate('/aventura/juego', { replace: true })
    } catch {
      setMessage(t('adv.data.error'))
      setSaving(false)
    }
  }

  const field = 'min-h-12 w-full rounded-control bg-white px-4 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B787C]'

  return (
    <AdventureShell title={t('adv.data.title')} back={editing ? '/aventura/juego' : '/aventura'}>
      <p className="auth-vignette font-bold text-pretty">{formText('subtitle', lang, titleForm)}</p>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1.5 font-bold">
          {t('adv.data.country')}
          <select value={country} onChange={(e) => setCountry(e.target.value)} className={field}>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 font-bold">
          {t('adv.data.birth')}
          <input type="date" value={birthDate} min="1900-01-01" max={max} onChange={(e) => setBirthDate(e.target.value)} className={field} required />
        </label>
        <fieldset className="adv-glass flex flex-col gap-3 rounded-card p-4">
          <legend className="sr-only">{t('adv.data.form')}</legend>
          <p aria-hidden="true" className="font-bold">{t('adv.data.form')}</p>
          <div role="radiogroup" aria-label={t('adv.data.form')} className="grid grid-cols-3 gap-2">
            {FORMS.map((form) => (
              <button
                key={form}
                type="button"
                role="radio"
                aria-checked={titleForm === form}
                onClick={() => setTitleForm(form)}
                className={`min-h-11 rounded-full font-bold transition ${titleForm === form ? 'bg-[#29A5AA] text-white' : 'bg-[#E6F6F3] text-[#0B4F52]'}`}
              >
                {t(`adv.data.form.${form}`)}
              </button>
            ))}
          </div>
          <p className="text-small">{t('adv.data.preview', { title: rewardName('exploradora-del-turia', lang, titleForm) })}</p>
        </fieldset>
        <label className="flex items-center gap-3 font-bold">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="size-5 accent-[#29A5AA]" />
          {t('adv.data.confirm')}
        </label>
        {message && <p role="alert" className="rounded-control bg-white/90 px-4 py-2 font-bold text-danger">{message}</p>}
        <AdventureButton type="submit" disabled={!confirmed || saving}>{editing ? t('adv.data.save') : t('adv.data.submit')}</AdventureButton>
      </form>
    </AdventureShell>
  )
}
