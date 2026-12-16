import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Database,
  Link2,
  Scale,
  Table2,
  X,
} from 'lucide-react';
import type { EvidenceCard, EvidenceLink } from '../../store/useEvidenceStore';
import type {
  AccusationDraft,
  CaseAccusationConfig,
  VerificationResult,
} from '../../types/accusation';

export interface AccusationModalProps {
  isOpen: boolean;
  config: CaseAccusationConfig;
  draft: AccusationDraft;
  attempts: number;
  cooldownRemainingMs: number;
  evidenceCards: readonly EvidenceCard[];
  evidenceLinks: readonly EvidenceLink[];
  feedback: VerificationResult | null;
  isVerifying: boolean;
  onSelectField: (
    field: 'suspectId' | 'motiveId' | 'methodId',
    value: string
  ) => void;
  onToggleEvidenceCard: (cardId: string) => void;
  onSubmit: () => void;
  onGoToTerminal: () => void;
  onClose: () => void;
}

/**
 * Formats a compact, 1-line monospace preview of a row or cell EvidenceCard.
 */
export function formatEvidenceCardPreview(card: EvidenceCard): string {
  if (card.type === 'cell') {
    const col = card.cellColumn ?? 'value';
    const val =
      card.cellValue === null || card.cellValue === undefined
        ? 'NULL'
        : String(card.cellValue);
    return `${col}: ${val}`;
  }

  if (card.type === 'row' && card.row) {
    const orderedKeys =
      card.columns && card.columns.length > 0
        ? card.columns
        : Object.keys(card.row);
    const parts: string[] = [];
    for (const key of orderedKeys) {
      if (!(key in card.row)) continue;
      const val = card.row[key];
      parts.push(
        `${key}=${val === null || val === undefined ? 'NULL' : String(val)}`
      );
      if (parts.length >= 3) break;
    }
    return parts.join(' · ') || 'Database row record';
  }

  return card.note?.trim() || 'Pinned record';
}

