# Metodologia astronômica NASA Eyes + catálogo científico MCR

## Objetivo

Adotar a metodologia de exploração e apresentação do NASA Eyes on the Solar System sem copiar interface, código ou assets. O motor 3xplore-MCR deve distinguir dados observacionais, cálculos derivados, coordenadas de visualização e conteúdo procedural/fictício.

Referência interativa indicada:
- NASA Eyes — Solar System: https://eyes.nasa.gov/apps/solar-system/#/sun

## 1. O que o NASA Eyes fornece como referência

O link é um explorador interativo do Sistema Solar. Sua metodologia útil ao motor inclui:
- navegação hierárquica por estrela, planetas, luas e espaçonaves;
- estado temporal explícito para posições e trajetórias;
- seleção e rastreamento de objetos independentes da câmera;
- contexto de missão, alvo e trajetória para sondas;
- alternância entre objetos/camadas e níveis de detalhe;
- painéis de inspeção com nomes, unidades e contexto;
- transições de escala para permitir explorar distâncias muito diferentes.

O NASA Eyes do link não é um catálogo de universos ou uma base completa de galáxias. Não atribuir a ele dados de M31, M87, Laniakea ou multiversos. Para sistemas extrasolares e objetos extragalácticos, consultar catálogos próprios.

## 2. Fontes e fronteiras de proveniência

| Domínio | Fonte recomendada | Uso no simulador |
|---|---|---|
| Sistema Solar, efemérides | NASA/JPL Horizons | Posições, velocidades e elementos orbitais por época |
| Identificadores e kernels | NASA/JPL NAIF SPICE | IDs, referenciais, orientação, naves e alvos |
| Visualização do Sistema Solar | NASA Eyes | Metodologia de navegação, escala, rastreamento e inspeção |
| Exoplanetas e estrelas hospedeiras | NASA Exoplanet Archive | Planetas confirmados, parâmetros e soluções orbitais |
| Galáxias e objetos extragalácticos | NASA/IPAC NED | Identificadores, redshifts, distâncias e referências |
| Imagens/contexto de galáxias e nebulosas | NASA Hubble / NASA Webb | Contexto visual e observacional, com atribuição |
| Estrelas e identificações cruzadas | SIMBAD / ESA Gaia | Identidade, astrometria e parâmetros estelares |

Links oficiais:
- https://ssd.jpl.nasa.gov/horizons/
- https://naif.jpl.nasa.gov/naif/
- https://exoplanetarchive.ipac.caltech.edu/
- https://ned.ipac.caltech.edu/
- https://science.nasa.gov/mission/hubble/
- https://science.nasa.gov/mission/webb/
- https://simbad.cds.unistra.fr/simbad/
- https://www.cosmos.esa.int/web/gaia

## 3. Camadas do universo do jogo

1. **Âncora observacional:** Sistema Solar e corpos com identificadores e parâmetros rastreáveis. Valores estáticos atuais são referências curadas, não feed ao vivo.
2. **Catálogo extrasolar:** exoplanetas e estrelas hospedeiras, cada um ligado ao registro e à época de sua solução orbital.
3. **Catálogo galáctico/extragaláctico:** galáxias, nebulosas, aglomerados e superaglomerados com classificação própria. Distância, redshift, coordenadas celestes e tamanho físico não podem ser confundidos com escala da cena.
4. **Expansão procedural:** estrelas, sistemas e planetas sintéticos gerados por seed/identidade/versão. Nunca são apresentados como descobertas reais.
5. **Cosmologia ficcional MCR:** universos e genealogia causal pertencem ao cânone do jogo. O NASA Eyes não é fonte de multiversos.

## 4. Contrato de dados obrigatório

Os registros espaciais passam a admitir dataProvenance:
- origin: catálogo observacional, procedural ou ficção MCR;
- sourceId e sourceUrl;
- validation: curado ainda não verificado, gerado deterministicamente ou cânone de design;
- referenceEpoch;
- coordinateFrame;
- limitations.

Regras:
- coordinates locais de cena são âncoras visuais, nunca astrometria implícita.
- Elementos orbitais precisam declarar época, unidade, referencial e corpo central.
- Uma órbita de lua é relativa ao planeta hospedeiro; não aplicar a ela a relação heliocêntrica como se orbitasse diretamente a estrela.
- Redshift não é distância em anos-luz. Distância própria, distância comóvel e lookback time não são intercambiáveis.
- Luminosidade estelar, luminosidade de galáxia e intensidade usada no renderer são campos distintos.
- Temperatura, bioma, toxicidade, recursos e habitabilidade jogáveis são parâmetros de design, não medições NASA.
- Dados publicados precisam de fonte, data/versão de extração e política de atualização.

## 5. Integração com a MCR

A MCR governa a cosmologia ficcional, não substitui a astrofísica observacional:
- Cowila/Axioma Alfa preserva a autoridade e continuidade do multiverso narrativo.
- Meta-Axioma e Beta-Axioma permanecem papéis conceituais da estrutura MCR.
- Gravidade dual, bounce, reciclagem e Vazio Eterno são mecânicas ficcionais enquanto não houver formalização autoral e validação documental.
- A criação de exatamente três universos-filhos ocorre somente em evento explícito Super Blast, nunca em ticks de expansão normal.
- A expansão normal gera conteúdo dentro de um universo: galáxias, sistemas, estrelas, planetas, luas, cinturões, nebulosas e fenômenos.
- Cada identidade/seed/versão deve reconstruir o mesmo objeto; eventos MCR registram transformações sem apagar identidade ou saves.

## 6. Estado técnico desta entrega

Implementado nesta branch:
- contrato de proveniência nos objetos de sistema, planeta e catálogo profundo;
- fontes NASA/JPL, NAIF, NASA Exoplanet Archive, NED, Hubble, Webb e SIMBAD registradas;
- sistemas e corpos NASA existentes rotulados como curated-unverified, sem alegar sincronização ao vivo;
- objetos profundos nomeados separados dos objetos estelares gerados;
- nomes de estrelas e galáxias corrigidos para evitar pseudônimos apresentados como nomes oficiais;
- classificação de TRAPPIST-1 e Próxima Centauri como anãs M;
- Terra classificada como planeta rochoso, não exoplaneta;
- auditoria estrutural dos IDs, sistemas hospedeiros e limites orbitais;
- testes para fronteira entre catálogo observacional, conteúdo procedural e MCR.

**Limitação importante:** esta entrega não consulta a aplicação interativa nem baixa efemérides ao vivo. A auditoria atual verifica estrutura e coerência básica; não certifica cada valor físico. O próximo incremento deverá importar snapshots versionados do JPL Horizons/NAIF e confrontar cada objeto com seu registro-fonte antes de elevar o estado para verificado.

## 7. Próximas tarefas

- [pendente] Validar individualmente IDs NAIF/TIC e dados de cada corpo no catálogo oficial.
- [pendente] Adicionar época e referencial por conjunto de elementos orbitais.
- [pendente] Implementar importador offline de snapshots Horizons/SPICE com hash, data de extração e licença/atribuição.
- [pendente] Criar catálogo de galáxias com NED/SIMBAD e redshift separado de distância.
- [pendente] Separar órbitas de luas das órbitas heliocêntricas.
- [pendente] Calibrar geração estelar e planetária com relações físicas e faixas observacionais, mantendo biomas e recursos como gameplay.
- [pendente] Adicionar navegação temporal, camadas e tracking ao viewport sem sobrecarregar Android.
