import type { ComponentType } from 'react';
import type { GameEngineContext } from '../../sdk/pluginAdapters';
import { DiceGame } from './DiceGame';
import { LimboGame } from './LimboGame';
import { LinesGame } from './LinesGame';
import { FlipGame } from './FlipGame';
import { WheelGame } from './WheelGame';
import { MinesGame } from './MinesGame';
import { PlinkoGame } from './PlinkoGame';
import { KenoGame } from './KenoGame';
import { PumpGame } from './PumpGame';
import { SlideGame } from './SlideGame';
import { HiloGame } from './HiloGame';
import { BlackjackGame } from './BlackjackGame';
import { RouletteGame } from './RouletteGame';
import { SnakesGame } from './SnakesGame';
import { ChickenGame } from './ChickenGame';
import { MarbleRaceGame } from './MarbleRaceGame';
import { BlocksGame } from './BlocksGame';

export interface PlayableGameEntry {
  id: string;
  portId: string;
  name: string;
  component: ComponentType<{ engine: GameEngineContext; onBack?: () => void }>;
}

/**
 * Central registry importing all 17 playable games wired to the pluggable
 * Fairness, Wallet, and Database adapter context (`GameEngineContext`).
 */
export const PLAYABLE_GAMES: PlayableGameEntry[] = [
  { id: 'dice', portId: 'port-dice', name: 'Dice', component: DiceGame },
  { id: 'plinko', portId: 'port-plinko', name: 'Plinko', component: PlinkoGame },
  { id: 'keno', portId: 'port-keno', name: 'Keno', component: KenoGame },
  { id: 'blackjack', portId: 'port-blackjack', name: 'Blackjack', component: BlackjackGame },
  { id: 'limbo', portId: 'port-limbo', name: 'Limbo', component: LimboGame },
  { id: 'roulette', portId: 'port-roulette', name: 'Roulette', component: RouletteGame },
  { id: 'mines', portId: 'port-mines', name: 'Mines', component: MinesGame },
  { id: 'chicken', portId: 'port-chicken', name: 'Chicken Cross', component: ChickenGame },
  { id: 'lines', portId: 'port-lines', name: 'Lines', component: LinesGame },
  { id: 'snakes', portId: 'port-snakes', name: 'Snakes', component: SnakesGame },
  { id: 'slide', portId: 'port-slide', name: 'Slide', component: SlideGame },
  { id: 'flip', portId: 'port-flip', name: 'Flip', component: FlipGame },
  { id: 'marble-race', portId: 'port-marble-race', name: 'Marble Race', component: MarbleRaceGame },
  { id: 'wheel', portId: 'port-wheel', name: 'Wheel', component: WheelGame },
  { id: 'pump', portId: 'port-pump', name: 'Pump', component: PumpGame },
  { id: 'hilo', portId: 'port-hilo', name: 'Hilo', component: HiloGame },
  { id: 'blocks', portId: 'port-blocks', name: 'Blocks', component: BlocksGame },
];

export const GAME_BY_PORT_ID = new Map<string, PlayableGameEntry>(
  PLAYABLE_GAMES.map((g) => [g.portId, g]),
);

// Convenient aliases for pre-existing port slugs
GAME_BY_PORT_ID.set('port-classic-dice', PLAYABLE_GAMES[0]);
GAME_BY_PORT_ID.set('port-ultimate-dice', PLAYABLE_GAMES[0]);
GAME_BY_PORT_ID.set('port-crash', PLAYABLE_GAMES[4]); // Limbo-style multiplier engine
