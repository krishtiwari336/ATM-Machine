import crypto from 'node:crypto';
import { execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SOURCE_PATH = path.resolve(__dirname, 'atm.cpp');
const BINARY_PATH = path.resolve(__dirname, 'atm_bin');
const MAX_SESSIONS = 25;
const SESSION_IDLE_MS = 5 * 60 * 1000;
const MAX_OUTPUT_CHARS = 65536;
const SETTLE_MS = 55;
const MAX_WAIT_MS = 800;

interface AtmSession {
  id: string;
  proc: ChildProcessWithoutNullStreams;
  pendingOutput: string;
  exited: boolean;
  exitCode: number | null;
  lastActive: number;
  outputTotal: number;
  resolveWaiter: (() => void) | null;
  settleTimer: NodeJS.Timeout | null;
}

const sessions = new Map<string, AtmSession>();

function hasStdbuf(): boolean {
  try {
    execFileSync('which', ['stdbuf'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const USE_STDBUF = hasStdbuf();

function ensureBinary(): { ok: true } | { ok: false; error: string } {
  if (!fs.existsSync(SOURCE_PATH)) {
    return { ok: false, error: 'atm.cpp was not found in the project root.' };
  }

  let needsCompile = !fs.existsSync(BINARY_PATH);
  if (!needsCompile) {
    try {
      const srcStat = fs.statSync(SOURCE_PATH);
      const binStat = fs.statSync(BINARY_PATH);
      if (srcStat.mtimeMs > binStat.mtimeMs) {
        needsCompile = true;
      }
    } catch {
      needsCompile = true;
    }
  }

  if (!needsCompile) {
    return { ok: true };
  }

  try {
    execFileSync('g++', ['-std=c++17', '-O2', SOURCE_PATH, '-o', BINARY_PATH], {
      stdio: 'pipe',
      timeout: 15000,
    });
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: `Failed to compile atm.cpp with g++: ${message}` };
  }
}

function killSession(sessionId: string): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  if (session.settleTimer) {
    clearTimeout(session.settleTimer);
    session.settleTimer = null;
  }
  if (!session.exited && session.proc.pid) {
    try {
      session.proc.kill('SIGKILL');
    } catch {
      // Ignore already exited processes
    }
  }
  if (session.resolveWaiter) {
    const done = session.resolveWaiter;
    session.resolveWaiter = null;
    done();
  }
  sessions.delete(sessionId);
}

function evictOverflowSessions(): void {
  if (sessions.size < MAX_SESSIONS) return;
  let oldestId: string | null = null;
  let oldestTime = Infinity;
  for (const [id, session] of sessions.entries()) {
    if (session.lastActive < oldestTime) {
      oldestTime = session.lastActive;
      oldestId = id;
    }
  }
  if (oldestId) {
    killSession(oldestId);
  }
}

function waitForOutput(session: AtmSession): Promise<{ output: string; exited: boolean; exitCode: number | null }> {
  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (session.settleTimer) {
        clearTimeout(session.settleTimer);
        session.settleTimer = null;
      }
      clearTimeout(maxTimer);
      session.resolveWaiter = null;
      const output = session.pendingOutput;
      session.pendingOutput = '';
      resolve({
        output,
        exited: session.exited,
        exitCode: session.exitCode,
      });
    };

    const maxTimer = setTimeout(finish, MAX_WAIT_MS);
    session.resolveWaiter = () => {
      if (session.exited) {
        finish();
        return;
      }
      if (session.settleTimer) {
        clearTimeout(session.settleTimer);
      }
      session.settleTimer = setTimeout(finish, SETTLE_MS);
    };

    if (session.exited || session.pendingOutput.length > 0) {
      if (session.exited) {
        finish();
      } else {
        session.settleTimer = setTimeout(finish, SETTLE_MS);
      }
    }
  });
}

