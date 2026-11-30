export const config = {
  baseUrl: (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  email: __ENV.LAB_EMAIL || 'admin@ecommerce.local',
  password: __ENV.LAB_PASSWORD || '123456',
  thinkTime: Number(__ENV.THINK_TIME || '1'),
  mode: __ENV.MODE || 'closed',
  target: __ENV.TARGET || 'products',
  rate: Number(__ENV.RATE || '75'),
};

export const endpoints = {
  products: 'GET /products',
  search: 'GET /search/products',
  orders: 'GET /orders',
  register: 'POST /auth/register',
  profile: 'GET /auth/me',
};

if (!['closed', 'open'].includes(config.mode)) {
  throw new Error('MODE deve ser closed ou open.');
}
if (!['products', 'search', 'orders'].includes(config.target)) {
  throw new Error('TARGET deve ser products, search ou orders.');
}
if (!Number.isFinite(config.thinkTime) || config.thinkTime < 0 ||
    !Number.isInteger(config.rate) || config.rate < 1) {
  throw new Error('THINK_TIME deve ser não negativo e RATE deve ser um inteiro positivo.');
}
