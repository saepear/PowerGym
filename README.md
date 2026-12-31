# PowerGym 0.2.0 · Windows x64

Versión piloto para Windows con WebView2. Admite uso local y varias sucursales con servidor central. Los montos se registran en pesos colombianos enteros. La fecha y hora de operación corresponden al equipo local o al servidor de la red.

## Fase 15 · Distribución de escritorio

[Instalador Windows x64](updates/PowerGym-Setup.exe) · [Guía de instalación, licencias y publicación](COMERCIAL.md)

La prueba por instalación dura 30 días. El panel **Licencia y actualizaciones** permite activar sin internet, verificar la versión y elegir si se instalan las actualizaciones automáticamente. Las actualizaciones llevan una firma de Tauri asociada a la versión. La firma Authenticode de Windows sigue pendiente.

## Fase 14 · Rendimiento y escalabilidad

Actualiza la central y los clientes juntos. Antes del cambio conserva una copia verificada. La primera apertura crea índices de SQLite, lo que puede tardar más en instalaciones grandes. No es necesario volver a importar las sedes.

- Auditoría, movimientos de acceso y asistencia individual solicitan solo la página visible. La búsqueda, los filtros y el orden abarcan todos los resultados. La exportación CSV procesa bloques de hasta 500 filas y fija el último identificador al iniciar la descarga.
- El panel recibe los diez accesos más recientes. La ocupación se calcula con el último movimiento válido por miembro. La asistencia del día, la semana móvil, el mes y el mapa de calor se calculan en Rust y SQLite. Las gráficas se cargan al utilizarlas.
- La central consulta cambios sin bloquear la fila de la sede cuando la versión coincide, mantiene el control de sesión y trae adjuntos solo cuando hacen falta.

### Reproducir la medición

Ejecuta `cargo test --manifest-path src-tauri/Cargo.toml --bin powergym history_volume -- --nocapture`. Usa SQLite en memoria con un miembro, 20.000 accesos antiguos y 20.000 eventos de auditoría adicionales. Mide tres lecturas autenticadas con serialización JSON, sin incluir la creación de datos. En el equipo de desarrollo, la mediana pasó de 952,8 ms a 1,08 ms y la respuesta de 5.131.004 a 5.325 bytes. Es una comparación en compilación de pruebas para este historial específico. No mide tiempo de red, arranque, renderizado ni concurrencia máxima.

El archivo JavaScript inicial de producción bajó de 1.104.884 a 644.129 bytes sin comprimir. La biblioteca de gráficas pasó a un archivo de carga diferida. Los demás conjuntos de trabajo, como miembros, pagos y contratos, siguen creciendo con la sede. Para dimensionar una instalación grande conviene medir con volúmenes representativos de esos datos y de sesiones simultáneas.

## Fase 13 · Sucursales y equipos

El mismo ejecutable incluye el cliente y el servicio central. La base local sigue disponible. Para trabajar en red, consulta [Instalar y operar la central](CENTRAL.md). En el inicio de sesión, **Conectar a una sucursal** permite elegir servidor y sede. En **Administrar red** puedes crear, renombrar o pausar sedes y comparar miembros e ingresos mensuales.

## Primer uso local

1. Abre PowerGym.exe. Define el aforo de PowerGym y crea el administrador. Usa al menos diez caracteres y guarda la contraseña en un lugar seguro. Genera el código de recuperación en Seguridad de mi cuenta.
2. En Membresías crea un plan. Los días incluyen el de inicio. Cero visitas máximas significa acceso sin límite de visitas durante la vigencia.
3. Abre Caja antes de cobrar. El fondo inicial no se suma a los ingresos.
4. En Miembros registra un documento único y, opcionalmente, un código para lectores que escriban texto seguido de Intro. La foto y el PDF admiten hasta 1,5 MB cada uno.
5. Desde el perfil selecciona **Asignar o renovar**. El descuento es un importe fijo. Los pagos parciales, incluso con saldo pendiente por el total, permiten el acceso durante la vigencia. Los abonos posteriores se registran en el perfil. Cancelar requiere un motivo y conserva los cobros. No hay devolución automática.
6. F2 abre la recepción. Presenta el carné o introduce el identificador y pulsa Intro. Ctrl + K busca miembros y módulos. Una cuenta Quiosco permite el autorregistro sin consultar el directorio. No bloquea el resto de Windows.
7. Para abrir el punto de venta, crea los productos y registra sus unidades en Inventario. Consulta el flujo comercial más abajo.
8. El administrador crea y deshabilita cuentas. Los entrenadores necesitan una ficha vinculada. El permiso de progreso físico se gestiona por cuenta.

