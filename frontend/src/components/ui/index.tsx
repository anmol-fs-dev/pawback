import React from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ---------------- Button ---------------- */
type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#164E41] text-[#F3EBD8] border-2 border-[#171717] shadow-[3px_3px_0_0_#171717] hover:bg-[#0F3A30] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_0_#171717] active:translate-x-0 active:translate-y-0 active:shadow-[1px_1px_0_0_#171717] disabled:bg-[#164E41]/50 disabled:shadow-none',
  secondary:
    'bg-[#FFD000] text-[#171717] border-2 border-[#171717] shadow-[3px_3px_0_0_#171717] hover:bg-[#FF9900] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_0_#171717] active:translate-x-0 active:translate-y-0 active:shadow-[1px_1px_0_0_#171717] disabled:opacity-50 disabled:shadow-none',
  outline:
    'border-2 border-[#171717] bg-[#FFFDF7] text-[#171717] shadow-[2px_2px_0_0_#171717] hover:bg-[#FFD000] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_#171717] active:translate-x-0 active:translate-y-0 active:shadow-none disabled:opacity-50 disabled:shadow-none',
  ghost:
    'border-2 border-transparent text-[#171717] hover:bg-[#E8DEC5] hover:border-[#171717]/15 disabled:opacity-50',
  danger:
    'bg-[#C91C18] text-[#F3EBD8] border-2 border-[#171717] shadow-[3px_3px_0_0_#171717] hover:bg-[#A61512] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0 active:translate-y-0 disabled:bg-[#C91C18]/50 disabled:shadow-none',
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs font-bold uppercase tracking-wider rounded-full gap-1.5',
  md: 'h-11 px-5 text-sm font-bold uppercase tracking-wider rounded-full gap-2',
  lg: 'h-13 px-7 text-sm font-extrabold uppercase tracking-wider rounded-full gap-2',
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = 'primary', size = 'md', isLoading = false, disabled, children, ...props },
    ref,
  ) => (
    <button
      ref={ref}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-[0.97] disabled:cursor-not-allowed whitespace-nowrap',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  ),
)
Button.displayName = 'Button'

/* ---------------- Input ---------------- */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'flex h-11 w-full rounded-xl border-2 bg-[#FFFDF7] px-3.5 py-2 text-sm font-medium text-[#171717] placeholder:text-[#524E45]/60 transition-colors disabled:cursor-not-allowed disabled:bg-[#EBE3CE] disabled:text-[#524E45]',
        hasError
          ? 'border-[#C91C18] focus-visible:outline-[#C91C18]'
          : 'border-[#171717]/25 hover:border-[#171717] focus:border-[#171717]',
        className,
      )}
      {...props}
    />
  ),
)
Input.displayName = 'Input'

/* ---------------- Label ---------------- */
export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn('text-xs font-extrabold uppercase tracking-wider text-[#171717] leading-none', className)}
    {...props}
  />
))
Label.displayName = 'Label'

/* ---------------- Card ---------------- */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-3xl border-2 border-[#171717] bg-[#FFFDF7]',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6 pb-4', className)} {...props} />
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6 pt-0', className)} {...props} />
}

/* ---------------- Badge ---------------- */
type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'neutral'

const badgeClasses: Record<BadgeVariant, string> = {
  default: 'bg-[#FFD000] text-[#171717] border-[#171717]',
  success: 'bg-[#164E41] text-[#F3EBD8] border-[#171717]',
  warning: 'bg-[#FF9900] text-[#171717] border-[#171717]',
  danger: 'bg-[#C91C18] text-[#F3EBD8] border-[#171717]',
  neutral: 'bg-[#E8DEC5] text-[#171717] border-[#171717]/30',
}

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider',
        badgeClasses[variant],
        className,
      )}
      {...props}
    />
  )
}

/* ---------------- Alert ---------------- */
type AlertVariant = 'info' | 'success' | 'warning' | 'error'

const alertClasses: Record<AlertVariant, string> = {
  info: 'border-[#0868C5] bg-[#E5F0FC] text-[#064A8D]',
  success: 'border-[#164E41] bg-[#D9EAE3] text-[#0F3A30]',
  warning: 'border-[#FF9900] bg-[#FFF0CC] text-[#7A4900]',
  error: 'border-[#C91C18] bg-[#FCE5E4] text-[#8E1210]',
}

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant
}

export function Alert({ className, variant = 'info', ...props }: AlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('rounded-2xl border-2 px-4 py-3 text-sm font-medium', alertClasses[variant], className)}
      {...props}
    />
  )
}
