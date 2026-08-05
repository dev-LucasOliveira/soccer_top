# Relatório Consolidado de Auditoria — Modo Impostor

> **Gerado em:** 2026-07-21
> **Baseado nos relatórios:** 01 a 07
> **Status:** Nenhum código de produção foi alterado.

---

## Diagnóstico geral

O modo Impostor é o único modo do Soccer Top que depende **exclusivamente de ações manuais do host** para progressão do jogo — não há timers de backend nem transições automáticas. Isso cria um acoplamento arquitetural crítico: se o host desaparecer em qualquer fase ativa, a partida trava permanentemente. Não há mecanismo de delegação de host nem expiração automática.

Além do problema de progressão, existem **três falhas de segurança de informação** que violam o invariante central do modo (o impostor não pode saber o tema):

1. O campo `filters` no payload de polling vaza o `impostorThemeId` em texto claro.
2. A rota `/impostor/view` aceita qualquer `participantId` via query string sem autenticação do requisitante.
3. Os "seed picks" semeados no início revelam o tema por contexto na fase de `reveal`.

As áreas de maior risco concentram-se em:

- **Segurança de informação:** vazamentos do tema secreto (confirmados).
- **Travas de progressão:** host ausente ou jogador inativo bloqueiam indefinidamente (confirmados).
- **Integridade do estado:** race conditions no `advance` podem corromper rodadas, duplicar seed picks e gravar métricas múltiplas vezes (confirmados por análise de código; reprodução em tempo real ainda não registrada).
- **Autorização de ações:** voto e visualização do impostor não verificam identidade do requisitante (confirmados).
- **Experiência de jogo:** a tela de resultado de rodada é pulada devido ao encadeamento imediato do `advance` (confirmado).

---

## Problemas críticos

Problemas que podem **impedir a partida**, **quebrar estado persistido**, **expor segredos** ou **gerar resultado incorreto**.

---

### C-1: IDOR na rota `/impostor/view` — Vazamento de identidade e tema

- **Fonte:** 03-game-start-and-secrets §2
- **Severidade confirmada:** Crítica
- **Descrição:** A rota `GET /api/sessions/[code]/impostor?participantId=<ID>` aceita qualquer `participantId` sem validar se o requisitante é o dono daquele ID. Qualquer jogador pode iterar todos os IDs visíveis no payload de polling até encontrar um cuja resposta indique `isImpostor: true`, ou pode passar o ID de um tripulante para receber o tema sem máscara.
- **Impacto:** Identificação trivial do impostor e leitura irrestrita do tema oculto. Quebra total do invariante central do modo.
- **Arquivos:** `app/api/sessions/[code]/impostor/route.ts`
- **Natureza:** Falha de autorização confirmada por leitura de código.

---

### C-2: Vazamento do tema via campo `filters` no polling principal

- **Fonte:** 03-game-start-and-secrets §1
- **Severidade confirmada:** Alta (eleva a crítica pela combinação com C-1)
- **Descrição:** A rota `GET /api/sessions/[code]` serializa o objeto `round.filters`, que contém `{ "impostorThemeId": "<uuid>" }` gravado pela função `buildRoundImpostorFilters`. O mascaramento de `title` é feito corretamente, mas `filters` é exposto a todos os clientes, incluindo o impostor.
- **Impacto:** O impostor pode descobrir o `impostorThemeId` sem precisar chamar nenhuma outra rota, bastando inspecionar o Network tab.
- **Arquivos:** `app/api/sessions/[code]/route.ts`, `lib/round.ts` (`toRoundSummary`, `toCurrentRound`)
- **Natureza:** Confirmada por leitura de código.

---

### C-3: Bloqueio permanente da sessão por ausência do host

- **Fonte:** 02-lobby-participants-host §3; 05-rounds-and-timers §1
- **Severidade confirmada:** Alta (sistêmica)
- **Descrição:** Todas as transições de fase (`advance`) exigem a assinatura do host via `assertCreator`. Não há timers, delegação de host nem eleição automática. Se o host fechar a aba, perder a conexão ou limpar o localStorage durante qualquer fase ativa (lobby, reveal, pick, voting, result), a partida trava sem possibilidade de recuperação pelos demais jogadores.
- **Impacto:** Partida permanentemente inoperante. Jogadores precisam criar uma nova sala.
- **Arquivos:** `lib/creator-auth.ts`, `lib/impostor-session.ts` (`advanceImpostorSession`), `lib/session-moderation.ts`
- **Natureza:** Confirmada. Dois relatórios independentes descrevem a mesma causa estrutural.

