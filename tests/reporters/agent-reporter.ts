import type { Reporter, TestCase, TestResult, FullResult, TestError } from '@playwright/test/reporter';

/**
 * Concise Reporter for AI Agents
 * 
 * Goals:
 * 1. Suppress successful test logs to save tokens.
 * 2. Show detailed errors only on failure.
 * 3. Minimalist summary.
 */
class AgentReporter implements Reporter {
  private failures: { test: TestCase; result: TestResult }[] = [];
  private globalErrors: TestError[] = [];

  onError(error: TestError) {
    this.globalErrors.push(error);
  }

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === 'passed') {
      process.stdout.write('.');
    } else if (result.status === 'skipped') {
      process.stdout.write('-');
    } else {
      process.stdout.write('F');
      this.failures.push({ test, result });
    }
  }

  onEnd(result: FullResult) {
    process.stdout.write('\n'); // New line after dots

    let isConnectionError = false;
    const checkError = (err: TestError) => {
      const msg = err.message || '';
      if (msg.includes('ECONNREFUSED') || msg.includes('Connection refused') || msg.includes('webServer')) {
        isConnectionError = true;
      }
    };

    // Check global errors
    this.globalErrors.forEach(checkError);

    if (this.failures.length > 0) {
      console.log(`\n❌ E2E suite failed with ${this.failures.length} failure(s):`);

      this.failures.forEach(({ test, result }, index) => {
        console.log(`\n[FAILURE ${index + 1}] ${test.title} [${test.parent.title}]`);
        if (result.errors && result.errors.length > 0) {
          result.errors.forEach((err) => {
            console.log(err.message || 'No message');
            checkError(err);
            if (err.stack) {
              const lines = err.stack.split('\n').slice(0, 8);
              console.log(lines.join('\n'));
            }
          });
        }
      });
      console.log(`\n❌ Total failures: ${this.failures.length}`);
    } else if (result.status === 'passed') {
      console.log('\n✅ All E2E tests passed.');
    } else {
      console.log(`\n❌ E2E suite stopped with status: ${result.status.toUpperCase()}`);
      // Show global errors if any
      this.globalErrors.forEach(err => console.log(`Error: ${err.message || err}`));
    }

    if (isConnectionError) {
      console.log('\n💡 [TIP] Connection error detected. Is your dev server (npm run dev) running in background?');
      console.log('👉 Ensure localhost is accessible before running tests.');
    }
  }
}

export default AgentReporter;
