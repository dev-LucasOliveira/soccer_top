# Auditoria: Início do Jogo e Segredos (Modo Impostor)

Esta auditoria foca na transição do Lobby para a Partida e na distribuição/acesso a informações ocultas no modo Impostor, investigando pontos críticos de segurança, regras de domínio e possíveis dessincronizações.

## 1. Vazamento do Tema pelo Atributo "filters" no Polling da Sala
* **Severidade**: Alta
* **Cenário de reprodução**: Um jogador entra na partida no papel de Impostor. Ao ser redirecionado para a tela ativa, ele abre a aba de _Network_ no DevTools ou inspeciona o payload retornado continuamente pelo `GET /api/sessions/[code]`.
* **Causa**: Ao formatar a resposta na rota principal, a função utiliza `maskImpostorRoundTitleForList` e `maskImpostorRoundTitleForViewer` para ocultar corretamente o `title` das rodadas. Porém, ela mapeia e serializa o objeto serializando também a chave `filters` no objeto da rodada (`currentRound?.filters ?? {}` e dentro do array `rounds`). A função `buildRoundImpostorFilters` na criação da rodada guarda explicitamente o ID do tema em JSON: `{"impostorThemeId": "id-do-tema"}`.
* **Impacto**: O impostor recebe o ID do tema em clear-text dentro de `filters` e pode facilmente descobrir o tema atual consumindo isso, destruindo a premissa de desinformação base do modo.
* **Arquivos envolvidos**: 
  - `app/api/sessions/[code]/route.ts`
  - `lib/round.ts` (`toRoundSummary` e `toCurrentRound`)
* **Sugestão de correção**: Filtrar e sanitizar a propriedade `filters` no serializador de rodadas (`toRoundSummary`) caso a sala seja do modo Impostor e a rodada não esteja `completed`, removendo a chave `impostorThemeId`.

## 2. Insecure Direct Object Reference (IDOR) na Visualização do Impostor
* **Severidade**: Crítica
* **Cenário de reprodução**: Um Tripulante usa o DevTools para capturar a resposta do `GET /api/sessions/[code]`, listando os `participantId`s de todos os membros da sala. Ele então forja requisições para `GET /api/sessions/[code]/impostor?participantId=<ID_DE_OUTRO_JOGADOR>`.
* **Causa**: A rota `/impostor/route.ts` consome o `participantId` exclusivamente da _query string_ e o repassa para `getImpostorView` sem fazer qualquer validação se o usuário requisitante logado ou detentor de token de convidado (_guestToken_) possui de fato autorização e titularidade sobre aquele ID.
* **Impacto**: 
  - **Identificação do Impostor**: Um tripulante descobre em segundos quem é o impostor ao iterar a request sobre todos os IDs até achar um cuja resposta retorne `isImpostor: true` (ou cujo `themeTitle` seja mascarado).
  - **Acesso ao Tema**: O impostor real pode passar o ID de um tripulante, enganar o servidor assumindo o view-state dele e receber de volta o `themeTitle` real não ofuscado.
* **Arquivos envolvidos**: 
  - `app/api/sessions/[code]/impostor/route.ts`
* **Sugestão de correção**: Adicionar as validações de contexto do usuário (como `getCurrentParticipant` usando o cookie/token) para que a rota retorne erro HTTP 403 (Forbidden) se o usuário não for o dono genuíno do `participantId` fornecido na query.

## 3. Vazamento Indireto do Tema através dos "Seed Picks" (Dicas)
* **Severidade**: Alta
* **Cenário de reprodução**: Durante a fase `"reveal"` ou `"voting"`, o impostor acompanha as telas onde os votos e escolhas são abertos aos participantes. 
* **Causa**: Quando o jogo se inicia (`startImpostorGame`), as `"seededPicks"` associadas intimamente àquele tema oculto são injetadas nativamente como escolhas (`Pick`) para os participantes na 1ª rodada. Quando a rodada avança, as flags de visualização no `getImpostorView` acionam `showAllLists = true`, retransmitindo todo o conjunto `picks` formatados de volta para os clientes.
* **Impacto**: Mesmo que o título permaneça oculto para o impostor (mascarado para "Rodada 1"), ele olhará a lista de cartas reveladas da rodada. Ao ver cartas emblemáticas já semeadas, ele conseguirá, por contexto, inferir o tema (por exemplo: ao ver "Rogério Ceni" e "Marcos" semeados como dicas, é óbvio deduzir que o tema trata de Goleiros Brasileiros, etc).
* **Arquivos envolvidos**: 
  - `lib/impostor-session.ts` (retorno `picks` em `participantLists`)
