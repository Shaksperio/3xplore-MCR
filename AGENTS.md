# AGENTS.md — 3xplore-MCR

> Leia este arquivo antes de qualquer alteração. Este repositório já contém implementação espacial; evolua a base existente, não reinicie o projeto.

## Autoridade e documentos

1. O plano mestre de produto/cosmologia está em [Tomas-Cat — MCR-COSMOLOGY-MASTER-PLAN.md](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-cosmology-master-plan/docs/architecture/MCR-COSMOLOGY-MASTER-PLAN.md) (PR #109, ainda não integrada na última verificação). Use-o como especificação de produto, sem presumir que a PR esteja mergeada.
2. A auditoria das fontes MCR está em [Tomas-Cat — MCR-SOURCE-AUDIT.md](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-source-audit/docs/architecture/MCR-SOURCE-AUDIT.md) (PR #113). A auditoria registrou divergências e pendências; CI verde não significa validação algébrica ou visual das fontes.
3. Leia [docs/MASTER-PLAN.md](docs/MASTER-PLAN.md), [docs/TASK-BOARD.md](docs/TASK-BOARD.md), [docs/INTEGRATION-CONTRACT.md](docs/INTEGRATION-CONTRACT.md), [docs/NASA-EYES-MCR-METHODOLOGY.md](docs/NASA-EYES-MCR-METHODOLOGY.md) e [docs/NASA-EYES-PRODUCTION-METHOD.md](docs/NASA-EYES-PRODUCTION-METHOD.md).
4. O plano mestre e as fontes originais prevalecem sobre suposições de implementação. Decisões explícitas mais recentes do autor prevalecem sobre documentos históricos; registre conflitos em vez de apagá-los.

## Responsabilidade deste repositório

Este projeto é o motor e laboratório do sistema espacial: cosmologia computacional isolada, identidade e geração procedural, estrutura do universo, galáxias, sistemas estelares, astrofísica, planetas, terreno, naves, renderização espacial e persistência técnica associada.

- **MCR:** cosmologia exclusiva e autoral do jogo, criada pelo autor. É a autoridade sobre a cosmologia ficcional e o cânone do universo do jogo.
- **NASA Eyes:** referência para estudar metodologia de simulador, organização hierárquica, navegação, tempo, tracking, trajetórias, camadas, escala e inspeção. Não define nem substitui a cosmologia MCR.
- **Cowila-Ia:** inteligência central, memória, planejamento e agentes.
- **Tomas-Cat:** jogo, experiência jogável, personagens, narrativa e integração com o motor espacial.
- Não criar uma segunda Cowila, um segundo orquestrador ou runtimes paralelos de agentes neste repositório.

## Estado de execução — pausa registrada em 2026-12-03

Por decisão explícita do autor, todas as tarefas de implementação/auditoria do motor espacial que estavam em andamento foram pausadas para priorizar o estudo das fontes originais MCR, a compreensão das equações e a definição de como traduzi-las corretamente em regras do motor procedural. Não retomar essas tarefas até nova orientação explícita do autor. Preservar branches e PRs abertas; pausa não significa fechar, descartar, mesclar ou reverter trabalho. O ponto de retomada e o status individual estão registrados em `docs/TASK-BOARD.md` e `docs/MASTER-PLAN.md`.

## Regras obrigatórias

- Inspecione código, testes, branches e PRs antes de implementar. Preserve módulos existentes e amplie por contratos pequenos.
- Não marcar como concluído algo que só está documentado, simulado ou presente em uma branch não integrada.
- Não inventar física MCR, parâmetros dimensionais, coordenadas ou ângulos. Classifique cada regra como: fonte explícita, decisão de design, hipótese técnica ou pendente.
- A GTC é um evento cosmológico de três universos-filhos; não a confunda com BBT, três CEPs, ou geração comum de galáxias/sistemas/planetas.
- Enquanto a auditoria MCR não fechar as ambiguidades, não implementar leis quantitativas MCR, geometria física multiversal ou transições cosmológicas finais. A geração procedural interna de sistemas pode avançar como abstração de gameplay claramente identificada.
- Determinismo: mesma identidade, seed e versão de gerador devem produzir o mesmo resultado. Cobrir invariantes com testes.
- Separar catálogo procedural, estado mutável, descobertas privadas/públicas e estado de sessão.
- Respeitar compatibilidade móvel, limites de memória, streaming/LOD e fallback.
- Não incluir segredos, tokens ou dados privados no código, Pages ou arquivos versionados.
- Toda tarefa de código deve ter branch, escopo de arquivos, critérios de aceite e testes registrados no quadro.
- Não fazer merge, publicação ou alterações destrutivas sem autorização e gates do repositório.

## Fronteira científica, procedural e MCR

- Mundos, sistemas, estrelas, planetas e luas gerados pelo algoritmo são conteúdo sintético do jogo; nunca os apresentar como descobertas científicas, observações reais ou dados fornecidos pela NASA.
- Nunca atribuir à NASA dados que ela não fornece. O NASA Eyes indicado é um simulador/visualizador do Sistema Solar, não uma fonte de cosmologia MCR nem um catálogo universal.
- Dados observacionais externos só podem ser usados quando houver fonte apropriada identificada, escopo compatível, proveniência e limitações explícitas. A presença de um nome de fonte no código não prova que o registro foi consultado ou validado.
- Separe dados observacionais, cálculos derivados, coordenadas locais de cena, parâmetros de gameplay, geração procedural e cânone MCR.
- A MCR não é substituída por cosmologia científica externa. Modelos científicos podem inspirar técnicas de simulação ou fornecer dados observacionais específicos, sem governar o cânone ficcional.
- Bioma, habitabilidade jogável, recursos, coordenadas de cena e valores de renderização não são dados científicos medidos.

## Verificação

Scripts declarados no package.json: `npm test`, `npm run lint` e `npm run build`. A PR #3 teve run #28 aprovado (12/12 testes, TypeScript e build). A branch `feat/nasa-mcr-scientific-catalog` teve run #47 aprovado (18/18 testes, TypeScript e build); PRs continuam aguardando a sequência de integração.

Ao concluir, atualize este arquivo, o quadro, o plano local e os testes/evidências afetados.
