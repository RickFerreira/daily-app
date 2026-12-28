import { MEETING_CATEGORY } from '@shared/presets'
import type { Meeting } from '@shared/types'

export type MeetingDraft = Omit<Meeting, 'id'> & { id?: number }

export const blankMeeting = (partial: Partial<MeetingDraft> = {}): MeetingDraft => ({
  nome: '',
  dias: [1, 2, 3, 4, 5],
  data: null,
  inicio: '09:00',
  fim: '09:15',
  categoria: MEETING_CATEGORY,
  atividade: '',
  is_daily: 0,
  ativa: 1,
  ...partial
})
