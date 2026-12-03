# Metodologia de produção de simulador espacial — referência NASA Eyes, execução MCR

## Objetivo e limite

Este documento extrai práticas de engenharia e apresentação observáveis no NASA Eyes on the Solar System para orientar a produção do simulador espacial do jogo. A referência é o simulador interativo: https://eyes.nasa.gov/apps/solar-system/#/sun

A adoção é metodológica, não cosmológica. A cosmologia MCR é exclusiva, autoral e governa o universo ficcional do jogo. NASA Eyes não define a origem, as leis ou a estrutura cosmológica MCR. Não copiar código, interface ou assets NASA.

Mundos, sistemas e fenômenos criados pelo gerador são conteúdo procedural ficcional do jogo. Não são descobertas científicas e não devem receber atribuição NASA. Dados observacionais só entram quando forem realmente consultados em uma fonte apropriada e identificada.

## Práticas de produção a estudar e aplicar

### 1. Hierarquia navegável

Organizar a navegação em níveis que expressem relações reais do simulador:
- universo MCR;
- galáxia;
- sistema estelar;
- estrela;
- planeta;
- lua e outros corpos subordinados;
- nave, sonda ou objeto rastreável.

A hierarquia de navegação não deve ser confundida com cosmologia científica. A estrutura de universos segue exclusivamente o cânone MCR. A relação planeta-lua deve ser explícita no modelo de dados.

### 2. Tempo de simulação explícito

Separar:
- época/data selecionada pelo usuário;
- estado temporal interno da simulação;
- posição orbital calculada para essa época;
- tempo de gameplay e relógios de animação.

Evitar que a câmera ou a taxa de frames alterem a verdade temporal da simulação. A mesma época, estado e versão do modelo devem produzir o mesmo estado orbital.

### 3. Tracking independente da câmera

O objeto selecionado deve manter identidade estável mesmo quando:
- a câmera orbita ou muda de escala;
- o usuário alterna entre visão livre e foco;
- o objeto muda de posição por avanço temporal;
- o usuário seleciona outro nível hierárquico.

O tracking deve apontar para identidade/ID, não para um índice visual transitório.

### 4. Trajetórias e missões como objetos de primeira classe

Separar a trajetória planejada, a trajetória calculada, a trilha histórica e a posição instantânea. Naves e sondas devem ter alvo, época, referencial, estado e fonte do dado quando aplicável. Não representar uma trajetória de gameplay como telemetria real.

### 5. Camadas e filtros

Permitir ligar/desligar camadas independentes, por exemplo:
- corpos celestes;
- órbitas;
- luas e satélites;
- naves e sondas;
- nebulosas e objetos de fundo;
- rótulos e identificadores;
- conteúdo procedural descoberto;
- conteúdo MCR de natureza cosmológica.

Cada camada precisa de política de escala/visibilidade para não saturar o viewport.

### 6. Escala adaptativa

O simulador deve permitir navegar entre escalas muito diferentes sem exigir que todas as distâncias sejam desenhadas em escala linear literal. Separar:
- valores/unidades do modelo;
- transformação de escala da cena;
- coordenadas locais do renderer;
- indicação visual de escala ao usuário.

Uma distância de cena não deve ser apresentada como distância astronômica. Transições devem preservar orientação, alvo e contexto para evitar saltos confusos.

### 7. Painel de inspeção

Ao selecionar um objeto, mostrar campos adequados à categoria:
- nome e identidade;
- categoria e relação hierárquica;
- posição/estado na época atual;
- unidades e corpo central quando orbital;
- seed e versão para objetos procedurais;
- proveniência e limitações apenas quando há dado externo;
- parâmetros de gameplay identificados como tais.

Não inventar campos observacionais ausentes. Não chamar um planeta procedural de exoplaneta confirmado.

## Arquitetura recomendada para o motor MCR

- **Domínio MCR:** universo, genealogia e eventos cosmológicos conforme cânone autoral.
- **Domínio espacial procedural:** galáxias, sistemas, estrelas, planetas e luas sintéticos, reconstruíveis por identidade + seed + versão.
- **Domínio orbital:** relações pai-filho, corpo central, parâmetros e referencial explícitos; órbita lunar relativa ao planeta hospedeiro.
- **Domínio de visualização:** câmera, escala de cena, LOD, rótulos, camadas e tracking; não é fonte de dados astronômicos.
- **Domínio observacional opcional:** registros externos reais, sempre vinculados à fonte e ao escopo fornecido por ela.
- **Domínio de gameplay:** biomas, clima, recursos, habitabilidade jogável, perigo e regras de exploração.

Esses domínios podem se integrar por contratos, mas não devem ser fundidos em um único conjunto de campos ambíguos.

## Sequência de produção

1. Auditar contratos e hierarquia existentes antes de alterar algoritmos.
2. Definir IDs estáveis e relação explícita entre corpos.
3. Corrigir a distinção entre órbita heliocêntrica e órbita de satélite natural.
4. Garantir determinismo por identidade, seed e versão do gerador.
5. Implementar tempo de simulação e cálculo orbital desacoplados do renderer.
6. Implementar tracking por identidade e camadas independentes.
7. Implementar escala adaptativa e LOD, respeitando Android.
8. Criar painéis de inspeção coerentes com a origem do objeto.
9. Validar com testes unitários, testes de propriedade e benchmarks.

## Critérios de aceite

- A cosmologia MCR permanece a autoridade exclusiva do universo ficcional.
- Nenhum objeto sintético é descrito como descoberta ou dado NASA.
- O simulador separa tempo, estado físico/modelado e animação visual.
- Planetas e luas têm corpos centrais e referenciais coerentes.
- Tracking permanece ligado à identidade mesmo com mudanças de câmera e escala.
- Camadas podem ser ativadas sem alterar a simulação subjacente.
- Valores do modelo não são sobrescritos por coordenadas de renderização.
- A experiência mantém desempenho e legibilidade em dispositivos móveis.

## Referência e atribuição

NASA Eyes on the Solar System: https://eyes.nasa.gov/apps/solar-system/#/sun

Esta referência sustenta a análise de práticas de visualização e interação do simulador. Ela não é fonte para a cosmologia MCR nem para mundos gerados pelo motor.
