import * as Dialog from '@radix-ui/react-dialog'
import * as Popover from '@radix-ui/react-popover'
import * as RSlider from '@radix-ui/react-slider'
import * as RSwitch from '@radix-ui/react-switch'
import { CalendarDays, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  forwardRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes
} from 'react'
import { cn, WEEKDAYS } from '../lib/utils'

// ---------- botões ----------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ok'
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:brightness-110 shadow-[0_4px_20px_-6px_var(--accent)]',
  secondary: 'bg-surface-2 text-fg hover:bg-line border border-line',
  ghost: 'text-muted hover:text-fg hover:bg-surface-2',
  danger: 'bg-bad/15 text-bad hover:bg-bad/25',
  ok: 'bg-ok text-white hover:brightness-110'
}

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }
>(function Button({ className, variant = 'secondary', size = 'md', ...props }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none cursor-pointer',
        size === 'sm' && 'h-8 px-3 text-xs',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-12 px-6 text-base',
        variants[variant],
        className
      )}
      {...props}
    />
  )
})

export function IconButton({
  className,
  label,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }): ReactNode {
  return (
    <button
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-fg cursor-pointer',
        className
      )}
      {...props}
    />
  )
}

// ---------- superfícies ----------
export function Card({
  className,
  children
}: {
  className?: string
  children: ReactNode
}): ReactNode {
  return (
    <div className={cn('rounded-2xl border border-line bg-surface p-5', className)}>{children}</div>
  )
}

export function SectionTitle({
  children,
  right
}: {
  children: ReactNode
  right?: ReactNode
}): ReactNode {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">{children}</h2>
      {right}
    </div>
  )
}

export function Badge({
  children,
  color,
  className
}: {
  children: ReactNode
  color?: string
  className?: string
}): ReactNode {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
        className
      )}
      style={color ? { background: `${color}22`, color } : undefined}
    >
      {children}
    </span>
  )
}

export function Empty({
  icon,
  title,
  children
}: {
  icon: ReactNode
  title: string
  children?: ReactNode
}): ReactNode {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line p-8 text-center">
      <div className="text-3xl">{icon}</div>
      <div className="font-medium">{title}</div>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  )
}

// ---------- campos ----------
export function Field({
  label,
  hint,
  children,
  className
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
  className?: string
}): ReactNode {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-muted/80">{hint}</span>}
    </label>
  )
}

const inputCls =
  'w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-fg outline-none transition placeholder:text-muted/60 focus:border-accent focus:ring-2 focus:ring-accent/30'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(inputCls, 'h-10', className)} {...props} />
  }
)

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(inputCls, 'min-h-28 resize-none py-2.5 leading-relaxed', className)}
      {...props}
    />
  )
})

export function TimeInput({
  value,
  onChange,
  className
}: {
  value: string
  onChange: (v: string) => void
  className?: string
}): ReactNode {
  return (
    <Input
      type="time"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn('w-28 tabular', className)}
    />
  )
}

export function Switch({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
}): ReactNode {
  return (
    <RSwitch.Root
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative h-6 w-11 shrink-0 cursor-pointer rounded-full bg-line transition data-[state=checked]:bg-accent"
    >
      <RSwitch.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
    </RSwitch.Root>
  )
}

export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  color
}: {
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step?: number
  color?: string
}): ReactNode {
  return (
    <RSlider.Root
      value={[value]}
      onValueChange={([v]) => onChange(v)}
      min={min}
      max={max}
      step={step}
      className="relative flex h-6 w-full cursor-pointer touch-none items-center select-none"
    >
      <RSlider.Track className="relative h-2 grow overflow-hidden rounded-full bg-line">
        <RSlider.Range
          className="absolute h-full rounded-full"
          style={{ background: color ?? 'var(--accent)' }}
        />
      </RSlider.Track>
      <RSlider.Thumb
        className="block h-5 w-5 rounded-full border-2 bg-white shadow-lg outline-none focus:ring-4 focus:ring-accent/30"
        style={{ borderColor: color ?? 'var(--accent)' }}
      />
    </RSlider.Root>
  )
}

/** Opções em pílulas (rádio). */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className
}: {
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (v: T) => void
  className?: string
}): ReactNode {
  return (
    <div role="radiogroup" className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'cursor-pointer rounded-xl border px-3 py-1.5 text-sm transition',
            o.value === value
              ? 'border-accent bg-accent-soft text-fg'
              : 'border-line bg-surface-2 text-muted hover:text-fg'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function WeekdayPicker({
  value,
  onChange
}: {
  value: number[]
  onChange: (v: number[]) => void
}): ReactNode {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
        const on = value.includes(d)
        return (
          <button
            type="button"
            key={d}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d])}
            className={cn(
              'h-9 w-11 cursor-pointer rounded-lg border text-xs font-medium transition',
              on
                ? 'border-accent bg-accent text-white'
                : 'border-line bg-surface-2 text-muted hover:text-fg'
            )}
          >
            {WEEKDAYS[d]}
          </button>
        )
      })}
    </div>
  )
}

