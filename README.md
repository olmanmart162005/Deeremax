# Deeremax Web App

Aplicacion web profesional para control de empaque y rendimiento por productor, basada en el flujo de tu Excel semanal.

## Funcionalidades incluidas

- Login con Supabase Auth (registro e inicio de sesion)
- Productores con historial de reportes semanales
- Carga diaria con fecha automatica
- Calculo de rendimiento por Americana y Hindu
- Reportes por rango: semanal, mensual y todos
- Edicion y eliminacion de dias cargados
- Eliminacion de semanas completas
- Impresion y exportacion PDF, Excel, Imagen y CSV
- Diseño responsive con branding DeereMax

## Stack tecnologico

- React + TypeScript + Vite
- Supabase (Auth + Postgres)
- React Query
- date-fns

## Configuracion

1. Instala dependencias:

```bash
npm install
```

2. Crea el archivo `.env` copiando `.env.example`.

3. En Supabase SQL Editor ejecuta el script:

`supabase/schema.sql`

Eso crea tablas, indices, RLS y carga los productores iniciales.

4. Levanta el proyecto:

```bash
npm run dev
```

## Estructura de datos

- `producers`: catalogo de productores
- `weekly_reports`: cabecera de semana por productor
- `daily_entries`: detalle diario dentro de cada semana

## Logica de rendimiento

- Total cajas Americana = A-4kg + A-5kg + A-7kg
- Total cajas Hindu = H-4kg + H-5kg + H-7kg
- Rendimiento A = Total cajas Americana / Cestas A
- Rendimiento H = Total cajas Hindu / Cestas H

## Notas de uso

- Si registras el mismo dia dentro de la misma semana, se actualiza el registro existente.
- El filtro semanal muestra la semana actual automaticamente.
- El boton de imprimir usa la vista filtrada activa.

## Huella y Face ID (Passkeys)

La app ya trae el registro (Configuración y Centro de Seguridad) y el acceso desde el login. El botón del login aparece
solo cuando Passkeys está activo en Supabase → Authentication → Passkeys, con estos valores:

- Relying Party Name: `DeereMax`
- Relying Party ID: `deeremax.vercel.app`
- Orígenes: `https://deeremax.vercel.app`

Las huellas quedan ligadas a ese dominio: si cambia, cada persona tiene que registrar la suya de nuevo.

## Logotipo sin fondo

`public/logo-deeremax-transparente.webp` sale del logotipo oficial con `python scripts/generar-logo-transparente.py`
(solo quita el fondo blanco). Se usa en la pantalla de carga y en el login.

## Recuperación de contraseña

En Supabase → Authentication → URL Configuration: Site URL `https://deeremax.vercel.app` y Redirect URL
`https://deeremax.vercel.app/**`. Con el valor de fábrica (`localhost:3000`) el enlace del correo no abre.

## Entrada con huella y cierre por inactividad

- Una cuenta sin huella debe activarla al entrar; después la app vuelve al login para entrar con ella.
- Donde ya funcionó, el login pide la huella directamente. La contraseña queda como respaldo ("No puedo usar mi huella").
- La sesión se cierra a los 15 minutos sin uso (`src/services/inactividad.ts`), también si la app estaba cerrada.
