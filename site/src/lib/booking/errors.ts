export type BookingErrorCode =
  | 'BOOKING_DISABLED'
  | 'INVALID_ITEMS'
  | 'INVALID_NAME'
  | 'INVALID_PHONE'
  | 'INVALID_EMAIL'
  | 'SERVICE_UNAVAILABLE'
  | 'PROFESSIONAL_UNAVAILABLE'
  | 'PROFESSIONAL_NOT_ENABLED'
  | 'SLOT_UNAVAILABLE'
  | 'TOO_SOON'
  | 'TOO_FAR'
  | 'NOT_FOUND'
  | 'INVALID_STATUS'
  | 'POLICY'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'VALIDATION'
  | 'INTERNAL';

export const errorMessages: Record<BookingErrorCode, string> = {
  BOOKING_DISABLED: 'A agenda online ainda não está aberta. Fale com a Carina pelo WhatsApp para marcar.',
  INVALID_ITEMS: 'Escolha de um a oito serviços.',
  INVALID_NAME: 'Informe seu nome completo.',
  INVALID_PHONE: 'Informe um celular válido com DDD, como (51) 99999-9999.',
  INVALID_EMAIL: 'Confira o e-mail informado.',
  SERVICE_UNAVAILABLE: 'Um dos serviços escolhidos não está mais disponível. Revise sua seleção.',
  PROFESSIONAL_UNAVAILABLE: 'A profissional escolhida não está atendendo. Escolha outra.',
  PROFESSIONAL_NOT_ENABLED: 'A profissional escolhida não realiza um dos serviços. Revise as escolhas.',
  SLOT_UNAVAILABLE: 'Esse horário acabou de ser reservado ou não está mais livre. Escolha outro horário.',
  TOO_SOON: 'Esse horário está muito próximo. Escolha um horário com mais antecedência.',
  TOO_FAR: 'Essa data ainda não está aberta para agendamento.',
  NOT_FOUND: 'Agendamento não encontrado.',
  INVALID_STATUS: 'Esse agendamento não pode mais ser alterado.',
  POLICY: 'Pela política do estúdio, essa alteração precisa ser feita direto com a Carina.',
  RATE_LIMITED: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
  UNAUTHORIZED: 'Acesso não autorizado.',
  VALIDATION: 'Confira os dados informados.',
  INTERNAL: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
};

export class BookingError extends Error {
  code: BookingErrorCode;
  constructor(code: BookingErrorCode, message?: string) {
    super(message ?? errorMessages[code]);
    this.code = code;
  }
}

/** Converte erros do banco (exceções das funções SQL, restrição de exclusão) em erros de negócio. */
export function fromDbError(e: unknown): BookingError {
  if (e instanceof BookingError) return e;
  const err = e as { message?: string; code?: string };
  if (err?.code === '23P01') return new BookingError('SLOT_UNAVAILABLE'); // restrição de exclusão
  const msg = err?.message ?? '';
  const known = (Object.keys(errorMessages) as BookingErrorCode[]).find((k) => msg === k);
  if (known) return new BookingError(known);
  console.error('[db]', err?.code, msg);
  return new BookingError('INTERNAL');
}
