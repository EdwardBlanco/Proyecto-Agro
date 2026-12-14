-- =============================================================================
-- SENAagro — Seeds Idempotentes 100 % Ficticios para Entorno dev (Santander)
-- Contraseña demo de todas las cuentas ficticias: AgroDemo2026!
-- (El runner backend/db/seed.js genera e inserta el hash bcrypt real.)
-- =============================================================================

INSERT INTO departamentos (codigo_dane, nombre)
VALUES ('68', 'Santander')
ON CONFLICT (codigo_dane) DO NOTHING;

INSERT INTO municipios (departamento_id, codigo_dane, nombre, es_por_defecto)
SELECT d.id, m.codigo_dane, m.nombre, m.es_por_defecto
FROM departamentos d
JOIN (
  VALUES
    ('68679', 'San Gil', TRUE),
    ('68755', 'Socorro', FALSE),
    ('68079', 'Barichara', FALSE),
    ('68229', 'Curití', FALSE),
    ('68549', 'Pinchote', FALSE),
    ('68861', 'Villanueva', FALSE),
    ('68051', 'Aratoca', FALSE),
    ('68167', 'Charalá', FALSE),
    ('68498', 'Ocamonte', FALSE),
    ('68524', 'Páramo', FALSE),
    ('68855', 'Valle de San José', FALSE),
    ('68001', 'Bucaramanga', FALSE)
) AS m(codigo_dane, nombre, es_por_defecto) ON TRUE
WHERE d.codigo_dane = '68'
ON CONFLICT (codigo_dane) DO UPDATE
SET es_por_defecto = EXCLUDED.es_por_defecto,
    nombre = EXCLUDED.nombre;
