import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { getPool, closePool } from '../src/config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const seedsDir = path.join(__dirname, 'seeds');

const DEMO_PASSWORD = process.env.DEV_SEED_PASSWORD || 'AgroDemo2026!';

const DEMO_USERS = [
  {
    nombre_completo: 'Administrador Demo Santander',
    correo: 'admin.demo@senaagro.test',
    rol: 'admin_productor',
    telefono: '3000000001'
  },
  {
    nombre_completo: 'Técnico Agrónomo Demo',
    correo: 'tecnico.demo@senaagro.test',
    rol: 'tecnico_agronomo',
    telefono: '3000000002'
  },
  {
    nombre_completo: 'Operario Campo Demo',
    correo: 'operario.demo@senaagro.test',
    rol: 'operario_campo',
    telefono: '3000000003'
  }
];

async function runSeeds() {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Ejecutar scripts SQL de catálogos territoriales (idempotentes)
    const sqlFiles = fs
      .readdirSync(seedsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    for (const file of sqlFiles) {
      const sql = fs.readFileSync(path.join(seedsDir, file), 'utf8');
      await client.query(sql);
      console.log(`[seed] SQL aplicado: ${file}`);
    }

    // 2. Usuarios demo 100 % ficticios con hash bcrypt real
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const userIds = {};

    for (const demo of DEMO_USERS) {
      const res = await client.query(
        `
        INSERT INTO perfiles_usuarios (
          nombre_completo, correo, password_hash, rol, telefono, fecha_vencimiento_epp, activo
        )
        VALUES ($1, $2, $3, $4, $5, CURRENT_DATE + INTERVAL '180 days', TRUE)
        ON CONFLICT (correo) DO UPDATE
        SET nombre_completo = EXCLUDED.nombre_completo,
            rol = EXCLUDED.rol,
            telefono = EXCLUDED.telefono,
            fecha_vencimiento_epp = CURRENT_DATE + INTERVAL '180 days',
            activo = TRUE,
            actualizado_en = NOW()
        RETURNING id;
        `,
        [demo.nombre_completo, demo.correo, passwordHash, demo.rol, demo.telefono]
      );
      userIds[demo.rol] = res.rows[0].id;
    }

    // 3. Dos predios ficticios en Santander (SI en m²)
    const adminId = userIds.admin_productor;
    const munRes = await client.query(
      `SELECT id, codigo_dane, departamento_id FROM municipios WHERE codigo_dane = ANY($1::text[])`,
      [['68679', '68755']]
    );
    const munByDane = new Map(munRes.rows.map((r) => [r.codigo_dane, r]));
    const sanGil = munByDane.get('68679');
    const socorro = munByDane.get('68755');
    const santanderId = sanGil?.departamento_id ?? socorro?.departamento_id ?? null;

    const demoFarms = [
      {
        codigo_ica: 'ICA-68679-DEMO-01',
        nombre: 'Finca El Mirador Demo',
        municipio: 'San Gil',
        municipio_id: sanGil?.id ?? null,
        area_total_m2: 45000,
        latitud: 6.555,
        longitud: -73.133,
        altitud_msnm: 1114
      },
      {
        codigo_ica: 'ICA-68755-DEMO-02',
        nombre: 'Granja La Pradera Demo',
        municipio: 'Socorro',
        municipio_id: socorro?.id ?? null,
        area_total_m2: 32000,
        latitud: 6.468,
        longitud: -73.26,
        altitud_msnm: 1230
      }
    ];

    const farmIds = [];
    for (const farm of demoFarms) {
      const existing = await client.query(
        'SELECT id FROM predios WHERE codigo_ica = $1 LIMIT 1',
        [farm.codigo_ica]
      );
      let farmId;
      if (existing.rowCount > 0) {
        farmId = existing.rows[0].id;
        await client.query(
          `
          UPDATE predios
          SET departamento_id = $1,
              municipio_id = $2,
              municipio = $3,
              ubicacion = $4,
              actualizado_en = NOW()
          WHERE id = $5
          `,
          [santanderId, farm.municipio_id, farm.municipio, `${farm.municipio}, Santander`, farmId]
        );
      } else {
        const inserted = await client.query(
          `
          INSERT INTO predios (
            codigo_ica, nombre, departamento_id, municipio_id, departamento, municipio,
            ubicacion, altitud_msnm, area_total_m2, latitud, longitud,
            tarifa_kwh_cop, tarifa_m3_agua_cop, propietario_id, activo
          )
          VALUES ($1, $2, $3, $4, 'Santander', $5, $6, $7, $8, $9, $10, 820, 2400, $11, TRUE)
          RETURNING id;
          `,
          [
            farm.codigo_ica,
            farm.nombre,
            santanderId,
            farm.municipio_id,
            farm.municipio,
            `${farm.municipio}, Santander`,
            farm.altitud_msnm,
            farm.area_total_m2,
            farm.latitud,
            farm.longitud,
            adminId
          ]
        );
        farmId = inserted.rows[0].id;
      }
      farmIds.push(farmId);

      // Vincular todos los usuarios demo al predio
      for (const uid of Object.values(userIds)) {
        await client.query(
          `
          INSERT INTO usuarios_predios (usuario_id, predio_id, activo)
          VALUES ($1, $2, TRUE)
          ON CONFLICT (usuario_id, predio_id) DO UPDATE SET activo = TRUE;
          `,
          [uid, farmId]
        );
      }
    }

    // 4. Cuatro unidades productivas (4 discriminadores oficiales)
    const demoUnits = [
      { predio_id: farmIds[0], codigo: 'U-HORT-01', nombre: 'Invernadero Pimentón Norte', tipo_explotacion: 'hortalizas', area_m2: 2500 },
      { predio_id: farmIds[0], codigo: 'U-HONG-01', nombre: 'Sala Fructificación Orellanas', tipo_explotacion: 'hongos', area_m2: 180 },
      { predio_id: farmIds[1], codigo: 'U-APIC-01', nombre: 'Apiario Bosque Alto', tipo_explotacion: 'apicultura', area_m2: 1200 },
      { predio_id: farmIds[1], codigo: 'U-PERE-01', nombre: 'Lote Café Variedad Colombia', tipo_explotacion: 'perennes', area_m2: 15000 }
    ];

    const unitIds = {};
    for (const unit of demoUnits) {
      const upRes = await client.query(
        `
        INSERT INTO unidades_productivas (predio_id, codigo, nombre, tipo_explotacion, area_m2, unidad_medida, estado)
        VALUES ($1, $2, $3, $4, $5, 'm2', 'activa')
        ON CONFLICT (predio_id, codigo) DO UPDATE
        SET nombre = EXCLUDED.nombre
        RETURNING id;
        `,
        [unit.predio_id, unit.codigo, unit.nombre, unit.tipo_explotacion, unit.area_m2]
      );
      unitIds[unit.codigo] = upRes.rows[0].id;
    }

    // 5. Dos alertas semilla idempotentes para probar /notifications
    const demoAlerts = [
      {
        predio_id: farmIds[0],
        unidad_id: unitIds['U-HORT-01'] ?? null,
        tipo: 'EPP_VENCIMIENTO',
        severidad: 'advertencia',
        titulo: 'Revisión preventiva de EPP en Finca El Mirador Demo',
        mensaje: 'Recordatorio inicial: validar vigencia de elementos de protección personal del equipo operativo.',
        origen_tabla: 'seeds',
        origen_id: 'SEED-ALERT-01'
      },
      {
        predio_id: farmIds[1],
        unidad_id: unitIds['U-APIC-01'] ?? null,
        tipo: 'MONITOREO_INICIAL',
        severidad: 'info',
        titulo: 'Unidades productivas demo habilitadas en Granja La Pradera Demo',
        mensaje: 'Catálogo territorial, predios y unidades base cargados correctamente para pruebas en dev.',
        origen_tabla: 'seeds',
        origen_id: 'SEED-ALERT-02'
      }
    ];

    for (const alerta of demoAlerts) {
      const existingAlert = await client.query(
        `SELECT id FROM alertas WHERE origen_tabla = $1 AND origen_id = $2 LIMIT 1`,
        [alerta.origen_tabla, alerta.origen_id]
      );

      if (existingAlert.rowCount === 0) {
        await client.query(
          `
          INSERT INTO alertas (
            predio_id, unidad_id, tipo, severidad, titulo, mensaje, origen_tabla, origen_id
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          `,
          [
            alerta.predio_id,
            alerta.unidad_id,
            alerta.tipo,
            alerta.severidad,
            alerta.titulo,
            alerta.mensaje,
            alerta.origen_tabla,
            alerta.origen_id
          ]
        );
      }
    }

    await client.query('COMMIT');
    console.log('[seed] Datos ficticios de desarrollo aplicados correctamente.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

runSeeds()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[seed] Error ejecutando seeds:', error.message);
    await closePool();
    process.exit(1);
  });
