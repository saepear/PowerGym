# PowerGym · Estado de la versión piloto

La aplicación está diseñada para una sede, un equipo Windows y una base SQLite local. Los 17 módulos del planteamiento inicial tienen interfaz y operaciones. La cobertura varía por módulo. Promociones aparece como sección adicional.

## Revisión de los módulos originales

| Módulo | Disponible en develop | Pendiente o límite actual |
| --- | --- | --- |
| Panel general | Activos, ingresos y diferencia mensual, altas, vencimientos, aforo, afluencia y últimos accesos | Ampliar las comparaciones mensuales. Los ingresos por plan están en Reportes. |
| Miembros | Alta, edición, foto, un PDF, emergencia, observaciones, entrenador, historial, pagos, asistencia y carné | Gestionar varios documentos por miembro y facilitar la búsqueda dentro del selector de altas y renovaciones. |
| Membresías | Planes configurables, renovación anticipada, promociones, descuentos, congelación, abonos, familias, visitas y cancelación justificada | El titular gestiona el contrato familiar y el grupo comparte visitas. Falta gestionar cambios de integrantes durante la vigencia. |
| Control de acceso | Entrada, salida, aforo, documento, QR impreso, código de tarjeta, avisos visuales y sonoros, recepción y quiosco | Validar lectores reales, integrar huella y torniquete. El quiosco restringe la aplicación y deja Windows accesible. |
| Caja | Apertura, movimientos, medios de pago, arqueo, diferencias, historial y reversión administrativa de ingresos o egresos manuales | Validar cierres con operaciones reales. Las ventas se corrigen mediante devolución. |
| Ventas | Carrito con búsqueda, cobro, cambio, comprobante con detalle por lote, devoluciones totales o parciales y destino de las unidades | Los comprobantes antiguos sin detalle no admiten devolución automática. Falta validar impresoras físicas. |
| Inventario | Directorio de proveedores, saldos por lote, vencimientos, costos por entrada, compras desde caja, mínimos y ajustes. Primero salen los lotes vigentes más próximos a vencer. | Los saldos anteriores se agrupan en un lote inicial. Los ajustes manuales no calculan pérdidas. |
| Entrenadores | Ficha, especialidad, alumnos, agenda semanal de clases y sesiones individuales, detección de cruces y cancelación por fecha | La disponibilidad laboral es texto de referencia. No bloquea horas fuera del turno. |
| Rutinas | Editor por día, ejercicios reordenables, series, repeticiones, carga, descansos, notas, versiones e impresión | Las rutinas anteriores en texto se consultan e imprimen sin conversión. |
| Progreso físico | Ocho medidas opcionales, historial por alumno, gráfica y variación por medida. Acceso limitado por rol, permiso y asignación | La protección de los archivos y copias en disco sigue pendiente. |
| Clases | Sesiones semanales, cupos, reservas, cancelación y lista de espera con promoción automática | Hasta 12 semanas por serie. Los cambios de cupo no envían mensajes externos. |
| Equipamiento | Compra, costo, ubicación, estado, registro de intervención, próxima fecha y alerta | Separar preventivos y reparaciones en categorías y programar revisiones repetitivas. |
| Finanzas | Ventas netas, compras, costo de ventas, margen de productos, gastos, ingresos, flujo neto y utilidad estimada del mes | Depende de la calidad de los costos y gastos registrados. No incluye impuestos ni depreciación automática. |
| Reportes | Ingresos por plan, asistencia, mapa de calor, inactividad, vencimientos, estimación de renovaciones y CSV | Ampliar períodos comparables y validar la estimación con histórico real. |
| Usuarios y roles | Administrador, recepción, entrenador y quiosco. Alta, deshabilitación, Argon2 y permiso de progreso | Roles fijos. Faltan permisos editables, cambio y recuperación de contraseña. |
| Configuración | PowerGym fijo, aforo, plazos de avisos, tema, reducción de movimiento y copias | La restauración es manual. Falta gestión de retención, destino externo y aviso visible de fallo del respaldo. |
| Auditoría | Historial con actor, fecha, acción y referencia. Protección de movimientos y registros frente al borrado normal | Faltan valores antes y después de cada edición y cobertura completa de eventos de seguridad. |

## Fases y decisiones abiertas

1. **Fundamentos.** Tauri 2, Rust, SQLx, SQLite, React, TypeScript, Vite, Tailwind, Motion, Lucide, Zustand, TanStack Table y Recharts están en uso. Los diálogos usan Radix y componentes propios. La interfaz tiene barra personalizada, lateral plegable, temas, formularios guiados, avisos, Ctrl + K, F2, filtros y ordenación. Quedan menús contextuales, filtros combinables por columna, esqueletos de carga por vista y revisión de accesibilidad. La lógica de escritura y autorización reside en Rust. La interfaz aún calcula indicadores y anticipa totales.
2. **Núcleo operativo.** Están disponibles los flujos habituales de miembros, membresías y acceso. Conviene probar una jornada completa en recepción, con desconexiones del lector y corrección de salidas olvidadas.
3. **Área comercial.** La fase 7 cubre ventas, devoluciones, lotes, proveedores, cálculo de utilidad y reversiones de caja. Los documentos actuales son comprobantes internos.
4. **Administración.** Completar permisos y trazabilidad. Las copias automáticas se intentan al primer arranque de cada día, en el mismo disco. Las bases y respaldos contienen datos personales sin cifrado de archivo.
5. **Deporte.** La fase 8 cubre la agenda, las rutinas semanales, el historial de mediciones y la vinculación de cuentas a fichas deportivas. La siguiente prioridad es reforzar permisos, auditoría y recuperación de información.
6. **Funciones avanzadas.** Funciona sin internet. Hay carnés QR, detección de inactividad, recordatorios internos, mapa de calor y estimación estadística agregada. Faltan fidelización con puntos, recompensas y referidos, y gestión multisucursal. Los avisos externos requieren elegir un canal. La huella y el torniquete requieren conocer el hardware. Para varios equipos simultáneos queda diseñar el servicio central con PostgreSQL y la sincronización local.

## Antes del uso comercial

Se probaron operaciones en bases temporales y lectura digital del QR. Quedan pruebas con periféricos, volumen de datos y jornadas reales, revisión de seguridad y restauraciones periódicas. El cliente todavía recibe todos los registros autorizados de una sesión. La paginación y las consultas agregadas en Rust son importantes antes de crecer.
