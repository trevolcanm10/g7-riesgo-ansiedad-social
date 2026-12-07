import { useCallback, useEffect, useState } from 'react';
import { useSesion } from '../app/AuthContext';
import { config } from '../config';
import { get, patch, post } from '../services/api';

type Cita = { id: number; studentUserId: number; staffUserId: number; startAt: string; endAt: string; status: string; reason?: string };
type Horario = { id: number; startAt: string; endAt: string; staffUserId: number };
const fecha = (valor: string) => new Date(valor).toLocaleString('es-PE');

export default function Citas() {
  const { token, usuario } = useSesion();
  const [citas, setCitas] = useState<Cita[]>([]);
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [inicio, setInicio] = useState('');
  const [personal, setPersonal] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    if (!token) return;
    try {
      const [lista, libres] = await Promise.all([
        get<Cita[]>(`${config.citasPath}/appointments`, token),
        get<Horario[]>(`${config.citasPath}/slots`, token),
      ]);
      setCitas(lista); setHorarios(libres); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron cargar las citas.'); }
  }, [token]);
  useEffect(() => { void cargar(); }, [cargar]);
  async function ejecutar(tarea: () => Promise<unknown>, mensaje: string) {
    setOcupado(true); setError(''); setAviso('');
    try { await tarea(); setAviso(mensaje); await cargar(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se completó la operación.'); }
    finally { setOcupado(false); }
  }
  const esAdmin = usuario?.role === 'ADMINISTRADOR';
  return <div className="flex flex-col gap-6">
    <div><h2 className="text-xl font-bold text-[var(--color-navy)]">Citas institucionales</h2><p>Publica disponibilidad y gestiona las solicitudes de estudiantes.</p></div>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {aviso && <div className="notice-privacidad" role="status">{aviso}</div>}
    <section className="panel panel-body flex flex-col gap-4"><h3 className="font-bold">Publicar horario</h3>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); if (!inicio) return; const body: { startAts: string[]; staffUserId?: number } = { startAts: [new Date(inicio).toISOString()] }; if (esAdmin && personal) body.staffUserId = Number(personal); void ejecutar(() => post(`${config.citasPath}/slots`, body, token), 'Horario publicado.'); }}>
        <div className="field"><label htmlFor="inicio-cita">Inicio</label><input id="inicio-cita" type="datetime-local" required value={inicio} onChange={e => setInicio(e.target.value)} /></div>
        {esAdmin && <div className="field"><label htmlFor="personal-cita">ID del personal</label><input id="personal-cita" type="number" min="1" required value={personal} onChange={e => setPersonal(e.target.value)} /></div>}
        <button className="btn" disabled={ocupado}>Publicar</button>
      </form>
      <p className="text-sm">Horarios libres: {horarios.length}</p>
      <ul className="text-sm">{horarios.map(h => <li key={h.id}>#{h.id} · {fecha(h.startAt)} · personal #{h.staffUserId}</li>)}</ul>
    </section>
    <section className="panel panel-body flex flex-col gap-4"><h3 className="font-bold">Citas</h3>
      <button type="button" className="btn btn-secondary btn-sm self-start" onClick={() => void cargar()}>Actualizar</button>
      <div className="field max-w-lg"><label htmlFor="motivo-cancelacion">Motivo de cancelación (opcional)</label><input id="motivo-cancelacion" maxLength={200} value={motivo} onChange={e => setMotivo(e.target.value)} /></div>
      {citas.length === 0 && <p>No hay citas registradas.</p>}
      <ul className="flex flex-col gap-3">{citas.map(c => <li className="rounded border border-[var(--color-border)] p-3" key={c.id}>
        <strong>#{c.id} · {fecha(c.startAt)}</strong> · estudiante #{c.studentUserId} · {c.status}
        {c.reason && <p className="text-sm">Motivo: {c.reason}</p>}
        <div className="mt-2 flex gap-2">{c.status === 'SOLICITADA' && <button type="button" className="btn btn-sm" disabled={ocupado} onClick={() => void ejecutar(() => patch(`${config.citasPath}/appointments/${c.id}/status`, { status: 'CONFIRMADA' }, token), 'Cita confirmada.')}>Confirmar</button>}
        {['SOLICITADA', 'CONFIRMADA'].includes(c.status) && <button type="button" className="btn btn-secondary btn-sm" disabled={ocupado} onClick={() => { if (window.confirm('¿Cancelar esta cita?')) void ejecutar(() => patch(`${config.citasPath}/appointments/${c.id}/cancel`, { reason: motivo.trim() }, token), 'Cita cancelada.'); }}>Cancelar</button>}</div>
      </li>)}</ul>
    </section>
  </div>;
}
