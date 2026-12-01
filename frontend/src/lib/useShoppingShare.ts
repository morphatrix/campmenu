import { useTranslation } from 'react-i18next'
import { useToast } from '../components/ui/Feedback'
import { displayName } from './types'
import type { Event, EventParticipant, ShoppingLine } from './types'
import { shareText, shoppingToText } from './shoppingExport'
import type { ExportLabels } from './shoppingExport'

// Shared by the desktop tab and the /m page: plain-text export + share/copy.
export function useShoppingShare(event: Event | null, lines: ShoppingLine[], participants: EventParticipant[], byAisle: boolean) {
  const { t, i18n } = useTranslation()
  const { toast } = useToast()
  const labels: ExportLabels = {
    general: t('shopping.general'),
    otherAisle: t('shopping.otherAisle'),
    broughtBy: (name) => t('offlineShare.boughtBy', { name }),
  }
  const userName = (id: string) => {
    const u = participants.find((p) => p.userId === id)?.user
    return u ? displayName(u) : undefined
  }
  const name = event?.name ?? t('shopping.title')
  const dates = event
    ? `${new Date(event.startDate).toLocaleDateString(i18n.language)} - ${new Date(event.endDate).toLocaleDateString(i18n.language)}`
    : undefined

  async function share() {
    const text = shoppingToText(lines, { title: name, dates, byAisle, labels, userName })
    if (!lines.some((l) => !l.bought)) { toast(t('offlineShare.nothingToShare')); return }
    const r = await shareText(name, text)
    if (r === 'copied') toast(t('offlineShare.copied'))
    else if (r === 'failed') toast(t('offlineShare.shareFailed'))
  }
  return { share, labels, userName, name, dates }
}
