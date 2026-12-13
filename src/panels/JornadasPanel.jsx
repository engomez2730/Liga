import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { hoy, formatFecha, nombreDia } from '../utils/helpers'

function JornadaCard({ jornada }) {
  const {
    integrantes, pagos, gastos, deudas, asistencias, nombreJugador, fechaEvento,
    registrarAsistencia, eliminarAsistencia, guardarNotaJornada, eliminarJornada,
  } = useApp()
  const { isAdmin } = useAuth()
  const [jugadorId, setJugadorId] = useState('')
  const [nota, setNota] = useState(jornada.nota || '')

  const f = jornada.fecha
  const participantes = asistencias
    .filter((a) => a.jornada_id === jornada.id)
    .sort((a, b) => nombreJugador(a.jugador_id).localeCompare(nombreJugador(b.jugador_id), 'es', { sensitivity: 'base' }))
  const recaudado = pagos.filter((p) => p.fecha === f).reduce((s, p) => s + p.monto, 0)
  const gastado   = gastos.filter((g) => g.fecha === f).reduce((s, g) => s + g.monto, 0)
  const deuda     = deudas.filter((d) => d.fecha === f).reduce((s, d) => s + d.monto, 0)
  const balance   = recaudado - gastado

  const yaEstan = new Set(participantes.map((a) => a.jugador_id))
  const disponibles = [...integrantes]
    .filter((j) => !yaEstan.has(j.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))

  const handleAgregar = async () => {
    const ok = await registrarAsistencia(jugadorId, f)
    if (ok) setJugadorId('')
  }

  return (
    <details className="card" style={{ padding: 0 }} open={jornada.fecha === fechaEvento}>
      <summary style={{ cursor: 'pointer', padding: '14px 18px', display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
        <strong style={{ minWidth: 150 }}>{nombreDia(f)} {formatFecha(f)}</strong>
        <span>👥 {participantes.length}</span>
        <span className="text-green">✅ ${recaudado}</span>
        <span style={{ color: 'var(--muted)' }}>🧾 ${gastado}</span>
        {deuda > 0 && <span className="text-red">💸 ${deuda}</span>}
        <span className={balance >= 0 ? 'text-green' : 'text-red'} style={{ fontWeight: 600 }}>
          💼 ${balance}
        </span>
      </summary>

      <div style={{ padding: '0 18px 16px' }}>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 10 }}>
          Recaudado ${recaudado} · Gastos ${gastado} · Balance ${balance}
          {deuda > 0 && <> · Deudas generadas <span className="text-red">${deuda}</span></>}
        </div>

        {isAdmin ? (
          <input
            type="text"
            placeholder="Nota de la jornada (opcional)"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            onBlur={() => nota !== (jornada.nota || '') && guardarNotaJornada(jornada.id, nota)}
            style={{ marginBottom: 12, width: '100%' }}
          />
        ) : (
          jornada.nota && <div style={{ marginBottom: 12 }}>📝 {jornada.nota}</div>
        )}

        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Participantes ({participantes.length})</div>
        {participantes.length === 0 ? (
          <div className="empty">Sin participantes.</div>
        ) : (
          <ul id="turno-list">
            {participantes.map((a, i) => (
              <li key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="pos">{i + 1}</span>
                <span className="name" style={{ flex: 1 }}>{nombreJugador(a.jugador_id)}</span>
                {isAdmin && (
                  <button
                    className="btn btn-ghost"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => eliminarAsistencia(a.id)}
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {isAdmin && (
          <>
            <div className="form-row" style={{ marginTop: 12 }}>
              <select value={jugadorId} onChange={(e) => setJugadorId(e.target.value)}>
                <option value="">— Agregar participante —</option>
                {disponibles.map((j) => (
                  <option key={j.id} value={j.id}>{j.nombre}</option>
                ))}
              </select>
              <button className="btn btn-green" onClick={handleAgregar}>➕ Agregar</button>
              <button className="btn btn-red" onClick={() => eliminarJornada(jornada.id)}>🗑️ Eliminar jornada</button>
            </div>
          </>
        )}
      </div>
    </details>
  )
}

export default function JornadasPanel() {
  const { jornadas, crearJornada, pagos, gastos } = useApp()
  const { isAdmin } = useAuth()
  const [fecha, setFecha] = useState(hoy())

  const handleCrear = async () => { await crearJornada(fecha) }

  const totalRec = pagos.reduce((s, p) => s + p.monto, 0)
  const totalGas = gastos.reduce((s, g) => s + g.monto, 0)

  return (
    <>
      {isAdmin && (
        <div className="card">
          <div className="card-title">Nueva Jornada</div>
          <p className="section-desc">
            Se crea sola al definir una fecha nueva en Turnos, y los jugadores que anotes ahí son sus participantes. Aquí puedes crear una a mano.
          </p>
          <div className="form-row">
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            <button className="btn btn-green" onClick={handleCrear}>📆 Crear jornada</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Jornadas</div>
        <div className="section-desc">
          {jornadas.length} jornada(s) · Recaudado total ${totalRec} · Gastos ${totalGas}
        </div>
      </div>

      {jornadas.length === 0 ? (
        <div className="card"><div className="empty">Aún no hay jornadas.</div></div>
      ) : (
        jornadas.map((j) => <JornadaCard key={j.id} jornada={j} />)
      )}
    </>
  )
}
