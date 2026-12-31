# PowerGym · Estado de la versión piloto

La aplicación admite SQLite local o un servidor PostgreSQL con sedes independientes y múltiples clientes Windows. Los 17 módulos del planteamiento inicial tienen interfaz y operaciones. La cobertura varía por módulo. Promociones y Comunicaciones son secciones adicionales.

## Revisión de los módulos originales

| Módulo | Disponible en develop | Pendiente o límite actual |
| --- | --- | --- |
| Panel general | Activos, ingresos y diferencia mensual, altas, vencimientos, aforo, afluencia y últimos accesos | Ampliar las comparaciones mensuales. Los ingresos por plan están en Reportes. |
| Miembros | Alta, edición, foto, un PDF, emergencia, observaciones, entrenador, historial, pagos, asistencia y carné | Gestionar varios documentos por miembro y facilitar la búsqueda dentro del selector de altas y renovaciones. |
| Membresías | Planes configurables, renovación anticipada, promociones, descuentos, congelación, abonos, familias, visitas y cancelación justificada | El titular gestiona el contrato familiar y el grupo comparte visitas. Falta gestionar cambios de integrantes durante la vigencia. |
| Control de acceso | Fase 10.1 con entrada y salida automáticas, aforo, protección por miembro, confirmación configurable de reingresos, cierre de visitas, correcciones auditadas, documento, QR, cámara persistente con reconexión, borrador de WhatsApp Web con QR y confirmación manual, código de tarjeta, avisos visuales y sonoros, recepción y quiosco | Validar el adjunto en una sesión real de WhatsApp Web y probar lectores reales, integrar huella y torniquete. El quiosco restringe la aplicación y deja Windows accesible. |
| Caja | Apertura, movimientos, medios de pago, arqueo, diferencias, historial y reversión administrativa de ingresos o egresos manuales | Validar cierres con operaciones reales. Las ventas se corrigen mediante devolución. |
| Ventas | Carrito con búsqueda, cobro, cambio, comprobante con detalle por lote, devoluciones totales o parciales y destino de las unidades | Los comprobantes antiguos sin detalle no admiten devolución automática. Falta validar impresoras físicas. |
| Inventario | Directorio de proveedores, saldos por lote, vencimientos, costos por entrada, compras desde caja, mínimos y ajustes. Primero salen los lotes vigentes más próximos a vencer. | Los saldos anteriores se agrupan en un lote inicial. Los ajustes manuales no calculan pérdidas. |
| Entrenadores | Ficha, especialidad, alumnos, agenda semanal de clases y sesiones individuales, detección de cruces y cancelación por fecha | La disponibilidad laboral es texto de referencia. No bloquea horas fuera del turno. |
| Rutinas | Editor por día, ejercicios reordenables, series, repeticiones, carga, descansos, notas, versiones e impresión | Las rutinas anteriores en texto se consultan e imprimen sin conversión. |
| Progreso físico | Ocho medidas opcionales, historial por alumno, gráfica y variación por medida. Acceso limitado por rol, permiso y asignación | La protección de los archivos y copias en disco sigue pendiente. |
| Clases | Sesiones semanales, cupos, reservas, cancelación y lista de espera con promoción automática | Hasta 12 semanas por serie. Las confirmaciones y cancelaciones dependen de las preferencias de contacto. |
| Equipamiento | Compra, costo, ubicación, estado, registro de intervención, próxima fecha y alerta | Separar preventivos y reparaciones en categorías y programar revisiones repetitivas. |
| Finanzas | Ventas netas, compras, costo de ventas, margen de productos, gastos, ingresos, flujo neto y utilidad estimada del mes | Depende de la calidad de los costos y gastos registrados. No incluye impuestos ni depreciación automática. |
| Reportes | Ingresos por plan, asistencia, mapa de calor, inactividad, vencimientos, estimación de renovaciones y CSV | Ampliar períodos comparables y validar la estimación con histórico real. |
| Usuarios y roles | Cuatro perfiles, permisos de acción por cuenta para recepción y entrenadores, cambio de contraseña, recuperación y restablecimiento administrativo | Los perfiles base son fijos. Las restricciones de acción mantienen la consulta del rol. |
| Configuración | Aforo, plazos de avisos, temas, movimiento reducido, respaldos protegidos, verificación, rotación y restauración | Pendiente automatizar el destino externo y el traslado a otro equipo. |
| Sucursales | Fase 13 con alta, edición, pausa, resumen mensual y actualización entre equipos. [Guía](CENTRAL.md) | La red requiere conexión al servicio. Sin membresías compartidas entre sedes ni fusión de bases. |
| Fidelización | Fase 12 con puntos, categorías, permanencia, referidos, canjes, vencimientos y compensaciones | Activar el programa y configurar el catálogo como administrador. Sin acreditación retroactiva. |
| Comunicaciones | Fase 11 con nueve reglas, plantillas editables, permisos de contacto, horarios, bandeja, historial y adaptador WhatsApp Cloud API | Validar con credenciales y plantillas aprobadas. Sin webhooks de entrega ni servicio con la aplicación cerrada. |
| Auditoría | Actor, fecha, acción, eventos de seguridad y comparación de cambios por registro | Los valores reservados se ocultan y los registros antiguos no tienen comparación retroactiva. |

