// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// Suoni sintetizzati con Web Audio: nessun file audio, nessuna licenza esterna.
// Disattivati di default; si attivano solo dopo un gesto dell'utente (il toggle).
// (I browser bloccano l'audio finché l'utente non interagisce con la pagina.)

// Tipi di suono: colpo a segno, nave affondata, vittoria.
export type SoundKind = 'hit' | 'sunk' | 'win'

// Contesto audio condiviso, creato alla prima riproduzione e poi riutilizzato
// (crearne uno a ogni suono sprecherebbe risorse e i browser ne limitano il numero).
let ctx: AudioContext | null = null

/** Suona una nota: oscillatore → volume che sfuma → altoparlanti.
 * `start` e `dur` sono in secondi a partire da adesso; restituisce l'oscillatore così
 * il chiamante può modificarne ancora la frequenza. */
function tone(ac: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, vol = 0.18) {
  // Generatore di un'onda periodica (la "voce" della nota).
  const osc = ac.createOscillator()
  // Nodo di guadagno: controlla il volume.
  const gain = ac.createGain()
  // Forma d'onda: 'triangle' è morbida, 'square' più ruvida e "da videogioco".
  osc.type = type
  // Altezza della nota (Hz), fissata nell'istante d'inizio.
  osc.frequency.setValueAtTime(freq, ac.currentTime + start)
  // Volume iniziale.
  gain.gain.setValueAtTime(vol, ac.currentTime + start)
  // Il volume scende in modo esponenziale fino a quasi zero (0 non è ammesso dalla rampa
  // esponenziale): la nota sfuma invece di troncarsi con un click.
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + start + dur)
  // Collega la catena: oscillatore → guadagno → uscita audio.
  osc.connect(gain).connect(ac.destination)
  // Programma inizio e fine della nota.
  osc.start(ac.currentTime + start)
  osc.stop(ac.currentTime + start + dur)
  return osc
}

/** Riproduce un effetto sonoro. Va chiamata solo se l'utente ha attivato i suoni. */
export function playSound(kind: SoundKind) {
  // Crea il contesto audio alla prima chiamata (??= assegna solo se è null).
  ctx ??= new AudioContext()
  // Copia locale: TypeScript sa che non è null.
  const ac = ctx
  // Il browser può sospendere il contesto (es. scheda in background): lo riattiva.
  // `void` indica che non aspettiamo la promessa restituita.
  if (ac.state === 'suspended') void ac.resume()
  if (kind === 'hit') {
    // tonfo: frequenza che scende in fretta
    // (da 180 Hz a 60 Hz in un quarto di secondo, come un'esplosione sorda).
    const o = tone(ac, 180, 0, 0.25, 'triangle', 0.3)
    o.frequency.exponentialRampToValueAtTime(60, ac.currentTime + 0.25)
  } else if (kind === 'sunk') {
    // Nave affondata: tre note discendenti (Mi, Si, Mi più basso) a 0,12 s l'una dall'altra.
    // Il `;` iniziale evita che la riga venga unita alla precedente (niente `;` a fine riga).
    ;[330, 247, 165].forEach((f, i) => tone(ac, f, i * 0.12, 0.3, 'square', 0.08))
  } else {
    // Vittoria: arpeggio ascendente di Do maggiore (Do, Mi, Sol, Do all'ottava superiore).
    ;[523, 659, 784, 1047].forEach((f, i) => tone(ac, f, i * 0.11, 0.35, 'triangle'))
  }
}
