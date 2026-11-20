-- =====================================================================
-- ProEstudo · Sprint 2 · Catálogos iniciais
--
-- Opções do formulário atual e do relatório de 2025. São dados reais (não
-- fictícios) e ficam no banco. A equipe completa as listas pelo painel do
-- Supabase ou pelo sistema; itens em uso são desativados, não apagados.
--
-- A confirmar com a ProEstudo (pendências da Sprint 1):
--   • formas de ingresso (lista proposta abaixo);
--   • o restante das intervenções da grade de resultados;
--   • a lista oficial de cursos (aqui vai só uma amostra).
-- =====================================================================

insert into public.polo (nome) values
  ('UFSCar'),
  ('USP');

insert into public.unidade_academica (nome, instituicao, sigla, campus) values
  ('Centro de Ciências Exatas e de Tecnologia',                'UFSCar', 'CCET', 'São Carlos'),
  ('Centro de Educação e Ciências Humanas',                    'UFSCar', 'CECH', 'São Carlos'),
  ('Centro de Ciências Biológicas e da Saúde',                 'UFSCar', 'CCBS', 'São Carlos'),
  ('Centro de Ciências Agrárias',                              'UFSCar', 'CCA',  'Araras'),
  ('Centro de Ciências e Tecnologias para a Sustentabilidade', 'UFSCar', 'CCTS', 'Sorocaba'),
  ('Centro de Ciências em Gestão e Tecnologia',                'UFSCar', 'CCGT', 'Sorocaba'),
  ('Centro de Ciências Humanas e Biológicas',                  'UFSCar', 'CCHB', 'Sorocaba'),
  ('Centro de Ciências da Natureza',                           'UFSCar', 'CCN',  'Lagoa do Sino'),
  ('Escola de Engenharia de São Carlos',                       'USP',    'EESC', 'São Carlos'),
  ('Instituto de Ciências Matemáticas e de Computação',        'USP',    'ICMC', 'São Carlos'),
  ('Instituto de Física de São Carlos',                        'USP',    'IFSC', 'São Carlos'),
  ('Instituto de Química de São Carlos',                       'USP',    'IQSC', 'São Carlos'),
  ('Instituto de Arquitetura e Urbanismo',                     'USP',    'IAU',  'São Carlos');

-- Amostra de cursos. A lista completa vem das listas oficiais das duas universidades.
insert into public.curso (nome, unidade_academica_id, nivel)
select c.nome, u.id, c.nivel
from (values
  ('Ciência da Computação',     'UFSCar', 'CCET', 'graduacao'),
  ('Engenharia de Computação',  'UFSCar', 'CCET', 'graduacao'),
  ('Engenharia Civil',          'UFSCar', 'CCET', 'graduacao'),
  ('Psicologia',                'UFSCar', 'CECH', 'graduacao'),
  ('Pedagogia',                 'UFSCar', 'CECH', 'graduacao'),
  ('Educação',                  'UFSCar', 'CECH', 'pos_graduacao'),
  ('Medicina',                  'UFSCar', 'CCBS', 'graduacao'),
  ('Enfermagem',                'UFSCar', 'CCBS', 'graduacao'),
  ('Engenharia Agronômica',     'UFSCar', 'CCA',  'graduacao'),
  ('Engenharia Civil',          'USP',    'EESC', 'graduacao'),
  ('Engenharia Mecânica',       'USP',    'EESC', 'graduacao'),
  ('Ciências de Computação',    'USP',    'ICMC', 'graduacao'),
  ('Física',                    'USP',    'IFSC', 'graduacao'),
  ('Química',                   'USP',    'IQSC', 'graduacao'),
  ('Arquitetura e Urbanismo',   'USP',    'IAU',  'graduacao')
) as c (nome, instituicao, sigla, nivel)
join public.unidade_academica u on u.instituicao = c.instituicao and u.sigla = c.sigla;

-- Lista proposta, a confirmar com a ProEstudo.
insert into public.forma_ingresso (nome) values
  ('Enem / SiSU'),
  ('Vestibular'),
  ('Provão Paulista'),
  ('Transferência'),
  ('Portador de diploma'),
  ('Ingresso específico (indígenas, refugiados, PEC-G)'),
  ('Processo seletivo de pós-graduação'),
  ('Outra');

-- "Como conheceu o ProEstudo" (formulário atual).
insert into public.canal_divulgacao (nome) values
  ('Indicação de amigos'),
  ('Indicação de professores/coordenação'),
  ('Palestras'),
  ('Redes sociais'),
  ('E-mail institucional'),
  ('Serviços de assistência psicológica'),
  ('Encaminhamento de outros serviços'),
  ('Outros');

-- Temas (pilares da consulta) do relatório de 2025, já unificados entre UFSCar e USP.
insert into public.tema (nome) values
  ('Organização e planejamento'),
  ('Procrastinação'),
  ('Rendimento no estudo'),
  ('Local de estudo'),
  ('Interferências no estudo'),
  ('Sono'),
  ('Lidar com avaliações'),
  ('Material de estudo'),
  ('Método de estudo'),
  ('Adaptação à universidade'),
  ('Aproveitamento em aulas');

-- Intervenções do formulário atual; o tema ligado é opcional.
insert into public.intervencao (nome, tema_id)
select i.nome, t.id
from (values
  ('Planejamento semanal',                          'Organização e planejamento'),
  ('Planejamento mensal',                           'Organização e planejamento'),
  ('Quadro de prioridades (Importância × Urgência)', 'Organização e planejamento'),
  ('Controle de sessão de estudo',                  'Rendimento no estudo'),
  ('Mudança do local de estudo',                    'Local de estudo'),
  ('Teste de novo método de estudo',                'Método de estudo')
) as i (nome, tema)
left join public.tema t on t.nome = i.tema;

-- Ferramentas e orientações do ProEstudo (relatório de 2025).
insert into public.material (nome, tipo) values
  ('Planilha de planejamento semanal',                  'ferramenta'),
  ('Planilha de planejamento mensal',                   'ferramenta'),
  ('Matriz Importância × Urgência',                     'ferramenta'),
  ('Tabela de controle de sessão',                      'ferramenta'),
  ('Enfrentando provas',                                'orientacao'),
  ('Estratégia A.C.A.L.M.E.',                           'orientacao'),
  ('Estudar: o que é? E de que depende?',               'orientacao'),
  ('Interferências ao estudar',                         'orientacao'),
  ('Mantendo um bom rendimento do estudo',              'orientacao'),
  ('Material ao estudar',                               'orientacao'),
  ('Como aproveitar melhor as aulas no ensino remoto?', 'orientacao'),
  ('Quando estudar?',                                   'orientacao'),
  ('Procrastinação',                                    'orientacao'),
  ('Um alicerce para o comportamento de estudar',       'orientacao');
;