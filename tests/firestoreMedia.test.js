import assert from 'node:assert/strict'
import test from 'node:test'
import { attachments, fileView, formatSize, imageKey, inlineImages, joinPieces } from '../src/firestoreMedia.js'

test('matches Outlook pictures by attachment ID, whatever login saved them', () => {
  const address = (token) => `service.svc/s/GetFileAttachment?id=AAMk%2Fx%2B%3D&X-OWA-CANARY=${token}`
  assert.equal(imageKey(address('first')), 'attachment:AAMk/x+=')
  assert.equal(imageKey(address('second')), imageKey(address('first')))
  assert.equal(imageKey('https://guc.edu.eg/logo.png'), 'https://guc.edu.eg/logo.png')
  assert.equal(imageKey('media:1'), 'media:1')
})

test('separates pictures in the text from attached files', () => {
  const email = { media: [{ name: 'a.png', src: 'media:1', id: '1' }, { name: 'b.pdf', id: '2' }, { name: 'c.zip', status: 'too_large' }] }
  assert.deepEqual(inlineImages(email).map((entry) => entry.name), ['a.png'])
  assert.deepEqual(attachments(email).map((entry) => entry.name), ['b.pdf', 'c.zip'])
  assert.deepEqual(attachments({}), [])
})

test('displays only known formats and never trusts the type the sender gave', () => {
  assert.deepEqual(fileView({ id: '1', name: 'Photo.JPG', type: 'text/html' }), { kind: 'image', type: 'image/jpeg' })
  assert.deepEqual(fileView({ id: '1', name: 'pasted', type: 'image/png' }), { kind: 'image', type: 'image/png' })
  assert.deepEqual(fileView({ id: '1', name: 'Sheet 1.pdf' }, true), { kind: 'pdf', type: 'application/pdf' })
  assert.equal(fileView({ id: '1', name: 'Sheet 1.pdf' }, false), null)
  for (const name of ['page.html', 'notes.docx', 'archive.zip', 'constructor', 'x.constructor']) {
    assert.equal(fileView({ id: '1', name, type: 'text/html' }), null, name)
  }
  assert.equal(fileView({ name: 'cleared.png', status: 'cleared' }), null)
})

test('joins split files and shows readable sizes', () => {
  assert.deepEqual([...joinPieces([new Uint8Array([1, 2]), new Uint8Array([3])])], [1, 2, 3])
  assert.equal(formatSize(300), '1 KB')
  assert.equal(formatSize(2.5 * 1024 * 1024), '2.5 MB')
  assert.equal(formatSize(0), '')
})
