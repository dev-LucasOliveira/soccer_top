# Auditoria: Encerramento de Rodada e Continuidade no Modo Impostor

Esta auditoria foca na transição de estados ao final das rodadas, reinício da sessão (restart) e retorno ao lobby no modo Impostor, investigando se a experiência dos jogadores é mantida íntegra, sem vazamento de dados e sem falhas de sincronização.

## 1. Transição Imediata Pulando a Tela de Resultado (Skipping result screen)

- **Severidade:** Alta
- **Cenário de reprodução:**
  1. A partida está na fase de votação e todos os participantes votam.
  2. O host clica em "Encerrar rodada" (que chama a `advanceImpostorSession`).
  3. A rodada atual tem seu status atualizado para `"completed"`, mas, na mesma transação, a próxima rodada tem o status mudado para `"open"` e o `currentRoundNumber` da sessão avança para o da nova rodada.
- **Causa provável:** O método `advanceImpostorSession` (em `lib/impostor-session.ts`) condensa o encerramento da rodada e a inicialização da próxima no mesmo fluxo. O utilitário `getActiveImpostorRound` prioriza rodadas com status `"open"`. Assim, os clientes pulam imediatamente para a fase de escolha de cartas (`/pick`) da rodada seguinte.
- **Impacto:** Os jogadores (incluindo o host) não conseguem ver quem foi eliminado na rodada anterior ou se houve empate. O início abrupto de uma nova rodada antes de todos receberem o resultado causa extrema confusão e quebra a experiência do jogo.
- **Arquivos envolvidos:** `lib/impostor-session.ts`, `lib/session-info.ts`, `lib/round.ts`.
- **Sugestão de correção:** Separar o fluxo de avanço. Quando a rodada estiver em `"voting"`, avançar apenas o status da rodada atual para `"completed"`. Exigir uma nova ação do host (quando o status for `"completed"`) para efetivamente inicializar a próxima rodada (definir como `"open"`, criar os *seed picks* e avançar o `currentRoundNumber`). Atualizar o `getImpostorAdvanceAction` para suportar essa etapa extra.

## 2. Registros Duplicados por Race Condition no Avanço de Rodada

- **Severidade:** Média
- **Cenário de reprodução:**
  1. Durante a fase de votação (com todos os votos registrados), o host dispara a ação de avanço múltiplas vezes simultaneamente (ex.: double-click ou rede lenta causando retentativas).
- **Causa provável:** O `advanceImpostorSession` não valida otimisticamente a transição de estado da rodada. Dois requests simultâneos lêem o status `"voting"`, calculam a eliminação e tentam atualizar a rodada para `"completed"`. Ambos executarão a função `createRoundSeedPicks` para a próxima rodada. Como o `createMany` não possui `upsert`, os registros de *seed picks* são duplicados.
- **Impacto:** Geração de registros órfãos/duplicados no banco de dados para a tabela `Pick`. Isso corrompe a exibição no frontend (via `aggregateParticipantPicks`), podendo mostrar cartas duplicadas ou dados inconsistentes.
- **Arquivos envolvidos:** `lib/impostor-session.ts` (métodos `advanceImpostorSession` e `createRoundSeedPicks`).
- **Sugestão de correção:** Adicionar uma trava otimista na atualização do Prisma, por exemplo: `tx.round.update({ where: { id: roundFull.id, status: "voting" }, data: { status: "completed" } })`. Se a atualização não encontrar registros (porque o status já mudou na outra transação), lançar um erro e abortar o processamento.

## 3. Perda da Identidade do Impostor na Tela de Resultado (isImpostor === false)

- **Severidade:** Baixa
- **Cenário de reprodução:**
  1. A partida chega à rodada final ou o impostor é eliminado (encerrando a sessão).
  2. O status da sessão vai para `"completed"`.
  3. O cliente do impostor faz polling e chama a rota que invoca `getImpostorView`.
- **Causa provável:** Na função `getImpostorView`, a flag `isImpostor` é avaliada como:
  `session.status === "active" && session.impostorParticipantId === participantId;`
  Ao completar a sessão, essa verificação retorna `false`.
- **Impacto:** Embora o mascaramento do tema final funcione (pois `canImpostorSeeRoundTheme` retorna verdadeiro se `isImpostor` for falso ou o status for completado), qualquer lógica na UI que dependa de `getImpostorView.isImpostor` para informar o papel do jogador falhará. Ele passará a ser tratado como tripulante pelo payload de visualização da rodada final. A tela principal de resultados se baseia no `ImpostorSessionResult` (onde a identidade é preservada), mitigando falhas maiores, mas gera inconsistência no payload ativo.
- **Arquivos envolvidos:** `lib/impostor-session.ts`.
- **Sugestão de correção:** Remover a restrição `session.status === "active"` ao definir a constante `isImpostor` em `getImpostorView`. A identidade do impostor persiste mesmo na fase de conclusão (`completed`).

## 4. Host Desconectado/Saindo no Resultado e Reinícios

- **Severidade:** Baixa
- **Cenário de reprodução:** A sessão finaliza, vai para a tela de resultados e o host fecha a aba sem criar uma conta ou perde o token.
- **Causa provável:** As ações exclusivas do host (reiniciar a partida via `restartImpostorSession` ou retornar ao lobby via `returnSessionToLobby`) validam restritamente o `creatorParticipantId`. Não há fluxo de migração de host.
- **Impacto:** A sessão fica num estado `"completed"` e torna-se impossível de ser reiniciada, obrigando os jogadores a criarem uma nova sala. Contudo, isso é um comportamento padrão herdado do modelo de sessões do sistema e não um vazamento de estado específico do Impostor.
- **Arquivos envolvidos:** `lib/session.ts`, `lib/impostor-session.ts`.
- **Sugestão de correção:** Aceitável de acordo com as regras atuais do domínio. Para o futuro, considerar mecanismo de expiração automática para lobby se o host abandonar.

## 5. Avaliação Geral dos Processos de Reinício e Lobby

A auditoria confirmou que:
- **Restart Completo (`restartImpostorSession`):** Limpa corretamente os `impostorParticipantId` e `impostorThemeId`, deleta rodadas e resultados pregressos via `$transaction` (removendo `Pick`s e `Vote`s por cascata implícita no esquema), e retorna os participantes ao estado de "building". Não há vazamento de dados de rodada anterior para a próxima partida.
- **Retorno ao Lobby (`returnSessionToLobby`):** Reverte a sala perfeitamente, anulando temas e configurações específicas, impedindo que outro modo seja iniciado carregando lixo do modo Impostor.

---
**Conclusão:** O sistema cuida bem da higienização dos dados nas transições macro (Restart/Lobby). A vulnerabilidade mais crítica encontra-se na passagem veloz entre a fase de votação e o início da próxima rodada (Problema 1), que oblitera a experiência dos jogadores ao impedir a visualização das consequências da votação.
