export interface Connection {
  id: number
  name: string
  site_url: string
  username: string
  is_active: boolean
  last_synced_at: string | null
  created_at: string
  usage_scanned_at: string | null
  stats?: { media: number }
}

export interface ConnectionTestResult {
  ok: boolean
  stage?: 'reach' | 'auth'
  error?: string
  hint?: string | null
  site_name?: string
  site_description?: string
  user?: string
  roles?: string[]
  is_admin?: boolean
  media_total?: number | null
  namespaces?: string[]
  latency_ms?: number
}

export interface Media {
  id: number
  connection_id: number
  url: string
  source_url: string | null
  thumbnail_url: string | null
  title: string | null
  alt_text: string | null
  mime_type: string | null
  file_size_bytes: number | null
  width: number | null
  height: number | null
  post_parent_id: number | null
  post_parent_title: string | null
  post_parent_url: string | null
  post_parent_type: string | null
  uploaded_at: string | null
  modified_at: string | null
  synced_at: string | null
  is_orphan: boolean
  has_alt: boolean
  is_image: boolean
  /** original = kept copy, exact = likely duplicate (same name + size), name = possible duplicate */
  dup_kind: 'original' | 'exact' | 'name' | null
  dup_of: number | null
  dup_count: number | null
  /** Site usage scan: null = not scanned yet, 0 = not found on the site, >0 = pages it appears on */
  usage_count: number | null
  usage_regions: UsageRegion[]
  usage_checked_at: string | null
}

export type UsageRegion = 'header' | 'footer' | 'content' | 'meta' | 'stylesheet'

export interface UsagePlace {
  region: UsageRegion
  page_url: string
  page_count: number
}

export interface UsageScanInfo {
  pages: number
  pages_failed: number
  failed_examples: { url: string; error: string }[]
  sitemaps: number
  media_in_use: number
  media_not_found: number
  started_at: string
  finished_at: string
}

export interface MediaSize {
  file?: string
  width?: number
  height?: number
  mime_type?: string
  source_url?: string
}

export interface MediaDetail extends Media {
  caption: string | null
  description: string | null
  media_details: {
    file?: string
    sizes?: Record<string, MediaSize>
    image_meta?: Record<string, string | number | string[]>
  } | null
  revision_count: number
  usage: UsagePlace[]
  duplicate_group: (Media & { is_self: boolean })[]
  wp_admin_url: string
  version?: number
}

export interface Revision {
  id: number
  media_id: number
  version: number
  alt_text: string | null
  title: string | null
  caption: string | null
  description: string | null
  source: 'original' | 'inline_edit' | 'rollback' | 'csv_import'
  author: string | null
  created_at: string
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  per_page: number
  pages: number
}

export interface JobSnapshot {
  id: string
  type: string
  connection_id: number | null
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
  total: number
  processed: number
  succeeded: number
  failed: number
  skipped: number
  percent: number
  message: string
  current: string
  errors: { label: string; error: string | null; [k: string]: unknown }[]
  recent: { label: string; ok: boolean | null; error: string | null; [k: string]: unknown }[]
  result: Record<string, any>
  started_at: string
  finished_at: string | null
}

export interface MediaStats {
  connection_id: number
  total: number
  total_bytes: number
  without_alt: number
  with_alt: number
  orphan: number
  orphan_bytes: number
  orphan_without_alt: number
  alt_coverage_percent: number | null
  by_mime: { mime_type: string; count: number; bytes: number }[]
  top_parents: { id: number; title: string; type: string | null; count: number }[]
  plugins_active: number
  plugins_total: number
  last_synced_at: string | null
  sync_job: JobSnapshot | null
  images: number
  duplicates: {
    groups: number
    likely: number
    likely_bytes: number
    possible: number
    unknown_size: number
    job: JobSnapshot | null
  }
  usage: {
    scanned_at: string | null
    in_use: number
    not_found: number
    unscanned: number
    unused_orphans: number
    pages_failed: number
    job: JobSnapshot | null
  }
}

