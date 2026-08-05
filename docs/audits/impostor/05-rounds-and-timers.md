# Auditoria: Andamento das Rodadas e Timers (Modo Impostor)

## Resumo Executivo

Diferente de outros modos (Duelo, Ranking, Lista Secreta), o **Modo Impostor não possui nenhum sistema de timers implementado no backend**. Não há `setTimeout`, verificação de tempo limite (`pickTimeLimitSeconds`), rotas de `/timeout` ou automações de transição de fase baseadas em tempo. Todas as transições dependem inteiramente de **ações manuais do host** via rota `/advance`.

Por causa disso, muitos dos pontos de investigação solicitados (como "diferença de relógio", "atraso de rede no timer", "timer após refresh") não se aplicam ao modo Impostor em seu estado atual, pois não existe estado temporal associado à rodada.

Abaixo estão detalhados os problemas encontrados baseados na ausência de timers e potenciais *race conditions* nas transições manuais e submissões.

---

## 1. Bloqueio Completo da Sessão (Host Ausente)
- **Severidade**: Crítica
- **Cenário de reprodução**: O criador da sala (Host) fecha a aba ou perde a conexão enquanto o jogo está em andamento (por exemplo, após todos escolherem suas cartas ou votarem).
- **Comportamento atual**: A partida fica paralisada. Como não há transições automáticas (timers) e a rota `/advance` exige a assinatura do host (`assertCreator`), nenhum outro jogador consegue prosseguir para a próxima rodada ou finalizar o jogo. ("Estados onde ninguém consegue avançar").
- **Causa provável**: Dependência exclusiva da ação manual do host somada à ausência de mecanismos de delegação de host ou avanço automático pós-timeout.
- **Arquivos e funções envolvidos**:
  - `lib/impostor-session.ts` (`advanceImpostorSession`)
  - `lib/creator-auth.ts` (`assertCreator`)
- **Sugestão de correção**: Implementar um sistema de timer semelhante aos outros modos (ex: usando `isTurnExpired` e uma rota `/timeout`) ou adicionar um mecanismo de delegação de host caso o host fique inativo.

## 2. Bloqueio por Jogador Inativo (Falta de Timer na Rodada)
- **Severidade**: Alta
- **Cenário de reprodução**: Um jogador qualquer (não host) perde a conexão durante a fase de `open` (escolha de cartas) ou `voting` (votação).
- **Comportamento atual**: Como o host só pode avançar a fase "open" quando `allConfirmed` é verdadeiro e a fase "voting" quando todos os jogadores votaram, a sala ficará travada aguardando indefinidamente o jogador ausente.
- **Causa provável**: O modo Impostor ignora o campo `pickTimeLimitSeconds` da `Session` e não executa validação de tempo limite.
- **Arquivos e funções envolvidos**:
  - `lib/impostor-session.ts` (`advanceImpostorSession` - validações de transição)
- **Sugestão de correção**: Integrar `pickTimeLimitSeconds` na criação da sala (`startImpostorGame`) e criar uma rota `/impostor/timeout` que preencha votos/picks aleatórios (ou abstenções) para jogadores inativos cujo tempo expirou.

## 3. Race Condition no Avanço de Rodada (Duplo Clique do Host)
- **Severidade**: Média
- **Cenário de reprodução**: O host clica rapidamente (duplo clique) ou envia múltiplas requisições paralelas para `/api/sessions/[code]/advance` quando a rodada está em fase de votação (`status === "voting"`).
- **Comportamento atual**: O backend lê o mesmo `roundFull.status` em ambas as requisições simultâneas. Ambas executam `resolveElimination`, `checkImpostorOutcome` e gravam os resultados via `prisma.roundResult.upsert` e `prisma.sessionResult.upsert`. Embora o banco não corrompa (devido aos upserts e PKs estritas), a lógica de gravação de métricas (`recordImpostorSessionMatch`) pode ser invocada múltiplas vezes, e operações não idempotentes podem ser processadas em duplicidade.
- **Causa provável**: A checagem de estado em `advanceImpostorSession` não utiliza transações com lock (`SELECT ... FOR UPDATE`) nem versão atômica para garantir que apenas uma requisição altere o estado da rodada de `"voting"` para `"completed"`.
- **Arquivos e funções envolvidos**:
  - `lib/impostor-session.ts` (`advanceImpostorSession` nas condicionais de avanço de estado)
- **Sugestão de correção**: Englobar o ciclo de leitura da rodada e avanço em uma transação `$transaction` ou adicionar uma validação atômica no momento do update (ex: `where: { id: roundFull.id, status: "voting" }`) para garantir que apenas uma transação altere a fase.

## 4. Submissões Duplicadas de Pick e Vote (Mitigadas)
- **Severidade**: Baixa (Já tratada pelo Banco)
- **Cenário de reprodução**: O jogador clica várias vezes rapidamente em votar ou submeter uma carta.
- **Comportamento atual**: O código realiza a leitura na memória (ex: `existingVote = round.votes.find(...)`) sem lock. Requisições paralelas passariam pela validação e tentariam criar o mesmo registro no banco simultaneamente. No entanto, o Prisma disparará um erro de constraint única.
- **Causa provável**: O schema Prisma possui chaves únicas estritas (`@@unique([roundId, voterParticipantId])` para votos e `@@unique([roundId, participantId, rank])` para picks), protegendo efetivamente a integridade.
- **Arquivos e funções envolvidos**:
  - `lib/impostor-session.ts` (`castImpostorVote`, `submitImpostorPick`)
  - `prisma/schema.prisma` (restrições Unique)
- **Sugestão de correção**: A defesa em profundidade já funciona graças às constraints do banco de dados, então o risco é baixo. Idealmente as mutações seriam feitas de forma atômica utilizando `upsert` com `create` restrito, mas não requer mudanças urgentes, já que as exceções atuais mantêm a integridade.

## Conclusões sobre a Ausência de Timers
Devido à falta do timer:
- Não há problemas com relógios fora de sincronia (cliente vs servidor);
- Não há problemas de recálculo em refresh ou atraso de rede nas viradas de fase;
- Transições automáticas e "intervalos em abas inativas" são inexistentes.
A principal falha arquitetural do modo é depender única e exclusivamente da presença e ação do host para todo o progresso do jogo.
