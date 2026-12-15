import { MapPin } from 'lucide-react'

export const APP_NAME = 'Crowd Management System'

export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 text-[1.25rem] leading-none font-bold tracking-tight text-white">
      <MapPin aria-hidden="true" className="size-6 shrink-0" strokeWidth={2.6} />
      <span>{APP_NAME}</span>
    </span>
  )
}
