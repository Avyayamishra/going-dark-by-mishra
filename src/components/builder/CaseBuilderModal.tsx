import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { SqlValidationPayload } from '../../engine/types';
import type { CaseDefinition } from '../../types/case';
import type {
  BuilderDraft,
  CommunityCasePayload,
  CommunityCaseTier,
} from '../../types/communityCase';
import {
  clearBuilderDraft,
  createEmptyBuilderDraft,
  createStarterTemplateDraft,
  createStarterTemplateTables,
  isDraftEffectivelyBlank,
  loadBuilderDraft,
  saveBuilderDraft,
} from '../../utils/builderDraft';
import {
  URL_SAFE_CHAR_LIMIT,
  buildCaseFilenameSlug,
  buildCommunityPayloadFromDraft,
  communityPayloadToCaseDefinition,
  encodeCaseToUrlHash,
  formatByteSize,
  type EncodeCaseUrlResult,
} from '../../utils/caseShareCodec';
import { generateCaseVerificationHashes } from '../../utils/caseVerification';
import {
  generateTableSql,
  validateTableGuardrails,
} from '../../utils/tableImporter';
import { SolutionHashStep } from './SolutionHashStep';
import { TableUploadStep } from './TableUploadStep';

type BuilderStepId = 'briefing' | 'tables' | 'solution' | 'share';

interface CaseBuilderModalProps {
  isOpen: boolean;
  onValidateSql: (sql: string) => Promise<SqlValidationPayload>;
  onTestPlayCase: (caseDef: CaseDefinition) => void;
  onClose: () => void;
}

const STEPS: ReadonlyArray<{ id: BuilderStepId; label: string }> = [
  { id: 'briefing', label: '1. Briefing' },
  { id: 'tables', label: '2. Tables' },
  { id: 'solution', label: '3. Solution & Hash' },
  { id: 'share', label: '4. Test & Share' },
];

