import { Page } from '../../components/Page'
import { DownloadedRoutes } from '../../components/OfflineRoute'
import { useApp } from '../../context/useApp'

export function DownloadsSettings({ onBack }: { onBack: () => void }) {
  const { t } = useApp()
  return (
    <Page title={t('settings.downloads')} back onBack={onBack} settings={false} adventureSkin>
      <DownloadedRoutes showEmpty />
    </Page>
  )
}
