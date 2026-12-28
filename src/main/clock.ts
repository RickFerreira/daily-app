/**
 * Relógio do app. Em desenvolvimento, DAILY_FAKE_NOW="2026-12-28T08:59" faz o app "começar" nesse
 * horário (e o tempo continua andando a partir dele), para testar lembretes e reuniões.
 */
const fake = process.env['DAILY_FAKE_NOW']
const offset = fake && !Number.isNaN(Date.parse(fake)) ? Date.parse(fake) - Date.now() : 0

export const clockOffset = (): number => offset
export const now = (): number => Date.now() + offset
