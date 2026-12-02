import { createRouter, createWebHistory } from 'vue-router'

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
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/views/NotFoundView.vue'), meta: { title: 'common.notFound' } },
  ],
})
