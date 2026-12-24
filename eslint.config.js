// ESLint flat config：Vue 3 + ESM，源码与 server（CommonJS 由 globals.node + sourceType commonjs 覆盖）
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import globals from 'globals'

const projectGlobals = {
  __APP_VERSION__: 'readonly',
}

export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'server/node_modules/**',
      'android/**',
      'public/sw.js',
      'auto-imports.d.ts',
      'components.d.ts',
    ],
  },
  js.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.{js,cjs,mjs,vue}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        ...projectGlobals,
      },
    },
    rules: {
      'no-empty': ['warn', { allowEmptyCatch: true }],
      'no-unused-vars': ['warn', { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-control-regex': 'off',
      'no-useless-escape': 'off',
      'vue/multi-word-component-names': 'off',
      'vue/no-v-html': 'off',
      'vue/no-reserved-component-names': 'off',
      'vue/no-mutating-props': 'warn',
    },
  },
  {
    files: ['server/**/*.js', 'scripts/**/*.js', 'tests/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['server/**/*.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
    },
  },
]
