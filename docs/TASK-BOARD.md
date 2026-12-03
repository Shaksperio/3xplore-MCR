# Quadro de tarefas — 3xplore-MCR

Atualizado: 2026-12-03. Branch de documentação: `docs/master-plan-alignment`.

## Em andamento

- [S-001] Auditoria técnica e correção da fronteira entre expansão procedural e evento cosmológico — dono: ChatGPT/Codex — branch: `fix/gate-mcr-cosmic-events-v2` — arquivos: `src/game/expansion/autonomousExpansion64.ts`, `src/game/expansion/expansion.test.ts`, `src/App.tsx`, `src/game/space/keplerianPhysics.ts` — estado: [em andamento] removido o disparo automático de Super Blast; CI e validação de testes pendentes.
- [S-002] CI e runner de testes — dono: ChatGPT/Codex — branch: `fix/gate-mcr-cosmic-events-v2` — arquivos: `package.json`, `.github/workflows/ci.yml` — estado: [em andamento] script `npm test` e workflow adicionados; primeira CI: instalação passou após alinhar `esbuild ^0.28.2`; 11/12 testes passaram e o teste de catálogo estava com contagem antiga (168 vs 172 = 16 nomeados + 156 procedurais); expectativa corrigida na PR #3; segunda execução identificou comparação entre índices diferentes (171 vs 167), corrigida; terceira execução revelou expectativa antiga de 3 galáxias satélites, enquanto o catálogo atual contém 4; teste alinhado para 4; última execução também mostrou que um objeto nomeado recém-adicionado intercepta o raio antes do alvo procedural antigo; teste de ray-cone agora isola o alvo para validar a função em si; 12/12 testes passaram; TypeScript encontrou dois pontos de narrowing em probe/ship e um import de contratos orbital incorreto; correções aplicadas, CI de confirmação pendente.

## Pendentes

- [S-002] Adicionar CI e runner de testes sem alterar comportamento de runtime.
- [S-003] Auditar determinismo/identidade e reconstrução hierárquica.
- [S-004] Auditar física orbital e proveniência dos dados astrofísicos.
- [S-005] Auditar geração planetária, terreno, desempenho e streaming.
- [S-006] Definir contratos de integração com Tomas-Cat sem duplicar Cowila ou save.
- [S-007] Implementar/validar geração sob demanda, cache e LOD após auditoria.
- [S-008] Formalizar GTC/BBT e geometria multiversal somente após resolução das pendências MCR.

## Regras

Antes de assumir uma tarefa, conferir branches/PRs e registrar dono, branch e reserva de arquivos. Uma tarefa não libera arquivos reservados por outra pessoa. Atualizar estado e evidência após cada entrega.