## Fases y decisiones abiertas

1. **Fundamentos.** Tauri 2, Rust, SQLx, SQLite, React, TypeScript, Vite, Tailwind, Motion, Lucide, Zustand, TanStack Table y Recharts están en uso. Los diálogos usan Radix y componentes propios. La interfaz tiene barra personalizada, lateral plegable, temas, formularios guiados, avisos, Ctrl + K, F2, filtros y ordenación. La fase 10 añade menús contextuales, filtros combinables, carga inicial con esqueleto, perfiles con pestañas, búsqueda por teclado y protección ante cierres accidentales. Queda revisar la accesibilidad con lectores de pantalla. La lógica de escritura y autorización reside en Rust. La interfaz aún calcula indicadores y anticipa totales.
2. **Núcleo operativo.** Están disponibles los flujos habituales de miembros, membresías y acceso. Conviene probar una jornada completa en recepción, con desconexiones del lector y corrección de salidas olvidadas.
3. **Área comercial.** La fase 7 cubre ventas, devoluciones, lotes, proveedores, cálculo de utilidad y reversiones de caja. Los documentos actuales son comprobantes internos.
4. **Administración.** La fase 9 incorpora recuperación de cuentas, permisos y auditoría detallada. Los respaldos nuevos están cifrados para el perfil de Windows. La base activa y las copias antiguas siguen sin cifrado de archivo.
5. **Deporte.** La fase 8 cubre la agenda, las rutinas semanales, el historial de mediciones y la vinculación de cuentas a fichas deportivas.
6. **Funciones avanzadas.** Funciona sin internet. Hay carnés QR, detección de inactividad, recordatorios internos, mapa de calor y estimación estadística agregada. Hay fidelización con puntos, recompensas y referidos. Las sedes se administran desde el inicio de sesión. Los avisos externos utilizan WhatsApp con revisión manual o integración de Meta. La huella y el torniquete requieren conocer el hardware. El modo en red consulta cambios cada cinco segundos. El modo local funciona por separado.

## Fase 15 · Distribución y activación

Instalador NSIS por usuario, licencias locales temporales o permanentes y canal de actualizaciones firmado con instalación automática opcional. Consulta [COMERCIAL.md](COMERCIAL.md). Falta un certificado Authenticode de editor y validar una actualización entre dos versiones publicadas en una instalación independiente.

## Antes del uso comercial

Se probaron operaciones en bases temporales y lectura del QR por cámara simulada, permisos, recuperación y restauración. Quedan pruebas con periféricos, volumen de datos y jornadas reales, revisión de seguridad y restauraciones periódicas. La fase 14 incorpora paginación en el servidor para auditoría y accesos, agregados de asistencia, índices y adjuntos bajo demanda. La prueba con 40.000 movimientos históricos se describe en README.md. Queda medir la carga con grandes cantidades de socios, pagos y equipos concurrentes.
