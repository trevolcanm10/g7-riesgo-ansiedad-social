"""Pruebas del script de esquema (``scripts/init_db.py``)."""

from __future__ import annotations

import sys
from pathlib import Path

import sqlalchemy
from sqlalchemy import create_engine

RAIZ_SERVICIO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ_SERVICIO / "scripts"))

import init_db  # noqa: E402


def test_el_motor_del_esquema_usa_las_opciones_de_conexion(monkeypatch):
    """El motor debe recibir las opciones de conexion (TLS) de la configuracion.

    TiDB Cloud exige TLS. Si el script crea el motor sin las opciones de la
    configuracion, la conexion falla y el esquema no llega a aplicarse.
    """
    opciones = {"connect_args": {"ssl": "contexto"}}
    capturadas: dict = {}

    def motor_falso(uri, **opciones_recibidas):
        capturadas["uri"] = uri
        capturadas["opciones"] = opciones_recibidas
        return create_engine("sqlite:///:memory:")

    monkeypatch.setattr(sqlalchemy, "create_engine", motor_falso)
    monkeypatch.setattr(init_db, "construir_uri", lambda: "mysql+pymysql://u:p@host:4000/db_panel")
    monkeypatch.setattr(init_db, "construir_engine_options", lambda: opciones)
    monkeypatch.setattr(init_db, "_sentencias", lambda contenido: [])
    monkeypatch.setattr(init_db, "_aplicar_migracion", lambda conexion, migracion: None)

    assert init_db.aplicar_esquema() == 0
    assert capturadas["opciones"] == opciones


def test_el_esquema_una_sentencia_por_archivo():
    """El archivo de esquema se divide en sentencias ejecutables."""
    sentencias = init_db._sentencias(init_db.RUTA_ESQUEMA.read_text(encoding="utf-8"))

    assert len(sentencias) == 1
    assert sentencias[0].upper().startswith("CREATE TABLE")
