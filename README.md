# PowerGym 0.1 · Windows x64

Versión piloto para un equipo con WebView2. Los montos se registran en pesos colombianos enteros. El equipo define la fecha y hora local.

## Primer uso

1. Abre PowerGym.exe. Define el aforo de PowerGym y crea el administrador. Usa al menos diez caracteres y guarda la contraseña en un lugar seguro. Aún no hay recuperación de contraseña.
2. En Membresías crea un plan. Los días incluyen el de inicio. Cero visitas máximas significa acceso sin límite de visitas durante la vigencia.
3. Abre Caja antes de cobrar. El fondo inicial no se suma a los ingresos.
4. En Miembros registra un documento único y, opcionalmente, un código para lectores que escriban texto seguido de Intro. La foto y el PDF admiten hasta 1,5 MB cada uno.
5. Desde el perfil selecciona **Asignar o renovar**. El descuento es un importe fijo. Los pagos parciales, incluso con saldo pendiente por el total, permiten el acceso durante la vigencia. Los abonos posteriores se registran en el perfil. Cancelar requiere un motivo y conserva los cobros. No hay devolución automática.
6. F2 abre la recepción. Selecciona Entrada o Salida antes de leer el identificador. Ctrl + K busca miembros y módulos. Una cuenta Quiosco permite el autorregistro sin consultar el directorio. No bloquea el resto de Windows.
7. Para ventas, crea productos y registra las unidades iniciales en Inventario. Cada venta corresponde a un producto con una cantidad. Los comprobantes impresos son internos. El flujo neto se calcula con los cobros y egresos registrados. No equivale a utilidad contable.
8. El administrador crea y deshabilita cuentas. El permiso de progreso físico se asigna al crear la cuenta. Un entrenador autorizado puede consultar las mediciones de todos los miembros. Para cancelar una reserva vuelve a seleccionar la misma clase y el mismo miembro.

## Carnés y seguimiento

Desde **Miembros → Ver perfil → Carné QR**, el administrador o recepción pueden generar, imprimir, reemplazar y revocar el código. Cada persona del grupo familiar tiene su propio carné. El QR contiene un identificador aleatorio que funciona con un lector configurado como teclado con Intro. El documento y la tarjeta siguen siendo válidos por separado. Trata el carné como personal, ya que una copia del código también puede identificar al miembro. Reemplázalo en caso de pérdida.

En **Configuración → Editar configuración** se pueden cambiar los plazos de aviso, de 1 a 365 días. La campana abre el perfil de cada miembro que requiere seguimiento. Por defecto se incluyen hoy y los seis días siguientes para vencimientos, y 14 días desde la última entrada o el alta para inactividad. Los avisos se calculan mientras se usa la aplicación. No se contacta al miembro.

**Reportes** estima las renovaciones de los próximos 30 días. Se observan los contratos vencidos entre hace 97 y 8 días, contando como renovación el siguiente plan del titular que comienza hasta siete días después del vencimiento. Se excluyen cancelaciones y congelaciones. Con diez observaciones o más, se aplica la tasa histórica a los contratos pendientes y se suman las renovaciones ya programadas. Cada plan familiar cuenta una vez. Es una referencia agregada y puede variar mucho con pocos datos.

## Datos y recuperación

La base se guarda en `%LOCALAPPDATA%\com.powergym.desktop\powergym.sqlite`. El primer arranque del día intenta guardar el estado previo a la jornada en la subcarpeta Copias. En el primer arranque puede estar vacío. Crea también una copia manual en Configuración después de cerrar caja y conserva una copia externa protegida. La rotación de archivos es manual.

Para restaurar, cierra todas las instancias, conserva el archivo actual en otra carpeta y copia el respaldo elegido con el nombre powergym.sqlite en la ruta anterior. Al abrir, verifica usuarios y último turno. No compartas la base en red. Las cuentas utilizan Argon2. La base y sus copias contienen datos personales sin cifrado de archivo. Limita el acceso a la cuenta de Windows y al almacenamiento.

## Desarrollo

- `npm ci` instala dependencias. Requiere Node 22, Rust MSVC, herramientas C++ de Visual Studio y WebView2.
- `npm run tauri dev` abre la aplicación nativa y utiliza el directorio local de la aplicación.
- `npm run dev` ofrece una vista temporal en localhost, puerto 5173, con el motor Rust en memoria. El proceso se comparte entre pestañas. No uses información real. Detén el servidor para reiniciar el entorno.
- `npm test` prueba operaciones y restauración en Rust. Con una vista temporal recién iniciada y Chromium de Playwright instalado, `npm run check:ui` recorre el flujo de recepción, caja, inventario, ventas y quiosco. Los datos de prueba están aislados de la base nativa.
- `npm run desktop` compila la interfaz y el ejecutable en `src-tauri/target/release/powergym.exe`. La copia de la raíz corresponde a la entrega inicial. El binario no está firmado.

## Alcance pendiente

Consulta el [estado por módulo y las siguientes fases](ESTADO.md).
