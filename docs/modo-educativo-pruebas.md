# Modo Educativo (NM-31) — Credenciales y datos de prueba

Credenciales y datos sembrados automáticamente al arrancar el backend local con `npm run dev:snapshot` o `npm run dev:local` (definidos en `src/db/seedDemoClass.ts` del backend). Son **solo para desarrollo y pruebas locales** en PGlite (nunca contra producción).

## Cuenta docente institucional (PA 4254)

| Campo | Valor |
| --- | --- |
| Ruta de acceso | `/login/academico` |
| Nombre | Profesora Ana |
| Correo electrónico | `profesor.test@edu.gva.es` |
| Contraseña | `Docente2026!` |
| Dominios institucionales admitidos | `@edu.gva.es`, `*.edu.es`, `*.edu`, `@gva.es`, `@upv.es`, `@uv.es`, `@ua.es`, `@uji.es`, `@umh.es` |

### Casos negativos y redirección (PA 4254)
- **Correo personal en acceso docente (`/login/academico`)**: usar `profesor@gmail.com` (con cualquier contraseña) devuelve el aviso *«Solo se permiten cuentas institucionales @edu.gva.es o equivalentes.»*.
- **Correo docente en acceso de alumnos (`/alumno`)**: introducir `profesor.test@edu.gva.es` muestra el aviso de cuenta institucional y ofrece acceso directo al login del profesorado con el correo prellenado.

## Sesión de clase y alumnado (PA 4255 – PA 4257)

- **Grupo escolar**: `4ºB - IES Lluís Vives`
- **Código de clase**: `VLC2026`
- **Ruta de acceso de alumnos**: `/alumno` (código de clase + correo, sin contraseña)

| Alumno/a | Correo | Estado inicial en la demo |
| --- | --- | --- |
| Lucía García Pérez | `lucia@alumnos.es` | Sin entregas (lista para probar ruta y test en vivo) |
| Marc Ferrer Soler | `marc.ferrer@alumnos.es` | Ruta completada · Test entregado (`4/4` · `10/10`) |
| Sofía Navarro Vidal | `sofia.navarro@alumnos.es` | Ruta completada · Test entregado (`3/4` · `7,5/10`) |
| Pau Martínez Grau | `pau.martinez@alumnos.es` | Ruta en curso (`4/6`) · Test entregado (`2/4` · `5/10`) |
| Clara Romero Camps | `clara.romero@alumnos.es` | Ruta en curso (`3/6`) · Test pendiente |

## Rutas botánicas educativas precargadas (PA 4255)

1. **Jardín de las Hespérides** — `2,1 km · 6 paradas` (asignada inicialmente a `4ºB - IES Lluís Vives`).
2. **Ruta botánica Jardín del Turia** — `3,2 km · 8 paradas` (disponible en el catálogo para seleccionar desde «+ Nueva Ruta Educativa»).

## Cómo levantar el entorno local

```bash
# 1. Backend (puerto 3000, snapshot local con seed educativa)
npm run dev:snapshot

# 2. Frontend (puerto 5173)
npm run dev
```
