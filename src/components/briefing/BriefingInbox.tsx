import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  FileText,
  KeyRound,
  Mail,
  MailOpen,
  Unlock,
} from 'lucide-react';
import type { PassphraseSubmitOutcome } from '../../hooks/useCaseEngine';
import type { CaseDispatch, CaseStageUnlock } from '../../types/case';

interface BriefingInboxProps {
  dispatches: CaseDispatch[];
  selectedDispatchId: string;
  readDispatchIds: string[];
  isCommunity?: boolean;
  communityAuthor?: string;
  stages?: readonly CaseStageUnlock[];
  unlockedStageIds?: readonly string[];
  onSelectDispatch: (dispatchId: string) => void;
  onSubmitPassphrase?: (
    stageId: string,
    input: string
  ) => Promise<PassphraseSubmitOutcome>;
}

export function BriefingInbox({
  dispatches,
  selectedDispatchId,
  readDispatchIds,
  isCommunity = false,
  communityAuthor,
  stages = [],
  unlockedStageIds = [],
  onSelectDispatch,
  onSubmitPassphrase,
}: BriefingInboxProps) {
  const [passphraseInput, setPassphraseInput] = useState('');
  const [passphraseError, setPassphraseError] = useState<string | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);

  const activeDispatch =
    dispatches.find((d) => d.id === selectedDispatchId) ?? dispatches[0] ?? null;

  useEffect(() => {
    setPassphraseInput('');
    setPassphraseError(null);
    setIsDecrypting(false);
  }, [activeDispatch?.id]);

  const unreadCount = dispatches.filter(
    (d) => !readDispatchIds.includes(d.id)
  ).length;

  const linkedPassphraseStage = activeDispatch?.passphraseStageId
    ? stages.find(
        (stage) =>
          stage.id === activeDispatch.passphraseStageId &&
          stage.trigger.type === 'passphrase'
      )
    : undefined;

  const isPassphraseStageUnlocked = linkedPassphraseStage
    ? unlockedStageIds.includes(linkedPassphraseStage.id)
    : false;

  const handlePassphraseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!linkedPassphraseStage || !onSubmitPassphrase || isDecrypting) return;

    setIsDecrypting(true);
    setPassphraseError(null);
    try {
      const outcome = await onSubmitPassphrase(
        linkedPassphraseStage.id,
        passphraseInput
      );
      if (outcome.ok) {
        setPassphraseInput('');
        setPassphraseError(null);
      } else {
        setPassphraseError(outcome.error ?? 'Decryption key rejected.');
      }
    } finally {
      setIsDecrypting(false);
    }
  };

  const bodyParagraphs = activeDispatch
    ? activeDispatch.body
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Dispatch List */}
      <div className="shrink-0 border-b border-[#222831]">
        {isCommunity && (
          <div
            data-testid="briefing-community-attribution"
            className="flex items-center justify-between gap-2 border-b border-[#222831] bg-[#0E1116] px-4 py-2 font-mono text-[11px] text-[#8B949E]"
          >
            <span className="text-[#D4A359]">Community Case</span>
            <span className="truncate">
              {communityAuthor ? `By ${communityAuthor}` : 'Community Author'}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between px-4 py-2.5 text-xs text-[#8B949E]">
          <span className="font-medium text-[#E6EDF3]">Dispatches</span>
          <span className="font-mono tabular-nums">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All read'}
          </span>
        </div>

        <ul className="max-h-56 divide-y divide-[#222831] overflow-y-auto" role="list">
          {dispatches.map((dispatch) => {
            const isSelected = activeDispatch?.id === dispatch.id;
            const isRead = readDispatchIds.includes(dispatch.id);
            const excerpt =
              dispatch.excerpt ??
              dispatch.body.replace(/\s+/g, ' ').slice(0, 96);

            return (
              <li key={dispatch.id}>
                <button
                  type="button"
                  onClick={() => onSelectDispatch(dispatch.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  data-testid={`dispatch-item-${dispatch.id}`}
                  className={`w-full px-4 py-3 text-left transition-colors duration-150 ${
                    isSelected
                      ? 'bg-[#191F27] text-[#E6EDF3]'
                      : 'bg-transparent text-[#8B949E] hover:bg-[#161B22] hover:text-[#E6EDF3]'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 truncate font-medium text-[#E6EDF3]">
                      {isRead ? (
                        <MailOpen
                          className="h-3 w-3 shrink-0 text-[#656E78]"
                          strokeWidth={1.6}
                        />
                      ) : (
                        <Mail
                          className="h-3 w-3 shrink-0 text-[#D4A359]"
                          strokeWidth={1.75}
                        />
                      )}
                      <span className="truncate">{dispatch.sender}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#656E78] tabular-nums">
                      {dispatch.timestamp}
                    </span>
                  </div>

                  <p
                    className={`mb-1 line-clamp-1 text-xs ${
                      isRead
                        ? 'font-normal text-[#8B949E]'
                        : 'font-semibold text-[#E6EDF3]'
                    }`}
                  >
                    {dispatch.subject}
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <p className="line-clamp-1 text-[11px] leading-relaxed text-[#656E78]">
                      {excerpt}
                    </p>
                    {!isRead ? (
                      <span className="shrink-0 font-mono text-[10px] font-medium text-[#D4A359]">
                        New
                      </span>
                    ) : dispatch.stageId ? (
                      <span className="shrink-0 font-mono text-[10px] text-[#3FB950]">
                        Unlocked
                      </span>
                    ) : null}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Compact Dispatch Reader */}
      {activeDispatch ? (
        <article
          aria-label="Dispatch reader"
          className="flex-1 overflow-y-auto px-4 py-4"
        >
          <div className="mb-3 border-b border-[#222831] pb-3">
            <div className="mb-1 flex items-center gap-2 text-[11px] text-[#8B949E]">
              <span className="font-medium text-[#E6EDF3]">
                {activeDispatch.sender}
              </span>
              {activeDispatch.senderRole && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activeDispatch.senderRole}</span>
                </>
              )}
            </div>
            <h2 className="text-sm font-semibold leading-snug text-[#E6EDF3]">
              {activeDispatch.subject}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#656E78] tabular-nums">
              <span>{activeDispatch.timestamp}</span>
              {activeDispatch.priority === 'urgent' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#D4A359]">Priority Intake</span>
                </>
              )}
              {activeDispatch.stageId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#3FB950]">
                    <Unlock className="h-3 w-3" strokeWidth={1.7} />
                    <span>Decrypted Addendum</span>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="space-y-3 text-[13px] leading-relaxed text-[#C9D1D9]">
            {bodyParagraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          {/* Inline Passphrase Decryption Prompt */}
          {linkedPassphraseStage &&
            linkedPassphraseStage.trigger.type === 'passphrase' && (
              <div
                data-testid={`passphrase-panel-${linkedPassphraseStage.id}`}
                className="mt-4 rounded border border-[#222831] bg-[#0B0D10] p-3"
              >
                {isPassphraseStageUnlocked ? (
                  <div className="flex items-start gap-2 text-xs text-[#3FB950]">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      strokeWidth={1.8}
                    />
                    <div>
                      <p className="font-medium">
                        {linkedPassphraseStage.title} Decrypted
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#8B949E]">
                        Mounted:{' '}
                        {linkedPassphraseStage.newTables.join(', ')}
                      </p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handlePassphraseSubmit} className="space-y-2">
                    <label
                      htmlFor={`passphrase-input-${linkedPassphraseStage.id}`}
                      className="flex items-center gap-1.5 text-[11px] font-medium text-[#E6EDF3]"
                    >
                      <KeyRound
                        className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                        strokeWidth={1.7}
                      />
                      <span>{linkedPassphraseStage.trigger.promptLabel}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id={`passphrase-input-${linkedPassphraseStage.id}`}
                        type="text"
                        value={passphraseInput}
                        onChange={(e) => {
                          setPassphraseInput(e.target.value);
                          if (passphraseError) setPassphraseError(null);
                        }}
                        placeholder={linkedPassphraseStage.trigger.placeholder}
                        data-testid="passphrase-input"
                        autoComplete="off"
                        className="min-w-0 flex-1 rounded border border-[#222831] bg-[#13171D] px-2.5 py-1.5 font-mono text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isDecrypting}
                        data-testid="passphrase-submit"
                        className="shrink-0 rounded bg-[#D4A359] px-3 py-1.5 text-xs font-semibold text-[#0B0D10] transition-colors hover:bg-[#DFB16B] disabled:opacity-50"
                      >
                        {isDecrypting ? '…' : 'Decrypt'}
                      </button>
                    </div>
                    {passphraseError && (
                      <p
                        role="alert"
                        data-testid="passphrase-error"
                        className="text-[11px] text-[#F85149]"
                      >
                        {passphraseError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            )}

          {activeDispatch.attachmentLabel && (
            <div className="mt-4 flex items-center gap-2 border-t border-[#222831] pt-3 text-xs text-[#8B949E]">
              <FileText
                className="h-3.5 w-3.5 shrink-0 text-[#D4A359]"
                strokeWidth={1.6}
              />
              <span className="truncate font-mono text-[11px] text-[#E6EDF3]">
                {activeDispatch.attachmentLabel}
              </span>
            </div>
          )}
        </article>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6 text-xs text-[#656E78]">
          Select a dispatch to read.
        </div>
      )}
    </div>
  );
}
