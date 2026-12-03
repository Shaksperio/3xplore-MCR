# Plano de execução local — 3xplore-MCR

Este documento não substitui o Plano Mestre MCR de Tomas Vagabundo. Ele traduz suas dependências para o escopo deste repositório e acompanha somente entregas do motor espacial.

**Referências centrais**
- [Plano Mestre MCR — Tomas-Cat, PR #109](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-cosmology-master-plan/docs/architecture/MCR-COSMOLOGY-MASTER-PLAN.md)
- [Auditoria das fontes MCR — Tomas-Cat, PR #113](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-source-audit/docs/architecture/MCR-SOURCE-AUDIT.md)
- [Repositório do jogo](https://github.com/Shaksperio/Tomas-Cat)
- [Núcleo Cowila](https://github.com/Shaksperio/Cowila-Ia)

## Princípio de execução

A implementação existente em `src/game/` é a base. Primeiro auditar e testar o que já existe; depois corrigir lacunas e completar contratos. Não reconstruir módulos equivalentes.

## Regra autoral e metodológica

A cosmologia MCR é exclusiva e autoral, criada pelo autor do jogo, e governa o universo ficcional. Não será substituída por modelos cosmológicos externos. O NASA Eyes é referência metodológica de engenharia e produção de simuladores: hierarquia navegável, controle temporal, tracking, trajetórias, camadas, escalas e painéis de inspeção. Estudar/adotar esses métodos não significa importar cosmologia, copiar dados, validar mundos sintéticos ou atribuir ao NASA dados que o simulador não fornece.

Todo conteúdo gerado por seeds/algoritmos é conteúdo procedural do jogo, não descoberta científica. Dados observacionais externos são opcionais e restritos ao escopo real de cada fonte, com proveniência explícita. Ver:
- [Metodologia NASA Eyes + fronteiras MCR](NASA-EYES-MCR-METHODOLOGY.md)
- [Extração de metodologia de produção NASA Eyes](NASA-EYES-PRODUCTION-METHOD.md)

## Fases locais alinhadas ao Plano Mestre

### Fase A — Governança e baseline
- [concluído] Criar instruções permanentes para agentes neste repositório.
- [concluído] Registrar a divisão de responsabilidades e as dependências MCR.
- [concluído] Criar quadro local de tarefas e contrato de integração.
- [pausado] Configurar CI reproduzível para lint, build e testes; workflow validado no run #28 da PR #3 (12/12 testes, TypeScript e build verdes); integração na `main` pendente. Retomar após estudo MCR.
- [concluído] Runner Node.js `node:test` via `tsx` e script `npm test` executaram 12/12 testes com sucesso no run #28 da PR #3; cobertura adicional continua necessária.

### Fase B — Auditoria técnica do motor existente
- [concluído] Inventariar módulos cosmológicos, expansão, espaço, planetas, saves, abertura e renderização.
- [pausado] Separar proveniência observacional, dados derivados, coordenadas visuais e parâmetros de gameplay; contratos e testes foram adicionados na PR #4 (18/18 testes, TypeScript e build no run #47); integração ainda pendente.
- [pendente] Auditar determinismo e estabilidade de IDs/seeds em todos os níveis hierárquicos.
- [pendente] Auditar geração 64-bit, distribuição e limites numéricos sem presumir que escala de seed equivale a universo materializado.
- [pausado] Auditar física orbital e a hierarquia de referenciais: inspeção inicial encontrou que a geração procedural e o catálogo legado usam um mesmo conjunto de campos orbitais para corpos marcados como luas; validar corpo central e referencial antes de alterar o algoritmo.
- [pendente] Auditar terreno, streaming, LOD, custo de memória e compatibilidade móvel.
- [pendente] Identificar duplicações, contratos incompletos e pontos seguros de integração.

### Fase C — Identidade e geração procedural
- [pausado] Registrar proveniência/versionamento dos dados gerados e preservar distinção entre objetos observacionais e sintéticos.
- [pendente] Fechar contratos versionados de universo → galáxia → sistema → estrela → planeta → lua.
- [pendente] Garantir reconstrução determinística a partir de identidade, seed e versão.
- [pendente] Implementar/validar geração hierárquica sob demanda, cache e streaming.
- [pausado] Formalizar grafo causal, geometria e evento GTC até a conciliação das fontes MCR e decisão autoral.

### Fase D — Sistema espacial e planeta explorável
- [pendente] Validar catálogo de espaço profundo, sistemas, astros e sondas.
- [pendente] Validar física orbital e limites de aproximação numérica.
- [pendente] Validar terreno planetário, biomas, clima, recursos e pontos de interesse.
- [pendente] Preparar contratos de nave, órbita, pouso e decolagem para integração com Tomas-Cat.

### Fase E — Integração e ciclo jogável
- [pendente] Publicar contratos estáveis de leitura/consulta do motor espacial.
- [pendente] Integrar o Planeta 001 e a nave ao primeiro ciclo jogável de Tomas.
- [pendente] Não duplicar Cowila, scanner, catálogo de descobertas ou save do jogador.
- [pendente] Testar pouso → exploração → descoberta → persistência → retorno no runtime do jogo.

### Fase F — Qualidade e escala
- [pendente] Testes de propriedade para determinismo, hierarquia e invariantes.
- [pendente] CI verde com evidência por SHA.
- [pendente] Benchmarks desktop e Android, incluindo dispositivo de capacidade limitada.
- [pendente] Streaming, LOD, cache, recuperação e compatibilidade de versões.

## Pausa de execução — 2026-12-03

Todas as tarefas do motor espacial que estavam em andamento foram pausadas a pedido do autor. Nenhum trabalho de implementação, auditoria orbital, integração ou revisão de viewport deve prosseguir durante a etapa de estudo MCR. As branches e PRs permanecem preservadas e abertas.

A retomada deve ocorrer exatamente a partir do quadro `docs/TASK-BOARD.md`, sem refazer trabalho concluído e sem presumir que CI verde equivale a merge.

## Regras de status

- [concluído] somente com código integrado e evidência verificável.
- [em andamento] trabalho iniciado, mas com critérios de aceite ainda incompletos.
- [pendente] não iniciado ou sem evidência.
- [pausado] bloqueado por dependência, decisão ou risco.

Não declarar uma fase concluída porque os módulos ou documentos existem; exigir testes e integração correspondentes.
