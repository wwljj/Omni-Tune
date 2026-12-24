import { computed, ref } from 'vue'
import { isIOSDevice } from '../config/api'

const deferredPrompt = ref(null)
const installed = ref(false)
let listenersBound = false

const detectStandalone = () => {
  if (typeof window === 'undefined') return false
  // iOS Safari: navigator.standalone；其他平台：display-mode: standalone
  const iosStandalone = window.navigator && window.navigator.standalone === true
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  return Boolean(iosStandalone || mediaStandalone)
}

const bindListeners = () => {
  if (listenersBound || typeof window === 'undefined') return
  listenersBound = true

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt.value = event
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt.value = null
    installed.value = true
  })
}

export function usePwaInstall() {
  bindListeners()

  const standalone = ref(detectStandalone())
  const ios = typeof window !== 'undefined' && isIOSDevice()

  const canonical = computed(() => {
    if (typeof document === 'undefined') return false
    return Boolean(document.querySelector('link[rel="manifest"]'))
  })

  const canPrompt = computed(() => Boolean(deferredPrompt.value))
  const isInstalled = computed(() => installed.value || standalone.value)
  const isSupported = computed(() => canonical.value && !isInstalled.value)

  const promptInstall = async () => {
    const event = deferredPrompt.value
    if (!event) return 'unavailable'
    try {
      await event.prompt()
      const outcome = await event.userChoice
      deferredPrompt.value = null
      return outcome && outcome.outcome === 'accepted' ? 'accepted' : 'dismissed'
    } catch {
      deferredPrompt.value = null
      return 'unavailable'
    }
  }

  const refreshInstalledState = () => {
    standalone.value = detectStandalone()
  }

  return {
    canPrompt,
    isInstalled,
    isSupported,
    ios,
    promptInstall,
    refreshInstalledState,
  }
}
