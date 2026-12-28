# .workout designer para Mac

App de Mac mínima (Swift + WebKit) que incrusta la página `Resources/index.html`.
Incluye AirDrop nativo, selector de archivos, guardado con el panel del sistema, ventanas nativas (visor, tramos, rutas) y menús (Archivo · Edición · Planes · Equipamiento).

## Compilar con GitHub
1. Sube todo el contenido de esta carpeta a un repositorio de GitHub.
   Si la carpeta oculta `.github` no se sube, crea el flujo desde Actions → «set up a workflow yourself»
   y pega el contenido de `.github/workflows/build.yml`.
2. Actions → **Build DMG** (se ejecuta con cada subida; también con **Run workflow**).
3. Al terminar, baja de **Artifacts**:
   - `WorkoutDesigner-apple-silicon` — Macs M1/M2/M3/M4…
   - `WorkoutDesigner-intel` — Macs con procesador Intel

## Actualizaciones automáticas
La app comprueba al abrirse (y en **.workout designer → Buscar actualizaciones…**) el último *Release* del repositorio. El repositorio configurado en `Sources/WorkoutDesigner/main.swift` es `beltxo84/.workout` (tiene que ser **público**).

Para publicar una versión nueva:
1. En `Resources/index.html` sube `app-version` (p. ej. `1.1`). Si has cambiado también `main.swift`, sube `CFBundleShortVersionString` de `Info.plist` y, si quieres obligar a reinstalar las apps antiguas, `min-shell` al mismo valor (no hace falta que sea igual a `app-version`).
2. Sube los cambios a GitHub.
3. En GitHub: **Releases → Draft a new release**, crea la etiqueta `v1.1` (la misma que `app-version`, con la «v») y pulsa **Publish**.
4. En unos minutos Actions adjunta los dos DMG y `index.html`. Desde ese momento las apps instaladas avisan.
   (Forma habitual en este proyecto: se compilan los DMG en el Mac con «Compilar Workout Designer», se suben a mano a la release los dos DMG y el `index.html` y se publica. Al publicarla, `.github/workflows/limpiar.yml` cancela sola la compilación de la etiqueta y borra los artefactos, cachés y ejecuciones antiguas de Actions; también se puede lanzar a mano en Actions → «Limpiar Actions» → «Run workflow».)

Si solo cambió la página, la app se actualiza sola al pulsar **Actualizar**. Si cambió la app, se abre la descarga del DMG y hay que arrastrarlo a Aplicaciones.

## Actualizar una versión ya publicada
- La página es **un solo archivo**: `Resources/index.html`.
- Si cambia también el código de la app (menús, AirDrop, abrir enlaces…), sustituye `Sources/WorkoutDesigner/main.swift`.

## Primera apertura
La app no está firmada con un certificado de pago, así que macOS la bloqueará la primera vez:
Ajustes del Sistema → Privacidad y seguridad → **Abrir igualmente**.
Si dice que está «dañada»: `xattr -cr "/Applications/.workout designer.app"`

## Sincronizar con la nube (Google Drive, iCloud Drive, Dropbox…)
**Preferencias → Sincronización** y elige una carpeta que ya esté sincronizada por el servicio de nube. Haz lo mismo en cada Mac, con la misma carpeta.
Cada equipo escribe su propio archivo en la carpeta y fusiona los de los demás (gana la modificación más reciente; los borrados también se propagan).
Para dejar de sincronizar: **Preferencias → Sincronización**. Si un equipo no recibe los cambios, mira primero el servicio de nube (espacio lleno, sincronización en pausa o carpeta duplicada): la app solo lee lo que hay en la carpeta local. macOS puede pedirte permiso para acceder a la carpeta de la nube la primera vez.

## Datos
Los entrenamientos diseñados y completados se guardan en el propio equipo.
**Archivo → Hacer copia de seguridad** los guarda en un archivo y **Cargar copia de seguridad** los recupera (se fusionan con los que ya haya).
