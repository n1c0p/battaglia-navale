// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Suoni sintetizzati con Web Audio: nessun file audio, nessuna licenza esterna.
// Disattivati di default; si attivano solo dopo un gesto dell'utente (il toggle).

export type SoundKind = 'hit' | 'sunk' | 'win'

let ctx: AudioContext | null = null

function tone(ac: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, vol = 0.18) {
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, ac.currentTime + start)
  gain.gain.setValueAtTime(vol, ac.currentTime + start)
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + start + dur)
  osc.connect(gain).connect(ac.destination)
  osc.start(ac.currentTime + start)
  osc.stop(ac.currentTime + start + dur)
  return osc
}

export function playSound(kind: SoundKind) {
  ctx ??= new AudioContext()
  const ac = ctx
  if (ac.state === 'suspended') void ac.resume()
  if (kind === 'hit') {
    // tonfo: frequenza che scende in fretta
    const o = tone(ac, 180, 0, 0.25, 'triangle', 0.3)
    o.frequency.exponentialRampToValueAtTime(60, ac.currentTime + 0.25)
  } else if (kind === 'sunk') {
    ;[330, 247, 165].forEach((f, i) => tone(ac, f, i * 0.12, 0.3, 'square', 0.08))
  } else {
    ;[523, 659, 784, 1047].forEach((f, i) => tone(ac, f, i * 0.11, 0.35, 'triangle'))
  }
}
