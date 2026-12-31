# PowerGym · Central de sucursales

## Elegir el modo

Usa **Local** para un único equipo que deba funcionar sin conexión. Para compartir operaciones, conecta todos los equipos de una sede al mismo código en la misma central. Ningún cliente necesita las credenciales de PostgreSQL. La aplicación recuerda la última dirección y el último código para facilitar la conexión manual. Al abrir el programa se inicia en modo local.

Cada sede mantiene usuarios, permisos, carnés, socios, planes, puntos, inventario, clases, caja, auditoría y archivos propios. Un usuario administrador de una sede no puede administrar otras con sus credenciales. Cada sede tiene un turno de caja abierto como máximo. La central cuenta fichas por sede. Una persona inscrita en dos sedes cuenta dos veces. No hay traslado automático de saldos ni acceso cruzado.

## Instalar el servidor en Windows

1. Prepara una base PostgreSQL vacía y una cuenta exclusiva con permisos para crear y usar sus tablas. Pruebas realizadas con PostgreSQL 17. Configura la hora local del servidor para todas las sedes.
2. Configura en el entorno del proceso `POWERGYM_DATABASE_URL` con la conexión PostgreSQL y `POWERGYM_CENTRAL_KEY` con una clave aleatoria de al menos 32 caracteres. Reserva esta última para quien administra la red. Puedes usar este ejemplo en PowerShell 7, en la carpeta del ejecutable y en una sesión dedicada.

```powershell
$env:POWERGYM_DATABASE_URL = Read-Host 'URI PostgreSQL completa' -MaskInput
$env:POWERGYM_CENTRAL_KEY = Read-Host 'Clave de administración de red' -MaskInput
$env:POWERGYM_PORT = '8787'
$central = Start-Process -FilePath .\PowerGym.exe -ArgumentList '--central' -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
if ($central.HasExited) { throw 'Revisa la conexión, permisos, clave y puerto' }
```

La URI local tiene la forma `postgres://usuario:contraseña@127.0.0.1:5432/powergym`. Codifica los caracteres reservados. Configura el arranque del proceso al iniciar Windows con una cuenta dedicada. Mantén el acceso a PostgreSQL restringido al servicio y guarda los secretos fuera del repositorio. Para una base remota configura verificación TLS del servidor.

3. La API escucha únicamente en 127.0.0.1. Comprueba el acceso en el propio servidor con `http://127.0.0.1:8787`. Para equipos en la red instala un proxy HTTPS en el mismo servidor, con un certificado en el que confíen los equipos. Ejemplo de Caddyfile para una dirección propia:

```text
gym.ejemplo.com {
    reverse_proxy /v1/powergym 127.0.0.1:8787
}
```

Usa el nombre real del servidor. Restringe el acceso a la red privada o VPN y limita las solicitudes desde el proxy. No registres cuerpos de solicitudes ni respuestas. Ejecuta una instancia de la central. Las sesiones viven en memoria y requieren volver a iniciar sesión después de un reinicio o a las 12 horas.

## Crear y operar

1. Abre PowerGym en modo normal y selecciona **Conectar a una sucursal → Administrar red**. Introduce la dirección base sin rutas y la clave central. Selecciona **Ver sucursales → Nueva sede**. Indica nombre, código único en minúsculas, aforo y cuenta administradora. El código es permanente.
2. Desde **Trabajar en una sede** introduce dirección y código. Comprueba el nombre de la sede antes de iniciar sesión. Crea cuentas individuales en Usuarios. Cierra sesión para cambiar de sede o volver a los datos locales.
3. La administración central muestra las ventas y membresías netas del mes según los registros de pago. Incluye las sedes pausadas. Usa **Actualizar** para refrescar las cifras. **Editar** permite cambiar el nombre o pausar la sede, lo que invalida las sesiones anteriores incluso al reactivarla. Los cambios de administración quedan en `pgym_history`.
4. Antes de abrir al público, verifica con dos equipos que una inscripción aparece en el otro y que no se puede abrir un segundo turno. Las copias locales y el envío automático por WhatsApp Cloud corresponden al modo local. En red, usa la preparación manual de mensajes.

## Importar una instalación existente

Cierra PowerGym local, conserva una copia verificada y traslada de forma protegida una copia consistente de `powergym.sqlite` al servidor. No copies un archivo en uso. En el servidor, con las variables anteriores configuradas, ejecuta una sola vez desde PowerShell. Sustituye los datos de ejemplo.

```powershell
$p = Start-Process -FilePath .\PowerGym.exe -ArgumentList '--import-branch centro "PowerGym Centro" "C:\Migracion\powergym.sqlite"' -WindowStyle Hidden -Wait -PassThru
if ($p.ExitCode -ne 0) { throw 'No se pudo importar. Comprueba la sede, la ruta y la conexión.' }
```

La importación lee registros y adjuntos en una transacción, exige un administrador activo y rechaza códigos existentes. Conserva usuarios y carnés. No acepta archivos .pgbak. Verifica miembros, caja, inventario y adjuntos antes de pasar a la red. Deja de operar en la base de origen. Las modificaciones locales posteriores no se fusionan.

## Sincronización y recuperación

- El servidor bloquea la fila de la sede durante las escrituras y confirma los cambios en PostgreSQL antes de responder. Las comprobaciones periódicas sin cambios validan la sesión y la versión en una consulta sin bloqueo de escritura. La proyección SQLite en memoria reutiliza las reglas del modo local y se reconstruye desde PostgreSQL. La central reconstruye la proyección en bloques de 250 registros. A partir de seis sedes en memoria procura liberar una inactiva al abrir otra. Las operaciones concurrentes pueden superar esta cifra. Los adjuntos se consultan bajo demanda. Actualiza juntos la central y los clientes de la fase 14 para que los historiales y las estadísticas se consulten correctamente.
- El cliente consulta la versión cada cinco segundos y actualiza la vista si cambió. Un formulario abierto conserva el contenido. Si otra operación lo invalida, ciérralo, espera a que se actualicen los datos y revisa antes de guardar. Inicios de sesión y lecturas QR no invalidan por sí solos las ventas.
- Si se corta la conexión, la última vista puede estar desactualizada. Al recuperarse la red se vuelve a consultar la central. No hay cola de escrituras fuera de línea. Si una respuesta se pierde, verifica el historial antes de repetir un cobro o un acceso.
- Programa copias externas de PostgreSQL con `pg_dump` y prueba su restauración en una base independiente con `pg_restore`. Para recuperar la central, detén el servicio, restaura en una base nueva, verifica los registros, cambia la URI y reinicia. Las copias locales de Windows no incluyen las sedes remotas.

## Prueba de integración

Define `POWERGYM_TEST_URL` apuntando **solo a una base PostgreSQL de pruebas**. Ejecuta `cargo test --manifest-path src-tauri/Cargo.toml --bin powergym -- --include-ignored`. La prueba crea dos sedes con códigos aleatorios y datos sintéticos que permanecen en esa base.
