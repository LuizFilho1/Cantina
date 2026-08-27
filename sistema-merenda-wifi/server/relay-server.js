// server/relay-server.js
//
// Servidor de retransmissão LOCAL. Roda em UM computador/dispositivo dentro
// da MESMA rede Wi-Fi da escola (sem acesso à internet, sem nuvem). Ele só
// repassa mensagens entre o dispositivo da Recepção e o da Cozinha — não
// guarda merenda, não guarda estatística, não guarda nada em disco.
//
// Por quê isso é necessário: uma página web (o navegador do celular/tablet)
// não consegue "escutar" conexões de rede chegando (não existe essa API na
// plataforma web) — só consegue se conectar a algo que já está escutando.
// Então, sem Bluetooth, alguma coisa na rede local precisa ficar "no ar"
// esperando conexão dos dois dispositivos. Este servidor é essa peça: é
// minúsculo, roda sem internet, e pode ser executado em qualquer
// computador/mini-PC/Raspberry Pi que fique ligado na mesma rede da escola
// (ou até em um dos próprios tablets, se ele tiver Termux + Node.js).
//
// Uso:
//   1) Instale o Node.js (uma única vez, com internet disponível nesse passo).
//   2) npm install
//   3) node relay-server.js
//   4) Anote o endereço IP local mostrado no terminal (ex.: 192.168.0.42:8080)
//      e digite esse endereço na tela inicial dos dois dispositivos.
//
// A partir daí, tudo roda 100% dentro da rede local, sem internet.

const http = require('http');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Servidor de retransmissão do Sistema de Merenda Escolar está no ar.\n');
});

const wss = new WebSocketServer({ server });

// Cada "sala" (pareamento) é identificada por um código simples digitado
// nos dois dispositivos. Dentro de uma sala só pode haver uma Recepção e
// uma Cozinha.
const rooms = new Map(); // codigo -> { reception: ws|null, kitchen: ws|null }

function getRoom(code) {
  if (!rooms.has(code)) rooms.set(code, { reception: null, kitchen: null });
  return rooms.get(code);
}

function otherRole(role) {
  return role === 'reception' ? 'kitchen' : 'reception';
}

wss.on('connection', (ws) => {
  let joined = null; // { code, role }

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'join') {
      const { code, role } = msg;
      if (role !== 'reception' && role !== 'kitchen') return;
      const room = getRoom(code);
      room[role] = ws;
      joined = { code, role };
      ws.send(JSON.stringify({ type: 'joined' }));

      const peer = room[otherRole(role)];
      if (peer && peer.readyState === peer.OPEN) {
        peer.send(JSON.stringify({ type: 'peer-online' }));
        ws.send(JSON.stringify({ type: 'peer-online' }));
      }
      return;
    }

    // Qualquer outra mensagem (escolha / pronto) é apenas repassada para o
    // outro lado da mesma sala. O servidor não interpreta o conteúdo.
    if (joined) {
      const room = getRoom(joined.code);
      const peer = room[otherRole(joined.role)];
      if (peer && peer.readyState === peer.OPEN) {
        peer.send(raw.toString());
      }
    }
  });

  ws.on('close', () => {
    if (!joined) return;
    const room = getRoom(joined.code);
    if (room[joined.role] === ws) room[joined.role] = null;
    const peer = room[otherRole(joined.role)];
    if (peer && peer.readyState === peer.OPEN) {
      peer.send(JSON.stringify({ type: 'peer-offline' }));
    }
  });
});

server.listen(PORT, () => {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) addresses.push(net.address);
    }
  }
  console.log('Servidor de retransmissão rodando.');
  console.log('Digite um destes endereços nos dois dispositivos (na mesma rede Wi-Fi):');
  addresses.forEach((a) => console.log(`  ${a}:${PORT}`));
  if (!addresses.length) {
    console.log(`  (não foi possível detectar o IP local automaticamente — use 'ipconfig'/'ifconfig' e a porta ${PORT})`);
  }
});
