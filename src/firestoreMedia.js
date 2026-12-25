import { collection, doc, getDoc, getDocs } from 'firebase/firestore'

const MEDIA_COLLECTION = import.meta.env?.VITE_FIRESTORE_MEDIA_COLLECTION || 'emailMedia'
const loaded = new Map()

// Outlook puts a per-login token in picture addresses, so those are identified by attachment ID.
// mail-updater/media.py has the same rule.
export function imageKey(source) {
  if (!source?.includes('GetFileAttachment')) return source || ''
  const id = new URL(source, 'https://mail.guc.edu.eg/owa/').searchParams.get('id')
  return id ? `attachment:${id}` : source
}

export function mediaEntries(email) {
  return Array.isArray(email?.media) ? email.media : []
}

export const inlineImages = (email) => mediaEntries(email).filter((entry) => entry.src && entry.id)
export const attachments = (email) => mediaEntries(email).filter((entry) => !entry.src)

// What a browser can display. The type comes from this list, never from the sender, so a file
// cannot pass itself off as a web page and run as part of this site.
const VIEWABLE = {
  image: { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml' },
  pdf: { pdf: 'application/pdf' },
  video: { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/mp4' },
  audio: { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' },
  text: Object.fromEntries(['txt', 'csv', 'log', 'md', 'json', 'xml', 'ics', 'java', 'py', 'c', 'cpp', 'h', 'js', 'sql', 'm', 'v', 'vhd'].map((name) => [name, 'text/plain'])),
}

export function fileView(entry, hasPdfViewer = globalThis.navigator?.pdfViewerEnabled !== false) {
  if (!entry?.id) return null
  const extension = /\.([a-z0-9]+)$/i.exec(entry.name || '')?.[1].toLowerCase()
  for (const [kind, types] of Object.entries(VIEWABLE)) {
    const type = extension ? Object.hasOwn(types, extension) && types[extension] : Object.values(types).find((known) => known === entry.type)
    // Phones without a built-in PDF viewer download it instead.
    if (type) return kind === 'pdf' && !hasPdfViewer ? null : { kind, type }
  }
  return null
}

export function formatSize(bytes) {
  if (!(bytes > 0)) return ''
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function joinPieces(pieces) {
  const bytes = new Uint8Array(pieces.reduce((total, piece) => total + piece.length, 0))
  let offset = 0
  for (const piece of pieces) { bytes.set(piece, offset); offset += piece.length }
  return bytes
}

async function fetchFile(db, id) {
  const file = await getDoc(doc(db, MEDIA_COLLECTION, id))
  if (!file.exists()) throw new Error('This file is not in the archive.')
  if (!file.data().chunks) return file.data().data.toUint8Array()
  // Pieces are named 0000, 0001, … and Firestore returns them in name order.
  const pieces = await getDocs(collection(db, MEDIA_COLLECTION, id, 'chunks'))
  if (pieces.size !== file.data().chunks) throw new Error('This file is incomplete in the archive.')
  return joinPieces(pieces.docs.map((piece) => piece.data().data.toUint8Array()))
}

// Each file is read from Firestore once per visit.
export function loadFile(db, id) {
  if (!loaded.has(id)) {
    const file = fetchFile(db, id)
    file.catch(() => loaded.delete(id))
    loaded.set(id, file)
  }
  return loaded.get(id)
}

export async function downloadFile(db, entry) {
  // Always a plain download: opening an attachment here would let it run as part of this site.
  const url = URL.createObjectURL(new Blob([await loadFile(db, entry.id)], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = entry.name || 'attachment'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function dataUrl(bytes, type) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(new Blob([bytes], { type }))
  })
}

export async function showInlineImages(db, email, frameDocument) {
  const entries = new Map(inlineImages(email).map((entry) => [entry.src, entry]))
  await Promise.allSettled([...frameDocument.querySelectorAll('img[src]')].map(async (image) => {
    const entry = entries.get(imageKey(image.getAttribute('src')))
    if (entry) image.src = await dataUrl(await loadFile(db, entry.id), entry.type || 'image/png')
  }))
}
