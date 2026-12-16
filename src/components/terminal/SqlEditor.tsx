import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore,
} from '@codemirror/commands';
import { SQLite, type SQLNamespace, sql } from '@codemirror/lang-sql';
import { bracketMatching, indentUnit } from '@codemirror/language';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import type { TableSchema } from '../../engine/types';
import { getQualifiedTableName, getTableSchemaName } from '../../utils/schemaSearch';
import { detectiveSqlThemeExtension } from './editorTheme';

export interface SqlEditorHandle {
  insertAtCursor: (snippet: string) => void;
  focus: () => void;
}

interface SqlEditorProps {
  value: string;
  onChange: (value: string) => void;
  schema: TableSchema[];
  onRunQuery: () => void;
  onBookmarkQuery: () => void;
  editorHandleRef?: MutableRefObject<SqlEditorHandle | null>;
  placeholder?: string;
}

interface IndexedSqlSchema {
  /** Qualified/unqualified table name -> column list (e.g. "bureau_dossiers", "case01.call_logs") */
  columnsByTable: Record<string, string[]>;
  /** Attached schema namespace -> table names (e.g. "case01" -> ["personnel", "access_events", ...]) */
  tablesBySchema: Record<string, string[]>;
  /** CodeMirror SQLNamespace supporting both `main` tables and `case01.table` nesting */
  codeMirrorSchema: SQLNamespace;
}

function buildIndexedSchema(schema: readonly TableSchema[]): IndexedSqlSchema {
  const columnsByTable: Record<string, string[]> = {};
  const tablesBySchema: Record<string, string[]> = {};
  const cmSchema: Record<string, string[] | Record<string, string[]>> = {};

  for (const table of schema) {
    const schemaName = getTableSchemaName(table);
    const cols = table.columns.map((c) => c.name);
    const qualified = getQualifiedTableName(table);
    columnsByTable[qualified] = cols;

    if (schemaName === 'main') {
      cmSchema[table.name] = cols;
    } else {
      if (!tablesBySchema[schemaName]) {
        tablesBySchema[schemaName] = [];
      }
      tablesBySchema[schemaName].push(table.name);

      const existingNs = cmSchema[schemaName];
      if (existingNs && !Array.isArray(existingNs)) {
        existingNs[table.name] = cols;
      } else {
        cmSchema[schemaName] = { [table.name]: cols };
      }
    }
  }

  return {
    columnsByTable,
    tablesBySchema,
    codeMirrorSchema: cmSchema,
  };
}

/**
 * Extracts table aliases from the full SQL buffer, supporting both unqualified
 * ("FROM access_events a") and schema-qualified ("FROM case01.call_logs c") references.
 */
