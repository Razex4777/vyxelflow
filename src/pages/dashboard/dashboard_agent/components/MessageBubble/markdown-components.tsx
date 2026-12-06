/**
 * Custom ReactMarkdown component overrides for agent message rendering.
 */

import type { ReactNode } from 'react';
import type { Components } from 'react-markdown';
import { CodeBlock } from '../CodeBlock';

export const markdownComponents: Components = {
  code: ({ className, children, ...props }: any) => {
    const hasLanguage = /language-/.test(className || '');
    const content = String(children).replace(/\n$/, '');
    const isMultiLine = content.includes('\n');
    const isInline = !hasLanguage && !isMultiLine;

    return (
      <CodeBlock inline={isInline} className={className} {...props}>
        {children}
      </CodeBlock>
    );
  },

  pre: ({ children }: { children?: ReactNode }) => <>{children}</>,

  table: ({ children }: { children?: ReactNode }) => (
    <div className="table-wrapper">
      <table>{children}</table>
    </div>
  ),

  a: ({ href, children }: { href?: string; children?: ReactNode }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative text-[#c5f04a] hover:text-[#c5f04a]/80 underline decoration-[#c5f04a]/30 underline-offset-2 transition-colors"
    >
      {children}
      {href && <span className="kb-tooltip kb-tooltip-bottom">{href}</span>}
    </a>
  ),
};
