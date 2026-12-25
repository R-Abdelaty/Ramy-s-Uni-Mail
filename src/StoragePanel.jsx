import { useEffect, useMemo, useState } from 'react'
import { Button, Switch } from '@fluentui/react-components'
import { ChevronDown16Regular, ChevronUp16Regular } from '@fluentui/react-icons'
import { getFirebaseServices } from './firebaseClient.js'
import { formatSize } from './firestoreMedia.js'
import {
  AUTO_CLEAR_AT, AUTO_CLEAR_TO, FREE_BYTES, MB, clearFilesBefore, filesBefore, monthsAgo, saveAutoClear, storageUse,
  subscribeAutoClear, totalSize,
} from './mediaStorage.js'

const AGES = [[12, 'older than 1 year'], [6, 'older than 6 months'], [3, 'older than 3 months'], [1, 'older than 1 month'], [0, 'of any age']]

function errorText(error, fallback) {
  if (error?.code === 'permission-denied') return 'Firestore refused this. Publish the latest firestore.rules in the Firebase console, then try again.'
  return error instanceof Error ? error.message : fallback
}

export default function StoragePanel({ emails, onCleared }) {
  const [open, setOpen] = useState(false)
  const [autoClear, setAutoClear] = useState(null)
  const [months, setMonths] = useState(12)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const use = useMemo(() => storageUse(emails), [emails])
  const files = useMemo(() => filesBefore(emails, monthsAgo(months)), [emails, months])
  const percent = Math.min(100, (use.total / FREE_BYTES) * 100)
  const nearlyFull = use.total >= AUTO_CLEAR_AT
  const label = `${files.length} ${files.length === 1 ? 'file' : 'files'} (${formatSize(totalSize(files)) || '0 KB'})`

  useEffect(() => subscribeAutoClear(getFirebaseServices().db, setAutoClear,
    (loadError) => setError(errorText(loadError, 'The auto clear setting could not be loaded.'))), [])

  async function changeAutoClear(enabled) {
    setError('')
    try {
      await saveAutoClear(getFirebaseServices().db, enabled)
    } catch (saveError) {
      setError(errorText(saveError, 'The auto clear setting could not be saved.'))
    }
  }

  async function clear() {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const { count, bytes } = await clearFilesBefore(getFirebaseServices().db, monthsAgo(months))
      setStatus(`Cleared ${count} ${count === 1 ? 'file' : 'files'}, ${formatSize(bytes) || '0 KB'} freed.`)
    } catch (clearError) {
      setError(errorText(clearError, 'The files could not be cleared.'))
    } finally {
      setConfirming(false)
      setBusy(false)
      onCleared()
    }
  }

  return (
    <section className={`storage${nearlyFull ? ' is-nearly-full' : ''}`} aria-label="Storage">
      <button type="button" className="storage-summary" aria-expanded={open} aria-controls="storage-controls" onClick={() => setOpen(!open)}>
        <span className="storage-text">
          <span>{nearlyFull ? 'Storage almost full' : 'Storage'}</span>
          <span>{formatSize(use.total) || '0 KB'} of 1 GB</span>
          {open ? <ChevronDown16Regular aria-hidden="true" /> : <ChevronUp16Regular aria-hidden="true" />}
        </span>
        <span className="storage-track" role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
          <span style={{ width: `${percent}%` }} />
        </span>
      </button>
      {open && <div className="storage-controls" id="storage-controls">
        <p>Files {formatSize(use.media) || '0 KB'}, email text {formatSize(use.text) || '0 KB'}</p>
        <div className="storage-row">
          <Switch label="Auto clear" checked={autoClear === true} disabled={autoClear === null || busy}
            onChange={(_, data) => changeAutoClear(data.checked)} />
          <p>When files reach {AUTO_CLEAR_AT / MB} MB, the updater deletes the oldest until {AUTO_CLEAR_TO / MB} MB is left.</p>
        </div>
        {confirming ? (
          <div className="storage-row" role="group" aria-label="Confirm clearing">
            <p>Delete {label} for good? The emails stay.</p>
            <Button appearance="subtle" size="small" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
            <Button appearance="primary" size="small" disabled={busy} onClick={clear}>{busy ? 'Deleting…' : 'Delete'}</Button>
          </div>
        ) : (
          <div className="storage-row">
            <select aria-label="Files to clear" value={months} onChange={(event) => { setMonths(Number(event.target.value)); setStatus('') }}>
              {AGES.map(([value, text]) => <option key={value} value={value}>Files {text}</option>)}
            </select>
            <Button appearance="primary" size="small" disabled={!files.length} onClick={() => { setStatus(''); setConfirming(true) }}>
              {files.length ? `Clear ${label}` : 'Nothing to clear'}
            </Button>
          </div>
        )}
        {(error || status) && <p role={error ? 'alert' : 'status'}>{error || status}</p>}
      </div>}
    </section>
  )
}
