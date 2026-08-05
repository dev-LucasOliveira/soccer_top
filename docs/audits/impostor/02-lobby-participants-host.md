# Auditoria de Lobby, Participantes e Host (Modo Impostor)

Este relatório compila os achados na lógica de entrada e controle do modo Impostor, analisando as fronteiras de sessão, participantes e permissões de criador (host). 

Nenhum código de produção foi alterado para esta auditoria.

## Problemas Identificados

### Problema 1: Race Condition no Início Múltiplo da Partida (Início Simultâneo)
- **Severidade:** Alta
- **Cenário para reproduzir:** O criador (host) clica duas vezes no botão de iniciar partida rapidamente, ou envia duas requisições simultâneas para `POST /api/sessions/[code]/advance` quando a sala está no lobby (estado `"setup"`).
- **Comportamento atual:** Ambas as requisições consultam o estado via `assertCreator` fora da transação principal, enxergando a sessão como `"setup"`. Ambas invocam `startImpostorGame`, deletam as rodadas (já inexistentes ou recém-criadas) e criam 3 novas rodadas. Isso causa retrabalho no banco, podendo sobrescrever o `impostorParticipantId` e gerar desassociação de chaves estrangeiras caso o primeiro commit gere registros usados por requisições de clientes que fazem polling no intervalo.
- **Comportamento esperado:** A transição de `"setup"` para `"active"` deve ser garantida por concorrência otimista (ex. Update atômico do status) e rejeitar imediatamente o segundo request (idempotência).
- **Causa provável:** Vulnerabilidade TOCTOU (Time of Check to Time of Use). A checagem `if (session.status !== "setup")` está fora do `$transaction`.
- **Arquivos e funções envolvidos:** `lib/impostor-session.ts` (`startImpostorGame`, `advanceImpostorSession`).
- **Sugestão de correção:** Mover a verificação do estado para dentro da transação do Prisma, ou alterar a query de update da Session para incluir um predicado de segurança: `where: { id: session.id, status: "setup" }`.

### Problema 2: Entrada de Participante Durante Inicialização da Partida
- **Severidade:** Média
- **Cenário para reproduzir:** O host inicia a partida via `/advance`. Simultaneamente, um Participante B envia o request de `/join`.
- **Comportamento atual:** A query `getPlayers(session.participants)` no início do `startImpostorGame` não captura o Participante B (já que seu insert ainda não ocorreu). A rotina de iniciar sala avança criando as rodadas e os `seedPicks` (para os players capturados). O Participante B consegue entrar na sala (recebendo status `"building"`), mas não terá registros de `Pick` criados pela função `createRoundSeedPicks`. Na interface da rodada, ele pode ver bugs nas escolhas.
- **Comportamento esperado:** O join paralelo deve ser travado ou forçado como espectador, ou a lista de players deve ser obtida dentro da mesma transação que constrói a rodada.
- **Causa provável:** Não há bloqueio/trava entre a rota de join e a rotina isolada de setup. A rota `/join` verifica os players e limites fora de contexto transacional restrito.
- **Arquivos e funções envolvidos:** `lib/impostor-session.ts` (`startImpostorGame`) e `app/api/sessions/[code]/join/route.ts`.
- **Sugestão de correção:** Ler a lista final de participantes (via `tx.participant.findMany`) apenas *dentro* do `prisma.$transaction` do `startImpostorGame` antes de gerar os seeds.

### Problema 3: Falta de Mecanismo de Transferência de Host (Abandono de Sala)
- **Severidade:** Alta
- **Cenário para reproduzir:** O criador (host) limpa seu localStorage (perdendo o guestToken) ou perde permanentemente a conexão, ficando preso sem poder retornar na mesma identidade.
- **Comportamento atual:** Ninguém mais consegue avançar a sala ou iniciar a partida. O endpoint `/remove-participant` (se algum backend interno tentasse varrer inativos) também possui hardcode rejeitando a saída do criador: `"Não é possível remover o criador da sala"`.
- **Comportamento esperado:** Permitir transferência manual do papel de criador para outro participante ou instituir eleição automática para o jogador mais antigo caso o host saia/demore.
- **Causa provável:** Ausência de regras de re-eleição. `Session.creatorParticipantId` é inalterável no fluxo normal após o POST initial de setup.
- **Arquivos e funções envolvidos:** `lib/session-moderation.ts` (`validateRemoveSessionParticipant`), banco de dados (`Session`).
- **Sugestão de correção:** Criar endpoint `POST /transfer-host` ou permitir que o próprio Host desista de seu status. Se o host for removido por inatividade, um script de moderação deve eleger o `Participant` com menor `joinedAt` e salvar na `Session`.

### Problema 4: Participantes com Nomes Duplicados
- **Severidade:** Baixa
- **Cenário para reproduzir:** O Participante A se junta à sala com nome "Lucas". O Participante B ingressa também usando "Lucas".
- **Comportamento atual:** Ambos são inseridos normalmente na sala.
- **Comportamento esperado:** Para evitar confusão durante as fases vitais do Impostor (ex. fase de votação `"voting"` em quem é o impostor), os nomes na sala devem ser únicos ou diferenciados.
- **Causa provável:** Nenhuma validação na rota `/join` a respeito de duplicidade de `displayName` entre membros da sala.
- **Arquivos e funções envolvidos:** `app/api/sessions/[code]/join/route.ts`.
- **Sugestão de correção:** Verificar `session.participants.find(p => p.displayName === resolvedDisplayName)` na rota de join e acrescentar um sufixo ao nome (ex. "Lucas (1)") silenciosamente, ou barrar a entrada com status 400 alertando para escolher outro apelido.

### Problema 5: Erro de API 500 no Clique Duplo do Join (Race Condition no Guest Token)
- **Severidade:** Baixa
- **Cenário para reproduzir:** Um usuário com lag de rede clica duas vezes no botão de Entrar na sala, submetendo os dois payloads de join em paralelo contendo o mesmo `guestToken`.
- **Comportamento atual:** A primeira thread avança e cadastra. A segunda thread passa a condicional em memória e choca-se no `prisma.participant.create` devido à Constraint `@@unique([sessionId, guestToken])`. O Prisma estoura um código de falha de Constraint P2002. A API engole a exceção e devolve `NextResponse.json({ error: "Erro ao entrar na sala" }, { status: 500 })`.
- **Comportamento esperado:** A segunda chamada deveria reconhecer a duplicidade graciosamente e devolver `alreadyJoined: true` ou um erro 409 limpo que o frontend consiga ignorar, já que o resultado (entrar) foi efetivado.
- **Causa provável:** O bloco try/catch captura todos os erros e lança um 500 caso não seja P2022. O Prisma levanta `P2002` em conflito de unique.
- **Arquivos e funções envolvidos:** `app/api/sessions/[code]/join/route.ts`.
- **Sugestão de correção:** Ao capturar `P2002`, consultar novamente o `guestToken` recém cadastrado na tabela e retornar os dados do participante (acting idêntico ao fluxo de reconnect do early check).
