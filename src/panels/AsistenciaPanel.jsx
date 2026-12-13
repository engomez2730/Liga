import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hoy } from '../utils/helpers'

const primerDiaMes = () => hoy().slice(0, 8) + '01'

export default function AsistenciaPanel() {
  const { integrantes, jornadas, asistencias, registrarAsistencia } = useApp()
  const { isAdmin } = useAuth()

  const [desde, setDesde] = useState(primerDiaMes())
  const [hasta, setHasta] = useState(hoy())
  const [jugadorId, setJugadorId] = useState('')
  const [fecha,     setFecha]     = useState(hoy())

  const handleRegistrar = async () => {
    const ok = await registrarAsistencia(jugadorId, fecha)
    if (ok) setJugadorId('')
  }

  const jornadasPeriodo = jornadas.filter(
    (j) => (!desde || j.fecha >= desde) && (!hasta || j.fecha <= hasta)
  )
  const idsPeriodo = new Set(jornadasPeriodo.map((j) => j.id))
  const total = jornadasPeriodo.length

  const filas = integrantes
    .map((j) => ({
      id: j.id,
      nombre: j.nombre,
      asistio: asistencias.filter((a) => a.jugador_id === j.id && idsPeriodo.has(a.jornada_id)).length,
    }))
    .sort((a, b) => b.asistio - a.asistio || a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))

  const ordenados = [...integrantes].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  )

  return (
    <>
      {isAdmin && (
        <div className="card">
          <div className="card-title">Registrar Asistencia</div>
          <p className="section-desc">
            Los jugadores anotados en Turnos quedan como asistentes de la jornada automáticamente. Úsalo para agregar una manualmente.
          </p>
          <div className="form-row">
            <select value={jugadorId} onChange={(e) => setJugadorId(e.target.value)}>
              <option value="">— Seleccionar jugador —</option>
              {ordenados.map((j) => (
                <option key={j.id} value={j.id}>{j.nombre}</option>
              ))}
            </select>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            <button className="btn btn-green" onClick={handleRegistrar}>✅ Registrar</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Asistencia por Periodo</div>
        <div className="form-row">
          <label style={{ fontSize: 13, color: 'var(--muted)' }}>Desde</label>
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
          <label style={{ fontSize: 13, color: 'var(--muted)' }}>Hasta</label>
          <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </div>
        <div className="section-desc" style={{ margin: '8px 0 14px' }}>
          <span className="text-green">{total} jornada(s)</span> en el periodo
        </div>

        {!integrantes.length ? (
          <div className="empty">No hay integrantes.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>#</th><th>Jugador</th><th>Asistencias</th><th>% del periodo</th></tr>
              </thead>
              <tbody>
                {filas.map((f, i) => {
                  const pct = total ? Math.round((f.asistio / total) * 100) : 0
                  return (
                    <tr key={f.id}>
                      <td className="mono" style={{ color: 'var(--muted)' }}>{i + 1}</td>
                      <td style={{ fontWeight: 500 }}>{f.nombre}</td>
                      <td className={`mono ${f.asistio ? 'text-green' : 'text-red'}`} style={{ fontWeight: 600 }}>
                        {f.asistio}
                      </td>
                      <td className="mono">{pct}%</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
