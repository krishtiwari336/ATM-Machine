export type PromptStage = 'booting' | 'pin' | 'menu' | 'deposit' | 'withdraw' | 'locked' | 'exited';

export interface ParsedAtmState {
  stage: PromptStage;
  activeLines: [number, number];
  stepLabel: string;
  observedBalance: string | null;
  attemptsRemaining: string | null;
  lastNotice: string | null;
}

export function parseAtmStdout(
  fullOutput: string,
  lastChunk: string,
  exited: boolean,
): ParsedAtmState {
  // Read only values explicitly emitted by the compiled C++ binary stdout.
  const balanceMatches = Array.from(
    fullOutput.matchAll(/(?:Current Balance is|Updated Balance|Remaining Balance):\s*Rs\.\s*([^\s\r\n]+)/g),
  );
  const observedBalance =
    balanceMatches.length > 0 ? balanceMatches[balanceMatches.length - 1][1] : null;

  const attemptMatches = Array.from(fullOutput.matchAll(/Attempts remaining:\s*(\d+)/g));
  const attemptsRemaining =
    attemptMatches.length > 0 ? attemptMatches[attemptMatches.length - 1][1] : null;

  let lastNotice: string | null = null;
  if (lastChunk.includes('Money Deposited Successfully!')) {
    lastNotice = 'Money Deposited Successfully!';
  } else if (lastChunk.includes('Please Collect Your Cash.')) {
    lastNotice = 'Please Collect Your Cash.';
  } else if (lastChunk.includes('Insufficient Balance!')) {
    lastNotice = 'Insufficient Balance!';
  } else if (lastChunk.includes('Invalid Amount!')) {
    lastNotice = 'Invalid Amount!';
  } else if (lastChunk.includes('Invalid Choice!')) {
    lastNotice = 'Invalid Choice! Please try again.';
  } else if (lastChunk.includes('Incorrect PIN!')) {
    lastNotice = 'Incorrect PIN!';
  } else if (lastChunk.includes('Login Successful!')) {
    lastNotice = 'Login Successful!';
  }

  if (exited || fullOutput.includes('Your account is temporarily locked.')) {
    if (fullOutput.includes('Your account is temporarily locked.')) {
      return {
        stage: 'locked',
        activeLines: [47, 50],
        stepLabel: 'Account locked (attempts == 0)',
        observedBalance,
        attemptsRemaining: '0',
        lastNotice: 'Your account is temporarily locked.',
      };
    }
    return {
      stage: 'exited',
      activeLines: [98, 101],
      stepLabel: 'Program exited (choice == 4)',
      observedBalance,
      attemptsRemaining,
      lastNotice: 'Thank you for using our ATM!',
    };
  }

  if (fullOutput.trimEnd().endsWith('Enter your 4-digit PIN:')) {
    return {
      stage: 'pin',
      activeLines: [31, 45],
      stepLabel: 'PIN verification loop',
      observedBalance,
      attemptsRemaining: attemptsRemaining ?? '3',
      lastNotice,
    };
  }

  if (fullOutput.trimEnd().endsWith('Enter amount to deposit: Rs.')) {
    return {
      stage: 'deposit',
      activeLines: [65, 78],
      stepLabel: 'Deposit money (case 2)',
      observedBalance,
      attemptsRemaining,
      lastNotice,
    };
  }

  if (fullOutput.trimEnd().endsWith('Enter amount to withdraw: Rs.')) {
    return {
      stage: 'withdraw',
      activeLines: [80, 96],
      stepLabel: 'Withdraw money (case 3)',
      observedBalance,
      attemptsRemaining,
      lastNotice,
    };
  }

  if (fullOutput.trimEnd().endsWith('Enter your choice:')) {
    const isBalance = lastChunk.includes('Current Balance');
    const isInvalidChoice = lastChunk.includes('Invalid Choice!');
    return {
      stage: 'menu',
      activeLines: isBalance ? [60, 63] : isInvalidChoice ? [103, 105] : [5, 13],
      stepLabel: isBalance
        ? 'Check balance (case 1) → displayMenu()'
        : isInvalidChoice
          ? 'Invalid choice (default) → displayMenu()'
          : 'Menu prompt — displayMenu()',
      observedBalance,
      attemptsRemaining,
      lastNotice,
    };
  }

  return {
    stage: 'booting',
    activeLines: [15, 28],
    stepLabel: 'Initializing atm.cpp',
    observedBalance,
    attemptsRemaining,
    lastNotice,
  };
}
