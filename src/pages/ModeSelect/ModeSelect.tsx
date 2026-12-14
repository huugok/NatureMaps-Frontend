import { useNavigate } from 'react-router-dom'
import { Page } from '../../components/Page'
import { List } from '../../components/ui/List'
import { ListItem } from '../../components/ui/ListItem'
import { MODES } from '../../constants/modes'
import { useApp } from '../../context/useApp'
import { useAuth } from '../../context/useAuth'

/**
 * Selección de modo. El modo condiciona el contenido; la paleta verde es fija.
 * El modo educativo solo lo ven los profesores (los alumnos entran por su código de clase).
 */
export function ModeSelect() {
  const { mode, setMode, t } = useApp()
  const { user, rememberMode } = useAuth()
  const navigate = useNavigate()
  const modes = MODES.filter((m) => m.mode !== 'educativo' || user?.role === 'profesor')

  return (
    <Page title={t('mode.title')} subtitle={t('mode.subtitle')}>
      <List>
        {modes.map((m) => (
          <ListItem
            key={m.mode}
            icon={m.icon}
            title={t(m.titleKey)}
            subtitle={t(m.descriptionKey)}
            selected={mode === m.mode}
            onClick={() => {
              setMode(m.mode)
              rememberMode(m.mode)
              navigate(m.mode === 'educativo' ? '/profesor' : '/inicio', { replace: true })
            }}
          />
        ))}
      </List>
    </Page>
  )
}
