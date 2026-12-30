# PowerGym 0.1 · Windows x64

Versión piloto para un equipo con WebView2. Los montos se registran en pesos colombianos enteros. El equipo define la fecha y hora local.

## Primer uso

1. Abre PowerGym.exe. Define el aforo de PowerGym y crea el administrador. Usa al menos diez caracteres y guarda la contraseña en un lugar seguro. Aún no hay recuperación de contraseña.
2. En Membresías crea un plan. Los días incluyen el de inicio. Cero visitas máximas significa acceso sin límite de visitas durante la vigencia.
3. Abre Caja antes de cobrar. El fondo inicial no se suma a los ingresos.
4. En Miembros registra un documento único y, opcionalmente, un código para lectores que escriban texto seguido de Intro. La foto y el PDF admiten hasta 1,5 MB cada uno.
5. Desde el perfil selecciona **Asignar o renovar**. El descuento es un importe fijo. Los pagos parciales, incluso con saldo pendiente por el total, permiten el acceso durante la vigencia. Los abonos posteriores se registran en el perfil. Cancelar requiere un motivo y conserva los cobros. No hay devolución automática.
6. F2 abre la recepción. Selecciona Entrada o Salida antes de leer el identificador. Ctrl + K busca miembros y módulos. Una cuenta Quiosco permite el autorregistro sin consultar el directorio. No bloquea el resto de Windows.
7. Para abrir el punto de venta, crea los productos y registra sus unidades en Inventario. Consulta el flujo comercial más abajo.
8. El administrador crea y deshabilita cuentas. Los entrenadores necesitan una ficha vinculada. El permiso de progreso físico se gestiona por cuenta.

## Carnés y seguimiento

En Carné QR puedes descargar el código revocable o abrir WhatsApp. El envío requiere pegar o adjuntar la imagen y confirmar en el chat. La cámara se activa de forma manual en Control de acceso y solo reconoce carnés de PowerGym. Los documentos se introducen por separado.

Desde **Miembros → Ver perfil → Carné QR**, el administrador o recepción pueden generar, imprimir, reemplazar y revocar el código. Cada persona del grupo familiar tiene su propio carné. El QR contiene un identificador aleatorio que funciona con un lector configurado como teclado con Intro. El documento y la tarjeta siguen siendo válidos por separado. Trata el carné como personal, ya que una copia del código también puede identificar al miembro. Reemplázalo en caso de pérdida.

En **Configuración → Editar configuración** se pueden cambiar los plazos de aviso, de 1 a 365 días. La campana abre el perfil de cada miembro que requiere seguimiento. Por defecto se incluyen hoy y los seis días siguientes para vencimientos, y 14 días desde la última entrada o el alta para inactividad. Los avisos se calculan mientras se usa la aplicación. No se contacta al miembro.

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

## Datos y recuperación

La base se guarda en `%LOCALAPPDATA%\com.powergym.desktop\powergym.sqlite`. El primer arranque del día intenta guardar el estado previo a la jornada en la subcarpeta Copias. En el primer arranque puede estar vacío. Crea también una copia manual en Configuración después de cerrar caja y conserva una copia externa protegida. La rotación de archivos es manual.

Para restaurar, cierra todas las instancias, conserva el archivo actual en otra carpeta y copia el respaldo elegido con el nombre powergym.sqlite en la ruta anterior. Al abrir, verifica usuarios y último turno. No compartas la base en red. Las cuentas utilizan Argon2. La base y sus copias contienen datos personales sin cifrado de archivo. Limita el acceso a la cuenta de Windows y al almacenamiento.

## Desarrollo

- `npm ci` instala dependencias. Requiere Node 22, Rust MSVC, herramientas C++ de Visual Studio y WebView2.
- `npm run tauri dev` abre la aplicación nativa y utiliza el directorio local de la aplicación.
- `npm run dev` ofrece una vista temporal en localhost, puerto 5173, con el motor Rust en memoria. El proceso se comparte entre pestañas. No uses información real. Detén el servidor para reiniciar el entorno.
- `npm test` prueba operaciones y restauración en Rust. Con una vista temporal recién iniciada y Chromium de Playwright instalado, `npm run check:ui` recorre el flujo de recepción, caja, inventario, ventas, agenda, rutinas, mediciones, permisos deportivos y quiosco. Los datos de prueba están aislados de la base nativa.
- `npm run desktop` compila la interfaz y el ejecutable en `src-tauri/target/release/powergym.exe`. La copia de la raíz corresponde a la fase 8. El binario no está firmado.

## Alcance pendiente

Consulta el [estado por módulo y las siguientes fases](ESTADO.md).
