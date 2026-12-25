import { collection, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'
import { loadEmailArchive } from './firebaseEmails.js'

export const MB = 1024 * 1024
export const FREE_BYTES = 1024 * MB
// mail-updater/config.py does the auto clearing with the same two numbers.
export const AUTO_CLEAR_AT = 800 * MB
export const AUTO_CLEAR_TO = 600 * MB
// mail-updater/firestore_archive.py splits larger files into pieces of this size.
const CHUNK_BYTES = 900_000
const BATCH_WRITES = 400
// Firestore also counts the index entries it makes for every document.
const DOCUMENT_OVERHEAD = 4096

// A file sent in many emails is stored once, and is as old as the newest of them.
export function storedFiles(emails) {
  const files = new Map()
  for (const email of emails) {
    const date = Date.parse(email.date) || 0
    for (const entry of Array.isArray(email.media) ? email.media : []) {
      if (!entry.id) continue
      const file = files.get(entry.id)
      if (file) file.date = Math.max(file.date, date)
      else files.set(entry.id, { id: entry.id, size: entry.size || 0, date })
    }
  }
  return [...files.values()]
}

export const totalSize = (files) => files.reduce((total, file) => total + file.size, 0)
const pieceCount = (file) => file.size > CHUNK_BYTES ? Math.ceil(file.size / CHUNK_BYTES) : 0

// An estimate: Firestore only reports the exact number in its own console.
export function storageUse(emails) {
  const encoder = new TextEncoder()
  const files = storedFiles(emails)
  const media = files.reduce((total, file) => total + file.size + (1 + pieceCount(file)) * DOCUMENT_OVERHEAD, 0)
  const text = emails.reduce((total, email) => total + encoder.encode(JSON.stringify(email)).length + DOCUMENT_OVERHEAD, 0)
  return { media, text, total: media + text }
}

export function monthsAgo(months, now = new Date()) {
  const date = new Date(now)
  date.setMonth(date.getMonth() - months)
  return date.getTime()
}

export const filesBefore = (emails, time) => storedFiles(emails).filter((file) => file.date < time)

export function markCleared(media, ids) {
  return media.map((entry) => {
    if (!ids.has(entry.id)) return entry
    const { id: _id, ...rest } = entry
    return { ...rest, status: 'cleared' }
  })
}

async function commitAll(db, items, write) {
  for (let start = 0; start < items.length; start += BATCH_WRITES) {
    const batch = writeBatch(db)
    items.slice(start, start + BATCH_WRITES).forEach((item) => write(batch, item))
    await batch.commit()
  }
}

// Files go first and the emails are marked after, so repeating a clear that stopped halfway finishes it.
export async function clearFilesBefore(db, time) {
  const mediaCollection = import.meta.env?.VITE_FIRESTORE_MEDIA_COLLECTION || 'emailMedia'
  const emailCollection = import.meta.env?.VITE_FIRESTORE_EMAIL_COLLECTION || 'emails'
  // Read again: the updater may have saved a newer email that uses one of these files.
  const { emails } = await loadEmailArchive(db)
  const files = filesBefore(emails, time)
  const ids = new Set(files.map((file) => file.id))
  const documents = files.flatMap((file) => {
    const reference = doc(db, mediaCollection, file.id)
    const pieces = collection(reference, 'chunks')
    return [reference, ...Array.from({ length: pieceCount(file) }, (_, number) => doc(pieces, String(number).padStart(4, '0')))]
  })
  await commitAll(db, documents, (batch, reference) => batch.delete(reference))
  const affected = emails.filter((email) => Array.isArray(email.media) && email.media.some((entry) => ids.has(entry.id)))
  await commitAll(db, affected, (batch, email) =>
    batch.update(doc(db, emailCollection, email.id), { media: markCleared(email.media, ids) }))
  return { count: files.length, bytes: totalSize(files) }
}

const sharedDocument = (db) => doc(db, 'userPreferences', 'shared')

export function subscribeAutoClear(db, onValue, onError) {
  return onSnapshot(sharedDocument(db), (snapshot) => onValue(snapshot.data()?.auto_clear_media === true), onError)
}

export async function saveAutoClear(db, enabled) {
  await setDoc(sharedDocument(db), { auto_clear_media: enabled, updated_at: serverTimestamp() }, { merge: true })
}
