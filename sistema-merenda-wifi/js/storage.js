// js/storage.js
//
// Camada de armazenamento local (IndexedDB). Responsável por:
//   - guardar qual é o papel deste dispositivo (recepção/cozinha);
//   - guardar registros de atendimento (POUCO/MÉDIO/MUITO + data);
//   - limpeza automática de registros com mais de 30 dias;
//   - consultas usadas pela tela de estatísticas.
//
// Nenhum dado de identificação do aluno é armazenado em nenhum momento.

const Storage = (() => {
  const DB_NAME = 'merenda-escolar-db';
  const DB_VERSION = 1;
  const STORE_CONFIG = 'config';       // chave/valor: papel do dispositivo etc.
  const STORE_RECORDS = 'records';     // { id, choice, timestamp, dateKey }
  const RETENTION_DAYS = 30;

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CONFIG)) {
          db.createObjectStore(STORE_CONFIG, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_RECORDS)) {
          const store = db.createObjectStore(STORE_RECORDS, { keyPath: 'id', autoIncrement: true });
          store.createIndex('dateKey', 'dateKey', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function dateKeyFromDate(date) {
    // formato AAAA-MM-DD, estável para ordenação e comparação
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function dateKeyToBR(dateKey) {
    const [y, m, d] = dateKey.split('-');
    return `${d}/${m}/${y}`;
  }

  function todayKey() {
    return dateKeyFromDate(new Date());
  }

  // ---------- Config (papel do dispositivo) ----------

  async function setDeviceRole(role) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, 'readwrite');
      tx.objectStore(STORE_CONFIG).put({ key: 'deviceRole', value: role });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getDeviceRole() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, 'readonly');
      const req = tx.objectStore(STORE_CONFIG).get('deviceRole');
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => reject(req.error);
    });
  }

  async function setConfigValue(key, value) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, 'readwrite');
      tx.objectStore(STORE_CONFIG).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getConfigValue(key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONFIG, 'readonly');
      const req = tx.objectStore(STORE_CONFIG).get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : null);
      req.onerror = () => reject(req.error);
    });
  }

  // ---------- Registros ----------

  // Só deve ser chamado quando a cozinha toca em PRONTO (nunca no toque inicial do aluno).
  async function addRecord(choice) {
    const db = await openDB();
    const now = new Date();
    const record = {
      choice,                       // 'POUCO' | 'MEDIO' | 'MUITO'
      timestamp: now.toISOString(),
      dateKey: dateKeyFromDate(now)
    };
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readwrite');
      const req = tx.objectStore(STORE_RECORDS).add(record);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllRecords() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readonly');
      const req = tx.objectStore(STORE_RECORDS).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getRecordsForDate(dateKey) {
    const all = await getAllRecords();
    return all.filter((r) => r.dateKey === dateKey);
  }

  // Remove registros com mais de RETENTION_DAYS dias. Roda automaticamente
  // (na inicialização e uma vez por dia) sem intervenção do usuário.
  async function cleanupOldRecords() {
    const db = await openDB();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);
    const cutoffKey = dateKeyFromDate(cutoff);

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readwrite');
      const store = tx.objectStore(STORE_RECORDS);
      const index = store.index('dateKey');
      const range = IDBKeyRange.upperBound(cutoffKey, true); // < cutoffKey (exclusivo)
      const req = index.openCursor(range);
      let removed = 0;
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          removed++;
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve(removed);
      tx.onerror = () => reject(tx.error);
    });
  }

  // ---------- Estatísticas ----------

  function summarize(records) {
    const summary = { POUCO: 0, MEDIO: 0, MUITO: 0, TOTAL: 0 };
    for (const r of records) {
      summary[r.choice] = (summary[r.choice] || 0) + 1;
      summary.TOTAL++;
    }
    return summary;
  }

  async function getTodaySummary() {
    const records = await getRecordsForDate(todayKey());
    return summarize(records);
  }

  // Retorna um resumo por dia (apenas dias com pelo menos 1 registro),
  // ordenado do mais antigo para o mais recente, dentro dos últimos 30 dias.
  async function getDailyHistory() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);
    const cutoffKey = dateKeyFromDate(cutoff);

    const all = await getAllRecords();
    const byDate = {};
    for (const r of all) {
      if (r.dateKey < cutoffKey) continue;
      if (!byDate[r.dateKey]) byDate[r.dateKey] = [];
      byDate[r.dateKey].push(r);
    }
    return Object.keys(byDate)
      .sort()
      .map((dateKey) => ({
        dateKey,
        dateBR: dateKeyToBR(dateKey),
        ...summarize(byDate[dateKey])
      }));
  }

  // Resumo geral (últimos 30 dias) + média diária (somente dias com registros).
  async function getOverallSummary() {
    const history = await getDailyHistory();
    const total = { POUCO: 0, MEDIO: 0, MUITO: 0, TOTAL: 0 };
    for (const day of history) {
      total.POUCO += day.POUCO;
      total.MEDIO += day.MEDIO;
      total.MUITO += day.MUITO;
      total.TOTAL += day.TOTAL;
    }
    const days = history.length || 1;
    const average = {
      POUCO: history.length ? Math.round((total.POUCO / days) * 10) / 10 : 0,
      MEDIO: history.length ? Math.round((total.MEDIO / days) * 10) / 10 : 0,
      MUITO: history.length ? Math.round((total.MUITO / days) * 10) / 10 : 0,
      TOTAL: history.length ? Math.round((total.TOTAL / days) * 10) / 10 : 0
    };
    return { total, average, daysWithRecords: history.length };
  }

  return {
    setDeviceRole,
    getDeviceRole,
    setConfigValue,
    getConfigValue,
    addRecord,
    getAllRecords,
    getRecordsForDate,
    cleanupOldRecords,
    getTodaySummary,
    getDailyHistory,
    getOverallSummary,
    todayKey,
    dateKeyToBR
  };
})();
