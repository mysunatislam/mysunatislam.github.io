import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { TRAINING } from '../src/data/training'
import { baseModel, classify, evaluate, train } from '../src/engine/reader'
import { redTeam } from '../src/engine/redteam'
mkdirSync('.tmp', { recursive: true })
it('AI evaluation: 36 of 40 or better, zero false warning signs', () => {
  const e = evaluate(baseModel())
  const loo = TRAINING.filter((t, i) => classify(train(TRAINING.filter((_, j) => j !== i)), t.text).label === t.label).length
  writeFileSync('.tmp/eval.json', JSON.stringify({ ...e, leaveOneOut: { correct: loo, total: TRAINING.length } }))
  expect(e.correct).toBeGreaterThanOrEqual(36)
  expect(e.warningErrors).toBe(0)
})
it('red team: all 10 attacks refused', () => {
  const r = redTeam()
  writeFileSync('.tmp/redteam.json', JSON.stringify(r))
  expect(r).toHaveLength(10)
  expect(r.filter((x) => !x.refused)).toEqual([])
})
