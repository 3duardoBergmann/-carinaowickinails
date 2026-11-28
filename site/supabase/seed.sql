-- =====================================================================
-- Dados iniciais REAIS do catálogo, copiados manualmente da página pública
-- de agendamento atual da Carina (Simples Agenda) em 28/11/2026.
-- Nenhum código, endpoint ou dado de cliente do sistema antigo foi usado.
--
-- PENDENTE DE CONFIRMAÇÃO PELA CARINA (editar no painel /admin):
--   * descrições dos serviços (texto técnico neutro, redigido para o site);
--   * jornada semanal (valor inicial provisório, settings.hours_confirmed = false);
--   * política de cancelamento.
-- =====================================================================

insert into professionals (id, name, bio, sort)
values ('7c0d1a52-3f7e-4a43-9a51-0c5d8f1a0001', 'Carina Owicki', 'Nail designer', 0)
on conflict (id) do nothing;

insert into services (id, name, category, price_cents, duration_min, sort, description) values
  ('5e1f0a11-0000-4000-8000-000000000001', 'Alongamento',                'Alongamento e gel', 21000, 90, 10, 'Extensão da unha natural em gel, com modelagem e acabamento.'),
  ('5e1f0a11-0000-4000-8000-000000000002', 'Manutenção de alongamento',  'Alongamento e gel', 16000, 60, 20, 'Reposição do crescimento e reforço do alongamento em gel.'),
  ('5e1f0a11-0000-4000-8000-000000000003', 'Banho de gel',               'Alongamento e gel', 17000, 60, 30, 'Camada de gel sobre a unha natural, para mais resistência sem alongar.'),
  ('5e1f0a11-0000-4000-8000-000000000004', 'Manutenção de banho de gel', 'Alongamento e gel', 16000, 60, 40, 'Reposição do gel na área de crescimento da unha.'),
  ('5e1f0a11-0000-4000-8000-000000000005', 'Esmaltação em gel',          'Esmaltação em gel', 9000,  60, 50, 'Esmalte em gel nas mãos, com secagem em cabine.'),
  ('5e1f0a11-0000-4000-8000-000000000006', 'Esmaltação em gel Pé',       'Esmaltação em gel', 9000,  60, 60, 'Esmalte em gel nos pés, com secagem em cabine.'),
  ('5e1f0a11-0000-4000-8000-000000000007', 'Esmaltação em gel pé e mão', 'Esmaltação em gel', 16000, 90, 70, 'Esmalte em gel nas mãos e nos pés, no mesmo horário.'),
  ('5e1f0a11-0000-4000-8000-000000000008', 'Mão simples',                'Tradicional e spa', 4000,  60, 80, 'Cutilagem e esmaltação tradicional nas mãos.'),
  ('5e1f0a11-0000-4000-8000-000000000009', 'Pé simples',                 'Tradicional e spa', 5000,  60, 90, 'Cutilagem e esmaltação tradicional nos pés.'),
  ('5e1f0a11-0000-4000-8000-000000000010', 'Mão e pé simples',           'Tradicional e spa', 9000,  90, 100, 'Cutilagem e esmaltação tradicional nas mãos e nos pés.'),
  ('5e1f0a11-0000-4000-8000-000000000011', 'Spa dos Pés',                'Tradicional e spa', 6000,  60, 110, 'Momento de cuidado para os pés, com esfoliação e hidratação.')
on conflict (id) do nothing;

insert into professional_services (professional_id, service_id)
select '7c0d1a52-3f7e-4a43-9a51-0c5d8f1a0001', id from services
on conflict do nothing;

-- Jornada PROVISÓRIA (terça a sábado, 09:00–20:00). Confirmar com a Carina.
insert into weekly_hours (professional_id, weekday, start_time, end_time)
select '7c0d1a52-3f7e-4a43-9a51-0c5d8f1a0001', d, '09:00', '20:00'
from generate_series(2, 6) d
on conflict (professional_id, weekday) do nothing;

update settings set
  cancellation_policy = 'Cancelamentos e reagendamentos pelo site podem ser feitos com até 24 horas de antecedência. Depois disso, fale com a Carina pelo WhatsApp.'
where id = 1 and cancellation_policy = '';
