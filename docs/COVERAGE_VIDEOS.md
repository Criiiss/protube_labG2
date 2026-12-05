# Cobertura de vídeos

Validado en `fix/coverage-videos`. Solo se modifican pruebas, configuración de pruebas y documentación.

## Resultado y alcance

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend: `src/videos` | 100% | 100% | 100% | 100% |
| Backend: vídeos del canal y listado básico | 100% | 100% | 100% | 100% |

El frontend incluye `VideoPlayer`, `ChannelVideoGrid`, `useChannelVideos` y `channelVideosApi`. El backend incluye todas las clases de los paquetes `videos`, además de `services/VideoService` y `controller/VideosController`. La subida y el procesamiento de Studio, la importación, la Home y sus componentes compartidos quedan fuera de este apartado.

Los comandos específicos exigen al menos el 90% en cada métrica tanto al conjunto del apartado como a cada archivo o clase. Una clase sin decisiones no tiene contador de ramas. No se excluyen archivos funcionales del apartado ni se rebajan los umbrales generales del proyecto. El informe del backend se regenera sin acumular ejecuciones anteriores.

## Pruebas y validación

- Frontend: 46 casos, de los cuales 35 son nuevos. Comprueban reproducción y errores multimedia, rutas de medios y Studio, metadatos, avatares, comentarios asociados al vídeo, navegación desde el canal, estados vacíos, pestañas del propietario, modo demo, errores HTTP y de conexión, y descarte de respuestas de peticiones anteriores.
- Backend: 18 casos, de los cuales 10 son nuevos. Se amplían las pruebas de formatos de rutas y valores de reserva; se añaden tres pruebas con H2 que ejecutan la consulta pública real, verifican el orden y comprueban que se ocultan vídeos de otros propietarios, privados, no listados y no publicados.
- Compilación y lint de los archivos TypeScript de pruebas modificados: correctos.
- Regresión completa del frontend: 145 casos en 27 suites y una instantánea, todos correctos.
- No se ha ejecutado la suite global del backend. Las pruebas nuevas de integración usan H2 y no necesitan Docker; no certifican compatibilidad con PostgreSQL.

Las pruebas del hook simulan las peticiones y las del reproductor simulan `CommentsSection`; no son pruebas de navegador ni validan la reproducción real de archivos multimedia. Se conservan las pruebas anteriores, incluido `videoApi.test.ts`, que simula la propia API y por sí solo no demuestra su funcionamiento. La API real se cubre en `channelVideosApi.test.ts`.

## Incidencia funcional previa detectada

`ChannelVideoService.getOwnerVideosByStatus` no selecciona `display_name`, `avatar_url` ni `description`, pero el método compartido `mapVideo` intenta leer esas columnas. Las pruebas existentes de esa consulta utilizan un `ResultSet` simulado y no detectan la discrepancia. Las pruebas nuevas con SQL real se limitan al listado público; el listado del propietario sigue pendiente de una corrección y una prueba de integración específicas.

No se cambia ese comportamiento en esta rama de cobertura. Tener el 100% de cobertura no implica que todos los escenarios funcionales estén validados.

## Ejecutar

Desde `frontend`:

```powershell
npm run test:videos
```

Informe: `frontend/coverage/videos/index.html`.

Desde la raíz, con Java 21 o superior y Maven disponible:

```powershell
.\tooling\test-videos.ps1
```

Se puede indicar Maven mediante `-Maven 'ruta\a\mvn.cmd'`. El script también detecta la instalación local de IntelliJ IDEA 2024.1. La opción `-Offline` permite usar dependencias ya descargadas.

Informe: `backend/target/site/jacoco/index.html`. Solo se evalúan las clases del alcance indicado, aunque el informe muestre otros paquetes sin cobertura en esta ejecución específica.

Comprobaciones adicionales desde `frontend`:

```powershell
npm run build
npx jest --runInBand --coverage=false
```
