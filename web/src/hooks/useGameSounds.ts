// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useEffect: per reagire ai cambiamenti dello stato suonando qualcosa (effetto collaterale).
import { useEffect } from 'react'
// Funzione che sintetizza un suono con Web Audio ('hit', 'sunk' o 'win').
import { playSound } from '../sound'
// Tipo dello stato della partita prodotto dal reducer.
import type { GameState } from '../state/reducer'

/**
 * Hook personalizzato che suona gli effetti della partita (se attivi): colpo, affondamento,
 * vittoria. Non restituisce nulla: si limita a reagire ai cambiamenti dello stato.
 *
 * @param enabled true se l'utente ha acceso i suoni con l'interruttore nella testata
 * @param state   stato della partita; ci servono solo due campi, estratti con la
 *                destrutturazione direttamente nella firma:
 *                - `lastShot`: ultimo colpo sparato (da noi o dall'avversario) con il risultato
 *                - `gameOver`: dati di fine partita (vincitore), null finché si gioca
 */
export function useGameSounds(enabled: boolean, { lastShot, gameOver }: GameState) {
  // Primo effetto: suono del colpo. Il reducer crea un nuovo oggetto lastShot a ogni sparo,
  // quindi il riferimento cambia e React riesegue l'effetto una volta per ogni colpo.
  useEffect(() => {
    // Suona solo se i suoni sono accesi, c'è un colpo e non è andato a vuoto ('miss' è muto):
    // in quel caso result vale 'hit' (colpito) o 'sunk' (affondato), che sono proprio
    // i nomi dei suoni accettati da playSound.
    if (enabled && lastShot && lastShot.result !== 'miss') playSound(lastShot.result)
    // Dipendenze: si riesegue quando arriva un nuovo colpo o quando si accendono/spengono i suoni.
  }, [enabled, lastShot])
  // Secondo effetto, separato dal primo così ognuno ha le proprie dipendenze: la vittoria.
  useEffect(() => {
    // "?." (optional chaining): se gameOver è null l'espressione vale undefined senza errori.
    // Suona la fanfara solo se la partita è finita e il vincitore siamo noi ('you').
    if (enabled && gameOver?.winner === 'you') playSound('win')
    // Si riesegue quando cambia l'esito della partita o lo stato dei suoni.
  }, [enabled, gameOver])
}
