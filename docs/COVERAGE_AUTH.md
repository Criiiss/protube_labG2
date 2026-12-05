# Cobertura de autenticación y Turnstile

Validado en `feature/captcha`. El registro sustituye la suma matemática por Cloudflare Turnstile, conserva los límites de intentos y verifica el token en el servidor antes de crear la cuenta.

| Ámbito | Líneas | Ramas | Funciones / métodos | Sentencias / instrucciones |
| --- | ---: | ---: | ---: | ---: |
| Frontend autenticación | 100% | 96,27% | 100% | 99,44% |
| Backend autenticación | 99,64% | 98,36% | 100% | 99,63% |

Los comandos específicos exigen al menos el 90% en todas las métricas por archivo/clase y por apartado. Se incluye el componente `Turnstile.tsx` y el verificador `TurnstileVerifier`; no se excluye código funcional ni se rebajan los umbrales generales.

## Validación

- 37 casos de frontend de autenticación: registro, login, recuperación, Google, configuración, widget, carga del script, errores, expiración, reintentos, limpieza y restablecimiento tras enviar el formulario.
- 110 casos del backend de autenticación, todos correctos. El verificador tiene 16 casos que comprueban tokens ausentes, tamaño, rechazo, caducidad/reutilización indicada por el proveedor, dominio/acción incorrectos, configuración ausente, claves de prueba, JSON inválido, caída del proveedor e interrupciones.
- La integración de autenticación utiliza H2 y un verificador simulado para no depender de Internet. Los tests del verificador simulan `HttpClient`; no sustituyen una prueba de extremo a extremo con claves reales de Cloudflare.
- Regresión completa del frontend: 278 casos en 41 suites y una instantánea, todos correctos. Compilación y lint de los archivos TypeScript modificados: correctos.
- Se recuperan las pruebas y comandos de `fix/coverage-auth` que todavía no estaban presentes en esta rama, y se adaptan los casos antiguos de CAPTCHA. Se conservan las pruebas de los demás flujos de autenticación.
- El helper de Playwright espera un token generado por el widget usando claves oficiales de prueba en su entorno. No se ha ejecutado Playwright: este equipo no dispone de sus dependencias ni de un entorno completo de correo y aplicación para esa suite. Tampoco se ha ejecutado la suite global del backend.

## Ejecutar

Desde `frontend`:

```powershell
npm run test:auth
npm run build
npx jest --runInBand --coverage=false
```

Desde la raíz, con Java 21+ y Maven:

```powershell
.\tooling\test-auth.ps1
```

El script admite `-Offline` para dependencias descargadas y `-Maven 'ruta\a\mvn.cmd'`; también detecta Maven de IntelliJ IDEA 2024.1. Regenera la medición sin acumular ejecuciones anteriores.

Informes: `frontend/coverage/auth/index.html` y `backend/target/site/jacoco/index.html`, paquete `auth`. Los resultados corresponden a autenticación, no a la cobertura global del proyecto.

Consulta [la configuración de Turnstile](AUTHENTICATION_AND_HOME.md#turnstile) para preparar las claves de cada entorno. No se han creado credenciales reales ni se ha registrado un widget en una cuenta de Cloudflare.
