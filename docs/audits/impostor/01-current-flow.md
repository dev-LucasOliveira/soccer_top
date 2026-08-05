# Fluxo Atual do Modo Impostor

Mapeamento do comportamento atual do modo Impostor, baseado nos componentes, endpoints e regras de domínio existentes.

## 1. Criação da Sessão
* **Estado esperado**: `status: "setup"`, `gameMode: "impostor"`, `currentRoundNumber: 1`
* **Endpoints**: `POST /api/sessions`
* **Componentes**: `app/api/sessions/route.ts`
* **Funções de domínio**: `createSessionCode`, `getSessionTitleForMode`
* **Alterações no banco**: Tabela `Session` criada, primeiro `Participant` (criador) inserido e associado ao `creatorParticipantId` da sessão.
* **Percepção dos clientes**: O criador é redirecionado para a página `/s/[code]` e visualiza a sala recém-criada através do polling para obter seu estado.

## 2. Entrada dos Participantes
* **Estado esperado**: Sessão no estado `"setup"`.
* **Endpoints**: `POST /api/sessions/[code]/join` e o polling contínuo `GET /api/sessions/[code]`.
* **Componentes**: `app/api/sessions/[code]/join/route.ts` (padrão), `lib/session-membership.ts`.
* **Funções de domínio**: Regras de autenticação (guest/usuário) e adição à sala.
* **Alterações no banco**: Novos `Participant` associados à `Session`.
* **Percepção dos clientes**: A sala exibe os participantes sendo listados progressivamente para todos os que estão no lobby.

## 3. Definição e Permissões do Host
* **Estado esperado**: O `creatorParticipantId` da sessão aponta para o ID de um membro.
* **Endpoints**: Rotas que exigem autoria (`/advance`, `/impostor/theme`, `/restart`, `/return-to-lobby`).
* **Componentes**: `lib/creator-auth.ts`, `lib/impostor-session.ts`.
* **Funções de domínio**: `assertCreator` assegura que quem assina a request é o host.
* **Alterações no banco**: Nenhuma.
* **Percepção dos clientes**: O payload retornado em `GET /api/sessions/[code]` fornece a flag booleana `isCreator: true` apenas para o host, que por sua vez renderiza os botões de controle de fluxo.

## 4. Lobby
* **Estado esperado**: `status: "setup"` aguardando inicio.
* **Endpoints**: `GET /api/sessions/[code]` e `POST /api/sessions/[code]/impostor/theme` (opcionalmente setando um tema explícito antes do randomico).
* **Componentes**: `app/api/sessions/[code]/route.ts`.
* **Funções de domínio**: Construção do view-state (`getSessionPhase` via helpers genéricos).
* **Alterações no banco**: Nenhuma (exceto se tema for alterado na mão).
* **Percepção dos clientes**: Tela aguardando os demais se conectarem.

## 5. Requisitos para Iniciar
* **Estado esperado**: Pelo menos 4 jogadores ativos na sala (`MIN_IMPOSTOR_PLAYERS`).
* **Endpoints**: `POST /api/sessions/[code]/advance` (invocado pelo host).
* **Componentes**: `lib/impostor-session.ts`
* **Funções de domínio**: Validação no início de `startImpostorGame` (`players.length < 4`).
* **Alterações no banco**: Explicadas no próximo item.
* **Percepção dos clientes**: Nenhuma até que o estado "active" transacione.

## 6. Início da Partida e Criação da Rodada
* **Estado esperado**: `status: "active"`, `currentRoundNumber: 1`, sessão com título de display mascarado, 3 rodadas recém configuradas.
* **Endpoints**: Acionado internamente via a chamada `/advance`.
* **Componentes**: `lib/impostor-session.ts` (`startImpostorGame`).
* **Funções de domínio**: Sorteio de temas `pickRandomImpostorThemes` e construção das pools via `buildRoundCardOptions`.
* **Alterações no banco**:
  - 3 registros de `Round` são criados: a 1ª com status `"open"`, 2ª e 3ª com status `"pending"`.
  - Cada rodada recebe os `filters` e `cardOptions`.
  - São inseridos no banco os registros de `Pick` provenientes das "seeded picks" da 1ª rodada (dicas já embutidas pelo tema) para todos os players.
  - Sorteio do impostor gravado em `Session.impostorParticipantId`.
* **Percepção dos clientes**: Ao ler o próximo estado da sala, ela transita para o view da 1ª rodada.

## 7. Escolha do Jogador Secreto e Distribuição das Informações
* **Estado esperado**: O tema da rodada é ofuscado apenas para quem for sorteado como Impostor.
* **Endpoints**: `GET /api/sessions/[code]`, `GET /api/sessions/[code]/impostor/view`.
* **Componentes**: `lib/impostor-theme-access.ts`, `app/api/sessions/[code]/route.ts`, `lib/impostor-session.ts` (`getImpostorView`).
* **Funções de domínio**: `maskImpostorRoundTitleForViewer`, `maskThemeTitleForViewer`.
* **Alterações no banco**: Nenhuma.
* **Percepção dos clientes**: 
  - Jogadores comuns (Tripulantes) recebem a string em claro ("Grandes Batedores de Falta").
  - Impostor tem a sua key recebendo true (`isImpostor`) e seu título substituído pelo fallback padrão ("Rodada 1").