function createSession(): AtmSession {
  evictOverflowSessions();
  const id = crypto.randomUUID();
  const cmd = USE_STDBUF ? 'stdbuf' : BINARY_PATH;
  const args = USE_STDBUF ? ['-o0', '-e0', BINARY_PATH] : [];
  const proc = spawn(cmd, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const session: AtmSession = {
    id,
    proc,
    pendingOutput: '',
    exited: false,
    exitCode: null,
    lastActive: Date.now(),
    outputTotal: 0,
    resolveWaiter: null,
    settleTimer: null,
  };

  const appendChunk = (chunk: Buffer) => {
    const text = chunk.toString('utf8');
    session.outputTotal += text.length;
    if (session.outputTotal > MAX_OUTPUT_CHARS) {
      session.pendingOutput += '\n[Output limit reached; process stopped.]\n';
      session.exited = true;
      session.exitCode = -1;
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore
      }
    } else {
      session.pendingOutput += text;
    }
    session.lastActive = Date.now();
    if (session.resolveWaiter) {
      session.resolveWaiter();
    }
  };

  proc.stdout.on('data', appendChunk);
  proc.stderr.on('data', appendChunk);

  proc.on('close', (code) => {
    session.exited = true;
    session.exitCode = code;
    if (session.resolveWaiter) {
      session.resolveWaiter();
    }
  });

  proc.on('error', (err) => {
    session.pendingOutput += `\nProcess error: ${err.message}\n`;
    session.exited = true;
    session.exitCode = -1;
    if (session.resolveWaiter) {
      session.resolveWaiter();
    }
  });

  sessions.set(id, session);
  return session;
}

const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastActive > SESSION_IDLE_MS || (session.exited && now - session.lastActive > 60000)) {
      killSession(id);
    }
  }
}, 60000);
cleanupTimer.unref();

const shutdown = () => {
  for (const id of Array.from(sessions.keys())) {
    killSession(id);
  }
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

async function startServer(): Promise<void> {
  const initialBuild = ensureBinary();
  if (!initialBuild.ok) {
    console.warn(`[atm-runner] ${initialBuild.error}`);
  }

  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/source', (_req: Request, res: Response) => {
    try {
      const code = fs.readFileSync(SOURCE_PATH, 'utf8');
      res.json({
        filename: 'atm.cpp',
        code,
        compilerReady: ensureBinary().ok,
      });
    } catch {
      res.status(500).json({ error: 'Unable to read atm.cpp.' });
    }
  });

  app.post('/api/session/start', async (_req: Request, res: Response) => {
    const build = ensureBinary();
    if (!build.ok) {
      res.status(500).json({ error: build.error });
      return;
    }

    try {
      const session = createSession();
      const result = await waitForOutput(session);
      res.json({
        sessionId: session.id,
        output: result.output,
        exited: result.exited,
        exitCode: result.exitCode,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to start ATM process.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/session/input', async (req: Request, res: Response) => {
    const body = req.body as { sessionId?: unknown; input?: unknown };
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const rawInput = typeof body.input === 'string' ? body.input.trim() : '';

    if (!sessionId) {
      res.status(400).json({ error: 'Missing sessionId.' });
      return;
    }

    const session = sessions.get(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session expired or not found. Start a new run.' });
      return;
    }

    if (session.exited) {
      res.json({
        sessionId: session.id,
        output: '',
        exited: true,
        exitCode: session.exitCode,
      });
      return;
    }

    // atm.cpp reads strictly into int / double via cin >>.
    // Reject non-numeric input before writing to stdin so cin never enters an infinite fail loop.
    if (!/^-?\d+(\.\d{1,2})?$/.test(rawInput) || rawInput.length > 16) {
      res.status(400).json({
        error: 'Enter a valid number (for example 1234, 1, 500, or -100) because atm.cpp reads numeric input via cin >>.',
      });
      return;
    }

    session.lastActive = Date.now();
    session.pendingOutput = '';

    try {
      session.proc.stdin.write(`${rawInput}\n`);
    } catch {
      session.exited = true;
      res.json({
        sessionId: session.id,
        output: '',
        exited: true,
        exitCode: session.exitCode,
      });
      return;
    }

    const result = await waitForOutput(session);
    if (result.exited) {
      killSession(session.id);
    }
    res.json({
      sessionId: session.id,
      output: result.output,
      exited: result.exited,
      exitCode: result.exitCode,
    });
  });

  app.post('/api/session/stop', (req: Request, res: Response) => {
    const body = req.body as { sessionId?: unknown };
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    if (sessionId) {
      killSession(sessionId);
    }
    res.json({ ok: true });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ATM Machine C++ server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
