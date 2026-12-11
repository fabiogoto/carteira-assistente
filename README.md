# Carteira — Assistente de investimentos

Painel responsivo para acompanhar posições, preços médios e cotações. O projeto parte da estrutura da aba **Investimentos** da planilha, sem copiar ativos, quantidades ou valores para os arquivos do site.

## Rodar localmente

1. Instale Node.js 22 ou superior.
2. Rode `npm install`.
3. Rode `npm run dev` e abra o endereço local mostrado pelo Vite.

Para testar também a função de cotações localmente, instale o Netlify CLI e rode `netlify dev` na pasta do projeto.

## Importar a planilha

Use **Importar planilha** e selecione o arquivo `.xlsx`. A leitura acontece no navegador. O app procura a aba `Investimentos` e mapeia tipo, data de compra, ativo, quantidade, valor de compra e valor atual. Os dados ficam no `localStorage` deste navegador e não são enviados para uma conta ou banco de dados.

## Cotações

O endpoint Netlify `/.netlify/functions/quotes` consulta ações e FIIs da B3 pela [brapi](https://brapi.dev/docs/acoes). Defina `BRAPI_TOKEN` nas variáveis de ambiente do site Netlify, com escopo **Functions**, para consultar vários tickers; a chave fica no servidor. Sem token, a API restringe a consulta sem autenticação a tickers isolados. Ativos dos EUA, cripto e Tesouro Direto mantêm o preço manual nesta primeira versão; o painel deixa essa limitação visível. O endpoint limita a frequência de chamadas por IP.

As cotações são informativas e podem ter atraso ou indisponibilidade conforme o provedor. O app não é recomendação de investimento.

## Publicar

Envie o conteúdo desta pasta a um repositório GitHub e conecte o repositório ao Netlify. O `netlify.toml` já define `npm run build`, publicação da pasta `dist` e a função de cotações. Cadastre `BRAPI_TOKEN` diretamente nas variáveis do Netlify, nunca no GitHub.

## Privacidade e próximos passos

- O projeto não inclui a planilha nem suas posições.
- A carteira permanece neste navegador; uma implantação pública não cria login nem sincronização entre dispositivos.
- As requisições automáticas de preço enviam ao endpoint apenas os tickers B3 consultados.
- Persistência em nuvem, autenticação individual, histórico de operações e cotações de todos os mercados exigem uma próxima etapa de arquitetura.
