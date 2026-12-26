# PROJECT FENIX — Central de Comando PWA

Aplicativo web progressivo (PWA) estático. O frontend pode ser publicado no GitHub Pages ou como Render Static Site. O modelo Python/LLM continua hospedado separadamente no Render; esta interface se conecta a ele por HTTPS.

## Arquivos
- `index.html` — central de comando responsiva
- `manifest.webmanifest` — identidade e instalação PWA
- `service-worker.js` — cache do app shell para abrir a interface offline
- `css/style.css` — interface Matrix escura, painel de status e núcleo circular de fumaça
- `js/app.js` — chat, voz, câmera, executor remoto e integração API
- `js/matrix.js` e `js/smoke-audio.js` — efeitos visuais e áudio
- `assets/` — ícones do aplicativo

## Configurar a API do modelo
1. Publique o frontend em HTTPS.
2. Abra o app e toque no botão de configurações (⚙).
3. Cole a URL pública do serviço Python no Render, por exemplo `https://seu-servico.onrender.com`.
4. Toque em **Testar conexão** e depois em **Salvar URL**.

### Contrato de API esperado pelo frontend
- `GET /health` — retorna JSON; idealmente `{ "status": "ok" }` ou `{ "ok": true }`.
- `POST /chat` — recebe `{ "message": "...", "history": [...], "provider": "default" }` e retorna uma das propriedades `reply`, `response`, `message` ou `output`.
- `POST /run-code` — recebe `{ "code": "...", "language": "python" }` e retorna `stdout`, `stderr` e `exit_code`.

Se seu backend usa rotas ou formatos diferentes, adapte esses caminhos/campos em `js/app.js`. Configure CORS no backend para aceitar o domínio do GitHub Pages ou Render Static Site. Não coloque chaves secretas no JavaScript do navegador.

## Publicar no GitHub Pages
1. Extraia o ZIP e envie o conteúdo diretamente para a raiz do repositório.
2. No GitHub, abra **Settings → Pages**.
3. Escolha **Deploy from a branch**, branch `main` e pasta `/(root)`.
4. Salve e aguarde a publicação. Abra o endereço HTTPS gerado.

## Publicar no Render Static Site
1. Conecte o repositório GitHub ao Render e crie um **Static Site**.
2. Build Command: vazio.
3. Publish Directory: `.`
4. Faça o deploy e abra o endereço HTTPS.

## Instalação e modo offline
Em um navegador compatível, abra o site HTTPS e escolha **Instalar app** (ou use o menu do navegador → Adicionar à tela inicial). O service worker armazena os arquivos da interface para que ela possa abrir sem internet. Chat, clima remoto, status do servidor e execução Python exigem conexão com seus serviços.

## Indicadores
Latência e conexão são medidas pelo endpoint `/health`. Clima, batimentos cardíacos e oxigenação aparecem como `—` até que uma fonte de dados real seja integrada; o painel não inventa leituras.