function extractTableAliases(
  docText: string,
  columnsByTable: Record<string, string[]>
): Record<string, string> {
  const aliases: Record<string, string> = {};
  const tableLookup = new Map(
    Object.keys(columnsByTable).map((t) => [t.toLowerCase(), t])
  );
  const regex =
    /\b(?:from|join)\s+["`\[]?([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)["`\]]?(?:\s+(?:as\s+)?([a-zA-Z_][a-zA-Z0-9_]*))?/gi;
  const reserved = new Set([
    'where', 'on', 'join', 'inner', 'left', 'right', 'outer', 'cross', 'group',
    'order', 'limit', 'having', 'union', 'set', 'and', 'or', 'as', 'select',
  ]);

  let match: RegExpExecArray | null;
  while ((match = regex.exec(docText)) !== null) {
    const rawTable = match[1];
    const rawAlias = match[2];
    const canonical = tableLookup.get(rawTable.toLowerCase());
    if (canonical && rawAlias && !reserved.has(rawAlias.toLowerCase())) {
      aliases[rawAlias.toLowerCase()] = canonical;
    }
  }
  return aliases;
}

/**
 * Enhances CodeMirror's SQLite schema autocomplete (which already handles
 * `main` tables, nested `case01.` tables, and `case01.call_logs.` columns via
 * `SQLNamespace`) with two missing conveniences:
 * - Table alias dot-completion (e.g. "c." from "FROM case01.call_logs c")
 * - Immediate table/schema suggestions right after "FROM " or "JOIN "
 */
function createSchemaAwareCompletionSource(indexed: IndexedSqlSchema) {
  const { columnsByTable, tablesBySchema } = indexed;
  const allTableKeys = Object.keys(columnsByTable);
  const tableLookup = new Map(allTableKeys.map((t) => [t.toLowerCase(), t]));
  const schemaNames = Object.keys(tablesBySchema);
  const schemaSet = new Set(schemaNames.map((s) => s.toLowerCase()));

  return (context: CompletionContext): CompletionResult | null => {
    if (allTableKeys.length === 0) return null;

    const line = context.state.doc.lineAt(context.pos);
    const textBefore = line.text.slice(0, context.pos - line.from);

    // 1. After "alias." (ignoring schema. and table. already handled by lang-sql) -> suggest aliased columns
    const dotMatch = textBefore.match(
      /(?:^|[^a-zA-Z0-9_.])([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z0-9_]*)$/
    );
    if (dotMatch) {
      const prefixIdent = dotMatch[1].toLowerCase();
      const partialNext = dotMatch[2];

      if (!schemaSet.has(prefixIdent) && !tableLookup.has(prefixIdent)) {
        const fullDoc = context.state.doc.toString();
        const aliases = extractTableAliases(fullDoc, columnsByTable);
        const resolvedTable = aliases[prefixIdent];

        if (resolvedTable && columnsByTable[resolvedTable]) {
          const options: Completion[] = columnsByTable[resolvedTable].map((col) => ({
            label: col,
            type: 'property',
            detail: resolvedTable,
            boost: 50,
          }));
          return {
            from: context.pos - partialNext.length,
            options,
            validFor: /^[a-zA-Z0-9_]*$/,
          };
        }
      }
    }

    // 3. Immediately after "FROM " or "JOIN " (before typing letters) -> suggest tables & schemas
    const fromJoinMatch = textBefore.match(/\b(?:from|join)\s+$/i);
    if (fromJoinMatch) {
      const options: Completion[] = [
        ...allTableKeys.map((table) => ({
          label: table,
          type: 'type',
          detail: table.includes('.') ? 'attached table' : 'table',
          boost: table.includes('.') ? 50 : 65,
        })),
        ...schemaNames.map((ns) => ({
          label: `${ns}.`,
          type: 'namespace',
          detail: 'attached case',
          boost: 70,
        })),
      ];
      return {
        from: context.pos,
        options,
        validFor: /^[a-zA-Z0-9_.]*$/,
      };
    }

    return null;
  };
}

export function SqlEditor({
  value,
  onChange,
  schema,
  onRunQuery,
  onBookmarkQuery,
  editorHandleRef,
  placeholder = 'SELECT * FROM access_events WHERE exit_at IS NULL;',
}: SqlEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const sqlCompartmentRef = useRef(new Compartment());

  // Always keep fresh callback refs so CodeMirror doesn't need remounting
  const onChangeRef = useRef(onChange);
  const onRunQueryRef = useRef(onRunQuery);
  const onBookmarkQueryRef = useRef(onBookmarkQuery);
  onChangeRef.current = onChange;
  onRunQueryRef.current = onRunQuery;
  onBookmarkQueryRef.current = onBookmarkQuery;

  const indexedSchema = useMemo(() => buildIndexedSchema(schema), [schema]);

  // Mount CodeMirror 6 once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const sqlExtension = sql({
      dialect: SQLite,
      schema: indexedSchema.codeMirrorSchema,
      upperCaseKeywords: true,
    });

    const customSource = createSchemaAwareCompletionSource(indexedSchema);

    const terminalShortcuts = Prec.highest(
      keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            onRunQueryRef.current();
            return true;
          },
        },
        {
          key: 'Mod-s',
          run: () => {
            onBookmarkQueryRef.current();
            return true;
          },
          preventDefault: true,
        },
        {
          key: 'Tab',
          run: (view) => acceptCompletion(view) || indentMore(view),
        },
        {
          key: 'Shift-Tab',
          run: indentLess,
        },
      ])
    );

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        bracketMatching(),
        closeBrackets(),
        indentUnit.of('  '),
        cmPlaceholder(placeholder),
        sqlCompartmentRef.current.of([
          sqlExtension,
          EditorState.languageData.of(() => [{ autocomplete: customSource }]),
        ]),
        autocompletion({
          activateOnTyping: true,
          activateOnTypingDelay: 60,
          maxRenderedOptions: 24,
        }),
        detectiveSqlThemeExtension,
        terminalShortcuts,
        keymap.of([...completionKeymap, ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
        EditorView.contentAttributes.of({
          'aria-label': 'SQL query editor',
          spellcheck: 'false',
        }),
        EditorView.domEventHandlers({
          keydown: (event) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
              event.preventDefault();
            }
            return false;
          },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: host,
    });

    viewRef.current = view;

    if (editorHandleRef) {
      editorHandleRef.current = {
        insertAtCursor: (snippet: string) => {
          const currentView = viewRef.current;
          if (!currentView) return;
          const { from, to } = currentView.state.selection.main;
          const prevChar =
            from > 0 ? currentView.state.doc.sliceString(from - 1, from) : '';
          const needsLeadingSpace =
            Boolean(prevChar) &&
            /[a-zA-Z0-9_)]/.test(prevChar) &&
            !/^[\s.,;)]/.test(snippet);
          const insertion = needsLeadingSpace ? ` ${snippet}` : snippet;
          currentView.dispatch({
            changes: { from, to, insert: insertion },
            selection: { anchor: from + insertion.length },
            scrollIntoView: true,
          });
          currentView.focus();
        },
        focus: () => {
          viewRef.current?.focus();
        },
      };
    }

    return () => {
      if (editorHandleRef) {
        editorHandleRef.current = null;
      }
      view.destroy();
      viewRef.current = null;
    };
    // Mount once; value & schema are synced via effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfigure SQLite dialect + schema autocomplete dynamically when schema loads or changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const customSource = createSchemaAwareCompletionSource(indexedSchema);
    view.dispatch({
      effects: [
        sqlCompartmentRef.current.reconfigure([
          sql({
            dialect: SQLite,
            schema: indexedSchema.codeMirrorSchema,
            upperCaseKeywords: true,
          }),
          EditorState.languageData.of(() => [{ autocomplete: customSource }]),
        ]),
      ],
    });
  }, [indexedSchema]);

  // Sync external SQL value changes (history load, schema insert, clear) without clobbering active typing
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== value) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      data-testid="sql-editor"
      className="h-full w-full min-h-0 overflow-hidden bg-[#0B0D10]"
    />
  );
}
