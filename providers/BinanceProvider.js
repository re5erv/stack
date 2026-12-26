const Base = require('./BaseProvider');

class BinanceProvider extends Base {
  constructor({ baseUrl = 'https://data-api.binance.vision' } = {}) { super({ baseUrl }); }

  async getHistory(symbol, timeframe, fromDate, toDate) {
    const out = [];
    let start = fromDate;
    while (start <= toDate) {
      const q = new URLSearchParams({ symbol, interval: timeframe, startTime: start, endTime: toDate, limit: 1000 });
      const rows = await this.fetchJson(`${this.options.baseUrl}/api/v3/klines?${q}`);
      for (const r of rows) out.push({ timestamp: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] });
      if (rows.length < 1000) break;
      start = rows[rows.length - 1][0] + 1;
    }
    return out;
  }

  async getCurrentPrice(symbol) {
    const t = await this.fetchJson(`${this.options.baseUrl}/api/v3/ticker/24hr?symbol=${symbol}`);
    return { price: +t.lastPrice, change: +t.priceChange, changePercent: +t.priceChangePercent };
  }
}
module.exports = BinanceProvider;
