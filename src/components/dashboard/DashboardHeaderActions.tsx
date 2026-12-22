import type { ReactNode } from 'react'
import { createContext, useContext } from 'react'
import { createPortal } from 'react-dom'

const DashboardHeaderActionsContext = createContext<HTMLElement | null>(null)

export function DashboardHeaderActionsProvider({
  target,
  children,
}: {
  target: HTMLElement | null
  children: ReactNode
}) {
  return (
    <DashboardHeaderActionsContext.Provider value={target}>
      {children}
    </DashboardHeaderActionsContext.Provider>
  )
}

export function DashboardHeaderActions({ children }: { children: ReactNode }) {
  const target = useContext(DashboardHeaderActionsContext)
  if (!target) return null
  return createPortal(children, target)
}
