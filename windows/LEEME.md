# .workout designer para Windows

Carcasa **Electron** que carga la MISMA página que la app de Mac (`Resources/index.html`) e imita su puente
(`webkit.messageHandlers.native`). La página no se modifica: al cargarla, `patch.js` le aplica los retoques de Windows.

## Diferencias con el Mac
- **Sin AirDrop**: el botón y el menú pasan a «Enviar al iPhone…», que explica cómo llevar el `.workout` al iPhone
  (iCloud Drive, correo/mensajería, Google Drive/OneDrive/Dropbox) y permite guardarlo (o directamente en iCloud Drive si está instalado iCloud para Windows).
- Menú de Windows: Archivo · Edición (con Preferencias) · Planes · Ayuda (Compatibilidad, Buscar actualizaciones, Acerca de). Atajos con Ctrl.
- Igual que en el Mac: ventanas propias (visor, pasos de tramo, registrar tramo, gráficas), sincronización con carpeta,
  copia de seguridad, tema, actualización de la página desde los Releases de GitHub.
- Doble clic en un archivo `.workout` lo abre en la app (si se instaló con el instalador).

## Archivos
- `main.js` (ventanas, menú, archivos, sincronización, actualizaciones) · `preload.js` (puente) · `patch.js` (retoques y textos en 12 idiomas).
- `BRIDGE = "1.9.3"` en `main.js`: nivel del puente. Si la página pide un `min-shell` mayor, la app manda a descargar el instalador nuevo.
- Se compila en GitHub Actions (`.github/workflows/windows.yml`): instalador y versión portable.

## Probado / no probado
- Probado en Linux con Electron (mismo código): arranque, retoques de AirDrop, importar GPX, ventana del visor con ajuste de alto, datos persistentes.
- **No probado en Windows real**, ni el instalador, ni iCloud para Windows, ni abrir el `.workout` en el iPhone desde Archivos.
