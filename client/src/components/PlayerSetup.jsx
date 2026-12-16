import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { TableScreen, SetupPanel, ChoiceGroup } from './TableScreen';
import {
  MIN_PLAYERS,
  MAX_PLAYERS,
  MIN_CUBES_PER_PLAYER,
  MAX_CUBES_PER_PLAYER,
  RECOMMENDED_CUBES,
  WIN_CONDITIONS,
  PLAYER_COLORS,
  generatePlayers
} from '../utils/constants';
import { GAME_MODES, GAME_MODE_IDS, resolveModeSettings, timerOnByDefault } from '@shared/rules';
import ArcaneToggle from '../spells/ArcaneToggle';

const PlayerSetup = ({ onBack, onStart }) => {
  const [playerCount, setPlayerCount] = useState(3);
  const [cubesPerPlayer, setCubesPerPlayer] = useState(RECOMMENDED_CUBES[3]);
  const [winCondition, setWinCondition] = useState(WIN_CONDITIONS.DEFAULT);
  const [playerNames, setPlayerNames] = useState(
    Array.from({ length: MAX_PLAYERS }, (_, i) => `Player ${i + 1}`)
  );
  const [debugMode, setDebugMode] = useState(false);
  const [mode, setMode] = useState('classic');
  const [arcane, setArcane] = useState(false);
  // Quick and Blitz fix the board, cubes and win line; Classic uses the choices below
  const settings = resolveModeSettings(mode, { cubesPerPlayer, winCondition });
  const isClassic = mode === 'classic';

  const handlePlayerCountChange = (count) => {
    setPlayerCount(count);
    // Auto-adjust cubes to recommended amount
    setCubesPerPlayer(RECOMMENDED_CUBES[count]);
  };

  const handlePlayerNameChange = (index, name) => {
    const newNames = [...playerNames];
    newNames[index] = name;
    setPlayerNames(newNames);
  };

  const handleStart = () => {
    const names = playerNames.slice(0, playerCount);
    const players = generatePlayers(playerCount, names, settings.cubesPerPlayer);
    onStart({
      players,
      mode,
      winCondition: settings.winCondition,
      cubesPerPlayer: settings.cubesPerPlayer,
      gridSize: settings.gridSize,
      turnSeconds: settings.turnSeconds,
      timerEnabled: timerOnByDefault(mode),
      arcane,
      debugMode
    });
  };

  const totalCubes = playerCount * cubesPerPlayer;
  const boardCapacity = settings.gridSize * settings.gridSize;
  const boardUsage = ((totalCubes / boardCapacity) * 100).toFixed(1);

  return (
    <TableScreen>
      <SetupPanel title="Setup Local Game" onBack={onBack} width="max-w-2xl lg:max-w-5xl">
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
        <div>
        <div>
          <ChoiceGroup
            label="Game mode"
            options={GAME_MODE_IDS.map((id) => ({ value: id, label: GAME_MODES[id].name }))}
            value={mode}
            onChange={setMode}
          />
          <p className="mt-2 text-center text-[0.9375rem] italic" style={{ color: 'var(--cc-bone-soft)' }}>
            {GAME_MODES[mode].tagline}
          </p>
          <ArcaneToggle enabled={arcane} onChange={setArcane} variant="table" />
        </div>

        <ChoiceGroup
          label="Number of players"
          options={Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => ({ value: MIN_PLAYERS + i, label: MIN_PLAYERS + i }))}
          value={playerCount}
          onChange={handlePlayerCountChange}
        />

        <fieldset className="cc-field">
          <legend className="cc-label">Player names</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: playerCount }).map((_, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <span className="cc-swatch" style={{ backgroundColor: PLAYER_COLORS[i] }} aria-hidden="true" />
                <input
                  type="text"
                  value={playerNames[i]}
                  onChange={(e) => handlePlayerNameChange(i, e.target.value)}
                  className="cc-input"
                  placeholder={`Player ${i + 1}`}
                  aria-label={`Player ${i + 1} name`}
                  maxLength={20}
                />
              </div>
            ))}
          </div>
        </fieldset>
        </div>

        <div>
        {isClassic && (<>
          <div className="cc-field">
            <label htmlFor="local-cubes" className="cc-label">
              Cubes per player: {cubesPerPlayer}
              <span className="cc-hint">recommended {RECOMMENDED_CUBES[playerCount]}</span>
            </label>
            <input
              id="local-cubes"
              type="range"
              min={MIN_CUBES_PER_PLAYER}
              max={MAX_CUBES_PER_PLAYER}
              value={cubesPerPlayer}
              onChange={(e) => setCubesPerPlayer(parseInt(e.target.value))}
              className="cc-range"
              style={{ '--fill': `${((cubesPerPlayer - MIN_CUBES_PER_PLAYER) / (MAX_CUBES_PER_PLAYER - MIN_CUBES_PER_PLAYER)) * 100}%` }}
            />
            <div className="cc-range-ends" aria-hidden="true">
              <span>{MIN_CUBES_PER_PLAYER}</span>
              <span>{MAX_CUBES_PER_PLAYER}</span>
            </div>
            <p className="mt-2 text-[0.9375rem]" style={{ color: 'var(--cc-bone-soft)' }}>
              Total cubes: {totalCubes} ({boardUsage}% of board)
              {parseFloat(boardUsage) > 30 && (
                <span className="cc-warn ml-2 inline-flex items-center gap-1">
                  <AlertTriangle size={14} aria-hidden="true" /> Might get crowded!
                </span>
              )}
            </p>
          </div>

          <ChoiceGroup
            label="Win condition"
            options={[WIN_CONDITIONS.MIN, 5, WIN_CONDITIONS.MAX].map((c) => ({ value: c, label: `${c} in a row` }))}
            value={winCondition}
            onChange={setWinCondition}
          />
        </>)}

        <div className="mt-7">
          <button type="button" onClick={handleStart} className="cc-plaque cc-plaque--seal">
            Start Game
          </button>
        </div>

        <label htmlFor="debug-mode" className="mt-4 flex items-center justify-center gap-2 text-sm cursor-pointer" style={{ color: 'var(--cc-bone-soft)' }}>
          <input
            type="checkbox"
            id="debug-mode"
            checked={debugMode}
            onChange={(e) => setDebugMode(e.target.checked)}
            className="cc-check"
          />
          Debug Mode
        </label>

        </div>
        </div>

        <div className="cc-note">
          <p className="cc-note__title">Game rules</p>
          <ul className="list-disc pl-5 space-y-0.5 lg:columns-2 lg:gap-10">
            <li>2-6 players. Get {settings.winCondition} in a row in any direction to win.</li>
            <li>Place cubes adjacent to existing ones.</li>
            <li>When out of cubes, you move an existing one.</li>
            <li>You can only move a cube if all remaining cubes stay connected (vertical/horizontal links only)</li>
          </ul>
        </div>
      </SetupPanel>
    </TableScreen>
  );
};

export default PlayerSetup;
