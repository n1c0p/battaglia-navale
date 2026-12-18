// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
// useEffect: per reagire ai cambiamenti dello stato suonando qualcosa (effetto collaterale).
// useRef: per leggere l'interruttore dei suoni senza farne una dipendenza degli effetti.
import { useEffect, useRef } from 'react'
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
  // Valore corrente dell'interruttore, tenuto in una ref. Se `enabled` fosse una dipendenza
  // degli effetti qui sotto, accendere i suoni a metà partita rieseguirebbe gli effetti e
  // farebbe risuonare l'ultimo colpo (o la vittoria) anche se non è successo nulla di nuovo.
  const on = useRef(enabled)
  // Aggiorna la ref a ogni render, prima degli altri effetti (gli effetti girano nell'ordine
  // in cui sono dichiarati).
  useEffect(() => {
    on.current = enabled
  })
  // Primo effetto: suono del colpo. Il reducer crea un nuovo oggetto lastShot a ogni sparo,
  // quindi il riferimento cambia e React riesegue l'effetto una volta per ogni colpo.
  useEffect(() => {
    // Suona solo se i suoni sono accesi, c'è un colpo e non è andato a vuoto ('miss' è muto):
    // in quel caso result vale 'hit' (colpito) o 'sunk' (affondato), che sono proprio
    // i nomi dei suoni accettati da playSound.
    if (on.current && lastShot && lastShot.result !== 'miss') playSound(lastShot.result)
    // Dipendenza: solo l'arrivo di un nuovo colpo.
  }, [lastShot])
  // Secondo effetto, separato dal primo così ognuno ha le proprie dipendenze: la vittoria.
  useEffect(() => {
    // "?." (optional chaining): se gameOver è null l'espressione vale undefined senza errori.
    // Suona la fanfara solo se la partita è finita e il vincitore siamo noi ('you').
    if (on.current && gameOver?.winner === 'you') playSound('win')
    // Dipendenza: solo il cambio dell'esito della partita.
  }, [gameOver])
}
