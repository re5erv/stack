/**
 * Как подключить свой REST API:
 *  1. Скопируйте файл в providers/MyProvider.js и замените URL и парсинг.
 *  2. Добавьте в providers/index.js:  my: new (require('./MyProvider'))()
 *  3. Добавьте актив в config/assets.js с provider: 'my'.
 */
const Base = require('./BaseProvider');

class CustomProvider extends Base {
  constructor({ baseUrl = 'https://api.example.com' } = {}) { super({ baseUrl }); }

  /**
   * @param {string} symbol тикер из config/assets.js
   * @param {'1d'|'1h'} timeframe
   * @param {number} fromDate ms
   * @param {number} toDate ms
   */
  async getHistory(symbol, timeframe, fromDate, toDate) {
    const out = [];
    let page = 1; // Пагинация по номеру страницы; замените на cursor/offset при необходимости
    while (page <= 100) { // защита от бесконечного цикла
      const q = new URLSearchParams({ symbol, interval: timeframe, from: fromDate, to: toDate, page });
      const json = await this.fetchJson(`${this.options.baseUrl}/history?${q}`);
      for (const r of json.data) {
        const close = Number(r.close);
        out.push({
          timestamp: Date.parse(r.date), // если API отдаёт секунды: r.time * 1000
          open: Number(r.open ?? close), high: Number(r.high ?? close),
          low: Number(r.low ?? close), close, volume: Number(r.volume ?? 0)
        });
      }
      if (!json.hasMore) break;
      page++;
    }
    return out.sort((a, b) => a.timestamp - b.timestamp);
  }

  async getCurrentPrice(symbol) {
    const j = await this.fetchJson(`${this.options.baseUrl}/quote?symbol=${encodeURIComponent(symbol)}`);
    return { price: Number(j.price), change: Number(j.change), changePercent: Number(j.changePercent) };
  }
}
module.exports = CustomProvider;
