const Base = require('./BaseProvider');
const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);

// Daily ECB rates only: open = high = low = close, volume = 0
class FrankfurterProvider extends Base {
  constructor({ baseUrl = 'https://api.frankfurter.dev/v1' } = {}) { super({ baseUrl }); }

  async getHistory(symbol, timeframe, fromDate, toDate) {
    const [base, quote] = symbol.split('/');
    const byTime = new Map();
    // Long ranges are downsampled by the API, so request at most 90 days at a time
    for (let from = fromDate; from <= toDate; from += 90 * DAY) {
      const to = Math.min(from + 89 * DAY, toDate);
      const data = await this.fetchJson(`${this.options.baseUrl}/${iso(from)}..${iso(to)}?base=${base}&symbols=${quote}`);
      for (const [date, rates] of Object.entries(data.rates || {})) {
        const c = rates[quote], timestamp = Date.parse(date);
        byTime.set(timestamp, { timestamp, open: c, high: c, low: c, close: c, volume: 0 });
      }
    }
    return [...byTime.values()].sort((a, b) => a.timestamp - b.timestamp);
  }

  async getCurrentPrice(symbol) {
    const rows = await this.getHistory(symbol, '1d', Date.now() - 12 * DAY, Date.now());
    const [prev, last] = rows.slice(-2);
    const change = last.close - prev.close;
    return { price: last.close, change, changePercent: change / prev.close * 100 };
  }
}
module.exports = FrankfurterProvider;
