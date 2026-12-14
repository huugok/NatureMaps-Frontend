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
      backClassName="bg-catalog-soft text-catalog-dark hover:bg-catalog-line/40"
      className="bg-surface text-ink"
    >
      <RouteForm
        mode="create"
        onSaved={(created) => navigate(`/rutas/${created.id}`, { replace: true })}
      />
    </Page>
  );
}
