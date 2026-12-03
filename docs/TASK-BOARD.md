# Quadro de tarefas — 3xplore-MCR

Atualizado: 2026-12-03. Branch: `feat/nasa-mcr-scientific-catalog`.

## Em andamento

- [S-001] Corrigir fronteira entre expansão procedural e evento cosmológico MCR — branch: `fix/gate-mcr-cosmic-events-v2` — PR #3 — estado: [em andamento] implementação e CI aprovadas (12/12, TypeScript e build), aguardando integração na sequência PR #1 → PR #3.
- [S-002] Estabelecer CI e runner reproduzível — branch: `docs/master-plan-alignment` — PR #1 — estado: [em andamento] CI validada por run #28, integração na `main` pendente.
- [S-009] Incorporar metodologia NASA Eyes e proveniência científica no motor espacial — branch: `feat/nasa-mcr-scientific-catalog` — arquivos: `astronomyProvenance.ts`, `scientificCatalog.ts`, `scientificCatalog.test.ts`, `nasaAstrophysics.ts`, `procedural64Engine.ts`, `deepSpaceCatalog.ts`, `contracts.ts` — estado: [em andamento] contratos e classificação implementados; 18/18 testes, TypeScript e build aprovados no run #36 (47199307334); aguardando integração da PR #1, PR #3 e depois PR #4.
- [S-010] Corrigir taxonomia de referências extragalácticas e classes estelares — branch: `feat/nasa-mcr-scientific-catalog` — estado: [em andamento] M31/M33/M87 separados de galáxias satélites; TRAPPIST-1/Proxima classificados como anãs M; teste distingue 3 galáxias e 1 satélite; revisão de fonte individual pendente.

## Pendentes

- [S-003] Auditar determinismo, identidade e reconstrução hierárquica em todos os níveis.
- [S-004] Validar individualmente IDs NAIF/TIC, elementos orbitais e épocas contra NASA/JPL Horizons, NAIF e NASA Exoplanet Archive.
- [S-005] Separar órbitas planetárias e lunares com referenciais e corpos centrais explícitos.
- [S-006] Importar snapshots versionados de efemérides, com hash, data de extração e proveniência.
- [S-007] Construir catálogo de galáxias/aglomerados com NED/SIMBAD e redshift separado de distância.
- [S-008] Auditar terreno, biomas, clima, geração planetária, streaming, LOD e desempenho Android.
- [S-011] Integrar camadas temporais, tracking, missões e escala adaptativa ao viewport.
- [S-012] Definir contratos estáveis com Tomas-Cat sem duplicar Cowila, scanner ou save.
- [S-013] Formalizar GTC/BBT e geometria multiversal somente após resolver pendências documentais MCR.

## Evidências e limites

- PR #3: run #28 aprovou instalação, 12/12 testes, TypeScript e build.
- A nova auditoria NASA passou em 18/18 testes, TypeScript e build (run #36). Ela não certifica os valores científicos: valida estrutura e marca dados estáticos como `curated-unverified`.
- A criação de exatamente três universos-filhos continua restrita a evento explícito Super Blast.
- Nenhuma PR foi integrada ou publicada por esta tarefa.

## Regras

Antes de assumir uma tarefa, conferir branches/PRs e registrar dono, branch, escopo e dependências. Uma tarefa não libera arquivos reservados por outra pessoa. Atualizar estado e evidência após cada entrega.
