# Auditoría de cobertura y rama fix/coverage-auth

Medición realizada el 5 de diciembre de 2026. Esta rama añade pruebas de autenticación; no implementa pruebas para los otros módulos ni modifica el código de producción.

## Resultado de autenticación

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend: todos los archivos de src/auth | 100% | 96,87% | 100% | 100% |
| Backend: paquete auth | 99,62% | 98,61% | 100% | 99,61% |

El objetivo del 90% se comprueba en las cuatro métricas, tanto en el conjunto como en cada archivo/clase de autenticación con código ejecutable. No se excluyen clases del paquete para alcanzar el resultado.

Se ejecutan 29 pruebas de frontend y 99 pruebas del paquete de tests de backend seleccionado (incluye las pruebas de catálogo que ya estaban en ese paquete). Se han añadido 18 casos de frontend y 49 de backend, contando cada invocación parametrizada como un caso. La suite general del frontend también pasa: 128 casos y una instantánea.

### Ejecutar y consultar los informes

Desde frontend:

```powershell
npm run test:auth
```

Desde la raíz, con Java 21 o superior configurado mediante JAVA_HOME y Maven disponible:

```powershell
.\tooling\test-auth.ps1
```

El script admite `-Maven ruta\a\mvn.cmd` y `-Offline` si las dependencias ya están descargadas. También detecta la ubicación de Maven incluida en IntelliJ 2024.1 de este ordenador. El script no inicia Google, no envía correos y no requiere Docker.

- Informe frontend: `frontend/coverage/auth/index.html`.
- Informe backend: `backend/target/site/jacoco/index.html`; consultar el paquete `com.tecnocampus.LS2.protube_back.auth`.

El informe backend contiene todos los paquetes, pero esta ejecución selecciona las pruebas del paquete auth y exige el 90% solo en su código. Los porcentajes de otros paquetes en ese informe no representan una ejecución de sus suites.

Se mantienen los umbrales generales existentes del proyecto. Los nuevos comandos no sustituyen la ejecución completa de integración continua.

### Comportamientos añadidos

- Formularios: acceso persistente/no persistente, espera mientras responde el servidor, retorno a Studio u otra página interna, registro, validaciones y errores por campo, recarga del captcha, recuperación, reenvío, verificación y renovación de contraseña.
- Google: credenciales ausentes, estado OAuth inválido o caducado, token y perfil incompletos, email sin verificar, negativa a enlazar implícitamente cuentas locales, identidad pendiente caducada y validación del registro.
- Sesiones y autorización: cookies seguras y expiración, acceso opcional de invitados, propagación de errores de permisos, datos de cuenta, envío autenticado de recuperación y cierre tras eliminación.
- CSRF: protección de cada prefijo de API, métodos de lectura y preflight, cabeceras válidas, rutas con contexto y parámetros de sesión, negativa a acceder al perfil de otro usuario.
- Servicio y límites: valores ausentes, longitud y bytes de contraseñas, duplicados, proveedores de cuenta, perfiles opcionales, enlaces inválidos y contraseñas de reemplazo incorrectas; caducidad de ventanas y capacidad máxima del limitador.

## Auditoría inicial del frontend completo

La configuración general de Jest no define collectCoverageFrom. Sin ese parámetro, solo mide archivos importados por las pruebas y omite páginas enteras. Esta auditoría contó **todos** los archivos TS/TSX de src, salvo declaraciones y mocks; Jest excluye los propios tests.

Resultado inicial: **40,33% de líneas**, **30,44% de ramas**, **45,91% de funciones** y **39,80% de sentencias**, con 110 tests pasando. Que pasen los tests no implica que la cobertura completa llegue al objetivo.

La tabla siguiente es la medición inicial por carpeta, antes de añadir las pruebas de esta rama. Un agregado superior al 90% no implica que cada archivo individual cumpla.

