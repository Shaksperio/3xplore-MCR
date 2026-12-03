# Quadro de tarefas — 3xplore-MCR

Atualizado: 2026-12-03. Branch de alinhamento metodológico: `docs/nasa-eyes-methodology-clarification`.

## Em andamento

- [S-001] Corrigir fronteira entre expansão procedural e evento cosmológico MCR — branch: `fix/gate-mcr-cosmic-events-v2` — PR #3 — estado: [em andamento] implementação e CI aprovadas (12/12, TypeScript e build), aguardando integração na sequência PR #1 → PR #3.
- [S-002] Estabelecer CI e runner reproduzível — branch: `docs/master-plan-alignment` — PR #1 — estado: [em andamento] CI validada por run #28, integração na `main` pendente.
- [S-009] Incorporar metodologia NASA Eyes e proveniência de dados no motor espacial — branch: `feat/nasa-mcr-scientific-catalog` — PR #4 — estado: [em andamento] contratos e separação de camadas implementados; 18/18 testes, TypeScript e build aprovados no run #47 (47199685109); aguardando integração na sequência PR #1 → PR #3 → PR #4.
- [S-010] Corrigir taxonomia de referências extragalácticas e classes estelares — branch: `feat/nasa-mcr-scientific-catalog` — PR #4 — estado: [em andamento] M31/M33/M87 separados de galáxias satélites; TRAPPIST-1/Próxima classificados como anãs M; revisão individual de fontes permanece pendente.
- [S-014] Auditar metodologia de produção do NASA Eyes e traduzi-la em requisitos do simulador MCR — branch: `docs/nasa-eyes-methodology-clarification` — arquivos: `AGENTS.md`, `docs/MASTER-PLAN.md`, `docs/TASK-BOARD.md`, `docs/NASA-EYES-PRODUCTION-METHOD.md` — estado: [em andamento] fronteira autoral e metodológica documentada; critérios de produto e implementação do viewport ainda precisam de revisão.
- [S-015] Auditar hierarquia orbital de planetas e luas — branch de implementação a abrir após esta auditoria — arquivos previstos: `src/game/expansion/contracts.ts`, `src/game/expansion/procedural64Engine.ts`, `src/game/space/nasaAstrophysics.ts`, módulo orbital e testes — estado: [em andamento] inspeção inicial identificou que corpos com `isMoon` ainda recebem distância/período calculados pela mesma fórmula heliocêntrica simplificada; não corrigir sem definir corpo central, massa, unidade e referencial próprios.

## Pendentes

- [S-003] Auditar determinismo, identidade e reconstrução hierárquica em todos os níveis.
- [S-004] Conferir individualmente registros de catálogos externos somente quando forem usados como dados observacionais; manter valores não verificados claramente rotulados.
- [S-005] Separar órbitas planetárias e lunares com referenciais e corpos centrais explícitos (desdobrado na auditoria S-015).
- [S-006] Projetar importação opcional de snapshots de efemérides versionados, com hash, data de extração e proveniência; não é dependência da cosmologia MCR.
- [S-007] Construir catálogo extragaláctico apenas se necessário ao escopo de conteúdo observacional, com redshift separado de distância; não usar como cosmologia do jogo.
- [S-008] Auditar terreno, biomas, clima, geração planetária, streaming, LOD e desempenho Android.
- [S-011] Traduzir navegação temporal, camadas, tracking, missões e escala adaptativa em requisitos e depois integrar ao viewport.
- [S-012] Definir contratos estáveis com Tomas-Cat sem duplicar Cowila, scanner ou save.
- [S-013] Formalizar GTC/BBT e geometria multiversal somente após resolver pendências documentais MCR e respeitar decisões autorais.

## Evidências e limites

- PR #3: run #28 aprovou instalação, 12/12 testes, TypeScript e build.
- PR #4: run #47 aprovou 18/18 testes, TypeScript e build no HEAD da PR; isso valida os testes existentes, não certifica valores científicos nem significa que os dados estáticos foram importados ao vivo.
- O NASA Eyes fornecido é referência de metodologia de simulador do Sistema Solar. Não fornece cosmologia MCR, nem deve ser citado como origem de mundos sintéticos.
- Mundos gerados pelo motor são conteúdo procedural do jogo, nunca descobertas científicas.
- A cosmologia MCR é exclusiva e autoral; fontes externas não a substituem.
- Nenhuma PR foi integrada ou publicada por esta tarefa.

## Regras

Antes de assumir uma tarefa, conferir branches/PRs e registrar dono, branch, escopo e dependências. Uma tarefa não libera arquivos reservados por outra pessoa. Atualizar estado e evidência após cada entrega.
