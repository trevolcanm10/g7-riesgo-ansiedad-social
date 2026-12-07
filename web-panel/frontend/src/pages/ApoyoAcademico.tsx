import { useCallback, useEffect, useState } from 'react';
import { useSesion } from '../app/AuthContext';
import { config } from '../config';
import { eliminar, get, patch, post } from '../services/api';

type Tipo = 'TUTORING' | 'WORKSHOP' | 'MATERIAL';
type Recurso = { id: number; type: Tipo; title: string; description: string; tags: string[]; courseCodes: string[]; modality: string | null; location: string | null; startAt: string | null; endAt: string | null; capacity: number | null; url: string | null; isSynthetic: boolean };
type Formulario = { type: Tipo; title: string; description: string; tags: string; courseCodes: string; modality: string; location: string; startAt: string; endAt: string; capacity: string; url: string };
const nuevo = (type: Tipo): Formulario => ({ type, title: '', description: '', tags: '', courseCodes: '', modality: 'REMOTO', location: '', startAt: '', endAt: '', capacity: '', url: '' });
const local = (iso: string | null) => iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
const lista = (texto: string) => texto.split(',').map(v => v.trim()).filter(Boolean);
const ruta = `${config.supportPath}/resources`;

export default function ApoyoAcademico() {
  const { token } = useSesion();
  const [tipo, setTipo] = useState<Tipo>('TUTORING');
  const [recursos, setRecursos] = useState<Recurso[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [edicion, setEdicion] = useState<number | null>(null);
  const [formulario, setFormulario] = useState<Formulario>(nuevo('TUTORING'));
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    if (!token) return;
    try { const pagina = await get<{ items: Recurso[]; pagination: { total: number } }>(`${ruta}?type=${tipo}&limit=20&offset=${offset}`, token); setRecursos(pagina.items); setTotal(pagina.pagination.total); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron cargar los recursos.'); }
  }, [token, tipo, offset]);
  useEffect(() => { void cargar(); }, [cargar]);
  function editar(r: Recurso) { setEdicion(r.id); setFormulario({ type: r.type, title: r.title, description: r.description, tags: r.tags.join(', '), courseCodes: r.courseCodes.join(', '), modality: r.modality ?? 'REMOTO', location: r.location ?? '', startAt: local(r.startAt), endAt: local(r.endAt), capacity: r.capacity?.toString() ?? '', url: r.url ?? '' }); }
  function cuerpo() {
    const comun = { title: formulario.title.trim(), description: formulario.description.trim(), tags: lista(formulario.tags), courseCodes: lista(formulario.courseCodes) };
    if (formulario.type === 'MATERIAL') return { ...comun, ...(edicion === null && { type: formulario.type }), url: formulario.url.trim() };
    return { ...comun, ...(edicion === null && { type: formulario.type }), modality: formulario.modality, location: formulario.location.trim() || null, startAt: new Date(formulario.startAt).toISOString(), endAt: new Date(formulario.endAt).toISOString(), ...(formulario.type === 'WORKSHOP' && { capacity: Number(formulario.capacity) }) };
  }
  async function guardar() {
    if (!token) return;
    setOcupado(true); setError(''); setAviso('');
    try { const datos = cuerpo(); if (edicion === null) await post(ruta, datos, token); else await patch(`${ruta}/${edicion}`, datos, token); setAviso(edicion === null ? 'Recurso publicado.' : 'Recurso actualizado.'); setEdicion(null); setFormulario(nuevo(tipo)); await cargar(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar el recurso.'); }
    finally { setOcupado(false); }
  }
  async function cancelar(id: number) {
    if (!token || !window.confirm('¿Cancelar este recurso?')) return;
    setOcupado(true); setError(''); setAviso('');
    try { await eliminar(`${ruta}/${id}`, token); setAviso('Recurso cancelado.'); await cargar(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cancelar el recurso.'); }
    finally { setOcupado(false); }
  }
  return <div className="flex flex-col gap-6"><div><h2 className="text-xl font-bold text-[var(--color-navy)]">Apoyo Académico</h2><p>Publica y administra tutorías, talleres y materiales visibles para estudiantes.</p></div>
    {error && <div className="error-banner" role="alert">{error}</div>}{aviso && <div className="notice-privacidad" role="status">{aviso}</div>}
    <section className="panel panel-body flex flex-col gap-3"><div className="field max-w-xs"><label htmlFor="tipo-apoyo">Tipo de recurso</label><select id="tipo-apoyo" value={tipo} onChange={e => { const t = e.target.value as Tipo; setTipo(t); setOffset(0); setEdicion(null); setFormulario(nuevo(t)); }}><option value="TUTORING">Tutorías</option><option value="WORKSHOP">Talleres</option><option value="MATERIAL">Materiales</option></select></div>
      <button type="button" className="btn btn-secondary btn-sm self-start" onClick={() => void cargar()}>Actualizar</button>
      {recursos.length === 0 && <p>No hay recursos publicados de este tipo.</p>}
      <ul className="flex flex-col gap-2">{recursos.map(r => <li key={r.id} className="rounded border border-[var(--color-border)] p-3"><strong>{r.title}</strong> · #{r.id}<p className="text-sm">{r.description}</p><div className="mt-2 flex gap-2"><button type="button" className="btn btn-secondary btn-sm" onClick={() => editar(r)} disabled={ocupado || r.isSynthetic}>Editar</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => void cancelar(r.id)} disabled={ocupado || r.isSynthetic}>Cancelar</button></div></li>)}</ul>
      <div className="flex items-center gap-3"><button type="button" className="btn btn-secondary btn-sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 20))}>Anterior</button><span>{offset + 1}–{Math.min(offset + 20, total)} de {total}</span><button type="button" className="btn btn-secondary btn-sm" disabled={offset + 20 >= total} onClick={() => setOffset(offset + 20)}>Siguiente</button></div>
    </section>
    <section className="panel panel-body"><h3 className="mb-4 font-bold">{edicion === null ? 'Publicar recurso' : `Editar recurso #${edicion}`}</h3><form className="grid gap-3 md:grid-cols-2" onSubmit={e => { e.preventDefault(); void guardar(); }}>
      <div className="field"><label htmlFor="titulo-apoyo">Título</label><input id="titulo-apoyo" required maxLength={160} value={formulario.title} onChange={e => setFormulario({ ...formulario, title: e.target.value })} /></div>
      <div className="field"><label htmlFor="cursos-apoyo">Códigos de curso, separados por coma</label><input id="cursos-apoyo" value={formulario.courseCodes} onChange={e => setFormulario({ ...formulario, courseCodes: e.target.value })} /></div>
      <div className="field md:col-span-2"><label htmlFor="descripcion-apoyo">Descripción</label><textarea id="descripcion-apoyo" required maxLength={5000} value={formulario.description} onChange={e => setFormulario({ ...formulario, description: e.target.value })} /></div>
      <div className="field"><label htmlFor="etiquetas-apoyo">Etiquetas, separadas por coma</label><input id="etiquetas-apoyo" value={formulario.tags} onChange={e => setFormulario({ ...formulario, tags: e.target.value })} /></div>
      {tipo === 'MATERIAL' ? <div className="field"><label htmlFor="url-apoyo">URL del material</label><input id="url-apoyo" type="url" required maxLength={2048} value={formulario.url} onChange={e => setFormulario({ ...formulario, url: e.target.value })} /></div> : <>
        <div className="field"><label htmlFor="modalidad-apoyo">Modalidad</label><select id="modalidad-apoyo" value={formulario.modality} onChange={e => setFormulario({ ...formulario, modality: e.target.value })}><option value="REMOTO">Remoto</option><option value="PRESENCIAL">Presencial</option><option value="HIBRIDO">Híbrido</option></select></div>
        {formulario.modality !== 'REMOTO' && <div className="field"><label htmlFor="lugar-apoyo">Lugar</label><input id="lugar-apoyo" required value={formulario.location} onChange={e => setFormulario({ ...formulario, location: e.target.value })} /></div>}
        <div className="field"><label htmlFor="inicio-apoyo">Inicio</label><input id="inicio-apoyo" type="datetime-local" required value={formulario.startAt} onChange={e => setFormulario({ ...formulario, startAt: e.target.value })} /></div>
        <div className="field"><label htmlFor="fin-apoyo">Fin</label><input id="fin-apoyo" type="datetime-local" required value={formulario.endAt} onChange={e => setFormulario({ ...formulario, endAt: e.target.value })} /></div>
        {tipo === 'WORKSHOP' && <div className="field"><label htmlFor="aforo-apoyo">Capacidad</label><input id="aforo-apoyo" type="number" min="1" max="10000" required value={formulario.capacity} onChange={e => setFormulario({ ...formulario, capacity: e.target.value })} /></div>}
      </>}
      <div className="flex gap-2 md:col-span-2"><button className="btn" disabled={ocupado}>{edicion === null ? 'Publicar' : 'Guardar cambios'}</button>{edicion !== null && <button type="button" className="btn btn-secondary" onClick={() => { setEdicion(null); setFormulario(nuevo(tipo)); }}>Descartar</button>}</div>
    </form></section>
  </div>;
}