| Carpeta | Líneas | Ramas | Pendientes para otras ramas |
| --- | ---: | ---: | --- |
| App / arranque / useAllVideos | 0% | 0% | Rutas, sesión, navegación, selección y acciones de vídeos, arranque y estados de API |
| auth | 37,50% | 16,87% | Resuelto en esta rama: consultar resultado de autenticación |
| comments | 6,91% | 0% | Publicar, responder, editar, borrar, likes, validaciones, permisos y errores; modo demo |
| components | 96,87% | 100% | Callback pendiente de TestLinkPro: funciones al 66,66% en ese archivo |
| components/home | 77,55% | 55,55% | Header con/sin sesión, menú, avisos y subir; acciones y cierre de menú de tarjetas; navegación de Sidebar |
| data | 0% | 100% | Carga de categorías/datos compartidos dentro de pruebas de integración de la home |
| home | 100% | 90,90% | useCatalog tiene 83,33% de ramas: probar la respuesta tras desmontar el hook |
| playlists | 97,89% | 95,38% | Ya cumple el 90% en las cuatro métricas de todos sus archivos |
| profile | 42,28% | 33,33% | ProfilePage, edición y validaciones, selección/eliminación de imágenes, demo/API y errores de hooks |
| search | 98,64% | 94,40% | Ya cumple el 90% en las cuatro métricas de todos sus archivos |
| settings | 98,59% | 97,22% | Ya cumple el 90% en las cuatro métricas de todos sus archivos |
| studio | 0% | 0% | Selección, validación, reanudación, cancelación, metadatos, miniaturas, privacidad, programación, reproducción y avisos |
| utils | 57,14% | 100% | Env.ts queda sin cubrir; formatDate ya alcanza 100% |
| videos | 61,03% | 27,27% | VideoPlayer, errores de channelVideosApi y respuestas tardías de useChannelVideos |

Otros huecos concretos en archivos con líneas altas: VideoCarousel tiene 83,33% de funciones; PublicProfilePage tiene 75% de ramas; channelVideosApi tiene 62,50% de ramas y 80% de funciones; useChannelVideos tiene 42,85% de ramas.

Para repetir la medición global sin cambiar su configuración:

```powershell
cd frontend
npx jest --runInBand --coverage --collectCoverageFrom='src/**/*.{ts,tsx}' --collectCoverageFrom='!src/**/*.d.ts' --collectCoverageFrom='!src/**/__mocks__/**' --coverageReporters=text --coverageReporters=json --coverageReporters=json-summary
```

No presentar npm run test:auth como cobertura global del frontend.

## Backend: medición global incompleta por falta de Docker

La ejecución general intentó 178 casos, con **tres errores de infraestructura**: PostgresFeaturesTest, SearchServiceTest y StudioIntegrationTest requieren Testcontainers y no encontraron Docker. No se saltaron ni se modificaron estos tests. Por tanto, no es posible certificar el 90% de todo el backend con esa ejecución.

Se generó el informe de los casos que sí pudieron ejecutarse. Las cifras siguientes son **parciales y anteriores a las nuevas pruebas de autenticación**; en módulos dependientes de contenedores no prueban una carencia real de tests. Primero se debe activar Docker y repetir la suite completa.

| Paquete | Líneas parciales | Ramas parciales | Revisión pendiente |
| --- | ---: | ---: | --- |
| auth | 96,93% | 74,07% | Resuelto en esta rama: cuatro métricas por encima del 90% |
| videos/application/service | 100% | 70,59% | Probar estados/visibilidad y rutas alternativas de consultas del canal |
| comments/application/service | 100% | 75% | Completar combinaciones de validación, permisos y actualización |
| controller | 78,12% | 24,07% | Catálogo y acceso opcional: medir de nuevo con integración disponible |
| search | 48,17% | 52,90% | Ejecutar SearchServiceTest con MongoDB de Testcontainers; revisar filtros, paginación y errores |
| importer | 10,42% | 4,29% | Ejecutar PostgresFeaturesTest; revisar importación, duplicados y datos incompletos |
| studio | 12,02% | 3,33% | Ejecutar StudioIntegrationTest con PostgreSQL y FFmpeg; revisar subidas, acceso, procesado y errores |
| playlists | 36,36% | 6,52% | Revisar servicio/persistencia y acceso público/privado; no basta con tests del controlador |

En esta ejecución parcial, los paquetes de perfil (web, servicios, dominio, validadores, mappers/persistencia, comandos y configuración), videos/adapter/in/web, comments/adapter/in/web, configuration, services y AppStartupRunner quedaron al 100% de sus métricas ejecutables. Las interfaces sin código no aportan cobertura.

El informe parcial original se conserva localmente en backend/target/coverage-audit, antes de ejecutar la suite aislada de auth. No confundir sus resultados con los de autenticación posteriores.

## Alcance del cambio

Solo se añadieron tests del código auth, una configuración Jest específica, su comando de npm y un comprobador PowerShell del paquete Java. Se corrigió la espera de dos eventos asíncronos de los tests existentes de sesión para evitar avisos de act. No se modificaron los demás tests ni las funcionalidades de la aplicación.
