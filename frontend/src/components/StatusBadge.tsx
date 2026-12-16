import type { Status } from '../types'

export const statusLabels: Record<Status, string> = {
  running: 'W toku',
  pausing: 'Wstrzymywanie',
  waiting: 'Oczekiwanie na ponowienie',
  paused: 'W pauzie',
  error: 'Błąd',
  stopped: 'Zatrzymana',
  completed: 'Zakończona',
  interrupted: 'Przerwana',
}
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`status-badge status-${status}`}>
      <span />
      {statusLabels[status]}
    </span>
  )
}
