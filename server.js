const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const axios = require('axios');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

// ─── STORAGE (JSON file — funciona no Railway/Render) ───
const DB_FILE = './subscribers.json';

function loadSubs() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch { return { whatsapp: [], email: [] }; }
}

function saveSubs(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// ─── CALLMEBOT CONFIG (chaves do dono do sistema) ───
// Cada chave aqui é de um número PRÉ-ATIVADO que VAI ENVIAR as mensagens
// O backend usa essas chaves para mandar em nome do sistema
// Adicione quantas quiser para balancear envios
const SENDER_ACCOUNTS = [
  { phone: process.env.WA_PHONE_1, apikey: process.env.WA_KEY_1 },
  { phone: process.env.WA_PHONE_2, apikey: process.env.WA_KEY_2 },
].filter(a => a.phone && a.apikey);

// ─── FOOTBALL API (TheSportsDB — gratuita, sem chave) ───
async function getJogosHoje() {
  try {
    const hoje = new Date().toISOString().split('T')[0];
    const res = await axios.get(
      `https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d=${hoje}&s=Soccer`,
      { timeout: 8000 }
    );
    const events = res.data?.events || [];
    return events.slice(0, 15).map(e => ({
      liga: e.strLeague,
      casa: e.strHomeTeam,
      fora: e.strAwayTeam,
      horario: e.strTime ? e.strTime.slice(0, 5) : '—',
      placarCasa: e.intHomeScore ?? '',
      placarFora: e.intAwayScore ?? '',
      status: e.strStatus === 'Match Finished' ? 'encerrado' : e.strStatus === 'In Progress' ? 'ao_vivo' : 'agendado',
    }));
  } catch (err) {
    console.error('Erro ao buscar jogos:', err.message);
    return [];
  }
}

// ─── FORMATAR MENSAGEM WHATSAPP ───
function formatarMsgWA(jogos, tipo) {
  const data = new Date().toLocaleDateString('pt-BR');
  let linhas = [];

  if (tipo === 'brazil' || tipo === 'copa') {
    linhas = [
      '🇧🇷 Brasil × Marrocos — 13/Jun às 19h (Nova York)',
      '🇧🇷 Brasil × Haiti — 17/Jun às 19h',
      '🇧🇷 Brasil × Escócia — 21/Jun às 21h30',
    ];
  } else {
    const filtrados = tipo === 'live'
      ? jogos.filter(j => j.status === 'ao_vivo')
      : jogos.slice(0, 8);

    linhas = filtrados.map(j => {
      const placar = j.placarCasa !== '' ? ` ${j.placarCasa}-${j.placarFora}` : '';
      const status = j.status === 'ao_vivo' ? ' 🔴' : '';
      return `⚽ ${j.casa} × ${j.fora}${placar}${status} — ${j.horario}`;
    });
  }

  if (linhas.length === 0) linhas = ['Nenhum jogo encontrado para este filtro hoje.'];

  return (
    `⚽ *GoalAlert — ${data}*\n\n` +
    linhas.join('\n') +
    '\n\n🏆 *Copa 2026:* Brasil estreia 13/Jun às 19h!\n' +
    '_GoalAlert — nunca perca um gol_ 🔔'
  );
}

// ─── ENVIAR WHATSAPP via CallMeBot ───
async function enviarWhatsApp(phone, apikey, mensagem) {
  const url = `https://api.callmebot.com/whatsapp.php?phone=${phone}&text=${encodeURIComponent(mensagem)}&apikey=${apikey}`;
  try {
    const res = await axios.get(url, { timeout: 10000 });
    return res.data;
  } catch (err) {
    throw new Error(`CallMeBot error: ${err.message}`);
  }
}

// ─── ENVIAR EMAIL via EmailJS REST API ───
async function enviarEmail(toEmail, assunto, corpo) {
  // Usa a REST API do EmailJS — configure as variáveis de ambiente
  try {
    await axios.post('https://api.emailjs.com/api/v1.0/email/send', {
      service_id: process.env.EMAILJS_SERVICE_ID,
      template_id: process.env.EMAILJS_TEMPLATE_ID,
      user_id: process.env.EMAILJS_PUBLIC_KEY,
      accessToken: process.env.EMAILJS_PRIVATE_KEY,
      template_params: {
        to_email: toEmail,
        subject: assunto,
        message: corpo,
      },
    }, { timeout: 10000 });
    return true;
  } catch (err) {
    console.error('EmailJS error:', err.response?.data || err.message);
    return false;
  }
}

// ══════════════════════════════════════════
// ROTAS DA API
// ══════════════════════════════════════════

// Cadastrar WhatsApp
app.post('/subscribe/whatsapp', async (req, res) => {
  const { phone, tipo } = req.body;
  if (!phone) return res.status(400).json({ error: 'Número obrigatório' });

  const num = phone.replace(/[\s\-\(\)\+]/g, '');
  if (num.length < 8) return res.status(400).json({ error: 'Número inválido' });

  const subs = loadSubs();
  const existe = subs.whatsapp.find(s => s.phone === num);
  if (existe) return res.json({ ok: true, message: 'Já cadastrado!' });

  subs.whatsapp.push({ phone: num, tipo: tipo || 'all', createdAt: new Date().toISOString() });
  saveSubs(subs);

  // Envia mensagem de boas-vindas usando a conta do sistema
  if (SENDER_ACCOUNTS.length > 0) {
    const sender = SENDER_ACCOUNTS[0];
    try {
      const jogos = await getJogosHoje();
      const msg = formatarMsgWA(jogos, tipo || 'all');
      await enviarWhatsApp(num, sender.apikey, msg);
    } catch (e) {
      console.error('Erro boas-vindas WA:', e.message);
    }
  }

  res.json({ ok: true, message: 'Cadastrado com sucesso!' });
});

// Cadastrar Email
app.post('/subscribe/email', async (req, res) => {
  const { email, liga, hora } = req.body;
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Email inválido' });

  const subs = loadSubs();
  const existe = subs.email.find(s => s.email === email);
  if (existe) return res.json({ ok: true, message: 'Já cadastrado!' });

  subs.email.push({ email, liga: liga || 'all', hora: hora || '08:00', createdAt: new Date().toISOString() });
  saveSubs(subs);

  // Envia email de boas-vindas
  const jogos = await getJogosHoje();
  const corpo = jogos.slice(0, 8).map(j =>
    `${j.liga}: ${j.casa} × ${j.fora} — ${j.horario}`
  ).join('\n');

  await enviarEmail(
    email,
    '⚽ GoalAlert — Você está cadastrado!',
    `Olá!\n\nVocê receberá os jogos do dia todos os dias às ${hora}.\n\nJogos de hoje:\n${corpo}\n\n🇧🇷 Brasil na Copa 2026: estreia 13/Jun às 19h!\n\n— GoalAlert`
  );

  res.json({ ok: true, message: 'Cadastrado! Verifique seu email.' });
});

// Buscar jogos do dia (para o frontend)
app.get('/jogos', async (req, res) => {
  const jogos = await getJogosHoje();
  res.json(jogos);
});

// Descadastrar
app.delete('/unsubscribe', (req, res) => {
  const { phone, email } = req.body;
  const subs = loadSubs();
  if (phone) subs.whatsapp = subs.whatsapp.filter(s => s.phone !== phone.replace(/[\s\-\(\)\+]/g,''));
  if (email) subs.email = subs.email.filter(s => s.email !== email);
  saveSubs(subs);
  res.json({ ok: true });
});

// Health check
app.get('/', (req, res) => res.json({ status: 'GoalAlert API running 🚀' }));

// ══════════════════════════════════════════
// CRON JOBS — envio automático
// ══════════════════════════════════════════

// Envia WhatsApp todos os dias às 8h (horário de Brasília = UTC-3)
cron.schedule('0 11 * * *', async () => {
  console.log('[CRON] Enviando alertas WA diários...');
  if (SENDER_ACCOUNTS.length === 0) return console.warn('Nenhuma conta sender configurada');

  const subs = loadSubs();
  const jogos = await getJogosHoje();

  for (const sub of subs.whatsapp) {
    const sender = SENDER_ACCOUNTS[Math.floor(Math.random() * SENDER_ACCOUNTS.length)];
    const msg = formatarMsgWA(jogos, sub.tipo);
    try {
      await enviarWhatsApp(sub.phone, sender.apikey, msg);
      await sleep(2000); // respeita rate limit do CallMeBot
    } catch (e) {
      console.error(`Erro WA para ${sub.phone}:`, e.message);
    }
  }
  console.log(`[CRON] ${subs.whatsapp.length} msgs WA enviadas`);
});

// Envia emails às 8h, 9h e 18h conforme preferência do usuário
['0 11 * * *', '0 12 * * *', '0 21 * * *'].forEach(schedule => {
  const hora = schedule === '0 11 * * *' ? '08:00' : schedule === '0 12 * * *' ? '09:00' : '18:00';
  cron.schedule(schedule, async () => {
    console.log(`[CRON] Enviando emails das ${hora}...`);
    const subs = loadSubs();
    const jogos = await getJogosHoje();
    const hoje = new Date().toLocaleDateString('pt-BR');

    for (const sub of subs.email.filter(s => s.hora === hora)) {
      const filtrados = sub.liga === 'all' ? jogos : jogos.filter(j =>
        j.liga?.toLowerCase().includes(sub.liga.toLowerCase())
      );
      const corpo = filtrados.slice(0, 10).map(j =>
        `${j.liga}: ${j.casa} × ${j.fora} — ${j.horario}`
      ).join('\n') || 'Nenhum jogo encontrado para sua liga hoje.';

      await enviarEmail(
        sub.email,
        `⚽ GoalAlert — Jogos de hoje ${hoje}`,
        `Bom dia!\n\nJogos de hoje:\n\n${corpo}\n\n🏆 Copa 2026: Brasil × Marrocos em 13/Jun às 19h!\n\n— GoalAlert 🔔`
      );
      await sleep(1000);
    }
  });
});

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

app.listen(PORT, () => console.log(`✅ GoalAlert backend rodando na porta ${PORT}`));
