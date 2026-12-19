import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const backend = resolve(root, 'backend');
const frontend = resolve(root, 'frontend');
const envPath = resolve(backend, '.env');
const services = [];
const windows = process.platform === 'win32';
let stopping = false;

function run(command, args, options = {}) {
  return new Promise((done, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', ...options });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) done();
      else reject(new Error(code === null ? 'Command stopped by ' + signal : 'Command exited with code ' + code));
    });
  });
}

function npm(directory, args, env = process.env) {
  return run(process.execPath, [process.env.npm_execpath, ...args], { cwd: directory, env });
}

function portOpen(host, port) {
  return new Promise((done) => {
    const client = createConnection({ host, port, timeout: 1000 });
    const finish = (result) => {
      client.destroy();
      done(result);
    };
    client.once('connect', () => finish(true));
    client.once('timeout', () => finish(false));
    client.once('error', () => finish(false));
  });
}

function loopback(hostname) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

function localService(url, fallbackPort) {
  return { host: url.hostname === '[::1]' ? '::1' : url.hostname, port: Number(url.port || fallbackPort) };
}

async function prepareConfig() {
  if (!existsSync(envPath)) {
    const example = await readFile(resolve(backend, '.env.example'), 'utf8');
    const generated = example.replace(
      /^(JWT_SECRET|JWT_REFRESH_SECRET|SUPPLIER_LINK_SECRET)=.*$/gm,
      (_, name) => name + '=' + randomBytes(32).toString('hex'),
    );
    await writeFile(envPath, generated, { flag: 'wx', mode: 0o600 }).catch((error) => {
      if (error.code !== 'EEXIST') throw error;
    });
  }

  const saved = parseEnv(await readFile(envPath, 'utf8'));
  const env = { NODE_ENV: 'development', REDIS_URL: 'redis://127.0.0.1:6379/0', ...saved, ...process.env };
  if (env.NODE_ENV !== 'development') {
    throw new Error('The local launcher requires NODE_ENV=development.');
  }
  for (const name of ['DATABASE_URL', 'REDIS_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'SUPPLIER_LINK_SECRET']) {
    if (!env[name]) throw new Error('Set ' + name + ' in backend/.env.');
  }
  return env;
}

async function startDependencies(database, redis) {
  const entries = [
    ['postgres', database, 5432, database.pathname === '/procurement_dev'],
    ['redis', redis, 6379, true],
  ];
  const ready = await Promise.all(entries.map(async ([, url, fallback]) => {
    const server = localService(url, fallback);
    return portOpen(server.host, server.port);
  }));
  const compose = [];
  for (let i = 0; i < entries.length; i++) {
    if (ready[i]) continue;
    const [name, url, defaultPort, defaultDatabase] = entries[i];
    if (!loopback(url.hostname) || Number(url.port || defaultPort) !== defaultPort || !defaultDatabase) {
      throw new Error(name + ' is unreachable. Start your configured service and retry.');
    }
    compose.push(name);
  }
  if (!compose.length) return;

  console.log('Starting ' + compose.join(' and ') + ' with Docker Compose…');
  try {
    await run('docker', ['compose', 'up', '-d', '--wait', ...compose], { cwd: backend });
  } catch {
    throw new Error('Could not start local services. Start Docker Desktop or configure a running PostgreSQL and Redis in backend/.env.');
  }
}

function start(label, executable, args, cwd, env) {
  const child = spawn(executable, args, {
    cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  // Keep both streams flowing when the launcher runs under Playwright on Windows.
  child.stdout.pipe(process.stdout, { end: false });
  child.stderr.pipe(process.stderr, { end: false });
  services.push(child);
  child.on('error', error => {
    console.error(label + ': ' + error.message);
    stop(1);
  });
  child.on('exit', code => {
    if (stopping) return;
    console.error(label + ' stopped.');
    stop(code || 1);
  });
}

async function seedEmptyDatabase(env) {
  const backendRequire = createRequire(resolve(backend, 'package.json'));
  const { Client } = backendRequire('pg');
  const database = new Client({ connectionString: env.DATABASE_URL });
  await database.connect();
  try {
    const { rows } = await database.query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
    if (!rows[0].has_users) await npm(backend, ['run', 'seed'], env);
  } finally {
    await database.end();
  }
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of services) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) continue;
    if (windows) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  }
}

async function waitForHealth(origin) {
  const deadline = Date.now() + 90000;
  while (!stopping && Date.now() < deadline) {
    const response = await fetch(origin + '/api/health', { signal: AbortSignal.timeout(750) }).catch(() => null);
    if (response?.ok) return;
    await delay(750);
  }
  if (!stopping) throw new Error('No health response from ' + origin + '/api/health after 90 seconds. Check the service logs above.');
}

async function main() {
  const env = await prepareConfig();
  const database = new URL(env.DATABASE_URL);
  const redis = new URL(env.REDIS_URL);
  const port = Number(env.PORT || '3000');
  const webPort = Number(env.PROCUREX_WEB_PORT || '5173');
  for (const [kind, number] of [['API', port], ['web', webPort]]) {
    if (!Number.isInteger(number) || number < 1 || number > 65535) {
      throw new Error('Choose a valid ' + kind + ' port.');
    }
    if (await portOpen('127.0.0.1', number)) {
      throw new Error('Port ' + number + ' is already in use. Choose a different PORT or PROCUREX_WEB_PORT in backend/.env.');
    }
  }
  if (port === webPort) throw new Error('The API and web ports must be different.');

  for (const [folder, packagePath] of [[backend, 'ts-node/register'], [frontend, 'vite/bin/vite.js']]) {
    if (!existsSync(resolve(folder, 'node_modules', packagePath))) {
      console.log('Installing ' + (folder === backend ? 'API' : 'web') + ' dependencies…');
      await npm(folder, ['ci']);
    }
  }

  await startDependencies(database, redis);
  const localDemo = loopback(database.hostname) && database.pathname === '/procurement_dev';
  if (localDemo) {
    await npm(backend, ['run', 'migrate'], env);
    if (env.PROCUREX_SEED_DEMO !== '0') await seedEmptyDatabase(env);
  }

  const webOrigin = 'http://127.0.0.1:' + webPort;
  const apiOrigin = 'http://127.0.0.1:' + port;
  const apiEnv = { ...env, PORT: String(port), HOST: '127.0.0.1', FRONTEND_URL: webOrigin };
  const webEnv = { ...process.env, PROCUREX_API_TARGET: apiOrigin };
  start('API', process.execPath, [
    'node_modules/nodemon/bin/nodemon.js', '--watch', 'src', '--ext', 'ts,json', '--exitcrash',
    '--exec', 'node -r ts-node/register/transpile-only -r tsconfig-paths/register', 'src/server.ts',
  ], backend, apiEnv);
  await waitForHealth(apiOrigin);
  if (stopping) return;
  start('Web', process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], frontend, webEnv);
  await waitForHealth(webOrigin);
  if (stopping) return;
  console.log('ProcureX web: ' + webOrigin);
  console.log('ProcureX API health: ' + apiOrigin + '/api/health');
}

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
main().catch((error) => {
  console.error('ProcureX: ' + error.message);
  stop(1);
});
