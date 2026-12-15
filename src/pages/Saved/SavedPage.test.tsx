import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, TEST_USER } from '../../test/renderWithProviders';
import {
  clearHistoryItems,
  getFavorites,
  getHistory,
  greenAreaItemKey,
  isFavoriteItem,
  plantItemKey,
  recordHistoryItem,
  routeItemKey,
  toggleFavoriteItem,
} from '../../services/savedItems';
import { SavedPage } from './SavedPage';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('SavedPage — Mis Guardados', () => {
  beforeEach(() => {
    localStorage.clear();
    mockNavigate.mockReset();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('muestra favoritos clasificados en Plantas, Lugares y Rutas con estado vacío si falta alguno', async () => {
    toggleFavoriteItem({
      kind: 'plant',
      itemKey: plantItemKey({ id: 1, scientificName: 'Citrus × aurantium' }),
      title: 'Naranjo amargo',
      subtitle: 'Citrus × aurantium',
      speciesId: 1,
      scientificName: 'Citrus × aurantium',
    }, TEST_USER.id);
    toggleFavoriteItem({
      kind: 'place',
      itemKey: greenAreaItemKey('jardin-de-las-hesperides'),
      title: 'Invernadero de las Hespérides',
      groupSlug: 'jardin-de-las-hesperides',
    }, TEST_USER.id);

    const onOpenPlantItem = vi.fn();
    renderWithProviders(<SavedPage onOpenPlantItem={onOpenPlantItem} />);

    // Plantas por defecto
    expect(screen.getByText('Naranjo amargo')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Naranjo amargo'));
    expect(onOpenPlantItem).toHaveBeenCalledWith(expect.objectContaining({ title: 'Naranjo amargo' }));

    // Lugares
    fireEvent.click(screen.getByRole('button', { name: 'Lugares' }));
    expect(screen.getByText('Invernadero de las Hespérides')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Invernadero de las Hespérides'));
    expect(mockNavigate).toHaveBeenCalledWith('/zona/jardin-de-las-hesperides');

    // Rutas (vacío)
    fireEvent.click(screen.getByRole('button', { name: 'Rutas' }));
    expect(screen.getByText(/no tienes rutas guardadas/i)).toBeInTheDocument();

    // Guardar una ruta y comprobar que aparece
    toggleFavoriteItem({
      kind: 'route',
      itemKey: routeItemKey(7),
      title: 'Ruta botánica Jardín del Turia',
      routeId: 7,
    }, TEST_USER.id);
    expect(await screen.findByText('Ruta botánica Jardín del Turia')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Ruta botánica Jardín del Turia'));
    expect(mockNavigate).toHaveBeenCalledWith('/rutas/7');
  });

  it('registra historial cronológico sin duplicados y abre la ficha al pulsar', () => {
    recordHistoryItem({
      kind: 'plant',
      itemKey: plantItemKey({ id: 3, scientificName: 'Olea europaea' }),
      title: 'Olivo',
      subtitle: 'Olea europaea',
      speciesId: 3,
      scientificName: 'Olea europaea',
      interaction: 'searched',
    }, TEST_USER.id);
    recordHistoryItem({
      kind: 'plant',
      itemKey: plantItemKey({ id: 4, scientificName: 'Nerium oleander' }),
      title: 'Adelfa',
      subtitle: 'Nerium oleander',
      speciesId: 4,
      scientificName: 'Nerium oleander',
      interaction: 'identified',
    }, TEST_USER.id);
    recordHistoryItem({
      kind: 'place',
      itemKey: greenAreaItemKey('hesperides'),
      title: 'Invernadero de las Hespérides',
      groupSlug: 'hesperides',
      interaction: 'visited',
    }, TEST_USER.id);
    // Consultar Olivo de nuevo actualiza su posición sin duplicarlo
    recordHistoryItem({
      kind: 'plant',
      itemKey: plantItemKey({ id: 3, scientificName: 'Olea europaea' }),
      title: 'Olivo',
      subtitle: 'Olea europaea',
      speciesId: 3,
      scientificName: 'Olea europaea',
      interaction: 'searched',
    }, TEST_USER.id);

    expect(getHistory(TEST_USER.id)).toHaveLength(3);
    expect(getHistory(TEST_USER.id)[0].title).toBe('Olivo');

    const onOpenPlantItem = vi.fn();
    renderWithProviders(<SavedPage onOpenPlantItem={onOpenPlantItem} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Historial' }));

    expect(screen.getByText('Olivo')).toBeInTheDocument();
    expect(screen.getByText('Adelfa')).toBeInTheDocument();
    expect(screen.getByText('Invernadero de las Hespérides')).toBeInTheDocument();
    expect(screen.getByText(/Identificada/)).toBeInTheDocument();
    expect(screen.getByText(/Visitada/)).toBeInTheDocument();
    expect(screen.getByText(/Buscada/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Adelfa'));
    expect(onOpenPlantItem).toHaveBeenCalledWith(expect.objectContaining({ title: 'Adelfa' }));
  });

  it('elimina elementos individuales y limpia el historial sin afectar a favoritos', () => {
    const jacarandaKey = plantItemKey({ id: 2, scientificName: 'Jacaranda mimosifolia' });
    toggleFavoriteItem({
      kind: 'plant',
      itemKey: plantItemKey({ id: 1, scientificName: 'Citrus × aurantium' }),
      title: 'Naranjo amargo',
      subtitle: 'Citrus × aurantium',
      speciesId: 1,
    }, TEST_USER.id);
    toggleFavoriteItem({
      kind: 'plant',
      itemKey: jacarandaKey,
      title: 'Jacaranda',
      subtitle: 'Jacaranda mimosifolia',
      speciesId: 2,
    }, TEST_USER.id);
    recordHistoryItem({
      kind: 'plant',
      itemKey: jacarandaKey,
      title: 'Jacaranda',
      subtitle: 'Jacaranda mimosifolia',
      speciesId: 2,
      interaction: 'searched',
    }, TEST_USER.id);

    renderWithProviders(<SavedPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar favorito: Jacaranda' }));
    expect(screen.queryByText('Jacaranda')).not.toBeInTheDocument();
    expect(isFavoriteItem('plant', jacarandaKey, TEST_USER.id)).toBe(false);
    expect(getFavorites(TEST_USER.id)).toHaveLength(1);

    // Cambiar a Historial y limpiar todo tras confirmar
    fireEvent.click(screen.getByRole('tab', { name: 'Historial' }));
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar historial' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));

    expect(getHistory(TEST_USER.id)).toHaveLength(0);
    expect(screen.getByText(/historial está vacío/i)).toBeInTheDocument();
    // Los favoritos siguen intactos
    expect(getFavorites(TEST_USER.id)).toHaveLength(1);
    clearHistoryItems(TEST_USER.id);
  });
});
