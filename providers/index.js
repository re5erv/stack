// Provider registry
module.exports = {
  binance: new (require('./BinanceProvider'))({ baseUrl: 'https://data-api.binance.vision' }),
  frankfurter: new (require('./FrankfurterProvider'))()
};
