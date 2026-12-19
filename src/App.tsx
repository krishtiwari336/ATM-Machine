import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { AtmTerminal, type TranscriptEntry } from './components/AtmTerminal';
import { SourcePanel } from './components/SourcePanel';
import { parseAtmStdout } from './lib/atmParser';

type ViewMode = 'split' | 'terminal' | 'source';

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [sourceCode, setSourceCode] = useState('');
  const [sourceFilename, setSourceFilename] = useState('atm.cpp');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [fullStdout, setFullStdout] = useState('');
  const [lastChunk, setLastChunk] = useState('');
  const [exited, setExited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const nextIdRef = useRef(1);
  const sessionIdRef = useRef<string | null>(null);
  sessionIdRef.current = sessionId;

  const stopActiveSession = useCallback(async (id: string | null) => {
    if (!id) return;
    try {
      await fetch('/api/session/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id }),
      });
    } catch {
      // Ignore cleanup errors
    }
  }, []);

  const startNewSession = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    const previousId = sessionIdRef.current;
    if (previousId) {
      await stopActiveSession(previousId);
    }

    try {
      const response = await fetch('/api/session/start', {
        method: 'POST',
      });
      const data = (await response.json()) as {
        sessionId?: string;
        output?: string;
        exited?: boolean;
        error?: string;
      };

      if (!response.ok || !data.sessionId) {
        setSessionId(null);
        setExited(true);
        setErrorMessage(data.error || 'Unable to start the compiled C++ program.');
        return;
      }

      const initialText = data.output ?? '';
      setSessionId(data.sessionId);
      setFullStdout(initialText);
      setLastChunk(initialText);
      setExited(Boolean(data.exited));
      setEntries(
        initialText
          ? [{ id: nextIdRef.current++, kind: 'stdout', text: initialText }]
          : [],
      );
    } catch {
      setSessionId(null);
      setExited(true);
      setErrorMessage('Could not connect to the C++ runner server.');
    } finally {
      setLoading(false);
    }
  }, [stopActiveSession]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/source');
        if (res.ok) {
          const data = (await res.json()) as { filename?: string; code?: string };
          if (!cancelled) {
            if (data.filename) setSourceFilename(data.filename);
            if (data.code) setSourceCode(data.code);
          }
        }
      } catch {
        // Handled cleanly in UI
      }
    })();

    startNewSession();

    return () => {
      cancelled = true;
      if (sessionIdRef.current) {
        navigator.sendBeacon(
          '/api/session/stop',
          new Blob([JSON.stringify({ sessionId: sessionIdRef.current })], {
            type: 'application/json',
          }),
        );
      }
    };
  }, [startNewSession]);

  const handleSendInput = useCallback(
    async (value: string, displayValue?: string) => {
      if (!sessionIdRef.current || loading || exited) return;
      setLoading(true);
      setErrorMessage(null);

      try {
        const response = await fetch('/api/session/input', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: sessionIdRef.current,
            input: value,
          }),
        });
        const data = (await response.json()) as {
          output?: string;
          exited?: boolean;
          error?: string;
        };

        if (!response.ok) {
          setErrorMessage(data.error || 'Input rejected by server.');
          if (response.status === 404) {
            setExited(true);
          }
          return;
        }

        const outText = data.output ?? '';
        const newEntries: TranscriptEntry[] = [
          {
            id: nextIdRef.current++,
            kind: 'stdin',
            text: displayValue ?? value,
          },
        ];
        if (outText) {
          newEntries.push({
            id: nextIdRef.current++,
            kind: 'stdout',
            text: outText,
          });
        }

        setEntries((prev) => [...prev, ...newEntries]);
        setFullStdout((prev) => prev + outText);
        setLastChunk(outText);
        if (data.exited) {
          setExited(true);
        }
      } catch {
        setErrorMessage('Failed to send input to the running C++ process.');
      } finally {
        setLoading(false);
      }
    },
    [exited, loading],
  );

  const parsed = useMemo(
    () => parseAtmStdout(fullStdout, lastChunk, exited),
    [fullStdout, lastChunk, exited],
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-[#0F172A]">
      {/* Strict 3-zone single-line Top Bar Contract */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setViewMode('split');
            }}
            className="text-[18px] font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-[var(--font-display)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded"
          >
            ATM Machine
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium" aria-label="Workspace view">
            {(
              [
                { id: 'split', label: 'Split View' },
                { id: 'terminal', label: 'Terminal' },
                { id: 'source', label: 'C++ Source' },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-sm ${
                    active
                      ? 'text-[#0F766E] border-[#0F766E]'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={startNewSession}
            disabled={loading && entries.length === 0}
            className="inline-flex items-center gap-1.5 h-10 px-4 text-sm font-medium text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E] disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1440px] w-full mx-auto px-5 sm:px-6 py-6">
        <div
          className={
            viewMode === 'split'
              ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch'
              : 'max-w-[960px] mx-auto'
          }
        >
          {(viewMode === 'split' || viewMode === 'terminal') && (
            <div className={viewMode === 'split' ? 'lg:col-span-6 flex flex-col' : ''}>
              <AtmTerminal
                entries={entries}
                parsed={parsed}
                loading={loading}
                errorMessage={errorMessage}
                onSendInput={handleSendInput}
                onRestart={startNewSession}
              />
            </div>
          )}

          {(viewMode === 'split' || viewMode === 'source') && (
            <div className={viewMode === 'split' ? 'lg:col-span-6 flex flex-col' : ''}>
              <SourcePanel
                code={sourceCode}
                filename={sourceFilename}
                activeLines={parsed.activeLines}
                stepLabel={parsed.stepLabel}
              />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
