// npm run test:integration
//
// Builds the app, boots the production build on a free port with a temporary PGlite directory
// and development sign-in, runs the three Python HTTP suites against it, then shuts it down.
// It also boots the same build the way a real deployment runs (NODE_ENV=production) and checks
// that development sign-in and the local database are refused there.
//
// Nothing here touches Supabase, an AI provider, Twilio or Vapi: every such setting is blanked.
//
//   SKIP_BUILD=1 npm run test:integration    reuse the existing .next build
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

const suites = ['tests/phone-api.py', 'tests/status-flow.py', 'tests/community-flow.py'];
const blanked = ['DATABASE_URL', 'SUPABASE_SECRET_KEY', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'APP_URL',
  'AI_PROVIDER', 'AI_MODEL', 'AI_ENABLED', 'AI_MATCHING_ENABLED', 'AI_MATCHING_MODEL', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY',
  'VOICE_CALLS_ENABLED', 'VOICE_VERIFICATION_ENABLED', 'VOICE_MODE', 'VOICE_PUBLIC_URL', 'VOICE_TEST_NUMBERS', 'VOICE_TRUST_TEST_NUMBERS', 'PHONE_ENCRYPTION_KEY',
  'VAPI_API_KEY', 'VAPI_PUBLIC_KEY', 'VAPI_ASSISTANT_ID', 'VAPI_PHONE_NUMBER_ID', 'VAPI_WEBHOOK_SECRET', 'VAPI_SERVER_CREDENTIAL_ID',
  'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID', 'TWILIO_TRIAL_MODE', 'VERCEL'];

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(command + ' ' + args.join(' ') + ' exited with code ' + code)));
  });
}
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
}
async function boot(extraEnv) {
  const port = await freePort(), base = 'http://127.0.0.1:' + port;
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, ...Object.fromEntries(blanked.map(name => [name, ''])), ...extraEnv };
  delete env.VERCEL;
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port), '-H', '127.0.0.1'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout.on('data', chunk => { log += chunk; });
  server.stderr.on('data', chunk => { log += chunk; });
  let exited = false;
  server.on('exit', () => { exited = true; });
  const stop = () => new Promise(resolve => {
    if (exited) return resolve();
    const force = setTimeout(() => server.kill('SIGKILL'), 5000);
    server.on('exit', () => { clearTimeout(force); resolve(); });
    server.kill('SIGTERM');
  });
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (exited) throw new Error('The server stopped while starting:\n' + log);
    try { if ((await fetch(base + '/api/session', { signal: AbortSignal.timeout(5000) })).ok) return { base, stop, log: () => log }; } catch { /* not listening yet */ }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  await stop();
  throw new Error('The server did not answer within 90 seconds:\n' + log);
}
function check(condition, message) { if (!condition) throw new Error('Check failed: ' + message); }

const dataDir = await mkdtemp(path.join(tmpdir(), 'ayllo-integration-'));
let active;
try {
  if (!process.env.SKIP_BUILD) await run('npm', ['run', 'build']);

  // 1. The build as tests run it: not production, development sign-in on, an empty local database.
  active = await boot({ NODE_ENV: 'test', AYLLO_DEV_AUTH: 'true', AYLLO_DATA_DIR: path.join(dataDir, 'pglite') });
  console.log('\nAyllo test server: ' + active.base + ' (data in ' + dataDir + ')\n');
  const home = await fetch(active.base + '/');
  check(home.ok && (await home.text()).includes('<title>Ayllo'), 'the interface is served at /');
  const login = await fetch(active.base + '/login?next=/');
  check(login.ok && (await login.text()).includes('Email me a link'), 'the sign-in page is served at /login');
  for (const suite of suites) {
    console.log('--- ' + suite);
    await run(process.platform === 'win32' ? 'python' : 'python3', [suite, active.base]);
  }
  await active.stop(); active = undefined;

  // 2. The same build as a deployment runs it. Development sign-in and PGlite must both be refused.
  active = await boot({ NODE_ENV: 'production', AYLLO_DEV_AUTH: 'true', AYLLO_DATA_DIR: path.join(dataDir, 'pglite-production') });
  const headers = { 'x-dev-user-id': 'intruder', 'x-dev-user-email': 'intruder@dev.ayllo.test' };
  const session = await (await fetch(active.base + '/api/session', { headers })).json();
  check(session.user === null, 'production ignores development sign-in headers');
  const listings = await fetch(active.base + '/api/listings', { headers });
  check(listings.status === 503, 'production refuses the local PGlite database (got ' + listings.status + ')');
  const hook = await fetch(active.base + '/api/dev/expire-request', { method: 'POST', headers: { ...headers, Origin: active.base, 'Content-Type': 'application/json' }, body: '{"requestId":"x"}' });
  check(hook.status === 404, 'production hides the test hook (got ' + hook.status + ')');
  const dev = await fetch(active.base + '/api/auth/dev-sign-in', { method: 'POST', headers: { Origin: active.base, 'Content-Type': 'application/json' }, body: '{"id":"intruder"}' });
  check(dev.status === 404, 'production hides development sign-in (got ' + dev.status + ')');
  console.log('PASS: a production server refuses development sign-in, the test hook and the local database');
  await active.stop(); active = undefined;

  console.log('\nPASS: integration suites (' + suites.length + ' Python suites + production guard)');
} catch (error) {
  console.error('\nFAIL: ' + (error instanceof Error ? error.message : error));
  if (active) console.error('\nServer output:\n' + active.log());
  process.exitCode = 1;
} finally {
  if (active) await active.stop();
  await rm(dataDir, { recursive: true, force: true });
}
