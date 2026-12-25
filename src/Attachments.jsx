import { useRef, useState } from 'react'
import { Button } from '@fluentui/react-components'
import { ArrowDownload16Regular, Dismiss20Regular, Eye16Regular } from '@fluentui/react-icons'
import FilePreview from './FilePreview.jsx'
import { getFirebaseServices } from './firebaseClient.js'
import { attachments, downloadFile, fileView, formatSize } from './firestoreMedia.js'

const UNAVAILABLE = { too_large: 'too large to save', cleared: 'cleared to save space', failed: 'not saved yet', unsupported: 'cannot be saved' }

// `shown` is already displayed in place of the email's text, so it gets no thumbnail.
export default function Attachments({ email, shown }) {
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [viewed, setViewed] = useState(null)
  const dialogRef = useRef(null)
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

  function view(entry) {
    setViewed(entry)
    dialogRef.current.showModal()
  }

  const pictures = files.filter((entry) => entry !== shown && fileView(entry)?.kind === 'image')

  return (
    <section className="attachments" aria-label="Attachments">
      {pictures.length > 0 && <div className="thumbnails">
        {pictures.map((entry, index) => (
          <button type="button" className="thumbnail" key={`${entry.id}-${index}`} aria-label={`Open ${entry.name}`} title={entry.name} onClick={() => view(entry)}>
            <FilePreview entry={entry} thumbnail />
          </button>
        ))}
      </div>}
      {files.map((entry, index) => {
        const canView = Boolean(fileView(entry))
        return (
          <button type="button" className="attachment" key={`${entry.id || entry.name}-${index}`}
            disabled={!entry.id || Boolean(busyId)} onClick={() => canView ? view(entry) : download(entry)}
            title={entry.id ? `${canView ? 'Open' : 'Download'} ${entry.name}` : `${entry.name}: ${UNAVAILABLE[entry.status] || 'not saved'}`}>
            {canView ? <Eye16Regular aria-hidden="true" /> : <ArrowDownload16Regular aria-hidden="true" />}
            <span className="attachment-name" dir="auto">{entry.name}</span>
            <span className="attachment-size">
              {busyId && busyId === entry.id ? 'Loading…' : entry.id ? formatSize(entry.size) : UNAVAILABLE[entry.status] || 'not saved'}
            </span>
          </button>
        )
      })}
      {error && <p role="alert">{error}</p>}
      <dialog ref={dialogRef} className="file-dialog" aria-label={viewed?.name} onClose={() => setViewed(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
        {viewed && <div className="file-dialog-content">
          <header>
            <h2 dir="auto">{viewed.name}</h2>
            <Button appearance="subtle" icon={<ArrowDownload16Regular />} disabled={Boolean(busyId)} onClick={() => download(viewed)}>Download</Button>
            <Button appearance="subtle" icon={<Dismiss20Regular />} aria-label="Close" title="Close" onClick={() => dialogRef.current.close()} />
          </header>
          <FilePreview entry={viewed} />
        </div>}
      </dialog>
    </section>
  )
}
