# Registro de gimnasio

PWA personal para anotar series, kg y repeticiones. HTML, CSS y JS vanilla, sin build ni backend; los datos viven solo en el teléfono (IndexedDB) y funciona sin conexión.

## Probar en el PC

```
python -m http.server 8000
```

Abre http://localhost:8000 (el service worker funciona en localhost).

## Tests

```
node --test
```

## Publicar gratis en GitHub Pages

1. Crea un repositorio y sube los archivos.
2. Settings → Pages → Deploy from a branch → `main` / `(root)`.
3. La app queda en `https://USUARIO.github.io/REPO/` (todas las rutas son relativas, por eso funciona en la subruta).

**Advertencia:** el repo de GitHub Pages es público. No subas el Excel personal (el `.gitignore` ya lo excluye).

## Instalar en el Galaxy S26

Abre la URL en Chrome → menú ⋮ → "Agregar a pantalla de inicio" / "Instalar app".

## Actualizar la app

Sube la versión de `CACHE` en `sw.js` (por ejemplo `gym-v2`) cada vez que cambies cualquier archivo; si no, el teléfono seguirá usando la caché anterior.

## Datos

Los datos existen solo en el teléfono: si lo pierdes o borras los datos del navegador, se pierden. Exporta un respaldo JSON seguido desde Rutina → Datos.
