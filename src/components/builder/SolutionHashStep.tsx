import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AccusationOption } from '../../types/accusation';
import type { BuilderDraft } from '../../types/communityCase';

interface SolutionHashStepProps {
  draft: BuilderDraft;
  computedHashes: {
    solutionHash: string;
    requiredEvidenceHashes: string[];
  } | null;
  onUpdateDraft: (updater: (prev: BuilderDraft) => BuilderDraft) => void;
  onRegenerateSalt: () => void;
}

interface OptionGroupEditorProps {
  title: string;
  singular: string;
  radioGroupName: string;
  options: AccusationOption[];
  selectedId: string;
  minCount: number;
  maxCount: number;
  showSubtitle?: boolean;
  onSelectCorrect: (id: string) => void;
  onChangeOptions: (next: AccusationOption[]) => void;
}

function OptionGroupEditor({
  title,
  singular,
  radioGroupName,
  options,
  selectedId,
  minCount,
  maxCount,
  showSubtitle = false,
  onSelectCorrect,
  onChangeOptions,
}: OptionGroupEditorProps) {
  const handleAdd = () => {
    if (options.length >= maxCount) return;
    const nextIdx = options.length + 1;
    const id = `${singular.toLowerCase()}-${Date.now().toString(36)}-${nextIdx}`;
    onChangeOptions([
      ...options,
      showSubtitle ? { id, label: '', subtitle: '' } : { id, label: '' },
    ]);
  };

  const handleRemove = (id: string) => {
    if (options.length <= minCount) return;
    const filtered = options.filter((o) => o.id !== id);
    onChangeOptions(filtered);
    if (selectedId === id && filtered[0]) {
      onSelectCorrect(filtered[0].id);
    }
  };

  const handleUpdate = (
    id: string,
    field: 'label' | 'subtitle',
    value: string
  ) => {
    onChangeOptions(
      options.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-[#E6EDF3]">{title}</h4>
          <p className="text-[11px] text-[#656E78]">
            Select the radio button next to the true {singular.toLowerCase()}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          disabled={options.length >= maxCount}
          className="inline-flex items-center gap-1 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-1 text-[11px] font-medium text-[#C9D1D9] transition-colors hover:border-[#2E3642] hover:bg-[#1B212B] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3 w-3" strokeWidth={1.8} />
          <span>Add {singular}</span>
        </button>
      </div>

      <div className="space-y-2">
        {options.map((opt, idx) => {
          const isSelected = opt.id === selectedId;
          return (
            <div
              key={opt.id}
              className={`flex items-center gap-2 rounded border px-3 py-2 transition-colors ${
                isSelected
                  ? 'border-[#D4A359]/45 bg-[#D4A359]/6'
                  : 'border-[#222831] bg-[#0B0D10]'
              }`}
            >
              <input
                type="radio"
                name={radioGroupName}
                checked={isSelected}
                onChange={() => onSelectCorrect(opt.id)}
                aria-label={`Mark ${singular} ${idx + 1} as true answer`}
                className="h-3.5 w-3.5 shrink-0 accent-[#D4A359]"
              />

              <div
                className={`grid min-w-0 flex-1 gap-2 ${
                  showSubtitle ? 'grid-cols-1 sm:grid-cols-[1.2fr_1fr]' : 'grid-cols-1'
                }`}
              >
                <input
                  type="text"
                  value={opt.label}
                  onChange={(e) => handleUpdate(opt.id, 'label', e.target.value)}
                  placeholder={`${singular} ${idx + 1} label`}
                  aria-label={`${singular} ${idx + 1} label`}
                  className="min-w-0 rounded border border-[#222831] bg-[#13171D] px-2.5 py-1 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                />
                {showSubtitle && (
                  <input
                    type="text"
                    value={opt.subtitle ?? ''}
                    onChange={(e) =>
                      handleUpdate(opt.id, 'subtitle', e.target.value)
                    }
                    placeholder="Role or badge (optional)"
                    aria-label={`${singular} ${idx + 1} subtitle`}
                    className="min-w-0 rounded border border-[#222831] bg-[#13171D] px-2.5 py-1 font-mono text-[11px] text-[#C9D1D9] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
                  />
                )}
              </div>

              <button
                type="button"
                disabled={options.length <= minCount}
                onClick={() => handleRemove(opt.id)}
                aria-label={`Remove ${singular} ${idx + 1}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#656E78] transition-colors hover:bg-[#F85149]/15 hover:text-[#F85149] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SolutionHashStep({
  draft,
  computedHashes,
  onUpdateDraft,
  onRegenerateSalt,
}: SolutionHashStepProps) {
  const [debriefOpen, setDebriefOpen] = useState(
    Boolean(draft.debriefHeadline.trim() || draft.debriefSummary.trim())
  );

  const nonEmptyAnchorCount = draft.evidenceAnchors.filter((a) =>
    a.trim().length > 0
  ).length;

  const handleUpdateAnchor = (index: number, value: string) => {
    onUpdateDraft((prev) => {
      const next = [...prev.evidenceAnchors];
      next[index] = value;
      return { ...prev, evidenceAnchors: next };
    });
  };

  const handleAddAnchor = () => {
    if (draft.evidenceAnchors.length >= 3) return;
    onUpdateDraft((prev) => ({
      ...prev,
      evidenceAnchors: [...prev.evidenceAnchors, ''],
    }));
  };

  const handleRemoveAnchor = (index: number) => {
    if (draft.evidenceAnchors.length <= 1) return;
    onUpdateDraft((prev) => {
      const next = prev.evidenceAnchors.filter((_, idx) => idx !== index);
      return {
        ...prev,
        evidenceAnchors: next,
        requiredEvidenceMatches: Math.min(
          prev.requiredEvidenceMatches,
          Math.max(1, next.length)
        ),
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Triad Editors */}
      <OptionGroupEditor
        title="Suspects (2–6)"
        singular="Suspect"
        radioGroupName="builder-correct-suspect"
        options={draft.suspects}
        selectedId={draft.correctSuspectId}
        minCount={2}
        maxCount={6}
        showSubtitle
        onSelectCorrect={(id) =>
          onUpdateDraft((prev) => ({ ...prev, correctSuspectId: id }))
        }
        onChangeOptions={(suspects) =>
          onUpdateDraft((prev) => ({ ...prev, suspects }))
        }
      />

      <div className="grid grid-cols-1 gap-6 border-t border-[#222831] pt-5 md:grid-cols-2">
        <OptionGroupEditor
          title="Motives (2–5)"
          singular="Motive"
          radioGroupName="builder-correct-motive"
          options={draft.motives}
          selectedId={draft.correctMotiveId}
          minCount={2}
          maxCount={5}
          onSelectCorrect={(id) =>
            onUpdateDraft((prev) => ({ ...prev, correctMotiveId: id }))
          }
          onChangeOptions={(motives) =>
            onUpdateDraft((prev) => ({ ...prev, motives }))
          }
        />

        <OptionGroupEditor
          title="Methods (2–5)"
          singular="Method"
          radioGroupName="builder-correct-method"
          options={draft.methods}
          selectedId={draft.correctMethodId}
          minCount={2}
          maxCount={5}
          onSelectCorrect={(id) =>
            onUpdateDraft((prev) => ({ ...prev, correctMethodId: id }))
          }
          onChangeOptions={(methods) =>
            onUpdateDraft((prev) => ({ ...prev, methods }))
          }
        />
      </div>

      {/* Smoking-Gun Evidence Anchors */}
      <section className="space-y-3 border-t border-[#222831] pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-[#E6EDF3]">
              Smoking-Gun Evidence Anchors (1–3)
            </h4>
            <p className="mt-0.5 text-[11px] text-[#8B949E]">
              Enter exact cell values (e.g. badge ID, timestamp, or phone number) from your tables. Players must pin matching rows or cells before accusing.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddAnchor}
            disabled={draft.evidenceAnchors.length >= 3}
            className="inline-flex items-center gap-1 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-1 text-[11px] font-medium text-[#C9D1D9] transition-colors hover:border-[#2E3642] hover:bg-[#1B212B] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3 w-3" strokeWidth={1.8} />
            <span>Add Anchor</span>
          </button>
        </div>

        <div className="space-y-2">
          {draft.evidenceAnchors.map((anchor, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={anchor}
                onChange={(e) => handleUpdateAnchor(idx, e.target.value)}
                placeholder="e.g. B-219 or 2026-11-05 02:14:48"
                aria-label={`Smoking-gun evidence anchor ${idx + 1}`}
                data-testid={`builder-anchor-input-${idx}`}
                className="min-w-0 flex-1 rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 font-mono text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
              />
              <button
                type="button"
                disabled={draft.evidenceAnchors.length <= 1}
                onClick={() => handleRemoveAnchor(idx)}
                aria-label={`Remove evidence anchor ${idx + 1}`}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#222831] text-[#656E78] transition-colors hover:border-[#F85149]/40 hover:text-[#F85149] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-3 rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs text-[#C9D1D9]">
            <span>Minimum evidence cards attached</span>
            <select
              value={draft.minEvidenceCards}
              onChange={(e) =>
                onUpdateDraft((prev) => ({
                  ...prev,
                  minEvidenceCards: Number(e.target.value),
                }))
              }
              className="rounded border border-[#222831] bg-[#13171D] px-2 py-1 font-mono text-xs text-[#E6EDF3] focus:border-[#D4A359] focus:outline-none"
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between gap-3 rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs text-[#C9D1D9]">
            <span>Required anchor matches</span>
            <select
              value={Math.min(
                draft.requiredEvidenceMatches,
                Math.max(1, nonEmptyAnchorCount)
              )}
              onChange={(e) =>
                onUpdateDraft((prev) => ({
                  ...prev,
                  requiredEvidenceMatches: Number(e.target.value),
                }))
              }
              className="rounded border border-[#222831] bg-[#13171D] px-2 py-1 font-mono text-xs text-[#E6EDF3] focus:border-[#D4A359] focus:outline-none"
            >
              {Array.from(
                { length: Math.max(1, nonEmptyAnchorCount) },
                (_, i) => i + 1
              ).map((n) => (
                <option key={n} value={n}>
                  {n} of {Math.max(1, nonEmptyAnchorCount)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Live SHA-256 Zero-Spoiler Hash Preview */}
      <section
        data-testid="builder-hash-preview"
        className="space-y-3 rounded border border-[#222831] bg-[#0B0D10] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#E6EDF3]">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#3FB950]"
              strokeWidth={1.8}
            />
            <span>Client-Side SHA-256 Verification Hashes</span>
          </div>

          <button
            type="button"
            onClick={onRegenerateSalt}
            className="inline-flex items-center gap-1 rounded border border-[#222831] bg-[#13171D] px-2.5 py-1 font-mono text-[11px] text-[#8B949E] transition-colors hover:text-[#E6EDF3]"
          >
            <RefreshCw className="h-3 w-3" strokeWidth={1.7} />
            <span>Rotate Salt</span>
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-[#8B949E]">
          Plaintext solution IDs and raw smoking-gun values are stripped before sharing. Only the salted SHA-256 digests below are embedded in shared links and .goingdark.json files.
        </p>

        <dl className="space-y-2 font-mono text-[11px]">
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
            <dt className="w-36 shrink-0 text-[#656E78]">Salt</dt>
            <dd className="truncate text-[#C9D1D9]">{draft.salt}</dd>
          </div>
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
            <dt className="w-36 shrink-0 text-[#656E78]">solutionHash</dt>
            <dd
              data-testid="builder-solution-hash-value"
              className="flex min-w-0 items-center gap-1.5 truncate text-[#3FB950]"
            >
              <Lock className="h-3 w-3 shrink-0 opacity-80" strokeWidth={1.7} />
              <span className="truncate">
                {computedHashes?.solutionHash ?? 'Computing…'}
              </span>
            </dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
            <dt className="w-36 shrink-0 text-[#656E78]">
              evidenceHashes ({computedHashes?.requiredEvidenceHashes.length ?? 0})
            </dt>
            <dd className="min-w-0 flex-1 space-y-1">
              {computedHashes && computedHashes.requiredEvidenceHashes.length > 0 ? (
                computedHashes.requiredEvidenceHashes.map((hash, i) => (
                  <div
                    key={`${hash}-${i}`}
                    className="truncate text-[#D4A359]"
                  >
                    #{i + 1} {hash}
                  </div>
                ))
              ) : (
                <span className="text-[#656E78]">
                  Enter at least one smoking-gun anchor above
                </span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* Collapsible Optional Debrief Summary */}
      <section className="rounded border border-[#222831] bg-[#0E1116]">
        <button
          type="button"
          onClick={() => setDebriefOpen((prev) => !prev)}
          aria-expanded={debriefOpen}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-[#E6EDF3] transition-colors hover:bg-[#161B22]"
        >
          <span className="flex items-center gap-1.5">
            {debriefOpen ? (
              <ChevronDown className="h-3.5 w-3.5 text-[#8B949E]" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-[#8B949E]" />
            )}
            <span>Case Debrief Resolution (Optional)</span>
          </span>
          <span className="font-mono text-[10px] text-[#656E78]">
            Shown after solving
          </span>
        </button>

        {debriefOpen && (
          <div className="space-y-3 border-t border-[#222831] p-4">
            <div>
              <label
                htmlFor="builder-debrief-headline"
                className="block text-[11px] font-medium text-[#8B949E]"
              >
                Resolution Headline
              </label>
              <input
                id="builder-debrief-headline"
                type="text"
                value={draft.debriefHeadline}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({
                    ...prev,
                    debriefHeadline: e.target.value,
                  }))
                }
                placeholder="e.g. Vault 4B Override Traced to Marcus Bell"
                className="mt-1 w-full rounded border border-[#222831] bg-[#0B0D10] px-3 py-1.5 text-xs text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="builder-debrief-summary"
                className="block text-[11px] font-medium text-[#8B949E]"
              >
                Resolution Summary (1–2 paragraphs)
              </label>
              <textarea
                id="builder-debrief-summary"
                rows={3}
                value={draft.debriefSummary}
                onChange={(e) =>
                  onUpdateDraft((prev) => ({
                    ...prev,
                    debriefSummary: e.target.value,
                  }))
                }
                placeholder="Explain how the database records connect the culprit, motive, and method..."
                className="mt-1 w-full resize-y rounded border border-[#222831] bg-[#0B0D10] px-3 py-2 text-xs leading-relaxed text-[#E6EDF3] placeholder-[#656E78] focus:border-[#D4A359] focus:outline-none"
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
