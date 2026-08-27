// js/reception.js
//
// Lógica da tela de RECEPÇÃO. Não conhece detalhes de transporte: recebe um
// "transport" (WifiTransport), mesma interface usada pelas outras camadas.
// pronto, e reage aos eventos dele.

const Reception = (() => {
  let transport = null;
  let waitingForPronto = false;
  let awaitingManualReconnect = false;

  const els = {};

  function cacheEls() {
    els.statusBar = document.getElementById('reception-status');
    els.statusText = document.getElementById('reception-status-text');
    els.buttons = Array.from(document.querySelectorAll('.choice-btn'));
    els.waitingNote = document.getElementById('reception-waiting-note');
    els.reconnectBanner = document.getElementById('reconnect-banner');
    els.btnReconnect = document.getElementById('btn-reconnect');
  }

  function setStatus(kind, text) {
    els.statusBar.className = 'status-bar ' + kind;
    els.statusText.textContent = text;
  }

  function setButtonsEnabled(enabled) {
    els.buttons.forEach((b) => { b.disabled = !enabled; });
  }

  function refreshButtonState() {
    const connected = transport && transport.state === 'conectado';
    const canChoose = connected && !waitingForPronto && !awaitingManualReconnect;
    setButtonsEnabled(canChoose);
  }

  async function handleChoiceTap(choice) {
    if (waitingForPronto || awaitingManualReconnect) return;
    try {
      await transport.enviarEscolha(choice);
      waitingForPronto = true;
      els.waitingNote.textContent = 'Escolha enviada. Aguardando a cozinha preparar...';
      refreshButtonState();
    } catch (err) {
      els.waitingNote.textContent = 'Não foi possível enviar. Verifique a conexão com a cozinha.';
    }
  }

  function onProntoRecebido() {
    waitingForPronto = false;
    els.waitingNote.textContent = '';
    refreshButtonState();
  }

  function onConectado() {
    awaitingManualReconnect = false;
    els.reconnectBanner.classList.remove('show');
    setStatus('status-ok', 'COZINHA CONECTADA');
    refreshButtonState();
  }

  function onDesconectado() {
    setStatus('status-bad', 'COZINHA DESCONECTADA');
    setButtonsEnabled(false);
  }

  function onReconectando() {
    setStatus('status-wait', 'TENTANDO RECONECTAR...');
    setButtonsEnabled(false);
  }

  // Quando a conexão volta depois de ter caído, por especificação NÃO
  // liberamos os botões automaticamente: o funcionário/monitor precisa
  // tocar em "Reconectar" antes de aceitar novas escolhas.
  function onConexaoRestabelecida() {
    awaitingManualReconnect = true;
    setStatus('status-wait', 'CONEXÃO RESTABELECIDA — TOQUE EM RECONECTAR');
    els.reconnectBanner.classList.add('show');
    setButtonsEnabled(false);
  }

  function wireTransportEvents() {
    let wasEverConnected = false;

    transport.addEventListener('conectado', () => {
      if (wasEverConnected) {
        onConexaoRestabelecida();
      } else {
        wasEverConnected = true;
        onConectado();
      }
    });
    transport.addEventListener('desconectado', onDesconectado);
    transport.addEventListener('reconectando', onReconectando);
    transport.addEventListener('pronto-recebido', onProntoRecebido);
    transport.addEventListener('unsupported', (ev) => {
      setStatus('status-bad', 'WEBSOCKET NÃO SUPORTADO NESTE NAVEGADOR');
      els.waitingNote.textContent = ev.detail.message;
    });
    transport.addEventListener('error', (ev) => {
      if (transport.state !== 'conectado') {
        setStatus('status-bad', 'COZINHA DESCONECTADA');
      }
    });
  }

  async function init(activeTransport) {
    cacheEls();
    transport = activeTransport;
    wireTransportEvents();

    els.buttons.forEach((btn) => {
      btn.addEventListener('click', () => handleChoiceTap(btn.dataset.choice));
    });

    els.btnReconnect.addEventListener('click', async () => {
      awaitingManualReconnect = false;
      els.reconnectBanner.classList.remove('show');
      setStatus('status-ok', 'COZINHA CONECTADA');
      refreshButtonState();
    });

    setButtonsEnabled(false);

    if (!transport.isSupported()) {
      setStatus('status-bad', 'WEBSOCKET NÃO SUPORTADO NESTE NAVEGADOR');
      els.waitingNote.textContent =
        'Este navegador não oferece suporte a WebSocket. Veja js/wifi-transport.js para detalhes.';
      return;
    }

    try {
      setStatus('status-wait', 'PROCURANDO COZINHA...');
      await transport.conectar();
    } catch (err) {
      // O evento 'error' já atualiza a tela; nada mais a fazer aqui.
    }
  }

  return { init };
})();
