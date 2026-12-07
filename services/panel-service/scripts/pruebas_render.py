"""Pruebas de punta a punta del panel institucional contra el servicio desplegado.

Comprueba, sobre el servicio ya desplegado en Render, lo que el manual de
despliegue pide verificar: autenticacion (401), autorizacion (403), registro
de una atencion, estadisticas con la regla de privacidad k=5 e informe CSV.

Uso:
    set PANEL_URL=https://tu-panel.onrender.com
    set EMAIL_PERSONAL=personal@ejemplo.com
    set PASSWORD_PERSONAL=...
    set EMAIL_ESTUDIANTE=estudiante@ejemplo.com
    set PASSWORD_ESTUDIANTE=...

    .venv\Scripts\python.exe scripts\pruebas_render.py

Los argumentos tienen prioridad sobre las variables de entorno:
    .venv\Scripts\python.exe scripts\pruebas_render.py --panel-url https://tu-panel.onrender.com

El JWT_SECRET se toma del entorno o, si no esta, del archivo .env del servicio.
El script nunca imprime tokens ni el secreto.

Las credenciales de Usuarios son opcionales. Si no se dan, los dos pasos de
inicio de sesion se omiten y los tokens se firman con el JWT_SECRET, que es
justo lo que acepta el panel; el resto de comprobaciones no cambia.

Al terminar muestra las sentencias SQL para borrar los datos de prueba; no las
ejecuta.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

RAIZ_SERVICIO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ_SERVICIO))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(RAIZ_SERVICIO / ".env")

import jwt  # noqa: E402

USERS_URL_POR_DEFECTO = "https://g7-riesgo-ansiedad-users.onrender.com"
TIMEOUT_SEGUNDOS = 90
# El plan gratuito de Render duerme el servicio: la primera peticion puede
# agotar el tiempo de espera o devolver 502/503 mientras la instancia
# despierta. Por eso se reintenta antes de dar por fallida una comprobacion.
REINTENTOS = 3
ESPERA_REINTENTO_SEGUNDOS = 20
CODIGOS_REINTENTABLES = (0, 502, 503, 504)
MINIMO_GRUPO = 5
PREFIJO_PRUEBA = "PRUEBA-"

# Los siete indicadores que el modelo de agrupamiento necesita: con menos, el
# panel registra la atencion pero no le asigna cluster.
INDICADORES = {
    "phq9": 8,
    "gad7": 6,
    "online_stress": 6,
    "financial_stress": 5,
    "exercise_freq": 3,
    "social_activity": 6,
    "sleep_hours": 7,
}

# Dos grupos de prueba: uno por debajo del minimo (debe quedar oculto) y otro
# por encima (debe poder publicarse).
TIPO_GRUPO_PEQUENO = "emergencia"
TIPO_GRUPO_VISIBLE = "derivacion"
CUANTIDAD_GRUPO_PEQUENO = 4
CUANTIDAD_GRUPO_VISIBLE = 6

MODALIDADES = ("presencial", "virtual", "telefonica", "correo")
TIPOS_ATENCION = ("orientacion", "seguimiento", "derivacion", "evaluacion", "emergencia")


class FalloPrueba(Exception):
    """Error de uso del script (falta una variable o una URL)."""


def peticion(
    url: str,
    metodo: str = "GET",
    cuerpo: dict | None = None,
    token: str | None = None,
    timeout: int = TIMEOUT_SEGUNDOS,
    reintentos: int = REINTENTOS,
) -> tuple[int, bytes, dict]:
    """Llama a una URL y devuelve (codigo, cuerpo, cabeceras) sin fallar por HTTP.

    Si la respuesta es 502, 503 o 504, o si la llamada no llega a completarse,
    se reintenta: el plan gratuito de Render duerme el servicio y la primera
    peticion puede fallar mientras la instancia despierta.
    """
    datos = None
    cabeceras = {"Accept": "application/json"}
    if cuerpo is not None:
        datos = json.dumps(cuerpo).encode("utf-8")
        cabeceras["Content-Type"] = "application/json"
    if token:
        cabeceras["Authorization"] = f"Bearer {token}"

    llamada = urllib.request.Request(url, data=datos, headers=cabeceras, method=metodo)
    intentos = max(1, reintentos)
    ultimo_error: Exception | None = None

    for intento in range(1, intentos + 1):
        codigo = 0
        cuerpo_respuesta = b""
        cabeceras_respuesta: dict = {}
        try:
            with urllib.request.urlopen(llamada, timeout=timeout) as respuesta:
                codigo = respuesta.status
                cuerpo_respuesta = respuesta.read()
                cabeceras_respuesta = dict(respuesta.headers)
        except urllib.error.HTTPError as error:
            codigo = error.code
            cuerpo_respuesta = error.read()
            cabeceras_respuesta = dict(error.headers)
        except urllib.error.URLError as error:
            ultimo_error = error

        if codigo not in CODIGOS_REINTENTABLES or intento == intentos:
            if codigo == 0 and ultimo_error is not None:
                raise FalloPrueba(
                    f"No se pudo contactar con {url}: {ultimo_error.reason}"
                ) from ultimo_error
            return codigo, cuerpo_respuesta, cabeceras_respuesta

        print(
            f"    [reintento {intento}/{intentos}] {codigo or 'sin respuesta'} en {url}; "
            f"se espera {ESPERA_REINTENTO_SEGUNDOS} s"
        )
        time.sleep(ESPERA_REINTENTO_SEGUNDOS)

    raise FalloPrueba(f"No se pudo contactar con {url}")


def como_json(datos: bytes) -> dict | None:
    """Interpreta la respuesta como objeto JSON, o None si no lo es."""
    if not datos:
        return None
    try:
        return json.loads(datos.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None


def firmar_token(secreto: str, rol: str, user_id: int, con_exp: bool = True) -> str:
    """Firma un token con el mismo formato que usa el servicio de Usuarios."""
    contenido: dict[str, object] = {"userId": user_id, "role": rol}
    if con_exp:
        contenido["exp"] = int(
            (datetime.now(timezone.utc) + timedelta(hours=1)).timestamp()
        )
    return jwt.encode(contenido, secreto, algorithm="HS256")


def fecha_de_prueba() -> str:
    """Fecha de la atención: nunca futura ni con más de un año de antigüedad."""
    momento = datetime.now(timezone.utc) - timedelta(days=2)
    return momento.replace(tzinfo=None).isoformat(timespec="seconds")


def cuerpo_atencion(codigo: str, tipo: str, modalidad: str) -> dict:
    """Arma el cuerpo valido de POST /api/panel/atencion."""
    return {
        "estudiante_codigo": codigo,
        "modalidad": modalidad,
        "tipo": tipo,
        "fecha_atencion": fecha_de_prueba(),
        "indicadores": dict(INDICADORES),
        "seguimiento_requerido": False,
    }


class Informe:
    """Acumula el resultado de cada comprobacion y lo muestra al final."""

    def __init__(self) -> None:
        self.resultados: list[tuple[int, str, str, str, bool, bool]] = []

    def registrar(
        self,
        numero: int,
        paso: str,
        esperado: str,
        real: str,
        ok: bool,
        omitido: bool = False,
    ) -> None:
        self.resultados.append((numero, paso, esperado, real, ok, omitido))
        marca = "OMITIDO" if omitido else ("OK" if ok else "FALLA")
        print(f"  [{marca}] {numero}. {paso}")
        print(f"          esperado: {esperado}")
        print(f"          real:     {real}")

    def imprimir_resumen(self) -> int:
        evaluadas = [resultado for resultado in self.resultados if not resultado[5]]
        correctas = sum(1 for resultado in evaluadas if resultado[4])
        total = len(evaluadas)
        omitidas = len(self.resultados) - total
        print("")
        print("Resumen de comprobaciones")
        print(f"{'#':>3}  {'paso':<52} {'resultado'}")
        for numero, paso, _esperado, real, ok, omitido in self.resultados:
            marca = "OMITIDO" if omitido else ("OK" if ok else "FALLA")
            print(f"{numero:>3}  {paso[:52]:<52} {marca}  {real[:60]}")
        print("")
        print(f"{correctas}/{total} comprobaciones correctas.")
        if omitidas:
            print(f"{omitidas} comprobacion(es) omitidas por falta de credenciales.")
        return correctas - total


def simular(panel_url: str, users_url: str) -> None:
    """Muestra lo que se haria, sin llamar a ningun servicio."""
    print("Simulacion (no se llama a ningun servicio):")
    print(f"  panel:  {panel_url or '(falta PANEL_URL)'}")
    print(f"  usuarios: {users_url}")
    print("")
    for numero, paso in enumerate(
        [
            "GET /api/panel/health responde OK",
            "login del personal en Usuarios",
            "login del estudiante en Usuarios",
            "peticion sin token responde 401",
            "peticion con token de estudiante responde 403",
            "token sin exp responde 401",
            "token firmado con otro secreto responde 401",
            "registro de atenciones responde 201 con cluster",
            "registro con token de estudiante responde 403",
            "estadisticas respetan la regla k=5",
            "informe CSV sin grupos pequenos",
        ],
        start=1,
    ):
        print(f"  {numero:>3}. {paso}")


def ejecutar(argumentos: argparse.Namespace) -> int:
    """Corre las comprobaciones y devuelve el numero de fallos."""
    panel_url = (argumentos.panel_url or "").rstrip("/")
    users_url = (argumentos.users_url or os.environ.get("USERS_URL") or USERS_URL_POR_DEFECTO).rstrip("/")

    if argumentos.simular:
        simular(panel_url, users_url)
        return 0

    faltantes = []
    if not panel_url:
        faltantes.append("PANEL_URL (o --panel-url)")
    if faltantes:
        raise FalloPrueba("Faltan estos datos: " + ", ".join(faltantes))

    secreto = argumentos.jwt_secret or os.environ.get("JWT_SECRET") or ""
    if not secreto:
        raise FalloPrueba(
            "Falta el JWT_SECRET: define la variable de entorno o completa el .env del servicio."
        )

    base_panel = f"{panel_url}/api/panel"
    informe = Informe()
    marca = str(int(datetime.now(timezone.utc).timestamp()))

    print(f"Panel:   {base_panel}")
    print(f"Usuarios: {users_url}")
    print("")

    # 1. Health del servicio desplegado.
    codigo, datos, _ = peticion(f"{base_panel}/health")
    cuerpo = como_json(datos) or {}
    ok = (
        codigo == 200
        and cuerpo.get("status") == "OK"
        and cuerpo.get("database") == "OK"
    )
    informe.registrar(
        1,
        "GET /api/panel/health",
        '200 con status OK y database OK',
        f"{codigo} {json.dumps(cuerpo, ensure_ascii=False)[:120]}",
        ok,
    )

    # 2. Login del personal institucional. Sin credenciales se firma el token
    #    con el mismo secreto que usa el servicio de usuarios.
    if argumentos.email_personal and argumentos.password_personal:
        codigo, datos, _ = peticion(
            f"{users_url}/users/login",
            "POST",
            {"email": argumentos.email_personal, "password": argumentos.password_personal},
        )
        cuerpo = como_json(datos) or {}
        token_personal = cuerpo.get("accessToken")
        ok = codigo == 200 and isinstance(token_personal, str) and token_personal
        informe.registrar(
            2,
            "login del personal en Usuarios",
            "200 con accessToken",
            f"{codigo} accessToken={'si' if token_personal else 'no'}",
            bool(ok),
        )
    else:
        token_personal = firmar_token(secreto, "PERSONAL_UNAYOE", 1)
        informe.registrar(
            2,
            "login del personal en Usuarios",
            "200 con accessToken",
            "omitido: sin credenciales, el token se firma localmente",
            True,
            omitido=True,
        )

    # 3. Login de un estudiante. Sin credenciales se firma el token con el
    #    mismo secreto que usa el servicio de usuarios.
    if argumentos.email_estudiante and argumentos.password_estudiante:
        codigo, datos, _ = peticion(
            f"{users_url}/users/login",
            "POST",
            {"email": argumentos.email_estudiante, "password": argumentos.password_estudiante},
        )
        cuerpo = como_json(datos) or {}
        token_estudiante = cuerpo.get("accessToken")
        ok = codigo == 200 and isinstance(token_estudiante, str) and token_estudiante
        informe.registrar(
            3,
            "login del estudiante en Usuarios",
            "200 con accessToken",
            f"{codigo} accessToken={'si' if token_estudiante else 'no'}",
            bool(ok),
        )
    else:
        token_estudiante = firmar_token(secreto, "ESTUDIANTE", 2)
        informe.registrar(
            3,
            "login del estudiante en Usuarios",
            "200 con accessToken",
            "omitido: sin credenciales, el token se firma localmente",
            True,
            omitido=True,
        )

    if not token_personal or not token_estudiante:
        print("")
        print("Sin los dos tokens no se pueden seguir las comprobaciones de autorizacion.")
        return informe.imprimir_resumen()

    # 4. Sin token.
    codigo, _, _ = peticion(f"{base_panel}/atenciones")
    informe.registrar(
        4,
        "GET /api/panel/atenciones sin token",
        "401",
        str(codigo),
        codigo == 401,
    )

    # 5. Token de estudiante.
    codigo, _, _ = peticion(f"{base_panel}/atenciones", token=token_estudiante)
    informe.registrar(
        5,
        "GET /api/panel/atenciones con token de estudiante",
        "403",
        str(codigo),
        codigo == 403,
    )

    # 6. Token sin exp.
    token_sin_exp = firmar_token(secreto, "PERSONAL_UNAYOE", 1, con_exp=False)
    codigo, _, _ = peticion(f"{base_panel}/atenciones", token=token_sin_exp)
    informe.registrar(
        6,
        "peticion con token sin exp",
        "401",
        str(codigo),
        codigo == 401,
    )

    # 7. Token firmado con otro secreto.
    token_ajeno = firmar_token("secreto-que-no-es-el-del-servicio", "PERSONAL_UNAYOE", 1)
    codigo, _, _ = peticion(f"{base_panel}/atenciones", token=token_ajeno)
    informe.registrar(
        7,
        "peticion con token firmado con otro secreto",
        "401",
        str(codigo),
        codigo == 401,
    )

    # 8. Registro de atenciones: un grupo por debajo del minimo y otro por encima.
    creadas = 0
    con_cluster = 0
    codigos: list[str] = []
    grupos = [(TIPO_GRUPO_PEQUENO, CUANTIDAD_GRUPO_PEQUENO), (TIPO_GRUPO_VISIBLE, CUANTIDAD_GRUPO_VISIBLE)]
    for tipo, cantidad in grupos:
        for indice in range(cantidad):
            codigo_estudiante = f"{PREFIJO_PRUEBA}{marca}-{tipo[:3]}{indice:02d}"
            codigos.append(codigo_estudiante)
            cuerpo = cuerpo_atencion(
                codigo_estudiante,
                tipo,
                MODALIDADES[indice % len(MODALIDADES)],
            )
            codigo, datos, _ = peticion(
                f"{base_panel}/atencion", "POST", cuerpo, token=token_personal
            )
            respuesta = como_json(datos) or {}
            if codigo == 201:
                creadas += 1
            if respuesta.get("cluster_id") is not None:
                con_cluster += 1

    total_esperado = CUANTIDAD_GRUPO_PEQUENO + CUANTIDAD_GRUPO_VISIBLE
    ok = creadas == total_esperado and con_cluster == total_esperado
    informe.registrar(
        8,
        "POST /api/panel/atencion con el personal",
        f"{total_esperado} respuestas 201 con cluster_id",
        f"{creadas}/{total_esperado} con 201, {con_cluster}/{total_esperado} con cluster_id",
        ok,
    )

    # 9. Registro con token de estudiante.
    codigo, _, _ = peticion(
        f"{base_panel}/atencion",
        "POST",
        cuerpo_atencion(f"{PREFIJO_PRUEBA}{marca}-est", TIPO_GRUPO_VISIBLE, "presencial"),
        token=token_estudiante,
    )
    informe.registrar(
        9,
        "POST /api/panel/atencion con token de estudiante",
        "403",
        str(codigo),
        codigo == 403,
    )

    # 10. Estadisticas: la regla k=5 no deja pasar ningun grupo pequeno.
    codigo, datos, _ = peticion(f"{base_panel}/estadisticas", token=token_personal)
    cuerpo = como_json(datos) or {}
    grupos_pequenos = []
    for valor in cuerpo.values():
        if not isinstance(valor, list):
            continue
        for entrada in valor:
            if isinstance(entrada, dict) and isinstance(entrada.get("n"), int):
                if entrada["n"] < MINIMO_GRUPO:
                    grupos_pequenos.append(entrada)
    minimo = cuerpo.get("minimo_grupo_publicable")
    omitidos = cuerpo.get("grupos_omitidos")
    ok = (
        codigo == 200
        and minimo == MINIMO_GRUPO
        and isinstance(omitidos, bool)
        and not grupos_pequenos
    )
    informe.registrar(
        10,
        "GET /api/panel/estadisticas con la regla k=5",
        f"200, minimo_grupo_publicable={MINIMO_GRUPO} y ningun grupo visible con n<{MINIMO_GRUPO}",
        f"{codigo}, minimo={minimo}, grupos_omitidos={omitidos}, grupos pequenos publicados={len(grupos_pequenos)}",
        ok,
    )

    # 11. Informe CSV: el archivo no expone grupos pequenos.
    codigo, datos, cabeceras = peticion(f"{base_panel}/informe", token=token_personal)
    tipo_contenido = cabeceras.get("Content-Type", "")
    con_bom = datos.startswith(b"\xef\xbb\xbf")
    texto = datos.decode("utf-8-sig", errors="replace")
    filas = list(csv.reader(io.StringIO(texto)))
    cabecera = filas[0] if filas else []
    indice_cantidad = cabecera.index("total_atenciones") if "total_atenciones" in cabecera else 2
    filas_datos = [fila for fila in filas[1:] if fila and fila[0] != "TOTAL"]
    grupos_pequenos_csv = []
    for fila in filas_datos:
        if len(fila) <= indice_cantidad:
            continue
        valor = fila[indice_cantidad].strip()
        if valor.isdigit() and int(valor) < MINIMO_GRUPO:
            grupos_pequenos_csv.append(fila)
    ok = (
        codigo == 200
        and tipo_contenido == "text/csv; charset=utf-8"
        and con_bom
        and not grupos_pequenos_csv
    )
    informe.registrar(
        11,
        "GET /api/panel/informe",
        '200 con Content-Type "text/csv; charset=utf-8" y sin grupos pequenos',
        f"{codigo}, content-type={tipo_contenido!r}, bom={con_bom}, filas={len(filas_datos)}, grupos pequenos={len(grupos_pequenos_csv)}",
        ok,
    )

    fallos = informe.imprimir_resumen()

    print("Datos de prueba creados:")
    for codigo_estudiante in codigos:
        print(f"  {codigo_estudiante}")
    print("")
    print("Para borrarlos (una sentencia por vez) en la base del panel:")
    print(f"  DELETE FROM atenciones WHERE estudiante_codigo LIKE '{PREFIJO_PRUEBA}%';")
    return fallos


def main() -> int:
    """Punto de entrada del guion de pruebas."""
    analizador = argparse.ArgumentParser(
        description="Pruebas de punta a punta del panel institucional contra el servicio desplegado.",
        add_help=False,
    )
    analizador.add_argument(
        "-h", "--help", "--ayuda", action="help", help="Muestra esta ayuda y termina."
    )
    analizador.add_argument("--panel-url", default=os.environ.get("PANEL_URL"), help="URL publica del panel en Render.")
    analizador.add_argument("--users-url", default=os.environ.get("USERS_URL"), help=f"URL publica del servicio de Usuarios (por defecto {USERS_URL_POR_DEFECTO}).")
    analizador.add_argument("--email-personal", default=os.environ.get("EMAIL_PERSONAL"), help="Correo del personal institucional; opcional.")
    analizador.add_argument("--password-personal", default=os.environ.get("PASSWORD_PERSONAL"), help="Clave del personal institucional; opcional.")
    analizador.add_argument("--email-estudiante", default=os.environ.get("EMAIL_ESTUDIANTE"), help="Correo del estudiante; opcional.")
    analizador.add_argument("--password-estudiante", default=os.environ.get("PASSWORD_ESTUDIANTE"), help="Clave del estudiante; opcional.")
    analizador.add_argument("--jwt-secret", default=os.environ.get("JWT_SECRET"), help="Secreto con el que firman los tokens; si falta, se toma del .env del servicio.")
    analizador.add_argument("--simular", action="store_true", help="Muestra las comprobaciones sin llamar a ningun servicio.")
    argumentos = analizador.parse_args()

    try:
        return ejecutar(argumentos)
    except FalloPrueba as error:
        print(f"Error: {error}")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
