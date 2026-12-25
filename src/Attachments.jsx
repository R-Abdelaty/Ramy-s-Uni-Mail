import { useState } from 'react'
import { ArrowDownload16Regular } from '@fluentui/react-icons'
import { getFirebaseServices } from './firebaseClient.js'
import { attachments, downloadFile, formatSize } from './firestoreMedia.js'

const UNAVAILABLE = { too_large: 'too large to save', cleared: 'cleared to save space', failed: 'not saved yet', unsupported: 'cannot be saved' }

export default function Attachments({ email }) {
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const files = attachments(email)
  if (!files.length) return null

  async function download(entry) {
    setBusyId(entry.id)
    setError('')
    try {
      await downloadFile(getFirebaseServices().db, entry)
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'The file could not be downloaded.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="attachments" aria-label="Attachments">
      {files.map((entry, index) => (
        <button type="button" className="attachment" key={`${entry.id || entry.name}-${index}`}
          disabled={!entry.id || Boolean(busyId)} onClick={() => download(entry)}
          title={entry.id ? `Download ${entry.name}` : `${entry.name}: ${UNAVAILABLE[entry.status] || 'not saved'}`}>
          <ArrowDownload16Regular aria-hidden="true" />
          <span className="attachment-name" dir="auto">{entry.name}</span>
          <span className="attachment-size">
            {busyId && busyId === entry.id ? 'Loading…' : entry.id ? formatSize(entry.size) : UNAVAILABLE[entry.status] || 'not saved'}
          </span>
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