const TIER_OPTIONS: ReadonlyArray<{ id: CommunityCaseTier; label: string }> = [
  { id: 'rookie', label: 'Rookie' },
  { id: 'detective', label: 'Detective' },
  { id: 'master', label: 'Master' },
];

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function triggerJsonDownload(filename: string, payload: CommunityCasePayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function CaseBuilderModal({
  isOpen,
  onValidateSql,
  onTestPlayCase,
  onClose,
}: CaseBuilderModalProps) {
  const [activeStep, setActiveStep] = useState<BuilderStepId>('briefing');
  const [draft, setDraft] = useState<BuilderDraft>(() => loadBuilderDraft());
  const [confirmClearDraft, setConfirmClearDraft] = useState(false);

  const [computedHashes, setComputedHashes] = useState<{
    solutionHash: string;
    requiredEvidenceHashes: string[];
  } | null>(null);

  const [sqlCheck, setSqlCheck] = useState<{
    status: 'idle' | 'running' | 'done';
    result: SqlValidationPayload | null;
  }>({ status: 'idle', result: null });

  const [sharePreview, setSharePreview] = useState<{
    payload: CommunityCasePayload;
    encoded: EncodeCaseUrlResult;
  } | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [sqlPreviewOpen, setSqlPreviewOpen] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  // Auto-save draft to localStorage whenever edited
  useEffect(() => {
    saveBuilderDraft(draft);
  }, [draft]);

  // Escape to close
  useEffect(() => {
    if (!isOpen) {
      setConfirmClearDraft(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [isOpen, onClose]);

  const generatedSql = useMemo(
    () => generateTableSql(draft.tables),
    [draft.tables]
  );

  // Compute live SHA-256 verification hashes whenever solution inputs change
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const cleanAnchors = draft.evidenceAnchors
      .map((a) => a.trim())
      .filter(Boolean);

    void (async () => {
      const hashes = await generateCaseVerificationHashes({
        salt: draft.salt,
        suspectId: draft.correctSuspectId,
        motiveId: draft.correctMotiveId,
        methodId: draft.correctMethodId,
        evidenceAnchors: cleanAnchors,
      });
      if (!cancelled) {
        setComputedHashes(hashes);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    draft.salt,
    draft.correctSuspectId,
    draft.correctMotiveId,
    draft.correctMethodId,
    draft.evidenceAnchors,
  ]);

  // Readiness checks across all sections
  const readiness = useMemo(() => {
    const briefingReady =
      draft.title.trim().length > 0 &&
      draft.summary.trim().length > 0 &&
      draft.openingDispatch.sender.trim().length > 0 &&
      draft.openingDispatch.subject.trim().length > 0 &&
      draft.openingDispatch.body.trim().length > 0;

    const guardrails = validateTableGuardrails(draft.tables);
    const tablesReady = draft.tables.length > 0 && guardrails.ok;

    const validSuspects = draft.suspects.filter((s) => s.label.trim().length > 0);
    const validMotives = draft.motives.filter((m) => m.label.trim().length > 0);
    const validMethods = draft.methods.filter((m) => m.label.trim().length > 0);
    const validAnchors = draft.evidenceAnchors.filter((a) => a.trim().length > 0);

    const correctSelectedValid =
      validSuspects.some((s) => s.id === draft.correctSuspectId) &&
      validMotives.some((m) => m.id === draft.correctMotiveId) &&
      validMethods.some((m) => m.id === draft.correctMethodId);

    const solutionReady =
      validSuspects.length >= 2 &&
      validMotives.length >= 2 &&
      validMethods.length >= 2 &&
      correctSelectedValid &&
      validAnchors.length >= 1 &&
      Boolean(computedHashes?.solutionHash);

    return {
      briefingReady,
      tablesReady,
      guardrailErrors: guardrails.errors,
      solutionReady,
    };
  }, [draft, computedHashes]);

  // Run live sql.js preflight check & URL size computation on the Test & Share step
  useEffect(() => {
    if (!isOpen || activeStep !== 'share') return;
    let cancelled = false;

    setSqlCheck({ status: 'running', result: null });
    void (async () => {
      const validation = await onValidateSql(generatedSql);
      if (cancelled) return;
      setSqlCheck({ status: 'done', result: validation });

      if (
        validation.valid &&
        readiness.briefingReady &&
        readiness.tablesReady &&
        readiness.solutionReady
      ) {
        const payload = await buildCommunityPayloadFromDraft(draft);
        const encoded = await encodeCaseToUrlHash(payload);
        if (!cancelled) {
          setSharePreview({ payload, encoded });
        }
      } else if (!cancelled) {
        setSharePreview(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    activeStep,
    generatedSql,
    onValidateSql,
    draft,
    readiness.briefingReady,
    readiness.tablesReady,
    readiness.solutionReady,
  ]);

  const handleLoadStarterTemplate = useCallback(() => {
    setDraft((prev) => {
      if (isDraftEffectivelyBlank(prev)) {
        return createStarterTemplateDraft();
      }
      return {
        ...prev,
        tables: createStarterTemplateTables(),
      };
    });
  }, []);

  const handleRegenerateSalt = useCallback(() => {
    const fresh = createEmptyBuilderDraft().salt;
    setDraft((prev) => ({ ...prev, salt: fresh }));
  }, []);

  const handleClearDraft = useCallback(() => {
    clearBuilderDraft();
    setDraft(createEmptyBuilderDraft());
    setSharePreview(null);
    setConfirmClearDraft(false);
    setActiveStep('briefing');
  }, []);

  const allPreflightPassed =
    readiness.briefingReady &&
    readiness.tablesReady &&
    readiness.solutionReady &&
    sqlCheck.status === 'done' &&
    Boolean(sqlCheck.result?.valid);

  const handleTestPlay = async () => {
    if (!allPreflightPassed) return;
    const payload =
      sharePreview?.payload ?? (await buildCommunityPayloadFromDraft(draft));
    const caseDef = communityPayloadToCaseDefinition(payload);
    onTestPlayCase(caseDef);
    onClose();
  };

  const handleCopyShareLink = async () => {
    if (!allPreflightPassed) return;
    const payload =
      sharePreview?.payload ?? (await buildCommunityPayloadFromDraft(draft));
    const encoded =
      sharePreview?.encoded ?? (await encodeCaseToUrlHash(payload));
    const copied = await copyText(encoded.url);
    if (copied) {
      setCopiedLink(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
      }, 2000);
    }
  };

  const handleDownloadJson = async () => {
    if (!allPreflightPassed) return;
    const payload =
      sharePreview?.payload ?? (await buildCommunityPayloadFromDraft(draft));
    const filename = buildCaseFilenameSlug(payload.title);
    triggerJsonDownload(filename, payload);
  };

  if (!isOpen) return null;

  const openingWords = countWords(draft.openingDispatch.body);
  const openingWordState =
    openingWords === 0
      ? 'text-[#656E78]'
      : openingWords >= 80 && openingWords <= 140
        ? 'text-[#3FB950]'
        : 'text-[#8B949E]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-builder-title"
      data-testid="case-builder-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D10]/85 px-4 py-5 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-md border border-[#222831] bg-[#13171D] shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
        {/* Top Header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#222831] px-5 py-3">
          <div className="min-w-0">
            <h2
              id="case-builder-title"
              className="text-sm font-semibold text-[#E6EDF3]"
            >
              Community Case Builder
            </h2>
            <p className="mt-0.5 text-xs text-[#8B949E]">
              Serverless template creator · CSV/JSON to SQLite · SHA-256 zero-spoiler sharing
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Community Case Builder"
            title="Close (Esc)"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </header>

        {/* 4-Section Segmented Navigation Bar */}
        <div className="shrink-0 border-b border-[#222831] bg-[#0E1116] px-5 py-2.5">
          <div
            role="tablist"
            aria-label="Case Builder sections"
            className="grid grid-cols-2 gap-1 rounded border border-[#222831] bg-[#0B0D10] p-1 sm:grid-cols-4"
          >
            {STEPS.map((step) => {
              const isSelected = activeStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`builder-tab-${step.id}`}
                  onClick={() => setActiveStep(step.id)}
                  className={`rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'bg-[#1B212B] text-[#E6EDF3]'
                      : 'text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  {step.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {/* STEP 1: BRIEFING */}
          {activeStep === 'briefing' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="builder-case-title"
                    className="block text-xs font-medium text-[#C9D1D9]"
                  >
                    Case Title
                  </label>
                  <input
                    id="builder-case-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. The Vault 4B Override"
                    className="mt-1.5 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="builder-case-author"
                    className="block text-xs font-medium text-[#C9D1D9]"
                  >
                    Author Handle (Optional)
                  </label>
                  <input
                    id="builder-case-author"
                    type="text"
                    value={draft.author}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, author: e.target.value }))
                    }
                    placeholder="e.g. @detective_mishra"
                    className="mt-1.5 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
                <div>
                  <span className="block text-xs font-medium text-[#C9D1D9]">
                    Difficulty Tier
                  </span>
                  <div
                    role="group"
                    aria-label="Difficulty tier"
                    className="mt-1.5 grid grid-cols-3 gap-1 rounded border border-[#222831] bg-[#0B0D10] p-1"
                  >
                    {TIER_OPTIONS.map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        aria-pressed={draft.tier === tier.id}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, tier: tier.id }))
                        }
                        className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          draft.tier === tier.id
                            ? 'bg-[#1B212B] text-[#D4A359]'
                            : 'text-[#8B949E] hover:text-[#E6EDF3]'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="builder-est-minutes"
                    className="block text-xs font-medium text-[#C9D1D9]"
                  >
                    Est. Minutes
                  </label>
                  <input
                    id="builder-est-minutes"
                    type="number"
                    min={2}
                    max={60}
                    value={draft.estimatedMinutes}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        estimatedMinutes: Math.max(
                          2,
                          Math.min(60, Number(e.target.value) || 10)
                        ),
                      }))
                    }
                    className="mt-1.5 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 font-mono text-xs text-[#E6EDF3] tabular-nums focus:border-[#D4A359] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="builder-case-summary"
                  className="block text-xs font-medium text-[#C9D1D9]"
                >
                  One-Line Summary
                </label>
                <input
                  id="builder-case-summary"
                  type="text"
                  value={draft.summary}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, summary: e.target.value }))
                  }
                  placeholder="A concise hook describing what went missing and where to look."
                  className="mt-1.5 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                />
              </div>

              {/* Opening Dispatch */}
              <div className="space-y-3 border-t border-[#222831] pt-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#E6EDF3]">
                    Opening Dispatch
                  </h3>
                  <span className={`font-mono text-[11px] tabular-nums ${openingWordState}`}>
                    {openingWords} words (guide: 80–140)
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="builder-dispatch-sender"
                      className="block text-[11px] text-[#8B949E]"
                    >
                      Sender
                    </label>
                    <input
                      id="builder-dispatch-sender"
                      type="text"
                      value={draft.openingDispatch.sender}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          openingDispatch: {
                            ...prev.openingDispatch,
                            sender: e.target.value,
                          },
                        }))
                      }
                      placeholder="e.g. Captain Holt"
                      className="mt-1 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="builder-dispatch-subject"
                      className="block text-[11px] text-[#8B949E]"
                    >
                      Subject
                    </label>
                    <input
                      id="builder-dispatch-subject"
                      type="text"
                      value={draft.openingDispatch.subject}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          openingDispatch: {
                            ...prev.openingDispatch,
                            subject: e.target.value,
                          },
                        }))
                      }
                      placeholder="e.g. Missing Cold-Storage Drive in Vault 4B"
                      className="mt-1 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="builder-dispatch-body"
                    className="block text-[11px] text-[#8B949E]"
                  >
                    Briefing Body
                  </label>
                  <textarea
                    id="builder-dispatch-body"
                    rows={5}
                    value={draft.openingDispatch.body}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        openingDispatch: {
                          ...prev.openingDispatch,
                          body: e.target.value,
                        },
                      }))
                    }
                    placeholder="Set the scene, point the investigator toward the tables in their terminal, and state what needs to be proven..."
                    className="mt-1 w-full resize-y rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs leading-relaxed text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Informant Tip Toggle */}
              <div className="border-t border-[#222831] pt-4">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      includeInformantTip: !prev.includeInformantTip,
                    }))
                  }
                  aria-expanded={draft.includeInformantTip}
                  className="inline-flex items-center gap-1.5 rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 text-xs font-medium text-[#C9D1D9] transition-colors hover:border-[#2E3642] hover:bg-[#1B212B]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#D4A359]" strokeWidth={1.8} />
                  <span>
                    {draft.includeInformantTip
                      ? 'Remove Informant Tip'
                      : 'Add Informant Tip'}
                  </span>
                </button>

                {draft.includeInformantTip && (
                  <div className="mt-3 space-y-3 rounded border border-[#222831] bg-[#0E1116] p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="builder-tip-sender"
                          className="block text-[11px] text-[#8B949E]"
                        >
                          Tip Sender
                        </label>
                        <input
                          id="builder-tip-sender"
                          type="text"
                          value={draft.informantDispatch.sender}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              informantDispatch: {
                                ...prev.informantDispatch,
                                sender: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 text-xs text-[#E6EDF3] focus:border-[#D4A359] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="builder-tip-subject"
                          className="block text-[11px] text-[#8B949E]"
                        >
                          Tip Subject
                        </label>
                        <input
                          id="builder-tip-subject"
                          type="text"
                          value={draft.informantDispatch.subject}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              informantDispatch: {
                                ...prev.informantDispatch,
                                subject: e.target.value,
                              },
                            }))
                          }
                          placeholder="e.g. Note on status codes"
                          className="mt-1 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="builder-tip-body"
                        className="block text-[11px] text-[#8B949E]"
                      >
                        Tip Body
                      </label>
                      <textarea
                        id="builder-tip-body"
                        rows={3}
                        value={draft.informantDispatch.body}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            informantDispatch: {
                              ...prev.informantDispatch,
                              body: e.target.value,
                            },
                          }))
                        }
                        placeholder="Optional clue or domain context for investigators..."
                        className="mt-1 w-full resize-y rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs leading-relaxed text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: TABLES */}
          {activeStep === 'tables' && (
            <TableUploadStep
              tables={draft.tables}
              onChangeTables={(tables) =>
                setDraft((prev) => ({ ...prev, tables }))
              }
              onLoadStarterTemplate={handleLoadStarterTemplate}
            />
          )}

          {/* STEP 3: SOLUTION & HASH */}
          {activeStep === 'solution' && (
            <SolutionHashStep
              draft={draft}
              computedHashes={computedHashes}
              onUpdateDraft={setDraft}
              onRegenerateSalt={handleRegenerateSalt}
            />
          )}

          {/* STEP 4: TEST & SHARE */}
          {activeStep === 'share' && (
            <div className="space-y-5">
              {/* Live Preflight Check */}
              <section
                data-testid="builder-preflight-panel"
                className="rounded border border-[#222831] bg-[#0B0D10] p-4"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#222831] pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#E6EDF3]">
                    <ShieldCheck
                      className="h-4 w-4 text-[#D4A359]"
                      strokeWidth={1.7}
                    />
                    <span>Live SQLite & Case Preflight Check</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#8B949E]">
                    {sqlCheck.status === 'running'
                      ? 'Validating…'
                      : allPreflightPassed
                        ? 'Ready to play & share'
                        : 'Action required'}
                  </span>
                </div>

                <ul className="mt-3 space-y-2 text-xs">
                  <li className="flex items-start justify-between gap-3">
                    <span className="flex items-center gap-2 text-[#C9D1D9]">
                      {readiness.briefingReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3FB950]" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#F85149]" />
                      )}
                      <span>Briefing metadata & opening dispatch</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] ${
                        readiness.briefingReady ? 'text-[#3FB950]' : 'text-[#F85149]'
                      }`}
                    >
                      {readiness.briefingReady ? 'OK' : 'Incomplete'}
                    </span>
                  </li>

                  <li className="flex items-start justify-between gap-3">
                    <span className="flex items-center gap-2 text-[#C9D1D9]">
                      {readiness.tablesReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3FB950]" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#F85149]" />
                      )}
                      <span>
                        Database tables ({draft.tables.length}{' '}
                        {draft.tables.length === 1 ? 'table' : 'tables'})
                      </span>
                    </span>
                    <span
                      className={`font-mono text-[11px] ${
                        readiness.tablesReady ? 'text-[#3FB950]' : 'text-[#F85149]'
                      }`}
                    >
                      {readiness.tablesReady ? 'OK' : 'Add table'}
                    </span>
                  </li>

                  <li className="flex items-start justify-between gap-3">
                    <span className="flex items-center gap-2 text-[#C9D1D9]">
                      {sqlCheck.status === 'done' && sqlCheck.result?.valid ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3FB950]" />
                      ) : sqlCheck.status === 'running' ? (
                        <span className="h-3.5 w-3.5 shrink-0 font-mono text-[#D4A359]">
                          …
                        </span>
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#F85149]" />
                      )}
                      <span>SQLite DDL, INSERTs & PRAGMA foreign_key_check</span>
                    </span>
                    <span
                      data-testid="builder-sql-check-status"
                      className={`font-mono text-[11px] tabular-nums ${
                        sqlCheck.status === 'done' && sqlCheck.result?.valid
                          ? 'text-[#3FB950]'
                          : sqlCheck.status === 'running'
                            ? 'text-[#D4A359]'
                            : 'text-[#F85149]'
                      }`}
                    >
                      {sqlCheck.status === 'running'
                        ? 'Checking…'
                        : sqlCheck.result?.valid
                          ? `OK · ${sqlCheck.result.tableCount} tbl / ${sqlCheck.result.totalRows} rows`
                          : 'Failed'}
                    </span>
                  </li>

                  <li className="flex items-start justify-between gap-3">
                    <span className="flex items-center gap-2 text-[#C9D1D9]">
                      {readiness.solutionReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#3FB950]" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#F85149]" />
                      )}
                      <span>Hashed accusation triad & smoking-gun anchors</span>
                    </span>
                    <span
                      className={`font-mono text-[11px] ${
                        readiness.solutionReady ? 'text-[#3FB950]' : 'text-[#F85149]'
                      }`}
                    >
                      {readiness.solutionReady ? 'Hashed' : 'Incomplete'}
                    </span>
                  </li>
                </ul>

                {sqlCheck.status === 'done' &&
                  sqlCheck.result &&
                  !sqlCheck.result.valid &&
                  sqlCheck.result.error && (
                    <div
                      role="alert"
                      className="mt-3 rounded border border-[#F85149]/35 bg-[#F85149]/10 px-3 py-2 font-mono text-[11px] text-[#F85149]"
                    >
                      {sqlCheck.result.error}
                    </div>
                  )}
              </section>

              {/* Shareable Link & Export Actions */}
              <section className="space-y-3 rounded border border-[#222831] bg-[#0E1116] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#E6EDF3]">
                      Play & Distribute
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#8B949E]">
                      Zero plaintext answers included. Shared cases run in isolated local storage.
                    </p>
                  </div>
                  {sharePreview && (
                    <span
                      data-testid="builder-share-size"
                      className={`font-mono text-[11px] tabular-nums ${
                        sharePreview.encoded.isUrlSafe
                          ? 'text-[#8B949E]'
                          : 'text-[#D4A359]'
                      }`}
                    >
                      Link size: {formatByteSize(sharePreview.encoded.byteLength)}
                    </span>
                  )}
                </div>

                {sharePreview && !sharePreview.encoded.isUrlSafe && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded border border-[#D4A359]/40 bg-[#D4A359]/10 px-3 py-2 text-xs text-[#D4A359]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      This case exceeds the ~{URL_SAFE_CHAR_LIMIT.toLocaleString('en-US')}-character URL limit. Use{' '}
                      <strong>Download .json Case File</strong> for reliable sharing.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!allPreflightPassed}
                    onClick={() => void handleTestPlay()}
                    data-testid="builder-test-play-btn"
                    className="inline-flex items-center gap-1.5 rounded bg-[#D4A359] px-4 py-2 text-xs font-semibold text-[#0B0D10] whitespace-nowrap transition-colors hover:bg-[#DFB16B] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                    <span>Test Play Case</span>
                  </button>

                  <button
                    type="button"
                    disabled={!allPreflightPassed}
                    onClick={() => void handleCopyShareLink()}
                    data-testid="builder-copy-link-btn"
                    className={`inline-flex items-center gap-1.5 rounded border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      copiedLink
                        ? 'border-[#3FB950]/45 bg-[#3FB950]/12 text-[#3FB950]'
                        : 'border-[#222831] bg-[#0B0D10] text-[#E6EDF3] hover:border-[#2E3642] hover:bg-[#1B212B]'
                    }`}
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                        <span>Copy Shareable Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!allPreflightPassed}
                    onClick={() => void handleDownloadJson()}
                    data-testid="builder-download-json-btn"
                    className="inline-flex items-center gap-1.5 rounded border border-[#222831] bg-[#0B0D10] px-3.5 py-2 text-xs font-medium text-[#C9D1D9] whitespace-nowrap transition-colors hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#E6EDF3] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                    <span>Download .json Case File</span>
                  </button>
                </div>
              </section>

              {/* Collapsible Generated SQL Preview */}
              {generatedSql && (
                <section className="rounded border border-[#222831] bg-[#0B0D10]">
                  <button
                    type="button"
                    onClick={() => setSqlPreviewOpen((prev) => !prev)}
                    aria-expanded={sqlPreviewOpen}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-[#C9D1D9] transition-colors hover:bg-[#161B22]"
                  >
                    <span className="flex items-center gap-1.5">
                      {sqlPreviewOpen ? (
                        <ChevronDown className="h-3.5 w-3.5 text-[#8B949E]" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-[#8B949E]" />
                      )}
                      <FileCode2 className="h-3.5 w-3.5 text-[#8B949E]" />
                      <span>Inspect Generated SQLite DDL & Inserts</span>
                    </span>
                    <span className="font-mono text-[10px] text-[#656E78] tabular-nums">
                      {formatByteSize(new TextEncoder().encode(generatedSql).byteLength)}
                    </span>
                  </button>
                  {sqlPreviewOpen && (
                    <pre className="max-h-56 overflow-auto border-t border-[#222831] p-4 font-mono text-[11px] leading-relaxed text-[#8B949E]">
                      {generatedSql}
                    </pre>
                  )}
                </section>
              )}
            </div>
          )}
        </div>

        {/* Footer: Draft Auto-Save + Quiet Clear Draft + Step Controls */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#222831] bg-[#0E1116] px-5 py-3">
          <div className="flex items-center gap-3 text-[11px] text-[#656E78]">
            <span>Draft auto-saved locally</span>
            <span aria-hidden="true">·</span>
            {confirmClearDraft ? (
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearDraft}
                  data-testid="builder-confirm-clear-draft"
                  className="rounded border border-[#F85149]/50 bg-[#F85149]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F85149] hover:bg-[#F85149]/25"
                >
                  Confirm Clear?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDraft(false)}
                  className="font-mono text-[10px] text-[#8B949E] hover:text-[#E6EDF3]"
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearDraft(true)}
                data-testid="builder-clear-draft-btn"
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8B949E] transition-colors hover:text-[#E6EDF3]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.6} />
                <span>Clear Draft</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeStep !== 'briefing' && (
              <button
                type="button"
                onClick={() => {
                  const idx = STEPS.findIndex((s) => s.id === activeStep);
                  if (idx > 0) setActiveStep(STEPS[idx - 1].id);
                }}
                className="rounded border border-[#222831] bg-[#13171D] px-3 py-1.5 text-xs font-medium text-[#C9D1D9] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
              >
                Back
              </button>
            )}
            {activeStep !== 'share' && (
              <button
                type="button"
                onClick={() => {
                  const idx = STEPS.findIndex((s) => s.id === activeStep);
                  if (idx < STEPS.length - 1) setActiveStep(STEPS[idx + 1].id);
                }}
                className="rounded bg-[#D4A359] px-3.5 py-1.5 text-xs font-semibold text-[#0B0D10] transition-colors hover:bg-[#DFB16B]"
              >
                Next
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
