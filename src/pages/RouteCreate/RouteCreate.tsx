import { useNavigate } from 'react-router-dom';
import { Page } from '../../components/Page';
import { useApp } from '../../context/useApp';
import { RouteForm } from './RouteForm';

export function RouteCreate() {
  const { t } = useApp();
  const navigate = useNavigate();

  return (
    <Page
      title={t('routes.create.title')}
      back
      settings={false}
      backClassName="border border-white/25 bg-white/10 text-white shadow-none hover:bg-white/20"
      className="route-page-bg text-white"
    >
      <RouteForm
        mode="create"
        onSaved={(created) => navigate(`/rutas/${created.id}`, { replace: true })}
      />
    </Page>
  );
}
