import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import { check } from 'k6';
import { randomBytes } from 'k6/crypto';
import { config, endpoints } from './lib/config.js';
import { readJson, send } from './lib/api.js';
import { browse, customerJourney } from './lib/scenarios.js';

const data = new SharedArray('buscas do catálogo', () => JSON.parse(open('./data/searches.json')));
const closed = config.mode === 'closed';
const measured = closed
  ? [endpoints.products, endpoints.search, endpoints.register, endpoints.profile]
  : [endpoints[config.target]];

const thresholds = closed ? {} : { dropped_iterations: ['count==0'] };
for (const name of measured) {
  thresholds[`http_req_duration{name:${name}}`] = ['p(95)<=400'];
  thresholds[`http_req_failed{name:${name}}`] = ['rate<0.01'];
  thresholds[`checks{name:${name}}`] = ['rate>0.99'];
}

export const options = {
  scenarios: closed ? {
    closed_model: {
      executor: 'ramping-vus',
      exec: 'closedModel',
      startVUs: 0,
      stages: [
        { duration: '5s', target: 3 },
        { duration: '15s', target: 3 },
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  } : {
    open_model: {
      executor: 'ramping-arrival-rate',
      exec: 'openModel',
      startRate: 1,
      timeUnit: '1s',
      preAllocatedVUs: Math.max(10, config.rate * 3),
      stages: [
        { duration: '5s', target: config.rate },
        { duration: '20s', target: config.rate },
        { duration: '5s', target: 0 },
      ],
    },
  },
  thresholds,
};

export function setup() {
  const status = send('GET /status', 'GET', '/status');
  if (!check(status, { 'API disponível': (res) => res.status === 200 && readJson(res)?.status === 'ok' })) {
    throw new Error(`Suba a API e confira BASE_URL (${config.baseUrl}).`);
  }

  const login = send('POST /auth/login', 'POST', '/auth/login', {
    payload: { email: config.email, password: config.password },
  });
  const body = readJson(login);
  if (!check(login, { 'Login retorna JWT e usuário': (res) =>
    res.status === 200 && typeof body?.token === 'string' && body.token.length > 0 &&
    body?.user?.email === config.email.toLowerCase() })) {
    throw new Error('Confira LAB_EMAIL e LAB_PASSWORD.');
  }

  const suffix = Array.from(new Uint8Array(randomBytes(8)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { token: body.token, email: body.user.email, runId: `${Date.now()}-${suffix}` };
}

function rowForIteration() {
  return data[exec.scenario.iterationInTest % data.length];
}

export function closedModel(session) {
  customerJourney(rowForIteration(), session);
}

export function openModel(session) {
  browse(config.target, rowForIteration(), config.target === 'orders' ? session.token : undefined);
}
