import { normalizarNombreCientifico } from '../utils/speciesName';

// Foto propia de cada especie (PA 2941): la captura que el usuario guarda al
// identificar una planta sustituye a la imagen del catálogo cuando se vuelve a
// abrir su ficha (desde el resultado, el mapa o la ruta /ficha).
//
// Vive en localStorage porque el backend todavía no acepta fotos de usuario:
// la foto se guarda en este dispositivo, no se publica. Este módulo es el
// único escritor de la clave `naturemaps.speciesPhotos`.

export const SPECIES_PHOTO_STORAGE_KEY = 'naturemaps.speciesPhotos';

/** Máximo de fotos que se conserva para cada especie en este dispositivo. */
export const MAX_SPECIES_PHOTOS = 6;

export interface SpeciesPhoto {
  /** Data URL de la captura. */
  photoUrl: string;
  /** ISO de cuando se guardó; decide qué foto se descarta al podar. */
  savedAt: string;
}

type Registro = Record<string, SpeciesPhoto | SpeciesPhoto[]>;

/**
 * Clave estable entre catálogo, mapa y Pl@ntNet: el nombre científico
 * normalizado. Los ids del backend cambian entre entornos y el inventario no
 * siempre informa la especie, así que no sirven como clave.
 */
export function speciesPhotoKey(species: { scientificName: string }): string {
  return normalizarNombreCientifico(species.scientificName);
}

function leer(): Registro {
  try {
    const stored = window.localStorage.getItem(SPECIES_PHOTO_STORAGE_KEY);
    if (stored === null) return {};
    const parsed: unknown = JSON.parse(stored);
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as Registro;
  } catch {
    // Sin localStorage (modo privado) o con datos corruptos: no hay fotos.
    return {};
  }
}

function escribir(registro: Registro): boolean {
  try {
    window.localStorage.setItem(SPECIES_PHOTO_STORAGE_KEY, JSON.stringify(registro));
    return true;
  } catch {
    // Cuota llena o almacenamiento bloqueado: la foto no se puede persistir.
    return false;
  }
}

/** Convierte tanto el formato anterior de una foto como el formato de galería. */
function fotosDe(valor: SpeciesPhoto | SpeciesPhoto[] | undefined): SpeciesPhoto[] {
  const validas = (fotos: SpeciesPhoto[]) => fotos.filter((foto) =>
    typeof foto?.photoUrl === 'string' && foto.photoUrl.length > 0 && typeof foto.savedAt === 'string',
  );
  if (Array.isArray(valor)) return validas(valor);
  return valor && typeof valor.photoUrl === 'string' ? validas([valor]) : [];
}

/** Foto propia guardada para la especie, o `null` si no hay ninguna. */
export function getSpeciesPhoto(species: { scientificName: string }): string | null {
  return getSpeciesPhotos(species)[0]?.photoUrl ?? null;
}

/** Fotos propias de la especie, de más reciente a más antigua. */
export function getSpeciesPhotos(species: { scientificName: string }): SpeciesPhoto[] {
  const clave = speciesPhotoKey(species);
  if (clave === '') return [];
  return fotosDe(leer()[clave]).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/**
 * Guarda la foto de la especie. Devuelve `false` cuando el dispositivo no
 * puede conservarla (sin localStorage o sin cuota) para que quien llama pueda
 * seguir enseñando la foto en la ficha abierta sin prometer persistencia.
 */
export function saveSpeciesPhoto(
  species: { scientificName: string },
  photoUrl: string,
): boolean {
  const clave = speciesPhotoKey(species);
  if (clave === '' || photoUrl === '') return false;

  const registro = leer();
  const fotos = fotosDe(registro[clave]).filter((foto) => foto.photoUrl !== photoUrl);
  fotos.unshift({ photoUrl, savedAt: new Date().toISOString() });
  registro[clave] = fotos.slice(0, MAX_SPECIES_PHOTOS);
  return escribir(registro);
}

/** Restaura la galería previa si el usuario cancela la ficha provisional. */
export function restoreSpeciesPhotos(
  species: { scientificName: string },
  photos: SpeciesPhoto[],
): boolean {
  const clave = speciesPhotoKey(species);
  if (clave === '') return false;

  const registro = leer();
  if (photos.length === 0) delete registro[clave];
  else registro[clave] = photos.slice(0, MAX_SPECIES_PHOTOS);
  return escribir(registro);
}

/** Borra una foto propia sin modificar el resto de la galería. */
export function deleteSpeciesPhoto(
  species: { scientificName: string },
  photoUrl: string,
): boolean {
  const clave = speciesPhotoKey(species);
  if (clave === '' || photoUrl === '') return false;

  const registro = leer();
  const anteriores = fotosDe(registro[clave]);
  const restantes = anteriores.filter((photo) => photo.photoUrl !== photoUrl);
  if (restantes.length === anteriores.length) return false;
  if (restantes.length === 0) delete registro[clave];
  else registro[clave] = restantes;
  return escribir(registro);
}
