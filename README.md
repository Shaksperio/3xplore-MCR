# 3xplore-MCR

Motor espacial procedural do universo de Tomas Vagabundo, alinhado ao Plano Mestre MCR.

Este repositório já contém implementação em TypeScript/React/Three.js para cosmologia, expansão procedural, catálogo espacial, física orbital, geração de terreno, saves, abertura e renderização. A prioridade é auditar, testar e evoluir esses módulos existentes — não reiniciar o projeto.

## Comece por aqui

1. [AGENTS.md](AGENTS.md) — regras obrigatórias para agentes e colaboradores.
2. [Plano de execução local](docs/MASTER-PLAN.md) — fases e critérios de aceite deste motor.
3. [Quadro de tarefas](docs/TASK-BOARD.md) — responsáveis, reservas e estado real.
4. [Contrato de integração](docs/INTEGRATION-CONTRACT.md) — fronteiras com Cowila-Ia e Tomas-Cat.
5. [Plano Mestre MCR no Tomas-Cat](https://github.com/Shaksperio/Tomas-Cat/blob/codex/mcr-cosmology-master-plan/docs/architecture/MCR-COSMOLOGY-MASTER-PLAN.md).

## Comandos

- `npm run lint`
- `npm run build`

O script `npm test` usa `tsx --test` para executar os testes de cosmologia e expansão. O workflow `.github/workflows/ci.yml` executa testes, TypeScript e build; run #28 da PR #3 confirmou os 12 testes, TypeScript e build verdes; consulte Actions para o estado integrado na `main`.

## Estado

A presença de módulos não equivale a validação completa. Consulte sempre o quadro e as execuções do GitHub Actions antes de considerar uma fase concluída.

## Metodologia científica e catálogo espacial

Consulte [docs/NASA-EYES-MCR-METHODOLOGY.md](docs/NASA-EYES-MCR-METHODOLOGY.md) antes de ampliar catálogos astronômicos. O motor diferencia dados observacionais NASA/JPL, referências extragalácticas, parâmetros derivados, objetos procedurais e cosmologia ficcional MCR. Dados estáticos não são considerados verificados ou sincronizados ao vivo sem evidência de fonte e época. A auditoria inicial da camada científica passou em 18/18 testes, TypeScript e build no run #36 (47199307334); a validação registro a registro continua pendente.
