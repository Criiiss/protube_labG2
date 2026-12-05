# Suscripciones y eliminación de vídeos

Implementado en `feature/delete_videos`.

## Eliminar un vídeo subido

En **Studio → Mis vídeos**, pulsa **Eliminar vídeo** y confirma la eliminación definitiva. Se comprueba la sesión y la propiedad en el servidor, no solo en la interfaz. Mientras un vídeo se está procesando, la eliminación permanece desactivada; el servidor también rechaza ese caso para evitar borrar archivos mientras el conversor los está escribiendo.

La operación elimina el registro de Studio y su publicación en `videos`. Las relaciones de comentarios, etiquetas, categorías y listas se eliminan mediante las claves foráneas existentes. Tras confirmar la transacción se limpian los archivos de Studio y se solicita reconstruir el índice de búsqueda. El vídeo deja de estar disponible mediante sus antiguos enlaces.

Los archivos se borran después del commit para no perderlos si falla la base de datos. Si el sistema de archivos impide la limpieza, se registra el error y los archivos restantes quedan inaccesibles desde la aplicación; deben limpiarse operativamente. Si Mongo no está disponible, el siguiente reindexado periódico vuelve a intentarlo.

Endpoint: `DELETE /api/studio/videos/{id}/permanent`. Se conserva el DELETE anterior sin `/permanent` para cancelar subidas, con sus reglas originales.

## Suscripciones reales

El canal propio y el público muestran el contador del servidor. El botón permite suscribirse y cancelar la suscripción; no aparece en el propio canal y los visitantes sin sesión se redirigen al login. El menú de las tarjetas de vídeo, la barra lateral y la página de suscripciones utilizan la misma información.

La migración **V8** crea `channel_subscriptions`. Las suscripciones se asocian a los identificadores de usuario: cambiar el nombre del canal no pierde sus suscriptores. Las restricciones impiden duplicados y suscripciones a uno mismo; las claves foráneas limpian las relaciones al eliminar una cuenta. El servicio serializa los cambios de cada canal mediante un bloqueo y calcula el contador desde las suscripciones guardadas. Repetir un PUT o DELETE no duplica ni resta de más.

Los cambios propios se reflejan al responder el servidor. El contador también se actualiza al volver a enfocar la ventana y cada 30 segundos, para recoger cambios de otros usuarios. No se muestra un cero ficticio si no se ha podido cargar el contador.

Se importan una sola vez las antiguas suscripciones de `protube-library-{userId}` de este navegador. La importación identifica cada canal ya transferido para no volver a suscribirlo después de cancelarlo, omite canales eliminados y el canal propio, reintenta fallos temporales y se detiene si cambia la cuenta. Las suscripciones antiguas de otro navegador solo se pueden importar al abrir allí esa cuenta; antes de esta funcionalidad no existían en el servidor.

API:

- `GET /api/subscriptions`: canales seguidos por la cuenta autenticada.
- `GET /api/subscriptions/channels/{username}`: contador y estado de suscripción del visitante.
- `PUT /api/subscriptions/channels/{username}`: suscribirse, con sesión.
- `DELETE /api/subscriptions/channels/{username}`: cancelar, con sesión.

## Cobertura y pruebas

| Apartado | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Suscripciones frontend y VideoCard | 100% | 100% | 100% | 100% |
| Suscripciones backend | 100% | 100% | 100% | 100% |
| Studio frontend | 100% | 99,28% | 100% | 100% |
| Studio backend | 99,46% | 99,31% | 100% | 99,80% |
| Perfil frontend | 100% | 100% | 100% | 100% |

Se mantiene el mínimo del 90% por archivo/clase en los comandos específicos, sin excluir código funcional ni rebajar umbrales generales.

- 28 casos de suscripciones frontend y VideoCard: contador, alta/baja, errores, sesión, importación de datos antiguos, actualización periódica y separación entre cuentas.
- 55 casos de Studio frontend y 82 de perfil, todos correctos.
- Backend: 52 casos ejecutados correctamente; la clase de conversiones reales queda omitida por no estar configuradas las rutas de FFmpeg/FFprobe. La integración PostgreSQL de Studio no se ejecuta por defecto y requiere Docker.
- Las pruebas de suscripciones usan repositorios JPA reales con H2. Se comprueban persistencia, duplicados, cuentas eliminadas, cambio de nombre y la migración V8. La eliminación tiene pruebas de permisos, errores, limpieza después del commit, SQL real y relaciones en cascada.
- Regresión completa del frontend: 348 casos en 47 suites y una instantánea, todos correctos. Compilación y lint de los archivos TypeScript comprobados: correctos.

Desde `frontend`:

```powershell
npm run test:subscriptions
npm run test:studio
npm run test:profile
npm run build
```

Desde la raíz, con Java 21+ y Maven:

```powershell
.\tooling\test-delete-videos.ps1
```

El script admite `-Offline`, `-Maven 'ruta\a\mvn.cmd'` y `-Integration` para añadir la integración PostgreSQL existente. Regenera la medición sin acumular cobertura de ejecuciones anteriores y verifica el 90% de Studio y suscripciones por paquete y clase. No se ha ejecutado la suite global del backend ni una prueba de navegador con toda la aplicación desplegada.

Con Docker, reconstruye la aplicación para aplicar la migración y el frontend nuevos:

```powershell
docker compose up -d --build app
```
