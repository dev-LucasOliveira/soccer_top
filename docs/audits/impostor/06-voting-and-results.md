# Auditoria: Votação e Resultados (Modo Impostor)

Esta auditoria mapeia o fluxo de votação e cálculo de resultados do modo Impostor, analisando as regras de negócio, persistência, autorização e possíveis vulnerabilidades ou comportamentos inesperados. As validações foram realizadas diretamente sobre o código no back-end (principalmente `lib/impostor-session.ts`, `lib/impostor-result.ts` e `app/api/sessions/[code]/vote/route.ts`).

## 1. Mapeamento das Regras Investigadas

* **Quem pode votar:** Qualquer participante cujo `status` seja diferente de `"spectator"` (verificado em `castImpostorVote`).
* **Em quem cada jogador pode votar:** Em qualquer participante ativo (`status !== "spectator"`).
* **Possibilidade de votar em si mesmo:** Bloqueado (`targetParticipantId === voterParticipantId` lança erro).
* **Votos duplicados:** Bloqueado (a existência prévia de voto de um `voterParticipantId` na rodada atual lança erro).
* **Alteração de voto:** Não suportada na implementação atual (tentar votar de novo cai na trava de voto duplicado).
* **Cálculo do jogador mais votado:** Realizado em `resolveElimination` (conta a ocorrência de cada `targetParticipantId` e identifica a maioria simples).
* **Empate / Ausência de votos:** Se não houver votos ou houver empate na liderança de votos, a função `resolveElimination` retorna `wasTie: true` e `eliminatedId: null`. Como consequência, ninguém é eliminado e a partida avança normalmente para a próxima rodada (a não ser que seja a última, onde o impostor vence).
* **Identificação de vitória ou derrota:** Tratada em `checkImpostorOutcome`. O Impostor vence se chegar ao fim da última rodada sem ser eliminado, ou se houver um empate/não eliminação na rodada final. A Tripulação (crew) vence se o `eliminatedId` for o ID do Impostor.
* **Persistência do resultado:** Transação engloba a inserção no `RoundResult`, atualização da `Session.status` e criação de `SessionResult`. Os jogadores eliminados recebem o status de `"spectator"`.
* **Atualização de pontuação e estatísticas:** É acionada fora da transação principal, via chamada a `safeRecordMatch(() => recordImpostorSessionMatch(...))`.
* **Divergência entre resultado salvo e resultado exibido:** O `getImpostorView` perde a flag `isImpostor` quando `session.status === "completed"` (pois verifica `status === "active"`), mas a função `maskThemeTitleForViewer` trata isso corretamente liberando a string caso `roundStatus === "completed"`. Portanto, a exibição está segura.
* **Refresh durante votação ou resultado:** Recupera corretamente o estado atual (view-state e vote-state baseados no `status` da rodada).

---

## 2. Vulnerabilidades e Problemas Encontrados

### Problema 1: Falta de Autorização na API de Votação (Voto Forjado)
* **Severidade:** Alta
* **Cenário de reprodução:** Um usuário mal-intencionado descobre o `participantId` de outro jogador (presente nos payloads de view-state) e envia um request `POST /api/sessions/[code]/vote` passando o ID do alvo como se fosse o remetente, injetando os votos alheios.
* **Comportamento atual:** O endpoint lê o `participantId` puramente do corpo (`body.participantId`) e o envia para `castImpostorVote`, sem cruzar com `guestToken` do cookie ou sessão do `next-auth`.
* **Comportamento esperado:** A API deve validar a identidade do chamador via auth ou token de visitante, atestando que o usuário que dispara o request é o dono do `participantId` fornecido.
* **Causa:** O endpoint `vote/route.ts` confia cegamente nos parâmetros vindos da requisição no modo impostor, repassando para o serviço de domínio sem a etapa de `assertParticipant` ou similar.
* **Impacto:** Quebra total de integridade e confidencialidade. Alguém pode esgotar a votação de todos a favor de alguém.
* **Arquivos envolvidos:** `app/api/sessions/[code]/vote/route.ts`, `lib/impostor-session.ts`.
* **Sugestão de correção:** No `POST` da rota, exigir o request (para cookies), recuperar a identidade atual (usuário autenticado e/ou guest) e verificar se o `participantId` passado pertence a quem está invocando (idealmente, reaproveitando funções seguras de `lib/session-membership`).

