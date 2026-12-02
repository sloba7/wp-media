import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/stores/auth'

export const NAV = [
  { name: 'dashboard', path: '/', icon: 'dashboard', label: 'nav.dashboard', shortcut: 'g d' },
  { name: 'media', path: '/media', icon: 'perm_media', label: 'nav.media', shortcut: 'g m' },
  { name: 'uploads', path: '/uploads', icon: 'folder_open', label: 'nav.uploads', shortcut: 'g u' },
  { name: 'plugins', path: '/plugins', icon: 'extension', label: 'nav.plugins', shortcut: 'g p' },
  { name: 'bulk-delete', path: '/bulk-delete', icon: 'delete_sweep', label: 'nav.bulkDelete', shortcut: 'g b' },
  { name: 'csv-import', path: '/csv-import', icon: 'sync_alt', label: 'nav.csvImport', shortcut: 'g c' },
  { name: 'logs', path: '/logs', icon: 'receipt_long', label: 'nav.logs', shortcut: 'g l' },
  { name: 'settings', path: '/settings', icon: 'settings', label: 'nav.settings', shortcut: 'g s' },
] as const

/** Only shown to administrators. */
export const ADMIN_NAV = [{ name: 'users', path: '/users', icon: 'group', label: 'nav.users', shortcut: '' }] as const

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { title: 'nav.dashboard' } },
    { path: '/media', name: 'media', component: () => import('@/views/MediaAuditView.vue'), meta: { title: 'nav.media' } },
    { path: '/uploads', name: 'uploads', component: () => import('@/views/UploadsView.vue'), meta: { title: 'nav.uploads' } },
    { path: '/plugins', name: 'plugins', component: () => import('@/views/PluginsView.vue'), meta: { title: 'nav.plugins' } },
    { path: '/bulk-delete', name: 'bulk-delete', component: () => import('@/views/BulkDeleteView.vue'), meta: { title: 'nav.bulkDelete' } },
    { path: '/csv-import', name: 'csv-import', component: () => import('@/views/CsvImportView.vue'), meta: { title: 'nav.csvImport' } },
    { path: '/logs', name: 'logs', component: () => import('@/views/AuditLogView.vue'), meta: { title: 'nav.logs' } },
    { path: '/audit-log', redirect: '/logs' },
    { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { title: 'nav.settings' } },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { title: 'auth.loginTitle', public: true } },
    { path: '/register', name: 'register', component: () => import('@/views/RegisterView.vue'), meta: { title: 'auth.registerTitle', public: true } },
    { path: '/account', name: 'account', component: () => import('@/views/AccountView.vue'), meta: { title: 'nav.account' } },
    { path: '/users', name: 'users', component: () => import('@/views/UsersView.vue'), meta: { title: 'nav.users', admin: true } },
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: 'common.notFound' } },
  ],
})

/** Only same-site paths are accepted as a redirect target after login. */
export function safeRedirect(value: unknown): string {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

router.beforeEach(async (to) => {
  const auth = useAuth()
  if (!auth.checked) {
    try {
      await auth.check()
    } catch {
      /* backend not reachable: the login page shows the error */
    }
  }
  if (to.meta.public) {
    return auth.user ? safeRedirect(to.query.redirect) : true
  }
  if (!auth.user) return { name: 'login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : {} }
  if (to.meta.admin && !auth.isAdmin) return { name: 'dashboard' }
  return true
})
