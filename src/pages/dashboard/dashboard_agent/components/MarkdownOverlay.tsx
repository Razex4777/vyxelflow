/**
 * MarkdownOverlay — Syntax highlighting for inline textarea
 *
 * Renders a "shadow" div behind the textarea that applies visual styling
 * to Markdown syntax: backticks, bold, italic, headings, links.
 * The textarea text itself is transparent (caret visible via caret-color),
 * and the user sees the highlighted overlay instead.
 *
 * This is a presentation-only overlay — all editing happens in the textarea.
 */

import { useMemo } from 'react';

interface MarkdownOverlayProps {
    text: string;
    isRTL: boolean;
}

/**
 * Escapes HTML entities so raw user text doesn't become DOM elements.
 */
function escapeHtml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Applies lightweight markdown highlighting to a single line.
 * Returns an HTML string with spans for syntax coloring.
 */
function highlightLine(line: string): string {
    let result = escapeHtml(line);

    // Inline code: `code`
    result = result.replace(
        /`([^`]+)`/g,
        '<span class="agent-md-code">$1</span>'
    );

    // Bold: **text** or __text__
    result = result.replace(
        /\*\*(.+?)\*\*|__(.+?)__/g,
        (_m, g1, g2) => `<span class="agent-md-bold">${g1 || g2}</span>`
    );

    // Italic: *text* or _text_ (but not inside **)
    result = result.replace(
        /(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)|(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/g,
        (_m, g1, g2) => `<span class="agent-md-italic">${g1 || g2}</span>`
    );

    // Heading prefix: # ## ###
    if (/^#{1,3}\s/.test(result)) {
        result = result.replace(
            /^(#{1,3})\s/,
            '<span class="agent-md-heading">$1 </span>'
        );
    }

    return result;
}

export const MarkdownOverlay = ({ text, isRTL }: MarkdownOverlayProps) => {
    const highlightedHtml = useMemo(() => {
        if (!text) return '';
        return text
            .split('\n')
            .map(highlightLine)
            .join('\n');
    }, [text]);

    return (
        <div
            aria-hidden="true"
            dir={isRTL ? 'rtl' : 'ltr'}
            className="absolute inset-0 pointer-events-none px-4 py-2.5 text-sm whitespace-pre-wrap break-words overflow-hidden leading-[1.5]"
            dangerouslySetInnerHTML={{ __html: highlightedHtml || '&nbsp;' }}
        />
    );
};
