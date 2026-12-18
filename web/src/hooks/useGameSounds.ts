// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 Nicola Palmieri
import { useEffect } from 'react'
import { playSound } from '../sound'
import type { GameState } from '../state/reducer'

/** Suoni (se attivi): colpo, affondamento, vittoria. */
export function useGameSounds(enabled: boolean, { lastShot, gameOver }: GameState) {
  useEffect(() => {
    if (enabled && lastShot && lastShot.result !== 'miss') playSound(lastShot.result)
  }, [enabled, lastShot])
  useEffect(() => {
    if (enabled && gameOver?.winner === 'you') playSound('win')
  }, [enabled, gameOver])
}