---

### C-4: Falta de autorização na API de votação (voto forjado)

- **Fonte:** 06-voting-and-results §2, Problema 1
- **Severidade confirmada:** Alta
- **Descrição:** O endpoint `POST /api/sessions/[code]/vote` lê o `participantId` do corpo da requisição e o repassa a `castImpostorVote` sem cruzar com o `guestToken` do cookie ou a sessão do NextAuth. Qualquer cliente pode votar em nome de outro jogador.
- **Impacto:** Quebra de integridade total da votação. Um atacante pode registrar votos por todos os participantes, determinando o resultado da partida.
- **Arquivos:** `app/api/sessions/[code]/vote/route.ts`, `lib/impostor-session.ts`
- **Natureza:** Confirmada por leitura de código.

---

### C-5: Race condition no `advance` — Corrupção de rodada e métricas duplas

- **Fonte:** 02-lobby-participants-host §1; 03-game-start-and-secrets §4; 05-rounds-and-timers §3; 06-voting-and-results §2 Problema 4; 07-result-restart-lobby §2
- **Severidade confirmada:** Alta
- **Descrição:** Múltiplos relatórios independentes descrevem a **mesma causa estrutural**: as verificações de estado em `startImpostorGame` e `advanceImpostorSession` ocorrem fora do bloco `$transaction`. Dois requests simultâneos (duplo clique, retry de rede) enxergam o mesmo estado e ambos executam o fluxo completo. Consequências documentadas:
  - Reinicialização dupla da partida: deleta e recria rodadas, sobrescreve `impostorParticipantId`.
  - Na transição `voting → completed`: seed picks duplicados em `Pick` (via `createRoundSeedPicks` sem upsert), rodada avançada duas vezes, `safeRecordMatch` disparado em duplicidade.
- **Impacto:** Corrupção de dados persistidos (picks duplicados, numeração de rodada incorreta, métricas de usuário erradas). Clientes em polling durante a janela de contenção podem receber estado inconsistente.
- **Arquivos:** `lib/impostor-session.ts` (`startImpostorGame`, `advanceImpostorSession`, `createRoundSeedPicks`)
- **Natureza:** Cinco relatórios convergem para a mesma causa raiz. Reprodução em produção plausível com latência de rede.

---

### C-6: Tela de resultado de rodada omitida (skip)

- **Fonte:** 07-result-restart-lobby §1
- **Severidade confirmada:** Alta (impacto direto na jogabilidade)
- **Descrição:** Quando o host aciona `advance` na fase `voting`, `advanceImpostorSession` encerra a rodada atual (`status: "completed"`) e imediatamente abre a próxima (`status: "open"`) na **mesma transação**. `getActiveImpostorRound` prioriza rodadas `"open"`, portanto todos os clientes são redirecionados para a tela de pick da próxima rodada sem jamais exibir quem foi eliminado.
- **Impacto:** Os jogadores nunca sabem o resultado da rodada. A experiência central do jogo está quebrada.
- **Arquivos:** `lib/impostor-session.ts` (`advanceImpostorSession`), `lib/session-info.ts`, `lib/round.ts`
- **Natureza:** Confirmada por análise de código e fluxo de dados.

---

## Problemas de alta prioridade

Problemas frequentes ou com impacto significativo, mas que não bloqueiam **todas** as partidas.

---

### A-1: Bloqueio de votação por jogador inativo (soft-lock)

- **Fonte:** 05-rounds-and-timers §2; 06-voting-and-results §2 Problema 3
- **Descrição:** O avanço da fase `voting` exige `votes.length === players.length`. Se um jogador fechar o navegador durante a votação, a contagem nunca é completada e ninguém consegue prosseguir. O mesmo ocorre na fase `open` com o check `allConfirmed`.
- **Impacto:** Partida travada sem saída imediata; requer expulsão manual do jogador pelo host.
- **Causa comum com C-3:** Ambos são sintomas da ausência de timers e de controles de override pelo host.
- **Arquivos:** `lib/impostor-session.ts` (`advanceImpostorSession`)

