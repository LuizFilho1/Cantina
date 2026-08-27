// js/statistics.js
//
// Tela de estatísticas, acessível pela cozinha, sem senha/PIN.
// Gráficos desenhados diretamente em <canvas>, sem bibliotecas externas
// (mantém o app 100% offline e leve).

const Statistics = (() => {
  const COLORS = { POUCO: '#4F9E74', MEDIO: '#E8A93B', MUITO: '#D6553B' };
  let history = [];

  function rowsHTML(summary, showTotal = true) {
    const rows = [
      ['pouco', 'POUCO', summary.POUCO],
      ['medio', 'MÉDIO', summary.MEDIO],
      ['muito', 'MUITO', summary.MUITO]
    ].map(([cls, label, value]) => `
      <div class="stat-row">
        <span class="tag"><span class="sw ${cls}"></span>${label}</span>
        <span>${value}</span>
      </div>`).join('');
    const total = showTotal
      ? `<div class="stat-row total"><span>TOTAL</span><span>${summary.TOTAL}</span></div>`
      : '';
    return rows + total;
  }

  async function renderToday() {
    const today = await Storage.getTodaySummary();
    document.getElementById('stats-today-rows').innerHTML = rowsHTML(today);
    drawBarChart(today);
  }

  async function renderHistoryAndTotals() {
    history = await Storage.getDailyHistory();
    drawLineChart(history);

    const overall = await Storage.getOverallSummary();
    document.getElementById('stats-total-rows').innerHTML = overall.daysWithRecords
      ? rowsHTML(overall.total)
      : '<div class="empty-note">Ainda não há registros nos últimos 30 dias.</div>';

    document.getElementById('stats-avg-rows').innerHTML = overall.daysWithRecords
      ? rowsHTML(overall.average)
      : '<div class="empty-note">Ainda não há dias com registros para calcular a média.</div>';

    document.getElementById('day-detail').classList.remove('show');
  }

  function setupCanvas(canvas) {
    const ratio = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth || canvas.parentElement.clientWidth || 320;
    const cssHeight = Math.round(cssWidth * (260 / 600));
    canvas.style.height = cssHeight + 'px';
    canvas.width = cssWidth * ratio;
    canvas.height = cssHeight * ratio;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { ctx, w: cssWidth, h: cssHeight };
  }

  function drawBarChart(summary) {
    const canvas = document.getElementById('chart-bar');
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const values = [
      ['POUCO', summary.POUCO],
      ['MÉDIO', summary.MEDIO],
      ['MUITO', summary.MUITO]
    ];
    const max = Math.max(1, ...values.map((v) => v[1]));
    const padding = 28;
    const chartH = h - padding - 30;
    const barW = (w - padding * 2) / values.length * 0.5;
    const gap = (w - padding * 2) / values.length;

    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';

    values.forEach(([label, value], i) => {
      const x = padding + gap * i + gap / 2;
      const barH = (value / max) * chartH;
      const color = COLORS[label === 'MÉDIO' ? 'MEDIO' : label];
      ctx.fillStyle = color;
      const y = padding + (chartH - barH);
      roundRectTop(ctx, x - barW / 2, y, barW, barH, 8);
      ctx.fillStyle = '#17241F';
      ctx.fillText(String(value), x, y - 8 < 12 ? 12 : y - 8);
      ctx.fillStyle = '#4B5B54';
      ctx.fillText(label, x, h - 8);
    });
  }

  function roundRectTop(ctx, x, y, w, h, r) {
    if (h <= 0) return;
    r = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
  }

  function drawLineChart(days) {
    const canvas = document.getElementById('chart-line');
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    if (!days.length) {
      ctx.fillStyle = '#4B5B54';
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Ainda não há dias com registros.', w / 2, h / 2);
      canvas._points = [];
      return;
    }

    const padding = 30;
    const chartW = w - padding * 2;
    const chartH = h - padding * 2 - 10;
    const max = Math.max(1, ...days.map((d) => d.TOTAL));
    const stepX = days.length > 1 ? chartW / (days.length - 1) : 0;

    const points = days.map((d, i) => ({
      x: padding + stepX * i,
      y: padding + (chartH - (d.TOTAL / max) * chartH),
      day: d
    }));

    // linha
    ctx.strokeStyle = '#1F6F5C';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // área
    ctx.lineTo(points[points.length - 1].x, padding + chartH);
    ctx.lineTo(points[0].x, padding + chartH);
    ctx.closePath();
    ctx.fillStyle = 'rgba(31,111,92,0.10)';
    ctx.fill();

    // pontos + rótulos (só primeiro/último e a cada N para não poluir)
    const labelEvery = Math.ceil(days.length / 6);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#4B5B54';
    ctx.textAlign = 'center';
    points.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#1F6F5C';
      ctx.fill();
      if (i % labelEvery === 0 || i === points.length - 1) {
        ctx.fillStyle = '#4B5B54';
        const shortLabel = p.day.dateBR.slice(0, 5); // dd/mm
        ctx.fillText(shortLabel, p.x, h - 6);
      }
    });

    canvas._points = points;
  }

  function showDayDetail(day) {
    const box = document.getElementById('day-detail');
    box.innerHTML = `
      <strong>${day.dateBR}</strong>
      POUCO: ${day.POUCO} &nbsp; MÉDIO: ${day.MEDIO} &nbsp; MUITO: ${day.MUITO}<br>
      TOTAL: ${day.TOTAL}
    `;
    box.classList.add('show');
  }

  function wireLineChartTap() {
    const canvas = document.getElementById('chart-line');
    canvas.addEventListener('click', (ev) => {
      const points = canvas._points;
      if (!points || !points.length) return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      let nearest = points[0];
      let best = Infinity;
      for (const p of points) {
        const dist = Math.abs(p.x - x);
        if (dist < best) { best = dist; nearest = p; }
      }
      showDayDetail(nearest.day);
    });
  }

  let wired = false;

  async function open() {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById('screen-stats').classList.add('active');
    if (!wired) {
      wired = true;
      wireLineChartTap();
      document.getElementById('btn-close-stats').addEventListener('click', close);
      window.addEventListener('resize', () => {
        if (document.getElementById('screen-stats').classList.contains('active')) {
          renderToday();
          renderHistoryAndTotals();
        }
      });
    }
    await renderToday();
    await renderHistoryAndTotals();
  }

  function close() {
    document.getElementById('screen-stats').classList.remove('active');
    document.getElementById('screen-kitchen').classList.add('active');
  }

  return { open, close };
})();
