import { useApp } from '../context/AppContext'

export default function ResumenPanel() {
  const { integrantes, pagos, gastos, deudas, totalPagado, totalDeuda } = useApp()

  const totalRec     = pagos.reduce((s, p) => s + p.monto, 0)
  const totalGastado = gastos.reduce((s, g) => s + g.monto, 0)
  const balance      = totalRec - totalGastado
  const totalPend    = deudas.reduce((s, d) => s + d.monto, 0)

  const ordenados = [...integrantes].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  )

  return (
    <>
      <div className="stats-grid">
        <div className="stat-card green-stat">
          <div className="label">✅ Total Recaudado</div>
          <div className="value">${totalRec}</div>
        </div>
        <div className="stat-card red-stat">
          <div className="label">⚠️ Deuda Pendiente</div>
          <div className="value">${totalPend}</div>
        </div>
        <div className="stat-card purple-stat">
          <div className="label">🧾 Total Gastado</div>
          <div className="value">${totalGastado}</div>
        </div>
        <div className="stat-card blue-stat">
          <div className="label">💼 Balance en Caja</div>
          <div className="value">${balance}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Desglose por Jugador</div>
        {!integrantes.length ? (
          <div className="empty">Sin datos suficientes aún.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Jugador</th><th>Pagado</th><th>Deuda</th>
                </tr>
              </thead>
              <tbody>
                {ordenados.map((j) => {
                  const pagado    = totalPagado(j.id)
                  const pendiente = totalDeuda(j.id)
                  const deuda     = pendiente > 0
                  return (
                    <tr key={j.id} className={deuda ? 'in-debt' : ''}>
                      <td style={{ fontWeight: 500 }}>{j.nombre}</td>
                      <td className="mono text-green">${pagado}</td>
                      <td
                        className={`mono ${deuda ? 'text-red' : 'text-green'}`}
                        style={{ fontWeight: 600 }}
                      >
                        {deuda ? `$${pendiente}` : '✓'}
                      </td>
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
