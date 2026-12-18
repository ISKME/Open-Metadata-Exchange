import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createGzip } from 'node:zlib';

const PORT = Number(process.env.E2E_PORT ?? 4100);
const BUILD_DIR = path.resolve(process.env.E2E_BUILD_DIR ?? 'build');
const API_URL = process.env.E2E_API_URL;
const RECORDINGS = process.env.E2E_RECORDING?.split(',').filter(Boolean) ?? [];
// Set to /imls to serve the build the way a node does: Dockerfile-fe moves it from /static/ to
// /imls/ and tells the app its base path. Paths outside it are not the app's on a node.
const NODE_BASE = process.env.E2E_NODE_BASE;
const PUBLIC_PATH = NODE_BASE ? `${NODE_BASE}/` : '/static/';

if (!existsSync(path.join(BUILD_DIR, 'index.html'))) {
  console.error(`No build in ${BUILD_DIR}: run npm run build:prod first.`);
  process.exit(1);
}

const CONTENT_TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function corsFor(file) {
  const relative = path.relative(BUILD_DIR, file);
  return relative === 'ome.js' || relative.startsWith(`assets${path.sep}`) ? { 'Access-Control-Allow-Origin': '*' } : {};
}

const COMPRESSED = new Set(['.css', '.html', '.js', '.json', '.svg']);

function acceptsGzip(request) {
  return /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
}

function sendFile(request, response, file) {
  const gzip = COMPRESSED.has(path.extname(file)) && acceptsGzip(request);
  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES[path.extname(file)] ?? 'application/octet-stream',
    ...corsFor(file),
    ...(gzip && { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }),
  });
  const content = createReadStream(file);
  (gzip ? content.pipe(createGzip()) : content).pipe(response);
}

function sendIndex(request, response) {
  const index = path.join(BUILD_DIR, 'index.html');
  if (!NODE_BASE) {
    sendFile(request, response, index);
    return;
  }
  const html = readFileSync(index, 'utf8')
    .replaceAll('/static/', PUBLIC_PATH)
    .replace('<div id="root">', `<div id="root" data-base-path="${NODE_BASE}">`);
  response.writeHead(200, { 'Content-Type': CONTENT_TYPES['.html'] });
  response.end(html);
}

function isAppPath(pathname) {
  return !NODE_BASE || pathname === NODE_BASE || pathname.startsWith(PUBLIC_PATH);
}

function buildFile(urlPath) {
  const file = path.join(BUILD_DIR, urlPath.slice(PUBLIC_PATH.length));
  const insideBuild = file.startsWith(BUILD_DIR + path.sep);
  return insideBuild && existsSync(file) && statSync(file).isFile() ? file : null;
}

const IMAGE_PATH = /\.(svg|png|jpe?g|gif|webp|ico)$/;

function recordedAnswers(file) {
  const { entries } = JSON.parse(readFileSync(file, 'utf8')).log;
  const failed = entries.filter(({ request, response }) => response.status >= 400 && !IMAGE_PATH.test(new URL(request.url).pathname));
  if (failed.length > 0) {
    console.error(`${file} has error answers: ${failed.map(({ request }) => request.url).join(', ')}`);
    process.exit(1);
  }
  return entries.map(({ request, response }) => {
    const { pathname, search } = new URL(request.url);
    return [`${request.method} ${pathname}${search}`, response];
  });
}

const answers = new Map(RECORDINGS.flatMap(recordedAnswers));

function answerFromRecording(request, response) {
  const recorded = answers.get(`${request.method} ${request.url}`);
  if (!recorded) {
    console.error(`No recorded answer for ${request.method} ${request.url}`);
    if (RECORDINGS.length > 0 && !IMAGE_PATH.test(new URL(request.url, 'http://localhost').pathname)) process.exit(1);
    response.writeHead(404);
    response.end();
    return;
  }
  const { text = '', encoding, mimeType = 'application/octet-stream' } = recorded.content;
  response.writeHead(recorded.status, { 'Content-Type': mimeType });
  response.end(Buffer.from(text, encoding === 'base64' ? 'base64' : 'utf8'));
}

function proxyToApi(request, response) {
  const target = new URL(request.url, API_URL);
  const upstream = http.request(
    target,
    { method: request.method, headers: { ...request.headers, host: target.host } },
    (apiResponse) => {
      response.writeHead(apiResponse.statusCode, apiResponse.headers);
      apiResponse.pipe(response);
    },
  );
  upstream.on('error', (error) => {
    console.error(`The node at ${API_URL} did not answer ${request.url}: ${error.message}`);
    response.writeHead(502);
    response.end();
  });
  request.pipe(upstream);
}

http
  .createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname.startsWith('/api/')) {
      if (API_URL) {
        proxyToApi(request, response);
        return;
      }
      answerFromRecording(request, response);
      return;
    }
    const file = pathname.startsWith(PUBLIC_PATH) ? buildFile(pathname) : null;
    if (file) {
      sendFile(request, response, file);
      return;
    }
    // Like nginx on a node, every other path of the app gets index.html, so the router picks the page.
    // A missing build file is a 404: anything under /static/, or under /imls/assets/ in node mode.
    const missingAsset = pathname.startsWith(NODE_BASE ? `${PUBLIC_PATH}assets/` : PUBLIC_PATH);
    if (!isAppPath(pathname) || missingAsset) {
      response.writeHead(404);
      response.end();
      return;
    }
    sendIndex(request, response);
  })
  .listen(PORT, () => console.log(`e2e server on http://localhost:${PORT}`));
