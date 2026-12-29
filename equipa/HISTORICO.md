# Equipa em obra: histórico e ponto de situação

Resumo para retomar o trabalho numa próxima conversa. Última atualização: 16/12/2026.

## O que existe

**Site:** https://equipa-obra.vercel.app (projeto Vercel `equipa-obra`, equipa "Rubens Moura").

| Página | Para quem | O que tem |
|---|---|---|
| `/` | Responsável (Rubens) | Tudo: calendário, registos e fotos de cada dia, pedidos, pagamentos de 14 em 14 dias, trabalhos combinados, equipa e diárias, base de dados com cópia para Excel |
| `/almir` | Almir, pedreiro, 90 €/dia | Só calendário e registo dele |
| `/enus` | Enus, ajudante, 60 €/dia | Só calendário e registo dele |
| `/ibrahima` | Ibrahima, ajudante, 60 €/dia | Só calendário e registo dele |
| `/registo?w=<id>` | Quem for juntado mais tarde | Igual às páginas dos trabalhadores |

**Os links com chave não estão aqui de propósito**, porque este repositório é público. A chave de cada trabalhador
é calculada a partir da variável `SEGREDO` do Vercel; a do responsável é a variável `CHAVE_ADMIN`.
Na página do responsável, em "Obra e equipa", há um botão "Copiar link" para cada trabalhador.

## Regras combinadas com o Rubens

- Registo diário por trabalhador: presença (dia inteiro, meio dia, não vim), **onde trabalhei**, **o que trabalhei**,
  **como ficou**, **o que falta fazer** (obrigatórios nos dias de trabalho), "preciso de" e fotos (opcionais).
- "Onde trabalhei" vem preenchido com o local do último registo.
- Bónus de 50 € por mês se responder a pelo menos 90% dos dias de trabalho, até ao dia seguinte.
  Dias de trabalho: segunda a sexta (sábado opcional), sem os dias marcados "sem obra".
- Pagamentos de 14 em 14 dias a partir da data de início definida pelo responsável.
  Total = dias × diária + trabalhos combinados concluídos no período + bónus do mês que termina no período.
- O trabalhador vê o quanto ganhou em cada dia no calendário e o total a receber; não vê os colegas.

## Como está feito

- `equipa/*.html`, `app.js`, `style.css`: páginas (um só script para todas).
- `equipa/api/dados.js` e `api/foto.js`: servidor (funções Vercel). `api/_lib.js`: acesso e armazenamento.
- Dados no armazenamento privado Vercel Blob `equipa-obra-dados`:
  `config.json` (obra, equipa, diárias, plano, pagamentos, combinados), `reg/<trabalhador>.json` (registos),
  `fotos/<trabalhador>/…jpg`.
- Publicação: a implementação envia `package.json`, `vercel.json`, `api/*` e um `build.sh` que vai buscar as
  páginas a este repositório num commit fixo. Ao mudar as páginas, é preciso fazer commit, push e publicar de novo
  com o novo commit no `build.sh` (que deve apagar `public/*.md`). A ligação direta do Vercel ao GitHub não funcionou (`git_info_fail`).

## Versões anteriores (no claude.ai, já substituídas)

- `Equipa_Obra.html`, `Diario_Obra.html`, `Checklist_Obra.html` na raiz do repositório.
  A checklist de obra continua útil por si.

## Correções feitas

- 16/12: gravar um segundo registo falhava ("Não foi possível falar com o servidor"): a verificação de versão
  do ficheiro falhava sempre. Corrigido e testado no site real.

## Ideias para continuar

- Avisar os trabalhadores (por exemplo por SMS/WhatsApp) quando falta o registo do dia.
- Exportar o mês em PDF para pagamentos.
- Várias obras ao mesmo tempo, cada trabalhador a escolher a obra no registo.
- Domínio próprio, por exemplo equipa.parametroimaginario.pt.

## Finanças (pedido de 17/12/2026)

Página `/financas` (só responsável, mesma chave do `/`). Ficheiros: `financas.html`, `financas.js`, `calc.js` (regras de pagamento partilhadas com `app.js`), `api/fin.js`, dados em `fin.json` no Blob.

- Separadores: Resumo (metas, onde gastei mais, % sobre faturação, custos fixos/mês, fluxo de caixa, próximos 30 dias, por receber), Calendário (quinzenas, seguro/IUC/inspeção, custos fixos, entradas e gastos), Obras (dados, etapas, recebido, custos, mão de obra, margem), Movimentos (base de dados, filtros, copiar para Excel), Custos fixos e metas (colaboradores, carros, outros fixos, saldo inicial, data de início).
- Ligação à equipa: salário de cada quinzena dos colaboradores ligados = dias registados × diária + combinados + bónus; marcar quinzena paga é o mesmo `pag.<data>` da página da equipa. Trabalhadores escolhem a obra (só obras "Em curso") no registo; os dias contam como mão de obra da obra.
- Colaboradores iniciais: Welton 1000/quinzena, Almir 900, Enus 600, Ibrahima 600. Faltam 3 (o dono só nomeou 4).
- Começa a contar a 17/12/2026.

