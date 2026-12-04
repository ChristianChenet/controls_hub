import { createRequire } from 'node:module';

const { convert } = createRequire(import.meta.url)('html-to-text') as {
  convert: (html: string, options: Record<string, unknown>) => string;
};

export function textoEmailAmazon(email: { text?: string; html?: string | false }) {
  if (email.text?.trim()) return email.text;
  if (!email.html) return '';
  // O template Amazon inclui um preheader de envio fora do conteúdo principal.
  // Sem quebra automática, descrição e valores permanecem na mesma linha do campo.
  return convert(email.html, {
    wordwrap: false,
    baseElements: { selectors: ['td.endrTextContent'] },
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'img', format: 'skip' }
    ]
  });
}

type EmailParaAmazon = {
  text?: string;
  html?: string | false;
  from?: { value: { address?: string }[] };
};

const dominioAmazon = /@(?:[a-z0-9-]+\.)*amazon\.(?:com|com\.br)$/i;
const dominioInterno = /@(?:monvizo\.com\.br|aac-ambiente\.com\.br)$/i;

export function identificarEmailAmazon(email: EmailParaAmazon) {
  const remetentes = email.from?.value.map(valor => valor.address ?? '') ?? [];
  const direto = remetentes.some(endereco => dominioAmazon.test(endereco));
  const encaminhado = !direto && remetentes.some(endereco => dominioInterno.test(endereco));
  if (!direto && !encaminhado) return null;
  // Na conversão completa, o cabeçalho e a assinatura do encaminhamento ficam no histórico.
  // O financeiro recebe somente o conteúdo a partir da saudação original da Amazon.
  const recebido = encaminhado && email.html ? convert(email.html, {
    wordwrap: false,
    selectors: [
      { selector: 'a', options: { ignoreHref: true } },
      { selector: 'img', format: 'skip' }
    ]
  }) : textoEmailAmazon(email);
  const normalizado = recebido.replace(/^\uFEFF/, '').replace(/\u00a0/g, ' ').normalize('NFC')
    .replace(/^[ \t]*(?:>[ \t]*)+/gm, '');
  const inicio = /^[ \t]*Parabéns, você tem um novo pedido na Amazon!/m.exec(normalizado);
  if (!inicio) return null;
  const corpo = normalizado.slice(inicio.index).trim();
  const cabecalho = normalizado.slice(0, inicio.index);
  const remetenteOriginal = direto ? remetentes.find(endereco => dominioAmazon.test(endereco)) ?? null
    : [...cabecalho.matchAll(/^(?:De|From|Remetente):[^\r\n]*?([a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9-]+\.)*amazon\.(?:com\.br|com))(?=[\s>\]]|$)/gmi)]
      .at(-1)?.[1] ?? null;
  return { corpo, corpoRecebido: encaminhado ? recebido : corpo, encaminhado, remetenteOriginal };
}
