const { createApp } = require('./app');

const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

function readClientOrigin(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('CLIENT_URL must be an HTTP or HTTPS origin.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
      || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('CLIENT_URL must be an HTTP or HTTPS origin without a path or credentials.');
  }
  return url.origin;
}

const clientOrigin = readClientOrigin(process.env.CLIENT_URL ?? 'http://localhost:5173');
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
const server = createApp({ clientOrigin }).listen(port, host, () => {
  console.log(`EventFlow API listening on http://${host}:${port}`);
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE'
    ? `Port ${port} is already in use. Set PORT in server/.env.`
    : `EventFlow API could not start (${error.code || error.name}).`);
  process.exitCode = 1;
});
