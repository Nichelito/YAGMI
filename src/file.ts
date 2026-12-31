import { exportBackup } from './db'
import { dayKey } from './logic'

const saveFile = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
export const saveBackup = async () => saveFile(await exportBackup(), `yagmi-backup-${dayKey(new Date())}.json`)
