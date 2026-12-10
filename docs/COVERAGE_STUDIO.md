# Cobertura de Studio — fix/coverage-studio

## Actualización: feature/studio-estados

Tras implementar las opciones explícitas Programado y Borrador, la medición actual es:

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend Studio | 100% | 99,23% | 100% | 100% |
| Backend Studio | 99,43% | 99,29% | 100% | 99,80% |

Se mantienen los controles del 90% por archivo/clase y por apartado, sin cambiar los umbrales ni excluir código funcional. `StudioPage.tsx` alcanza el 100% en las cuatro métricas.

- Frontend Studio: **50 casos correctos**. Se adaptan las pruebas existentes al nuevo selector y se añaden tres casos: fecha obligatoria y futura, subir/reabrir/publicar un borrador privado, y convertir un programado en borrador sin conservar la fecha.
- Backend: **38 casos ejecutados correctamente**, más la clase de conversiones reales omitida por no estar configuradas las variables de FFmpeg/FFprobe. Se añaden cuatro casos: validar programaciones nuevas en el pasado sin invalidar fechas históricas, mantener los borradores privados y editables, comprobar con H2 la entrada en el feed en el instante programado y comprobar la publicación posterior de un borrador sin duplicar la fila.
- Regresión general del frontend: **255 casos en 39 suites y una instantánea**, todos correctos. Compilación y lint de los archivos TypeScript modificados: correctos.
- `StudioPublicationDatabaseTest` ejecuta las consultas de actualización y publicación programada con H2. No valida el INSERT con `RETURNING`, las migraciones ni todo el recorrido HTTP sobre PostgreSQL.
- Se conserva y adapta `StudioIntegrationTest` a la validación de fechas futuras, pero no se ha ejecutado: este entorno no tiene Docker disponible. Los comandos de ejecución indicados abajo siguen vigentes.

El resto del documento describe la validación original de `fix/coverage-studio`; sus recuentos y la ejecución de codecs corresponden a aquella validación.

## Validación original

Validación del 5 de diciembre de 2026. Se comprobó la rama antes de modificar archivos. Solo se añadieron tests de Studio, sus comandos/configuración y este informe; no se cambió código de producción ni la configuración de cobertura general.

## Resultados

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend Studio | 100% | 99,17% | 100% | 100% |
| Backend Studio | 99,41% | 99,26% | 100% | 99,79% |

El umbral del 90% se verifica tanto para el conjunto como para cada archivo/clase de Studio con código ejecutable. La medición incluye las páginas, hooks y clientes HTTP del frontend y todas las clases de producción del paquete Java Studio. Solo se excluyen tests y sus fixtures, no código de la aplicación.

## Qué se ha probado

**47 casos de frontend**:

- Validación de formato, tamaño, duración y selección de archivos por botón y arrastre; respuestas tardías al elegir otro archivo.
- Título obligatorio, etiquetas, categoría, idioma, restricción de edad, comentarios, privacidad y fecha local de publicación.
- Guardar un borrador sin publicarlo por accidente; aplicar su visibilidad o programarlo explícitamente.
- SHA-256 de los bytes del archivo, subida por bloques, conciliación con el offset del servidor y no duplicación de partes ya recibidas.
- Reintentos limitados, conexión perdida, errores de permisos y cancelación antes y durante la transferencia.
- Progreso confirmado, selección y tamaño de miniaturas, cancelación fallida y caducidad de sesión.
- Estados de cola/procesamiento/listo/error, avisos por cuenta, limpieza de intervalos y respuestas tras desmontar componentes.
- Reproducción, cambios de calidad y mensajes de privacidad/restricciones.

**37 casos de backend**, sin necesitar PostgreSQL:

- Metadatos válidos, normalización, límites y combinaciones incompatibles de programación/borrador.
- Almacenamiento real en carpetas temporales: bloques, truncamiento de cola no confirmada, checksums, eliminación y re-encode JPEG de imágenes validadas.
- Permisos del propietario, URLs de medios permitidas, privados/no listados, programación, borradores y restricción de edad.
- Controladores HTTP con sesión, errores, cuerpos binarios, caché y peticiones Range.
- Contrato JDBC del publicador: filas nuevas/existentes, estados DRAFT/SCHEDULED/PUBLISHED, etiquetas/categorías normalizadas y detección/caché del esquema.
- Recuperación de trabajos, errores de procesamiento, interrupciones y cancelaciones concurrentes de la cola.
- Frontera con procesos externos: argumentos de FFmpeg/FFprobe, metadatos imposibles, corrupción, binarios ausentes, errores, timeout, limpieza y fallback de miniaturas.
- **Tres conversiones reales**, una por MP4, MOV y WebM, verificando la duración, las alturas 360/720/1080 y tres JPEG de 640×360. Estos casos usan los binarios reales; las pruebas adicionales de errores simulan los procesos externos para no esperar timeouts de quince minutos.

## Ejecutar

Frontend, desde frontend:

```powershell
npm run test:studio
```

Backend, desde la raíz, con Java 21+ configurado en JAVA_HOME y Maven disponible:

```powershell
.\tooling\test-studio.ps1
```

El script acepta `-Offline` si las dependencias ya están descargadas y `-Maven ruta\a\mvn.cmd`. En este ordenador también detecta Maven de IntelliJ IDEA 2024.1.

Para incluir las tres conversiones reales, define las rutas de los binarios:

```powershell
$env:PROTUBE_STUDIO_FFMPEG = 'C:\ffmpeg\bin\ffmpeg.exe'
$env:PROTUBE_STUDIO_FFPROBE = 'C:\ffmpeg\bin\ffprobe.exe'
.\tooling\test-studio.ps1
```

Sin esas variables, los tres smoke tests de codecs se marcan como omitidos; el resto de la suite y sus controles de cobertura siguen activos. En esta validación se definieron ambas variables: **37 casos ejecutados, 0 omitidos**.

Para ejecutar además la prueba PostgreSQL existente, necesitas Docker operativo:

```powershell
.\tooling\test-studio.ps1 -Integration
```

## Alcance y límites

- **No se ha podido ejecutar StudioIntegrationTest contra PostgreSQL**, porque este entorno no tiene Docker disponible. El archivo original permanece intacto y sigue formando parte de la suite Maven general y de la ejecución con -Integration.
- Los tests de StudioPublisher verifican el contrato JDBC con un doble de JdbcTemplate: no certifican la ejecución del SQL PostgreSQL ni sus migraciones. Esa certificación corresponde a StudioIntegrationTest.
- Este resultado del 90% corresponde únicamente a Studio, no a la cobertura global del proyecto.
- Informes: `frontend/coverage/studio/index.html` y `backend/target/site/jacoco/index.html`. En el informe Java, consulta el paquete studio: la ejecución focalizada no mide las suites de otros paquetes.
- Se conservan los umbrales generales originales; los nuevos comandos añaden controles focalizados del 90%.
