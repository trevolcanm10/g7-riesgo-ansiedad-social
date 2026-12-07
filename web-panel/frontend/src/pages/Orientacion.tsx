import { useCallback, useEffect, useState } from 'react';
import { useSesion } from '../app/AuthContext';
import { config } from '../config';
import { get, patch } from '../services/api';

type Solicitud = { id: number; estudiante_id: number; mensaje: string; estado: 'pendiente' | 'atendida'; tema_sugerido?: string | null; prioridad_sugerida?: string | null; tema_confirmado?: string | null; prioridad_confirmada?: string | null; respuesta_escrita?: string | null; fecha_creacion: string; fecha_atencion?: string | null; urgencia_detectada?: boolean; comparte_evaluacion_riesgo?: boolean; evaluacion_riesgo_id?: number | null };
const temas = ['academico', 'ansiedad_estres', 'economico', 'familiar', 'personal'];
const prioridades = ['alta', 'media', 'baja'];
const base = `${config.orientacionPath}/api/v1/orientacion/solicitudes`;

export default function Orientacion() {
  const { token } = useSesion();
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [seleccion, setSeleccion] = useState<Solicitud | null>(null);
  const [filtro, setFiltro] = useState('pendiente');
  const [respuesta, setRespuesta] = useState('');
  const [tema, setTema] = useState('');
  const [prioridad, setPrioridad] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    if (!token) return;
    try { setSolicitudes(await get<Solicitud[]>(`${base}?estado=${filtro}&limit=100`, token)); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar la bandeja.'); }
  }, [token, filtro]);
  useEffect(() => { void cargar(); }, [cargar]);
  async function abrir(id: number) {
    if (!token) return;
    try { const s = await get<Solicitud>(`${base}/${id}`, token); setSeleccion(s); setRespuesta(s.respuesta_escrita ?? ''); setTema(temas.includes(s.tema_sugerido ?? '') ? s.tema_sugerido! : ''); setPrioridad(s.prioridad_sugerida ?? ''); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo abrir la solicitud.'); }
  }
  async function atender() {
    if (!token || !seleccion || !respuesta.trim()) return;
    setOcupado(true); setError(''); setAviso('');
    try { await patch(`${base}/${seleccion.id}/atender`, { respuesta_escrita: respuesta.trim(), ...(tema && { tema_confirmado: tema }), ...(prioridad && { prioridad_confirmada: prioridad }) }, token); setSeleccion(null); setAviso('Solicitud atendida.'); await cargar(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo atender la solicitud.'); }
    finally { setOcupado(false); }
  }
  return <div className="flex flex-col gap-6"><div><h2 className="text-xl font-bold text-[var(--color-navy)]">Orientación confidencial</h2><p>Bandeja de solicitudes de estudiantes. Trata el contenido con reserva.</p></div>
    {error && <div className="error-banner" role="alert">{error}</div>}{aviso && <div className="notice-privacidad" role="status">{aviso}</div>}
    <section className="panel panel-body flex flex-col gap-3"><div className="field max-w-xs"><label htmlFor="estado-orientacion">Estado</label><select id="estado-orientacion" value={filtro} onChange={e => { setFiltro(e.target.value); setSeleccion(null); }}><option value="pendiente">Pendientes</option><option value="atendida">Atendidas</option></select></div>
      <button type="button" className="btn btn-secondary btn-sm self-start" onClick={() => void cargar()}>Actualizar</button>
      {solicitudes.length === 0 && <p>Sin solicitudes en esta bandeja.</p>}
      <ul className="flex flex-col gap-2">{solicitudes.map(s => <li key={s.id} className="rounded border border-[var(--color-border)] p-3"><button type="button" className="text-left font-semibold text-[var(--color-navy)] underline" onClick={() => void abrir(s.id)}>Solicitud #{s.id} · estudiante #{s.estudiante_id}</button><p className="text-sm">{s.prioridad_confirmada ?? s.prioridad_sugerida ?? 'Sin prioridad'} · {new Date(s.fecha_creacion).toLocaleString('es-PE')} {s.urgencia_detectada && '· Urgencia detectada'}</p></li>)}</ul>
    </section>
    {seleccion && <section className="panel panel-body flex flex-col gap-4"><h3 className="font-bold">Solicitud #{seleccion.id}</h3><p className="whitespace-pre-wrap">{seleccion.mensaje}</p><p className="text-sm">Tema sugerido: {seleccion.tema_sugerido ?? 'Sin clasificar'} · Prioridad sugerida: {seleccion.prioridad_sugerida ?? 'Sin clasificar'}</p>
      {seleccion.comparte_evaluacion_riesgo && <p className="text-sm">Evaluación compartida: #{seleccion.evaluacion_riesgo_id}</p>}
      {seleccion.estado === 'pendiente' ? <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); void atender(); }}><div className="field"><label htmlFor="respuesta-orientacion">Respuesta escrita</label><textarea id="respuesta-orientacion" required maxLength={3000} rows={5} value={respuesta} onChange={e => setRespuesta(e.target.value)} /></div><div className="flex flex-wrap gap-3"><div className="field"><label htmlFor="tema-orientacion">Tema confirmado</label><select id="tema-orientacion" value={tema} onChange={e => setTema(e.target.value)}><option value="">Sin confirmar</option>{temas.map(t => <option key={t} value={t}>{t}</option>)}</select></div><div className="field"><label htmlFor="prioridad-orientacion">Prioridad confirmada</label><select id="prioridad-orientacion" value={prioridad} onChange={e => setPrioridad(e.target.value)}><option value="">Sin confirmar</option>{prioridades.map(p => <option key={p} value={p}>{p}</option>)}</select></div></div><button className="btn self-start" disabled={ocupado}>Marcar atendida</button></form> : <p className="whitespace-pre-wrap">Respuesta: {seleccion.respuesta_escrita}</p>}
    </section>}
  </div>;
}
