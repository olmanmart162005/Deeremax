# DeereMax · Informe de auditoría, seguridad y rediseño (29-nov-2026)

Rama: `auditoria/seguridad-rediseno-navidad-2026` (local, sin push ni despliegue).

## 1. Hallazgos iniciales

| # | Severidad | Hallazgo | Ubicación |
|---|-----------|----------|-----------|
| C1 | **Crítico** | Cualquier persona sin iniciar sesión podía leer **63 productores, 301 reportes y 1.731 registros diarios** (verificado en vivo con la clave pública). El RPC del reporte general también respondía a anónimos. | RLS de `productores`, `reportes`, `detalle_reporte` |
| C2 | **Crítico** | Acceso sin autenticación: con contraseña `123456` y un correo que contuviera "olman", "ervin" o "juancarlos" la app entraba como ese usuario (Super Admin incluido). El código está en un repositorio **público**. | `App.tsx` (login) |
| C3 | **Crítico** | Escalada de privilegios: el rol se calculaba en el navegador por el correo (`includes('olman')` → Super Admin) y `perfiles_usuario` permitía `UPDATE USING (true)` / `INSERT WITH CHECK (... or true)`: cualquier usuario podía darse Super Admin. El registro público está abierto. | `permisos.ts`, `foto_usuarios_proveedores.sql` |
| C4 | **Crítico** | Biometría simulada: el "desbloqueo biométrico" creaba un usuario local (`user_active_bio`) sin sesión real ni validación del challenge en servidor. | `BiometricUnlockView`, `webauthn.ts` |
| A1 | Alto | `auditoria_eventos` aceptaba inserciones de `anon` y permitía suplantar `usuario_id`. | `auditoria.sql` |
| A2 | Alto | Funciones `SECURITY DEFINER` sin `search_path` fijo; `es_super_admin(uuid)` permitía consultar el rol de otros. | `webauthn_and_rbac.sql` |
| A3 | Alto | Storage `avatars`: cualquier autenticado podía reemplazar o borrar fotos ajenas; se admitía SVG (XSS). | `foto_usuarios_proveedores.sql` |
| A4 | Alto | Usuarios, notificaciones y productores **ficticios** mostrados como reales (fallbacks en `localStorage`). | `usuarios.ts`, `notificaciones.ts`, `App.tsx` |
| A5 | Alto | 30 vulnerabilidades en dependencias (11 altas: vite, react-router, xlsx sin parche, sharp…). | `package.json` |
| M1 | Medio | CSV sin escape de comillas ni neutralización de fórmulas (CSV injection). | `exporters.ts` |
| M2 | Medio | Dashboard: filtro "Hoy" nunca coincidía (comparaba `fecha_inicio` semanal); "Últimos 7 días" mostraba la semana; rendimiento promedio `(A+H)/2` subestimaba a la mitad a quien envía una sola variedad; métrica "Protección y accesos" inventada (3 ó 1). | `App.tsx` |
| M3 | Medio | Historial truncable: consulta sin paginación (límite de 1000 filas de PostgREST). | `App.tsx` |
| M4 | Medio | Tailwind en `darkMode: media`: con el SO en oscuro y la app en claro aparecían textos invisibles. | `tailwind.config.js` |
| M5 | Medio | `App` se re-renderizaba entero cada segundo (reloj); el splash reiniciaba su efecto. | `App.tsx`, `SplashScreen.tsx` |
| M6 | Medio | Sin recuperación de contraseña; "Recordar mi sesión" no hacía nada; cambio de contraseña sin pedir la actual. | Login / Seguridad |
| B1 | Bajo | Bundle único de 2.997 KB (862 KB gzip). | build |
| I1 | Info | Repositorio público en GitHub; `.env` nunca fue commiteado (correcto). No se hallaron claves `service_role`. | — |

## 2. Correcciones aplicadas

