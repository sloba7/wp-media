import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

export type Theme = 'light' | 'dark' | 'system'

function read(): Theme {
  try {
    return (localStorage.getItem('theme') as Theme) || 'system'
  } catch {
    return 'system'
  }
}

export const useTheme = defineStore('theme', () => {
  const theme = ref<Theme>(read())
  const media = window.matchMedia('(prefers-color-scheme: dark)')

  function apply() {
    const dark = theme.value === 'dark' || (theme.value === 'system' && media.matches)
    document.documentElement.classList.toggle('dark', dark)
  }

  watch(
    theme,
    (t) => {
      try {
        localStorage.setItem('theme', t)
      } catch {
        /* storage unavailable */
      }
      apply()
    },
    { immediate: true },
  )
  media.addEventListener('change', apply)

  return { theme }
})
