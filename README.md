# PowerGym 0.1 · Windows x64

Versión piloto para un equipo con WebView2. Los montos se registran en pesos colombianos enteros. El equipo define la fecha y hora local.

## Primer uso

1. Abre PowerGym.exe. Define nombre, aforo y administrador. Usa al menos diez caracteres y guarda la contraseña en un lugar seguro. Aún no hay recuperación de contraseña.
2. En Membresías crea un plan. Los días incluyen el de inicio. Cero visitas máximas significa acceso sin límite de visitas durante la vigencia.
3. Abre Caja antes de cobrar. El fondo inicial no se suma a los ingresos.
4. En Miembros registra un documento único y, opcionalmente, un código para lectores que escriban texto seguido de Intro. La foto y el PDF admiten hasta 1,5 MB cada uno. El perfil muestra el código QR generado con el documento y permite descargarlo. Si el miembro tiene teléfono, al crearlo la app copia el QR al portapapeles y abre WhatsApp con el mensaje listo (enlace oficial wa.me, sin API de pago); solo hay que pegar con Ctrl+V y enviar. Los teléfonos de 10 dígitos que empiezan por 3 reciben el prefijo 57.
5. Desde el perfil selecciona **Asignar o renovar**. El descuento es un importe fijo. Los pagos parciales, incluso con saldo pendiente por el total, permiten el acceso durante la vigencia. Los abonos posteriores se registran en el perfil. Cancelar requiere un motivo y conserva los cobros. No hay devolución automática.
6. F2 abre la recepción. Selecciona Entrada o Salida antes de leer el identificador. El botón **Cámara** enciende la webcam del equipo y lee el código QR igual que un lector de teclado: el contenido del QR debe coincidir con el documento o el código del miembro. La primera vez Windows y la aplicación piden permiso de cámara; si se niega, actívalo en Configuración › Privacidad y seguridad › Cámara (incluido el acceso para aplicaciones de escritorio). Ctrl + K busca miembros y módulos. Una cuenta Quiosco permite el autorregistro sin consultar el directorio. No bloquea el resto de Windows.
7. Para ventas, crea productos y registra las unidades iniciales en Inventario. Cada venta corresponde a un producto con una cantidad. Los comprobantes impresos son internos. El flujo neto se calcula con los cobros y egresos registrados. No equivale a utilidad contable.
8. El administrador crea y deshabilita cuentas. El permiso de progreso físico se asigna al crear la cuenta. Un entrenador autorizado puede consultar las mediciones de todos los miembros. Para cancelar una reserva vuelve a seleccionar la misma clase y el mismo miembro.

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

Los roles son predefinidos. Los planes familiares compartidos, campañas promocionales, fidelización, predicción de renovaciones, mensajería externa, huella, torniquetes y sincronización multisucursal quedan pendientes. El lector QR o RFID debe actuar como teclado; la cámara web lee códigos QR con la librería jsQR. El QR de ingreso se genera en la app a partir del documento (librería qrcode) y se comparte por WhatsApp con el enlace oficial wa.me: no se usa la API de WhatsApp, así que la imagen se pega desde el portapapeles y el envío no es totalmente automático. No hay integración con controladores. Para un despliegue comercial faltan pruebas de carga, manejo de devoluciones, validación de periféricos, revisión de seguridad y una estrategia de respaldo externo. El cliente recibe una instantánea de los registros autorizados y carga adjuntos a petición. Antes de operar con historiales grandes conviene paginar las consultas en Rust.
