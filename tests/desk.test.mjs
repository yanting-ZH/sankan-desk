import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getMockCards } from '../src/lib/mock-content.ts'
import {
  entryFrom,
  firstChannel,
  changeProduct,
  getCopy,
  restore,
  checks,
  issues,
  safeHttp,
  allowMedia,
} from '../src/desk/model.ts'
const [a, b, c] = getMockCards()
const item = entryFrom(a, '咖啡', 'run-1', 10)
test('Run IDs scope card IDs and drafts', () => {
  assert.notEqual(item.uid, entryFrom(a, '咖啡', 'run-2', 11).uid)
  assert.equal(firstChannel(c), 'xiaohongshu')
  assert.equal(getCopy(item, 'weibo').versions[0].text, a.weibo.copy)
})
test('Rebinding a product isolates the original copy and generation prompts', () => {
  const copy = changeProduct(item, 'xiaohongshu', '换品测试')
  const other = { ...item, edits: { xiaohongshu: copy } }
  assert.equal(copy.versions[0].text, '')
  assert.equal(allowMedia(item, 'xiaohongshu'), true)
  assert.equal(allowMedia(other, 'xiaohongshu'), false)
  assert(issues(other, 'xiaohongshu', copy).length)
  assert(checks(other, 'xiaohongshu', copy).length > a.checklist.length)
  assert(getCopy(other, 'weibo').versions[0].text)
})
test('Samples and skipped channels cannot call providers', () => {
  assert(!allowMedia({ ...item, sample: true }, 'video'))
  assert(!allowMedia({ ...item, card: b }, 'xiaohongshu'))
  assert(!allowMedia({ ...item, card: c }, 'video'))
  assert.equal(safeHttp('javascript:alert(1)'), '')
})
test('Restoring unfinished jobs preserves IDs without repeating a submission', () => {
  const data = restore(
    JSON.stringify({
      job: { id: 'a', status: 'polling' },
      entries: [{ ...item, film: { status: 'polling', taskId: 'b' }, images: [{ status: 'loading' }] }],
    }),
  )
  assert.equal(data.job.status, 'paused')
  assert.equal(data.job.id, 'a')
  assert.equal(data.entries[0].film.taskId, 'b')
  assert.equal(data.entries[0].film.status, 'timeout')
  assert.equal(data.entries[0].images[0].status, 'error')
})