* **Sugestão de correção**: Garantir que as informações provenientes exclusivamente de "Seed Picks" não sejam enviadas pela rede para os participantes cujo status não permita inferir o tema antecipadamente, ou ocultar as cartas semeadas da UI visualizada pelo impostor.

## 4. Condição de Corrida (Race Condition) ao Iniciar a Partida Duplamente
* **Severidade**: Média
* **Cenário de reprodução**: O Host da sala clica rapidamente (duplo-clique) no botão de Iniciar, ou a instabilidade da rede causa envio simultâneo de multiplos requets `POST /api/sessions/[code]/advance`.
* **Causa**: A proteção nos endpoints de início de jogo confere se `session.status === "setup"` no nível da aplicação, após uma leitura estática. Todavia, a mutação da inicialização da sessão de `setup` para `active` (`startImpostorGame`) ocorre dentro de um bloco transacional (`prisma.$transaction`) que faz a leitura prévia fora da restrição de concorrência e finaliza com um _update_ incondicional sem verificar novamente o status ou travar os registros (Pessimistic Lock/Compare-and-Swap).
* **Impacto**: Dois ou mais requests validam simultaneamente como permitidos e rodam suas transações em paralelo. Como o processo inclui excluir rodadas antigas (`tx.round.deleteMany`), pode ocorrer de a primeira thread montar e inserir as rodadas ativas e a segunda thread limpá-las segundos depois para reinserir outras novas. Isso criará atrasos, desbalanceamento dos IDs (picks) e dessincronização bizarra caso um cliente atualize a página no meio da contenção.
* **Arquivos envolvidos**: 
  - `lib/impostor-session.ts` (especialmente `startImpostorGame` e `advanceImpostorSession`)
* **Sugestão de correção**: Converter o update final de sessão num _update condicional_ atômico: usar na query de `tx.session.updateMany` a cláusula `where: { id: session.id, status: 'setup' }` para efetivar a ida a `active` e lançar um erro transacional caso nada seja afetado, forçando o lock lógico de transição.

## 5. Permanência de Estado em Falhas de Conectividade (Jogadores Fantasmas)
* **Severidade**: Baixa
* **Cenário de reprodução**: Um jogador sai/fecha a aba exatamente na fase de contagem para início. 
* **Causa**: A requisição de start constrói os dados (`roundCreates`, `seededPicks`, sorteio do Impostor) listando rigidamente os `participants` atuais antes da transação. Se durante ou logo após a transação o participante for removido do jogo (ou ficar timeout), a rodada exige que *todos* os presentes em `session.participants` completem suas ações ("open" -> "reveal") para avançar. 
* **Impacto**: Apesar das validações de início estarem ok (ex: `>= MIN_IMPOSTOR_PLAYERS`), faltam estratégias robustas de *rollback* ou manipulação tolerante a falhas (ex. ignorar "confirmed" check para membros inativos) num round que exija sincronia perfeita. Se o Impostor for quem saiu, as regras de pontuação na fase de `"voting"` em `checkImpostorOutcome` precisarão lidar com elevação abrupta do impasse, algo dependente unicamente do encerramento pelo Host.
* **Arquivos envolvidos**: 
  - `lib/impostor-session.ts`
* **Sugestão de correção**: Manter uma verificação rigorosa nos _advances_ sequentes e garantir que desconexões limpem jogadores com segurança sem obstruir as contagens necessárias da rodada.
