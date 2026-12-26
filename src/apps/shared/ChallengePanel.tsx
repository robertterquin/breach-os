import { useId, useState } from 'react';
import { categories, challenges } from '../../game/challenges';
import {
  findChallenge,
  hashFlag,
  isCategoryOpen,
  isFinished,
  nextHint,
  repairStage,
  submitFlag,
} from '../../game/engine';
import { useGame } from '../../game/useGame';
import { HintDialog } from './HintDialog';
import './ChallengePanel.css';

type Message = { kind: 'ok' | 'error'; lines: string[] } | null;

/** The flag box under a clue: submit for this challenge, take a hint, reread hints taken. */
export function ChallengePanel({ challengeId }: { challengeId: string }) {
  const { game, setGame } = useGame();
  const [flag, setFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [hinting, setHinting] = useState(false);
  const inputId = useId();
  const challenge = findChallenge(challengeId)!;
  const solved = game.solved.includes(challengeId);
  const hintsTaken = challenge.hints.slice(0, game.hintsTaken[challengeId] ?? 0);
  const upcomingHint = nextHint(game, challengeId);

  const submit = async () => {
    if (busy) return;
    if (!flag.trim()) {
      setMessage({ kind: 'error', lines: ['Enter a flag first, e.g. FLAG{...}'] });
      return;
    }
    setBusy(true);
    const before = game;
    const hash = await hashFlag(flag);
    const other = challenges.find((c) => c.id !== challengeId && c.flagHash === hash);
    if (other) {
      setBusy(false);
      setMessage({
        kind: 'error',
        lines: [
          isCategoryOpen(before, other.category)
            ? `That's the flag for ${other.id} (${other.title}), not ${challengeId}. Switch to ${other.id} to submit it.`
            : `That flag is real, but ${other.category}/ is still locked. Come back later.`,
        ],
      });
      return;
    }

    const result = await submitFlag(before, flag, { id: challengeId });
    setBusy(false);
    setGame(result.state);
    if (result.outcome !== 'correct') {
      const unlockedFreeHint =
        nextHint(before, challengeId)?.cost !== 0 &&
        nextHint(result.state, challengeId)?.cost === 0;
      setMessage({
        kind: 'error',
        lines: [
          '✕ Not the flag. Check every character, then try again.',
          ...(unlockedFreeHint ? ['Hint 1 for this challenge is now free.'] : []),
        ],
      });
      return;
    }
    const unlocked = categories
      .filter(({ id }) => !isCategoryOpen(before, id) && isCategoryOpen(result.state, id))
      .map(({ id }) => `Unlocked: ${id}/`);
    setFlag('');
    setMessage({
      kind: 'ok',
      lines: [
        `✓ Correct. +${challenge.points} pts. Fragment recovered in notes.txt.`,
        ...unlocked,
        ...(repairStage(result.state) > repairStage(before) ? ['Repairing display drivers…'] : []),
        ...(isFinished(result.state) ? ['All 10 flags recovered.'] : []),
      ],
    });
  };

  return (
    <section className="challenge" aria-label={`Answer for ${challengeId}`}>
      <p className="challenge__head">
        <strong>{challengeId}</strong> · {challenge.title} · {challenge.points} pts ·{' '}
        {challenge.difficulty}
        {solved && <span className="challenge__solved"> ✓ solved</span>}
      </p>

      {hintsTaken.length > 0 && (
        <ol className="challenge__hints" aria-label="Hints taken">
          {hintsTaken.map((hint) => (
            <li key={hint}>{hint}</li>
          ))}
        </ol>
      )}

      {!solved && (
        <form
          className="challenge__form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label htmlFor={inputId} className="visually-hidden">
            Flag for {challengeId}
          </label>
          <input
            id={inputId}
            className="field challenge__flag"
            value={flag}
            placeholder="FLAG{...}"
            onChange={(event) => {
              setFlag(event.target.value);
              if (message?.kind === 'error') setMessage(null);
            }}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <button type="submit" className="btn">
            Submit flag
          </button>
          <button type="button" className="btn" onClick={() => setHinting(true)}>
            {upcomingHint?.cost === 0 ? 'Hint (free)' : 'Hint'}
          </button>
        </form>
      )}

      {message && (
        <div
          className={`challenge__message challenge__message--${message.kind}`}
          role={message.kind === 'error' ? 'alert' : 'status'}
        >
          {message.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}

      {hinting && <HintDialog challengeId={challengeId} onClose={() => setHinting(false)} />}
    </section>
  );
}
