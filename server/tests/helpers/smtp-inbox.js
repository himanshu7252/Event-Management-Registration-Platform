const { once } = require('node:events');
const { createServer } = require('node:net');

async function startSmtpInbox({ rejectedAddress } = {}) {
  const messages = [];
  const server = createServer((socket) => {
    let buffer = '';
    let recipient;
    let data;
    socket.setEncoding('utf8');
    socket.write('220 localhost EventFlow test SMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line === '.') {
            messages.push({ recipient, source: data.join('\r\n') });
            data = undefined;
            socket.write('250 Message accepted\r\n');
          } else {
            data.push(line.startsWith('..') ? line.slice(1) : line);
          }
        } else if (/^RCPT TO:/i.test(line)) {
          recipient = line.match(/<([^>]+)>/)?.[1];
          socket.write(recipient === rejectedAddress ? '550 Recipient rejected\r\n' : '250 Recipient accepted\r\n');
        } else if (line === 'DATA') {
          data = [];
          socket.write('354 End with a single dot\r\n');
        } else if (line === 'QUIT') {
          socket.end('221 Goodbye\r\n');
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    port: server.address().port,
    messages,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { startSmtpInbox };