export function Stepper({
  value,
  onChange,
  steps = [5],
  min = 0,
  suffix
}: {
  value: number
  onChange: (v: number) => void
  steps?: number[]
  min?: number
  suffix?: string
}): ReactNode {
  return (
    <div className="flex items-center gap-1.5">
      {[...steps].reverse().map((s) => (
        <Button
          key={`-${s}`}
          size="sm"
          variant="secondary"
          onClick={() => onChange(Math.max(min, value - s))}
        >
          <Minus size={12} />
          {s}
        </Button>
      ))}
      <input
        type="number"
        value={value}
        min={min}
        onChange={(e) => onChange(Math.max(min, Number(e.target.value) || 0))}
        className="h-10 w-20 rounded-xl border border-line bg-surface-2 text-center text-lg font-semibold tabular outline-none focus:border-accent"
      />
      {suffix && <span className="text-sm text-muted">{suffix}</span>}
      {steps.map((s) => (
        <Button key={`+${s}`} size="sm" variant="secondary" onClick={() => onChange(value + s)}>
          <Plus size={12} />
          {s}
        </Button>
      ))}
    </div>
  )
}

export function ColorDots({
  colors,
  value,
  onChange
}: {
  colors: string[]
  value: string
  onChange: (c: string) => void
}): ReactNode {
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button
          type="button"
          key={c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={cn(
            'h-7 w-7 cursor-pointer rounded-full transition',
            value === c
              ? 'scale-110 ring-2 ring-fg ring-offset-2 ring-offset-surface'
              : 'hover:scale-110'
          )}
          style={{ background: c }}
        />
      ))}
    </div>
  )
}

// ---------- calendário ----------
export function MiniCalendar({
  value,
  onChange,
  highlight
}: {
  value: string | null
  onChange: (day: string | null) => void
  highlight?: string
}): ReactNode {
  const selected = value ? parseISO(value) : null
  const [month, setMonth] = useState<Date>(selected ?? new Date())
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 0 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 0 })
  })
  const today = new Date()
  return (
    <div className="w-72 select-none">
      <div className="mb-2 flex items-center justify-between">
        <IconButton label="Mês anterior" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={16} />
        </IconButton>
        <div className="text-sm font-semibold capitalize">
          {format(month, 'MMMM yyyy', { locale: ptBR })}
        </div>
        <IconButton label="Próximo mês" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={16} />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
        {WEEKDAYS.map((d) => (
          <div key={d}>{d.slice(0, 1)}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const key = format(d, 'yyyy-MM-dd')
          const isSel = selected && isSameDay(d, selected)
          const isToday = isSameDay(d, today)
          return (
            <button
              type="button"
              key={key}
              onClick={() => onChange(isSel ? null : key)}
              className={cn(
                'h-9 cursor-pointer rounded-lg text-sm transition tabular',
                !isSameMonth(d, month) && 'text-muted/40',
                isSel ? 'bg-accent font-semibold text-white' : 'hover:bg-surface-2',
                isToday && !isSel && 'ring-1 ring-accent',
                highlight === key && !isSel && 'bg-warn/20'
              )}
            >
              {format(d, 'd')}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Botão que abre um mini calendário em popover. */
export function DatePicker({
  value,
  onChange,
  placeholder = 'Escolher data',
  clearLabel = 'Sem data'
}: {
  value: string | null
  onChange: (day: string | null) => void
  placeholder?: string
  clearLabel?: string
}): ReactNode {
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="secondary" className="justify-start">
          <CalendarDays size={16} className="text-accent" />
          {value ? (
            format(parseISO(value), "EEE, dd 'de' MMM yyyy", { locale: ptBR })
          ) : (
            <span className="text-muted">{placeholder}</span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          className="z-50 rounded-2xl border border-line bg-surface p-3 shadow-2xl"
        >
          <MiniCalendar
            value={value}
            onChange={(d) => {
              onChange(d)
              setOpen(false)
            }}
          />
          {value && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-2 w-full"
              onClick={() => {
                onChange(null)
                setOpen(false)
              }}
            >
              {clearLabel}
            </Button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

// ---------- modal ----------
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  className
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  wide?: boolean
  className?: string
}): ReactNode {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 max-h-[92vh] w-[92vw] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl outline-none',
            wide ? 'max-w-5xl' : 'max-w-lg',
            className
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <IconButton label="Fechar">
                <X size={18} />
              </IconButton>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel = 'Excluir'
}: {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  children?: ReactNode
  confirmLabel?: string
}): ReactNode {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="text-sm text-muted">{children}</div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  )
}