---

### A-2: Novo participante entrando em jogo ativo (soft-lock de votação)

- **Fonte:** 06-voting-and-results §2 Problema 2
- **Descrição:** A rota de join não verifica `session.gameMode === "impostor" && session.status !== "setup"`. Um participante que entra durante uma partida ativa recebe status `"building"` (não spectator), é contabilizado em `getPlayers`, mas não tem seed picks criados e não consegue votar. O requisito `votes.length === players.length` nunca é satisfeito.
- **Impacto:** Trava permanente da partida.
- **Arquivos:** `lib/session-membership.ts`, `lib/impostor-session.ts`

---

### A-3: Vazamento indireto do tema via seed picks na fase de reveal

- **Fonte:** 03-game-start-and-secrets §3
- **Descrição:** Na fase `reveal`, a lista de picks de todos os participantes é exibida com `showAllLists = true`. Os seed picks semeados na inicialização estão associados ao tema oculto; ao ver jogadores emblemáticos de um tema (ex.: Rogério Ceni + Marcos como goleiros), o impostor infere o tema por contexto.
- **Impacto:** Vazamento indireto. Menos trivial que C-1/C-2, mas real em temas com seed picks muito específicos.
- **Arquivos:** `lib/impostor-session.ts` (retorno `picks` em `participantLists`)

---

### A-4: Race condition no polling — estado antigo sobrescrevendo estado novo

- **Fonte:** 04-sync-polling-reconnect §1
- **Descrição:** O polling usa `setInterval` com `fetch` bruto. Uma requisição lenta (A) pode ser respondida depois de uma requisição mais recente (B) que já atualizou a UI. O estado antigo de A sobrescreve o estado atual de B no React state.
- **Impacto:** Jogadores veem a UI regredir para uma fase anterior ("efeito borracha") e podem enviar comandos inválidos para a fase errada.
- **Arquivos:** `components/impostor-reveal-view.tsx`, `components/impostor-pick-view.tsx`, `components/impostor-vote-view.tsx`, `components/session-status-view.tsx`, `components/impostor-phase-controls.tsx`

---

### A-5: Participante entrando durante inicialização (`startImpostorGame`)

- **Fonte:** 02-lobby-participants-host §2
- **Descrição:** `startImpostorGame` captura a lista de participantes fora da transação principal. Se um join ocorrer concorrentemente, o novo participante entra com status `"building"` mas sem seed picks, causando inconsistência de estado na primeira rodada.
- **Impacto:** Participante sem picks na primeira rodada; pode travar `allConfirmed` ou exibir lista incompleta.
- **Arquivos:** `lib/impostor-session.ts` (`startImpostorGame`), `app/api/sessions/[code]/join/route.ts`

---

## Problemas de média e baixa prioridade

Melhorias de robustez, manutenção, performance e UX.

---

### M-1: Perda do flag `isImpostor` na tela de resultados

- **Fonte:** 07-result-restart-lobby §3
- **Descrição:** Em `getImpostorView`, `isImpostor` é calculado como `session.status === "active" && session.impostorParticipantId === participantId`. Quando a sessão vai para `"completed"`, o flag retorna `false`. Qualquer lógica de UI que dependa desse campo para mostrar o papel do jogador na tela final é afetada.
- **Impacto:** Inconsistência de payload; a tela de resultado usa `ImpostorSessionResult` que preserva a identidade, mitigando falhas visuais maiores, mas o payload de `getImpostorView` fica incorreto.
- **Arquivos:** `lib/impostor-session.ts` (`getImpostorView`)

---

### M-2: Erro 500 no duplo clique de join (race condition de guest token)

- **Fonte:** 02-lobby-participants-host §5
- **Descrição:** Dois requests simultâneos de join com o mesmo `guestToken` resultam em violação de unique constraint (`P2002` do Prisma). O catch genérico retorna HTTP 500 em vez de reconhecer a entrada já efetuada.
- **Impacto:** UX ruim; o segundo clique apresenta erro ao usuário mesmo que a entrada tenha sido bem-sucedida.
- **Arquivos:** `app/api/sessions/[code]/join/route.ts`

---

### M-3: Transições automáticas concorrentes e requests redundantes de fase

