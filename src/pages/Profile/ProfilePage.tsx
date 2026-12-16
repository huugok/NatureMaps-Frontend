import { Award, LogOut, Lock, Sparkles } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Page } from '../../components/Page'
import { List } from '../../components/ui/List'
import { ListItem } from '../../components/ui/ListItem'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'
import { FROM_ADVENTURE } from '../Adventure/names'
import { readProfilePhoto } from '../Adventure/profilePhoto'

/**
 * Mi perfil: el espacio privado de la cuenta. Sus datos (y los del modo aventura) y cerrar
 * sesión viven aquí y no en Ajustes, que solo guarda preferencias de la app.
 */
export function ProfilePage() {
  const { t, setMode } = useApp()
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  if (!user) return <Navigate to="/bienvenida" replace />

  const photo = readProfilePhoto(user.id)
  const initial = user.name.trim().charAt(0).toUpperCase() || '?'
  const account = user.kind === 'student'
    ? t('profile.student', { className: user.className })
    : user.role === 'profesor' ? t('profile.teacher') : t('profile.personal')
  // Los alumnos solo usan el modo educativo: el juego es de las cuentas con contraseña.
  const adventure = user.kind === 'user'

  return (
    <Page title={t('profile.title')} back settings={false} adventureSkin>
      <section aria-label={user.name} className="liquid-glass-card flex items-center gap-4 rounded-panel p-4">
        {photo
          ? <img src={photo} alt="" className="size-16 shrink-0 rounded-full object-cover ring-2 ring-catalog-line" />
          : <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-catalog-teal to-catalog-dark font-display text-[28px] text-on-accent shadow-catalog-card">{initial}</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-heading">{user.name}</p>
          <p className="truncate text-small text-muted">{user.email}</p>
          <p className="mt-1 inline-flex rounded-full bg-catalog-soft px-2.5 py-0.5 text-caption font-bold text-catalog-dark">{account}</p>
        </div>
      </section>
      <p className="flex items-center gap-2 px-1 text-small text-muted"><Lock size={14} aria-hidden="true" />{t('profile.private')}</p>

      <List>
        {adventure && (
          <>
            <ListItem icon={Sparkles} title={t('adv.settings')} subtitle={t('adv.settings.desc')} to="/aventura/datos" />
            <ListItem icon={Award} title={t('profile.achievements')} onClick={() => navigate('/aventura/logros', { state: FROM_ADVENTURE })} />
          </>
        )}
        <ListItem
          icon={LogOut}
          title={t('auth.logout')}
          subtitle={user.email}
          onClick={async () => {
            setMode(null)
            await signOut()
            navigate('/', { replace: true })
          }}
        />
      </List>
    </Page>
  )
}
