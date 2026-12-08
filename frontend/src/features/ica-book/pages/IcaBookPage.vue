<template>
  <q-page class="page-content ica-book-page">
    <div v-if="!isAuthorized" class="ica-restricted-box text-center">
      <EmptyState
        emoji="🔒"
        message="Acceso restringido"
        subtext="No tienes permisos para consultar la bitácora oficial ICA."
        :can-create="true"
        create-label="Volver al resumen"
        @create="router.push({ name: 'dashboard' })"
      />
    </div>

    <div v-else class="ica-report-container">
      <!-- Encabezado institucional exclusivo de impresión (RNF-06) -->
      <header class="print-institutional-header">
        <div class="print-header-brand">
          <img src="/Logo_SENAgro.png" alt="SENAagro" class="print-logo" />
          <div>
            <div class="print-institution-eyebrow">SISTEMA DE GESTIÓN AGRÍCOLA · SENAagro</div>
            <h1>ACTA OFICIAL DE TRAZABILIDAD AGRÍCOLA Y SANITARIA (ICA)</h1>
            <p>Buenas Prácticas Agrícolas (BPA) · Registro inalterable encadenado SHA-256 (RNF-06)</p>
          </div>
        </div>
        <div class="print-header-meta">
          <div><strong>Fecha de emisión:</strong> {{ auditTimestamp }}</div>
          <div><strong>Responsable:</strong> {{ authStore.currentUser?.name || 'Usuario autorizado' }}</div>
          <div><strong>Estado de cadena:</strong> {{ isChainValid ? 'Íntegra (Verificada)' : 'Alerta de Alteración' }}</div>
        </div>
      </header>

      <q-card flat bordered class="ica-header-card no-print">
        <div class="ica-header-row">
          <div class="ica-header-copy">
            <div class="text-overline text-positive">TRAZABILIDAD NORMATIVA BPA - RESOLUCIÓN ICA</div>
            <h1 class="ica-title">Libro Oficial de Operaciones Agrícolas y Sanitarias (ICA)</h1>
            <div class="ica-subtitle">
              Bitácora inalterable con encadenamiento criptográfico SHA-256 (RNF-06) · Generado: {{ auditTimestamp }}
            </div>
            <StatusBadge
              :status="isChainValid ? 'green' : 'red'"
              :label="isChainValid ? 'Verificado (Inalterable) · Cadena SHA-256' : 'Alerta de Alteración en Bitácora'"
            />
          </div>

          <div class="ica-header-actions no-print">
            <q-btn
              outline
              no-caps
              color="primary"
              icon="download"
              label="Exportar CSV ICA"
              :disable="icaRecords.length === 0"
              @click="exportOfficialIcaCsv"
            />
            <q-btn
              unelevated
              no-caps
              color="positive"
              icon="print"
              label="Exportar / Imprimir Acta ICA"
              :disable="icaRecords.length === 0"
              @click="printOfficialIcaReport"
            />
          </div>
        </div>
      </q-card>

      <q-card v-if="icaRecords.length" flat bordered class="records-card no-print">
        <q-table
          :rows="icaRecords"
          :columns="columns"
          row-key="hash_actual"
          flat
          v-model:pagination="pagination"
          :rows-per-page-options="[20, 10, 50, 0]"
          rows-per-page-label="Registros por página"
        />
      </q-card>

      <EmptyState
        v-else
        class="no-print"
        emoji="📜"
        message="Todavía no hay eventos en el Libro Oficial ICA."
        subtext="Registra ciclos productivos, labores sanitarias o cosechas para generar la trazabilidad encadenada SHA-256."
        :can-create="true"
        create-label="Ir a labores e incidencias"
        @create="router.push({ name: 'activities' })"
      />

      <!-- Tabla completa optimizada para impresión limpia (sin paginación cortada) -->
      <section v-if="icaRecords.length" class="print-traceability-section">
        <table class="print-traceability-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Tipo Evento</th>
              <th>Tabla Origen</th>
              <th>Detalle Técnico BPA</th>
              <th>Hash Anterior (SHA-256)</th>
              <th>Hash Actual (SHA-256)</th>
              <th>Integridad</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(rec, index) in icaRecords" :key="rec.hash_actual">
              <td>{{ index + 1 }}</td>
              <td>{{ rec.tipo_evento }}</td>
              <td>{{ rec.referencia_tabla }}</td>
              <td>{{ rec.resumen }}</td>
              <td class="hash-cell">{{ rec.hash_anterior }}</td>
              <td class="hash-cell">{{ rec.hash_actual }}</td>
              <td>{{ rec.estado_integridad }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <div class="print-signatures">
        <div class="print-signatures-grid">
          <div>
            <div class="signature-line"></div>
            <div class="text-weight-bold">Firma del Productor / Representante Legal</div>
            <div class="text-caption">Rol: ADMIN_PRODUCTOR · SENAagro Trazabilidad BPA</div>
          </div>
          <div>
            <div class="signature-line"></div>
            <div class="text-weight-bold">Firma del Ingeniero / Técnico Agrónomo</div>
            <div class="text-caption">Rol: TECNICO_AGRONOMO · Tarjeta Profesional N° ________________</div>
          </div>
        </div>
      </div>

      <!-- Pie de página de verificación criptográfica SHA-256 visible en pantalla e impresión -->
      <footer v-if="icaRecords.length" class="ica-hash-footer">
        <div class="ica-hash-label">
          <q-icon name="verified_user" class="no-print" />
          <strong>Código Hash SHA-256 del Acta ICA:</strong>
        </div>
        <code class="ica-hash-code">{{ reportSha256 }}</code>
        <small class="ica-hash-meta">
          Último eslabón de cadena: {{ latestChainHash }} · Registros auditados: {{ icaRecords.length }}
        </small>
      </footer>
    </div>
  </q-page>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import StatusBadge from '@/components/StatusBadge.vue';
import EmptyState from '@/components/EmptyState.vue';
import { computeSha256Hex, fetchIcaBookData } from '@/services/icaBook.service';

const $q = useQuasar();
const router = useRouter();
const authStore = useAuthStore();

const isAuthorized = computed(() => {
  const role = (authStore.currentUser?.role || authStore.user?.role || '').toUpperCase();
  return ['ADMIN_PRODUCTOR', 'TECNICO_AGRONOMO', 'SUPERADMIN', 'ADMIN'].includes(role);
});

const icaRecords = ref([]);
const reportSha256 = ref('');
const isChainValid = ref(true);
const pagination = ref({ page: 1, rowsPerPage: 20 });
const auditTimestamp = ref(new Date().toLocaleString('es-CO'));

const latestChainHash = computed(() => {
  if (!icaRecords.value.length) return '—';
  return icaRecords.value[icaRecords.value.length - 1].hash_actual;
});

const columns = [
  { name: 'tipo_evento', label: 'Tipo Evento', field: 'tipo_evento', align: 'left' },
  { name: 'referencia_tabla', label: 'Tabla Origen', field: 'referencia_tabla', align: 'left' },
  { name: 'resumen', label: 'Detalle Técnico BPA', field: 'resumen', align: 'left' },
  { name: 'hash_anterior', label: 'Hash Anterior (SHA-256)', field: 'hash_anterior', align: 'left' },
  { name: 'hash_actual', label: 'Hash Actual (SHA-256)', field: 'hash_actual', align: 'left' },
  { name: 'validacion', label: 'Integridad', field: 'estado_integridad', align: 'left', sortable: false }
];

function buildOfficialIcaCsv(records, chainOk) {
  const headers = [
    'Consecutivo',
    'Tipo_Evento_ICA',
    'Tabla_Origen',
    'Detalle_Tecnico_BPA',
    'Hash_Anterior_SHA256',
    'Hash_Actual_SHA256',
    'Estado_Integridad_RNF06'
  ];
  const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = records.map((rec, idx) => [
    idx + 1,
    rec.tipo_evento,
    rec.referencia_tabla,
    rec.resumen,
    rec.hash_anterior,
    rec.hash_actual,
    rec.validacion === 'green' ? 'CADENA_INTEGRA' : 'ALERTA_ALTERACION'
  ].map(escapeCell).join(';'));

  const metaLine = `# REPORTE OFICIAL ICA - SENAAGRO | ESTADO_CADENA: ${chainOk ? 'INTEGRA' : 'ALTERADA'} | SHA256_ACTA: ${reportSha256.value} | FECHA: ${new Date().toISOString()}`;
  return '\uFEFF' + [metaLine, headers.join(';'), ...rows].join('\n');
}

const exportOfficialIcaCsv = () => {
  try {
    const csvContent = buildOfficialIcaCsv(icaRecords.value, isChainValid.value);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `Libro_Oficial_ICA_SENAagro_${dateSlug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    $q.notify({
      color: 'positive',
      icon: 'check_circle',
      message: 'Reporte Oficial ICA (CSV) descargado correctamente.'
    });
  } catch {
    $q.notify({
      color: 'negative',
      message: 'No fue posible exportar el archivo CSV oficial del ICA.'
    });
  }
};

const printOfficialIcaReport = () => {
  auditTimestamp.value = new Date().toLocaleString('es-CO');
  window.print();
};

const loadIcaBookData = async () => {
  try {
    const data = await fetchIcaBookData();
    const rawRecords = Array.isArray(data?.records) ? data.records : [];
    icaRecords.value = rawRecords.map((record, index) => {
      const validacion = index > 0 && record.hash_anterior !== rawRecords[index - 1].hash_actual ? 'red' : 'green';
      return {
        ...record,
        validacion,
        estado_integridad: validacion === 'green' ? 'Verificado (Inalterable)' : 'Alterado'
      };
    });
    isChainValid.value = !icaRecords.value.some((record) => record.validacion === 'red');
    reportSha256.value = data?.reportHash || await computeSha256Hex(JSON.stringify(icaRecords.value));
  } catch {
    $q.notify({
      color: 'negative',
      message: 'Error al cargar datos de la bitácora ICA'
    });
  }
};

onMounted(async () => {
  if (isAuthorized.value) {
    await loadIcaBookData();
  }
});
</script>

<style scoped>
.ica-report-container {
  display: grid;
  gap: 12px;
}

.ica-restricted-box {
  padding: 20px 0;
}

.ica-header-card {
  padding: 16px 18px;
  border-color: var(--line);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

.ica-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.ica-title {
  margin: 2px 0 4px;
  color: var(--green-dark);
  font-size: 21px;
  font-weight: 700;
  line-height: 1.25;
}

.ica-subtitle {
  margin-bottom: 8px;
  color: var(--green-muted);
  font-size: 13px;
}

.ica-header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.print-institutional-header,
.print-traceability-section,
.print-signatures {
  display: none;
}

.ica-hash-footer {
  display: grid;
  gap: 4px;
  padding: 12px 16px;
  border: 1px solid var(--green-border);
  border-radius: 10px;
  background: var(--green-soft);
  color: var(--green-dark);
}

.ica-hash-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}

.ica-hash-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
  color: var(--green-forest);
}

.ica-hash-meta {
  color: var(--green-muted);
  font-size: 11px;
  word-break: break-all;
}

.signature-line {
  border-top: 1px solid #1f2937;
  margin-bottom: 6px;
  width: 88%;
}

@media print {
  .no-print {
    display: none !important;
  }

  .ica-report-container {
    gap: 14px;
  }

  .print-institutional-header {
    display: block !important;
    padding-bottom: 12px;
    border-bottom: 2px solid #123d29;
  }

  .print-header-brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .print-logo {
    height: 44px;
    width: auto;
    object-fit: contain;
  }

  .print-institution-eyebrow {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.9px;
    color: #2e7d32;
  }

  .print-institutional-header h1 {
    margin: 2px 0;
    font-size: 16px;
    font-weight: 800;
    color: #123d29;
  }

  .print-institutional-header p {
    margin: 0;
    font-size: 11px;
    color: #495057;
  }

  .print-header-meta {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 10px;
    padding: 8px 10px;
    background: #f4f7f4;
    border: 1px solid #d8d8d8;
    border-radius: 6px;
    font-size: 10px;
    color: #212529;
  }

  .print-traceability-section {
    display: block !important;
  }

  .print-traceability-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9px;
    color: #111827;
  }

  .print-traceability-table th,
  .print-traceability-table td {
    border: 1px solid #cbd5e1;
    padding: 5px 6px;
    text-align: left;
    vertical-align: top;
    word-break: break-word;
  }

  .print-traceability-table th {
    background: #e9f2ea;
    color: #123d29;
    font-weight: 700;
  }

  .print-traceability-table tr {
    page-break-inside: avoid;
  }

  .hash-cell {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 8px;
    max-width: 110px;
  }

  .print-signatures {
    display: block !important;
    margin-top: 28px;
    page-break-inside: avoid;
  }

  .print-signatures-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 28px;
    font-size: 11px;
  }

  .ica-hash-footer {
    margin-top: 12px;
    border: 1px solid #123d29;
    background: #f8faf8;
    page-break-inside: avoid;
  }
}
</style>
