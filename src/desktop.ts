import type { Synced, TableName } from './logic'

export interface VaultName { name: string; dir: string }
export interface Update { version: string; url: string }
/** What the Linux app offers, see desktop/preload.cjs. */
interface Desktop {
  version: string
  /** Opened for the first time since an update. */
  updated: boolean
  /** The folder new vaults are suggested in. */
  documents: string
  recent: VaultName[]
  vault: VaultName | null
  settings: string | null
  /** Why the last vault could not be opened. */
  problem: (VaultName & { code: string; file: string }) | null
  copies: string[]
  update: Update | null
  load(): Promise<Record<TableName, Synced[]>>
  write(vault: string, table: TableName, text: string): Promise<Synced[]>
  savePicture(vault: string, id: string, data: string): Promise<void>
  saveSettings(vault: string, text: string): Promise<void>
  writeTexts(vault: string, folder: 'notes' | 'journal', files: Record<string, string>): Promise<void>
  changes(): Promise<Partial<Record<TableName, Synced[]>>>
  listCopies(): Promise<string[]>
  goBack(name: string): Promise<void>
  pickFolder(): Promise<string | null>
  kind(dir: string): Promise<'vault' | 'empty' | 'other' | 'taken' | 'missing'>
  create(dir: string, content: { settings: string | null; tables: Record<string, Synced[]> }): Promise<void>
  open(dir: string): Promise<void>
  leave(): Promise<void>
  forget(dir: string): Promise<VaultName[]>
  showFolder(): Promise<string>
  lookForUpdate(): Promise<Update | null>
  /** Downloads and installs it, and starts the new version. Says so if that can't be done here. */
  install(): Promise<'restarting' | 'cancelled' | 'by hand'>
  onProgress(tell: (p: { step: 'download' | 'check' | 'install' | 'restart'; share: number }) => void): void
  download(): Promise<void>
  onUpdate(tell: (u: Update) => void): void
  /** Says whether a clock is running, so that closing the window asks first. */
  clock(runs: boolean): Promise<void>
  /** A message outside of the window, for when it isn't looked at. */
  tell(text: string): Promise<void>
  onClose(save: () => Promise<boolean>): void
}
/** The computer, when this is the Linux app. In the browser there is none, and what needs it is left out of the build. */
export const desk = import.meta.env.MODE === 'desktop' ? (window as unknown as { yagmi?: Desktop }).yagmi : undefined
