import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { DEMO_SPECIES } from './constants';
import { FichaPlantaPage } from './FichaPlantaPage';
import type { FichaPlantaPageProps } from './FichaPlantaPage';
import type { FichaEspecie } from './types';

// Ficha como la sirve el backend (GET /species/:id mapeado por services/ficha).
const especie: FichaEspecie = {
  commonName: 'Jacaranda',
  scientificName: 'Jacaranda mimosifolia',
  family: 'Bignoniaceae',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/b/b9/Jacaranda1212.jpg',
  photoAlt: 'Fotografía de Jacaranda',
  photoCredit: 'Kahuroa · Wikimedia Commons · dominio público',
  description: 'Árbol subtropical oriundo de Sudamérica —de forma nativa crece en Argentina, Brasil, Bolivia y Paraguay—…',
  flowering: 'primavera',
  curiosity: { label: 'Dato curioso', text: 'su fruto es una cápsula leñosa en forma de castañuela…' },
  sources: [
    { name: 'Wikipedia (es)', description: 'Descripción y datos botánicos (CC BY-SA) · Consulta 25/10/2026', url: 'https://es.wikipedia.org/wiki/Jacaranda_mimosifolia', icon: 'search' },
    { name: 'Wikimedia Commons', description: 'Fotografía: "Jacaranda1212.jpg" de Kahuroa · dominio público', url: 'https://commons.wikimedia.org/wiki/File:Jacaranda1212.jpg', icon: 'search' },
    { name: 'Ajuntament de València', description: 'Inventario de arbolado municipal · 5.253 ejemplares', url: 'https://geoportal.valencia.es/server/rest/services/OPENDATA/MedioAmbiente/MapServer/151/query', icon: 'landmark' },
  ],
  locations: [{ name: 'Vara de Quart', district: 'Patraix' }],
  locationTotal: 3,
};

const renderFicha = (overrides: Partial<FichaPlantaPageProps> = {}) =>
  render(
    <FichaPlantaPage
      species={especie}
      position={0}
      total={6}
      {...overrides}
    />,
  );

