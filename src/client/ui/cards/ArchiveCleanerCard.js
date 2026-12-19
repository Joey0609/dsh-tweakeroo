// Standalone expandable card for Archive Cleaner (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet, apiPost } from '../../core/services.js'

const ARCHIVE_CLEANER_API = '/plugins/tweakeroo/archive-cleaner'

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function createArchiveCleanerCard(R, ui) {
  const h = R.createElement
  const { SettingRow, Divider, ToggleSwitch, SegmentedControl, Badge, ActionButton, ExpandableCard } = ui

  return function ArchiveCleanerCard({ disclosure }) {
    useLocaleRevision(R)
    const [data, setData] = R.useState(null)
    const [busy, setBusy] = R.useState(false)
    const [noticeInfo, setNoticeInfo] = R.useState(null)

    const rescan = async () => {
      setBusy(true)
      const res = await apiGet(`${ARCHIVE_CLEANER_API}?force=1`)
      if (res?.ok) setData(res)
      setBusy(false)
    }

    // Initial mount fetches config only (zero synchronous disk scan while card is collapsed).
    R.useEffect(() => {
      let alive = true
      apiGet(`${ARCHIVE_CLEANER_API}?configOnly=1`).then((res) => {
        if (!alive || !res || !res.ok) return
        setData(res)
      })
      return () => { alive = false }
    }, [])

    const showPreview = disclosure.open && data?.config?.enabled === true
    R.useEffect(() => {
      if (!showPreview) return
      let alive = true
      apiGet(ARCHIVE_CLEANER_API).then(res => {
        if (alive && res?.ok) setData(prev => prev === data ? res : prev)
      })
      return () => { alive = false }
    }, [showPreview])

    const updateConfig = R.useCallback((patch) => {
      setBusy(true)
      apiPost(ARCHIVE_CLEANER_API, { action: 'update', config: patch }).then((res) => {
        if (res && res.ok) setData(res)
        setBusy(false)
      })
    }, [])

    const runNow = R.useCallback((force) => {
      if (force) {
        const list = Array.isArray(data?.preview?.eligible) ? data.preview.eligible : []
        const count = data?.preview?.eligibleCount ?? list.length
        const size = formatBytes(data?.preview?.reclaimableBytes ?? 0)
        const sample = list.slice(0, 8).map((item) => `• ${item.sessionId}`).join('\n')
        const extra = count > 8 ? `\n... (+${count - 8})` : ''
        const message = `${t('archive.manual.cleanBtn')} (${count}, ${size})\n\n${sample}${extra}`
        if (typeof globalThis.confirm !== 'function' || !globalThis.confirm(message)) return
      }
      setBusy(true)
      setNoticeInfo(null)
      apiPost(ARCHIVE_CLEANER_API, { action: 'run', force, dryRun: !force }).then((res) => {
        if (res && res.ok) {
          setData(res)
          const r = res.report
          if (r) {
            setNoticeInfo({
              dryRun: r.dryRun,
              count: r.dryRun ? r.eligibleCount : r.deletedCount,
              size: formatBytes(r.dryRun ? r.reclaimableBytes : r.reclaimedBytes),
            })
          }
        }
        setBusy(false)
      })
    }, [data?.preview])

    const cfg = data?.config ?? { enabled: false, dryRun: true, graceHours: 24, intervalMinutes: 10 }
    const preview = data?.preview ?? { totalArchived: 0, eligibleCount: 0, inGraceCount: 0, reclaimableBytes: 0, eligible: [] }

    const noticeText = noticeInfo
      ? t(noticeInfo.dryRun ? 'archive.notice.dryRun' : 'archive.notice.cleaned', {
        count: noticeInfo.count,
        size: noticeInfo.size,
      })
      : t('archive.manual.desc')

    return h(
      ExpandableCard,
      {
        disclosure,
        title: t('archive.enabled.title'),
        description: t('archive.enabled.desc'),
        checked: cfg.enabled === true,
        disabled: busy || !data,
        onChange: (enabled) => updateConfig({ enabled }),
      },
      h(Divider),
      cfg.enabled && h(
        'div',
        {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            flexWrap: 'wrap',
            padding: '10px 16px',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
          h(Badge, { text: t('archive.total', { n: preview.totalArchived }), tone: 'accent' }),
          h(Badge, { text: t('archive.eligible', { n: preview.eligibleCount }) }),
          h(Badge, { text: t('archive.inGrace', { n: preview.inGraceCount }) }),
          h(Badge, { text: t('archive.reclaimable', { size: formatBytes(preview.reclaimableBytes) }) }),
        ),
        h(ActionButton, { label: t('archive.rescan'), disabled: busy, onClick: rescan }),
      ),
      cfg.enabled && h(Divider),
      h(SettingRow, {
        title: t('archive.dryRun.title'),
        description: t('archive.dryRun.desc'),
        control: h(ToggleSwitch, {
          checked: cfg.dryRun !== false,
          disabled: busy || !data,
          ariaLabel: t('archive.dryRun.title'),
          onChange: (dryRun) => updateConfig({ dryRun }),
        }),
      }),
      h(Divider),
      h(SettingRow, {
        title: t('archive.grace.title'),
        description: t('archive.grace.desc'),
        control: h(SegmentedControl, {
          disabled: busy || !data,
          value: cfg.graceHours ?? 24,
          options: [
            { value: 1, label: t('archive.grace.1h') },
            { value: 24, label: t('archive.grace.24h') },
            { value: 72, label: t('archive.grace.72h') },
            { value: 168, label: t('archive.grace.168h') },
          ],
          onChange: (graceHours) => updateConfig({ graceHours }),
        }),
      }),
      h(Divider),
      h(SettingRow, {
        title: t('archive.interval.title'),
        description: t('archive.interval.desc'),
        control: h(SegmentedControl, {
          disabled: busy || !data,
          value: cfg.intervalMinutes ?? 10,
          options: [
            { value: 10, label: t('archive.interval.10m') },
            { value: 30, label: t('archive.interval.30m') },
            { value: 60, label: t('archive.interval.60m') },
          ],
          onChange: (intervalMinutes) => updateConfig({ intervalMinutes }),
        }),
      }),
      cfg.enabled && h(Divider),
      cfg.enabled && h(SettingRow, {
        title: t('archive.manual.title'),
        description: noticeText,
        control: h(
          'div',
          { style: { display: 'flex', gap: 8 } },
          h(ActionButton, { label: t('archive.manual.dryRunBtn'), disabled: busy, onClick: () => runNow(false) }),
          h(ActionButton, {
            label: t('archive.manual.cleanBtn'),
            tone: 'danger',
            disabled: busy || preview.eligibleCount === 0,
            onClick: () => runNow(true),
          }),
        ),
      }),
    )
  }
}
