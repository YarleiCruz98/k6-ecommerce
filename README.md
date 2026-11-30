# Testes de performance do eCommerce com K6

Trabalho de conclusão de disciplina. O projeto usa a [API didática de eCommerce](https://github.com/tiagotaq/ecommerce_performance_lab_api) em execução local. O cenário fechado exercita cadastro, perfil autenticado e catálogo. O cenário aberto mede uma rota por execução para atribuir a latência e os erros ao endpoint correto.

## Como executar

Requisitos: Git, Node.js 18 ou superior com npm e [Grafana k6](https://grafana.com/docs/k6/latest/set-up/install-k6/). Validação realizada com k6 1.4.0.

No primeiro terminal, instale e inicie a API na revisão usada para o trabalho. Os comandos funcionam no Bash e no PowerShell.

```sh
git clone https://github.com/tiagotaq/ecommerce_performance_lab_api.git
cd ecommerce_performance_lab_api
git checkout 2aa7a155eaf4d2de665940fcfa5a9d8cfc5e3119
npm ci
npm start
```

Aguarde o serviço em `http://localhost:3000`. A API cria os dados iniciais em memória. Use uma instância exclusiva para o teste e execute os comandos em sequência, pois o simulador conta as requisições da instância inteira na última janela de um segundo.

No segundo terminal, na pasta que contém este README, execute:

```sh
# Modelo fechado: jornada com até três usuários simultâneos
k6 run --quiet test/k6/main.js

# Modelo aberto: uma rota por execução, com patamar de 75 iterações/s
k6 run --quiet -e MODE=open -e TARGET=products test/k6/main.js
k6 run --quiet -e MODE=open -e TARGET=search test/k6/main.js
k6 run --quiet -e MODE=open -e TARGET=orders test/k6/main.js
```

O k6 retorna código **99** quando algum threshold é violado. A tabela de thresholds mostra a métrica e a rota que falharam. Execute os três comandos abertos mesmo que um deles retorne 99. Use `dropped_iterations` para verificar se o gerador sustentou a carga programada.

### Variáveis de ambiente

Passe valores com `-e NOME=valor`. Por exemplo, se a API estiver rodando na porta 3001 e você quiser 20 iterações/s: `k6 run -e BASE_URL=http://localhost:3001 -e MODE=open -e TARGET=products -e RATE=20 test/k6/main.js`.

| Variável | Padrão | Uso |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | Endereço da instância de teste |
| `LAB_EMAIL` | `admin@ecommerce.local` | Conta existente para login no setup |
| `LAB_PASSWORD` | `123456` | Senha da conta de demonstração |
| `MODE` | `closed` | `closed` ou `open` |
| `TARGET` | `products` | Rota do modelo aberto: `products`, `search` ou `orders` |
| `RATE` | `75` | Meta de iterações por segundo no patamar aberto |
| `THINK_TIME` | `1` | Pausa, em segundos, em dois pontos da jornada fechada |

### Onde cada conceito foi aplicado

| Conceito | Arquivo e implementação |
|---|---|
| Ramp-up, patamar e ramp-down | [main.js](test/k6/main.js), `options.scenarios`. Fechado: 5 s de 0 a 3 VUs, 15 s com 3 VUs e 5 s de volta a zero. Aberto: 5 s de 1 até `RATE`, 20 s no patamar e 5 s até zero. |
| Think time | [lib/scenarios.js](test/k6/lib/scenarios.js), `customerJourney`. Executa `sleep(THINK_TIME)` após o cadastro e antes da busca. O agendador do modo aberto controla o ritmo. |
| Checks | [lib/api.js](test/k6/lib/api.js), `verify`, valida status e conteúdo. Confere o e-mail do cadastro e do perfil e os itens retornados nas consultas. [main.js](test/k6/main.js) também valida disponibilidade e login no setup. |
| Thresholds | [main.js](test/k6/main.js), `thresholds`. Por endpoint medido, exige p95 ≤ 400 ms, falhas HTTP abaixo de 1% e checks acima de 99%. No aberto, exige zero iterações descartadas. Os limites de falha e checks são critérios adicionais adotados no projeto. |
| Dados únicos | [main.js](test/k6/main.js), `setup`, gera um identificador com timestamp e sufixo aleatório por execução. [lib/scenarios.js](test/k6/lib/scenarios.js), `customerJourney`, combina esse ID com `exec.scenario.iterationInTest` para criar um e-mail diferente por iteração, inclusive entre VUs. |
| Reuso de dados de outra request | [main.js](test/k6/main.js) extrai o JWT de `POST /auth/login`. [lib/api.js](test/k6/lib/api.js) o envia como `Authorization: Bearer` em `GET /auth/me` (fechado) e `GET /orders` (aberto). O perfil consulta a conta autenticada no setup. |
| Variáveis de ambiente | [lib/config.js](test/k6/lib/config.js) lê e valida `__ENV`. A tabela acima descreve os parâmetros disponíveis. |
| SharedArray / Data Driven Test | [main.js](test/k6/main.js) carrega [data/searches.json](test/k6/data/searches.json) no contexto de inicialização com `new SharedArray` e `open`. `rowForIteration` alterna termo e categoria pelo índice da iteração. |
| Função setup | [main.js](test/k6/main.js), `setup`, roda uma vez, verifica `GET /status`, autentica a conta de demonstração e passa JWT, e-mail e ID da execução para os cenários. Falhas de preparação interrompem o teste. |
| Métricas customizadas | [lib/api.js](test/k6/lib/api.js) registra `above_400ms` (Rate, fração das respostas acima de 400 ms) e `responses_503` (Counter, quantidade de HTTP 503). Ambas recebem a tag `name` com a rota. |
| Modelo fechado | [main.js](test/k6/main.js), `closed_model`, usa `ramping-vus`. Cada VU começa outra jornada ao concluir a anterior. A latência e as pausas afetam o throughput. |
| Modelo aberto | [main.js](test/k6/main.js), `open_model`, usa `ramping-arrival-rate`. O k6 agenda iterações independentemente do tempo de resposta, enquanto houver VUs disponíveis. Cada iteração faz uma requisição à rota escolhida. |
| Modularização | [main.js](test/k6/main.js) orquestra a execução. [lib/config.js](test/k6/lib/config.js) concentra a configuração, [lib/api.js](test/k6/lib/api.js) cuida de HTTP, checks e métricas e [lib/scenarios.js](test/k6/lib/scenarios.js) define os fluxos. A massa fica em `data/`. |

## Resultados do bônus

O SLO de 400 ms foi aplicado ao percentil 95 (`p95`) de cada rota. A métrica `above_400ms` complementa o p95 ao mostrar a parcela de respostas individuais que excedeu o limite.

Execução local em 30/11/2026 com Node.js 24.22.3 e k6 1.4.0. O cenário fechado completou **29 jornadas** e passou em todos os thresholds. Os cenários abertos usaram patamar de **75 iterações/s**, com uma requisição por iteração.

| Endpoint | p95 | Acima de 400 ms | Falhas HTTP | HTTP 503 | Evidência |
|---|---:|---:|---:|---:|---|
| `GET /products` | 801,36 ms | 86,94% | 0% | 0 | [products.txt](evidencias/products.txt) |
| `GET /search/products` | 2 s | 86,94% | 0% | 0 | [search.txt](evidencias/search.txt) |
| `GET /orders` | 51,71 ms | 0% | 29,83% | 560 | [orders.txt](evidencias/orders.txt) |

As duas rotas de catálogo excederam o SLO de latência. A listagem de pedidos respeitou o limite de latência e excedeu o limite de erros, com 560 respostas HTTP 503 em 1.877 requisições. Os três testes abertos completaram as iterações agendadas com zero descartes. As medições incluem as rampas, então a taxa média do resumo do k6 fica abaixo da taxa do patamar. A proporção de HTTP 503 pode variar entre execuções, pois a API aplica as falhas de forma probabilística.

A saída do cenário fechado está em [closed.txt](evidencias/closed.txt).

## GitHub Actions

O workflow [K6 eCommerce](.github/workflows/k6.yml) executa os quatro testes em instâncias independentes da API. O job fechado exige execução bem-sucedida. Os jobs abertos verificam se o K6 detectou as violações conhecidas do laboratório e falham se houver outras violações, como descarte de iterações. Os logs de cada job ficam disponíveis como artefatos da execução.
