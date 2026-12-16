import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Check, Copy, CornerDownLeft, RotateCcw, X } from 'lucide-react';
import type { TableSchema } from '../../engine/types';
import {
  type ErRelationshipEdge,
  type NodePosition,
  computeInitialErLayout,
  extractForeignKeyEdges,
  formatSchemaNamespaceLabel,
  formatShortSqlType,
  getTableSchemaName,
  hasAttachedSchemas,
} from '../../utils/schemaSearch';

interface ErDiagramModalProps {
  isOpen: boolean;
  tables: TableSchema[];
  onClose: () => void;
  onInsertJoin: (joinClause: string) => void;
}

const CARD_WIDTH = 264;
const HEADER_HEIGHT = 38;
const BODY_PADDING_TOP = 6;
const ROW_HEIGHT = 28;

function getColumnPortY(
  pos: NodePosition,
  table: TableSchema,
  columnName: string
): number {
  const idx = table.columns.findIndex((c) => c.name === columnName);
  const safeIdx = idx >= 0 ? idx : 0;
  return pos.y + HEADER_HEIGHT + BODY_PADDING_TOP + safeIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
}

function computeEdgeCurve(
  sourcePos: NodePosition,
  targetPos: NodePosition,
  sourceY: number,
  targetY: number
): { path: string; sx: number; sy: number; tx: number; ty: number } {
  const sourceCenterX = sourcePos.x + CARD_WIDTH / 2;
  const targetCenterX = targetPos.x + CARD_WIDTH / 2;

  let sx: number;
  let tx: number;
  let c1x: number;
  let c2x: number;

  if (sourceCenterX >= targetCenterX) {
    // Source card is to the right of target card -> connect source left to target right
    sx = sourcePos.x;
    tx = targetPos.x + CARD_WIDTH;
    const dx = Math.max(64, Math.abs(sx - tx) * 0.5);
    c1x = sx - dx;
    c2x = tx + dx;
  } else {
    // Source card is to the left of target card -> connect source right to target left
    sx = sourcePos.x + CARD_WIDTH;
    tx = targetPos.x;
    const dx = Math.max(64, Math.abs(tx - sx) * 0.5);
    c1x = sx + dx;
    c2x = tx - dx;
  }

  return {
    path: `M ${sx} ${sourceY} C ${c1x} ${sourceY}, ${c2x} ${targetY}, ${tx} ${targetY}`,
    sx,
    sy: sourceY,
    tx,
    ty: targetY,
  };
}