## Plano do dia por trabalhador (18/12/2026)

- Página da Equipa → clicar num dia → "Plano do dia": para cada trabalhador, obra + "o que vai fazer", e uma nota para toda a equipa. Botão "Copiar do dia anterior".
- Guardado em `config.plano.<data>` = `{texto, semObra, por:{<id>:{obra, obraNome, texto}}}`. O servidor só envia a cada trabalhador a parte dele (`por` filtrado).
- Na página do trabalhador aparece o cartão "O meu trabalho" (hoje e próximo dia de trabalho). O registo desse dia já vem com a obra planeada escolhida.

## Avisos, créditos, cartões, gasóleo e manutenção (18/12/2026)

- Custos fixos por mês = salários + outros fixos + gasóleo previsto + reserva de manutenção + parcelas de créditos do mês + custo (juros/comissões) dos cartões. Seguro, IUC e inspeção já não contam aqui: ficam nos avisos e no calendário.
- `fin.carro` = {gasoleoMes, manutModo "fixo"|"pct", manutValor (250 por defeito), manutPct}. Fundo de manutenção = soma da reserva mensal desde o início − gastos "Carro – manutenção".
- `fin.creditos` = [{id, tipo "credito"|"cartao", nome, dia, divida, atualizado, meses:{"AAAA-MM":{valor, custo}}}]. O dono insere o valor de cada mês. Pago = movimento com ref `cr:<id>:<AAAA-MM>`.
- Novo separador "Créditos e cartões"; no Resumo, cartão "Avisos" (atrasado / esta semana / próximos 30 dias, valores por inserir, gasóleo acima do previsto, fundo de manutenção negativo), cartão de créditos e cartão de carros.

## Ler faturas pelo código QR (18/12/2026)

- Finanças → Movimentos → "Fotografar fatura". Lê o QR (ATCUD) da fatura no próprio telemóvel: BarcodeDetector se existir, senão `jsqr.js` (jsQR 1.4.0, Apache-2.0, servido pelo site).
- Preenche valor (O), dia (F), categoria; mostra n.º (G), NIF fornecedor (A), IVA (N). Avisa se a fatura já foi registada e se não tem o NIF da empresa (518526739). Nota de crédito → entrada.
- Nome da loja: escrito à mão na primeira vez, guardado em `fin.fornecedores` [{id:NIF, nome, cat}] e reconhecido depois.
- A foto vai para `fotos/faturas/...` (api/foto com key=faturas, só o responsável vê); o movimento guarda `foto`, `loja`, `fatura:{nif,num,atcud,doc,iva,cliente}`. "Ver fatura" na tabela; Excel inclui Loja, NIF, N.º e IVA.
- Não lê os artigos comprados (o QR não os tem): escreve-se em "O que comprou".

- 18/12: o dono disse que não lia. Melhorias: (1) modo "Apontar a câmara ao QR" (getUserMedia, lê continuamente; guarda o fotograma como foto da fatura); (2) na fotografia, procura também em pedaços sobrepostos (2x2, 3x3, 5x5 ampliados até 2x). Fotos muito desfocadas continuam ilegíveis: usar o modo câmara.

## Página de faturas de compras (/faturas)
- Página própria, como a da Equipa e a das Finanças, com o mesmo link de responsável.
- Nova fatura: câmara ao código QR ou fotografia; lê valor, data, IVA, n.º e NIF; avisa duplicados e falta do NIF da empresa; lembra o nome da loja por NIF.
- Procurar: pesquisa livre (loja, o que comprou, NIF, n.º, valor), filtros por mês, loja, obra e categoria; ordenar por data, valor ou loja.
- Cartões com a foto de cada fatura; abrir para ver em grande, corrigir ou apagar. "Onde compro mais" por loja. Copiar para Excel.
- Guardam-se nos mesmos movimentos das Finanças (contam lá também). Nas Finanças fica só o botão "Ver fatura" e um link para esta página.