describe('FichaPlantaPage conectada a la API (RF3)', () => {
  it('muestra la foto, el nombre común y el científico y la familia', () => {
    renderFicha();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Jacaranda mimosifolia' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Jacaranda')).toBeInTheDocument();
    expect(screen.getByText('Familia Bignoniaceae')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Fotografía de Jacaranda' })).toHaveAttribute(
      'src',
      'https://upload.wikimedia.org/wikipedia/commons/b/b9/Jacaranda1212.jpg',
    );
    // La ficha completa no necesita avisos (RNF5).
    expect(screen.queryByText('Sin foto disponible')).not.toBeInTheDocument();
    expect(screen.queryByText(/no disponible/i)).not.toBeInTheDocument();
  });

  it('muestra la atribución de la foto (RNF6: créditos visibles)', () => {
    renderFicha();

    expect(screen.getByText(/Foto: Kahuroa · Wikimedia Commons · dominio público/)).toBeInTheDocument();
  });

  it('solo ofrece borrar fotos propias al ampliar y oculta el crédito de catálogo', () => {
    const userPhoto = 'data:image/jpeg;base64,cGhvdG8=';
    const onDeletePhoto = vi.fn();
    renderFicha({ photos: [userPhoto], userPhotos: [userPhoto], onDeletePhoto });

    expect(screen.queryByRole('button', { name: 'Eliminar foto propia' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Foto: Kahuroa/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto' }));
    expect(screen.getByRole('button', { name: 'Eliminar foto propia' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar foto propia' }));
    expect(onDeletePhoto).toHaveBeenCalledWith(userPhoto);
  });

  it('no ofrece borrar la captura pendiente del tick, aunque coincida con una foto guardada', () => {
    const pendingPhoto = 'data:image/jpeg;base64,cGhvdG8=';
    renderFicha({
      photos: [pendingPhoto],
      userPhotos: [pendingPhoto],
      pendingPhoto,
      onDeletePhoto: vi.fn(),
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto' }));
    expect(screen.queryByRole('button', { name: 'Eliminar foto propia' })).not.toBeInTheDocument();
  });

  it('muestra la descripción, la floración, el lugar y el recuento de ejemplares', () => {
    renderFicha();

    expect(screen.getByRole('heading', { name: 'Descripción' })).toBeInTheDocument();
    expect(screen.getByText(/Árbol subtropical oriundo de Sudamérica/)).toBeInTheDocument();
    expect(screen.getByText('Floración: primavera')).toBeInTheDocument();
    expect(screen.queryByText('Vara de Quart')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ubicaciones/i }));
    expect(screen.getByText('Vara de Quart')).toBeInTheDocument();
    expect(screen.getByText('3 ejemplares')).toBeInTheDocument();
  });

  it('muestra la curiosidad y las fuentes con su número', () => {
    renderFicha();

    expect(screen.getByText('Dato curioso:')).toBeInTheDocument();
    expect(screen.getByText(/aplauso de mono|cápsula leñosa/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fuentes de información' })).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Wikipedia (es)')).toBeInTheDocument();
    expect(screen.getByText('Ajuntament de València')).toBeInTheDocument();
  });

  it('una especie sin foto ni perfil curado se muestra con sus avisos (RNF5)', () => {
    renderFicha({
      species: {
        ...especie,
        family: undefined,
        photoUrl: undefined,
        photoCredit: undefined,
        description: undefined,
        flowering: undefined,
        curiosity: undefined,
        sources: [],
      },
    });

    expect(screen.getByRole('heading', { level: 1, name: 'Jacaranda mimosifolia' })).toBeInTheDocument();
    expect(screen.getByText('Sin foto disponible')).toBeInTheDocument();
    expect(screen.getByText('familia no disponible')).toBeInTheDocument();
    // Sin descripción curada: mensaje genérico, sin mención al inventario.
    expect(screen.getByText('Descripción no disponible')).toBeInTheDocument();
    expect(screen.queryByText(/inventario municipal/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ubicaciones/i }));
    expect(screen.getByText('Vara de Quart')).toBeInTheDocument();
    // Todas las secciones existen: lo que falta se dice, no se calla (RNF5).
    expect(screen.getByText('Floración no disponible')).toBeInTheDocument();
    expect(screen.getByText('Dato curioso no disponible')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fuentes de información' })).toBeInTheDocument();
    expect(screen.getByText('Fuentes no disponibles')).toBeInTheDocument();
    expect(screen.queryByText(/Foto:/)).not.toBeInTheDocument();
    expect(screen.queryByText('Dato curioso:')).not.toBeInTheDocument();
  });

  it('navega con Anterior y Siguiente y muestra la posición', () => {
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    renderFicha({ position: 1, total: 6, onPrevious, onNext });

    expect(screen.getByText('2 / 6')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Especie anterior' }));
    expect(onPrevious).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Especie siguiente' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('deshabilita Anterior en la primera especie y Siguiente en la última', () => {
    const { rerender } = render(
      <FichaPlantaPage species={especie} position={0} total={6} onPrevious={undefined} onNext={vi.fn()} />,
    );

    expect(screen.getByRole('button', { name: 'Especie anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Especie siguiente' })).toBeEnabled();

    rerender(
      <FichaPlantaPage species={especie} position={5} total={6} onPrevious={vi.fn()} onNext={undefined} />,
    );

    expect(screen.getByRole('button', { name: 'Especie anterior' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Especie siguiente' })).toBeDisabled();
    expect(screen.getByText('6 / 6')).toBeInTheDocument();
  });

  it('los botones de volver, mapa y favoritos siguen avisando', () => {
    const onBack = vi.fn();
    const onViewOnMap = vi.fn();
    const onToggleFavorite = vi.fn();
    renderFicha({ species: { ...especie, id: 1 }, onBack, onViewOnMap, onToggleFavorite });

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    fireEvent.click(screen.getByRole('button', { name: /ver en el mapa/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar en favoritos' }));

    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onViewOnMap).toHaveBeenCalledTimes(1);
    expect(onToggleFavorite).toHaveBeenCalledTimes(1);
  });

  it('amplía la foto al pulsarla con opción de descargar y cerrar', () => {
    renderFicha();

    fireEvent.click(screen.getByRole('button', { name: 'Ampliar foto' }));

    expect(screen.getByRole('dialog', { name: 'Fotografía de Jacaranda' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Descargar foto' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar foto ampliada' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('muestra primero la foto capturada y permite cambiar a la foto del catálogo', () => {
    const captured = 'data:image/jpeg;base64,captured';
    renderFicha({ photos: [captured] });

    const img = screen.getByRole('img', { name: 'Fotografía de Jacaranda' });
    expect(img).toHaveAttribute('src', captured);
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Foto siguiente' }));
    expect(img).toHaveAttribute('src', especie.photoUrl);
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });
});

describe('la ficha mantiene su formato ante cualquier contenido (RF3)', () => {
  it('respeta los saltos de párrafo del texto curado (\\n\\n de la BD)', () => {
    renderFicha({
      species: { ...especie, description: 'Primera línea de la descripción.\n\nSegundo párrafo tras un salto.' },
    });

    const descripcion = screen.getByText(/Primera línea de la descripción/);
    expect(descripcion).toHaveClass('whitespace-pre-line');
    expect(descripcion.textContent).toContain('Segundo párrafo tras un salto');
  });

  it('renderiza una descripción kilométrica entera, sin truncarla (el scroll es del contenedor en App)', () => {
    const larga = 'Palmera de gran belleza ornamental. '.repeat(400) + 'FIN de la descripción';
    renderFicha({ species: { ...especie, description: larga } });

    const descripcion = screen.getByText(/FIN de la descripción/);
    expect(descripcion.textContent?.endsWith('FIN de la descripción')).toBe(true);
  });

  it('aguanta un catálogo de fuentes grande sin perder la estructura', () => {
    const muchas = Array.from({ length: 30 }, (_, i) => ({
      name: `Fuente número ${i + 1}`,
      description: `Descripción de la fuente ${i + 1}`,
      url: `https://fuentes.ejemplo.org/${i + 1}`,
      icon: 'search' as const,
    }));
    renderFicha({ species: { ...especie, sources: muchas } });

    expect(screen.getByText('Fuente número 30')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument(); // contador de la cabecera de fuentes
    expect(screen.getByRole('heading', { name: 'Descripción' })).toBeInTheDocument();
  });

  it('nombres o palabras gigantescas sin espacios se parten en vez de desbordar', () => {
    renderFicha({
      species: { ...especie, scientificName: 'X'.repeat(300), description: 'P'.repeat(500) },
    });

    const titulo = screen.getByRole('heading', { level: 1 });
    expect(titulo).toHaveClass('break-words');
    expect(titulo.textContent).toBe('X'.repeat(300));
    expect(screen.getByText('P'.repeat(500))).toHaveClass('break-words');
  });
});

describe('FichaPlantaPage con la especie de la demo', () => {
  // La página ya no tiene especie por defecto: la demo se pasa explícita y
  // solo vive como fixture (los datos reales vienen del backend).
  const renderDemo = (props: Partial<FichaPlantaPageProps> = {}) =>
    render(<FichaPlantaPage species={DEMO_SPECIES[0]} {...props} />);

  it('muestra la foto, el nombre común y el científico y la familia', () => {
    renderDemo();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Jacaranda mimosifolia' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Jacaranda')).toBeInTheDocument();
    expect(screen.getByText('Familia Bignoniaceae')).toBeInTheDocument();
  });

  it('muestra la descripción breve', () => {
    renderDemo();

    expect(screen.getByRole('heading', { name: 'Descripción' })).toBeInTheDocument();
    expect(screen.getByText(/Árbol subtropical oriundo de Sudamérica/)).toBeInTheDocument();
  });

  it('muestra la familia, la floración y el lugar donde está la especie', () => {
    renderDemo();

    expect(screen.getByText('Floración: primavera')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ubicaciones/i }));
    expect(screen.getByText('Vara de Quart')).toBeInTheDocument();
  });

  it('muestra la curiosidad de la especie', () => {
    renderDemo();

    expect(screen.getByText('Dato curioso:')).toBeInTheDocument();
    expect(screen.getByText(/aplauso de mono/)).toBeInTheDocument();
  });

  it('avisa del servicio de identificación con su enlace', () => {
    renderDemo();

    expect(screen.getByText(/se basa en una API de reconocimiento de Plantnet/)).toBeInTheDocument();

    const links = screen.getAllByRole('link', { name: 'https://my.plantnet.org' });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => {
      expect(link).toHaveAttribute('href', 'https://my.plantnet.org');
    });
  });

  it('lista las fuentes de información con su número', () => {
    renderDemo();

    expect(screen.getByRole('heading', { name: 'Fuentes de información' })).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Wikipedia (es)')).toBeInTheDocument();
    expect(screen.getByText('Wikimedia Commons')).toBeInTheDocument();
    expect(screen.getByText('Ajuntament de València')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'https://geoportal.valencia.es/server/rest/services/OPENDATA/MedioAmbiente/MapServer/151/query' }),
    ).toBeInTheDocument();
  });

  it('el botón "Ver en el mapa" avisa', () => {
    const onViewOnMap = vi.fn();
    renderDemo({ species: { ...DEMO_SPECIES[0], id: 1 }, onViewOnMap });

    fireEvent.click(screen.getByRole('button', { name: /ver en el mapa/i }));

    expect(onViewOnMap).toHaveBeenCalledTimes(1);
  });

  it('el botón de volver avisa', () => {
    const onBack = vi.fn();
    renderDemo({ onBack });

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('el botón de favoritos alterna entre guardar y quitar', () => {
    const onToggleFavorite = vi.fn();
    renderDemo({ onToggleFavorite });

    const favoriteButton = screen.getByRole('button', { name: 'Guardar en favoritos' });
    expect(favoriteButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(favoriteButton);

    const unfavoriteButton = screen.getByRole('button', { name: 'Quitar de favoritos' });
    expect(unfavoriteButton).toHaveAttribute('aria-pressed', 'true');
    expect(onToggleFavorite).toHaveBeenCalledTimes(1);
  });
});

describe('FichaPlantaPage — especie por props (PA 1250 y PA 692)', () => {
  it('pinta la especie que recibe, no siempre la de ejemplo', () => {
    render(<FichaPlantaPage species={DEMO_SPECIES[1]} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Citrus × aurantium' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Naranjo amargo')).toBeInTheDocument();
  });

  it('muestra la confianza cuando la ficha viene de una identificación', () => {
    render(<FichaPlantaPage species={DEMO_SPECIES[0]} identification={{ score: 0.83 }} />);

    expect(screen.getByText('Confianza: 83%')).toBeInTheDocument();
  });

  it('vuelve al resultado al pulsar el chip de confianza', async () => {
    const onBack = vi.fn();
    render(
      <FichaPlantaPage
        species={DEMO_SPECIES[0]}
        identification={{ score: 0.83 }}
        onBack={onBack}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confianza: 83%' }));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('con una especie genérica usa la foto capturada y avisa de lo que falta', () => {
    render(
      <FichaPlantaPage
        species={{
          commonName: 'Rosal silvestre',
          scientificName: 'Rosa canina',
          family: 'Rosaceae',
          photoUrl: 'data:image/jpeg;base64,abc',
          sources: [
            {
              name: 'Pl@ntNet',
              description: 'Identificación por imagen',
              url: 'https://my.plantnet.org',
              icon: 'search',
            },
          ],
        }}
        identification={{ score: 0.46 }}
      />,
    );

    expect(screen.getByRole('img', { name: /Rosal silvestre/ })).toBeInTheDocument();
    // La confianza es el botón de main (App.test lo usa como tal).
    expect(screen.getByText('Confianza: 46%')).toBeInTheDocument();
    // Sin descripción curada: mensaje genérico SIN mención al inventario (no
    // hay ubicaciones que mostrar), pero con la sección siempre presente.
    expect(screen.getByText('Descripción no disponible')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Descripción' })).toBeInTheDocument();
    expect(screen.queryByText(/inventario municipal/)).not.toBeInTheDocument();
    // Sin floración ni curiosidad: sus avisos también aparecen (RNF5).
    expect(screen.getByText('Floración no disponible')).toBeInTheDocument();
    expect(screen.getByText('Dato curioso no disponible')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fuentes de información' })).toBeInTheDocument();
    expect(screen.getByText('Pl@ntNet')).toBeInTheDocument();
  });

  it('sin foto ni fuentes deja el marcador y avisa en todas las secciones (RNF5)', () => {
    render(<FichaPlantaPage species={{ commonName: 'Rosal', scientificName: 'Rosa sp.' }} />);

    expect(screen.getByText('Sin foto disponible')).toBeInTheDocument();
    expect(screen.getByText('familia no disponible')).toBeInTheDocument();
    expect(screen.getByText('Descripción no disponible')).toBeInTheDocument();
    expect(screen.getByText('Floración no disponible')).toBeInTheDocument();
    expect(screen.getByText('Dato curioso no disponible')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    // Los títulos de las secciones vacías siguen ahí, con su aviso dentro.
    expect(screen.getByRole('heading', { name: 'Descripción' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fuentes de información' })).toBeInTheDocument();
    expect(screen.getByText('Fuentes no disponibles')).toBeInTheDocument();
  });

  it('sin total de catálogo no pinta la navegación (ficha abierta desde el escaneo)', () => {
    render(<FichaPlantaPage species={DEMO_SPECIES[0]} />);

    expect(screen.queryByRole('button', { name: 'Especie anterior' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Especie siguiente' })).not.toBeInTheDocument();
  });
});

describe('FichaPlantaPage: enlace con flora y zonas verdes (NM-08, PA 3013)', () => {
  const conZonas: FichaEspecie = {
    ...especie,
    id: 7,
    greenAreas: [
      { groupSlug: 'jardin-del-turia', id: 2, name: 'Jardín del Turia', plants: 312, hasArticle: true },
      { groupSlug: 'jardin-de-las-hesperides', id: 1, name: 'Jardín de las Hespérides', plants: 1, hasArticle: true },
    ],
  };

  it('lista los parques donde está la especie y abre la zona elegida', () => {
    const onOpenGreenArea = vi.fn();
    renderFicha({ species: conZonas, onOpenGreenArea });
    expect(screen.getByRole('heading', { name: 'Zonas verdes donde encontrarla' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Jardín del Turia.*312 ejemplares/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Zonas verdes donde encontrarla/i }));
    expect(screen.getByRole('button', { name: /Jardín del Turia.*312 ejemplares/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Jardín de las Hespérides.*1 ejemplar$/ }));
    expect(onOpenGreenArea).toHaveBeenCalledWith('jardin-de-las-hesperides');
  });

  it('ofrece el artículo de flora característica', () => {
    const onOpenFloraArticle = vi.fn();
    renderFicha({ species: conZonas, onOpenFloraArticle });
    fireEvent.click(screen.getByRole('button', { name: /Flora característica de València/ }));
    expect(onOpenFloraArticle).toHaveBeenCalledOnce();
  });

  it('no pinta la sección si la especie solo está en la calle o no hay cómo navegar', () => {
    renderFicha({ species: { ...especie, id: 7 }, onOpenGreenArea: vi.fn() });
    expect(screen.queryByRole('heading', { name: 'Zonas verdes donde encontrarla' })).not.toBeInTheDocument();
    cleanup();
    renderFicha({ species: conZonas });
    expect(screen.queryByRole('heading', { name: 'Zonas verdes donde encontrarla' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Flora característica/ })).not.toBeInTheDocument();
  });

  it('una ficha de solo identificación (sin especie de catálogo) no enlaza el artículo', () => {
    renderFicha({ species: especie, onOpenFloraArticle: vi.fn() });
    expect(screen.queryByRole('button', { name: /Flora característica/ })).not.toBeInTheDocument();
  });
});
