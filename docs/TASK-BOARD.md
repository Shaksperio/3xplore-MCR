# Quadro de tarefas — 3xplore-MCR

Atualizado: 2026-12-03. Estado global: **PAUSADO para estudo e formalização da MCR**.

## Foco atual — estudo MCR (em andamento, fora das tarefas de implementação pausadas)

- [MCR-STUDY-001] Ler as fontes originais MCR, conferir visualmente as páginas com equações, transcrever símbolos e definições, comparar versões, recalcular expressões e registrar ambiguidades para decisão autoral. Fontes: `Tomas-Cat/docs/Cosmovisão MCR.pdf`, `Tomas-Cat/docs/M.C.R (2° Edição).docx`, `Tomas-Cat/docs/MCR Upgrade 3.pdf`. Nenhuma equação deve ser convertida em constante ou regra do jogo antes da compreensão e validação interna.
- [MCR-STUDY-002] Traduzir apenas regras confirmadas pelo autor em uma especificação executável: variáveis, estados, eventos, pré-condições, pós-condições, invariantes, entradas/saídas e testes de referência.
- [MCR-STUDY-003] Criar protótipo matemático isolado para simular as regras MCR confirmadas, comparar resultados com exemplos do documento e só depois avaliar integração no motor procedural.

## Tarefas pausadas — preservar exatamente o ponto de retomada

- [S-001] [pausado] Corrigir fronteira entre expansão procedural e evento cosmológico MCR — branch `fix/gate-mcr-cosmic-events-v2` — PR #3 — implementação e CI aprovadas (12/12, TypeScript e build); aguardava integração na sequência PR #1 → PR #3.
- [S-002] [pausado] Estabelecer CI e runner reproduzível — branch `docs/master-plan-alignment` — PR #1 — CI validada no run #28; integração na `main` pendente.
- [S-009] [pausado] Incorporar metodologia NASA Eyes e proveniência no motor espacial — branch `feat/nasa-mcr-scientific-catalog` — PR #4 — 18/18 testes, TypeScript e build aprovados no run #47; integração aguardava PR #1 → #3 → #4.
- [S-010] [pausado] Taxonomia de referências extragalácticas e classes estelares — branch `feat/nasa-mcr-scientific-catalog` — PR #4 — alterações e testes já registrados; revisão individual de fontes pendente.
- [S-014] [pausado] Metodologia de produção NASA Eyes — branch `docs/nasa-eyes-methodology-clarification` — PR #5 — documentação registrada; revisão e CI ainda pendentes.
- [S-015] [pausado] Auditoria da hierarquia orbital de planetas e luas — inspeção inicial concluída, sem correção de runtime; próxima ação era definir corpo central, massa, unidade e referencial antes de codificar.

## Pendentes (não iniciados; permanecem pendentes)

- [S-003] Auditar determinismo, identidade e reconstrução hierárquica.
- [S-004] Conferir individualmente registros de catálogos externos somente se forem usados como observacionais.
- [S-005] Separar órbitas planetárias e lunares com referenciais explícitos (relacionada à S-015).
- [S-006] Projetar importação opcional de snapshots de efemérides versionados.
- [S-007] Avaliar catálogo extragaláctico somente se necessário ao conteúdo observacional.
- [S-008] Auditar terreno, biomas, clima, streaming, LOD e desempenho Android.
- [S-011] Implementar navegação temporal, camadas, tracking, missões e escala adaptativa no viewport.
- [S-012] Definir contratos estáveis com Tomas-Cat sem duplicar Cowila, scanner ou save.
- [S-013] Formalizar GTC/BBT e geometria multiversal após estudo e decisão autoral.

## Registro da pausa

- Data: 2026-12-03.
- Motivo: prioridade dada pelo autor ao estudo da MCR original e à compreensão das equações antes de qualquer implementação cosmológica.
- Escopo: pausar todas as tarefas S-001, S-002, S-009, S-010, S-014 e S-015; não iniciar tarefas S-003–S-013 durante esta pausa.
- Preservação: manter branches, commits, PRs e evidências CI existentes. Não fechar, reverter, mesclar ou apagar nada.
- PRs do motor: #1, #3, #4 e #5 permanecem abertas/sem merge; PR #5 é documental e ainda sem CI reportada.
- Último ponto técnico antes da pausa: inspeção de `procedural64Engine.ts`, `nasaAstrophysics.ts` e `scientificCatalog.ts`; problema de hierarquia orbital planeta-lua anotado, nenhuma correção aplicada.
- Retomada: depois de concluir estudo, conciliação matemática e protótipo de regras MCR, retornar a S-001/S-002/S-009/S-010/S-014/S-015 respeitando dependências e sequência de PRs.

## Evidências preservadas

- PR #3: run #28 — 12/12 testes, TypeScript e build.
- PR #4: run #47 — 18/18 testes, TypeScript e build no HEAD registrado.
- PR #5: documentação criada; nenhuma execução CI foi encontrada para seu HEAD no momento do registro.
- O NASA Eyes é somente referência metodológica de simulador. A cosmologia MCR é exclusiva e autoral.
- Mundos gerados proceduralmente são conteúdo do jogo, não descobertas científicas nem dados NASA.

## Regras

Antes de retomar, consultar este registro e as branches/PRs atuais. Não marcar tarefas concluídas apenas por documentação ou CI em branch não integrada.