export function AccusationModal({
  isOpen,
  config,
  draft,
  attempts,
  cooldownRemainingMs,
  evidenceCards,
  evidenceLinks,
  feedback,
  isVerifying,
  onSelectField,
  onToggleEvidenceCard,
  onSubmit,
  onGoToTerminal,
  onClose,
}: AccusationModalProps) {
  const [localReadyAnnounce, setLocalReadyAnnounce] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLocalReadyAnnounce(true);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const dataBackedCards = useMemo(
    () =>
      evidenceCards.filter(
        (card): card is EvidenceCard & { type: 'row' | 'cell' } =>
          card.type === 'row' || card.type === 'cell'
      ),
    [evidenceCards]
  );

  const linkLabelsByCardId = useMemo(() => {
    const map = new Map<string, Array<{ label: string; tone: EvidenceLink['tone'] }>>();
    for (const link of evidenceLinks) {
      const cleanLabel = link.label.trim();
      if (!cleanLabel) continue;
      const entry = { label: cleanLabel, tone: link.tone };
      const fromList = map.get(link.fromCardId) ?? [];
      if (!fromList.some((item) => item.label === cleanLabel)) {
        fromList.push(entry);
        map.set(link.fromCardId, fromList);
      }
      const toList = map.get(link.toCardId) ?? [];
      if (!toList.some((item) => item.label === cleanLabel)) {
        toList.push(entry);
        map.set(link.toCardId, toList);
      }
    }
    return map;
  }, [evidenceLinks]);

  const selectedEvidenceSet = useMemo(
    () => new Set(draft.evidenceCardIds),
    [draft.evidenceCardIds]
  );

  const attachedValidCount = useMemo(
    () => dataBackedCards.filter((card) => selectedEvidenceSet.has(card.id)).length,
    [dataBackedCards, selectedEvidenceSet]
  );

  if (!isOpen) return null;

  const hasEnoughPinnedCards = dataBackedCards.length >= config.minEvidenceCards;
  const hasMinAttached = attachedValidCount >= config.minEvidenceCards;
  const isFormComplete =
    Boolean(draft.suspectId) &&
    Boolean(draft.motiveId) &&
    Boolean(draft.methodId) &&
    hasMinAttached;
  const isCoolingDown = cooldownRemainingMs > 0;
  const cooldownSeconds = Math.ceil(cooldownRemainingMs / 1000);
  const canSubmit = isFormComplete && !isCoolingDown && !isVerifying;

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="accusation-modal-title"
      data-testid="accusation-modal"
      data-ready={localReadyAnnounce ? 'true' : 'false'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <form
        onSubmit={handleFormSubmit}
        noValidate
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-md border border-[#222831] bg-[#13171D]"
      >
        {/* Modal Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#222831] px-5 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Scale
              className="h-4 w-4 shrink-0 text-[#D4A359]"
              strokeWidth={1.6}
            />
            <h2
              id="accusation-modal-title"
              className="text-sm font-semibold text-[#E6EDF3] whitespace-nowrap"
            >
              Formal Accusation
            </h2>
            <span aria-hidden="true" className="text-[#2E3642]">
              ·
            </span>
            <span className="truncate font-mono text-[11px] text-[#8B949E]">
              {config.caseCode} / {config.caseTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close accusation modal"
            title="Close (Esc)"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </header>

        {/* Scrollable Dossier Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-3.5">
          {/* 1. Primary Suspect */}
          <fieldset className="space-y-2">
            <legend className="flex w-full items-center justify-between text-xs font-semibold text-[#E6EDF3]">
              <span>1. Primary Suspect</span>
              <span className="font-mono text-[11px] font-normal text-[#656E78]">
                {draft.suspectId
                  ? config.suspects.find((s) => s.id === draft.suspectId)?.label
                  : 'Required'}
              </span>
            </legend>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {config.suspects.map((option) => {
                const isSelected = draft.suspectId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectField('suspectId', option.id)}
                    className={`flex items-start justify-between gap-2 rounded border px-2.5 py-2 text-left transition-colors duration-150 ${
                      isSelected
                        ? 'border-[#D4A359] bg-[#D4A359]/10 text-[#E6EDF3]'
                        : 'border-[#222831] bg-[#0B0D10] text-[#C9D1D9] hover:border-[#2E3642] hover:bg-[#171C24]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#E6EDF3]">
                        {option.label}
                      </div>
                      {option.subtitle && (
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[#8B949E]">
                          {option.subtitle}
                        </div>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                        isSelected
                          ? 'border-[#D4A359] bg-[#D4A359] text-[#0B0D10]'
                          : 'border-[#2E3642] bg-transparent'
                      }`}
                    >
                      {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2. Motive & Method (2-Column Grid) */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#222831] pt-3.5 md:grid-cols-2">
            {/* Motive */}
            <fieldset className="space-y-1.5">
              <legend className="text-xs font-semibold text-[#E6EDF3]">
                2. Motive
              </legend>
              <div className="space-y-1.5">
                {config.motives.map((option) => {
                  const isSelected = draft.motiveId === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectField('motiveId', option.id)}
                      className={`flex w-full items-start justify-between gap-2 rounded border px-2.5 py-1.5 text-left transition-colors duration-150 ${
                        isSelected
                          ? 'border-[#D4A359] bg-[#D4A359]/10 text-[#E6EDF3]'
                          : 'border-[#222831] bg-[#0B0D10] text-[#C9D1D9] hover:border-[#2E3642] hover:bg-[#171C24]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#E6EDF3]">
                          {option.label}
                        </div>
                        {option.subtitle && (
                          <div className="mt-0.5 text-[11px] leading-snug text-[#8B949E]">
                            {option.subtitle}
                          </div>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'border-[#D4A359] bg-[#D4A359] text-[#0B0D10]'
                            : 'border-[#2E3642]'
                        }`}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Method */}
            <fieldset className="space-y-1.5">
              <legend className="text-xs font-semibold text-[#E6EDF3]">
                3. Method
              </legend>
              <div className="space-y-1.5">
                {config.methods.map((option) => {
                  const isSelected = draft.methodId === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectField('methodId', option.id)}
                      className={`flex w-full items-start justify-between gap-2 rounded border px-2.5 py-1.5 text-left transition-colors duration-150 ${
                        isSelected
                          ? 'border-[#D4A359] bg-[#D4A359]/10 text-[#E6EDF3]'
                          : 'border-[#222831] bg-[#0B0D10] text-[#C9D1D9] hover:border-[#2E3642] hover:bg-[#171C24]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#E6EDF3]">
                          {option.label}
                        </div>
                        {option.subtitle && (
                          <div className="mt-0.5 text-[11px] leading-snug text-[#8B949E]">
                            {option.subtitle}
                          </div>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                          isSelected
                            ? 'border-[#D4A359] bg-[#D4A359] text-[#0B0D10]'
                            : 'border-[#2E3642]'
                        }`}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* 3. Linked Evidence Cards */}
          <fieldset className="space-y-2 border-t border-[#222831] pt-3.5">
            <div className="flex items-center justify-between gap-3">
              <legend className="text-xs font-semibold text-[#E6EDF3]">
                4. Supporting Evidence Cards
              </legend>
              <span
                data-testid="evidence-attachment-counter"
                className={`font-mono text-[11px] tabular-nums ${
                  hasMinAttached ? 'text-[#3FB950]' : 'text-[#8B949E]'
                }`}
              >
                {attachedValidCount} / {config.minEvidenceCards} minimum attached
              </span>
            </div>

            {!hasEnoughPinnedCards ? (
              <div
                data-testid="insufficient-evidence-prompt"
                className="flex flex-col items-start justify-between gap-3 rounded border border-[#222831] bg-[#0B0D10] px-3.5 py-3 sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-[#E6EDF3]">
                    More database records required
                  </p>
                  <p className="text-xs leading-relaxed text-[#8B949E]">
                    Pin at least {config.minEvidenceCards} query rows or cells from the SQL Terminal to substantiate your accusation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoToTerminal}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#2E3642] bg-[#13171D] px-3 py-1.5 text-xs font-medium text-[#E6EDF3] whitespace-nowrap transition-colors hover:border-[#D4A359]/60 hover:bg-[#1B212B]"
                >
                  <span>Go to Terminal</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#D4A359]" strokeWidth={1.7} />
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {dataBackedCards.map((card) => {
                  const isSelected = selectedEvidenceSet.has(card.id);
                  const preview = formatEvidenceCardPreview(card);
                  const linkedTags = linkLabelsByCardId.get(card.id) ?? [];

                  return (
                    <button
                      key={card.id}
                      type="button"
                      aria-pressed={isSelected}
                      data-testid={`accusation-evidence-${card.id}`}
                      onClick={() => onToggleEvidenceCard(card.id)}
                      className={`flex w-full items-start justify-between gap-3 rounded border px-3 py-2 text-left transition-colors duration-150 ${
                        isSelected
                          ? 'border-[#D4A359] bg-[#D4A359]/10'
                          : 'border-[#222831] bg-[#0B0D10] hover:border-[#2E3642] hover:bg-[#171C24]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {card.type === 'cell' ? (
                            <Database
                              className="h-3.5 w-3.5 shrink-0 text-[#8B949E]"
                              strokeWidth={1.6}
                            />
                          ) : (
                            <Table2
                              className="h-3.5 w-3.5 shrink-0 text-[#8B949E]"
                              strokeWidth={1.6}
                            />
                          )}
                          <span className="truncate text-xs font-medium text-[#E6EDF3]">
                            {card.title}
                          </span>
                          <span className="font-mono text-[10px] text-[#656E78]">
                            {card.type === 'cell' ? 'Cell' : 'Row'}
                          </span>
                          {linkedTags.map((tag) => (
                            <span
                              key={tag.label}
                              className={`inline-flex items-center gap-1 font-mono text-[10px] ${
                                tag.tone === 'contradiction'
                                  ? 'text-[#F85149]'
                                  : tag.tone === 'confirmed'
                                    ? 'text-[#3FB950]'
                                    : 'text-[#D4A359]'
                              }`}
                            >
                              <Link2 className="h-2.5 w-2.5" strokeWidth={1.8} />
                              <span>{tag.label}</span>
                            </span>
                          ))}
                        </div>
                        <p className="truncate font-mono text-[11px] text-[#8B949E]">
                          {preview}
                        </p>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          isSelected
                            ? 'border-[#D4A359] bg-[#D4A359] text-[#0B0D10]'
                            : 'border-[#2E3642] bg-transparent'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" strokeWidth={2.5} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        </div>

        {/* Always-Visible Non-Spoiling Diagnostic Feedback Banner (Pinned Above Footer) */}
        {feedback && !feedback.isSolved && (
          <div
            role="alert"
            data-testid="accusation-feedback"
            className="flex shrink-0 items-start gap-2.5 border-t border-[#F85149]/35 bg-[#F85149]/10 px-5 py-3"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#F85149]"
              strokeWidth={1.7}
            />
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-[#F85149]">
                {feedback.feedbackTitle}
              </p>
              <p className="text-xs leading-relaxed text-[#E6EDF3]/90">
                {feedback.feedbackMessage}
              </p>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[#222831] bg-[#13171D] px-5 py-3">
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#8B949E] tabular-nums">
            <span data-testid="accusation-attempt-label">
              Attempt {attempts + 1}
            </span>
            {attempts > 0 && (
              <>
                <span aria-hidden="true" className="text-[#2E3642]">
                  ·
                </span>
                <span className="text-[#656E78]">
                  {attempts} prior {attempts === 1 ? 'filing' : 'filings'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#222831] px-3.5 py-2 text-xs font-medium text-[#8B949E] whitespace-nowrap transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="rounded bg-[#D4A359] px-4 py-2 text-xs font-semibold text-[#0B0D10] whitespace-nowrap transition-colors hover:bg-[#DFB16B] disabled:cursor-not-allowed disabled:bg-[#222831] disabled:text-[#656E78]"
            >
              {isVerifying
                ? 'Verifying...'
                : isCoolingDown
                  ? `Wait ${cooldownSeconds}s`
                  : 'Submit Accusation'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
