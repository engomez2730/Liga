import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { hoy, PAGO_MONTO } from '../utils/helpers'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [integrantes, setIntegrantes] = useState([])
  const [pagos,       setPagos]       = useState([])
  const [gastos,      setGastos]      = useState([])
  const [turnos,      setTurnos]      = useState([]) // [{ id, jugador_id, posicion }]
  const [deudas,      setDeudas]      = useState([]) // [{ id, jugador_id, fecha, monto, nota }]
  const [jornadas,    setJornadas]    = useState([]) // [{ id, fecha, nota }]
  const [asistencias, setAsistencias] = useState([]) // [{ id, jornada_id, jugador_id }]
  const [fechaBase,   setFechaBase]   = useState('')
  const [fechaEvento, setFechaEvento] = useState('')
  const [loading,     setLoading]     = useState(true)
  const [toast,       setToast]       = useState({ msg: '', tipo: 'ok', visible: false })
  const toastTimer = useRef(null)

  /* ── Toast ─────────────────────────────────────────────── */
  const showToast = useCallback((msg, tipo = 'ok') => {
    setToast({ msg, tipo, visible: true })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(
      () => setToast((t) => ({ ...t, visible: false })),
      3200
    )
  }, [])

  /* ── Cargar todo desde Supabase ─────────────────────────── */
  const loadData = useCallback(async () => {
    setLoading(true)
    const [
      { data: intData,  error: e1 },
      { data: pagData,  error: e2 },
      { data: gasData,  error: e3 },
      { data: turData,  error: e4 },
      { data: cfgData,  error: e5 },
      { data: deuData,  error: e6 },
      { data: jorData,  error: e7 },
      { data: asiData,  error: e8 },
    ] = await Promise.all([
      supabase.from('integrantes').select('*').order('created_at'),
      supabase.from('pagos').select('*').order('fecha', { ascending: false }),
      supabase.from('gastos').select('*').order('fecha', { ascending: false }),
      supabase.from('turnos').select('*').order('posicion'),
      supabase.from('configuracion').select('*'),
      supabase.from('deudas').select('*').order('fecha', { ascending: false }),
      supabase.from('jornadas').select('*').order('fecha', { ascending: false }),
      supabase.from('asistencias').select('*'),
    ])

    if (e1 || e2 || e3 || e4 || e5 || e6 || e7 || e8) {
      showToast('Error cargando datos. Verifica tu conexión y las variables de entorno.', 'err')
    }

    setIntegrantes(intData  || [])
    setPagos(pagData        || [])
    setGastos(gasData       || [])
    setTurnos(turData       || [])
    setDeudas(deuData       || [])
    setJornadas(jorData     || [])
    setAsistencias(asiData  || [])

    const fb = (cfgData || []).find((c) => c.key === 'fecha_base')
    if (fb) setFechaBase(fb.value)
    const fe = (cfgData || []).find((c) => c.key === 'fecha_evento')
    if (fe) setFechaEvento(fe.value)

    setLoading(false)
  }, [showToast])

  useEffect(() => { loadData() }, [loadData])

  /* ── Helpers derivados ──────────────────────────────────── */
  const nombreJugador = useCallback(
    (id) => (integrantes.find((i) => i.id === id)?.nombre ?? '(eliminado)'),
    [integrantes]
  )

  const totalPagado = useCallback(
    (id) => pagos.filter((p) => p.jugador_id === id).reduce((s, p) => s + p.monto, 0),
    [pagos]
  )

  const totalDeuda = useCallback(
    (id) => deudas.filter((d) => d.jugador_id === id).reduce((s, d) => s + d.monto, 0),
    [deudas]
  )

  /* ── INTEGRANTES ────────────────────────────────────────── */
  const agregarIntegrante = async (nombre) => {
    const trimmed = nombre.trim()
    if (!trimmed) { showToast('Escribe el nombre.', 'warn'); return false }
    if (integrantes.some((i) => i.nombre.toLowerCase() === trimmed.toLowerCase())) {
      showToast('Ya existe ese jugador.', 'err'); return false
    }
    const { data, error } = await supabase
      .from('integrantes')
      .insert({ nombre: trimmed, fecha_registro: hoy() })
      .select().single()
    if (error) { showToast('Error al agregar jugador.', 'err'); return false }
    setIntegrantes((prev) => [...prev, data])
    showToast(`✅ ${trimmed} agregado.`)
    return true
  }

  const eliminarIntegrante = async (id, nombre) => {
    if (!confirm(`¿Eliminar a "${nombre}"?\nSe borrarán sus pagos y turnos.`)) return false
    const { error } = await supabase.from('integrantes').delete().eq('id', id)
    if (error) { showToast('Error al eliminar jugador.', 'err'); return false }
    setIntegrantes((prev) => prev.filter((i) => i.id !== id))
    setPagos((prev)       => prev.filter((p) => p.jugador_id !== id))
    setTurnos((prev)      => prev.filter((t) => t.jugador_id !== id))
    setDeudas((prev)      => prev.filter((d) => d.jugador_id !== id))
    setAsistencias((prev) => prev.filter((a) => a.jugador_id !== id))
    showToast(`🗑️ ${nombre} eliminado.`, 'warn')
    return true
  }

  /* ── PAGOS ──────────────────────────────────────────────── */
  const registrarPago = async (jugadorId, fecha) => {
    const { data, error } = await supabase
      .from('pagos')
      .insert({ jugador_id: jugadorId, fecha, monto: PAGO_MONTO })
      .select().single()
    if (error) {
      if (error.code === '23505') showToast('⚠️ Ya existe un pago para esa fecha.', 'warn')
      else showToast('Error al registrar pago.', 'err')
      return false
    }
    setPagos((prev) => [data, ...prev])
    return true
  }

  const eliminarPago = async (id) => {
    const { error } = await supabase.from('pagos').delete().eq('id', id)
    if (error) { showToast('Error al eliminar pago.', 'err'); return false }
    setPagos((prev) => prev.filter((p) => p.id !== id))
    showToast('🗑️ Pago eliminado.', 'warn')
    return true
  }

  /* ── JORNADAS Y ASISTENCIAS ─────────────────────────────── */
  // Devuelve la jornada de esa fecha; la crea si no existe.
  const asegurarJornada = async (fecha) => {
    const existente = jornadas.find((j) => j.fecha === fecha)
    if (existente) return existente
    const { data, error } = await supabase
      .from('jornadas').insert({ fecha }).select().single()
    if (!error) {
      setJornadas((prev) => [data, ...prev].sort((a, b) => b.fecha.localeCompare(a.fecha)))
      return data
    }
    if (error.code === '23505') { // ya existía en la base (estado local desfasado)
      const { data: ya } = await supabase.from('jornadas').select('*').eq('fecha', fecha).single()
      if (ya) {
        setJornadas((prev) => prev.some((j) => j.id === ya.id) ? prev : [ya, ...prev])
        return ya
      }
    }
    return null
  }

  const registrarAsistencia = async (jugadorId, fecha = hoy(), { silencioso = false } = {}) => {
    if (!jugadorId) { if (!silencioso) showToast('Selecciona un jugador.', 'warn'); return false }
    if (!fecha)     { if (!silencioso) showToast('Selecciona una fecha.', 'warn');  return false }
    const jornada = await asegurarJornada(fecha)
    if (!jornada) { if (!silencioso) showToast('Error al crear la jornada.', 'err'); return false }
    const { data, error } = await supabase
      .from('asistencias')
      .insert({ jornada_id: jornada.id, jugador_id: jugadorId })
      .select().single()
    if (error) {
      if (!silencioso) {
        if (error.code === '23505') showToast('⚠️ Ya tiene asistencia en esa jornada.', 'warn')
        else showToast('Error al registrar asistencia.', 'err')
      }
      return false
    }
    setAsistencias((prev) => [...prev, data])
    if (!silencioso) showToast(`✅ Asistencia de ${nombreJugador(jugadorId)} registrada.`)
    return true
  }

  const eliminarAsistencia = async (id) => {
    const { error } = await supabase.from('asistencias').delete().eq('id', id)
    if (error) { showToast('Error al eliminar asistencia.', 'err'); return false }
    setAsistencias((prev) => prev.filter((a) => a.id !== id))
    showToast('🗑️ Asistencia eliminada.', 'warn')
    return true
  }

  const crearJornada = async (fecha) => {
    if (!fecha) { showToast('Selecciona una fecha.', 'warn'); return false }
    if (jornadas.some((j) => j.fecha === fecha)) { showToast('⚠️ Ya existe esa jornada.', 'warn'); return false }
    const j = await asegurarJornada(fecha)
    if (!j) { showToast('Error al crear la jornada.', 'err'); return false }
    showToast('📆 Jornada creada.')
    return true
  }

  const guardarNotaJornada = async (id, nota) => {
    const { error } = await supabase.from('jornadas').update({ nota }).eq('id', id)
    if (error) { showToast('Error al guardar la nota.', 'err'); return false }
    setJornadas((prev) => prev.map((j) => (j.id === id ? { ...j, nota } : j)))
    return true
  }

  const eliminarJornada = async (id) => {
    const j = jornadas.find((x) => x.id === id)
    if (!confirm(`¿Eliminar la jornada del ${j?.fecha}?\nSe borran sus asistencias (los pagos, gastos y deudas no se tocan).`)) return false
    const { error } = await supabase.from('jornadas').delete().eq('id', id)
    if (error) { showToast('Error al eliminar la jornada.', 'err'); return false }
    setJornadas((prev)    => prev.filter((x) => x.id !== id))
    setAsistencias((prev) => prev.filter((a) => a.jornada_id !== id))
    showToast('🗑️ Jornada eliminada.', 'warn')
    return true
  }

  /* ── DEUDAS (solo las registradas manualmente) ──────────── */
  const registrarDeuda = async (jugadorId, monto = PAGO_MONTO, nota = '', fecha = hoy()) => {
    if (!jugadorId) { showToast('Selecciona un jugador.', 'warn'); return false }
    const m = Number(monto)
    if (!m || m <= 0) { showToast('Monto inválido.', 'warn'); return false }
    const { data, error } = await supabase
      .from('deudas')
      .insert({ jugador_id: jugadorId, fecha, monto: m, nota: nota.trim() })
      .select().single()
    if (error) { showToast('Error al registrar deuda.', 'err'); return false }
    setDeudas((prev) => [data, ...prev])
    showToast(`💸 Deuda de $${m} registrada a ${nombreJugador(jugadorId)}.`, 'warn')
    return true
  }

  const eliminarDeuda = async (id, silencioso = false) => {
    const { error } = await supabase.from('deudas').delete().eq('id', id)
    if (error) { showToast('Error al eliminar deuda.', 'err'); return false }
    setDeudas((prev) => prev.filter((d) => d.id !== id))
    if (!silencioso) showToast('🗑️ Deuda eliminada.', 'warn')
    return true
  }

  // Cobrar: registra el pago y elimina la deuda
  const cobrarDeuda = async (deuda) => {
    const { data, error } = await supabase
      .from('pagos')
      .insert({ jugador_id: deuda.jugador_id, fecha: hoy(), monto: deuda.monto })
      .select().single()
    if (error) {
      if (error.code === '23505') showToast('⚠️ Ya hay un pago registrado hoy para ese jugador.', 'warn')
      else showToast('Error al registrar el pago.', 'err')
      return false
    }
    setPagos((prev) => [data, ...prev])
    await eliminarDeuda(deuda.id, true)
    showToast(`✅ Deuda de ${nombreJugador(deuda.jugador_id)} cobrada.`)
    return true
  }

  /* ── GASTOS ─────────────────────────────────────────────── */
  const registrarGasto = async (gasto) => {
    const { data, error } = await supabase.from('gastos').insert(gasto).select().single()
    if (error) { showToast('Error al registrar gasto.', 'err'); return false }
    setGastos((prev) => [data, ...prev])
    return true
  }

  const eliminarGasto = async (id) => {
    const { error } = await supabase.from('gastos').delete().eq('id', id)
    if (error) { showToast('Error al eliminar gasto.', 'err'); return false }
    setGastos((prev) => prev.filter((g) => g.id !== id))
    showToast('🗑️ Gasto eliminado.', 'warn')
    return true
  }

  /* ── TURNOS ─────────────────────────────────────────────── */
  const anotarLlegada = async (jugadorId, { conDeuda = false } = {}) => {
    if (!jugadorId) { showToast('Selecciona un jugador.', 'warn'); return false }
    if (turnos.some((t) => t.jugador_id === jugadorId)) {
      showToast(`⚠️ ${nombreJugador(jugadorId)} ya está en lista.`, 'warn'); return false
    }
    const posicion = turnos.length + 1
    const { data, error } = await supabase
      .from('turnos')
      .insert({ jugador_id: jugadorId, posicion })
      .select().single()
    if (error) { showToast('Error al anotar llegada.', 'err'); return false }
    setTurnos((prev) => [...prev, data])

    // Cada llegada cuenta como asistencia en la jornada de hoy
    // La jornada es la fecha del evento definida en Turnos (si no hay, hoy)
    const fechaJornada = fechaEvento || hoy()
    await registrarAsistencia(jugadorId, fechaJornada, { silencioso: true })

    // Con deuda: no se registra el pago, se registra una deuda explícita
    if (conDeuda) {
      const { data: deudaData, error: deudaError } = await supabase
        .from('deudas')
        .insert({ jugador_id: jugadorId, fecha: fechaJornada, monto: PAGO_MONTO, nota: 'Turno sin pago' })
        .select().single()
      if (deudaError) {
        showToast(`✅ ${nombreJugador(jugadorId)} → posición #${posicion} (deuda NO registrada)`, 'err')
      } else {
        setDeudas((prev) => [deudaData, ...prev])
        showToast(`✅ ${nombreJugador(jugadorId)} → posición #${posicion} · deuda de $${PAGO_MONTO} registrada`, 'warn')
      }
      return true
    }

    // Registrar pago automático del día
    const fechaHoy = fechaJornada
    const { data: pagoData, error: pagoError } = await supabase
      .from('pagos')
      .insert({ jugador_id: jugadorId, fecha: fechaHoy, monto: PAGO_MONTO })
      .select().single()
    if (pagoError) {
      if (pagoError.code === '23505') {
        showToast(`✅ ${nombreJugador(jugadorId)} → posición #${posicion} (pago ya registrado)`)
      } else {
        showToast(`✅ ${nombreJugador(jugadorId)} → posición #${posicion} (pago no registrado)`, 'warn')
      }
    } else {
      setPagos((prev) => [pagoData, ...prev])
      showToast(`✅ ${nombreJugador(jugadorId)} → posición #${posicion} · pago registrado`)
    }
    return true
  }

  const eliminarTurno = async (id) => {
    const { error } = await supabase.from('turnos').delete().eq('id', id)
    if (error) { showToast('Error al eliminar turno.', 'err'); return false }
    setTurnos((prev) => prev.filter((t) => t.id !== id))
    showToast('🗑️ Turno eliminado.', 'warn')
    return true
  }

  const resetTurnos = async () => {
    if (!turnos.length || !confirm('¿Limpiar lista de llegadas?')) return false
    const { error } = await supabase.from('turnos').delete().gt('posicion', 0)
    if (error) { showToast('Error al reiniciar turnos.', 'err'); return false }
    setTurnos([])
    showToast('🔄 Lista reiniciada.', 'warn')
    return true
  }

  /* ── FECHA BASE ─────────────────────────────────────────── */
  const guardarFechaBase = async (fecha) => {
    if (!fecha) { showToast('Selecciona una fecha.', 'warn'); return false }
    const { error } = await supabase
      .from('configuracion')
      .upsert({ key: 'fecha_base', value: fecha }, { onConflict: 'key' })
    if (error) { showToast('Error al guardar fecha base.', 'err'); return false }
    setFechaBase(fecha)
    showToast('📅 Fecha base guardada.')
    return true
  }

  /* ── FECHA EVENTO ───────────────────────────────────────── */
  const guardarFechaEvento = async (fecha) => {
    if (!fecha) { showToast('Selecciona una fecha.', 'warn'); return false }
    const { error } = await supabase
      .from('configuracion')
      .upsert({ key: 'fecha_evento', value: fecha }, { onConflict: 'key' })
    if (error) { showToast('Error al guardar fecha del evento.', 'err'); return false }
    setFechaEvento(fecha)
    // Nueva fecha → se crea su jornada automáticamente
    const existia = jornadas.some((j) => j.fecha === fecha)
    const jornada = await asegurarJornada(fecha)
    showToast(
      jornada && !existia
        ? '📅 Fecha guardada · jornada creada.'
        : '📅 Fecha del evento guardada.'
    )
    return true
  }

  /* ── IMPORTAR DATOS ─────────────────────────────────────── */
  const importarDatos = async (datos) => {
    // Borrar todo primero
    await supabase.from('turnos').delete().gt('posicion', 0)
    await supabase.from('pagos').delete().not('id', 'is', null)
    await supabase.from('gastos').delete().not('id', 'is', null)
    await supabase.from('integrantes').delete().not('id', 'is', null)
    await supabase.from('configuracion').delete().not('key', 'is', null)

    // Mapeo de IDs (old HTML app usa IDs cortos, aquí necesitamos UUIDs)
    const idMap = {}

    // Insertar integrantes
    if (datos.integrantes?.length) {
      const rows = datos.integrantes.map((i) => ({
        nombre:         i.nombre,
        fecha_registro: i.fechaRegistro || i.fecha_registro || hoy(),
      }))
      const { data: ins } = await supabase.from('integrantes').insert(rows).select()
      if (ins) datos.integrantes.forEach((old, idx) => { idMap[old.id] = ins[idx]?.id })
    }

    // Insertar pagos
    if (datos.pagos?.length) {
      const rows = datos.pagos.map((p) => ({
        jugador_id: idMap[p.jugadorId ?? p.jugador_id] ?? p.jugador_id,
        fecha:      p.fecha,
        monto:      p.monto ?? PAGO_MONTO,
      }))
      await supabase.from('pagos').insert(rows)
    }

    // Insertar gastos
    if (datos.gastos?.length) {
      const rows = datos.gastos.map((g) => ({
        concepto:   g.concepto,
        categoria:  g.categoria,
        fecha:      g.fecha,
        monto:      g.monto,
        nota:       g.nota || '',
      }))
      await supabase.from('gastos').insert(rows)
    }

    // Insertar turnos — soporta ambos formatos: array de IDs o array de objetos
    const turnosIds = Array.isArray(datos.turnos)
      ? typeof datos.turnos[0] === 'string'
        ? datos.turnos
        : datos.turnos.sort((a, b) => a.posicion - b.posicion).map((t) => t.jugador_id)
      : []
    if (turnosIds.length) {
      const rows = turnosIds.map((oldId, i) => ({
        jugador_id: idMap[oldId] ?? oldId,
        posicion:   i + 1,
      }))
      await supabase.from('turnos').insert(rows)
    }

    // Guardar fechaBase
    if (datos.fechaBase) {
      await supabase.from('configuracion')
        .upsert({ key: 'fecha_base', value: datos.fechaBase }, { onConflict: 'key' })
    }

    await loadData()
    return true
  }

  /* ── BORRAR TODO ────────────────────────────────────────── */
  const borrarTodo = async () => {
    if (!confirm('⚠️ ¿Borrar TODOS los datos? Esta acción es irreversible.')) return false
    if (!confirm('Última confirmación: ¿estás seguro?')) return false

    await supabase.from('turnos').delete().gt('posicion', 0)
    await supabase.from('deudas').delete().not('id', 'is', null)
    await supabase.from('jornadas').delete().not('id', 'is', null)
    await supabase.from('pagos').delete().not('id', 'is', null)
    await supabase.from('gastos').delete().not('id', 'is', null)
    await supabase.from('integrantes').delete().not('id', 'is', null)
    await supabase.from('configuracion').delete().not('key', 'is', null)

    setJornadas([])
    setAsistencias([])
    setDeudas([])
    setIntegrantes([])
    setPagos([])
    setGastos([])
    setTurnos([])
    setFechaBase('')
    showToast('🗑️ Todos los datos fueron borrados.', 'warn')
    return true
  }

  /* ── Context value ──────────────────────────────────────── */
  return (
    <AppContext.Provider
      value={{
        integrantes, pagos, gastos, turnos, fechaBase, fechaEvento,
        loading, toast, showToast,
        agregarIntegrante, eliminarIntegrante,
        registrarPago, eliminarPago,
        deudas, totalDeuda, registrarDeuda, eliminarDeuda, cobrarDeuda,
        jornadas, asistencias,
        registrarAsistencia, eliminarAsistencia,
        crearJornada, guardarNotaJornada, eliminarJornada,
        registrarGasto, eliminarGasto,
        anotarLlegada, eliminarTurno, resetTurnos,
        guardarFechaBase, guardarFechaEvento,
        importarDatos, borrarTodo,
        nombreJugador, totalPagado,
        loadData,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => useContext(AppContext)
