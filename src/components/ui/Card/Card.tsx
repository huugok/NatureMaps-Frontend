import type { HTMLAttributes } from 'react'
import { cn } from '../../../utils/cn'

interface Props extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'accent'
}

export function Card({ variant = 'default', className, ...rest }: Props) {
  return (
    <div
      className={cn(
        'rounded-card p-4',
        variant === 'accent'
          ? 'bg-accent text-on-accent shadow-catalog-card'
          : 'liquid-glass-card',
        className,
      )}
      {...rest}
    />
  )
}
