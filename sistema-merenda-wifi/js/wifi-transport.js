// js/wifi-transport.js
//
// Camada de comunicação por Wi-Fi LOCAL (sem internet), isolada do resto da
// aplicação — mesma ideia do antigo bluetooth.js: reception.js e kitchen.js
// não sabem (nem precisam saber) que o transporte mudou.
//
// Como funciona: os dois dispositivos se conectam, pela rede Wi-Fi local da
// escola, a um pequeno servidor de retransmissão (server/relay-server.js)
// que também está nessa mesma rede — nenhum dos dois fala com a internet em
// nenhum momento. O servidor apenas repassa as mensagens entre a Recepção e
// a Cozinha; ele não guarda merenda nem estatística.
//
// Por que existe um servidor: uma página web não consegue "escutar"
// conexões chegando (não existe essa capacidade na plataforma web), então
// alguma coisa na rede precisa ficar esperando por conexões — esse
// servidor é essa peça mínima, e roda 100% offline dentro da rede local.

const WifiTransport = (() => {
  const RECONNECT_DELAY_MS = 2500;

  class WifiTransportImpl extends EventTarget {
    constructor({ address, roomCode, role }) {
      super();
      this.address = address;     // ex.: "192.168.0.42:8080"
      this.roomCode = roomCode;   // código curto que pareia os dois dispositivos
      this.role = role;           // 'reception' | 'kitchen'
      this.ws = null;
      this.state = 'desconectado';
      this._manuallyDisconnected = false;
      this._peerOnline = false;
    }

    isSupported() {
      return typeof WebSocket !== 'undefined';
    }

    _emit(name, detail) {
      this.dispatchEvent(new CustomEvent(name, { detail }));
    }

    async procurarDispositivo() {
      // Não há "procura" de fato: o endereço do servidor já foi digitado
      // pelo usuário na configuração. Mantido pela mesma interface.
      return { address: this.address };
    }

    async conectar() {
      if (!this.isSupported()) {
        this._emit('unsupported', { message: 'Este navegador não oferece suporte a WebSocket.' });
        throw new Error('websocket-unsupported');
      }
      this.state = 'conectando';
      this._emit('state-change', { state: this.state });

      return new Promise((resolve, reject) => {
        let settled = false;
        let ws;
        try {
          ws = new WebSocket(`ws://${this.address}`);
        } catch (err) {
          this._fail(err);
          reject(err);
          return;
        }
        this.ws = ws;

        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'join', code: this.roomCode, role: this.role }));
        };

        ws.onmessage = (ev) => {
          let msg;
          try { msg = JSON.parse(ev.data); } catch { return; }

          if (msg.type === 'joined') {
            this.state = 'conectado';
            this._manuallyDisconnected = false;
            this._emit('state-change', { state: this.state });
            if (!settled) { settled = true; resolve(); }
            return;
          }
          if (msg.type === 'peer-online') {
            this._peerOnline = true;
            this._emit('conectado', {});
            return;
          }
          if (msg.type === 'peer-offline') {
            this._peerOnline = false;
            this._emit('desconectado', {});
            return;
          }
          if (msg.type === 'escolha') {
            this._emit('escolha-recebida', { choice: msg.choice });
            return;
          }
          if (msg.type === 'pronto') {
            this._emit('pronto-recebido', { raw: msg });
            return;
          }
        };

        ws.onerror = (err) => {
          if (!settled) { settled = true; this._fail(err); reject(err); }
        };

        ws.onclose = () => {
          const wasConnected = this.state === 'conectado';
          this.state = 'desconectado';
          this._emit('state-change', { state: this.state });
          if (wasConnected) this._emit('desconectado', {});
          if (!this._manuallyDisconnected) this.reconectar();
        };
      });
    }

    _fail(err) {
      this.state = 'desconectado';
      this._emit('state-change', { state: this.state });
      this._emit('error', {
        message:
          `Não foi possível conectar ao servidor local em ${this.address}. ` +
          'Confira se o servidor (relay-server.js) está rodando e se este ' +
          'dispositivo está na mesma rede Wi-Fi.',
        raw: err
      });
    }

    desconectar() {
      this._manuallyDisconnected = true;
      if (this.ws) this.ws.close();
      this.state = 'desconectado';
      this._emit('state-change', { state: this.state });
    }

    async reconectar() {
      if (this._manuallyDisconnected) return;
      this.state = 'reconectando';
      this._emit('state-change', { state: this.state });
      this._emit('reconectando', {});
      await new Promise((r) => setTimeout(r, RECONNECT_DELAY_MS));
      if (this._manuallyDisconnected) return;
      try {
        await this.conectar();
      } catch (err) {
        if (!this._manuallyDisconnected) this.reconectar();
      }
    }

    async enviarEscolha(choice) {
      if (!this.ws || this.state !== 'conectado') throw new Error('not-connected');
      this.ws.send(JSON.stringify({ type: 'escolha', choice }));
    }

    async enviarPronto() {
      if (!this.ws || this.state !== 'conectado') throw new Error('not-connected');
      this.ws.send(JSON.stringify({ type: 'pronto' }));
    }
  }

  return { create: (opts) => new WifiTransportImpl(opts) };
})();
