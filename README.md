# Carteira — Assistente de investimentos

Painel responsivo para acompanhar posições, preços médios e cotações. O projeto parte da estrutura da aba **Investimentos** da planilha, sem copiar ativos, quantidades ou valores para os arquivos do site.

## Rodar localmente

1. Instale Node.js 22 ou superior.
2. Rode `npm install`.
3. Rode `npm run dev` e abra o endereço local mostrado pelo Vite.

Para testar também a função de cotações localmente, instale o Netlify CLI e rode `netlify dev` na pasta do projeto.

## Importar a carteira

Use **Importar arquivos** e selecione um arquivo `.xlsx` ou `.xls`. A leitura acontece no navegador; os arquivos não são enviados ao site.

### Excel da B3

Para importar a carteira completa, exporte **Minha carteira/Posição**, **Extratos > Negociação** e **Extratos > Movimentação** na Área do Investidor da B3. No seletor, escolha os três Excels juntos (use `Command` no Mac ou `Ctrl` no Windows). Posição fornece quantidade e preço atuais; Negociação fornece compras, vendas e datas; Movimentação fornece proventos pagos. Depois, você pode importar só um novo extrato de Movimentação para acrescentar pagamentos sem alterar os ativos.

Quando o histórico estiver incompleto ou o saldo não conciliar, ações, FIIs e BDRs ainda são importados com a quantidade atual, mas sem custo médio ou datas de compra. O resultado da carteira considera somente ativos com custo conhecido. A importação também lê Tesouro Direto e Renda Fixa da planilha de posição; os valores dessas classes vêm do relatório, sem cotação automática. A planilha de Negociação sozinha só pode reconstruir posições quando todas as compras anteriores às vendas estão no arquivo.

O extrato de Movimentação adiciona créditos classificados como dividendos, JCP, rendimentos e juros, agrupados por data, mês e ativo. Reimportações não duplicam lançamentos idênticos. Transferências, eventos corporativos, proventos provisionados e custos operacionais não entram nesse histórico. O resultado de cada ativo na tabela soma a valorização de mercado (quando há custo de compra) aos proventos pagos associados ao ticker, e mostra essa composição logo abaixo do valor. A rentabilidade percentual usa o custo conhecido como base. O **Resultado acumulado** soma a valorização das posições com custo conhecido aos proventos pagos importados. Ao importar Posição, confirme a substituição da carteira atual. Os dados ficam no `localStorage` deste navegador e não são enviados para uma conta ou banco de dados. A importação não conecta sua conta B3 nem sincroniza automaticamente operações futuras.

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
