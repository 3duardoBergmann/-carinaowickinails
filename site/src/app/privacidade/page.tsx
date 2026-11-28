import type { Metadata } from 'next';
import { SimplePage } from '@/components/layout/SimplePage';
import { business } from '@/content/business';
import styles from './privacidade.module.css';

export const metadata: Metadata = {
  title: 'Política de privacidade',
  description: 'Como a Carina Owicki Nail Designer trata os dados informados no agendamento online.',
  alternates: { canonical: '/privacidade' },
};

export default function PrivacidadePage() {
  return (
    <SimplePage title="Política de privacidade" lede="Última atualização: 28 de novembro de 2026.">
      <div className={styles.prose}>
        <h2>Quem cuida dos seus dados</h2>
        <p>
          {business.name} ({business.studio}), {business.address.street}, {business.address.city} – {business.address.state}. Contato:
          WhatsApp {business.whatsapp.display}.
        </p>

        <h2>Quais dados coletamos e por quê</h2>
        <ul>
          <li>
            <strong>Nome e celular</strong> (obrigatórios): para registrar a reserva, identificar você no atendimento e
            avisar sobre mudanças de horário.
          </li>
          <li>
            <strong>E-mail</strong> (opcional): para enviar o código de acesso a &quot;Meus agendamentos&quot;, quando
            disponível.
          </li>
          <li>
            <strong>Observações</strong> (opcional): o que você escrever para a Carina sobre o atendimento. Não informe
            dados de saúde ou documentos.
          </li>
          <li>
            <strong>Serviços, datas, horários e valores</strong> dos seus agendamentos, para organizar a agenda e o
            histórico de atendimentos.
          </li>
          <li>
            <strong>Registros técnicos mínimos</strong> (endereço IP de forma temporária) para limitar tentativas
            repetidas e proteger o sistema contra abuso.
          </li>
        </ul>
        <p>
          A base legal é a execução do serviço que você solicitou (art. 7º, V, da LGPD) e o legítimo interesse em manter
          o sistema seguro (art. 7º, IX).
        </p>

        <h2>Com quem compartilhamos</h2>
        <p>
          Não vendemos nem compartilhamos seus dados para publicidade. Eles ficam armazenados em provedores de
          infraestrutura contratados para hospedar o site e o banco de dados, e podem ser usados por serviços de envio
          de SMS ou e-mail apenas para mandar o código de acesso.
        </p>

        <h2>Por quanto tempo</h2>
        <p>
          Mantemos o histórico de agendamentos enquanto você for cliente, ou até você pedir a exclusão, exceto quando a
          lei exigir guarda por mais tempo. Códigos de verificação expiram em 10 minutos.
        </p>

        <h2>Seus direitos</h2>
        <p>
          Você pode pedir acesso, correção ou exclusão dos seus dados, ou tirar dúvidas, pelo WhatsApp{' '}
          <a className="link-draw" href={business.whatsapp.url} target="_blank" rel="noreferrer">
            {business.whatsapp.display}
          </a>
          .
        </p>

        <h2>Cookies</h2>
        <p>
          O site usa apenas cookies necessários: um para manter o acesso a &quot;Meus agendamentos&quot; por 30 minutos
          depois da verificação e, no painel administrativo, o de login. Não usamos cookies de publicidade nem de
          rastreamento.
        </p>
      </div>
    </SimplePage>
  );
}
