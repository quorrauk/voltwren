import { BADGES } from '../content/badges';
import { done } from '../state';

export function Badges() {
  const got = BADGES.filter((b) => b.has(done.value));
  return (
    <div class="page">
      <h1>Badges</h1>
      <p class="lead">{got.length} of {BADGES.length} earned.</p>
      <ul class="badges">
        {BADGES.map((b) => {
          const have = got.includes(b);
          return (
            <li key={b.id} class={have ? 'have' : ''}>
              <svg viewBox="0 0 40 40" width="40" aria-hidden="true"><rect x="8" y="8" width="24" height="24" rx="3" />{[13, 20, 27].map((n) => <path key={n} d={`M${n} 8V2M${n} 38v-6M8 ${n}H2M38 ${n}h-6`} />)}{have && <path class="tick" d="M14 20l4 5 8-10" />}</svg>
              <div><b>{b.name}</b><p>{b.how}</p>{have && <span class="ok">Earned</span>}</div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