- **Fonte:** 04-sync-polling-reconnect §2
- **Descrição:** Quando o polling detecta mudança de fase, os componentes disparam um fetch extra para obter o estado completo enquanto o intervalo não é pausado. Isso gera requests duplicados e riscos de múltiplos `router.push()`.
- **Impacto:** Sobrecarga desnecessária no servidor; possível navegação inconsistente.
- **Arquivos:** `components/impostor-reveal-view.tsx`, `components/impostor-pick-view.tsx`, `components/impostor-phase-controls.tsx`

---

### M-4: Dados desatualizados ao retornar de aba suspensa

- **Fonte:** 04-sync-polling-reconnect §3
- **Descrição:** O polling não escuta eventos `visibilitychange` ou `focus`. Ao retornar de uma aba suspensa, o jogador pode ver o estado antigo por até 5 segundos.
- **Impacto:** Confusão; o jogador pode achar que o jogo travou.
- **Arquivos:** Todos os componentes de polling.

---

### M-5: Falhas silenciosas de rede — estado fantasma

- **Fonte:** 04-sync-polling-reconnect §4
- **Descrição:** O catch do `setInterval` engole erros de rede silenciosamente (`fetchState().catch(() => undefined)`). O jogador não recebe nenhum indicador visual de desconexão.
- **Impacto:** Jogador age baseado em estado stale sem saber que está offline.
- **Arquivos:** `components/impostor-reveal-view.tsx`, `components/impostor-pick-view.tsx`, `components/impostor-vote-view.tsx`

---

### M-6: Updates em componentes desmontados

- **Fonte:** 04-sync-polling-reconnect §5
- **Descrição:** Falta de `AbortController` nos `useEffect` de polling. Ao navegar, o componente é desmontado, mas callbacks assíncronos ainda tentam chamar `setState`.
- **Impacto:** Warnings de React; desperdício de memória/CPU.
- **Arquivos:** Todos os componentes de polling.

---

### B-1: Nomes duplicados de participantes

- **Fonte:** 02-lobby-participants-host §4
- **Descrição:** Não há validação de unicidade de `displayName` na rota de join.
- **Impacto:** Confusão na votação ao ver dois "Lucas" na lista.
- **Arquivos:** `app/api/sessions/[code]/join/route.ts`

---

### B-2: Host desconectado na tela de resultado impede restart/return-to-lobby

- **Fonte:** 07-result-restart-lobby §4
- **Descrição:** `restartImpostorSession` e `returnSessionToLobby` exigem o creator. Se o host perder o token na tela de resultado, a sessão fica em `"completed"` permanentemente.
- **Impacto:** Jogadores precisam criar nova sala. Comportamento herdado do modelo geral de sessões.
- **Arquivos:** `lib/session.ts`, `lib/impostor-session.ts`

---

## Hipóteses que precisam ser reproduzidas

Problemas que a análise de código torna plausíveis, mas que ainda não foram observados em execução.

---

### H-1: Impostor eliminado por moderação — impacto no `resolveElimination`

- **Fonte:** 01-current-flow §13 (apontamento 2); 03-game-start-and-secrets §5
- **Hipótese:** Se o impostor for removido manualmente (via rota de moderação, não pela votação), o `resolveElimination` e `checkImpostorOutcome` precisam lidar com `eliminatedId === impostorParticipantId` fora do fluxo normal. Não está claro se a win condition "crew vence" é disparada corretamente nesse caminho.
- **Como reproduzir:** Remover manualmente o participante impostor durante a fase `open` e acionar o `advance`.

---

### H-2: Três rodadas completas — encadeamento na rodada final

- **Hipótese:** Se as rodadas 1 e 2 forem concluídas com `next_round` e a rodada 3 for a final, o comportamento de `checkImpostorOutcome` na terceira rodada (sem eliminação = impostor vence; com eliminação do impostor = crew vence) precisa ser validado em conjunto com o skip da tela de resultado (C-6) para confirmar se o estado final é salvo corretamente antes do redirect.
- **Como reproduzir:** Partida completa de 4 jogadores, empate nas rodadas 1 e 2, eliminação na rodada 3.

---

### H-3: Polling durante a janela de race condition do `advance`

