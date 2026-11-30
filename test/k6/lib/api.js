import http from 'k6/http';
import { check } from 'k6';
import { Counter, Rate } from 'k6/metrics';
import { config } from './config.js';

const aboveSlo = new Rate('above_400ms');
const unavailable = new Counter('responses_503');

export function send(name, method, path, { payload, token } = {}) {
  const headers = {};
  if (payload) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  return http.request(method, config.baseUrl + path, payload ? JSON.stringify(payload) : null, {
    headers, tags: { name }, timeout: '10s',
  });
}

export function readJson(response) {
  try {
    return response.json();
  } catch (_) {
    return null;
  }
}

export function verify(name, response, status, validBody) {
  const tags = { name };
  aboveSlo.add(response.timings.duration > 400, tags);
  unavailable.add(response.status === 503 ? 1 : 0, tags);

  return check(response, {
    [`${name} retorna ${status}`]: (res) => res.status === status,
    [`${name} retorna o conteúdo esperado`]: (res) => res.status === status && validBody(readJson(res)),
  }, tags);
}
