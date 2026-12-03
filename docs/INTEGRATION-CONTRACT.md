# Contrato de integração — 3xplore-MCR

## Responsabilidades

- **3xplore-MCR:** dados e algoritmos espaciais determinísticos; catálogo hierárquico; simulação orbital; geração planetária; terreno; nave e APIs puras de consulta.
- **Cowila-Ia:** inteligência central Cowila, MCR-AI, memória, planejamento, coordenação e agentes especialistas.
- **Tomas-Cat:** runtime jogável, personagem Tomas, controles, narrativa, combate, HUD, scanner apresentado ao jogador, save do jogador e integração da experiência.

## Regras de fronteira

1. 3xplore-MCR não cria runtime alternativo de Cowila, agentes ou memória conversacional.
2. O motor espacial fornece contratos/serviços determinísticos; não assume autoridade sobre progresso ou save de jogador.
3. Tomas-Cat consome dados espaciais por interfaces versionadas, sem copiar a implementação dos geradores.
4. Cowila pode solicitar planejamento ou expansão, mas a execução espacial deve ser validada por regras determinísticas.
5. Catálogo procedural não é registro de descoberta; descoberta privada/pública e progresso pertencem à camada de jogo/persistência definida no Plano Mestre.
6. Dados NASA/JPL e dados fictícios devem ser identificados por proveniência e não misturados silenciosamente.
7. Mudanças incompatíveis exigem versão de schema/gerador e estratégia de migração.

## Contrato mínimo esperado

Cada recurso espacial exportado deve declarar:
- identificador estável e versão do schema;
- seed e versão do gerador, quando procedural;
- proveniência (fonte observacional, derivação ou abstração ficcional);
- invariantes e limites numéricos;
- erros/estados inválidos de forma explícita;
- testes determinísticos e exemplos de reconstrução.

Nenhum contrato aqui autoriza integração automática ou deploy no Tomas-Cat.