- **Hipótese:** Se um cliente fizer polling exatamente durante a janela em que dois requests de `advance` concorrentes estão executando (estado entre `voting` e `completed`, com seed picks ainda sendo criados), ele pode receber payload parcialmente inconsistente (rodada marcada como `open` sem picks). O cliente pode renderizar uma tela de pick vazia.
- **Como reproduzir:** Simular alta latência de banco durante `advance` e realizar polling simultâneo.

---

### H-4: Submissões duplicadas de pick expondo erro de constraint como 500

- **Fonte:** 05-rounds-and-timers §4
- **Hipótese:** As constraints únicas do banco protegem a integridade, mas o catch de `submitImpostorPick` pode retornar HTTP 500 em vez de 409 idempotente quando a constraint é violada, similar ao problema M-2 no join.
- **Como reproduzir:** Enviar dois picks simultâneos para o mesmo `participantId` e `rank`.

---

## Plano de correção

As etapas são ordenadas da causa estrutural mais impactante para a mais periférica. Corrija antes as causas que eliminam múltiplos sintomas.

---

### Etapa 1 — Eliminar vazamentos de informação secreta

**Objetivo:** Garantir o invariante central do modo: o impostor não pode obter o tema oculto por nenhum endpoint.

**Problemas resolvidos:** C-1, C-2, A-3

**Arquivos provavelmente alterados:**
- `app/api/sessions/[code]/impostor/route.ts` — Adicionar validação de identidade do requisitante. Usar `getCurrentParticipant` (ou equivalente em `lib/participant-auth.ts`) e rejeitar com 403 se o `participantId` da query string não corresponder ao chamador autenticado.
- `lib/round.ts` (`toRoundSummary`, `toCurrentRound`) — Remover ou sanitizar a propriedade `filters` quando a sessão for do modo Impostor e a rodada não estiver `completed`. `impostorThemeId` não deve ser serializado para o cliente.
- `lib/impostor-session.ts` — Revisar o retorno de `participantLists` na fase de `reveal` para omitir seed picks do view do impostor ou sinalizá-los de forma que o frontend não os exiba para quem é impostor.

**Riscos:** Baixo para C-1/C-2 (apenas filtragem de output). Para A-3, avaliar se omitir seed picks da view do impostor quebra alguma lógica de ranking de picks no frontend.

**Testes necessários:**
- Logar como impostor e inspecionar o Network tab: `filters` não deve conter `impostorThemeId`.
- Forjar requisição para `/impostor/view?participantId=<ID_ALHEIO>`: deve retornar 403.
- Tripulantes ainda devem ver o tema correto.

**Dependências:** Nenhuma.

---

### Etapa 2 — Corrigir autorização na API de votação

**Objetivo:** Garantir que apenas o dono legítimo de um `participantId` possa registrar voto naquele ID.

**Problemas resolvidos:** C-4

**Arquivos provavelmente alterados:**
- `app/api/sessions/[code]/vote/route.ts` — Extrair identidade do requisitante via `getCurrentParticipant` ou `resolveParticipantAuth` e verificar se o `participantId` do body pertence ao chamador. Rejeitar com 403 se não houver correspondência.

**Riscos:** Baixo. O padrão já existe em outras rotas do projeto (`creator-auth.ts`, `participant-auth.ts`).

**Testes necessários:**
- Submeter voto com `participantId` de outro jogador: deve receber 403.
- Submeter voto válido como dono: deve funcionar normalmente.

**Dependências:** Nenhuma. Pode ser executada em paralelo com Etapa 1.

---

### Etapa 3 — Tornar transições de estado atômicas (eliminar race conditions)

**Objetivo:** Garantir que apenas um request processe cada transição de fase, evitando corrupção de dados.

**Problemas resolvidos:** C-5 (causa raiz de múltiplos sintomas); A-5 (parcialmente)

**Arquivos provavelmente alterados:**
- `lib/impostor-session.ts` (`startImpostorGame`) — Mover a verificação de `session.status !== "setup"` para dentro do `prisma.$transaction`. Converter o update da sessão para `updateMany({ where: { id, status: "setup" }, data: { status: "active" } })` e verificar `count === 0` para abortar a transação se outro request já avançou o estado. Mover também o `tx.participant.findMany` para dentro da transação, após o lock de status.
- `lib/impostor-session.ts` (`advanceImpostorSession`) — Em cada transição de fase (ex.: `voting → completed`), substituir `update` simples por `updateMany({ where: { id: roundId, status: "voting" }, data: { status: "completed" } })` com verificação de `count`. Abortar se `count === 0` (outra thread já processou). Isso protege também `createRoundSeedPicks` de ser chamado duas vezes.

