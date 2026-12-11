# Carteira — Assistente de investimentos

Painel responsivo para acompanhar posições, preços médios e cotações. O projeto parte da estrutura da aba **Investimentos** da planilha, sem copiar ativos, quantidades ou valores para os arquivos do site.

## Rodar localmente

1. Instale Node.js 22 ou superior.
2. Rode `npm install`.
3. Rode `npm run dev` e abra o endereço local mostrado pelo Vite.

Para testar também a função de cotações localmente, instale o Netlify CLI e rode `netlify dev` na pasta do projeto.

## Importar a carteira

Use **Importar planilha** e selecione um arquivo `.xlsx` ou `.xls`. A leitura acontece no navegador; o arquivo não é enviado ao site.

### Excel da B3

Na Área do Investidor da B3, exporte o relatório de **Negociação** com o maior período disponível (desde a primeira compra) e importe esse Excel. O app procura as colunas de data, ativo/código, compra ou venda, quantidade e preço/valor. Ele consolida compras e vendas por ticker, estima o preço médio pelo custo das compras e guarda as datas de compra encontradas. Vendas são descontadas pelo custo médio da posição.

O relatório precisa incluir o histórico completo para que vendas anteriores não deixem a posição incorreta. Esta versão importa negociações de compra e venda de ativos listados; não reconstrói transferências, eventos corporativos, proventos, custos operacionais ou saldos de Tesouro Direto. Se os títulos ou cabeçalhos do arquivo exportado forem diferentes, envie uma amostra do Excel (pode ocultar seus dados pessoais) para adaptar o mapeamento. Não envie senha nem código de acesso da B3.

Ao importar um relatório da B3 com posições já cadastradas, confirme a substituição. Os dados consolidados ficam no `localStorage` deste navegador e não são enviados para uma conta ou banco de dados. A importação não conecta sua conta B3 nem sincroniza automaticamente operações futuras.

Planilhas próprias seguem aceitas: o app procura a aba `Investimentos` (ou a primeira aba) e mapeia tipo, data de compra, ativo, quantidade, valor de compra e valor atual.

## Cotações

O endpoint Netlify `/.netlify/functions/quotes` consulta ações e FIIs da B3 pela [brapi](https://brapi.dev/docs/acoes). Defina `BRAPI_TOKEN` nas variáveis de ambiente do site Netlify, com escopo **Functions**, para consultar vários tickers; a chave fica no servidor. Sem token, a API restringe a consulta sem autenticação a tickers isolados. Ativos dos EUA, cripto e Tesouro Direto mantêm o preço manual nesta primeira versão; o painel deixa essa limitação visível. O endpoint limita a frequência de chamadas por IP.

As cotações são informativas e podem ter atraso ou indisponibilidade conforme o provedor. O app não é recomendação de investimento.

## Publicar

Envie o conteúdo desta pasta a um repositório GitHub e conecte o repositório ao Netlify. O `netlify.toml` já define `npm run build`, publicação da pasta `dist` e a função de cotações. Cadastre `BRAPI_TOKEN` diretamente nas variáveis do Netlify, nunca no GitHub.

## Privacidade e próximos passos

- O projeto não inclui a planilha nem suas posições.
- A carteira permanece neste navegador; uma implantação pública não cria login nem sincronização entre dispositivos.
- As requisições automáticas de preço enviam ao endpoint apenas os tickers B3 consultados.
- Persistência em nuvem, autenticação individual, sincronização automática com a B3, histórico detalhado de operações e cotações de todos os mercados exigem uma próxima etapa de arquitetura.
