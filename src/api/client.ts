import axios, { AxiosError } from 'axios'
import type {
  AppSettings,
  AuditLog,
  BulkCriterion,
  Connection,
  ConnectionTestResult,
  CsvJob,
  CsvJobDetail,
  JobSnapshot,
  Media,
  MediaDetail,
  MediaStats,
  Page,
  Plugin,
  Revision,
  UsageScanInfo,
  AuthStatus,
  User,
  UploadFolders,
  UploadItem,
  UploadsSource,
  UploadsSummary,
} from './types'

export const http = axios.create({ baseURL: '/', timeout: 60_000 })

/** Called when the API answers 401 (session ended). Set by the auth store. */
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}
http.interceptors.response.use(undefined, (err) => {
  const url: string = err?.config?.url ?? ''
  if (err?.response?.status === 401 && !url.startsWith('/api/auth/')) onUnauthorized?.()
  return Promise.reject(err)
})

/** Turn FastAPI / network errors into one readable message. */
export function errorMessage(err: unknown): string {
  if (err instanceof AxiosError) {
    const detail = (err.response?.data as any)?.detail
    if (typeof detail === 'string') return detail
    if (detail && typeof detail === 'object' && 'message' in detail) return String(detail.message)
    if (Array.isArray(detail)) return detail.map((d) => `${(d.loc ?? []).slice(1).join('.')}: ${d.msg}`).join('; ')
    if (!err.response) return 'The backend is not reachable. Is it running on port 8000?'
    return `${err.response.status} ${err.response.statusText}`
  }
  return err instanceof Error ? err.message : String(err)
}

export function errorCode(err: unknown): string | undefined {
  if (err instanceof AxiosError) {
    const detail = (err.response?.data as any)?.detail
    if (detail && typeof detail === 'object' && 'code' in detail) return String(detail.code)
  }
  return undefined
}

export type MediaFilters = {
  search?: string
  alt_status?: 'with' | 'without' | ''
  orphan?: 'orphan' | 'attached' | ''
  mime_type?: string
  date_from?: string
  date_to?: string
  parent_id?: number | ''
  parent_type?: string
  usage?: 'in_use' | 'not_found' | 'unscanned' | ''
  duplicates?: 'likely' | 'possible' | 'any' | 'originals' | ''
}

export type UploadFileParams = {
  prefix?: string
  recursive?: boolean
  status?: string
  ext?: string
  q?: string
  min_kb?: number | ''
  sort?: 'size' | 'path' | 'name' | 'updated'
  order?: 'asc' | 'desc'
  page?: number
  per_page?: number
}

export type MediaListParams = MediaFilters & {
  sort?: string
  order?: 'asc' | 'desc'
  page?: number
  per_page?: number
}

/** Drop empty values so they are not sent as query params. */
export function clean<T extends Record<string, any>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null)) as Partial<T>
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data)

