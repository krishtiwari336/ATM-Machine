import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { tokenClassName, tokenizeCppLine } from '../lib/cppHighlight';

interface SourcePanelProps {
  code: string;
  filename: string;
  activeLines: [number, number];
  stepLabel: string;
}

export function SourcePanel({ code, filename, activeLines, stepLabel }: SourcePanelProps) {
  const [copied, setCopied] = useState(false);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const lines = useMemo(() => (code ? code.replace(/\r\n/g, '\n').split('\n') : []), [code]);
  const [startLine, endLine] = activeLines;

  useEffect(() => {
    const target = lineRefs.current.get(startLine);
    if (target) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [startLine, endLine]);

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    if (!code) return;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'atm.cpp';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden min-h-[540px] lg:h-[calc(100vh-148px)] lg:min-h-[600px]">
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900 leading-tight truncate">
            Source Code
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            <span>{filename}</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{lines.length} lines</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>{stepLabel}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            aria-label="Copy C++ source code"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
            aria-label="Download atm.cpp"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto code-scroll bg-[#FAFBFC] py-3">
        {lines.length === 0 ? (
          <div className="px-5 py-8 text-sm text-slate-500">Loading {filename}…</div>
        ) : (
          <div className="font-mono text-[13px] leading-[1.65] min-w-max">
            {lines.map((line, index) => {
              const lineNum = index + 1;
              const isActive = lineNum >= startLine && lineNum <= endLine;
              const tokens = tokenizeCppLine(line);
              return (
                <div
                  key={lineNum}
                  ref={(el) => {
                    if (el) lineRefs.current.set(lineNum, el);
                  }}
                  className={`flex px-4 transition-colors duration-150 ${
                    isActive ? 'bg-[#0F766E]/[0.09]' : 'hover:bg-slate-100/70'
                  }`}
                >
                  <span
                    className={`w-9 pr-4 text-right select-none tabular-nums shrink-0 ${
                      isActive ? 'text-[#0F766E] font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {lineNum}
                  </span>
                  <span className="whitespace-pre pr-6">
                    {tokens.length === 0
                      ? ' '
                      : tokens.map((token, tokenIdx) => (
                          <span key={tokenIdx} className={tokenClassName(token.kind)}>
                            {token.text}
                          </span>
                        ))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
