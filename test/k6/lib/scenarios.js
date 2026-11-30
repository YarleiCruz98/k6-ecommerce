import { sleep } from 'k6';
import exec from 'k6/execution';
import { config, endpoints } from './config.js';
import { send, verify } from './api.js';

export function browse(target, row, token) {
  const paths = {
    products: `/products?category=${encodeURIComponent(row.category)}&limit=10`,
    search: `/search/products?q=${encodeURIComponent(row.term)}&category=${encodeURIComponent(row.category)}&limit=10`,
    orders: '/orders',
  };
  const name = endpoints[target];
  verify(name, send(name, 'GET', paths[target], { token }), 200, (body) =>
    Array.isArray(body?.items) && (target === 'orders' || body.items.length > 0));
}

export function customerJourney(row, { token, email, runId }) {
  const uniqueEmail = `k6-${runId}-${exec.scenario.iterationInTest}@example.test`;
  const payload = { name: 'Cliente K6', email: uniqueEmail, password: 'lab-only-123' };

  verify(endpoints.register, send(endpoints.register, 'POST', '/auth/register', { payload }),
    201, (body) => body?.user?.email === uniqueEmail);

  sleep(config.thinkTime);

  verify(endpoints.profile, send(endpoints.profile, 'GET', '/auth/me', { token }),
    200, (body) => body?.user?.email === email);

  browse('products', row);
  sleep(config.thinkTime);
  browse('search', row);
}