**Riscos:** Médio. Mudanças em transações Prisma são sensíveis. Testar cenários de rollback e o código HTTP retornado ao cliente quando a operação é absorvida (não deve retornar 500 para o segundo request — idealmente 200/409 idempotente).

**Testes necessários:**
- Enviar dois requests de `advance` simultâneos: apenas um deve ter efeito.
- Verificar no banco que `seedPicks` não foram duplicados.
- Verificar que `safeRecordMatch` foi chamado apenas uma vez por partida finalizada.

**Dependências:** Nenhuma das anteriores; pode começar em paralelo.

---

### Etapa 4 — Separar encerramento de rodada da abertura da próxima (resultado visível)

**Objetivo:** Exibir a tela de resultado entre rodadas, eliminando o skip de resultado (C-6).

**Problemas resolvidos:** C-6

**Arquivos provavelmente alterados:**
- `lib/impostor-session.ts` (`advanceImpostorSession`) — Separar o fluxo em duas etapas explícitas: (1) quando `roundStatus === "voting"`: encerrar a rodada, calcular eliminação, gravar `RoundResult`, promover eliminado para `spectator` — **sem** abrir a próxima rodada; (2) quando `roundStatus === "completed"` e ainda há próxima rodada: abrir a próxima (`status: "open"`), criar seed picks, incrementar `currentRoundNumber`.
- `lib/session-info.ts` / `getImpostorAdvanceAction` — Mapear a nova ação intermediária (ex.: `"open_next_round"`) para que o frontend do host exiba o botão correto no estado `completed`.
- `lib/round.ts` / `getActiveImpostorRound` — Ajustar a prioridade para que rodadas em `"completed"` sem `SessionResult` ainda sejam retornadas como rodada ativa para exibição do resultado.

**Riscos:** Alto. Esta é a mudança mais invasiva. Altera o contrato de estados que clientes e server functions consomem. Requer revisão de todos os componentes que derivam a fase atual.

**Testes necessários:**
- Após encerrar votação, verificar que a tela de resultado de rodada é exibida.
- Confirmar que o host vê botão "Próxima Rodada" na tela de resultado.
- Após clicar em próxima rodada, verificar que a tela de pick da nova rodada é exibida.
- Verificar rodada 3 (final): não deve tentar abrir uma 4ª rodada.

**Dependências:** Etapa 3 deve ser resolvida antes ou em conjunto para evitar que a nova etapa intermediária também sofra de duplo clique.

---

### Etapa 5 — Bloquear entrada em jogo ativo / forçar spectator

**Objetivo:** Impedir que novos participantes entrem como jogadores ativos após o início da partida.

**Problemas resolvidos:** A-2

**Arquivos provavelmente alterados:**
- `lib/session-membership.ts` (ou `app/api/sessions/[code]/join/route.ts`) — Ao processar join, verificar `session.gameMode === "impostor" && session.status !== "setup"`. Se verdadeiro, inserir participante com `status: "spectator"` em vez de `"building"`.

**Riscos:** Baixo. Mudança localizada na lógica de join. Verificar se outros modos têm lógica similar para manter consistência.

**Testes necessários:**
- Entrar em partida ativa como novo participante: deve entrar como spectator.
- Verificar que o jogo em andamento não é afetado (contagem de jogadores não muda).

**Dependências:** Nenhuma.

---

### Etapa 6 — Corrigir flag `isImpostor` na tela de resultado

**Objetivo:** Garantir consistência do payload de `getImpostorView` quando a sessão está `completed`.

**Problemas resolvidos:** M-1

**Arquivos provavelmente alterados:**
- `lib/impostor-session.ts` (`getImpostorView`) — Remover a condição `session.status === "active"` do cálculo de `isImpostor`. A identidade deve persistir enquanto `session.impostorParticipantId === participantId`, independentemente do status.

