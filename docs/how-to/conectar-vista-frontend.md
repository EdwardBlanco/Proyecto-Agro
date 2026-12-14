# How-to — Conectar una Vista Frontend a `/api/v1`

## Reglas Obligatorias
1. **Un solo cliente HTTP:** todas las peticiones salen desde `frontend/src/services/api.js` (`apiGet`, `apiPost`, `apiPatch`, `apiDelete`). **Prohibido** importar `@supabase/supabase-js` o hacer `fetch` sueltos sin manejo de sesión.
2. **Cero fallbacks silenciosos:** si la API falla (`500`, timeout, `403`, `409`), propaga el error y muéstralo en la UI con botón **Reintentar**; nunca devuelvas datos ficticios ocultando el fallo.
3. **6 estados UI obligatorios** en toda vista (`SCR-001..SCR-014`):
   - `Loading` (skeleton/spinner)
   - `Empty` (mensaje claro + CTA)
   - `Error` (mensaje en español + botón Reintentar)
   - `Partial / Stale / Offline` (aviso visible si opera con cola offline)
   - `403` (acceso denegado por rol)
   - `401` (sesión expirada → limpieza y redirección a `/login`)
4. **Fechas en `America/Bogota`:** usa `formatDateTime`, `formatLocalDateBogota` y `getTodayBogotaIso` de `frontend/src/services/dates.js`. **Nunca** uses `new Date().toISOString().slice(0, 10)` para fechas locales.
5. **Responsive desde `320 px` (`4"`):** verifica la vista en ancho móvil con alto contraste solar (`RNF-08`, `RNF-12`).

## Pasos
1. Crea o actualiza el servicio en `frontend/src/services/<modulo>.service.js` llamando a `apiGet/apiPost/apiPatch/apiDelete`.
2. Conecta permisos de ruta y botones usando `canAccess(user, modulo)` y `canWrite(user, modulo)` de `frontend/src/services/permissions.js`.
3. Crea pruebas unitarias offline en `frontend/src/services/__tests__/<modulo>.service.spec.js` mockeando `globalThis.fetch` (cero llamadas de red reales).
4. Verifica desde `frontend/`:
   ```bash
   cd frontend
   npm test
   npm run build
   ```
