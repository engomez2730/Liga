-- ============================================================
--  Liga Deportiva — Supabase Schema
--  Ejecuta este script en el SQL Editor de tu proyecto Supabase
-- ============================================================

-- Tabla de integrantes (jugadores)
CREATE TABLE IF NOT EXISTS integrantes (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre       TEXT        NOT NULL,
  fecha_registro DATE      NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de pagos
CREATE TABLE IF NOT EXISTS pagos (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  jugador_id   UUID        REFERENCES integrantes(id) ON DELETE CASCADE,
  fecha        DATE        NOT NULL,
  monto        INTEGER     NOT NULL DEFAULT 25,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(jugador_id, fecha)          -- un pago por jugador por fecha
);

-- Tabla de gastos de la liga
CREATE TABLE IF NOT EXISTS gastos (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  concepto     TEXT        NOT NULL,
  categoria    TEXT        NOT NULL,
  fecha        DATE        NOT NULL,
  monto        INTEGER     NOT NULL,
  nota         TEXT        DEFAULT '',
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Cola de llegada / turnos del día
CREATE TABLE IF NOT EXISTS turnos (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  jugador_id   UUID        REFERENCES integrantes(id) ON DELETE CASCADE,
  posicion     INTEGER     NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Configuración general (fecha_base, etc.)
CREATE TABLE IF NOT EXISTS configuracion (
  key          TEXT        PRIMARY KEY,
  value        TEXT
);

-- ============================================================
--  Row Level Security — acceso público (sin autenticación)
--  Cambia las policies si agregas auth de usuarios después
-- ============================================================
ALTER TABLE integrantes  ENABLE ROW LEVEL SECURITY;
ALTER TABLE pagos         ENABLE ROW LEVEL SECURITY;
ALTER TABLE gastos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE turnos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE configuracion ENABLE ROW LEVEL SECURITY;

-- Everyone can read; only authenticated users (admins) can write
-- Run this in Supabase SQL Editor after deleting existing "public_all" policies

DROP POLICY IF EXISTS "public_all" ON integrantes;
DROP POLICY IF EXISTS "public_all" ON pagos;
DROP POLICY IF EXISTS "public_all" ON gastos;
DROP POLICY IF EXISTS "public_all" ON turnos;
DROP POLICY IF EXISTS "public_all" ON configuracion;

-- Hace el script repetible: borra las políticas nuevas si ya existen
DROP POLICY IF EXISTS "public_read" ON integrantes;
DROP POLICY IF EXISTS "auth_write"  ON integrantes;
DROP POLICY IF EXISTS "public_read" ON pagos;
DROP POLICY IF EXISTS "auth_write"  ON pagos;
DROP POLICY IF EXISTS "public_read" ON gastos;
DROP POLICY IF EXISTS "auth_write"  ON gastos;
DROP POLICY IF EXISTS "public_read" ON turnos;
DROP POLICY IF EXISTS "auth_write"  ON turnos;
DROP POLICY IF EXISTS "public_read" ON configuracion;
DROP POLICY IF EXISTS "auth_write"  ON configuracion;

-- integrantes
CREATE POLICY "public_read"  ON integrantes FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON integrantes FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- pagos
CREATE POLICY "public_read"  ON pagos FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON pagos FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- gastos
CREATE POLICY "public_read"  ON gastos FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON gastos FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- turnos
CREATE POLICY "public_read"  ON turnos FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON turnos FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- configuracion
CREATE POLICY "public_read"  ON configuracion FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON configuracion FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================
--  Deudas (solo las que se registran manualmente)
--  Ejecuta este bloque en el SQL Editor de Supabase
-- ============================================================
CREATE TABLE IF NOT EXISTS deudas (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  jugador_id   UUID        REFERENCES integrantes(id) ON DELETE CASCADE,
  fecha        DATE        NOT NULL,
  monto        INTEGER     NOT NULL DEFAULT 25,
  nota         TEXT        DEFAULT '',
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE deudas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_read" ON deudas;
DROP POLICY IF EXISTS "auth_write"  ON deudas;
CREATE POLICY "public_read"  ON deudas FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON deudas FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================
--  Jornadas y asistencias
--  Ejecuta este bloque en el SQL Editor de Supabase
-- ============================================================
CREATE TABLE IF NOT EXISTS jornadas (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  fecha        DATE        NOT NULL UNIQUE,   -- una jornada por fecha
  nota         TEXT        DEFAULT '',
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS asistencias (
  id           UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  jornada_id   UUID        NOT NULL REFERENCES jornadas(id)    ON DELETE CASCADE,
  jugador_id   UUID        NOT NULL REFERENCES integrantes(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(jornada_id, jugador_id)              -- una asistencia por jugador por jornada
);

ALTER TABLE jornadas    ENABLE ROW LEVEL SECURITY;
ALTER TABLE asistencias ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_read" ON jornadas;
DROP POLICY IF EXISTS "auth_write"  ON jornadas;
DROP POLICY IF EXISTS "public_read" ON asistencias;
DROP POLICY IF EXISTS "auth_write"  ON asistencias;
CREATE POLICY "public_read"  ON jornadas    FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON jornadas    FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "public_read"  ON asistencias FOR SELECT USING (true);
CREATE POLICY "auth_write"   ON asistencias FOR ALL
  USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- Opcional: crear jornadas y asistencias a partir de los pagos ya existentes
-- (cada pago = jugador que participó ese día)
INSERT INTO jornadas (fecha)
  SELECT DISTINCT fecha FROM pagos ON CONFLICT (fecha) DO NOTHING;
INSERT INTO asistencias (jornada_id, jugador_id)
  SELECT j.id, p.jugador_id FROM pagos p JOIN jornadas j ON j.fecha = p.fecha
  WHERE p.jugador_id IS NOT NULL ON CONFLICT DO NOTHING;