| Vulnerabilidad | Solución | Verificación |
|---|---|---|
| C1 | Migración `supabase/migrations/20261129_seguridad_integral.sql`: elimina todas las políticas previas, RLS por rol con funciones `dm_*`, `REVOKE` total a `anon`, RPC sin acceso anónimo. | `npm run verificar:seguridad` (hoy 5 FALLAS: **pendiente aplicar la migración**). `supabase/tests/verificar_rls.sql` suplanta a cada rol y revierte todo. |
| C2 | Login exclusivamente con Supabase Auth; eliminados usuarios simulados y fallback demo. | E2E: "el antiguo bypass 123456 ya no funciona" ✔ |
| C3 | Rol solo desde BD; trigger `dm_proteger_perfil` impide cambiar rol/estado salvo Super Admin y evita quedarse sin Super Admin; usuarios nuevos quedan `Pendiente` (sin acceso). | Unitarias + E2E ✔; `verificar_rls.sql` prueba la auto-asignación. |
| C4 | Passkeys oficiales de Supabase Auth (challenge emitido y validado por el servidor, ligado al usuario, revocable). Si el servidor no lo habilita, la UI lo dice; no se simula. | Manual pendiente (requiere habilitar Passkeys). |
| A1 | Trigger `dm_auditoria_sellar` fija `usuario_id/email` del JWT; sin UPDATE/DELETE; solo autenticados. | `verificar_rls.sql` |
| A2 | `search_path = ''`, funciones antiguas solo responden por `auth.uid()`, `REVOKE` a anon. | Revisión SQL |
| A3 | Políticas por carpeta (`usuarios/<uid>`, `productores/` solo escritura autorizada); SVG eliminado en bucket, validación y URLs remotas (solo https). | Revisión |
| A4 | Eliminados datos ficticios; estados vacíos reales. | E2E |
| A5 | `npm update`, eliminadas dependencias sin uso (`react-router-dom`, `clsx`, `html-to-image`, `xlsx`), `sharp` 0.35. **30 → 6 moderadas** (solo herramientas de build y `uuid` interno de exceljs, ruta vulnerable no usada). | `npm audit` |
| M1 | `escaparCeldaCsv` (RFC 4180 + prefijo `'` para `= + - @`). Excel con exceljs (texto, nunca fórmula). | Unitarias ✔ |
| Cabeceras | CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy en `netlify.toml` y `vercel.json`. | Build de producción servida con la CSP: 0 violaciones ✔ |
| **Hallado durante el rediseño** | `includes('super')` convertía "Supervisor" en Super Admin (en TS **y** en la migración SQL). Corregido en ambos antes de aplicar nada. | Prueba de regresión ✔ |

## 3. Funcionalidades reparadas
- Dashboard calculado sobre la fecha real de cada captura; comparaciones contra **el mismo tramo** del período anterior; rendimiento ponderado (cajas ÷ cestas).
- Paginación del historial global; validación de captura (vacía, futura, fuera de la semana editada, rangos); errores visibles al exportar y auditoría de exportaciones del reporte individual.
- Búsqueda de productores por finca/sector; permisos de borrado coherentes con RLS.
- Recuperación de contraseña (PKCE), "Recordar mi sesión" real, cambio de contraseña con reautenticación, pantalla de "Acceso pendiente" y de cuenta desactivada.
- Gestión de usuarios: crear vía Edge Function `admin-usuarios` (service role solo en servidor), editar y desactivar (ya no se eliminan cuentas).

