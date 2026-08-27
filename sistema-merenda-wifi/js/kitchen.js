// js/kitchen.js
//
// Lógica da tela da COZINHA. A escolha só é gravada nas estatísticas quando
// o funcionário toca em PRONTO — nunca antes disso.

const Kitchen = (() => {
  let transport = null;
  let currentChoice = null;

  const els = {};
  const LABELS = { POUCO: 'POUCO', MEDIO: 'MÉDIO', MUITO: 'MUITO' };
  const CLASSES = { POUCO: 'pouco', MEDIO: 'medio', MUITO: 'muito' };

  function cacheEls() {
    els.statusBar = document.getElementById('kitchen-status');
    els.statusText = document.getElementById('kitchen-status-text');
    els.word = document.getElementById('kitchen-word');
    els.btnPronto = document.getElementById('btn-pronto');
    els.btnOpenStats = document.getElementById('btn-open-stats');
  }

  function setStatus(kind, text) {
    els.statusBar.className = 'status-bar ' + kind;
    els.statusText.textContent = text;
  }

  function showAguardando() {
    currentChoice = null;
    els.word.textContent = 'AGUARDANDO';
    els.word.className = 'kitchen-word';
    els.btnPronto.classList.remove('show');
  }

  function showChoice(choice) {
    currentChoice = choice;
    els.word.textContent = LABELS[choice] || choice;
    els.word.className = 'kitchen-word active ' + (CLASSES[choice] || '');
    els.btnPronto.classList.add('show');
  }

  async function handleProntoTap() {
    if (!currentChoice) return;
    const choice = currentChoice;
    els.btnPronto.disabled = true;
    try {
      await Storage.addRecord(choice);       // 1. registra nas estatísticas
      showAguardando();                       // 2/3. volta para AGUARDANDO
      await transport.enviarPronto();         // 4. avisa a recepção
    } catch (err) {
      // mantém a tela como está para o funcionário tentar de novo
    } finally {
      els.btnPronto.disabled = false;
    }
  }

  function wireTransportEvents() {
    transport.addEventListener('conectado', () => setStatus('status-ok', 'RECEPÇÃO CONECTADA'));
    transport.addEventListener('desconectado', () => setStatus('status-bad', 'RECEPÇÃO DESCONECTADA'));
    transport.addEventListener('reconectando', () => setStatus('status-wait', 'TENTANDO RECONECTAR...'));
    transport.addEventListener('escolha-recebida', (ev) => showChoice(ev.detail.choice));
    transport.addEventListener('unsupported', (ev) => {
      setStatus('status-bad', 'WEBSOCKET NÃO SUPORTADO NESTE NAVEGADOR');
    });
  }

  async function init(activeTransport) {
    cacheEls();
    transport = activeTransport;
    wireTransportEvents();
    showAguardando();

    els.btnPronto.addEventListener('click', handleProntoTap);
    els.btnOpenStats.addEventListener('click', () => Statistics.open());

    if (!transport.isSupported()) {
      setStatus('status-bad', 'WEBSOCKET NÃO SUPORTADO NESTE NAVEGADOR');
      return;
    }

    try {
      setStatus('status-wait', 'PROCURANDO RECEPÇÃO...');
      await transport.conectar();
    } catch (err) {
      // evento 'error' cuida da mensagem
    }
  }

  return { init };
})();
