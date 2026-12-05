# Cobertura de perfil

Validado en `fix/coverage-profile`. Los cambios se limitan a pruebas, su configuración y documentación; no se modifica código funcional ni se excluyen archivos funcionales del apartado para mejorar los porcentajes.

## Resultado

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend: `src/profile` | 100% | 100% | 100% | 100% |
| Backend: paquetes `profile` | 100% | 100% | 100% | 100% |

Se exige un mínimo del 90% en todas las métricas aplicables, tanto al conjunto del apartado como a cada archivo o clase. Los tipos e interfaces sin código ejecutable no tienen contadores; las clases sin decisiones no tienen contador de ramas. Se mantienen los umbrales generales del proyecto.

## Qué se comprueba

- Frontend: 81 casos de perfil, incluidos 60 nuevos. Cubren carga y actualización, perfil público y propio, pestañas de vídeos y analíticas, errores y respuestas antiguas al cambiar de perfil, edición y validaciones, cambios de nombre, eliminación de imágenes, peticiones HTTP existentes y persistencia del modo demo.
- Las pruebas de imágenes verifican PNG, JPEG y WebP, cancelación, el límite de 5 MB, errores de lectura, previsualización y eliminación. Las del formulario comprueban normalización, límites, errores al guardar y controles desactivados durante el guardado.
- Backend: 88 casos, incluidos 9 nuevos. Se conservan las pruebas existentes de dominio, validadores, servicio de aplicación, repositorios, mapeadores y errores. Se añaden pruebas de actualización del controlador, configuración, fechas de creación y modificación de entidades, y cambios independientes de nombre y contraseña.
- Regresión completa del frontend: 170 casos en 31 suites y una instantánea, todos correctos. Compilación y lint de los archivos TypeScript nuevos: correctos.

Las pruebas nuevas del backend son unitarias: las fechas se comprueban invocando los callbacks de JPA, sin arrancar una base de datos. El controlador se invoca directamente con casos de uso simulados y el mapeador real. Estas pruebas no validan filtros de autenticación ni una conexión HTTP completa entre frontend y backend. No se ha ejecutado la suite global del backend y el resultado no representa la cobertura global del proyecto.

## Ejecutar

Desde `frontend`:

```powershell
npm run test:profile
```

Informe: `frontend/coverage/profile/index.html`.

Desde la raíz, con Java 21 o superior y Maven disponible:

```powershell
.\tooling\test-profile.ps1
```

Se puede indicar Maven con `-Maven 'ruta\a\mvn.cmd'`. El script también detecta la instalación local de IntelliJ IDEA 2024.1. La opción `-Offline` permite usar dependencias ya descargadas. Incluye todos los subpaquetes de pruebas de perfil, regenera el informe sin acumular cobertura de ejecuciones anteriores y falla si las pruebas o el mínimo del 90% no pasan.

Informe: `backend/target/site/jacoco/index.html`, paquetes `profile`. Los demás paquetes del informe no se evalúan en esta ejecución específica.

Comprobaciones adicionales desde `frontend`:

```powershell
npm run build
npx jest --runInBand --coverage=false
```
