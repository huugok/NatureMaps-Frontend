import type { RouteDetail } from '../../services/routes';
import { RouteForm } from '../RouteCreate/RouteForm';

export interface RouteEditorProps {
  route: RouteDetail;
  onSaved: (route: RouteDetail) => void;
  onDeleted: () => void;
  onCancel: () => void;
}

/** Editor de una ruta propia: comparte el mismo formulario que la creación. */
export const RouteEditor: React.FC<RouteEditorProps> = ({ route, onSaved, onDeleted, onCancel }) => (
  <RouteForm
    mode="edit"
    initialRoute={route}
    onSaved={onSaved}
    onDeleted={onDeleted}
    onCancel={onCancel}
  />
);
