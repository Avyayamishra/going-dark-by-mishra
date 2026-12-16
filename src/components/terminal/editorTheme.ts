import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';

/**
 * Custom minimal dark detective CodeMirror 6 theme matching Going Dark tokens:
 * - Canvas: #0B0D10
 * - Elevated surface / active line: #13171D
 * - Hairline border: #222831
 * - Gutter line numbers: #4B5563
 * - Amber accent (cursor / selection / completion match): #D4A359
 */
export const detectiveEditorTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      width: '100%',
      backgroundColor: '#0B0D10',
      color: '#E6EDF3',
      fontSize: '13.5px',
      fontFamily:
        '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-scroller': {
      overflow: 'auto',
      lineHeight: '1.65',
      fontFamily:
        '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    '.cm-content': {
      caretColor: '#D4A359',
      padding: '12px 16px 12px 12px',
      minHeight: '100%',
    },
    '.cm-line': {
      padding: '0 2px',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#D4A359',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(212, 163, 89, 0.22)',
      },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(212, 163, 89, 0.14)',
      borderRadius: '2px',
    },
    '.cm-activeLine': {
      backgroundColor: '#13171D',
    },
    '.cm-gutters': {
      backgroundColor: '#0E1116',
      color: '#4B5563',
      border: 'none',
      borderRight: '1px solid #222831',
      minWidth: '44px',
      userSelect: 'none',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px',
      fontSize: '12px',
      fontVariantNumeric: 'tabular-nums',
      color: '#4B5563',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#13171D',
      color: '#8B949E',
    },
    '.cm-matchingBracket, .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(212, 163, 89, 0.16)',
      outline: '1px solid rgba(212, 163, 89, 0.45)',
      borderRadius: '2px',
    },
    '.cm-placeholder': {
      color: '#4B5563',
      fontStyle: 'normal',
    },
    // Minimal dark detective autocomplete popup
    '.cm-tooltip': {
      backgroundColor: '#13171D',
      border: '1px solid #222831',
      borderRadius: '6px',
      boxShadow: '0 12px 28px rgba(0, 0, 0, 0.55)',
      color: '#E6EDF3',
      overflow: 'hidden',
    },
    '.cm-tooltip.cm-tooltip-autocomplete': {
      '& > ul': {
        fontFamily:
          '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        maxHeight: '220px',
        minWidth: '210px',
        padding: '4px 0',
      },
      '& > ul > li': {
        padding: '4px 10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        color: '#C9D1D9',
      },
      '& > ul > li[aria-selected]': {
        backgroundColor: '#1B212B',
        color: '#E6EDF3',
      },
    },
    '.cm-completionLabel': {
      flex: '1 1 auto',
    },
    '.cm-completionDetail': {
      color: '#656E78',
      fontStyle: 'normal',
      fontSize: '11px',
      marginLeft: 'auto',
    },
    '.cm-completionMatchedText': {
      color: '#D4A359',
      textDecoration: 'none',
      fontWeight: '600',
    },
    '.cm-completionIcon': {
      display: 'none',
    },
  },
  { dark: true }
);

/**
 * Muted detective syntax highlighting:
 * - Crisp keywords (#DCE7F5, medium-semibold)
 * - Soft amber strings (#D4A359)
 * - Warm muted numerals & literals (#CFA968)
 * - Cool blue/teal identifiers & columns (#68B5C4)
 * - Muted gray comments (#56606B italic)
 */
export const detectiveHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword], color: '#DCE7F5', fontWeight: '600' },
  { tag: [t.string, t.special(t.string)], color: '#D4A359' },
  { tag: [t.number, t.integer, t.float], color: '#C99B57' },
  { tag: [t.bool, t.null, t.atom], color: '#B69564', fontWeight: '500' },
  { tag: [t.variableName, t.propertyName, t.name, t.typeName, t.standard(t.name)], color: '#68B5C4' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#8BB8D9' },
  { tag: [t.operator, t.compareOperator, t.arithmeticOperator, t.logicOperator], color: '#8B949E' },
  { tag: [t.punctuation, t.paren, t.squareBracket, t.separator], color: '#656E78' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#56606B', fontStyle: 'italic' },
]);

export const detectiveSqlThemeExtension: Extension = [
  detectiveEditorTheme,
  syntaxHighlighting(detectiveHighlightStyle),
];