## Fase 12 · Fidelización y retención

1. Como administrador, abre **Fidelización → Configurar programa**. Revisa las reglas y activa el programa. Empieza pausado y sin recompensas. Las operaciones previas no generan puntos retroactivos.
2. En **Recompensas**, crea los beneficios e indica su costo en puntos y categoría mínima. Para canjear, abre **Miembros → Ver puntos** en Fidelización o la pestaña del perfil. Recepción necesita permiso para registrar referidos y canjes.
3. Para registrar un referido, abre la ficha del nuevo miembro antes de su primera inscripción e introduce el código de otro miembro con una membresía pagada y sin cancelar. El referente gana el bono una vez cuando el nuevo miembro completa el pago de su primer plan.

Se premian la primera entrada de cada día, las compras identificadas por bloques de precio y las renovaciones pagadas en su totalidad. Los bonos de Plata, Oro y permanencia se suman al renovar. La antigüedad parte del alta del miembro. La categoría depende de los puntos históricos netos, sin descontar canjes ni vencimientos.

El sistema consume primero los puntos que vencen antes. Las devoluciones y cancelaciones compensan los puntos correspondientes incluso si se pausa el programa. Si ya se usaron, el saldo puede quedar negativo y se recupera con futuras acreditaciones. El historial está en **Movimientos**.

Un canje de producto retira una unidad disponible del inventario. Los descuentos y días extra generan un código personal de un solo uso para aplicar en el formulario de membresía. La entrega manual requiere que el personal entregue el beneficio.

## Fase 11 · Comunicaciones

En **Administración → Comunicaciones** el administrador puede revisar la bandeja, modificar nueve automatizaciones, gestionar contactos y consultar el historial. La recepción con permiso para editar miembros también puede registrar el consentimiento desde **Miembros → Ver perfil → Contacto**. El consentimiento se vincula al teléfono. Al cambiar de número se requiere autorización para el nuevo destino. Una restauración desactiva los permisos y devuelve las reglas automáticas a revisión.

- **Avisos de servicio** incluyen bienvenida el día del alta, próxima renovación (desde tres días antes), vencimiento, saldo pendiente, reserva confirmada y cancelación de clase. La confirmación de reserva incluye la promoción desde la lista de espera. Los avisos de contrato se dirigen al titular.
- **Avisos adicionales** requieren una segunda autorización. Incluyen cumpleaños si se registró la fecha de nacimiento, inactividad desde 14 días con plan vigente y retorno 7 días después del vencimiento. Los plazos se pueden cambiar en cada regla.
- **Revisión** es el modo inicial. Antes de la apertura del chat se vuelven a validar el aviso y el contacto. Prepara el texto en WhatsApp, revisa el destinatario y confirma el envío en el chat. Pulsa **Ya lo envié** solo después de enviarlo. Omitir descarta el aviso para ese evento.
- **Pausada** detiene la regla. Al reactivarla se revisan los avisos que siguen vigentes. Los avisos de fecha exacta requieren que PowerGym esté abierto ese día.
- **Automática** procesa los mensajes pendientes dentro de la franja local de cada regla, por defecto de 08:00 a 20:00. La aplicación de Windows debe seguir abierta con sesión iniciada e internet. La actualización periódica se ejecuta cada minuto y solicita hasta 20 mensajes por ciclo. No hay servicio independiente con la aplicación cerrada.

### Activar WhatsApp Business en Windows

