// Название + тикер + валюта отображения + id провайдера (providers/index.js)
module.exports = [
  { name: 'Bitcoin', symbol: 'BTCUSDT', currency: 'USDT', provider: 'binance' },
  { name: 'Ethereum', symbol: 'ETHUSDT', currency: 'USDT', provider: 'binance' },
  { name: 'EUR/USD', symbol: 'EUR/USD', currency: 'USD', provider: 'frankfurter' },
  { name: 'USD/JPY', symbol: 'USD/JPY', currency: 'JPY', provider: 'frankfurter' },
  { name: 'GBP/USD', symbol: 'GBP/USD', currency: 'USD', provider: 'frankfurter' }
];
