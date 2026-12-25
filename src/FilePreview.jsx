import { useEffect, useState } from 'react'
import { Spinner } from '@fluentui/react-components'
import { getFirebaseServices } from './firebaseClient.js'
import { fileView, loadFile } from './firestoreMedia.js'

// Shows a picture, PDF, video, sound or text file from the archive.
export default function FilePreview({ entry, thumbnail = false }) {
  const { kind, type } = fileView(entry)
  const [content, setContent] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let current = true
    let url = ''
    setContent('')
    setError('')
    loadFile(getFirebaseServices().db, entry.id).then((bytes) => {
      if (!current) return
      if (kind === 'text') { setContent(new TextDecoder().decode(bytes)); return }
      url = URL.createObjectURL(new Blob([bytes], { type }))
      setContent(url)
    }).catch((loadError) => {
      if (current) setError(loadError instanceof Error ? loadError.message : 'The file could not be loaded.')
    })
    return () => { current = false; if (url) URL.revokeObjectURL(url) }
  }, [entry.id, kind, type])

  const failed = () => setError('This file could not be displayed. Download it instead.')
  if (error) return <p className="file-message" role="alert">{thumbnail ? 'No preview' : error}</p>
  if (!content) return <div className="file-message"><Spinner size="small" label={thumbnail ? undefined : 'Loading file'} aria-label={`Loading ${entry.name}`} /></div>
  if (kind === 'image') return <img className="file-view" src={content} alt={entry.name} onError={failed} />
  if (kind === 'pdf') return <iframe className="file-view" src={content} title={entry.name} />
  if (kind === 'video') return <video className="file-view" src={content} controls onError={failed} />
  if (kind === 'audio') return <audio className="file-view" src={content} controls onError={failed} />
  return <pre className="file-view" dir="auto" tabIndex={0}>{content}</pre>
}