1. Configura en el entorno del proceso de PowerGym las variables `POWERGYM_WA_PHONE_ID` (identificador del número emisor) y `POWERGYM_WA_TOKEN` (credencial de acceso). No guardes el token en el repositorio. Reinicia PowerGym. El indicador comprueba que existan los valores, sin probar su validez con Meta.
2. En **Automatizaciones**, abre una regla y selecciona **Automática**. Indica el nombre de la [plantilla aprobada en Meta](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-hsm) y el idioma exacto. El adaptador usa WhatsApp Cloud API v25.0 y plantillas de cuerpo con parámetros posicionales de texto. Configura el texto local para que coincida con el aprobado, incluyendo las variables en el mismo orden. En modo automático Meta utiliza su propia plantilla.
3. Revisa los pendientes antes de autorizar la regla, ya que también entrarán en la cola. Comienza con un teléfono de prueba autorizado. El estado **Aceptado por Meta** indica que la API devolvió un identificador. No acredita entrega ni lectura. No se han configurado webhooks.
4. Si la respuesta es incierta, revisa primero en Meta. PowerGym no reenvía automáticamente una solicitud dudosa. Tras una interrupción, espera cinco minutos antes de recuperar un envío en proceso. El retiro de consentimiento anula los pendientes y no puede retirar una solicitud ya transmitida.

## Fase 10.1 · Control de acceso inteligente

1. Inicia sesión con permisos de acceso. Concede permiso de cámara a PowerGym si Windows lo solicita. El indicador superior permite pausar y reanudar el lector. La pausa se mantiene durante la sesión. Al cerrar sesión se libera la cámara.
2. Presenta el carné una vez y retíralo. El lector funciona en segundo plano dentro de PowerGym, incluso durante una venta. Solo se procesan imágenes en memoria. Los lectores que emulan un teclado necesitan el campo de documento enfocado y enviar Intro.
3. El modo automático usa el último movimiento válido. Si el miembro está fuera, comprueba vigencia, visitas y aforo. Si está dentro, registra su salida aun cuando haya agotado las visitas. Una cámara compartida no determina el sentido físico de paso. También hay modos fijos **Solo entradas** y **Solo salidas**.
4. Las lecturas repetidas durante 30 segundos se ignoran por miembro. En **Control de acceso → Corregir**, recepción puede registrar una entrada o salida excepcional con motivo. La corrección se añade al historial, mantiene las validaciones de entrada y no devuelve visitas ya consumidas.
5. En **Configuración → Control de acceso → Configurar lector**, ajusta cámara, inicio, lectura en segundo plano, reconexión, bloqueo, sonidos, avisos, fotografía, vencimientos y cierre. Si el equipo pierde la cámara se reintenta cada cinco segundos, salvo denegación de permisos. Puedes seguir usando el documento.
6. Revisa los horarios antes de operar. De forma predeterminada las visitas se cierran al primer límite entre seis horas y las 22:00 con 30 minutos de tolerancia. Para gimnasios de 24 horas activa la opción correspondiente. El sistema revisa pendientes al iniciar sesión, en cada lectura y en la actualización periódica. Los cierres automáticos muestran su hora calculada y se distinguen de las salidas presenciales. No tienen tiempo de entrenamiento medido.
7. La cuenta **Quiosco** abre el autoservicio en pantalla completa en Windows. Para salir desde la aplicación se requiere la contraseña del quiosco. No se bloquean los controles del sistema operativo.

### Confirmación inteligente de acceso

En **Configuración → Control de acceso → Configurar lector**, selecciona **Automático** y ajusta **Pedir confirmación después de (minutos)**. Las instalaciones existentes comienzan con 120 minutos. El plazo se mide desde la última entrada abierta. Si quieres que la pregunta aparezca antes del cierre automático, elige un plazo menor que la duración máxima de la visita.

Antes de ese plazo, el siguiente escaneo válido registra una salida. A partir del plazo, el lector espera hasta 10 segundos para confirmar el movimiento. La cámara permanece encendida. Retira el QR antes de volver a presentarlo.

- **Entrada** confirma que se olvidó marcar la salida. Se cierra la visita anterior sin asignarle una duración medida. PowerGym vuelve a validar aforo, vigencia y saldo de visitas. Si se deniega el reingreso, la salida olvidada queda registrada y no se consume otra visita.
- **Salida** finaliza la visita actual y calcula la duración del entrenamiento.
- **Cancelar** o dejar transcurrir los 10 segundos conserva la visita abierta y el saldo. Cada respuesta se valida una sola vez para esa visita y sesión.

