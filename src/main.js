import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { addCollection } from '@iconify/vue/offline'
import router from './router'
import './style.css'
import App from './App.vue'
import iconifyIcons from './utils/iconifyIcons'
import { initThemeMode } from './utils/theme'

addCollection(iconifyIcons)
initThemeMode()

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
