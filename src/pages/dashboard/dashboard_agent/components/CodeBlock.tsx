/**
 * CodeBlock — Syntax-highlighted code with copy button and language label
 *
 * Used as a custom `code` component for ReactMarkdown.
 * Renders fenced code blocks with react-syntax-highlighter (One Dark Pro theme)
 * and inline code as styled <code> pills.
 */

import { useState, useCallback, memo } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Copy, Check } from 'lucide-react';
import { ChartRenderer } from './ChartRenderer';

/** Language display names for the header label */
const LANGUAGE_LABELS: Record<string, string> = {
  js: 'JavaScript',
  jsx: 'JSX',
  ts: 'TypeScript',
  tsx: 'TSX',
  py: 'Python',
  python: 'Python',
  rb: 'Ruby',
  go: 'Go',
  rs: 'Rust',
  java: 'Java',
  cpp: 'C++',
  c: 'C',
  cs: 'C#',
  csharp: 'C#',
  php: 'PHP',
  swift: 'Swift',
  kotlin: 'Kotlin',
  sql: 'SQL',
  html: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  json: 'JSON',
  yaml: 'YAML',
  yml: 'YAML',
  xml: 'XML',
  md: 'Markdown',
  markdown: 'Markdown',
  bash: 'Bash',
  sh: 'Shell',
  shell: 'Shell',
  zsh: 'Zsh',
  powershell: 'PowerShell',
  dockerfile: 'Dockerfile',
  graphql: 'GraphQL',
  toml: 'TOML',
  ini: 'INI',
  diff: 'Diff',
  plaintext: 'Text',
  text: 'Text',
  txt: 'Text',
};

function getLanguageLabel(lang: string): string {
  return LANGUAGE_LABELS[lang.toLowerCase()] || lang.toUpperCase();
}

/** Custom One Dark Pro overrides to blend with the agent sidebar */
const customOneDark: Record<string, React.CSSProperties> = {
  ...oneDark,
  'pre[class*="language-"]': {
    ...(oneDark['pre[class*="language-"]'] as React.CSSProperties),
    background: 'rgba(18, 18, 22, 0.95)',
    margin: 0,
    padding: '0.875rem 1rem',
    fontSize: '0.8125rem',
    lineHeight: '1.65',
    borderRadius: 0,
  },
  'code[class*="language-"]': {
    ...(oneDark['code[class*="language-"]'] as React.CSSProperties),
    background: 'none',
    fontSize: '0.8125rem',
    fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  },
};

interface CodeBlockProps {
  inline?: boolean;
  className?: string;
  children?: React.ReactNode;
}

const CodeBlockInner = ({ inline, className, children }: CodeBlockProps) => {
  const [copied, setCopied] = useState(false);

  const codeString = String(children).replace(/\n$/, '');
  const languageMatch = className?.match(/language-(\w+)/);
  const language = languageMatch ? languageMatch[1] : '';

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = codeString;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [codeString]);

  // Inline code — render as styled pill
  if (inline) {
    return (
      <code className="inline-code-pill">
        {children}
      </code>
    );
  }

  // Intercept Generative UI charts
  if (language === 'chart-json' || language === 'chart') {
    return <ChartRenderer jsonString={codeString} />;
  }

  // Fenced code block — full syntax highlighting
  return (
    <div className="code-block-wrapper">
      {/* Header bar with language label and copy button */}
      <div className="code-block-header">
        <span className="code-block-language">
          {language ? getLanguageLabel(language) : 'Code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="code-block-copy-btn"
          aria-label={copied ? 'Copied!' : 'Copy code'}
        >
          {copied ? (
            <>
              <Check className="w-3 h-3" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Syntax-highlighted code */}
      <SyntaxHighlighter
        style={customOneDark}
        language={language || 'text'}
        PreTag="div"
        wrapLongLines
        showLineNumbers={codeString.split('\n').length > 4}
        lineNumberStyle={{
          minWidth: '2rem',
          paddingRight: '0.75rem',
          color: 'rgba(255,255,255,0.2)',
          fontSize: '0.75rem',
          userSelect: 'none',
        }}
      >
        {codeString}
      </SyntaxHighlighter>
    </div>
  );
};

export const CodeBlock = memo(CodeBlockInner);
