import { createI18n } from 'vue-i18n'
import en from './en'

// All UI text lives in locale files (spec acceptance: English, i18n-ready).
// To add a language: create e.g. sr.ts with the same keys and register it here.
export const i18n = createI18n({
  legacy: false,
  locale: 'en-GB',
  fallbackLocale: 'en-GB',
  messages: { 'en-GB': en },
  missingWarn: import.meta.env.DEV,
  fallbackWarn: false,
})
