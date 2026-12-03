# AGENTS.md — 3xplore-MCR

> Leia este arquivo antes de qualquer alteração. Este repositório já contém implementação espacial; evolua a base existente, não reinicie o projeto.

## Autoridade e documentos

1. O plano mestre de produto/cosmologia está em [Tomas-Cat — MCR-COSMOLOGY-MASTER-PLAN.md](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-cosmology-master-plan/docs/architecture/MCR-COSMOLOGY-MASTER-PLAN.md) (PR #109, ainda não integrada na última verificação). Use-o como especificação de produto, sem presumir que a PR esteja mergeada.
2. A auditoria das fontes MCR está em [Tomas-Cat — MCR-SOURCE-AUDIT.md](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-source-audit/docs/architecture/MCR-SOURCE-AUDIT.md) (PR #113). A auditoria registrou divergências e pendências; CI verde não significa validação algébrica ou visual das fontes.
3. Leia [docs/MASTER-PLAN.md](docs/MASTER-PLAN.md), [docs/TASK-BOARD.md](docs/TASK-BOARD.md) e [docs/INTEGRATION-CONTRACT.md](docs/INTEGRATION-CONTRACT.md).
4. O plano mestre e as fontes originais prevalecem sobre suposições de implementação. Decisões explícitas mais recentes do autor prevalecem sobre documentos históricos; registre conflitos em vez de apagá-los.

## Responsabilidade deste repositório

Este projeto é o motor e laboratório do sistema espacial: cosmologia computacional isolada, identidade e geração procedural, estrutura do universo, galáxias, sistemas estelares, astrofísica, planetas, terreno, naves, renderização espacial e persistência técnica associada.

- **Cowila-Ia:** inteligência central, memória, planejamento e agentes.
- **Tomas-Cat:** jogo, experiência jogável, personagens, narrativa e integração com o motor espacial.
- Não criar uma segunda Cowila, um segundo orquestrador ou runtimes paralelos de agentes neste repositório.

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

## Dados astronômicos e NASA Eyes

- Consulte `docs/NASA-EYES-MCR-METHODOLOGY.md` antes de adicionar dados astronômicos.
- Separe dados observacionais, cálculos derivados, coordenadas locais de cena, geração procedural e cânone MCR.
- O link NASA Eyes é um visualizador do Sistema Solar, não um catálogo de galáxias ou universos.
- Dados estáticos atuais devem permanecer `curated-unverified` até serem conferidos contra NASA/JPL Horizons, NAIF SPICE, NASA Exoplanet Archive ou fonte apropriada.
- Não chamar bioma, habitabilidade, recursos, coordenadas de cena ou valores de renderização de dados científicos medidos.

## Verificação

Scripts atualmente declarados no package.json: `npm run lint` e `npm run build`. Não existe script `npm test` declarado no estado inicial auditado. Antes de adicionar testes, escolha runner compatível e documente o comando. CI foi adicionada em `.github/workflows/ci.yml`; run #28 da PR #3 confirmou 12/12 testes, TypeScript e build. A branch `feat/nasa-mcr-scientific-catalog` teve 18/18 testes, TypeScript e build aprovados no run #43 (47199550564); PRs continuam aguardando a sequência de integração.

Ao concluir, atualize este arquivo, o quadro, o plano local e os testes/evidências afetados.