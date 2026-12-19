import { type FormEvent, useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Delete, Eye, EyeOff, RotateCcw } from 'lucide-react';
import type { ParsedAtmState } from '../lib/atmParser';

export interface TranscriptEntry {
  id: number;
  kind: 'stdout' | 'stdin' | 'error';
  text: string;
}

interface AtmTerminalProps {
  entries: TranscriptEntry[];
  parsed: ParsedAtmState;
  loading: boolean;
  errorMessage: string | null;
  onSendInput: (value: string, displayValue?: string) => void;
  onRestart: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '-'];

export function AtmTerminal({
  entries,
  parsed,
  loading,
  errorMessage,
  onSendInput,
  onRestart,
}: AtmTerminalProps) {
  const [inputValue, setInputValue] = useState('');
  const [maskPin, setMaskPin] = useState(true);
  const [showKeypad, setShowKeypad] = useState(true);
  const screenEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isEnded = parsed.stage === 'exited' || parsed.stage === 'locked';
  const isPinStage = parsed.stage === 'pin';
  const isAmountStage = parsed.stage === 'deposit' || parsed.stage === 'withdraw';
  const isMenuStage = parsed.stage === 'menu';

  useEffect(() => {
    screenEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries]);

  useEffect(() => {
    if (!loading && !isEnded) {
      inputRef.current?.focus();
    }
  }, [parsed.stage, loading, isEnded]);

  const submitValue = (raw: string, maskOverride?: boolean) => {
    const trimmed = raw.trim();
    if (!trimmed || loading || isEnded) return;
    const shouldMask = maskOverride ?? (isPinStage && maskPin);
    const displayText = shouldMask ? '•'.repeat(trimmed.length) : trimmed;
    setInputValue('');
    onSendInput(trimmed, displayText);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitValue(inputValue);
  };

  const handleKeyPress = (key: string) => {
    if (loading || isEnded) return;
    if (inputValue.length >= 12) return;
    if (key === '-' && inputValue.length > 0) return;
    if (key === '.' && inputValue.includes('.')) return;
    setInputValue((prev) => prev + key);
    inputRef.current?.focus();
  };

  const handleBackspace = () => {
    if (loading || isEnded) return;
    setInputValue((prev) => prev.slice(0, -1));
    inputRef.current?.focus();
  };

  const handleClear = () => {
    if (loading || isEnded) return;
    setInputValue('');
    inputRef.current?.focus();
  };

  const promptTitle = (() => {
    switch (parsed.stage) {
      case 'pin':
        return 'Enter your 4-digit PIN';
      case 'menu':
        return 'Choose an ATM operation';
      case 'deposit':
        return 'Enter deposit amount (Rs.)';
      case 'withdraw':
        return 'Enter withdrawal amount (Rs.)';
      case 'locked':
        return 'Account temporarily locked';
      case 'exited':
        return 'Session ended';
      default:
        return 'Starting atm.cpp';
    }
  })();

  const inputPlaceholder = (() => {
    switch (parsed.stage) {
      case 'pin':
        return '1234';
      case 'menu':
        return '1, 2, 3, or 4';
      case 'deposit':
      case 'withdraw':
        return 'e.g. 1000';
      default:
        return '';
    }
  })();

  return (
    <section className="flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden lg:h-[calc(100vh-148px)] lg:min-h-[600px]">
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900 leading-tight truncate">
            ATM Terminal
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 truncate">
            <span>Compiled binary</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>g++ -std=c++17</span>
            {parsed.observedBalance !== null && (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-slate-700">
                  Rs. {parsed.observedBalance}
                </span>
              </>
            )}
            {isPinStage && parsed.attemptsRemaining !== null && (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="tabular-nums">
                  {parsed.attemptsRemaining} attempts left
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowKeypad((prev) => !prev)}
          className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
        >
          {showKeypad ? 'Hide Keypad' : 'Show Keypad'}
        </button>
      </div>

      {/* Live C++ stdout screen */}
      <div className="flex-1 min-h-[240px] bg-[#0B1220] text-[#E2E8F0] px-5 py-4 overflow-y-auto terminal-scroll font-mono text-[13.5px] leading-[1.6] tabular-nums">
        {entries.length === 0 && loading ? (
          <p className="text-slate-400">Launching compiled atm.cpp…</p>
        ) : (
          <div className="whitespace-pre-wrap break-words">
            {entries.map((entry) => {
              if (entry.kind === 'stdin') {
                return (
                  <span key={entry.id} className="text-[#5EEAD4] font-semibold">
                    {entry.text}
                    {'\n'}
                  </span>
                );
              }
              if (entry.kind === 'error') {
                return (
                  <span key={entry.id} className="text-[#FCA5A5]">
                    {'\n'}
                    {entry.text}
                    {'\n'}
                  </span>
                );
              }
              return <span key={entry.id}>{entry.text}</span>;
            })}
            {!isEnded && !loading && (
              <span
                className="inline-block w-2 h-4 ml-0.5 align-middle bg-[#5EEAD4]/85"
                aria-hidden="true"
              />
            )}
            <div ref={screenEndRef} />
          </div>
        )}
      </div>

      {/* Interactive controls bound directly to stdin */}
      <div className="px-5 py-4 bg-white border-t border-slate-200 space-y-3.5">
        {errorMessage && (
          <div
            role="alert"
            className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2"
          >
            {errorMessage}
          </div>
        )}

        {isEnded ? (
          <div className="flex flex-wrap items-center justify-between gap-4 py-1">
            <div>
              <p className="text-sm font-semibold text-slate-900">{promptTitle}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {parsed.stage === 'locked'
                  ? 'Three incorrect PIN entries caused main() to return 0.'
                  : 'Choice 4 ended the do-while loop and returned 0.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 h-11 px-5 text-sm font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Run Again</span>
            </button>
          </div>
        ) : (
          <>
            {isMenuStage && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { value: '1', label: '1. Balance' },
                  { value: '2', label: '2. Deposit' },
                  { value: '3', label: '3. Withdraw' },
                  { value: '4', label: '4. Exit' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={loading}
                    onClick={() => submitValue(opt.value, false)}
                    className={`h-10 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] disabled:opacity-50 ${
                      opt.value === '4'
                        ? 'border-slate-200 text-slate-700 bg-white hover:bg-slate-50'
                        : 'border-slate-200 text-slate-900 bg-[#F8FAFC] hover:border-[#0F766E] hover:text-[#0F766E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {isAmountStage && (
              <div className="grid grid-cols-4 gap-2">
                {['500', '1000', '2000', '5000'].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={loading}
                    onClick={() => submitValue(amt, false)}
                    className="h-10 px-2 text-xs font-mono tabular-nums font-medium rounded-lg border border-slate-200 text-slate-800 bg-[#F8FAFC] hover:border-[#0F766E] hover:text-[#0F766E] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] disabled:opacity-50"
                  >
                    Rs. {amt}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <label htmlFor="atm-stdin-input" className="sr-only">
                  {promptTitle}
                </label>
                <input
                  ref={inputRef}
                  id="atm-stdin-input"
                  type={isPinStage && maskPin ? 'password' : 'text'}
                  inputMode="decimal"
                  autoComplete="off"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  disabled={loading}
                  placeholder={inputPlaceholder}
                  className="w-full h-11 px-3.5 pr-10 font-mono text-sm tabular-nums bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 disabled:opacity-60"
                />
                {isPinStage && (
                  <button
                    type="button"
                    onClick={() => setMaskPin((prev) => !prev)}
                    aria-label={maskPin ? 'Show PIN digits' : 'Hide PIN digits'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded"
                  >
                    {maskPin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || !inputValue.trim()}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-5 text-sm font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F766E] disabled:opacity-45"
              >
                <CornerDownLeft className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>

            {isPinStage && (
              <p className="text-xs text-slate-500">
                <span>Prompt from atm.cpp</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>
                  Default PIN is <span className="font-mono font-medium text-slate-700">1234</span>
                </span>
              </p>
            )}

            {showKeypad && (
              <div className="pt-1 grid grid-cols-4 gap-2" aria-label="ATM numeric keypad">
                <div className="col-span-3 grid grid-cols-3 gap-2">
                  {KEYPAD_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      disabled={loading}
                      onClick={() => handleKeyPress(key)}
                      className="h-11 font-mono text-sm font-medium tabular-nums text-slate-900 bg-[#F4F6F9] border border-slate-200 rounded-lg hover:bg-slate-200/70 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] disabled:opacity-50"
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleBackspace}
                    aria-label="Backspace"
                    className="h-11 flex items-center justify-center text-slate-700 bg-[#F4F6F9] border border-slate-200 rounded-lg hover:bg-slate-200/70 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] disabled:opacity-50"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleClear}
                    className="h-11 text-xs font-medium text-slate-700 bg-[#F4F6F9] border border-slate-200 rounded-lg hover:bg-slate-200/70 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] disabled:opacity-50"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={loading || !inputValue.trim()}
                    onClick={() => submitValue(inputValue)}
                    className="flex-1 min-h-[44px] text-xs font-semibold text-white bg-[#0F172A] rounded-lg hover:bg-slate-800 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] disabled:opacity-45"
                  >
                    Enter
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
