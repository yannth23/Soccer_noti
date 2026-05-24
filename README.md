# ⚽ GoalAlert — Backend

Backend Node.js que envia notificações de futebol automaticamente via WhatsApp e Email.

-----

## 🚀 Deploy no Railway (grátis)

### 1. Ative sua conta CallMeBot (1 vez só)

> Essa é a conta do **sistema** — ela que manda as msgs pra todos os usuários.

1. Salve o número **+34 644 617 188** no celular
1. Mande no WhatsApp: `I allow callmebot to send me messages`
1. Você receberá uma **chave numérica** — guarde ela

### 2. Configure o EmailJS (grátis — 200 emails/mês)

1. Crie conta em [emailjs.com](https://www.emailjs.com)
1. Adicione um serviço (Gmail, Outlook, etc.)
1. Crie um template com as variáveis: `{{to_email}}`, `{{subject}}`, `{{message}}`
1. Copie: Service ID, Template ID, Public Key, Private Key

### 3. Suba no Railway

```bash
# Instale o Railway CLI
npm install -g @railway/cli

# Login
railway login

# Na pasta do projeto
railway init
railway up
```

Ou conecte direto pelo site [railway.app](https://railway.app) apontando pro seu repositório GitHub.

### 4. Configure as variáveis de ambiente no Railway

No painel do Railway → seu projeto → **Variables**, adicione:

|Variável             |Valor                                 |
|---------------------|--------------------------------------|
|`WA_PHONE_1`         |Seu número sem + (ex: `5511999999999`)|
|`WA_KEY_1`           |Chave recebida do CallMeBot           |
|`EMAILJS_SERVICE_ID` |Do painel EmailJS                     |
|`EMAILJS_TEMPLATE_ID`|Do painel EmailJS                     |
|`EMAILJS_PUBLIC_KEY` |Do painel EmailJS                     |
|`EMAILJS_PRIVATE_KEY`|Do painel EmailJS                     |

### 5. Atualize o frontend

No arquivo `futebol-notificacoes.html`, troque a variável:

```js
const BACKEND_URL = 'https://SEU-PROJETO.up.railway.app';
```

-----

## 📡 Endpoints da API

|Método  |Rota                 |Descrição                   |
|--------|---------------------|----------------------------|
|`GET`   |`/`                  |Health check                |
|`GET`   |`/jogos`             |Jogos do dia (TheSportsDB)  |
|`POST`  |`/subscribe/whatsapp`|Cadastrar número no WhatsApp|
|`POST`  |`/subscribe/email`   |Cadastrar email             |
|`DELETE`|`/unsubscribe`       |Descadastrar                |

### Exemplo de cadastro WhatsApp:

```json
POST /subscribe/whatsapp
{
  "phone": "+5511999999999",
  "tipo": "all"
}
```

-----

## ⏰ Envios automáticos (Cron Jobs)

|Horário (Brasília)|O que acontece                      |
|------------------|------------------------------------|
|08:00             |WhatsApp + Email (quem escolheu 08h)|
|09:00             |Email (quem escolheu 09h)           |
|18:00             |Email (quem escolheu 18h)           |

-----

## 🆓 Deploy no Render (alternativa)

1. Acesse [render.com](https://render.com) → New Web Service
1. Conecte seu repositório GitHub
1. Build command: `npm install`
1. Start command: `node server.js`
1. Adicione as variáveis de ambiente no painel

> ⚠️ No Render free tier, o serviço “dorme” após 15min sem requisições.
> Use o Railway para garantir que os cron jobs rodem sempre.