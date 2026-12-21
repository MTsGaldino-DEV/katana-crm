// Preenchimento das mensagens e lista do que fazer hoje.
const reais = (cents) => {
  const inteiro = Math.floor(cents / 100);
  const resto = cents % 100;
  return resto ? `${inteiro},${String(resto).padStart(2, '0')}` : String(inteiro);
};

// Variável sem valor fica como está.
const preencher = (texto, valores) =>
  texto.replace(/\{(nome|link_previa|link_whatsapp|entrada|mensalidade)\}/g, (inteiro, chave) => valores[chave] || inteiro);

function linkWhatsapp(numero) {
  const digitos = String(numero).replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return `https://wa.me/55${digitos}?text=Fechou%2C%20quero%20minha%20p%C3%A1gina`;
}

const dataSP = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const diasEntre = (de, ate) => Math.round((Date.parse(ate) - Date.parse(de)) / 86400000);
const plural = (n) => `${n} ${n === 1 ? 'barbearia' : 'barbearias'}`;

const ACAO_FIXA = { aceitou: 'Fechar no WhatsApp', preco: 'Enviar o preço', enviar: 'Enviar a abertura', revisar: 'Revisar a página', criar: 'Colar os links', subir: 'Subir na vercel' };
const ORDEM = ['aceitou', 'preco', 'apresentado', 'enviar', 'subir', 'revisar', 'criar'];

// Dia do follow-up a mandar hoje (2, 5 ou 7) ou null; passados 7 dias não há mais o que mandar.
function followupDevido(lead, hoje) {
  if (!lead.apresentadoEm || lead.respondeuEm) return null; // quem respondeu não recebe follow-up
  const dias = diasEntre(dataSP(lead.apresentadoEm), hoje);
  if (dias > 7) return null;
  return [2, 5, 7].filter((dia) => dias >= dia && !(lead.followups ?? []).includes(dia)).pop() ?? null;
}

function acaoApresentado(lead, hoje) {
  if (!lead.apresentadoEm || lead.respondeuEm) return null;
  if (diasEntre(dataSP(lead.apresentadoEm), hoje) > 7) return 'Marcar como perdido (sem resposta)';
  const dia = followupDevido(lead, hoje);
  return dia ? `Follow-up do dia ${dia}` : null;
}

// Link do WhatsApp do lead com a mensagem pronta; null se o telefone não tem 10 ou 11 dígitos.
function linkMensagem(telefone, texto) {
  const digitos = String(telefone ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  return /^\d{10,11}$/.test(digitos) ? `https://wa.me/55${digitos}?text=${encodeURIComponent(texto)}` : null;
}

function tarefasDeHoje(leads, hoje) {
  // Quem respondeu no WhatsApp passa na frente. Em Preço e Aceitou a ação já é responder.
  const tarefas = leads.filter((l) => l.respondeuEm && ['abordado', 'apresentado'].includes(l.status))
    .map((l) => ({ leadId: l.id, nome: l.nome, acao: 'Responder no WhatsApp' }));
  for (const status of ORDEM) {
    for (const lead of leads.filter((item) => item.status === status)) {
      const acao = status === 'apresentado' ? acaoApresentado(lead, hoje) : ACAO_FIXA[status];
      if (acao) tarefas.push({ leadId: lead.id, nome: lead.nome, acao });
    }
  }
  const avaliar = leads.filter((item) => item.status === 'avaliar').length;
  if (avaliar) tarefas.push({ leadId: null, nome: plural(avaliar), acao: 'Avaliar se compensa' });
  return tarefas;
}

module.exports = { preencher, reais, linkWhatsapp, linkMensagem, followupDevido, tarefasDeHoje, dataSP };
