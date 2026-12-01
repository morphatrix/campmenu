import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { ShoppingLine } from '../../lib/types'
import { exportGroups, lineLabel } from '../../lib/shoppingExport'
import type { ExportLabels } from '../../lib/shoppingExport'
import '../../print.css'

// Print-only view of the shopping list, portaled outside #root so the app
// chrome (header, tab bar) is simply hidden by print.css while printing.
export default function ShoppingPrint({ title, subtitle, lines, byAisle, labels, userName }: {
  title: string
  subtitle?: string
  lines: ShoppingLine[]
  byAisle: boolean
  labels: ExportLabels
  userName: (id: string) => string | undefined
}) {
  useTranslation()
  const groups = exportGroups(lines, { includeBought: false, byAisle, labels })
  return createPortal(
    <div id="print-shopping">
      <h1>{title}</h1>
      {subtitle && <p className="sub">{subtitle}</p>}
      {groups.map((g) => (
        <section key={g.label}>
          <h2>{g.label}</h2>
          <ul>
            {g.items.map(({ line, qty }, i) => (
              <li key={`${line.name}|${line.unit}|${i}`}><span className="box" /><span>{lineLabel(line, qty, { labels, userName })}</span></li>
            ))}
          </ul>
        </section>
      ))}
    </div>,
    document.body,
  )
}
