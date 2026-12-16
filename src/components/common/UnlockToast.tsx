import { useEffect, useState } from 'react';
import { Database, Inbox, Unlock, X } from 'lucide-react';
import type { StageUnlockNotification } from '../../hooks/useCaseEngine';

interface UnlockToastProps {
  notification: StageUnlockNotification | null;
  onViewSchema: () => void;
  onReadDispatch: (dispatchId: string) => void;
  onDismiss: () => void;
  autoDismissMs?: number;
}

export function UnlockToast({
  notification,
  onViewSchema,
  onReadDispatch,
  onDismiss,
  autoDismissMs = 9500,
}: UnlockToastProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!notification || paused || autoDismissMs <= 0) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, autoDismissMs);
    return () => window.clearTimeout(timer);
  }, [notification, paused, autoDismissMs, onDismiss]);

  if (!notification) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="unlock-toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="gd-modal-enter fixed right-5 bottom-5 z-40 w-[348px] max-w-[calc(100vw-2.5rem)] rounded-md border border-[#D4A359]/40 bg-[#13171D] p-3.5 shadow-[0_16px_40px_rgba(0,0,0,0.65)]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-[#D4A359] uppercase">
            <Unlock className="h-3 w-3 shrink-0" strokeWidth={1.8} />
            <span>Archive Unlocked</span>
          </div>
          <p className="mt-1 text-xs font-semibold text-[#E6EDF3]">
            {notification.title}
          </p>
          {notification.newTables.length > 0 && (
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#8B949E]">
              Mounted:{' '}
              <span className="text-[#C9D1D9]">
                {notification.newTables.join(', ')}
              </span>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss unlock notification"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-[#222831] pt-2.5">
        <button
          type="button"
          onClick={() => {
            onViewSchema();
            onDismiss();
          }}
          data-testid="unlock-toast-view-schema"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#D4A359]/40 bg-[#D4A359]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#D4A359] transition-colors hover:bg-[#D4A359]/20"
        >
          <Database className="h-3 w-3 shrink-0" strokeWidth={1.7} />
          <span>View Schema</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onReadDispatch(notification.dispatchId);
            onDismiss();
          }}
          data-testid="unlock-toast-read-dispatch"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-1.5 text-[11px] font-medium text-[#C9D1D9] transition-colors hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#E6EDF3]"
        >
          <Inbox className="h-3 w-3 shrink-0" strokeWidth={1.7} />
          <span>Read Dispatch</span>
        </button>
      </div>
    </div>
  );
}
