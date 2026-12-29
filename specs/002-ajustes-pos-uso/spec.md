# Spec: Ajustes pós-uso do MVP

**Pasta**: `specs/002-ajustes-pos-uso` · **Status**: implementada · **Data**: 2026-12-29

## Contexto
Depois do primeiro uso real, apareceram pontos que deixam o app mais útil como companheiro do dia: planejar as atividades do dia (não só issues e reuniões), controlar a jornada como uma batida de ponto, entender melhor o tempo planejado de cada tarefa, decidir na hora se algo roda em paralelo e ter resumos do dia e da semana para as reuniões. Também há ajustes de padrão e de interface.

## Histórias de usuário

### HU-1: Tarefas além de issues (P1)
Como dev, quero cadastrar também atividades sem link (code review, estudo, suporte), para cronometrar e reportar tudo o que faço.
1. Ao criar, escolho entre **Issue** (com link) e **Atividade** (sem link).
2. O módulo é sempre digitado (não é deduzido do link); o número da issue continua sendo detectado.
3. No status de uma atividade, o campo issue vai como `-`.

### HU-2: Paralelo decidido na hora (P1)
Como dev, quero que, ao começar uma tarefa ou entrar numa reunião com outra coisa rodando, o app pergunte se pausa a atual ou mantém em paralelo.
1. O cadastro da tarefa não tem mais a opção "rodar em paralelo".
2. Com algo rodando, dar play em outra tarefa abre a pergunta: **Pausar e começar** ou **Manter as duas**.
3. O pop-up de início de reunião oferece **Entrar (pausar a tarefa)**, **Entrar e manter a tarefa** e **Pular**.

### HU-3: Tempo planejado claro (P1)
Como dev, quero dizer quanto tempo pretendo dedicar a uma tarefa e ver numa barra quanto já foi e quanto falta.
1. O campo se chama "Tempo planejado" e explica que é o total pretendido.
2. O card mostra uma barra feito/planejado e o texto "faltam X" ou "passou X".
3. Ao atingir o planejado, um pop-up avisa (uma vez por dia).

### HU-4: Planejar o dia (P1)
Como dev, quero agendar as atividades do dia, com horário e lembrete opcionais, para ter uma ideia do dia e ser lembrado.
1. Adiciono um item com título (ou uma tarefa existente), data, início, fim opcional e lembrete (na hora, 5, 10 ou 15 min antes).
2. No horário, um pop-up lembra: **Começar** (dá play na tarefa ligada, se houver), **Feito** ou **+10 min**.
3. Posso marcar itens como feitos; eles aparecem na linha do tempo.

### HU-5: Linha do tempo legível (P2)
Como dev, quero entender a linha do tempo do dia: o que é cada faixa e o que é cada bloco.
1. Faixas separadas e nomeadas: Ponto, Planejado, Reuniões e Registrado, com legenda.
2. Clicar num bloco mostra os detalhes: título, horário, duração e ações.

### HU-6: Batida de ponto e jornada (P1)
Como dev, quero bater entrada e saída e definir minha jornada (4h, 6h, 8h…), para saber se estou cumprindo o horário mesmo começando mais tarde ou voltando tarde do almoço.
1. No início de cada turno, um pop-up pergunta se quero bater a entrada; no fim do turno, a saída.
2. Se eu der play numa tarefa sem ter batido a entrada, ela é registrada automaticamente.
3. O app mostra o tempo trabalhado, quanto falta e a **saída prevista**, que se ajusta a atrasos.
4. Ao completar a jornada, um pop-up avisa e oferece bater a saída.
5. Posso corrigir os horários batidos.

### HU-7: Pausa para o café (P2)
Como dev, quero fazer uma pausa curta (duração configurável, com horários opcionais), que pausa os cronômetros e conta como feitos os lembretes de visão, alongamento, postura e caminhada.
1. Botão "Pausa café" na tela Hoje e na bandeja.
2. No fim da pausa, um pop-up com som pergunta se quer retomar o que estava rodando.

### HU-8: Lembretes melhores (P2)
1. Padrões: visão a cada 45 min, alongamento a cada 1h30, postura a cada 1h. O lembrete de respiração deixa de existir.
2. Os timers dos lembretes (20 s de visão, 2 min de alongamento, 3 min de caminhada) só começam quando a pessoa clica em **Começar**, e tocam um som diferente ao terminar.
3. No modo foco, os lembretes ficam guardados e aparecem em cada intervalo (pausa do pomodoro ou fim do foco manual).

### HU-9: Resumos do dia e da semana (P1)
Como dev, quero um resumo vivo do que fiz no dia e na semana, para usar na daily e nas reuniões semanais.
1. A página Resumos tem as abas Dia e Semana, com navegação de datas.
2. Para cada tarefa ou reunião: tempo, percentual e o que foi escrito nos status.
3. Atualiza sozinho e tem o botão "Copiar resumo".

### HU-10: Virada do dia (P1)
1. Status não enviados continuam pendentes nos dias seguintes até serem enviados.
2. No bom dia, o pop-up avisa quantos status ficaram pendentes de dias anteriores.
3. Cada dia começa zerado (minutos, ponto, água), mas as tarefas e as pendências continuam.

### HU-11: Ajustes de interface
1. O assistente de status tem uma única barra de percentual (a interativa).
2. "Copiar comando /status completo" vira a ação principal da etapa Enviar (colar no Discord preenche tudo).
3. Agenda e seletores de dias começam no domingo.
4. Configurações mostram onde os dados ficam salvos e uma seção **Sobre**: autor, GitHub, repositório e o método (vibecoding com SDD).

## Requisitos funcionais
- **RF-001**: migração 2 do banco sem perder dados existentes.
- **RF-002**: quebras de linha nas atividades viram espaço nos campos copiados (os campos do Discord têm uma linha só).
- **RF-003**: tudo funciona no Ubuntu (.deb/AppImage); Windows fica fora do foco.

## Fora de escopo
- Planejamento recorrente (repetir item todo dia).
- Sincronização entre máquinas.