## 4. Rediseño
- Sistema de diseño `src/styles/design-system.css` con la paleta oficial (#27852B, #145C27, #103D20, #E3C52B, #64748B) y dos temas diseñados: claro cálido y grafito verde (no invertido). Tokens heredados de `index.css` redirigidos a la paleta.
- Menú lateral por categorías (General, Operaciones, Análisis, Administración) según rol, perfil y "Cerrar sesión" fijos al pie con área segura.
- Dashboard ejecutivo con 6 tarjetas interactivas, cada una con su propio panel: Productores (búsqueda, filtro, tabla, acceso al historial), Producción (semanas, productor, variedad, registros), Capturas (reportes del período, últimas capturas), Rendimiento (evolución, explicación del cálculo, ranking), Producción acumulada y Actividad (auditoría real).
- Nuevas vistas reales: **Historial** (todas las semanas con filtros) y **Configuración** (tema, nieve, sesión).
- Tablas que se convierten en tarjetas en móvil; formularios de captura agrupados; modales como hoja inferior en teléfonos; skeletons y estados vacíos.

## 5. Temporada navideña
Capa temporal (`src/lib/temporada.ts`, `src/styles/navidad.css`): activa del **2026-12-01 al 2026-12-31 en hora de Honduras** (`America/Tegucigalpa`), se re-evalúa cada minuto y se apaga sola el 1-ene-2027 sin recargar. Elementos: banner discreto ocultable, destellos dorados, guirnalda mínima en el encabezado, estrella en el splash, iluminación suave en el login, nieve ligera (≤36 partículas, `pointer-events: none`, pausa con pestaña oculta, respeta `prefers-reduced-motion`, desactivable). Vista previa solo en desarrollo: `?navidad=1`.

## 6. Rendimiento
| | Antes | Después |
|---|---|---|
| Chunk principal | 2.997 KB (862 KB gzip) | 793 KB (230 KB gzip) |
| exceljs / jspdf / html2canvas | en carga inicial | bajo demanda al exportar |
| Dashboard + gráficos | en carga inicial | chunk diferido |
| Re-render global | cada 1 s | solo el reloj |

## 7. Pruebas
- **Unitarias (Vitest)**: 22/22 — `npm test`.
- **E2E (Playwright, datos sintéticos, Supabase simulado)**: 28/28 — `npm run test:e2e` con `npm run dev` activo. Cubre auth, bypass, persistencia, logout, roles, datos de tarjetas, drawers, validaciones, 360×800 / 390×844 / 412×915 / 430×932 / 768×1024 / 1366×768 / 1920×1080, temas y temporada.
- **Build**: `npm run build` ✔ · TypeScript ✔ · Lint: 11 errores restantes, todos de reglas de estilo del compilador de React preexistentes (eran 21).
- **No ejecutadas** (sin credenciales/acceso): login real de los 3 usuarios, RLS en la BD real, Edge Function, passkeys reales, envío de correos.

## 8. Pendientes que requieren intervención manual
1. Ejecutar `supabase/migrations/00_diagnostico_previo.sql`, revisar roles, luego `20261129_seguridad_integral.sql`, luego `supabase/tests/verificar_rls.sql` (todo "OK").
2. Supabase → Authentication: **desactivar el registro público** (`Allow new users to sign up`), opcionalmente habilitar **Passkeys**, y agregar las URLs de redirección (producción y `http://127.0.0.1:5173`).
3. `supabase functions deploy admin-usuarios` y `supabase secrets set ALLOWED_ORIGINS=...`.
4. Ejecutar `npm run verificar:seguridad`: debe quedar sin fallas.
5. Probar manualmente con las cuentas reales de Olman, Ervin y Juan Carlos; luego revisar la rama y desplegar.

## 9. Activar la huella / Face ID (Passkeys)
La huella usa Passkeys de Supabase Auth. Estado actual del proyecto: `passkeys_enabled: false`, por eso no funciona.
1. Supabase Dashboard → **Authentication → Passkeys** → activar.
2. **Relying Party ID**: el dominio de producción sin `https://`, sin puerto ni ruta (ej. `deeremax.netlify.app`). Cambiarlo después invalida las huellas registradas.
3. **Orígenes permitidos**: `https://<dominio de producción>` y, para pruebas locales, `http://localhost:5173` (las direcciones IP como `127.0.0.1` no funcionan con WebAuthn).
4. Si el plan gratuito no aplica el cambio, modificar y guardar otro ajuste de Auth y volver a guardar (reporte conocido de la comunidad).
5. Cada usuario entra una vez con contraseña y registra su dispositivo en **Centro de Seguridad → Vincular este dispositivo**. Las huellas del sistema anterior no son válidas (no se verificaban en servidor).