## Faturas: ler os produtos da fotografia (texto)
- Depois do QR, botão "Fotografar a descrição" (ou "Ler da mesma fotografia"): o telemóvel lê o texto impresso (Tesseract, em português, sem serviços pagos) e tira as linhas de produtos com preço e quantidade.
- Os produtos vão logo para "O que comprou"; dá para corrigir nomes, tirar o visto, ou usar o texto todo. Mostra a soma dos produtos ao lado do total da fatura.
- Guarda-se a lista de produtos e a foto da descrição; a pesquisa encontra a fatura pelo nome de um produto.
- Os ficheiros do leitor (equipa/ocr/) não estão no repositório: o build.sh copia-os de node_modules na construção.
- Ajuste: a leitura passa a apanhar também a descrição em texto sem preço por linha (faturas de serviço: "Pintura da sala…", "Mão de obra…"), junta frases partidas em várias linhas, e começa no cabeçalho "Descrição/Artigo" e acaba no "Total". O campo passou a "Descrição (o que comprou ou o que foi feito)", em caixa grande, e a caixa da foto da descrição aparece logo a seguir ao QR.
- Correção: em faturas A4 com tabela "Ref. | Descrição | Qtd | Preço | Total" a palavra "Total" do cabeçalho cortava a descrição toda. Agora o fim só conta numa linha de total com valor; o cabeçalho é qualquer linha com "Descrição/Designação"; tira o código do artigo e as colunas "20 UN 4,95"; e se não conseguir separar, escreve todo o texto lido em vez de nada.
- Teste com uma fatura real (Obramat, FS com tabela, papel com o verso a transparecer e marca de água): antes saía lixo. Agora a imagem é ampliada até 2x e limpa (cada ponto comparado com a média à volta: tira o cinzento das linhas da tabela e o texto do verso), lê-se duas vezes (limpa e normal) e fica a leitura com mais produtos; a descrição acaba em "Pagamentos efetuados/Total detalhado"; linhas de ruído são ignoradas. Resultado: "Massa juntas ce78 24h 25kg; Massa juntas ce78 2h 25kg; Perfil alheta 20mm aco sem aba 3m galv (7)".

## Finanças: Resumo com tabelas e animações, separador Contabilista
- Resumo: quadro principal com faturação, recebido, gastos, resultado, margem e caixa (os números contam até ao valor); gráfico de entradas e saídas dos últimos 6 meses com tabela; tabela de comparação (este mês, mês anterior, este ano); gráfico circular dos gastos por categoria com tabela. As animações só correm ao abrir o separador e respeitam "reduzir movimento".
- Novo separador Contabilista: lista do que há a pagar nos próximos 4 meses (impostos, IVA, IUC), com o valor de cada mês e "Marcar como pago"; IVA por período (trimestral ou mensal): liquidado das entradas com "IVA incluído", dedutível das faturas com o NIF da empresa, valores do contabilista por cima, prazo dia 20/25 do 2.º mês; registo de impostos e pagamentos com "Juntar os habituais" (Segurança Social, IRS retido, contabilista, IRC, IES, seguro de acidentes de trabalho).
- Impostos entram nos avisos, no calendário, no fluxo de caixa e nos custos fixos (média por mês).
- Servidor: listas novas `impostos` e `iva`, definição `contab.regime`.

