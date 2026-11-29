<script setup>
/**
 * Pantalla de inicio de sesión (/login), con autenticación demo o cuentas locales.
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()
const $q = useQuasar()
const email = ref('')
const password = ref('')
const remember = ref(true)
const showPassword = ref(false)
const busy = ref(false)

/**
 * Valida las credenciales locales o demo y redirige al panel principal.
 */
async function submit() {
  const cleanEmail = email.value.trim()
  if (!cleanEmail || !password.value) {
    $q.notify({ type: 'negative', message: 'Ingresa tu usuario y contraseña.' })
    return
  }
  if (/[ \t]{2,}/.test(cleanEmail)) {
    $q.notify({ type: 'warning', message: 'El usuario o correo no debe contener dobles espacios.' })
    return
  }
  email.value = cleanEmail
  busy.value = true
  try {
    await auth.login(email.value, password.value, remember.value)
    await router.push('/')
  } catch (error) {
    $q.notify({ type: 'negative', message: error.message || 'No fue posible iniciar sesión.' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="login-page">
    <section class="login-panel">
      <div class="login-form-side">
        <div class="login-form-wrap">
          <div class="login-card-brand">
            <img src="/Logo_SENAgro.png" alt="SENAgro" class="login-logo" />
          </div>
          <p class="login-institutional-heading">Plataforma para la gestión de predios, cultivos y actividades del SENA.</p>
          <h2>Bienvenido de nuevo</h2>

          <q-form class="login-form" novalidate @submit.prevent="submit">
            <label for="email">Correo electrónico o usuario</label>
            <q-input id="email" v-model="email" outlined dense lazy-rules="ondemand" maxlength="254" placeholder="Ingresa tu correo o usuario" autocomplete="username" :rules="[value => Boolean(value?.trim()) || 'Este campo es obligatorio']">
              <template #prepend><q-icon name="person_outline" /></template>
            </q-input>
            <label for="password">Contraseña</label>
            <q-input id="password" v-model="password" outlined dense lazy-rules="ondemand" maxlength="60" placeholder="Ingresa tu contraseña" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" :rules="[value => Boolean(value) || 'Este campo es obligatorio']">
              <template #prepend><q-icon name="lock_outline" /></template>
              <template #append><q-btn flat round dense no-ripple type="button" class="password-toggle" :icon="showPassword ? 'visibility_off' : 'visibility'" :aria-label="showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'" @click="showPassword = !showPassword" /></template>
            </q-input>
            <div class="login-options">
              <q-checkbox v-model="remember" dense label="Recordarme" />
            </div>
            <q-btn type="submit" color="primary" unelevated no-caps class="full-width login-submit" :loading="busy" label="Iniciar sesión">
              <q-icon name="arrow_forward" class="q-ml-sm" />
            </q-btn>
          </q-form>

          <div class="private-note"><q-icon name="shield" /><span><strong>Sistema privado institucional.</strong> Acceso restringido a personal autorizado.</span></div>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.login-form label { color: #2D6A4F; }
.login-form :deep(.q-field__native),
.login-form :deep(.q-field__input) { color: #212529; }
.login-form :deep(.q-field--outlined.q-field--focused:not(.q-field--error) .q-field__control::before) {
  border-color: #2D6A4F;
}
.login-form :deep(.q-field--outlined.q-field--focused:not(.q-field--error) .q-field__control) {
  box-shadow: 0 0 0 2px rgb(45 106 79 / 18%);
}
.login-panel { padding: 20px 24px; }
.login-card-brand { margin-bottom: 12px; }
.login-card-brand .login-logo { width: min(138px, 100%); }
.login-institutional-heading { margin-bottom: 8px; font-size: 13px; }
.login-form-wrap h2 { margin: 6px 0; font-size: 22px; }
.login-form { gap: 4px; }
.login-form label { margin-top: 0; }
.login-form :deep(.q-field) { margin-bottom: 6px; }
.login-form :deep(.q-field:first-of-type) { margin-bottom: 6px; }
.login-options { margin: 2px 0 4px; }
.login-submit { min-height: 40px; }
.private-note { margin-top: 10px; padding: 9px; }
.login-form :deep(.q-field--with-bottom) { padding-bottom: 0; }
.login-form :deep(.q-field__bottom) { min-height: 0; padding-top: 0; }
.login-form :deep(.q-field__control),
.login-form :deep(.q-field__prepend),
.login-form :deep(.q-field__append),
.login-form :deep(.q-field__marginal) { align-items: center; }
.login-form :deep(.q-field__prepend),
.login-form :deep(.q-field__append),
.login-form :deep(.q-field__marginal) { display: inline-flex; justify-content: center; }
</style>
