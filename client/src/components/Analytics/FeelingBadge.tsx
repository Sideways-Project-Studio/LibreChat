import cn from '~/utils/cn';
import { feelingBadgeClass, formatFeeling } from './utils';
import type { FeelingScore } from './types';

type FeelingBadgeProps = {
  value: FeelingScore | number | null | undefined;
  className?: string;
};

export default function FeelingBadge({ value, className }: FeelingBadgeProps) {
  if (value == null) {
    return (
      <span
        className={cn(
          'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium text-text-secondary',
          className,
        )}
      >
        n/a
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
        feelingBadgeClass(value),
        className,
      )}
    >
      {formatFeeling(value)}
    </span>
  );
}
