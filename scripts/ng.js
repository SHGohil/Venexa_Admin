#!/usr/bin/env node
/**
 * Runs the Angular CLI with a larger Node heap.
 *
 * The production build otherwise fails with
 *   "Optimization error: DataCloneError: Data cannot be cloned, out of memory"
 * because the bundle is large enough that the default heap cannot optimize it.
 *
 * This has to be NODE_OPTIONS rather than `node --max-old-space-size=... ng`:
 * the CLI spawns esbuild optimizer workers as separate processes, and only the
 * environment variable reaches them.
 *
 * Cross-platform, and avoids adding cross-env as a dependency.
 */
const { spawn } = require('child_process');
const path = require('path');

const HEAP_MB = process.env.NG_HEAP_MB || '8192';
const existing = process.env.NODE_OPTIONS ? process.env.NODE_OPTIONS + ' ' : '';

const cli = path.join(__dirname, '..', 'node_modules', '@angular', 'cli', 'bin', 'ng.js');

// A build writes src/assets/build.json: the release number from package.json and the git commit, shown in the Help menu so a
// fault can be matched to the build that has it (review GL-13). Outside a git checkout the commit is left out.
if (process.argv[2] === 'build') {
  const fs = require('fs');
  const root = path.join(__dirname, '..');
  let commit = null;
  try {
    commit = require('child_process').execSync('git rev-parse --short=7 HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || null;
  } catch { /* not a git checkout */ }
  const version = require(path.join(root, 'package.json')).version;
  fs.writeFileSync(path.join(root, 'src', 'assets', 'build.json'), JSON.stringify({ version, commit, builtAt: new Date().toISOString() }) + '\n');
}

const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: `${existing}--max-old-space-size=${HEAP_MB}` }
});

child.on('exit', code => process.exit(code ?? 1));
child.on('error', err => {
  console.error('Failed to start the Angular CLI:', err.message);
  process.exit(1);
});
