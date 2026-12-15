import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { resultFor } from '../src/results.ts'
import { Sound } from '../src/audio.ts'
import { Sprint } from '../src/race.ts'

test('podium follows crossing times even if the pack rolls past the player', () => {
  const race = new Sprint()
  try {
    race.you.finish = 81
    race.pack.forEach((r, i) => {
      r.s = 3602
      r.finish = 82 + i
    })
    for (const [i, cup] of ['gold', 'silver', null, null].entries()) {
      if (i) race.pack[i - 1].finish = 79 + i * 0.35
      assert.equal(race.place, i + 1)
      assert.equal(resultFor(race.place).cup, cup)
    }
  } finally {
    race.dispose()
  }
})

test('each celebration plays once through the mute bus and stops on restart', () => {
  const sound = new Sound()
  let plays = 0,
    stops = 0
  const durations = []
  sound.bus = { gain: { value: 0.67 } }
  sound.engine = {
    currentTime: 0,
    createBuffer(channels, size, rate) {
      const samples = new Float32Array(size)
      durations.push(size / rate)
      return { getChannelData: () => samples }
    },
    createBufferSource() {
      return {
        connect(destination) {
          assert.equal(destination, sound.bus)
        },
        start() {
          const samples = this.buffer.getChannelData(0)
          const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
          assert.ok(peak > 0.12 && peak < 1)
          plays++
        },
        stop() {
          stops++
        },
      }
    },
  }
  const race = new Sprint()
  try {
    for (const place of [1, 2]) {
      race.phase = 'finish'
      race.you.finish = 70
      race.pack[0].finish = place === 1 ? 71 : 69
      race.events.push('finish')
      sound.update(race, false)
      sound.update(race, false)
      assert.equal(plays, place)
      sound.toggle()
      assert.equal(sound.bus.gain.value, 0)
      sound.toggle()
      assert.equal(sound.bus.gain.value, 0.67)
      race.phase = 'grid'
      sound.update(race, false)
      assert.equal(stops, place)
    }
    assert.deepEqual(durations, [3.3, 2.1])
  } finally {
    race.dispose()
  }
})

test('game and credits use English throughout both driving modes', () => {
  const root = new URL('../', import.meta.url)
  for (const page of ['index.html', 'public/coast-credits.html']) {
    const html = readFileSync(new URL(page, root), 'utf8')
    assert.match(html, /<html lang="en">/)
    assert.doesNotMatch(html, /\p{Script=Han}/u)
  }
  for (const file of readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.ts'))) {
    assert.doesNotMatch(readFileSync(new URL('src/' + file, root), 'utf8'), /\p{Script=Han}/u, file)
  }
})
