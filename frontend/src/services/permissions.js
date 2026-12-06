/**
 * Matriz de control de acceso basado en roles (RBAC) en el frontend.
 * Sincronizada con las políticas RLS de Supabase (v2.2).
 */

const access = {
  ADMIN_PRODUCTOR: [
    'dashboard', 'farms', 'lots', 'crops', 'inputs', 'cycles',
    'activities', 'nurseries', 'harvests', 'telemetry', 'finance',
    'ica-book', 'calendar', 'notifications', 'users'
  ],
  TECNICO_AGRONOMO: [
    'dashboard', 'farms', 'lots', 'crops', 'inputs', 'cycles',
    'activities', 'nurseries', 'harvests', 'telemetry', 'ica-book',
    'calendar', 'notifications'
  ],
  OPERARIO_CAMPO: [
    'dashboard', 'farms', 'lots', 'cycles', 'activities',
    'nurseries', 'harvests', 'telemetry', 'calendar', 'notifications'
  ]
}

const writeAccess = {
  ADMIN_PRODUCTOR: [
    'farms', 'lots', 'crops', 'inputs', 'cycles', 'activities',
    'nurseries', 'harvests', 'telemetry', 'users'
  ],
  TECNICO_AGRONOMO: [
    'lots', 'crops', 'inputs', 'cycles', 'activities',
    'nurseries', 'harvests', 'telemetry'
  ],
  OPERARIO_CAMPO: [
    'activities'
  ]
}

export function canAccess(user, module) {
  return Boolean(user && access[user.role]?.includes(module))
}

export function canWrite(user, module) {
  return Boolean(user && writeAccess[user.role]?.includes(module))
}

export function canManageNotificationActions(user) {
  return Boolean(user && ['ADMIN_PRODUCTOR', 'TECNICO_AGRONOMO'].includes(user.role))
}

export function visibleFarmIds(user) {
  return Array.isArray(user?.farms) ? user.farms : []
}
