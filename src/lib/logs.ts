export const ACTION_ICONS: Record<string, string> = {
  media_sync: 'sync',
  plugin_sync: 'extension',
  bulk_delete: 'delete_sweep',
  csv_import: 'upload_file',
  media_update: 'edit',
  media_rollback: 'history',
  media_upload: 'add_photo_alternate',
  connection_created: 'add_link',
  connection_updated: 'link',
  connection_activated: 'swap_horiz',
  connection_deleted: 'link_off',
  usage_scan: 'travel_explore',
  duplicate_check: 'content_copy',
  uploads_inventory: 'folder_open',
  uploads_source: 'cloud',
  user_registered: 'person_add',
  user_login: 'login',
  user_approved: 'how_to_reg',
  user_updated: 'manage_accounts',
  user_password_changed: 'key',
  user_password_reset: 'lock_reset',
  user_deleted: 'person_remove',
}

export const actionIcon = (action: string) => ACTION_ICONS[action] ?? 'receipt_long'

export function statusBadge(status: string): string {
  return (
    { success: 'badge-success', partial: 'badge-warning', failed: 'badge-danger', running: 'badge-accent' }[status] ?? 'badge-neutral'
  )
}