**Riscos:** Baixo. Mudança de uma linha. Verificar se alguma lógica de mascaramento depende de `isImpostor === false` quando `status === "completed"` (revisar `maskThemeTitleForViewer`).

**Testes necessários:**
- Logar como impostor e acessar a tela de resultado: `isImpostor` deve ser `true`.
- Verificar que o tema é exibido corretamente (sem nova máscara) na tela final.

**Dependências:** Nenhuma. Pode ser executada em qualquer momento.

---

### Etapa 7 — Melhorar resiliência do polling no cliente

**Objetivo:** Eliminar estado antigo sobrescrevendo estado novo, adicionar feedback de desconexão e limpeza de componentes desmontados.

**Problemas resolvidos:** A-4, M-3, M-4, M-5, M-6

**Arquivos provavelmente alterados:**
- Todos os componentes de polling — Adicionar `AbortController` associado ao `useEffect`. No cleanup, chamar `.abort()`. Ignorar erros com `name === "AbortError"`.
- Componentes com transição de fase — Adicionar flag `isNavigating` para pausar o interval durante `router.push()`.
- Todos os componentes de polling — Adicionar listener de `visibilitychange`/`focus` para disparar `fetchState` imediatamente ao retornar à aba.
- Componentes de polling — No catch de `fetchState`, atualizar um estado `isDisconnected` para exibir indicador visual de "Reconectando...".

**Riscos:** Baixo para AbortController e indicadores visuais. Médio para `visibilitychange` (testar em mobile/iOS).

**Testes necessários:**
- Alternar entre abas e retornar: estado deve ser atualizado imediatamente.
- Desligar Wi-Fi e reconectar: indicador de desconexão deve aparecer e sumir.
- Navegar durante uma fase: sem warnings de React no console.

**Dependências:** Nenhuma das correções de backend. Pode ser executada em paralelo.

---

### Etapa 8 — Correções de baixa prioridade e UX

**Objetivo:** Robustez complementar e qualidade.

**Problemas resolvidos:** M-2, B-1

**Arquivos provavelmente alterados:**
- `app/api/sessions/[code]/join/route.ts` — No catch de `P2002`, consultar o participante pelo `guestToken` e retornar 200 com dados, em vez de 500.
- `app/api/sessions/[code]/join/route.ts` — Adicionar validação de unicidade de `displayName` dentro da sessão, com sufixo automático ou erro 400.

**Riscos:** Baixo.

**Testes necessários:**
- Duplo clique no botão Entrar: segundo request deve receber 200 idempotente.
- Dois jogadores com mesmo nome: verificar comportamento definido (rejeição ou sufixo).

**Dependências:** Nenhuma.

---

## Plano de validação manual

Roteiro de teste multiplayer end-to-end para o modo Impostor. Execute cada cenário em navegadores/abas separados para simular jogadores reais.

---

### Setup base

- Ambiente: localhost ou staging.
- Mínimo de 4 participantes simulados (4 abas ou 2 dispositivos × 2 abas).
- Inspecionar Network tab em pelo menos um cliente (o impostor).
- Ter acesso ao banco para verificar estado pós-teste quando indicado.

---

### Cenário 1 — Partida mínima (4 jogadores, caminho feliz)

1. Host cria sala. Três jogadores entram.
2. Host inicia partida. Verificar que todos recebem a fase de reveal.
3. Verificar no Network tab do impostor: `filters` não deve conter `impostorThemeId`.
4. Cada jogador submete seu pick. Verificar que a UI do host habilita avanço.
5. Host avança para reveal. Verificar que a tela de reveal é exibida para todos.
6. Host avança para voting. Cada jogador vota (não no host; não em si mesmo).
7. Host encerra votação. **Verificar que a tela de resultado de rodada é exibida** antes da próxima rodada.
8. Repetir rodadas 2 e 3.
9. Verificar tela final: tema revelado, impostor identificado, resultado correto.

---

### Cenário 2 — Partida com mais jogadores (6 ou 8)

1. Repetir Cenário 1 com 6 e 8 jogadores.
2. Verificar que listas de picks e votação funcionam com mais entradas.
3. Verificar que o impostor ainda não consegue obter o tema via `filters` ou IDOR.

---

### Cenário 3 — Múltiplas abas do mesmo jogador / Refresh

