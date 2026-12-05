# Cobertura de comentarios

Validado en `fix/coverage-comments`. Los cambios se limitan a pruebas, su configuración y esta documentación; no se modifica código funcional.

## Resultado

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend: `src/comments` | 100% | 100% | 100% | 100% |
| Backend: paquetes `comments` | 100% | 100% | 100% | 100% |

Se exige un mínimo del 90% tanto al conjunto del apartado como a cada archivo/clase en todas las métricas aplicables. Una clase sin decisiones no tiene contador de ramas. No se excluyen archivos funcionales de comentarios para mejorar las cifras ni se rebajan los umbrales generales del proyecto.

## Pruebas

- Frontend: 35 casos, incluidos 33 nuevos. Cubren peticiones HTTP, carga y recarga, publicación, respuestas, edición, borrado, likes, modo demo, errores, estados de espera, permisos de la interfaz, redirección al login, orden de comentarios, avatares y fechas.
- Backend: 29 casos, incluidos 12 nuevos. Cubren controladores, DTO, permisos, validaciones, errores de persistencia, límites de contenido, avatares y operaciones reales contra H2. Se conservan las pruebas existentes.
- Validación adicional: compilación del frontend, lint de los archivos de pruebas modificados y regresión completa del frontend: 143 casos en 27 suites y una instantánea, todos correctos. No se ha ejecutado la suite global del backend.
- Las pruebas de interfaz simulan el hook y las del hook simulan las peticiones; no son pruebas de navegador ni validan una conexión completa entre frontend y backend.
- Las pruebas de integración de comentarios utilizan H2 y no necesitan Docker. Este resultado no representa la cobertura global del proyecto ni certifica compatibilidad con PostgreSQL.

## Ejecutar

Desde `frontend`:

```powershell
npm run test:comments
```

Informe: `frontend/coverage/comments/index.html`.

Desde la raíz, con Java 21 o superior y Maven disponible:

```powershell
.\tooling\test-comments.ps1
```

Si Maven no está en el PATH, se puede indicar `-Maven 'ruta\a\mvn.cmd'`. El script también detecta la instalación local de IntelliJ IDEA 2024.1. La opción `-Offline` permite usar dependencias ya descargadas. El script regenera el informe sin acumular cobertura de ejecuciones anteriores y falla si las pruebas o los umbrales del apartado no pasan.

Informe: `backend/target/site/jacoco/index.html`, paquetes `comments`. Los demás paquetes del informe no se evalúan en esta ejecución específica.

Comprobaciones adicionales del frontend:

```powershell
npm run build
npx jest --runInBand --coverage=false
```