### Problema 2: Entrada de Novo Participante em Jogo Ativo (Soft-lock)
* **Severidade:** Média/Alta
* **Cenário de reprodução:** A sala atinge 4 jogadores, o host inicia a partida (estado `"active"`). Um 5º jogador resolve entrar com o link (entra pelo `join`).
* **Comportamento atual:** A API `join` o insere. Como o status inicial não é `"spectator"`, ele entra na contagem de `activeParticipants` (`getPlayers`). Ao tentar encerrar a fase de `"voting"`, o `advanceImpostorSession` validará `if (roundFull.votes.length < players.length) throw new Error(...)`. Como esse 5º membro não faz ideia do que está acontecendo (e não tem `seedPicks` gerados), ele não consegue votar e impede que os votos fechem a contagem.
* **Comportamento esperado:** Jogadores que entram numa sessão onde o status já não é mais `"setup"` devem entrar restritamente como `"spectator"` (espectadores).
* **Causa:** O processo de junção à sala (provavelmente em `lib/session-membership.ts`) não verifica se `session.gameMode === "impostor" && session.status !== "setup"` antes de alocar um assento ativo ao entrante.
* **Impacto:** Trava permanentemente o jogo da sala. O criador não consegue concluir a rodada, exigindo que o jogador seja expulso para prosseguir.
* **Arquivos envolvidos:** `lib/impostor-session.ts` (na validação de avanço) e no handler de `join` genérico da sala.
* **Sugestão de correção:** Proibir entrada como jogador ativo quando o status não for `"setup"`, inserindo forçosamente como spectator.

### Problema 3: Jogador Desconectando ou Abandonando a Partida (Soft-lock de Votos)
* **Severidade:** Média
* **Cenário de reprodução:** Na fase de votação, um jogador simplesmente fecha o navegador.
* **Comportamento atual:** A aplicação não detecta a desconexão a nível de WebSocket/Polling para remover da contagem de `activeParticipants`. A trava de totalização (`votes.length < players.length`) nunca é atingida.
* **Comportamento esperado:** O botão do Creator de "encerrar votação e ver resultado" deve poder prosseguir sem necessitar de 100% dos votos se ele tomar essa decisão (forçar a barra de tempo), ou deve haver um timeout.
* **Causa:** Acoplamento estrito entre quantidade de membros no banco e a totalidade obrigatória de votos para invocar o transicional em `advanceImpostorSession`.
* **Impacto:** Jogo travado.
* **Arquivos envolvidos:** `lib/impostor-session.ts`
* **Sugestão de correção:** Introduzir um timer (backend ou param via autorização do creator) ou alterar a lógica de `advanceImpostorSession` para que o creator possa forçar o pulo se julgar que o usuário caiu.

### Problema 4: Falta de Lock Atômico no Encerramento de Partida (Race Condition)
* **Severidade:** Média/Alta
* **Cenário de reprodução:** O último voto entra. O Creator aperta o botão para avançar (transacionar para resultado) duas vezes muito rápido (ou lentidão de rede causa duplicidade).
* **Comportamento atual:** O `advanceImpostorSession` lê o `sessionFull` do banco de fora da transação. As duas threads veem `status === "voting"`. Ambas executam `resolveElimination`, ambas atualizam a tabela `Round`, criam dois `RoundResult` ou sobrescrevem, e então incrementam para a próxima rodada gerando um efeito dominó problemático de `seedPicks` gerados duplamente ou pulo de rodada prematuro. Ademais, `safeRecordMatch` disparará duas vezes.
* **Comportamento esperado:** O método só deve processar a transição uma única vez.
* **Causa:** As leituras de estado ocorrem sem `SELECT FOR UPDATE` antes do bloco `$transaction`.
* **Impacto:** Possível corrupção da numeração da rodada corrente e gravação dupla do recorde de vitória/derrota na conta dos participantes.
* **Arquivos envolvidos:** `lib/impostor-session.ts`
* **Sugestão de correção:** Fazer a checagem do status da rodada de maneira atômica ou ler a rodada usando um lock. Como alternativa de aplicação, validar se já não existe o registro de resultado gerado para evitar idempotência falha.