1. Um jogador abre a mesma sessão em duas abas.
2. Submeter pick na aba 1. Verificar que a aba 2 reflete o estado (via polling).
3. Fechar e reabrir a aba em qualquer fase: verificar que o estado é restaurado do servidor.
4. Refresh durante a fase de voting: verificar que o voto anterior é mantido.
5. Refresh durante a fase de reveal: verificar que o impostor ainda não vê o tema.

---

### Cenário 4 — Desconexão de jogador não-host

1. Durante a fase de pick, desconectar (offline) um jogador não-host.
2. Verificar que o indicador de "Reconectando..." aparece para o jogador desconectado.
3. Reconectar: verificar que o estado atual é recuperado imediatamente.
4. Se o jogador desconectado não submeteu pick: verificar que o jogo fica travado (comportamento esperado atual; futuro: timeout).
5. Host expulsa o jogador inativo via moderação. Verificar que o `allConfirmed` é recalculado e o host pode avançar.

---

### Cenário 5 — Host saindo durante o jogo

1. Host inicia partida. Durante a fase de pick, host fecha a aba.
2. Verificar que os demais jogadores ficam na tela de espera sem conseguir avançar.
3. Host retorna (mesma aba, mesmo token): verificar que retoma o controle.
4. Host retorna com token perdido: verificar que a sessão permanece bloqueada (comportamento esperado atual).

---

### Cenário 6 — Duplo clique do host no advance

1. Durante a votação (todos votaram), o host clica duas vezes rapidamente em "Encerrar votação".
2. **Verificar no banco:** apenas um `RoundResult` gerado; `currentRoundNumber` incrementado uma única vez; nenhum seed pick duplicado.
3. Verificar que o cliente do host não navega duas vezes nem exibe erro.

---

### Cenário 7 — Tentativa de IDOR e voto forjado

1. Um tripulante copia o `participantId` do impostor (visível no payload de polling).
2. Faz requisição manual: `GET /api/sessions/[code]/impostor?participantId=<ID_DO_IMPOSTOR>`.
3. **Verificar: deve retornar 403.**
4. Um jogador tenta votar passando o `participantId` de outro: `POST /api/sessions/[code]/vote` com body `{ participantId: <ID_ALHEIO>, targetParticipantId: ... }`.
5. **Verificar: deve retornar 403.**

---

### Cenário 8 — Empate na votação

1. Configurar votação tal que dois jogadores recebam o mesmo número de votos (ex.: 2 votos cada em 4 jogadores).
2. Host encerra votação.
3. **Verificar:** `wasTie: true`, nenhuma eliminação, partida avança para próxima rodada.
4. Se for a última rodada com empate: verificar que o impostor vence.

---

### Cenário 9 — Novo participante tentando entrar em jogo ativo

1. Partida iniciada com 4 jogadores.
2. Um 5º participante tenta entrar via link da sala.
3. **Verificar:** entra como spectator (`status: "spectator"`), não é contabilizado em `getPlayers`.
4. Verificar que a votação e o `allConfirmed` não são afetados.

---

### Cenário 10 — Restart após partida completa

1. Partida finalizada (sessão `"completed"`).
2. Host clica em Reiniciar.
3. **Verificar no banco:** nenhum `Round`, `Pick`, `Vote`, `RoundResult`, `SessionResult` residual da partida anterior; `impostorParticipantId` e `impostorThemeId` nulos; `status: "setup"`.
4. Iniciar nova partida: verificar que os dados são frescos (tema novo, novo sorteio de impostor).

---

### Cenário 11 — Retorno ao lobby após partida completa

1. Partida finalizada.
2. Host clica em Retornar ao Lobby.
3. **Verificar no banco:** mesmos campos limpos que o Restart, mais `gameMode` revertido para `"lobby"`.
4. Selecionar novo modo: verificar que nenhum dado do Impostor vaza.

---

### Cenário 12 — Requests simultâneos de votação (stress)

1. Na fase de voting, automatizar dois requests simultâneos de vote para o mesmo `participantId` (mesmo `voterParticipantId`, dois `targetParticipantId` diferentes).
2. **Verificar:** apenas um voto registrado; o segundo request recebe erro controlado (não 500).
3. Verificar que a constraint única do banco foi o backstop e a integridade foi mantida.

---

*Fim do relatório consolidado.*
