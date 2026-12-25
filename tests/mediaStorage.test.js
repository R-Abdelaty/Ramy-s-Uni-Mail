import assert from 'node:assert/strict'
import test from 'node:test'
import { filesBefore, markCleared, monthsAgo, storageUse, storedFiles, totalSize } from '../src/mediaStorage.js'

const emails = [
  { id: 'new', date: '2026-09-20T10:00:00+03:00', media: [{ name: 'logo', id: 'L', size: 10 }, { name: 'big.zip', status: 'too_large', size: 9e9 }] },
  { id: 'old', date: '2026-01-05T10:00:00+03:00', media: [{ name: 'logo', id: 'L', size: 10 }, { name: 'a.pdf', id: 'A', size: 2_000_000 }] },
  { id: 'before media', date: '2025-01-05T10:00:00+03:00' },
]

test('counts a shared file once and only files that are really stored', () => {
  assert.equal(storedFiles(emails).length, 2)
  assert.equal(totalSize(storedFiles(emails)), 2_000_010)
  const use = storageUse(emails)
  assert.ok(use.media >= 2_000_010 && use.media < 2_100_000)
  assert.equal(use.total, use.media + use.text)
})

test('never clears an old file that a newer email still uses', () => {
  assert.deepEqual(filesBefore(emails, Date.parse('2026-06-01')).map((file) => file.id), ['A'])
  assert.deepEqual(filesBefore(emails, Date.parse('2026-12-01')).map((file) => file.id), ['L', 'A'])
})

test('marks cleared files without touching the others', () => {
  assert.deepEqual(markCleared(emails[1].media, new Set(['A'])),
    [{ name: 'logo', id: 'L', size: 10 }, { name: 'a.pdf', size: 2_000_000, status: 'cleared' }])
})

test('counts months back from today', () => {
  assert.equal(monthsAgo(6, new Date(2026, 11, 25)), new Date(2026, 5, 25).getTime())
})
