/**
 * @typedef {{timestamp:number, open:number, high:number, low:number, close:number, volume:number}} Candle
 */
class BaseProvider {
  constructor(options = {}) { this.options = options; }

  /** @returns {Promise<Candle[]>} sorted by timestamp (ms, UTC). timeframe: '1d' | '1h' */
  async getHistory(symbol, timeframe, fromDate, toDate) { throw new Error('getHistory not implemented'); }

  /** @returns {Promise<{price:number, change:number, changePercent:number}>} */
  async getCurrentPrice(symbol) { throw new Error('getCurrentPrice not implemented'); }

  async fetchJson(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    return res.json();
  }
}
module.exports = BaseProvider;