export const api = {
  health: () => data<{ status: string; mock_wp: boolean }>(http.get('/api/health')),

  auth: {
    status: () => data<AuthStatus>(http.get('/api/auth/status')),
    me: () => data<User>(http.get('/api/auth/me')),
    login: (body: { email: string; password: string; remember: boolean }) => data<{ user: User }>(http.post('/api/auth/login', body)),
    register: (body: { name: string; email: string; password: string }) =>
      data<{ user: User; status: User['status']; logged_in: boolean }>(http.post('/api/auth/register', body)),
    logout: () => data<{ ok: boolean }>(http.post('/api/auth/logout')),
    updateMe: (body: { name: string }) => data<User>(http.patch('/api/auth/me', body)),
    changePassword: (body: { current_password: string; new_password: string }) => data<{ ok: boolean }>(http.post('/api/auth/me/password', body)),
  },

  users: {
    list: () => data<{ items: User[]; pending: number }>(http.get('/api/users')),
    update: (id: number, body: Partial<Pick<User, 'name' | 'role'>> & { status?: 'active' | 'disabled' }) => data<User>(http.patch(`/api/users/${id}`, body)),
    resetPassword: (id: number, new_password: string) => data<{ ok: boolean }>(http.post(`/api/users/${id}/password`, { new_password })),
    remove: (id: number) => http.delete(`/api/users/${id}`),
  },

  connections: {
    list: () => data<Connection[]>(http.get('/api/connections')),
    create: (body: { name: string; site_url: string; username: string; app_password: string }) =>
      data<Connection>(http.post('/api/connections', body)),
    update: (id: number, body: Partial<{ name: string; site_url: string; username: string; app_password: string }>) =>
      data<Connection>(http.patch(`/api/connections/${id}`, body)),
    remove: (id: number) => http.delete(`/api/connections/${id}`),
    test: (id: number) => data<ConnectionTestResult>(http.post(`/api/connections/${id}/test`)),
    testUnsaved: (body: { site_url: string; username: string; app_password: string }) =>
      data<ConnectionTestResult>(http.post('/api/connections/test', body)),
    activate: (id: number) => data<Connection>(http.post(`/api/connections/${id}/activate`)),
  },

  media: {
    list: (p: MediaListParams) => data<Page<Media>>(http.get('/api/media', { params: clean(p) })),
    ids: (f: MediaFilters) => data<{ ids: number[] }>(http.get('/api/media/ids', { params: clean(f) })),
    stats: () => data<MediaStats>(http.get('/api/media/stats')),
    get: (id: number) => data<MediaDetail>(http.get(`/api/media/${id}`)),
    update: (id: number, body: Partial<Pick<MediaDetail, 'alt_text' | 'title' | 'caption' | 'description'>>) =>
      data<MediaDetail>(http.patch(`/api/media/${id}`, body)),
    revisions: (id: number) => data<Revision[]>(http.get(`/api/media/${id}/revisions`)),
    rollback: (id: number, version: number) =>
      data<MediaDetail & { rolled_back_to: number }>(http.post(`/api/media/${id}/rollback`, { version })),
    sync: () => data<JobSnapshot>(http.post('/api/media/sync')),
    usageScan: () => data<JobSnapshot>(http.post('/api/media/usage-scan')),
    duplicatesCheck: () => data<JobSnapshot>(http.post('/api/media/duplicates/check')),
    usageScanStatus: () =>
      data<{ scanned_at: string | null; info: UsageScanInfo | null; job: JobSnapshot | null }>(http.get('/api/media/usage-scan')),
    usageSummary: (ids: number[]) =>
      data<{ in_use: number[]; unscanned: number[]; not_found: number[] }>(http.post('/api/media/usage-summary', { ids })),
    criteria: (days: number, kb: number) =>
      data<{
        criteria: Record<BulkCriterion, { count: number; bytes: number; in_use: number; unscanned: number }>
        total: number
        total_bytes: number
        usage_scanned_at: string | null
      }>(
        http.get('/api/media/bulk-delete/criteria', { params: { days, kb } }),
      ),
    preview: (criterion: BulkCriterion, days: number, kb: number) =>
      data<{ count: number; bytes: number; items: Media[]; ids: number[] }>(
        http.post('/api/media/bulk-delete/preview', { criterion, days, kb }),
      ),
    bulkDelete: (body: { ids?: number[]; criterion?: BulkCriterion; days?: number; kb?: number; confirm: string; include_in_use?: boolean }) =>
      data<JobSnapshot>(http.post('/api/media/bulk-delete', body)),
    exportUrl: (format: 'csv' | 'json', p: MediaFilters & { ids?: string; sort?: string; order?: string }) =>
      `/api/media/export/${format}?${new URLSearchParams(clean(p) as Record<string, string>)}`,
  },

  plugins: {
    list: (p: { search?: string; status?: string; sort?: string; order?: string }) =>
      data<{ items: Plugin[]; counts: { active: number; inactive: number; total: number }; last_synced_at: string | null }>(
        http.get('/api/plugins', { params: clean(p) }),
      ),
    sync: () => data<JobSnapshot>(http.post('/api/plugins/sync')),
  },

  csv: {
    upload: (file: File, onProgress?: (pct: number) => void) => {
      const form = new FormData()
      form.append('file', file)
      return data<CsvJob & { validation_job: JobSnapshot }>(
        http.post('/api/csv/upload', form, {
          onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded * 100) / e.total) : 0),
        }),
      )
    },
    jobs: () => data<CsvJob[]>(http.get('/api/csv/jobs')),
    job: (id: string, only?: 'valid' | 'invalid') => data<CsvJobDetail>(http.get(`/api/csv/jobs/${id}`, { params: clean({ only }) })),
    execute: (id: string, body: { row_ids?: string[]; skip_existing: boolean }) =>
      data<JobSnapshot>(http.post(`/api/csv/jobs/${id}/execute`, body)),
    cancel: (id: string) => data<JobSnapshot>(http.post(`/api/csv/jobs/${id}/cancel`)),
    reportUrl: (id: string, format: 'csv' | 'json', scope = 'all') => `/api/csv/jobs/${id}/report?format=${format}&scope=${scope}`,
    templateUrl: '/api/csv/template',
  },

  uploads: {
    source: () => data<UploadsSource>(http.get('/api/uploads/source')),
    scan: () => data<JobSnapshot>(http.post('/api/uploads/scan')),
    snippetUrl: '/api/uploads/snippet',
    snippet: () => data<string>(http.get('/api/uploads/snippet', { responseType: 'text' })),
    summary: () => data<UploadsSummary>(http.get('/api/uploads/summary')),
    folders: (prefix: string) => data<UploadFolders>(http.get('/api/uploads/folders', { params: { prefix } })),
    files: (p: UploadFileParams) => data<Page<UploadItem> & { total_bytes: number }>(http.get('/api/uploads/files', { params: clean(p) })),
    exportUrl: (p: UploadFileParams) => `/api/uploads/export?${new URLSearchParams(clean(p) as Record<string, string>)}`,
  },

  logs: {
    list: (p: { action?: string; status?: string; date_from?: string; date_to?: string; search?: string; page?: number; per_page?: number }) =>
      data<Page<AuditLog> & { actions: string[] }>(http.get('/api/logs', { params: clean(p) })),
    get: (id: number) => data<AuditLog>(http.get(`/api/logs/${id}`)),
    exportUrl: (format: 'csv' | 'json', p: Record<string, string | boolean | undefined>) =>
      `/api/logs/export?${new URLSearchParams({ format, ...(clean(p) as Record<string, string>) })}`,
  },

  settings: {
    get: () => data<AppSettings>(http.get('/api/settings')),
    update: (body: Partial<Omit<AppSettings, 'limits'>>) => data<AppSettings>(http.put('/api/settings', body)),
  },

  jobs: {
    get: (id: string) => data<JobSnapshot>(http.get(`/api/jobs/${id}`)),
    running: (type?: string) => data<JobSnapshot[]>(http.get('/api/jobs', { params: clean({ type }) })),
    cancel: (id: string) => data<JobSnapshot>(http.post(`/api/jobs/${id}/cancel`)),
    eventsUrl: (id: string) => `/api/jobs/${encodeURIComponent(id)}/events`,
  },
}

/** Trigger a browser download of an API URL (exports, reports). */
export function download(url: string) {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}
