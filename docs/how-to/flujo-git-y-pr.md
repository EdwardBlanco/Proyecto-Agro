# How-to — Flujo Git, Ramas, Commits y Pull Requests

## 1. Ramas
- `main`: rama estable de demo/producción (**prohibido push directo**).
- `develop`: rama de integración del equipo (**prohibido push directo**).
- Toda tarea se trabaja en una rama corta creada desde `develop` actualizado:
  ```bash
  git checkout develop
  git pull origin develop
  git checkout -b feature/ISSUE-003-endpoints-alertas
  ```
  Prefijos permitidos: `feature/ISSUE-xxx-...`, `fix/ISSUE-xxx-...`, `test/ISSUE-xxx-...`, `docs/...`, `chore/...`.

## 2. Commits Convencionales
Usa mensajes descriptivos referenciando el issue:
- Correcto: `feat(alertas): implementa GET y PATCH /api/v1/alertas [ISSUE-003]`
- Correcto: `test(predios): valida bloqueo 403 para operario_campo [ISSUE-006]`
- Incorrecto: `cambios`, `fix`, `avance`

## 3. Antes de Abrir tu Pull Request
1. Ejecuta y verifica en verde:
   ```bash
   cd backend && npm test
   cd ../frontend && npm test && npm run build
   ```
2. Confirma que no subiste archivos `.env`, secretos ni contraseñas en texto plano.
3. Abre el PR contra `develop` incluyendo:
   - `Closes #<numero-github-issue>`
   - Resumen de cambios y evidencia de pruebas (salida `backend` + `frontend` o captura UI).
   - Verificación del **DoD de 6 puntos** definido en [AGENTS.md](../../AGENTS.md).
4. **Revisión por pares:** el revisor debe descargar la rama y ejecutar pruebas localmente antes de aprobar.