Las correcciones manuales, los lectores de una sola dirección y los cierres automáticos conservan sus propias reglas.

## Fase 10 · Navegación y formularios

- Usa **Ctrl + K** para buscar un módulo o miembro por nombre, documento o teléfono. Selecciona con las flechas y pulsa Enter.
- En las tablas, combina filtros, ordena por encabezado y haz clic derecho en una celda para copiar su valor o filtrar por él. La exportación CSV conserva los filtros y el orden.
- Los pasos de los formularios guiados llevan al campo correspondiente. **Ctrl + Enter** permite confirmar el formulario. Al cerrar con cambios pendientes se puede seguir editando o descartarlos.
- En el perfil, las pestañas de pagos, asistencia, rutinas y progreso dependen de los permisos de la cuenta.

## Carnés y seguimiento

En **Miembros → Ver perfil → Carné QR** puedes descargar el código revocable. En Windows, **Abrir WhatsApp** abre WhatsApp Web con el teléfono del miembro e intenta adjuntar la imagen al borrador. Vincula la cuenta la primera vez. La sesión se conserva por usuario de PowerGym en el perfil local de Windows. Desvincula la cuenta desde WhatsApp si vas a ceder el equipo. Revisa el número y la imagen antes de pulsar Enviar. PowerGym nunca pulsa Enviar.