export interface Plugin {
  id: number
  plugin_slug: string
  slug: string
  name: string | null
  version: string | null
  status: string | null
  author: string | null
  description: string | null
  plugin_uri: string | null
  wordpress_org_url: string | null
  synced_at: string
}

export interface CsvJob {
  id: string
  connection_id: number
  original_filename: string | null
  total_rows: number
  valid_rows: number
  invalid_rows: number
  processed_rows: number
  status: 'pending' | 'validating' | 'ready' | 'processing' | 'done' | 'failed' | 'cancelled'
  error_message: string | null
  created_at: string
  completed_at: string | null
}

export interface CsvRow {
  id: string
  row_number: number
  category_id: string | null
  category_name: string | null
  category_slug: string | null
  category_has_image: boolean | null
  google_storage_url: string | null
  alt_text: string | null
  is_valid: boolean
  validation_errors: Record<string, string> | null
  url_status_code: number | null
  url_content_type: string | null
  url_content_length: number | null
  wp_category_exists: boolean | null
  wp_attachment_id: number | null
  status: 'pending' | 'uploaded' | 'failed' | 'skipped'
  error_message: string | null
}

export interface CsvJobDetail extends CsvJob {
  rows: CsvRow[]
  row_status: Record<string, number>
  live: JobSnapshot | null
}

export interface AuditLog {
  id: number
  connection_id: number | null
  action: string
  entity_type: string | null
  entity_id: string | null
  summary: string | null
  status: 'success' | 'partial' | 'failed' | 'running'
  actor: string | null
  created_at: string
  details?: Record<string, any>
}

export interface AppSettings {
  wp_rate_limit: number
  auto_sync_interval_hours: 0 | 6 | 12 | 24
  backup_before_delete: boolean
  theme: 'light' | 'dark' | 'system'
  category_taxonomy: string
  category_image_strategy: 'auto' | 'plugin_endpoint' | 'term_meta'
  category_image_meta_key: string
  allow_registration: boolean
  limits: {
    csv_max_bytes: number
    csv_max_rows: number
    allowed_image_url_prefixes: string[]
    mock_wp_enabled: boolean
  }
}

export type BulkCriterion = 'duplicates' | 'orphan' | 'no_alt' | 'older_than' | 'larger_than'

export type UploadStatus = 'original' | 'size' | 'variant' | 'untracked'
export type Bucket = { files: number; bytes: number }

export interface UploadsInfo {
  source: 'wordpress'
  storage?: string | null
  folders: number
  folders_failed: number
  failed: { folder: string; error: string }[]
  files: number
  bytes: number
  finished_at: string
}

export interface UploadsSource {
  /** null = not checked yet, false = snippet not installed on the site, true = ready */
  endpoint: boolean | null
  storage: string | null
  checked_at: string | null
  scanned_at: string | null
  info: UploadsInfo | null
  job: JobSnapshot | null
}

export interface UploadsSummary {
  scanned_at: string | null
  info: UploadsInfo | null
  files: number
  bytes: number
  by_status: Record<UploadStatus, Bucket>
  variants: Record<string, Bucket>
  by_ext: (Bucket & { ext: string })[]
  library: { items: number; originals_bytes: number; sizes_bytes: number; sizes_count: number; missing_originals: number | null }
  public_base: string | null
  job: JobSnapshot | null
}

export interface UploadFolder {
  name: string
  path: string
  files: number
  bytes: number
  untracked_files: number
  untracked_bytes: number
  subfolders: boolean
}

export interface UploadFolders {
  prefix: string
  total: Bucket
  here: Bucket & { untracked_files: number; untracked_bytes: number }
  folders: UploadFolder[]
}

export interface UploadItem {
  id: number
  path: string
  folder: string
  name: string
  ext: string
  size: number
  updated_at: string | null
  status: UploadStatus
  detail: string | null
  media_id: number | null
  url: string | null
}

export interface User {
  id: number
  email: string
  name: string
  role: 'admin' | 'user'
  status: 'active' | 'pending' | 'disabled'
  created_at: string
  last_login_at: string | null
}

export interface AuthStatus {
  has_users: boolean
  registration_open: boolean
}
