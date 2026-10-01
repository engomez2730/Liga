import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useApp } from '../context/AppContext'
import { hoy, parseFecha, nombreDia, formatFecha } from '../utils/helpers'
import { playTick, playFanfare } from '../utils/ruletaAudio'
import ConfettiCanvas from '../components/ConfettiCanvas'

const SLICE_COLORS = [
  '#00c853', // Emerald Green
  '#2979ff', // Royal Blue
  '#ff9100', // Amber Orange
  '#aa00ff', // Purple
  '#00b0ff', // Light Blue
  '#ff1744', // Red
  '#ffd600', // Gold Yellow
  '#00e676', // Bright Green
  '#f50057', // Rose Pink
  '#651fff', // Deep Violet
  '#00bfa5', // Teal
  '#ff6d00', // Deep Orange
  '#304ffe', // Indigo
  '#aeea00', // Lime
  '#e040fb', // Neon Magenta
  '#00bcd4', // Cyan
]

export default function RuletaPanel() {
  const { integrantes, pagos, turnos, fechaEvento, nombreJugador, showToast } = useApp()

  // Fechas disponibles con registros (pagos, turnos, fechaEvento, hoy)
  const fechasDisponibles = useMemo(() => {
    const dates = new Set()
    if (fechaEvento) dates.add(fechaEvento)
    dates.add(hoy())
    pagos.forEach((p) => {
      if (p.fecha) dates.add(p.fecha)
    })
    return Array.from(dates).sort((a, b) => b.localeCompare(a))
  }, [pagos, fechaEvento])

  // Fecha seleccionada
  const [selectedFecha, setSelectedFecha] = useState(() => {
    if (fechasDisponibles.length > 0) {
      // Si hoy está en la lista o hay una fecha de evento, usarla; sino la más reciente
      if (fechaEvento && fechasDisponibles.includes(fechaEvento)) return fechaEvento
      if (fechasDisponibles.includes(hoy())) return hoy()
      return fechasDisponibles[0]
    }
    return hoy()
  })

  // Invitados adicionales para la sesión de juego
  const [invitados, setInvitados] = useState([])
  const [nuevoInvitado, setNuevoInvitado] = useState('')

  // Jugadores excluidos manualmente (desmarcados)
  const [desmarcados, setDesmarcados] = useState(new Set())

  // Configuración de audio
  const [soundEnabled, setSoundEnabled] = useState(true)

  // Modo de ruleta: 'individual' (ganador único) o 'equipos' (sorteo de equipos)
  const [modoRuleta, setModoRuleta] = useState('individual')

  // Equipos generados
  const [equipoVerde, setEquipoVerde] = useState([])
  const [equipoBlanco, setEquipoBlanco] = useState([])

  // Estado de la ruleta y ganador
  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState(null)
  const [confettiActive, setConfettiActive] = useState(false)
  const [needleBounce, setNeedleBounce] = useState(false)
  const [historial, setHistorial] = useState([])

  // Referencias Canvas y animación
  const canvasRef = useRef(null)
  const currentAngleRef = useRef(0)
  const animFrameRef = useRef(null)
  const lastSliceTickRef = useRef(-1)

  /* ── 1. Integrantes registrados en el día de juego específico ── */
  const registradosDelDia = useMemo(() => {
    const map = new Map()

    // A. Jugadores con pago registrado en la fecha seleccionada
    const pagosDeFecha = pagos.filter((p) => p.fecha === selectedFecha)
    pagosDeFecha.forEach((p) => {
      const nom = integrantes.find((i) => i.id === p.jugador_id)?.nombre || nombreJugador(p.jugador_id)
      map.set(p.jugador_id, {
        id: p.jugador_id,
        nombre: nom,
        pago: true,
        monto: p.monto,
        turno: null,
        invitado: false,
      })
    })

    // B. Si la fecha seleccionada coincide con hoy o con fechaEvento, incluir integrantes de turnos
    const esDiaTurnos = selectedFecha === hoy() || (fechaEvento && selectedFecha === fechaEvento)
    if (esDiaTurnos) {
      turnos.forEach((t) => {
        const nom = integrantes.find((i) => i.id === t.jugador_id)?.nombre || nombreJugador(t.jugador_id)
        if (map.has(t.jugador_id)) {
          const item = map.get(t.jugador_id)
          item.turno = t.posicion
        } else {
          map.set(t.jugador_id, {
            id: t.jugador_id,
            nombre: nom,
            pago: false,
            monto: 0,
            turno: t.posicion,
            invitado: false,
          })
        }
      })
    }

    // C. Invitados agregados para esta fecha
    invitados.forEach((inv) => {
      map.set(inv.id, inv)
    })

    return Array.from(map.values())
  }, [pagos, turnos, integrantes, selectedFecha, fechaEvento, nombreJugador, invitados])

  // Jugadores activos (no desmarcados) que entran en la ruleta
  const participantesRuleta = useMemo(() => {
    return registradosDelDia.filter((p) => !desmarcados.has(p.id))
  }, [registradosDelDia, desmarcados])

  /* ── 2. Manejo de Selección de Jugadores ── */
  const toggleParticipante = (id) => {
    setDesmarcados((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const marcarTodos = () => setDesmarcados(new Set())
  const desmarcarTodos = () => {
    setDesmarcados(new Set(registradosDelDia.map((p) => p.id)))
  }

  const handleAgregarInvitado = (e) => {
    e.preventDefault()
    const trimmed = nuevoInvitado.trim()
    if (!trimmed) return
    const id = `invitado-${Date.now()}`
    setInvitados((prev) => [
      ...prev,
      { id, nombre: `${trimmed} (Invitado)`, pago: false, monto: 0, turno: null, invitado: true },
    ])
    setNuevoInvitado('')
    showToast(`👤 Invitado "${trimmed}" agregado para este sorteo`)
  }

  const handleEliminarInvitado = (id) => {
    setInvitados((prev) => prev.filter((i) => i.id !== id))
    setDesmarcados((prev) => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  const handleCargarTodosIntegrantes = () => {
    if (!integrantes.length) {
      showToast('No hay integrantes registrados en la liga.', 'warn')
      return
    }
    const nuevosInvitados = integrantes
      .filter((i) => !registradosDelDia.some((r) => r.id === i.id))
      .map((i) => ({
        id: i.id,
        nombre: i.nombre,
        pago: false,
        monto: 0,
        turno: null,
        invitado: true,
      }))
    setInvitados((prev) => [...prev, ...nuevosInvitados])
    showToast(`👥 ${nuevosInvitados.length} integrantes cargados a la ruleta`)
  }

  const handleCargarDesdeTurnos = () => {
    if (!turnos.length) {
      showToast('No hay turnos registrados actualmente.', 'warn')
      return
    }
    const nuevos = turnos
      .filter((t) => !registradosDelDia.some((r) => r.id === t.jugador_id))
      .map((t) => ({
        id: t.jugador_id,
        nombre: nombreJugador(t.jugador_id),
        pago: false,
        monto: 0,
        turno: t.posicion,
        invitado: true,
      }))
    setInvitados((prev) => [...prev, ...nuevos])
    showToast(`⚡ ${nuevos.length} jugadores de Turnos cargados`)
  }

  /* ── 3. Renderizado del Canvas de la Ruleta ── */
  const drawWheel = useCallback(
    (angle = currentAngleRef.current) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const dpr = window.devicePixelRatio || 1
      const size = 420
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr
        canvas.height = size * dpr
        canvas.style.width = `${size}px`
        canvas.style.height = `${size}px`
      }

      ctx.save()
      ctx.scale(dpr, dpr)
      ctx.clearRect(0, 0, size, size)

      const cx = size / 2
      const cy = size / 2
      const outerRadius = size / 2 - 18
      const innerRadius = 38
      const count = participantesRuleta.length

      // Sombra exterior de la ruleta
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, outerRadius + 6, 0, Math.PI * 2)
      ctx.fillStyle = '#0c0e12'
      ctx.shadowColor = 'rgba(29, 255, 143, 0.25)'
      ctx.shadowBlur = 24
      ctx.fill()
      ctx.restore()

      // Si no hay jugadores suficientes
      if (count === 0) {
        ctx.beginPath()
        ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2)
        ctx.fillStyle = '#1a1e28'
        ctx.fill()
        ctx.strokeStyle = '#2f3444'
        ctx.lineWidth = 4
        ctx.stroke()

        ctx.fillStyle = '#6b7280'
        ctx.font = '500 14px "DM Sans", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('Sin integrantes seleccionados', cx, cy)
        ctx.restore()
        return
      }

      const sliceAngle = (Math.PI * 2) / count

      // Dibujar rebanadas
      for (let i = 0; i < count; i++) {
        const startA = angle + i * sliceAngle
        const endA = startA + sliceAngle
        const color = SLICE_COLORS[i % SLICE_COLORS.length]

        ctx.save()
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.arc(cx, cy, outerRadius, startA, endA)
        ctx.closePath()

        // Relleno con gradiente radial suave para dar relieve 3D
        const grad = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, outerRadius)
        grad.addColorStop(0, color)
        grad.addColorStop(1, color)
        ctx.fillStyle = grad
        ctx.fill()

        // Borde fino divisorio entre rebanadas
        ctx.strokeStyle = '#0c0e12'
        ctx.lineWidth = 2.5
        ctx.stroke()
        ctx.restore()

        // Dibujar texto del jugador
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(startA + sliceAngle / 2)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'

        // Sombra de texto para alta legibilidad
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
        ctx.shadowBlur = 4
        ctx.shadowOffsetX = 1
        ctx.shadowOffsetY = 1

        ctx.fillStyle = '#ffffff'
        const fontSize = count > 16 ? 11 : count > 10 ? 12 : 14
        ctx.font = `600 ${fontSize}px "DM Sans", sans-serif`

        // Recortar texto si es muy largo
        let name = participantesRuleta[i].nombre
        const maxLen = count > 14 ? 12 : 16
        if (name.length > maxLen) {
          name = name.slice(0, maxLen - 1) + '…'
        }

        ctx.fillText(name, outerRadius - 16, 0)
        ctx.restore()
      }

      // Dibujar pines/clavijas en el borde exterior
      for (let i = 0; i < count; i++) {
        const pinAngle = angle + i * sliceAngle
        const px = cx + Math.cos(pinAngle) * (outerRadius - 2)
        const py = cy + Math.sin(pinAngle) * (outerRadius - 2)

        ctx.beginPath()
        ctx.arc(px, py, 3.5, 0, Math.PI * 2)
        ctx.fillStyle = '#f5c542'
        ctx.shadowColor = '#f5c542'
        ctx.shadowBlur = 6
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.strokeStyle = '#12151c'
        ctx.lineWidth = 1
        ctx.stroke()
      }

      // Aro exterior metálico
      ctx.beginPath()
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2)
      ctx.strokeStyle = '#2f3444'
      ctx.lineWidth = 6
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(cx, cy, outerRadius + 3, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(29, 255, 143, 0.4)'
      ctx.lineWidth = 1.5
      ctx.stroke()

      // Centro de la ruleta (Hub)
      ctx.save()
      ctx.beginPath()
      ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2)
      const hubGrad = ctx.createRadialGradient(cx, cy, 5, cx, cy, innerRadius)
      hubGrad.addColorStop(0, '#1a1e28')
      hubGrad.addColorStop(0.85, '#12151c')
      hubGrad.addColorStop(1, '#0c0e12')
      ctx.fillStyle = hubGrad
      ctx.shadowColor = 'rgba(0,0,0,0.8)'
      ctx.shadowBlur = 10
      ctx.fill()

      ctx.strokeStyle = '#1dff8f'
      ctx.lineWidth = 3
      ctx.stroke()

      // Texto central "GIRAR"
      ctx.fillStyle = '#1dff8f'
      ctx.font = '700 13px "Oswald", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.letterSpacing = '1px'
      ctx.fillText('GIRAR', cx, cy)
      ctx.restore()

      ctx.restore()
    },
    [participantesRuleta]
  )

  useEffect(() => {
    drawWheel()
  }, [drawWheel])

  /* ── 4. Giro de la Ruleta (Spin Animation) ── */
  const handleGirar = () => {
    if (spinning) return
    const count = participantesRuleta.length

    if (count < 2) {
      showToast('⚠️ Se necesitan al menos 2 integrantes para girar.', 'warn')
      return
    }

    setSpinning(true)
    setWinner(null)
    setConfettiActive(false)

    // Elegir ganador al azar
    const winnerIndex = Math.floor(Math.random() * count)
    const sliceAngle = (Math.PI * 2) / count

    // El puntero está en la parte superior: 12 o'clock (270 grados = 3*PI/2)
    const pointerAngle = (3 * Math.PI) / 2

    // Centro del sector ganador con una pequeña variación orgánica interna (entre 20% y 80% del sector)
    const offsetInSlice = (0.25 + Math.random() * 0.5) * sliceAngle
    const targetSliceAngle = winnerIndex * sliceAngle + offsetInSlice

    // Calcular ángulo final exacto para que el puntero apunte al sector
    const currentAngle = currentAngleRef.current
    const targetMod = ((((pointerAngle - targetSliceAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2))
    const currentMod = ((((currentAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)))

    let diff = targetMod - currentMod
    if (diff <= 0) diff += Math.PI * 2

    // Cantidad de vueltas completas (entre 5 y 8 vueltas para máxima emoción)
    const fullSpins = (5 + Math.floor(Math.random() * 3)) * (Math.PI * 2)
    const finalAngle = currentAngle + fullSpins + diff

    const duration = 4600 // 4.6 segundos de giro emocionante
    const startTime = performance.now()
    const startAngle = currentAngle

    lastSliceTickRef.current = -1

    const animate = (currentTime) => {
      const elapsed = currentTime - startTime
      const progress = Math.min(elapsed / duration, 1)

      // Función de desaceleración realista (Ease-out quart)
      const easeOut = 1 - Math.pow(1 - progress, 4)
      const newAngle = startAngle + (finalAngle - startAngle) * easeOut

      currentAngleRef.current = newAngle
      drawWheel(newAngle)

      // Detección de paso de sector para sonido de tick y movimiento del puntero
      const currentNorm = ((((pointerAngle - (newAngle % (Math.PI * 2))) + Math.PI * 2) % (Math.PI * 2)))
      const currentSlice = Math.floor(currentNorm / sliceAngle) % count

      if (currentSlice !== lastSliceTickRef.current) {
        if (soundEnabled) {
          playTick(1 + (1 - progress) * 0.4)
        }
        setNeedleBounce(true)
        setTimeout(() => setNeedleBounce(false), 50)
        lastSliceTickRef.current = currentSlice
      }

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate)
      } else {
        // Fin del giro
        currentAngleRef.current = finalAngle
        drawWheel(finalAngle)
        setSpinning(false)

        const ganadorSeleccionado = participantesRuleta[winnerIndex]
        setWinner(ganadorSeleccionado)
        setConfettiActive(true)
        if (soundEnabled) playFanfare()

        // Agregar al historial
        const fechaHora = new Date().toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' })
        setHistorial((prev) => [
          {
            id: Date.now(),
            nombre: ganadorSeleccionado.nombre,
            hora: fechaHora,
            fecha: selectedFecha,
          },
          ...prev.slice(0, 19),
        ])

        showToast(`🎉 ¡${ganadorSeleccionado.nombre} ha sido seleccionado!`)
      }
    }

    animFrameRef.current = requestAnimationFrame(animate)
  }

  // Quitar al ganador de la ruleta para siguiente sorteo
  const handleQuitarGanador = () => {
    if (!winner) return
    toggleParticipante(winner.id)
    showToast(`Quitado "${winner.nombre}" de la ruleta para próximos tiros`)
    setWinner(null)
  }

  /* ── 5. Modo Equipos: Generador de Equipos ── */
  const handleSortearEquipos = () => {
    if (participantesRuleta.length < 2) {
      showToast('Se necesitan al menos 2 integrantes para armar equipos.', 'warn')
      return
    }

    // Mezclar aleatoriamente (Fisher-Yates shuffle)
    const shuffled = [...participantesRuleta]
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
    }

    const mid = Math.ceil(shuffled.length / 2)
    const verde = shuffled.slice(0, mid)
    const blanco = shuffled.slice(mid)

    setEquipoVerde(verde)
    setEquipoBlanco(blanco)
    setConfettiActive(true)
    if (soundEnabled) playFanfare()
    showToast(`⚽ ¡Equipos sorteados! ${verde.length} vs ${blanco.length}`)
  }

  const moverJugadorEquipo = (jugador, deEquipo) => {
    if (deEquipo === 'verde') {
      setEquipoVerde((prev) => prev.filter((j) => j.id !== jugador.id))
      setEquipoBlanco((prev) => [...prev, jugador])
    } else {
      setEquipoBlanco((prev) => prev.filter((j) => j.id !== jugador.id))
      setEquipoVerde((prev) => [...prev, jugador])
    }
  }

  const copiarEquiposWhatsApp = () => {
    if (equipoVerde.length === 0 && equipoBlanco.length === 0) {
      showToast('Primero sortea los equipos.', 'warn')
      return
    }

    const texto = `⚽ *LIGA LA DOMINICANA — EQUIPOS DEL DÍA*\n` +
      `📅 *${nombreDia(selectedFecha)}, ${formatFecha(selectedFecha)}*\n\n` +
      `🟢 *EQUIPO VERDE (${equipoVerde.length}):*\n` +
      equipoVerde.map((j, i) => `${i + 1}. ${j.nombre}`).join('\n') +
      `\n\n⚪ *EQUIPO BLANCO (${equipoBlanco.length}):*\n` +
      equipoBlanco.map((j, i) => `${i + 1}. ${j.nombre}`).join('\n') +
      `\n\n¡Que gane el mejor! 🏆`

    navigator.clipboard.writeText(texto)
    showToast('📋 ¡Equipos copiados al portapapeles!')
  }

  // Desmontaje: cancelar animación
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    }
  }, [])

  return (
    <>
      {/* ── 1. SELECTOR DEL DÍA DE JUEGO ESPECÍFICO ────────────────────────────── */}
      <div className="card">
        <div className="card-title">📅 Día de Juego Específico</div>
        <p className="section-desc">
          Selecciona una fecha de partido para cargar automáticamente todos los integrantes registrados
          (con pagos o asistencia anotada en turnos).
        </p>

        <div className="ruleta-fecha-bar">
          <div className="ruleta-fecha-inputs">
            {/* Selector de fechas existentes con actividad */}
            <select
              value={selectedFecha}
              onChange={(e) => {
                setSelectedFecha(e.target.value)
                setWinner(null)
              }}
              className="ruleta-select"
            >
              {fechasDisponibles.map((f) => {
                const countPagos = pagos.filter((p) => p.fecha === f).length
                const esHoy = f === hoy()
                const esEvento = f === fechaEvento
                let tag = ''
                if (esHoy) tag = ' (Hoy)'
                else if (esEvento) tag = ' (Evento)'

                return (
                  <option key={f} value={f}>
                    {nombreDia(f)}, {formatFecha(f)}{tag} — {countPagos} pagos
                  </option>
                )
              })}
            </select>

            {/* Selector manual tipo Date */}
            <input
              type="date"
              value={selectedFecha}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedFecha(e.target.value)
                  setWinner(null)
                }
              }}
              style={{ maxWidth: 170 }}
            />
          </div>

          {/* Botones de acceso rápido */}
          <div className="ruleta-quick-actions">
            <button
              className={`btn btn-ghost ${selectedFecha === hoy() ? 'btn-active-pill' : ''}`}
              style={{ fontSize: 11, padding: '7px 12px' }}
              onClick={() => setSelectedFecha(hoy())}
            >
              ⚡ Hoy
            </button>
            {fechaEvento && (
              <button
                className={`btn btn-ghost ${selectedFecha === fechaEvento ? 'btn-active-pill' : ''}`}
                style={{ fontSize: 11, padding: '7px 12px' }}
                onClick={() => setSelectedFecha(fechaEvento)}
              >
                📅 Fecha Evento
              </button>
            )}
            {fechasDisponibles.length > 0 && (
              <button
                className="btn btn-ghost"
                style={{ fontSize: 11, padding: '7px 12px' }}
                onClick={() => setSelectedFecha(fechasDisponibles[0])}
              >
                🕒 Última fecha
              </button>
            )}
          </div>
        </div>

        {/* Resumen de integrantes encontrados en la fecha */}
        <div className="ruleta-stats-bar">
          <div className="ruleta-stat-badge">
            <span className="label">Día:</span>
            <strong className="text-green">{nombreDia(selectedFecha)}, {formatFecha(selectedFecha)}</strong>
          </div>
          <div className="ruleta-stat-badge">
            <span className="label">Registrados:</span>
            <strong>{registradosDelDia.length} integrantes</strong>
          </div>
          <div className="ruleta-stat-badge">
            <span className="label">En Ruleta:</span>
            <strong className="text-yellow">{participantesRuleta.length} activos</strong>
          </div>
        </div>
      </div>

      {/* ── 2. CONTENEDOR PRINCIPAL: RULETA + INTEGRANTES ────────────────────────── */}
      <div className="ruleta-main-grid">
        {/* COLUMNA IZQUIERDA: CANVAS DE LA RULETA Y CONTROLES */}
        <div className="card ruleta-canvas-card">
          {/* Header con tabs de modo y botón de sonido */}
          <div className="ruleta-top-controls">
            <div className="ruleta-mode-toggle">
              <button
                className={`btn ${modoRuleta === 'individual' ? 'btn-green' : 'btn-ghost'}`}
                style={{ padding: '6px 14px', fontSize: 11 }}
                onClick={() => setModoRuleta('individual')}
              >
                🎯 Sorteo Único
              </button>
              <button
                className={`btn ${modoRuleta === 'equipos' ? 'btn-green' : 'btn-ghost'}`}
                style={{ padding: '6px 14px', fontSize: 11 }}
                onClick={() => setModoRuleta('equipos')}
              >
                👥 Armar Equipos
              </button>
            </div>

            <button
              className="btn btn-ghost"
              style={{ padding: '6px 12px', fontSize: 11 }}
              onClick={() => setSoundEnabled((v) => !v)}
              title={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
            >
              {soundEnabled ? '🔊 Sonido' : '🔇 Mudo'}
            </button>
          </div>

          {/* Área de la Ruleta y Puntero */}
          <div className="ruleta-wheel-container">
            <ConfettiCanvas active={confettiActive} />

            {/* Puntero / Flecha superior con animación de rebote */}
            <div className={`ruleta-needle ${needleBounce ? 'bounce' : ''}`}>
              <svg width="34" height="42" viewBox="0 0 34 42" fill="none">
                <defs>
                  <filter id="needle-shadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity="0.6" />
                  </filter>
                  <linearGradient id="needle-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ffd700" />
                    <stop offset="50%" stopColor="#ff5252" />
                    <stop offset="100%" stopColor="#d50000" />
                  </linearGradient>
                </defs>
                <polygon
                  points="17,39 4,4 30,4"
                  fill="url(#needle-grad)"
                  stroke="#fff"
                  strokeWidth="1.5"
                  filter="url(#needle-shadow)"
                />
                <circle cx="17" cy="10" r="4" fill="#ffffff" />
              </svg>
            </div>

            {/* Canvas de la rueda */}
            <div
              className="ruleta-canvas-wrap"
              onClick={!spinning ? handleGirar : undefined}
              style={{ cursor: spinning ? 'default' : 'pointer' }}
              title={!spinning ? 'Haz clic para girar' : ''}
            >
              <canvas ref={canvasRef} />
            </div>
          </div>

          {/* Botón principal de giro */}
          <div style={{ textAlign: 'center', marginTop: 18 }}>
            <button
              className={`btn btn-green ruleta-spin-btn ${spinning ? 'spinning' : ''}`}
              onClick={handleGirar}
              disabled={spinning || participantesRuleta.length < 2}
            >
              {spinning ? '🌀 Girando ruleta…' : '⚡ GIRAR RULETA'}
            </button>
            {participantesRuleta.length < 2 && (
              <div style={{ fontSize: 12, color: 'var(--yellow)', marginTop: 8 }}>
                Selecciona al menos 2 integrantes para girar.
              </div>
            )}
          </div>

          {/* GANADOR DECLARADO */}
          {winner && (
            <div className="ruleta-winner-banner">
              <div className="ruleta-winner-badge">🏆 ¡TENEMOS GANADOR!</div>
              <div className="ruleta-winner-name">{winner.nombre}</div>
              <div className="ruleta-winner-actions">
                <button
                  className="btn btn-green"
                  style={{ fontSize: 11, padding: '7px 14px' }}
                  onClick={handleGirar}
                >
                  🎲 Girar de nuevo
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '7px 14px', color: 'var(--red)' }}
                  onClick={handleQuitarGanador}
                >
                  ✕ Quitar de la ruleta
                </button>
              </div>
            </div>
          )}
        </div>

        {/* COLUMNA DERECHA: LISTA DE INTEGRANTES REGISTRADOS Y EQUIPOS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Card: Integrantes del día específico */}
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div className="card-title" style={{ margin: 0 }}>
                👥 Integrantes del Día ({registradosDelDia.length})
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 10, padding: '3px 8px' }}
                  onClick={marcarTodos}
                >
                  Todos
                </button>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 10, padding: '3px 8px' }}
                  onClick={desmarcarTodos}
                >
                  Ninguno
                </button>
              </div>
            </div>

            {/* Aviso si no hay nadie registrado en la fecha */}
            {registradosDelDia.length === 0 ? (
              <div style={{ padding: '16px 0', textAlign: 'center' }}>
                <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 14 }}>
                  No se encontraron pagos o turnos registrados para el{' '}
                  <strong className="text-yellow">{formatFecha(selectedFecha)}</strong>.
                </p>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  {turnos.length > 0 && (
                    <button
                      className="btn btn-green"
                      style={{ fontSize: 11, padding: '7px 12px' }}
                      onClick={handleCargarDesdeTurnos}
                    >
                      ⚡ Cargar {turnos.length} de Turnos
                    </button>
                  )}
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: 11, padding: '7px 12px' }}
                    onClick={handleCargarTodosIntegrantes}
                  >
                    👥 Cargar todos ({integrantes.length})
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="ruleta-player-list">
                  {registradosDelDia.map((j) => {
                    const isChecked = !desmarcados.has(j.id)
                    return (
                      <div
                        key={j.id}
                        className={`ruleta-player-row ${isChecked ? 'active' : 'inactive'}`}
                        onClick={() => toggleParticipante(j.id)}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // controlado por el div onClick
                          style={{ minWidth: 'auto', width: 16, height: 16, cursor: 'pointer' }}
                        />
                        <span className="ruleta-player-name">{j.nombre}</span>

                        <div className="ruleta-player-tags">
                          {j.pago && <span className="badge badge-green">💰 Pago ${j.monto}</span>}
                          {j.turno && <span className="badge badge-blue">⚡ Turno #{j.turno}</span>}
                          {j.invitado && <span className="badge badge-yellow">👤 Invitado</span>}
                        </div>

                        {j.invitado && (
                          <button
                            className="btn btn-ghost"
                            style={{ padding: '2px 6px', fontSize: 10, color: 'var(--red)' }}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleEliminarInvitado(j.id)
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Formulario para agregar invitado temporal */}
                <form onSubmit={handleAgregarInvitado} className="ruleta-add-guest-form">
                  <input
                    type="text"
                    placeholder="Nombre de invitado o jugador extra…"
                    value={nuevoInvitado}
                    onChange={(e) => setNuevoInvitado(e.target.value)}
                    style={{ fontSize: 12, padding: '7px 10px' }}
                  />
                  <button
                    type="submit"
                    className="btn btn-ghost"
                    style={{ fontSize: 11, padding: '7px 14px', whiteSpace: 'nowrap' }}
                  >
                    + Agregar
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Card: Armar Equipos (en modo equipos) */}
          {modoRuleta === 'equipos' && (
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div className="card-title" style={{ margin: 0 }}>
                  ⚽ Equipos de Juego
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-green"
                    style={{ fontSize: 11, padding: '6px 12px' }}
                    onClick={handleSortearEquipos}
                  >
                    🎲 Sortear Equipos
                  </button>
                  {(equipoVerde.length > 0 || equipoBlanco.length > 0) && (
                    <button
                      className="btn btn-ghost"
                      style={{ fontSize: 11, padding: '6px 12px' }}
                      onClick={copiarEquiposWhatsApp}
                    >
                      📋 WhatsApp
                    </button>
                  )}
                </div>
              </div>

              {equipoVerde.length === 0 && equipoBlanco.length === 0 ? (
                <div className="empty" style={{ padding: '20px 0' }}>
                  Haz clic en "Sortear Equipos" para dividir a los {participantesRuleta.length} integrantes activos en 2 equipos equilibrados.
                </div>
              ) : (
                <div className="ruleta-teams-layout">
                  {/* Equipo Verde */}
                  <div className="ruleta-team-card green-team">
                    <div className="ruleta-team-header">
                      <span>🟢 Equipo Verde</span>
                      <span className="badge badge-green">{equipoVerde.length}</span>
                    </div>
                    <ul className="ruleta-team-ul">
                      {equipoVerde.map((j) => (
                        <li key={j.id}>
                          <span>{j.nombre}</span>
                          <button
                            className="ruleta-swap-btn"
                            title="Mover al Equipo Blanco"
                            onClick={() => moverJugadorEquipo(j, 'verde')}
                          >
                            ⇄
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Equipo Blanco */}
                  <div className="ruleta-team-card white-team">
                    <div className="ruleta-team-header">
                      <span>⚪ Equipo Blanco</span>
                      <span className="badge badge-muted">{equipoBlanco.length}</span>
                    </div>
                    <ul className="ruleta-team-ul">
                      {equipoBlanco.map((j) => (
                        <li key={j.id}>
                          <span>{j.nombre}</span>
                          <button
                            className="ruleta-swap-btn"
                            title="Mover al Equipo Verde"
                            onClick={() => moverJugadorEquipo(j, 'blanco')}
                          >
                            ⇄
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Card: Historial de Giros */}
          {historial.length > 0 && (
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div className="card-title" style={{ margin: 0 }}>
                  📜 Historial de Ganadores
                </div>
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  onClick={() => setHistorial([])}
                >
                  Limpiar
                </button>
              </div>
              <div className="ruleta-historial-list">
                {historial.map((item) => (
                  <div key={item.id} className="ruleta-historial-row">
                    <span style={{ fontWeight: 600, color: 'var(--green)' }}>🏆 {item.nombre}</span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{item.hora}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
