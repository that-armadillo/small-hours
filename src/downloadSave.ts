import { exportFilename, exportSave } from './saveFile'
import { useStore } from './store'

/** Downloads the save file and notes when, so the backup reminder knows. The file carries that time too. */
export function downloadSave() {
  const now = Date.now()
  useStore.getState().setPrefs({ lastExportAt: now })
  const { categories, sessions, worldSaves, prefs } = useStore.getState()
  const url = URL.createObjectURL(new Blob([exportSave({ categories, sessions, worldSaves, prefs }, now)], { type: 'application/json' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: exportFilename(now) })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