export function ErDiagramModal({
  isOpen,
  tables,
  onClose,
  onInsertJoin,
}: ErDiagramModalProps) {
  const isMultiSchema = useMemo(() => hasAttachedSchemas(tables), [tables]);
  const availableSchemas = useMemo(() => {
    const ordered: string[] = [];
    for (const table of tables) {
      const ns = getTableSchemaName(table);
      if (!ordered.includes(ns)) ordered.push(ns);
    }
    return ordered.length > 0 ? ordered : ['main'];
  }, [tables]);

  const [activeSchema, setActiveSchema] = useState<string>('main');

  useEffect(() => {
    if (!availableSchemas.includes(activeSchema)) {
      setActiveSchema(availableSchemas[0] ?? 'main');
    }
  }, [availableSchemas, activeSchema]);

  const visibleTables = useMemo(
    () =>
      isMultiSchema
        ? tables.filter((t) => getTableSchemaName(t) === activeSchema)
        : tables,
    [isMultiSchema, tables, activeSchema]
  );

  const edges = useMemo(() => extractForeignKeyEdges(visibleTables), [visibleTables]);
  const tableMap = useMemo(
    () => new Map(visibleTables.map((t) => [t.name, t])),
    [visibleTables]
  );

  const [positions, setPositions] = useState<Record<string, NodePosition>>(() =>
    computeInitialErLayout(visibleTables, edges)
  );
  const [draggingTable, setDraggingTable] = useState<string | null>(null);
  const [hoveredTable, setHoveredTable] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [copiedEdgeId, setCopiedEdgeId] = useState<string | null>(null);

  const dragOriginRef = useRef<{
    tableName: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const copyTimerRef = useRef<number | null>(null);

  // Keep layout reactive whenever loaded tables or selected namespace change
  const schemaSignature = useMemo(
    () => visibleTables.map((t) => `${getTableSchemaName(t)}.${t.name}`).join('|'),
    [visibleTables]
  );

  useEffect(() => {
    setPositions(computeInitialErLayout(visibleTables, edges));
    setSelectedEdgeId(null);
  }, [schemaSignature, visibleTables, edges]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const selectedEdge: ErRelationshipEdge | null = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId]
  );

  const activeEdgeIds = useMemo(() => {
    const ids = new Set<string>();
    if (hoveredEdgeId) {
      ids.add(hoveredEdgeId);
      return ids;
    }
    if (hoveredTable) {
      for (const edge of edges) {
        if (edge.sourceTable === hoveredTable || edge.targetTable === hoveredTable) {
          ids.add(edge.id);
        }
      }
      return ids;
    }
    if (selectedEdgeId) {
      ids.add(selectedEdgeId);
    }
    return ids;
  }, [edges, hoveredEdgeId, hoveredTable, selectedEdgeId]);

  const highlightedTables = useMemo(() => {
    const set = new Set<string>();
    if (hoveredTable) set.add(hoveredTable);
    for (const edge of edges) {
      if (activeEdgeIds.has(edge.id)) {
        set.add(edge.sourceTable);
        set.add(edge.targetTable);
      }
    }
    return set;
  }, [edges, hoveredTable, activeEdgeIds]);

  const highlightedColumns = useMemo(() => {
    const set = new Set<string>();
    for (const edge of edges) {
      if (activeEdgeIds.has(edge.id)) {
        set.add(`${edge.sourceTable}.${edge.sourceColumn}`);
        set.add(`${edge.targetTable}.${edge.targetColumn}`);
      }
    }
    return set;
  }, [edges, activeEdgeIds]);

  const hasActiveFocus = Boolean(hoveredTable || hoveredEdgeId || selectedEdgeId);

  if (!isOpen) return null;

  const handleCardPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    tableName: string
  ) => {
    e.stopPropagation();
    const pos = positions[tableName] ?? { x: 48, y: 48 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDraggingTable(tableName);
    dragOriginRef.current = {
      tableName,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragOriginRef.current;
    if (!drag) return;
    const nextX = Math.max(20, Math.round(drag.origX + (e.clientX - drag.startClientX)));
    const nextY = Math.max(20, Math.round(drag.origY + (e.clientY - drag.startClientY)));
    setPositions((prev) => ({
      ...prev,
      [drag.tableName]: { x: nextX, y: nextY },
    }));
  };

  const handleStagePointerUp = () => {
    dragOriginRef.current = null;
    setDraggingTable(null);
  };

  const handleResetLayout = () => {
    setPositions(computeInitialErLayout(visibleTables, edges));
  };

  const handleCopyJoin = async (edge: ErRelationshipEdge) => {
    try {
      await navigator.clipboard.writeText(edge.joinHint);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
    setCopiedEdgeId(edge.id);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedEdgeId(null);
    }, 1200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Entity-Relationship View"
      data-testid="er-diagram-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px] sm:p-6"
    >
      <div className="flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-[#222831] bg-[#0B0D10] shadow-2xl">
        {/* Modal Header */}
        <header className="flex h-11 shrink-0 items-center justify-between gap-4 border-b border-[#222831] bg-[#13171D] px-4">
          <div className="flex min-w-0 items-center gap-2.5 text-xs">
            <h2 className="font-semibold text-[#E6EDF3] whitespace-nowrap">
              Entity-Relationship View
            </h2>
            <span aria-hidden="true" className="text-[#222831]">
              ·
            </span>
            <span className="truncate font-mono text-[11px] text-[#8B949E] tabular-nums">
              {visibleTables.length} {visibleTables.length === 1 ? 'table' : 'tables'} ·{' '}
              {edges.length} {edges.length === 1 ? 'relationship' : 'relationships'}
            </span>
            {isMultiSchema && (
              <div className="ml-2 flex items-center gap-1 rounded border border-[#222831] bg-[#0B0D10] p-0.5">
                {availableSchemas.map((ns) => {
                  const active = ns === activeSchema;
                  return (
                    <button
                      key={ns}
                      type="button"
                      onClick={() => setActiveSchema(ns)}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#D4A359]/18 text-[#D4A359]'
                          : 'text-[#8B949E] hover:text-[#E6EDF3]'
                      }`}
                    >
                      {formatSchemaNamespaceLabel(ns)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetLayout}
              className="flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-[#8B949E] whitespace-nowrap transition-colors duration-150 hover:bg-[#1B212B] hover:text-[#E6EDF3]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
              <span>Reset Layout</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close ER View"
              title="Close (Esc)"
              className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8B949E] transition-colors hover:bg-[#1B212B] hover:text-[#E6EDF3]"
            >
              <X className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>
        </header>

        {/* Interactive Draggable ER Stage */}
        <div
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedEdgeId(null);
            }
          }}
          className="evidence-dot-grid relative min-h-0 flex-1 overflow-auto"
        >
          <div
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedEdgeId(null);
              }
            }}
            className="relative min-h-[600px] min-w-[900px]"
          >
            {/* SVG Relationship Curves Layer */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              aria-label="Foreign key relationship lines"
            >
              {edges.map((edge) => {
                const sourceTable = tableMap.get(edge.sourceTable);
                const targetTable = tableMap.get(edge.targetTable);
                const sourcePos = positions[edge.sourceTable];
                const targetPos = positions[edge.targetTable];
                if (!sourceTable || !targetTable || !sourcePos || !targetPos) {
                  return null;
                }

                const sourceY = getColumnPortY(sourcePos, sourceTable, edge.sourceColumn);
                const targetY = getColumnPortY(targetPos, targetTable, edge.targetColumn);
                const curve = computeEdgeCurve(sourcePos, targetPos, sourceY, targetY);

                const isActive = activeEdgeIds.has(edge.id);
                const isDimmed = hasActiveFocus && !isActive;

                return (
                  <g key={edge.id}>
                    <path
                      d={curve.path}
                      fill="none"
                      stroke={isActive ? '#D4A359' : '#4B5563'}
                      strokeWidth={isActive ? 2 : 1.35}
                      strokeOpacity={isDimmed ? 0.22 : isActive ? 0.95 : 0.7}
                      strokeDasharray={isActive ? undefined : '4 3'}
                    />
                    <circle
                      cx={curve.sx}
                      cy={curve.sy}
                      r={isActive ? 4 : 3}
                      fill={isActive ? '#D4A359' : '#68B5C4'}
                      fillOpacity={isDimmed ? 0.25 : 0.95}
                    />
                    <circle
                      cx={curve.tx}
                      cy={curve.ty}
                      r={isActive ? 4 : 3}
                      fill="#D4A359"
                      fillOpacity={isDimmed ? 0.25 : 0.95}
                    />
                    {/* Wide interactive hit path */}
                    <path
                      d={curve.path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="16"
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect relationship ${edge.sourceTable}.${edge.sourceColumn} to ${edge.targetTable}.${edge.targetColumn}`}
                      data-testid={`er-edge-${edge.sourceTable}-${edge.sourceColumn}`}
                      className="pointer-events-auto cursor-pointer outline-none"
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeId((prev) => (prev === edge.id ? null : edge.id));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedEdgeId((prev) => (prev === edge.id ? null : edge.id));
                        }
                      }}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Draggable Table Cards */}
            {visibleTables.map((table) => {
              const pos = positions[table.name] ?? { x: 48, y: 48 };
              const isDragging = draggingTable === table.name;
              const isHighlighted = highlightedTables.has(table.name);
              const isDimmed = hasActiveFocus && !isHighlighted;

              return (
                <article
                  key={table.name}
                  data-testid={`er-card-${table.name}`}
                  onMouseEnter={() => setHoveredTable(table.name)}
                  onMouseLeave={() => setHoveredTable(null)}
                  style={{
                    transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                    width: `${CARD_WIDTH}px`,
                  }}
                  className={`absolute top-0 left-0 select-none rounded-md border bg-[#13171D] transition-[border-color,opacity] duration-150 ${
                    isDragging
                      ? 'z-30 border-[#D4A359] cursor-grabbing'
                      : isHighlighted
                        ? 'z-20 border-[#D4A359]/75'
                        : 'z-10 border-[#222831] hover:border-[#2E3642]'
                  } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                >
                  {/* Card Drag Handle Header */}
                  <div
                    onPointerDown={(e) => handleCardPointerDown(e, table.name)}
                    style={{ height: `${HEADER_HEIGHT}px` }}
                    className="flex cursor-grab items-center justify-between gap-2 border-b border-[#222831] px-3.5 active:cursor-grabbing"
                  >
                    <span className="truncate font-mono text-xs font-semibold text-[#E6EDF3]">
                      {table.name}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-[#656E78] tabular-nums">
                      {table.rowCount} {table.rowCount === 1 ? 'row' : 'rows'}
                    </span>
                  </div>

                  {/* Columns List */}
                  <ul
                    style={{ paddingTop: `${BODY_PADDING_TOP}px`, paddingBottom: '6px' }}
                    className="divide-y divide-[#222831]/50"
                    role="list"
                  >
                    {table.columns.map((col) => {
                      const colKey = `${table.name}.${col.name}`;
                      const isColHighlighted = highlightedColumns.has(colKey);

                      return (
                        <li
                          key={col.name}
                          style={{ height: `${ROW_HEIGHT}px` }}
                          className={`flex items-center justify-between gap-2 px-3.5 font-mono text-[11px] transition-colors ${
                            isColHighlighted ? 'bg-[#D4A359]/12 text-[#E6EDF3]' : 'text-[#C9D1D9]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            {col.isPrimaryKey ? (
                              <span className="w-5 shrink-0 text-[10px] font-semibold text-[#D4A359]">
                                PK
                              </span>
                            ) : col.foreignKey ? (
                              <span className="w-5 shrink-0 text-[10px] font-medium text-[#68B5C4]">
                                FK
                              </span>
                            ) : (
                              <span className="w-5 shrink-0" aria-hidden="true" />
                            )}
                            <span
                              className={`truncate ${
                                isColHighlighted ? 'font-medium text-[#D4A359]' : ''
                              }`}
                            >
                              {col.name}
                            </span>
                          </div>

                          <span className="shrink-0 text-[10px] text-[#656E78]">
                            {formatShortSqlType(col.type)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>

        {/* Bottom One-Line Join Hint Bar */}
        <footer
          data-testid="er-join-bar"
          className="flex h-12 shrink-0 items-center justify-between gap-3 border-t border-[#222831] bg-[#13171D] px-4"
        >
          {selectedEdge ? (
            <>
              <div className="flex min-w-0 items-center gap-2.5 overflow-hidden">
                <span className="shrink-0 text-[11px] font-medium text-[#8B949E] whitespace-nowrap">
                  Join hint
                </span>
                <code className="truncate font-mono text-xs text-[#D4A359]">
                  {selectedEdge.joinHint}
                </code>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyJoin(selectedEdge)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#222831] bg-[#0B0D10] px-2.5 py-1 text-xs font-medium text-[#C9D1D9] whitespace-nowrap transition-colors hover:border-[#2E3642] hover:bg-[#1B212B] hover:text-[#E6EDF3]"
                >
                  {copiedEdgeId === selectedEdge.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#3FB950]" strokeWidth={1.8} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onInsertJoin(selectedEdge.joinHint);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded border border-[#D4A359]/40 bg-[#D4A359]/14 px-2.5 py-1 text-xs font-medium text-[#D4A359] whitespace-nowrap transition-colors hover:bg-[#D4A359]/22"
                >
                  <CornerDownLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Insert JOIN</span>
                </button>
              </div>
            </>
          ) : (
            <p className="truncate text-xs text-[#656E78]">
              Hover a table or link to trace foreign keys. Click any relationship line for a one-click JOIN snippet.
            </p>
          )}
        </footer>
      </div>
    </div>
  );
}
