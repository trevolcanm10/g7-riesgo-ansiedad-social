# Mensajes de aprobación para Evaluación y Usuarios

Los dos endpoints que el panel institucional necesita están en la rama
`feature/panel-integracion-servicios` (el **PR lo abre Renzo**, no este equipo).
Este archivo deja los dos mensajes listos para pegar, sin claves ni tokens.

Rama: <https://github.com/trevolcanm10/g7-riesgo-ansiedad-social/tree/feature/panel-integracion-servicios>

---

## A Denilson (dueño de Evaluación)

> Hola Denilson, el panel institucional necesita un endpoint nuevo en Evaluación:
> `POST /risk-evaluations/summary/counts`. Recibe `{"userIds":[...]}` (máximo 500) y
> devuelve **solo conteos por nivel de riesgo** (`BAJO`/`MEDIO`/`ALTO` y `total`), sin
> ids ni probabilidades individuales, y si hay menos de 5 estudiantes **con
> evaluación** responde `{"total":null,"suprimido":true,"conteos":null}`. Solo lo
> puede usar el personal institucional (estudiante → 403, sin token → 401) y **no
> depende de tu columna `shap_explanation`**.
>
> Los dos tocamos `riskEvaluation`: `RiskEvaluationController.ts`,
> `riskEvaluationRoutes.ts`, `RiskEvaluationRepository.ts`,
> `MySqlRiskEvaluationRepository.ts`, el caso de uso nuevo
> `GetRiskEvaluationCounts.ts`, `server.ts` y `openapi/risk-evaluation.yaml`.
>
> Un detalle para que no te sorprenda: el primer commit traía un resumen
> individual por estudiante y el segundo lo reemplazó por conteos agregados,
> porque para el panel no hace falta el dato individual y así el dato individual
> ni siquiera sale del servicio.
>
> ¿Lo revisas y me confirmas por escrito que estás de acuerdo? Y como tu
> trabajo de SHAP toca los mismos archivos, ¿coordinamos **un solo redespliegue**
> de Evaluación con tus cambios y los míos?
>
> La rama ya está subida: <https://github.com/trevolcanm10/g7-riesgo-ansiedad-social/tree/feature/panel-integracion-servicios>
> El PR lo abre Renzo.

---

## A Jordan (mantenimiento de Usuarios)

> Hola Jordan, el panel institucional necesita un endpoint nuevo en Usuarios:
> `GET /users/by-code/{code}`. Solo lo puede usar el personal institucional
> (estudiante → 403, sin token → 401) y devuelve únicamente `id` y `code`
> (404 si no existe, 400 si el código llega vacío). Sirve para guardar el
> `estudiante_id` de la atención sin leer la base de Usuarios.
>
> Los archivos que toco son `UserController.ts`, `userRoutes.ts`, el caso de uso
> nuevo `GetUserByCode.ts`, `server.ts` y `openapi/users.yaml`.
>
> ¿Me confirmas por escrito que estás de acuerdo con que entre en `users`?
>
> La rama ya está subida: <https://github.com/trevolcanm10/g7-riesgo-ansiedad-social/tree/feature/panel-integracion-servicios>
> El PR lo abre Renzo.
>
> Tres detalles menores por si quieres ajustarlos en tu revisión:
>
> 1. El endpoint resuelve el `id` por código **sin filtrar por rol**: la tabla
>    `users` no tiene columna de estado, así que devuelve el `id` de cualquier
>    usuario con ese código, incluido el personal. En `openapi/users.yaml` está
>    descrito como si fuera solo de estudiantes. Si prefieres, o bien filtramos
>    por rol, o bien ajusto la descripción del OpenAPI para que no prometa más
>    de lo que hace.
> 2. `openapi/users.yaml` no documenta el `500` de este endpoint (el
>    `risk-evaluation.yaml` sí lo documenta en su caso equivalente). Lo puedo
>    añadir si lo prefieres así.
> 3. `GET /users/by-code` sin código (sin sufijo) cae en la ruta `/:id` y
>    responde `400` en vez de `404`. Se arregla reordenando las rutas.