## Instalar como aplicação (telemóvel e computador)
- Cada página pode ser instalada com ícone próprio: Equipa, Finanças, Faturas e a página de cada trabalhador ("Obra Almir"…). Abre sem a barra do navegador.
- Botão "Instalar como aplicação" no rodapé (no iPhone mostra os passos: Partilhar → Adicionar ao ecrã principal).
- A chave fica no endereço (#k=…) para o iPhone a guardar no atalho. Se a aplicação instalada pedir o link, basta colá-lo uma vez no campo "Cole aqui o seu link".
- Ficheiros: app-*.webmanifest, icons/, pwa.js.

## Correção: dinheiro em caixa
- O "em caixa" só contava os movimentos a partir da data de início (17/12) e deixava de fora os de 4/12 e 14/12, por isso mostrava cerca de −1 050 € em vez de +5 550 €. Agora conta todos os movimentos registados; o "dinheiro em caixa inicial" passa a ser o que havia antes do primeiro movimento.

## Obras com ou sem IVA
- Cada obra tem "IVA": sem IVA, 23% ou 6% (habitação / primeira casa), e "IVA aplicado": sobre o total, sobre 50% ou sobre 30% do orçamento.
- O valor fechado é sem IVA; a obra mostra o IVA e o total a receber do cliente. "Por receber" passa a contar o total com IVA.
- Os pagamentos recebidos de uma obra com IVA levam automaticamente a sua parte de IVA para o IVA liquidado do Contabilista (se não escrever outro valor em "IVA incluído"). A faturação e a margem continuam sem IVA.

## Contabilista: IVA das obras
- Novo quadro "IVA das obras": para cada obra com IVA mostra o valor sem IVA, o IVA da obra, a parte já recebida nos pagamentos e a parte por receber, com totais.
- Mostra a estimativa a entregar ao Estado: IVA das obras menos o IVA das compras com o NIF da empresa.
- Novo número no topo do Contabilista: IVA de todas as obras e quanto ainda está por receber.

## Números com pontos
- Os valores em euros passam a ter ponto nos milhares e vírgula nos cêntimos (ex.: 5.549,91 €, 400.000 €), em todas as páginas.

## Obras: parcelas de pagamento
- Cada obra pode ter até 4 parcelas, cada uma em % do total (com IVA se a obra tiver IVA), com descrição e data prevista. Também se escrevem as % ao criar a obra.
- A obra mostra a tabela das parcelas: valor, data, estado (paga, falta X, atrasada, por receber). O dinheiro recebido paga as parcelas por ordem.
- "Registar pagamento" (carregar duas vezes para confirmar) cria a entrada em Movimentos com o valor que falta dessa parcela.
- O Resumo ("Por receber das obras") mostra a próxima parcela de cada obra.

## Obras: etapas com valores
- Cada etapa pode ter capítulo, descrição, quantidade com unidade (m², ml, un, vg…) e o valor fechado (sem IVA, faturação bruta).
- Em cada etapa escreve-se o que se gastou em material e em mão de obra; a margem (faturação líquida) é calculada: fechado − material − mão de obra.
- No topo das etapas: totais de fechado, material, mão de obra e margem, de todas as etapas e só das feitas; aviso se as etapas não somarem o valor fechado da obra.
- "Juntar etapa" com todos os campos; "Editar etapa" em cada uma. Descrições longas mostram 2 linhas (carregar para ler tudo).
- Os orçamentos enviados por link são passados para a obra (etapas por artigo, com capítulo, descrição, m² e valor; cliente, IVA e parcelas).

## Custos por etapa, trabalhos a mais e documentos
- Cada etapa tem um identificador fixo. Faturas e gastos (Finanças e página Faturas) podem ser ligados a uma etapa da obra: entram sozinhos no material da etapa (Salários e Subempreitadas contam como mão de obra).
- Os trabalhadores escolhem a etapa no registo do dia: os dias contam sozinhos como mão de obra da etapa (dias × diária). A equipa só vê os nomes das etapas, nunca valores.
- Material e mão de obra da etapa = automático + o que se escreve à mão. A margem usa o total.
- Trabalhos a mais por obra: pedido, valor sem IVA, dia, aprovação do cliente e como aprovou, gastos. Os aprovados somam ao valor a receber e ao IVA; "Registar pagamento" cria a entrada (com IVA).
- Contabilista: documentos da empresa com validade (alvará, seguros, certidões de não dívida), com "Juntar os habituais". Avisos no Resumo quando estão a caducar.

## Diário de obra (primeira versão)
- Nova página Diário (/diario), ao lado de Equipa, Finanças e Faturas.
- Por obra: ligar o diário, link só daquela obra para o cliente (copiar ou enviar por WhatsApp), ver como o cliente, próximos passos.
- Registos diários da equipa nessa obra aparecem "por ver": escolher as fotos boas, ajustar o texto, mostrar ou não quem trabalhou, e "Mostrar ao cliente". Ou "Não mostrar".
- Publicações próprias com texto, etapa e fotos.
- Página do cliente (/obra#o=…&c=…): percentagem e barra de andamento pelas etapas feitas, próxima etapa, próximos passos, etapas por capítulo, linha do tempo com fotos. Sem valores. Fotos só as publicadas.
- Na página da equipa, cada registo com obra tem "Mostrar ao cliente no diário".

## Parcelas fora dos "Dados da obra"
- As parcelas deixam de estar em "Dados da obra" e no formulário de obra nova: vêm do orçamento (link). Para corrigir, "Alterar parcelas" na própria secção das parcelas.
- Faturação do ano: valor fechado de cada obra no dia do fecho + trabalhos a mais aprovados no dia do pedido. Os pagamentos dos clientes contam no recebido e na caixa.
- Pagamentos de trabalhos a mais não contam para as parcelas.

## Novo visual (azul marinho, creme e coral)
- Cores: azul marinho #14213D, creme #F4EDE0, coral #F25C54 (modo claro e escuro).
- Logótipo completo no topo (símbolo + PARÂMETRO IMAGINARIO) numa placa creme; favicon e ícones das aplicações novos em creme.
- Cartões arredondados com sombra suave, botões e separadores em pílula, botão principal coral.
- Estados das obras com cor própria: Em curso verde, Fechada/por começar azul, Orçamento amarelo, Concluída azul marinho, Não avançou cinzento. Cartão de crédito coral e crédito rosado.