El adjunto depende de la interfaz de WhatsApp Web. Si la imagen no aparece después de iniciar sesión, vuelve a abrir el chat o pega el QR con **Ctrl + V**. Si falla el portapapeles, adjunta el PNG descargado. En la vista previa del navegador se usa el [enlace de chat de WhatsApp](https://faq.whatsapp.com/5913398998672934) y se pega la imagen manualmente.

La cámara solo reconoce carnés de PowerGym. Los documentos se introducen por separado.

Desde **Miembros → Ver perfil → Carné QR**, el administrador o recepción pueden generar, imprimir, reemplazar y revocar el código. Cada persona del grupo familiar tiene su propio carné. El QR contiene un identificador aleatorio que funciona con un lector configurado como teclado con Intro. El documento y la tarjeta siguen siendo válidos por separado. Trata el carné como personal, ya que una copia del código también puede identificar al miembro. Reemplázalo en caso de pérdida.

En **Configuración → Editar configuración** se pueden cambiar los plazos de aviso, de 1 a 365 días. La campana abre el perfil de cada miembro que requiere seguimiento. Por defecto se incluyen hoy y los seis días siguientes para vencimientos, y 14 días desde la última entrada o el alta para inactividad. Los avisos se calculan mientras se usa la aplicación. Los avisos de la campana son independientes de las reglas de Comunicaciones.

**Reportes** estima las renovaciones de los próximos 30 días. Se observan los contratos vencidos entre hace 97 y 8 días, contando como renovación el siguiente plan del titular que comienza hasta siete días después del vencimiento. Se excluyen cancelaciones y congelaciones. Con diez observaciones o más, se aplica la tasa histórica a los contratos pendientes y se suman las renovaciones ya programadas. Cada plan familiar cuenta una vez. Es una referencia agregada y puede variar mucho con pocos datos.

## Operación comercial

- En **Inventario**, crea proveedores y vincúlalos a tus productos. El costo, la fecha de vencimiento y el proveedor del producto son valores sugeridos para nuevas entradas. Editarlos conserva los lotes existentes. Las existencias anteriores a esta versión se interpretan como un lote inicial con el costo y vencimiento que tenían.
- En **Ajustar existencias**, elige Entrada e indica cantidad, costo unitario, lote y vencimiento cuando corresponda. Si se paga desde caja, selecciona el medio para registrar la compra una sola vez. Evita repetirla como gasto manual. Dejar el medio vacío permite cargar saldos iniciales sin afectar caja. Salida retira unidades de un lote sin generar un movimiento de dinero.
- En **Ventas → Nueva venta**, agrega productos, ajusta cantidades y cobra en un solo medio por comprobante. En efectivo, el importe recibido permite calcular el cambio. Se consumen primero los lotes vigentes más próximos a vencer. Se admiten hasta 100 líneas de lote y 100.000 unidades por comprobante.
- **Devolver** permite seleccionar unidades por lote, justificar el reembolso y reintegrar o descartar los productos. Procesa ambos destinos por separado. Se registra el importe en el turno abierto y por el medio original. El operador debe ejecutar el reembolso real. Los comprobantes antiguos sin desglose por lote son solo de consulta e impresión.
- En **Caja**, el administrador puede revertir una vez un ingreso o egreso manual con motivo obligatorio. Se crea una contrapartida en el turno abierto y se conservan los cierres y el original.
- En **Finanzas**, la utilidad estimada suma cobros de membresías, ventas netas y otros ingresos, y resta gastos y costos históricos de las unidades vendidas. Una devolución reintegrada revierte su costo. Si se descarta, se mantiene el costo. El flujo neto incluye compras pagadas desde caja. Revisa los costos en cero y los gastos anteriores para evitar duplicados. Los ajustes manuales de existencias no calculan pérdidas. La estimación no incluye impuestos ni depreciaciones automáticas. Los comprobantes son internos.

## Área deportiva

1. En **Entrenadores**, registra la ficha del profesional. En **Miembros → Ver perfil → Editar**, asígnale sus alumnos. La ficha de entrenador y la cuenta de acceso son registros distintos.
2. En **Usuarios y roles**, crea la cuenta de entrenador o usa **Vincular** para una cuenta anterior. Cada ficha admite una cuenta. **Editar vínculo** permite cambiar la asignación y activar o retirar el permiso de progreso físico. Un entrenador sin ficha no ve alumnos. Al cambiar de entrenador, el historial del miembro pasa a estar disponible para el nuevo responsable según sus permisos.
3. En **Entrenadores**, elige la ficha y el día. Programa una sesión individual o una clase de 5 a 480 minutos y repítela de 1 a 12 semanas. Las sesiones terminan el mismo día. La agenda comprueba los cruces del entrenador en toda la serie antes de guardar. El horario laboral escrito en la ficha sirve de referencia. Las clases antiguas sin duración se interpretan como sesiones de 60 minutos.
4. En **Clases → Gestionar reserva**, selecciona la sesión y el miembro. Una clase llena ofrece lista de espera. Al cancelar una reserva confirmada, el primer inscrito en espera pasa a confirmado. Vuelve a seleccionar la misma combinación para cancelar. Cancelar la sesión anula sus reservas y conserva las otras fechas de la serie. No se envían avisos externos. Recepción y administración gestionan el listado completo. Cada entrenador ve los conteos globales de sus clases y solo los nombres de sus alumnos.
5. En **Rutinas → Asignar rutina**, selecciona días y añade hasta 80 ejercicios en total. Las pausas se expresan en segundos y la carga opcional en kg. Desde **Ver rutina** puedes imprimir o crear una versión independiente. Las rutinas antiguas en texto libre siguen disponibles para lectura e impresión.
6. En **Progreso físico**, elige un alumno y registra al menos una medida por fecha de evaluación. Se pueden registrar varias evaluaciones el mismo día. La gráfica compara la primera y última observación de la medida seleccionada y omite campos vacíos. Solo pueden acceder administradores con permiso y entrenadores autorizados para sus alumnos. Recepción y quiosco quedan excluidos incluso en cuentas anteriores. La base local y sus copias requieren protección de acceso en Windows.

## Seguridad y administración

- En la barra superior, abre **Seguridad de mi cuenta** con el icono de llave. Cambia tu contraseña o genera un código de recuperación después de confirmar tu contraseña actual. El código se muestra una vez. Guárdalo fuera del equipo. Generar otro código o cambiar la contraseña invalida el anterior.
- En el inicio de sesión, **Olvidé mi contraseña** requiere usuario, código y contraseña nueva de al menos diez caracteres. Después vuelve a iniciar sesión. El inicio de sesión y la recuperación comparten un límite de cinco intentos fallidos por cuenta durante un minuto.
- En **Usuarios y roles**, un administrador puede restablecer la contraseña de otra cuenta tras confirmar la propia. Si solo existe un administrador y pierde su contraseña y su código, no hay recuperación autónoma desde el acceso normal. El quiosco depende del administrador.
- **Permisos** restringe acciones por cuenta de recepción o entrenador. Mantiene la consulta de los módulos de su rol. Las restricciones se aplican en Rust. El permiso sobre mediciones sigue en el vínculo deportivo. Los perfiles de administración y quiosco permanecen fijos.
- En **Auditoría → Ver detalle** consulta actor, fecha, registros afectados y campos anteriores y posteriores. Los datos secretos y las mediciones no se incluyen como valores en la comparación. Los registros anteriores a la fase 9 conservan el detalle disponible en su fecha.
- La recuperación sigue el patrón de [códigos de un solo uso de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Datos y recuperación

La base activa está en `%LOCALAPPDATA%\com.powergym.desktop\powergym.sqlite`. Cada primer arranque del día con una instalación configurada intenta generar un respaldo en la subcarpeta `Copias`. Se conservan las 14 últimas copias diarias nuevas. Las manuales y las previas a una restauración se conservan sin rotación. Los errores se muestran al administrador.

Los archivos `.pgbak` nuevos usan [DPAPI de Windows](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata). Conserva el perfil de Windows y el equipo de origen. Estos archivos no son un formato portátil entre máquinas. La base activa y las copias antiguas `.sqlite` siguen sin cifrado de archivo. No se convierten ni eliminan automáticamente. Protege el acceso al equipo y guarda una copia adicional fuera del disco. No compartas SQLite por red.

1. Desde **Configuración → Crear copia local** guarda una copia manual al cerrar caja. Comprueba que aparece en la lista.
2. Antes de restaurar, cierra las otras instancias. Elige una copia de la misma instalación, pulsa **Verificar y revisar** y comprueba las cantidades de miembros, movimientos y archivos. Para aplicar la copia, confirma tu contraseña y escribe RESTAURAR.
3. Se crea un respaldo previo. La restauración sustituye los datos operativos, incluidos pagos, turnos y existencias. Conserva cuentas, auditoría y estado actual de los QR. Se cierra la sesión. Revisa el último turno antes de volver a operar.
4. Si se pierde la base y la aplicación arranca con una base vacía, coloca los archivos protegidos en `Copias` y elige **Restaurar una copia existente** antes de crear el primer usuario. Introduce las credenciales de un administrador activo en esa copia. Se recuperan las cuentas y la auditoría de esa fecha. Revisa los permisos, vuelve a emitir carnés y genera nuevos códigos de recuperación.
5. Los respaldos antiguos `.sqlite` requieren recuperación manual con PowerGym cerrado. Preserva antes la base actual en otra carpeta. Comprueba las cuentas y credenciales restauradas.

## Desarrollo

- `npm ci` instala dependencias. Requiere Node 22, Rust MSVC, herramientas C++ de Visual Studio y WebView2.
- `npm run tauri dev` abre la aplicación nativa y utiliza el directorio local de la aplicación.
- `npm run dev` ofrece una vista temporal en localhost, puerto 5173, con el motor Rust en memoria. El proceso se comparte entre pestañas. No uses información real. Detén el servidor para reiniciar el entorno.
- `npm test` prueba operaciones y restauración en Rust. Con una vista temporal recién iniciada y Chromium de Playwright instalado, `npm run check:ui` recorre el flujo de recepción, caja, inventario, ventas, agenda, rutinas, mediciones, permisos deportivos y quiosco. Los datos de prueba están aislados de la base nativa. Para mantener el QR simulado visible durante un minuto, ejecuta `$env:POWERGYM_LONG="1"` en PowerShell antes de `npm run check:ui`.
- `npm run desktop` compila la interfaz y el ejecutable en `src-tauri/target/release/powergym.exe`. La copia de la raíz corresponde a la fase 15. El binario no tiene firma Authenticode.

## Alcance pendiente

Consulta el [estado por módulo y las siguientes fases](ESTADO.md).