## 8. Andamento da Rodada
* **Estado esperado**: Round `status: "open"`.
* **Endpoints**: `POST /api/sessions/[code]/impostor/pick`
* **Componentes**: `lib/impostor-session.ts`
* **Funções de domínio**: `submitImpostorPick`.
* **Alterações no banco**:
  - Para o jogador chamador, é inserido um novo `Pick` com o rank-alvo da rodada (`targetRank`).
  - O status do player na tabela `Participant` passa de `"building"` para `"confirmed"`.
* **Percepção dos clientes**: As telas mostram que o usuário já submeteu, com uma possível barra de progresso dos demais. Quando todos estiverem `confirmed`, a UI do host habilita para elevançar a fase.

## 9. Votação
* **Estado esperado**: Progressão para os status `"reveal"` e, em seguida, `"voting"`.
* **Endpoints**: 
  - `POST /api/sessions/[code]/advance` (duas vezes pelo host: para passar à revelação e depois para os votos).
  - `POST /api/sessions/[code]/impostor/vote` (para o voto propriamente dito).
* **Componentes**: `lib/impostor-session.ts`.
* **Funções de domínio**: `advanceImpostorSession` e `castImpostorVote`.
* **Alterações no banco**: 
  - Alterações na tabela `Round.status`.
  - O jogador logado efetua um insert de um `Vote` referenciando seu alvo (`targetParticipantId`).
* **Percepção dos clientes**: Recebem a tela listando quais cartas foram escolhidas e, no próximo estágio, a tela para votar no suspeito.

## 10. Cálculo do Resultado
* **Estado esperado**: Ao fim dos votos, o host aciona outro `/advance` para processamento.
* **Endpoints**: `POST /api/sessions/[code]/advance`
* **Componentes**: `lib/impostor-session.ts` (`advanceImpostorSession`), `lib/impostor-result.ts`.
* **Funções de domínio**: `resolveElimination`, `checkImpostorOutcome`, `buildImpostorSessionResult`.
* **Alterações no banco**:
  - `Round.status` vai para `"completed"`.
  - Inserção de payload no `RoundResult` via upsert detalhando se houve ou não uma eliminação e desempate.
  - Caso continue o jogo (`next_round`): o eliminado vira `spectator` e sua feature `"confirmedAt"` é removida. `currentRoundNumber` é incrementado na Sessão e a rodada seguinte vira `"open"`. Seus "seed picks" são criados.
  - Caso haja vencedor (Crew win / Impostor win): a `Session.status` vai para `"completed"`, o payload final da sala é gravado em `SessionResult` e as métricas do usuário (se logado) sobem para a store (`safeRecordMatch`).
* **Percepção dos clientes**: Se for eliminação sem vitória, seguem para nova rodada (recomeçando no estado "open"). Senão, a API fornece o sinal verde para o desfecho.

## 11. Tela Final
* **Estado esperado**: Sessão `"completed"`, jogo encerrado permanentemente.
* **Endpoints**: `GET /api/sessions/[code]`
* **Componentes**: `app/api/sessions/[code]/route.ts`.
* **Funções de domínio**: O backend faz o parse de `SessionResult` presente no banco e retransmite o payload final desmascarado.
* **Alterações no banco**: Nenhuma.
* **Percepção dos clientes**: Um placar final e resumo histórico, onde todos os temas mascarados e jogadores ficam visíveis publicamente.

## 12. Retorno ao Lobby (Return to Lobby)
* **Estado esperado**: O host decide trocar de modo de jogo com as mesmas pessoas da sala.
* **Endpoints**: `POST /api/sessions/[code]/return-to-lobby`
* **Componentes**: `lib/session.ts` (módulo de base genérico).
* **Funções de domínio**: `returnSessionToLobby`.
* **Alterações no banco**: Todos os registros-filhos (`Round`, `Pick`, `Vote`, `RoundResult`, `SessionResult`) associados à sala são apagados. `Session.gameMode` é redefinido para `"lobby"` (ou ausente) aguardando nova seleção de modo.
* **Percepção dos clientes**: A tela de desfecho / fim de jogo dá lugar para a landing genérica de escolha de modo.

## 13. Reiniciar (Restart)
* **Estado esperado**: O host opta por jogar uma nova partida do mesmo modo Impostor com os mesmos membros.
* **Endpoints**: `POST /api/sessions/[code]/restart`
* **Componentes**: `lib/impostor-session.ts`.
* **Funções de domínio**: `restartImpostorSession`.
* **Alterações no banco**: Os resíduos da partida (rounds, results) são apagados, assim como no lobby. Porém, ao contrário de limpar o modo, o `gameMode` prossegue atado como `"impostor"`, o `title` volta a ser o código (ex. `Sala 1234`), os ponteiros de quem era o Impostor e os Temas ativos recebem "null". O status da sala regressa a `"setup"`.
* **Percepção dos clientes**: Refrescam diretamente no pré-game do modo Impostor já aguardando.

---

### Apontamentos de Possíveis Ambiguidades/Fragilidades para Investigação Seguinte:
1. Em `advanceImpostorSession`, se um usuário desconectar da rede na transição muito rápida `"reveal"` -> `"voting"`, seu view-state pode ficar sem os artefatos visuais adequados.
2. Não existe rollback atômico ou re-sorteio caso um jogador quite o jogo enquanto for o impostor durante o `"active"` da partida. (Resta checar a consequência real no frontend - ele possivelmente seria convertido em spectator, quebrando a win condition ou travando o `resolveElimination` nas rodadas).
3. O status `"building"` e `"confirmed"` dos participantes é resetado manualmente sempre que um `/advance` ocorre de rodada a rodada, deixando uma dependência forte no encadeamento transacional do ORM.
