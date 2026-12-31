# PowerGym para Windows · Distribución

## Instalar o actualizar

1. Cierra el turno de caja y crea una copia desde Configuración. En una red, haz también una copia independiente de PostgreSQL. Programa el cambio de versión de central y clientes en la misma ventana de mantenimiento.
2. Cierra PowerGym y detén el proceso de la central, si se ejecuta en este equipo. Ejecuta [PowerGym-Setup.exe](updates/PowerGym-Setup.exe) con tu perfil de Windows. El instalador NSIS está en español y usa el ámbito del usuario actual. Si falta WebView2 puede requerir internet. La versión anterior a 0.2.0 necesita esta primera instalación manual.
3. Abre PowerGym desde Inicio. El identificador de aplicación se mantiene. La base y los respaldos locales siguen en `%LOCALAPPDATA%\com.powergym.desktop`. Comprueba cuentas, caja y miembros. Deja de utilizar copias antiguas de PowerGym.exe.
4. Para desinstalar utiliza Aplicaciones instaladas de Windows. Guarda antes las copias y conserva los datos de aplicación si vas a volver a instalar.

El instalador y el ejecutable aún carecen de certificado Authenticode. Windows puede mostrar un aviso de editor desconocido. La firma de actualizaciones se comprueba dentro de PowerGym. La primera instalación requiere obtener el paquete desde un origen de confianza y comprobar su huella.

## Licencia por instalación

La barra superior y Configuración permiten abrir **Licencia y actualizaciones**. La prueba dura 30 días naturales, incluido el primer día. Funciona sin internet. La instalación genera un identificador aleatorio, protegido junto con las fechas mediante DPAPI bajo el perfil de Windows. Comparte únicamente ese identificador con el emisor.

Pega el contenido del archivo .pglic en **Activar licencia**. La aplicación verifica la firma Ed25519, el producto, la instalación y las fechas. Una licencia temporal incluye su fecha final. Se admite renovación y conversión a permanente. Si cambia el perfil de Windows o se pierde su identidad protegida, solicita una nueva emisión. Una copia de la base del gimnasio no transfiere la licencia.

Al vencer se puede entrar para consultar datos, exportar historiales, realizar respaldos locales y cerrar caja. Los registros de operaciones nuevas requieren activación. Es una licencia del cliente de escritorio. Cada equipo y perfil obtiene su propia activación. La central no factura puestos, no cuenta usuarios concurrentes y no valida licencias de otros clientes HTTP. La verificación local no ofrece revocación remota ni impide reinicios de prueba si se elimina el perfil completo. No hay cobro automático.

## Emitir licencias desde el equipo del proveedor

Requiere PowerShell 7, Node.js 22 y el perfil que posee la clave privada. Ejecuta en la raíz del proyecto. Sustituye los valores de ejemplo. El comando devuelve la ruta del archivo a entregar. Contiene el nombre del titular en texto codificado, evita publicarlo.

```powershell
$id = Read-Host 'Identificador del cliente'
.\tools\issue-license.ps1 -Device $id -Customer 'Nombre del cliente' -Expires '2028-12-31'
# Para una licencia sin vencimiento, usa esta alternativa
.\tools\issue-license.ps1 -Device $id -Customer 'Nombre del cliente' -Permanent
```

Las claves privadas de licencia y actualización son distintas. Residen cifradas con DPAPI en `%LOCALAPPDATA%\PowerGymPublisher\issuer.dpapi` y `updater.dpapi`. Los archivos de clientes se generan en el subdirectorio `licenses`. No los incluyas en el repositorio. Conserva una copia protegida y recuperable del perfil emisor y comprueba su restauración. Las claves privadas cifradas por sí solas no son portátiles. Perder las claves puede exigir reinstalar manualmente una versión con claves nuevas y reemitir licencias.

Para automatizar una activación bajo el perfil de destino:

```powershell
Start-Process .\PowerGym.exe -ArgumentList '--license-info' -Wait -WindowStyle Hidden
Get-Content "$env:LOCALAPPDATA\com.powergym.desktop\license-info.json"
$p = Start-Process .\PowerGym.exe -ArgumentList '--activate-license "C:\Licencias\cliente.pglic"' -Wait -PassThru -WindowStyle Hidden
if ($p.ExitCode) { throw 'No se pudo activar la licencia' }
```

Cierra la aplicación antes de utilizar estos comandos. El informe se actualiza al ejecutar cada comando.

## Canal automático

PowerGym comprueba la versión al iniciar y cada 12 horas mientras el panel de escritorio está activo. El quiosco no realiza comprobaciones periódicas. El cliente consulta el manifiesto HTTPS de `develop/updates/latest.json` y solo admite el instalador configurado de ese repositorio. El actualizador verifica la firma y su versión antes de ejecutar el paquete. Si falla la conexión, el trabajo local sigue disponible.

Por defecto las versiones nuevas se descargan en memoria y requieren confirmación para instalarse. Se puede habilitar la instalación automática al iniciar. Hay una cuenta atrás de 15 segundos cuando se encuentra una actualización y cualquier interacción con la aplicación la cancela. También se puede seleccionar **Buscar actualizaciones** y luego **Instalar y reiniciar** sin sesión abierta. Se comprueba la caja local y se exige cerrar otras instancias del perfil. Se genera una copia local previa si hay un gimnasio configurado. La instalación no respalda ni actualiza por sí misma la base PostgreSQL.

## Publicar otra versión

1. Usa el perfil de publicación con Rust MSVC, Node.js, PowerShell 7 y 7-Zip en PATH. Ejecuta `npm ci`. Incrementa la versión semántica en package.json, package-lock.json, src-tauri/Cargo.toml y src-tauri/tauri.conf.json. Actualiza Cargo.lock al compilar.
2. Ejecuta `pwsh -File tools/release.ps1 -Notes 'Resumen de cambios'`. El script construye NSIS, inspecciona el contenido, firma el paquete con su versión, actualiza el ejecutable y el manifiesto y ejecuta una prueba que rechaza alteraciones.
3. Revisa las pruebas, comprueba el instalador en un perfil de prueba y valida una actualización desde la versión anterior antes de desplegar a clientes. No publiques si falla la validación. La misma versión no provoca actualizaciones.
4. Sube juntos el código, el ejecutable, `updates/latest.json` y `updates/PowerGym-Setup.exe` a develop. Cambiar únicamente el código no distribuye otra versión. Para corregir una publicación defectuosa emite una versión superior. No sustituyas las claves públicas sin un plan de transición.

`npm run installer` construye el instalador sin publicar el manifiesto. La vista de desarrollo web no emite ni requiere licencias de escritorio.
