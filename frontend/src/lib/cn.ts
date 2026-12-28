import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

// join classes
export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes))
}
