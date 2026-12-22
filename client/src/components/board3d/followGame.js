import { planBoardChange, orderLine } from '@shared/view/boardEvents';
import { lookIndex } from './emblems.js';

const KINDS = ['frozen', 'warded'];

/**
 * Keeps the 3D table in step with the game. Call the returned function with
 * the latest state whenever anything changes: it works out what happened since
 * the last call and plays it (a drop, a slide, a spell, a win), or redraws the
 * whole table when the change is too big to be one step.
 *
 * It returns 'built' after a rebuild, 'redrawn' after a redraw, 'moved' when
 * cubes changed place, otherwise null.
 */
export const followGame = (table) => {
  let shown = null; // the last state drawn
  let looks = []; // each player's cube design, by place in the players list
  let room = 0; // cubes a tray was built for
  let run = 0; // goes up with every redraw, so late callbacks from before it do nothing
  const freezing = new Set(); // squares whose frost is still on its way

  const lookOf = (playerId, players) => looks[players.findIndex((p) => p.id === playerId)];
  const cubesOf = ({ board, players }) => {
    const counts = players.map((p) => p.cubesLeft);
    for (const id of Object.values(board)) counts[players.findIndex((p) => p.id === id)]++;
    return Math.max(...counts);
  };

  const showStatuses = (instant) => {
    for (const key of Object.keys(shown.board)) {
      for (const kind of KINDS) {
        const on = Boolean(shown.statuses[key]?.[kind]);
        if (kind === 'frozen' && on && freezing.has(key)) continue;
        table.setStatus(key, kind, on, { instant });
      }
    }
  };

  const redraw = (next, drop) => {
    run++;
    shown = next;
    freezing.clear();
    const { board, players } = next;
    const left = [];
    players.forEach((p, i) => (left[looks[i]] = p.cubesLeft));
    table.setCubes(Object.fromEntries(Object.entries(board).map(([key, id]) => [key, lookOf(id, players)])), left, { drop });
    showStatuses(true);
    if (next.selected) table.select(next.selected);
    if (next.winningLine.length) table.celebrate(orderLine(next.winningLine));
  };

  /** state: { board, players, gridSize, statuses, arcane, selected, winningLine } */
  return (next, { rebuild = false } = {}) => {
    const { board, players, gridSize, arcane, selected, winningLine } = next;
    const last = shown;
    const wanted = players.map((p, i) => lookIndex(p.color, i));
    const cubes = cubesOf(next);

    if (rebuild || !last || last.gridSize !== gridSize || String(wanted) !== String(looks) || cubes > room) {
      looks = wanted;
      room = cubes;
      table.build({ size: gridSize, players: looks, perPlayer: room });
      redraw(next, false);
      return 'built';
    }

    const lastSeq = last.arcane?.eventSeq ?? 0;
    const casts = arcane && arcane.eventSeq > lastSeq ? arcane.events.filter((e) => e.type === 'cast') : [];
    const burned = casts.filter((e) => e.spell === 'fireball').map((e) => e.target);
    const steps = planBoardChange(last.board, board, burned);
    const undone = last.winningLine.length > 0 && !winningLine.length;
    if (!steps || undone) {
      const kept = Object.keys(board).some((key) => last.board[key] !== undefined);
      redraw(next, !kept && Object.keys(board).length > 0);
      return 'redrawn';
    }

    shown = next;
    const mine = run;
    const playing = [];
    for (const e of casts) {
      if (e.spell === 'haste') playing.push(table.cast('haste', lookOf(e.player, players)));
      else if (e.spell === 'frost') {
        freezing.add(e.target);
        playing.push(table.cast('frost', e.target).then(() => {
          if (run !== mine) return;
          freezing.delete(e.target);
          showStatuses(true);
        }));
      } else playing.push(table.cast(e.spell, e.target));
    }
    for (const step of steps) {
      if (step.type === 'move') playing.push(table.move(step.from, step.to));
      else {
        const i = players.findIndex((p) => p.id === step.playerId);
        playing.push(table.place(step.key, looks[i], players[i].cubesLeft));
      }
    }
    if (selected !== last.selected) table.select(selected);
    showStatuses(false);
    if (winningLine.length && !last.winningLine.length) {
      Promise.all(playing).then(() => run === mine && table.celebrate(orderLine(winningLine)));
    }
    return steps.length || burned.length ? 'moved' : null;
  };
};
