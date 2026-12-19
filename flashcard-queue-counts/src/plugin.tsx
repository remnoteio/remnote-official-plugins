import {
  declareIndexPlugin,
  renderWidget,
  useTrackerPlugin,
  WidgetLocation,
} from '@remnote/plugin-sdk';
import './counter.css';

const phases = [
  ['new', 'New'],
  ['learning', 'Learning'],
  ['review', 'Review'],
] as const;

function QueueCounter() {
  const snapshot = useTrackerPlugin((plugin) =>
    plugin.queue.getRemainingCardCounts(),
  );
  const counts = snapshot?.counts;
  if (!snapshot?.showCounts || !counts?.total) return null;
  return (
    <div className="queue-counts" aria-label="Cards left in this queue">
      {phases.map(([phase, label]) => (
        <span
          key={phase}
          className={`count count-${phase}`}
          aria-current={snapshot.currentPhase === phase || undefined}
        >
          <b>{counts[phase]}</b> {label}
        </span>
      ))}
    </div>
  );
}

// Sandboxed plugins load every widget from index.html with ?widgetName=.
if (
  new URLSearchParams(location.search).get('widgetName') === 'queue-counter'
) {
  renderWidget(QueueCounter);
} else {
  declareIndexPlugin(
    async (plugin) => {
      await plugin.app.registerWidget(
        'queue-counter',
        WidgetLocation.FlashcardBelowAnswerButtons,
        { dimensions: { height: 'auto', width: '100%' } },
      );
    },
    async () => {},
  );
}
