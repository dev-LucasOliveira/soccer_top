# Auditoria de Sincronização e Polling — Modo Impostor

Esta auditoria foca na forma como o frontend mantém o estado do jogo atualizado (polling, reconnect, falhas de rede) no modo Impostor, analisando os componentes do cliente sem modificar o código de produção.

## 1. Condição de Corrida (Race Condition) no Polling
- **Severidade:** Alta
- **Sequência:**
  1. Conexão lenta faz com que a requisição de polling `A` demore a responder.
  2. O `setInterval` de 5 segundos dispara a requisição `B`, que por alguma razão (ex: cache ou rota mais rápida) responde rápido e atualiza a interface para uma nova fase.
  3. A requisição `A` finalmente responde com dados antigos.
  4. O estado novo é sobrescrito pelo estado antigo.
- **Causa Técnica:** Uso de `fetch` bruto dentro de `setInterval` sem um `AbortController` para cancelar requisições em andamento quando uma nova começa, e falta de validação temporal do estado.
- **Arquivos Envolvidos:** `components/impostor-reveal-view.tsx`, `components/impostor-pick-view.tsx`, `components/impostor-vote-view.tsx`, `components/session-status-view.tsx`, `components/impostor-phase-controls.tsx`.
- **Impacto:** Jogadores veem a tela pular para a próxima fase e depois voltar para a fase anterior (efeito "borracha"). O jogador pode ficar preso em uma tela antiga e enviar comandos inválidos.
- **Sugestão de Correção:** Utilizar uma biblioteca dedicada (como SWR ou React Query) que lidam nativamente com condições de corrida, ou implementar um `AbortController` associado ao ciclo de vida do `useEffect` / controle de requisições ativas.

## 2. Transições Automáticas Concorrentes e Requests Redundantes
- **Severidade:** Média
- **Sequência:**
  1. O polling detecta que a fase mudou (`state.roundStatus !== "reveal"`).
  2. O `useEffect` dispara uma nova requisição `fetch('/api/sessions/...')` para obter o objeto de sessão completo e decidir a rota.
  3. Antes dessa requisição extra terminar, o `setInterval` dispara novamente.
  4. A requisição termina e chama `router.push()`. O componente inicia a desmontagem, mas as requisições em andamento ainda tentam atualizar o estado.
- **Causa Técnica:** A lógica de transição de fase dispara um request extra (não abortável) enquanto o polling original não é pausado.
- **Arquivos Envolvidos:** `components/impostor-reveal-view.tsx` (linhas 41-52), `components/impostor-pick-view.tsx` (linhas 90-102), `components/impostor-phase-controls.tsx`.
- **Impacto:** Requisições duplicadas desnecessárias sobrecarregando o servidor e risco de múltiplas chamadas a `router.push()` gerando transições inconsistentes na navegação do Next.js.
- **Sugestão de Correção:** Usar um estado `isNavigating` para travar novos pollings durante a transição. Idealmente, a resposta da API do modo Impostor já deveria retornar informações suficientes para gerar a rota (`buildParticipantPath`) sem precisar de um fetch adicional da sessão inteira.

## 3. Dados Desatualizados ao Retornar da Suspensão (Falta de Revalidação de Foco)
- **Severidade:** Média
- **Sequência:**
  1. O jogador bloqueia a tela do celular ou muda de aba.
  2. O navegador suspende ou estrangula (throttle) o `setInterval`.
  3. O jogo progride pelo criador ou por timeout no servidor.
  4. O jogador volta para a aba após minutos.
  5. A interface exibe o estado antigo (em cache na memória) por até 5 segundos até que o próximo ciclo do `setInterval` acorde e resolva.
- **Causa Técnica:** O mecanismo atual depende puramente do relógio (`setInterval`). Não há escuta de eventos de `visibilitychange` ou `focus` na janela (window).
- **Arquivos Envolvidos:** Todos os componentes de polling do cliente.
- **Impacto:** O jogador toma decisões erradas baseado em um estado que já mudou, ou acha que o jogo travou, forçando um refresh manual da página.
- **Sugestão de Correção:** Adicionar event listeners (`focus`, `visibilitychange`) para forçar o `fetchState` imediatamente quando a aba se tornar visível, ou adotar SWR com `revalidateOnFocus: true`.

## 4. Falhas Silenciosas e Estado Fantasma em Queda de Rede
- **Severidade:** Baixa / Média
- **Sequência:**
  1. Jogador carrega o componente com sucesso.
  2. Conexão de rede cai (Wi-Fi desliga, entra no túnel).
  3. O `setInterval` executa, o `fetch` falha.
  4. O `catch` no interval (`fetchState().catch(() => undefined)`) ignora o erro silenciosamente.
  5. O estado visual permanece intacto sugerindo que a partida aguarda outros jogadores.
- **Causa Técnica:** O tratamento de erro no `setInterval` não atualiza o estado de erro visual (em alguns casos engole a exception retornando undefined) nem marca os dados atuais como possivelmente obsoletos (stale).
- **Arquivos Envolvidos:** `components/impostor-reveal-view.tsx`, `components/impostor-pick-view.tsx`, `components/impostor-vote-view.tsx`, `components/impostor-phase-controls.tsx`.
- **Impacto:** O jogador acha que a partida está fluindo, mas na verdade está desconectado. Apenas descobrirá o erro ao tentar submeter uma ação e levar um timeout da mutation.
- **Sugestão de Correção:** Exibir um indicador de "Reconectando..." ou de "Conexão perdida" quando requisições em background falharem, alertando o usuário sobre o atraso.

## 5. Updates em Componentes Desmontados
- **Severidade:** Baixa
- **Sequência:**
  1. O componente inicia uma chamada assíncrona (`fetchState`).
  2. O jogador clica em um botão para sair ou o router avança a página.
  3. O componente é desmontado.
  4. A chamada resolve e chama `setState` ou `setError`.
- **Causa Técnica:** Falta de flag (`isMounted`) ou `AbortController` na rotina de cleanup do `useEffect`.
- **Arquivos Envolvidos:** Todos os componentes de polling.
- **Impacto:** Warnings do React no console (dependendo da versão) e pequeno desperdício de memória / processamento no cliente.
- **Sugestão de Correção:** No `return` do `useEffect`, chamar `.abort()` em um `AbortController` cujos signals foram passados para os `fetch`.
