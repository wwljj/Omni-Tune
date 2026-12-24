import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { readFileSync } from 'node:fs'

const appPackage = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

const trimTrailingSlash = (value) => value.replace(/\/+$/, '')

const normalizeApiPrefix = (value) => {
  if (!value) {
    return '/api'
  }

  const trimmedValue = trimTrailingSlash(value.trim())
  if (!trimmedValue) {
    return '/api'
  }

  if (/^https?:\/\//i.test(trimmedValue)) {
    return new URL(trimmedValue).pathname || '/api'
  }

  return trimmedValue.startsWith('/') ? trimmedValue : `/${trimmedValue}`
}

const isAbsoluteUrl = (value) => /^https?:\/\//i.test(value)

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiBaseUrl = env.VITE_API_BASE_URL || '/api'
  const apiProxyTarget = trimTrailingSlash(
    (env.VITE_API_PROXY_TARGET || 'http://localhost:3001').trim()
  )
  const apiProxyPrefix = normalizeApiPrefix(apiBaseUrl)
  const useHttps = env.VITE_DEV_USE_HTTPS === 'true'

  return {
    define: {
      __APP_VERSION__: JSON.stringify(appPackage.version || '1.0.0'),
    },
    plugins: useHttps ? [vue(), basicSsl()] : [vue()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      https: useHttps,
      allowedHosts: ['qq781732825.gicp.net', 'muse.jdyun.fun'],
      proxy: isAbsoluteUrl(apiBaseUrl)
        ? undefined
        : {
            [apiProxyPrefix]: {
              target: apiProxyTarget,
              changeOrigin: true,
            },
            '/downloads': {
              target: apiProxyTarget,
              changeOrigin: true,
            },
          },
    },
  }
})
