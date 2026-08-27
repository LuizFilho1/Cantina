// js/app.js
// Ponto de entrada. Decide qual tela mostrar, guarda o papel do dispositivo
// e cria a camada de transporte por Wi-Fi local (sem internet), usando o
// endereço do servidor e o código de pareamento configurados pelo usuário.

(function () {
  let pendingRole = null;

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  }

  function roleLabel(role) {
    return role === 'reception' ? 'RECEPÇÃO' : 'COZINHA';
  }

  async function createTransport(role) {
    const address = await Storage.getConfigValue('serverAddress');
    const roomCode = await Storage.getConfigValue('roomCode');
    return WifiTransport.create({ address, roomCode, role });
  }

  async function enterRole(role) {
    const transport = await createTransport(role);
    if (role === 'reception') {
      showScreen('screen-reception');
      await Reception.init(transport);
    } else {
      showScreen('screen-kitchen');
      await Kitchen.init(transport);
    }
  }

  function wireRoleSelection() {
    document.getElementById('btn-role-reception').addEventListener('click', () => {
      pendingRole = 'reception';
      document.getElementById('confirm-role-name').textContent = roleLabel(pendingRole);
      showScreen('screen-confirm');
    });
    document.getElementById('btn-role-kitchen').addEventListener('click', () => {
      pendingRole = 'kitchen';
      document.getElementById('confirm-role-name').textContent = roleLabel(pendingRole);
      showScreen('screen-confirm');
    });
    document.getElementById('btn-confirm-back').addEventListener('click', () => {
      pendingRole = null;
      showScreen('screen-role');
    });
    document.getElementById('btn-confirm-ok').addEventListener('click', async () => {
      if (!pendingRole) return;
      const address = document.getElementById('input-server-address').value.trim();
      const roomCode = document.getElementById('input-room-code').value.trim();
      if (!address || !roomCode) {
        alert('Preencha o endereço do servidor e o código de pareamento antes de confirmar.');
        return;
      }
      await Storage.setConfigValue('serverAddress', address);
      await Storage.setConfigValue('roomCode', roomCode);
      await Storage.setDeviceRole(pendingRole);
      await enterRole(pendingRole);
    });
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      await navigator.serviceWorker.register('service-worker.js');
    } catch (err) {
      // Sem service worker o app ainda funciona nesta sessão, só perde o
      // cache para uso totalmente offline entre sessões.
    }
  }

  // Roda a limpeza de registros >30 dias na inicialização e depois a cada
  // hora, para o caso do dispositivo da cozinha ficar ligado por dias
  // seguidos sem reiniciar. A "virada de dia" em si não exige nenhuma ação:
  // as consultas de estatística já são sempre calculadas a partir da data
  // atual, então o dia novo começa em zero automaticamente.
  function scheduleMaintenance() {
    Storage.cleanupOldRecords();
    setInterval(() => Storage.cleanupOldRecords(), 60 * 60 * 1000);
  }

  async function boot() {
    wireRoleSelection();
    registerServiceWorker();
    scheduleMaintenance();

    const existingRole = await Storage.getDeviceRole();
    if (existingRole === 'reception' || existingRole === 'kitchen') {
      await enterRole(existingRole);
    } else {
      showScreen('screen-role');
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
