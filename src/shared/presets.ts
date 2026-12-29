import type { ReminderSeed, Settings } from './types'

/** Opções fixas do comando /status do bot "daily" (servem de padrão e podem ser editadas). */
export const SQUADS = [
  'TDF',
  'LIBEROS',
  'Gov/AE',
  'Qualidade',
  'IA',
  'Dados',
  'DFe',
  'Sistemas Lab',
  'Manutenção',
  'Syndex',
  'DPI2-IFPB'
]

export const CATEGORIAS = [
  'Desenvolvimento de Produto',
  'Evolução de Produto',
  'Estudo',
  'Administrativa',
  'Gestão',
  'Reunião de planning, retrospective, review',
  'Outro'
]

export const PERCENTUAIS = [
  'Menor que 25',
  'Menor que 50',
  'Menor que 75',
  'Menor que 100',
  'Concluída'
]

export const MEETING_CATEGORY = 'Reunião de planning, retrospective, review'

export const ISSUE_COLORS = [
  '#8b5cf6',
  '#3b82f6',
  '#06b6d4',
  '#10b981',
  '#84cc16',
  '#f59e0b',
  '#f97316',
  '#ef4444',
  '#ec4899',
  '#64748b'
]

export const DEFAULT_SETTINGS: Settings = {
  onboarded: false,
  userName: '',
  defaultSquad: 'TDF',
  squads: SQUADS,
  categorias: CATEGORIAS,
  percentuais: PERCENTUAIS,
  modulos: [],
  defaultCategoria: 'Evolução de Produto',
  theme: 'dark',
  launchAtLogin: true,
  popupSound: true,
  idleThresholdMin: 10,
  forgotPlayMin: 15,
  waterGoal: 8,
  focusDuringPomodoro: true,
  pomodoro: { mode: 'pomodoro', work: 25, short: 5, long: 15, cyclesBeforeLong: 4 },
  hotkeys: { show: 'CommandOrControl+Alt+D', copyNext: 'CommandOrControl+Alt+C' },
  dailyPrepMin: 5,
  jornadaMin: 480,
  autoPonto: true,
  coffee: { minutes: 15, horarios: [] }
}

/** Lembretes que já vêm cadastrados. `timerSec`: duração da pausa guiada (começa no clique). */
export const DEFAULT_REMINDERS: ReminderSeed[] = [
  {
    tipo: 'agua',
    emoji: '💧',
    titulo: 'Hora de beber água',
    mensagem: 'Um copo agora mantém a cabeça funcionando. Registre aqui quando beber.',
    intervalo_min: 60,
    ativo: true
  },
  {
    tipo: 'visao',
    emoji: '👀',
    titulo: 'Descanse a visão (20-20-20)',
    mensagem: 'Olhe para algo a uns 6 metros de distância por 20 segundos.',
    intervalo_min: 45,
    ativo: true
  },
  {
    tipo: 'alongamento',
    emoji: '🤸',
    titulo: 'Hora de alongar',
    mensagem: 'Pescoço, ombros, punhos e lombar: 2 minutinhos fazem diferença.',
    intervalo_min: 90,
    ativo: true
  },
  {
    tipo: 'postura',
    emoji: '🪑',
    titulo: 'Como está sua postura?',
    mensagem: 'Costas apoiadas, pés no chão, tela na altura dos olhos, ombros relaxados.',
    intervalo_min: 60,
    ativo: true
  },
  {
    tipo: 'caminhar',
    emoji: '🚶',
    titulo: 'Levante e caminhe um pouco',
    mensagem: 'Você está sentado há bastante tempo. Uma voltinha de 3 minutos ativa a circulação.',
    intervalo_min: 120,
    ativo: true
  }
]

/** Pausas guiadas: o timer só começa quando a pessoa clica em "Começar". */
export const REMINDER_TIMERS: Record<
  string,
  { seconds: number; startLabel: string; doneText: string }
> = {
  visao: { seconds: 20, startLabel: 'Começar 20 s', doneText: 'Pronto! Seus olhos agradecem 👀' },
  alongamento: { seconds: 120, startLabel: 'Começar 2 min', doneText: 'Alongamento feito! 🤸' },
  caminhar: { seconds: 180, startLabel: 'Começar 3 min', doneText: 'Boa caminhada! 🚶' }
}

/** Lembretes que contam como feitos quando a pessoa faz uma pausa para café. */
export const COFFEE_COVERS = ['visao', 'alongamento', 'postura', 'caminhar']

export const STRETCHES = [
  {
    area: 'Pescoço',
    emoji: '🧠',
    passos: [
      'Incline a cabeça para a direita, orelha em direção ao ombro, 15s',
      'Repita para a esquerda, 15s',
      'Queixo no peito, 15s',
      'Gire os ombros para trás 10 vezes'
    ]
  },
  {
    area: 'Punhos e mãos',
    emoji: '✋',
    passos: [
      'Braço esticado, palma para frente, puxe os dedos para trás, 15s cada',
      'Palma para baixo, puxe os dedos para baixo, 15s cada',
      'Abra e feche as mãos 10 vezes',
      'Gire os punhos 10 vezes para cada lado'
    ]
  },
  {
    area: 'Lombar e costas',
    emoji: '🧍',
    passos: [
      'Em pé, mãos na lombar, incline o tronco levemente para trás, 10s',
      'Sentado, gire o tronco para a direita segurando o encosto, 15s',
      'Repita para a esquerda, 15s',
      'Entrelace os dedos e estique os braços acima da cabeça, 15s'
    ]
  },
  {
    area: 'Pernas',
    emoji: '🦵',
    passos: [
      'Em pé, puxe o calcanhar em direção ao glúteo, 15s cada perna',
      'Estique uma perna sentado e alcance o pé, 15s cada',
      'Fique na ponta dos pés 15 vezes'
    ]
  }
]
