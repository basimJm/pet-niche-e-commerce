import { useLocale } from '../context';
import { Badge } from '../kit/states';

export function StateBadge({ state }: { state: 'PENDING' | 'SETTLED' }) {
  const { t } = useLocale();
  return <Badge tone={state === 'SETTLED' ? 'good' : 'warn'}>{t(`admin.finance.state.${state}`)}</Badge>;
}

/** An amount that exists only once the entry is settled. */
export function SettledAmount({ value }: { value: number | null }) {
  const { money } = useLocale();
  return value === null ? <span>–</span> : <span className="num">{money(value)}</span>;
}
