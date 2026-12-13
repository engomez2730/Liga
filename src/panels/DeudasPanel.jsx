import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { useAuth } from '../context/AuthContext'
import { formatFecha, PAGO_MONTO } from '../utils/helpers'

export default function DeudasPanel() {
  const {
    integrantes, deudas, totalDeuda,
    registrarDeuda, eliminarDeuda, cobrarDeuda, nombreJugador,
  } = useApp()
  const { isAdmin } = useAuth()
  const [jugadorId, setJugadorId] = useState('')
  const [monto,     setMonto]     = useState(PAGO_MONTO)
  const [nota,      setNota]      = useState('')

  const handleAgregar = async () => {
    const ok = await registrarDeuda(jugadorId, monto, nota)
    if (ok) { setJugadorId(''); setMonto(PAGO_MONTO); setNota('') }
  }

  const ordenados = [...integrantes].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  )
  const conDeuda   = ordenados.filter((j) => totalDeuda(j.id) > 0)
  const totalGeneral = deudas.reduce((s, d) => s + d.monto, 0)

  return (
    <>
      {isAdmin && (
        <div className="card">
          <div className="card-title">Registrar Deuda</div>
          <p className="section-desc">
            Solo cuentan las deudas que registres aquí (o con "Anotar con deuda" en Turnos).
          </p>
          <div className="form-row">
            <select value={jugadorId} onChange={(e) => setJugadorId(e.target.value)}>
              <option value="">— Seleccionar jugador —</option>
              {ordenados.map((j) => (
                <option key={j.id} value={j.id}>{j.nombre}</option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              style={{ maxWidth: 100 }}
            />
            <input
              type="text"
              placeholder="Nota (opcional)"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
            <button className="btn btn-red" onClick={handleAgregar}>💸 Agregar deuda</button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Deudas Pendientes</div>
        {deudas.length === 0 ? (
          <div className="empty">No hay deudas registradas.</div>
        ) : (
          <>
            <div className="section-desc" style={{ marginBottom: 14 }}>
              {conDeuda.length} jugador(es) con deuda · Total:{' '}
              <span className="text-red">${totalGeneral}</span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Jugador</th><th>Fecha</th><th>Monto</th><th>Nota</th>
                    {isAdmin && <th></th>}
                  </tr>
                </thead>
                <tbody>
                  {[...deudas]
                    .sort((a, b) =>
                      nombreJugador(a.jugador_id).localeCompare(nombreJugador(b.jugador_id), 'es', { sensitivity: 'base' })
                    )
                    .map((d) => (
                      <tr key={d.id} className="in-debt">
                        <td style={{ fontWeight: 500 }}>{nombreJugador(d.jugador_id)}</td>
                        <td className="mono">{formatFecha(d.fecha)}</td>
                        <td className="mono text-red" style={{ fontWeight: 600 }}>${d.monto}</td>
                        <td style={{ color: 'var(--muted)' }}>{d.nota || '—'}</td>
                        {isAdmin && (
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <button
                              className="btn btn-green"
                              style={{ padding: '3px 10px', fontSize: 12 }}
                              onClick={() => cobrarDeuda(d)}
                            >
                              ✓ Cobrar
                            </button>{' '}
                            <button
                              className="btn btn-ghost"
                              style={{ padding: '3px 8px', fontSize: 12 }}
                              onClick={() => eliminarDeuda(d.id)}
                            >
                              ✕
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  )
}
