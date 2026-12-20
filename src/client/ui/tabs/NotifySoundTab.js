// Tab: Desktop Notifications & Sound Manager (full i18n via ctx.locale).

import { t, useLocaleRevision } from '../../core/i18n.js'
import { apiGet, apiPost } from '../../core/services.js'
import {
  BUILTIN_SOUND_IDS,
  SOUNDS_API_ROUTE,
  playNotificationSound,
  requestTaskbarBadgeDemo,
  sendDesktopNotification,
  supportsTaskbarFlash,
} from '../../features/notify-sound.js'

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getNotificationPermission() {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission || 'default'
}

export function createNotifySoundTab(R, ui, notifyStore) {
  const h = R.createElement
  const { SettingCard, SettingRow, Divider, ToggleSwitch, SegmentedControl, ActionButton, SelectDropdown } = ui

  return function NotifySoundTab() {
    useLocaleRevision(R)
    const cfg = notifyStore && typeof R.useSyncExternalStore === 'function'
      ? R.useSyncExternalStore(notifyStore.subscribe, notifyStore.getSnapshot)
      : (notifyStore ? notifyStore.getSnapshot() : {
        taskbarBadge: false,
        turnCompleteNotify: 'off',
        approvalNotify: 'off',
        questionNotify: 'off',
        soundTrigger: 'always',
        soundVolume: 0.7,
        soundTurnComplete: 'none',
        soundApproval: 'none',
        soundQuestion: 'none',
      })

    const [perm, setPerm] = R.useState(getNotificationPermission)
    const [testNotice, setTestNotice] = R.useState('')
    const [badgeDemoing, setBadgeDemoing] = R.useState(false)
    const [badgeNotice, setBadgeNotice] = R.useState('')
    const [customSounds, setCustomSounds] = R.useState([])
    const [uploading, setUploading] = R.useState(false)
    const [uploadNotice, setUploadNotice] = R.useState('')
    const fileInputRef = R.useRef(null)
    const badgeDemoTimerRef = R.useRef(null)
    const badgeNoticeTimerRef = R.useRef(null)

    R.useEffect(() => () => {
      if (badgeDemoTimerRef.current !== null) clearTimeout(badgeDemoTimerRef.current)
      if (badgeNoticeTimerRef.current !== null) clearTimeout(badgeNoticeTimerRef.current)
    }, [])

    const loadSounds = R.useCallback(() => {
      apiGet(SOUNDS_API_ROUTE).then((res) => {
        if (res && res.ok && Array.isArray(res.items)) {
          setCustomSounds(res.items)
        }
      })
    }, [])

    R.useEffect(() => { loadSounds() }, [loadSounds])

    const ensurePermission = R.useCallback(() => {
      if (typeof Notification === 'undefined') return
      if (Notification.permission === 'default' && typeof Notification.requestPermission === 'function') {
        Notification.requestPermission().then((res) => {
          setPerm(res || getNotificationPermission())
        }).catch(() => {})
      } else {
        setPerm(Notification.permission)
      }
    }, [])

    const patch = R.useCallback((next) => {
      notifyStore?.update(next)
    }, [])

    const onUploadChange = R.useCallback((e) => {
      const file = e?.target?.files?.[0]
      if (e?.target) e.target.value = ''
      if (!file) return
      if (file.size > 5 * 1024 * 1024) {
        setUploadNotice(t('notify.sounds.tooLarge'))
        return
      }
      setUploading(true)
      setUploadNotice('')
      const reader = new FileReader()
      reader.onload = () => {
        const dataBase64 = typeof reader.result === 'string' ? reader.result : ''
        apiPost(SOUNDS_API_ROUTE, {
          action: 'upload',
          name: file.name,
          mimeType: file.type,
          dataBase64,
        }).then((res) => {
          if (res && res.ok) {
            if (Array.isArray(res.items)) setCustomSounds(res.items)
            setUploadNotice(t('notify.sounds.uploaded', { name: res.item?.filename || file.name }))
          } else {
            setUploadNotice(res?.error || t('notify.sounds.uploadFailed'))
          }
          setUploading(false)
        })
      }
      reader.onerror = () => {
        setUploading(false)
        setUploadNotice(t('notify.sounds.uploadFailed'))
      }
      reader.readAsDataURL(file)
    }, [])

    const onDeleteSound = R.useCallback((filename) => {
      apiPost(SOUNDS_API_ROUTE, { action: 'delete', filename }).then((res) => {
        if (res && res.ok) {
          if (Array.isArray(res.items)) setCustomSounds(res.items)
          const id = `custom:${filename}`
          const resetPatch = {}
          if (cfg.soundTurnComplete === id) resetPatch.soundTurnComplete = 'none'
          if (cfg.soundApproval === id) resetPatch.soundApproval = 'none'
          if (cfg.soundQuestion === id) resetPatch.soundQuestion = 'none'
          if (Object.keys(resetPatch).length > 0) patch(resetPatch)
        }
      })
    }, [cfg.soundTurnComplete, cfg.soundApproval, cfg.soundQuestion, patch])

    const soundOptions = [
      { value: 'none', label: t('notify.soundPreset.none') },
      ...customSounds.map((item) => ({
        value: item.id,
        label: item.filename,
      })),
      ...BUILTIN_SOUND_IDS
        .filter((id) => id !== 'none')
        .map((id) => ({
          value: id,
          label: t(`notify.soundPreset.${id}`),
        })),
    ]

    function renderSoundSelect(value, fieldKey, ariaLabel) {
      return h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 } },
        h(SelectDropdown, {
          value: value || 'none',
          options: soundOptions,
          ariaLabel,
          minWidth: 152,
          maxWidth: 200,
          onChange: (nextVal) => patch({ [fieldKey]: nextVal }),
        }),
        h(ActionButton, {
          label: t('notify.sounds.preview'),
          disabled: !value || value === 'none',
          onClick: () => playNotificationSound(value, cfg.soundVolume),
        }),
      )
    }

    const onTestNotification = R.useCallback(async () => {
      setTestNotice('')
      if (typeof Notification === 'undefined') {
        setTestNotice(t('notify.desktop.testUnsupported'))
        return
      }
      let currentPerm = Notification.permission
      if (currentPerm === 'default' && typeof Notification.requestPermission === 'function') {
        try {
          currentPerm = await Notification.requestPermission()
          setPerm(currentPerm || getNotificationPermission())
        } catch {
          currentPerm = getNotificationPermission()
        }
      } else {
        setPerm(currentPerm)
      }
      if (currentPerm !== 'granted') {
        setTestNotice(t('notify.desktop.permDenied'))
        return
      }
      const ok = sendDesktopNotification({
        title: t('notify.desktop.testTitle'),
        body: t('notify.desktop.testBody'),
      })
      setTestNotice(ok ? t('notify.desktop.testSent') : t('notify.desktop.testUnsupported'))
    }, [])

    const onDemoBadge = R.useCallback(async () => {
      if (badgeDemoing) return
      if (badgeDemoTimerRef.current !== null) {
        clearTimeout(badgeDemoTimerRef.current)
        badgeDemoTimerRef.current = null
      }
      if (badgeNoticeTimerRef.current !== null) {
        clearTimeout(badgeNoticeTimerRef.current)
        badgeNoticeTimerRef.current = null
      }
      setBadgeDemoing(true)
      setBadgeNotice(t('notify.badge.demoPlaying'))
      const res = await requestTaskbarBadgeDemo()
      if (!res || !res.ok || res.supported === false) {
        setBadgeDemoing(false)
        setBadgeNotice(t('notify.badge.demoUnsupported'))
        badgeNoticeTimerRef.current = setTimeout(() => {
          badgeNoticeTimerRef.current = null
          setBadgeNotice('')
        }, 2400)
        return
      }
      const durationMs = Number.isFinite(res.durationMs) && res.durationMs > 0 ? res.durationMs : 2700
      badgeDemoTimerRef.current = setTimeout(() => {
        badgeDemoTimerRef.current = null
        setBadgeDemoing(false)
        setBadgeNotice(t('notify.badge.demoDone'))
        badgeNoticeTimerRef.current = setTimeout(() => {
          badgeNoticeTimerRef.current = null
          setBadgeNotice('')
        }, 2200)
      }, durationMs)
    }, [badgeDemoing])

    const notifyModeOptions = [
      { value: 'off', label: t('notify.desktop.modeOff') },
      { value: 'unfocused', label: t('notify.desktop.modeUnfocused') },
      { value: 'always', label: t('notify.desktop.modeAlways') },
    ]

    const volumePct = Math.round((cfg.soundVolume ?? 0.7) * 100)

    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: 12 } },

      // Card 1: Desktop Notifications
      h(
        SettingCard,
        null,
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '12px 16px 6px',
            },
          },
          h('div', { style: { fontSize: 13, fontWeight: 600 } }, t('notify.desktop.sectionTitle')),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            testNotice
              ? h('span', { style: { fontSize: 11.5, color: perm === 'denied' ? '#dc2626' : 'var(--ds-accent-primary, #2563eb)' } }, testNotice)
              : (perm === 'denied'
                ? h('span', { style: { fontSize: 11.5, color: '#dc2626' } }, t('notify.desktop.permDenied'))
                : null),
            perm === 'default'
              ? h(ActionButton, { label: t('notify.desktop.requestPerm'), onClick: ensurePermission })
              : null,
            h(ActionButton, { label: t('notify.desktop.testBtn'), onClick: onTestNotification }),
          ),
        ),
        h(SettingRow, {
          title: t('notify.desktop.turnComplete'),
          description: t('notify.desktop.turnCompleteDesc'),
          control: h(SegmentedControl, {
            value: cfg.turnCompleteNotify ?? 'off',
            options: notifyModeOptions,
            onChange: (turnCompleteNotify) => {
              if (turnCompleteNotify !== 'off') ensurePermission()
              patch({ turnCompleteNotify })
            },
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('notify.desktop.approval'),
          description: t('notify.desktop.approvalDesc'),
          control: h(SegmentedControl, {
            value: cfg.approvalNotify ?? 'off',
            options: notifyModeOptions,
            onChange: (approvalNotify) => {
              if (approvalNotify !== 'off') ensurePermission()
              patch({ approvalNotify })
            },
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('notify.desktop.question'),
          description: t('notify.desktop.questionDesc'),
          control: h(SegmentedControl, {
            value: cfg.questionNotify ?? 'off',
            options: notifyModeOptions,
            onChange: (questionNotify) => {
              if (questionNotify !== 'off') ensurePermission()
              patch({ questionNotify })
            },
          }),
        }),
      ),

      supportsTaskbarFlash() && h(SettingCard, null,
        h(SettingRow, {
          title: t('notify.badge.title'),
          description: t('notify.badge.desc'),
          notice: badgeNotice || undefined,
          demoId: 'taskbar-badge',
          control: h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 } },
            h(ActionButton, {
              label: badgeDemoing ? t('notify.badge.demoRunning') : t('notify.badge.demoBtn'),
              disabled: badgeDemoing,
              onClick: onDemoBadge,
            }),
            h(ToggleSwitch, {
              checked: cfg.taskbarBadge === true,
              ariaLabel: t('notify.badge.title'),
              onChange: (value) => patch({ taskbarBadge: value }),
            }),
          ),
        }),
      ),

      supportsTaskbarFlash() && h(SettingCard, null,
        h('div', { style: { padding: '12px 16px 6px', fontSize: 13, fontWeight: 600 } }, t('notify.flash.title')),
        ...['turnComplete', 'approval', 'question'].map((event, index) => {
          const title = t(`notify.flash.${event}`)
          const key = `${event}Flash`
          return h(R.Fragment, { key }, index > 0 && h(Divider), h(SettingRow, {
            title,
            control: h(ToggleSwitch, { checked: cfg[key] === true, ariaLabel: title, onChange: value => patch({ [key]: value }) }),
          }))
        }),
      ),

      // Card 2: Sound Manager (3 separate per-event sound selectors)
      h(
        SettingCard,
        null,
        h(
          'div',
          { style: { padding: '12px 16px 6px', fontSize: 13, fontWeight: 600 } },
          t('notify.sounds.sectionTitle'),
        ),
        h(SettingRow, {
          title: t('notify.sounds.turnComplete'),
          description: t('notify.sounds.turnCompleteDesc'),
          control: renderSoundSelect(cfg.soundTurnComplete, 'soundTurnComplete', t('notify.sounds.turnComplete')),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('notify.sounds.approval'),
          description: t('notify.sounds.approvalDesc'),
          control: renderSoundSelect(cfg.soundApproval, 'soundApproval', t('notify.sounds.approval')),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('notify.sounds.question'),
          description: t('notify.sounds.questionDesc'),
          control: renderSoundSelect(cfg.soundQuestion, 'soundQuestion', t('notify.sounds.question')),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('notify.sounds.trigger'),
          description: t('notify.sounds.triggerDesc'),
          control: h(SegmentedControl, {
            value: cfg.soundTrigger ?? 'always',
            options: notifyModeOptions,
            onChange: (soundTrigger) => patch({ soundTrigger }),
          }),
        }),
        h(Divider),
        h(SettingRow, {
          title: t('notify.sounds.volume'),
          description: t('notify.sounds.volumeDesc'),
          control: h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10, minWidth: 180 } },
            h('input', {
              type: 'range',
              min: 0,
              max: 100,
              step: 5,
              value: volumePct,
              onChange: (e) => patch({ soundVolume: Number(e.target.value) / 100 }),
              style: { flex: 1, cursor: 'pointer', accentColor: 'var(--ds-accent-primary, #2563eb)' },
            }),
            h('span', { style: { fontSize: 12, minWidth: 34, textAlign: 'right', opacity: 0.85 } }, `${volumePct}%`),
          ),
        }),
      ),

      // Card 3: Custom Audio Library (~/.dsh/tweakeroo/sounds/)
      h(
        SettingCard,
        null,
        h(SettingRow, {
          title: t('notify.sounds.libraryTitle'),
          description: uploadNotice || t('notify.sounds.libraryDesc'),
          control: h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 6 } },
            h('input', {
              ref: fileInputRef,
              type: 'file',
              accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.webm',
              onChange: onUploadChange,
              style: { display: 'none' },
            }),
            h(ActionButton, {
              label: uploading ? t('notify.sounds.uploading') : t('notify.sounds.uploadBtn'),
              tone: 'primary',
              disabled: uploading,
              onClick: () => fileInputRef.current?.click(),
            }),
          ),
        }),
        customSounds.length > 0
          ? h(
            'div',
            null,
            customSounds.map((item) =>
              h(
                'div',
                { key: item.id },
                h(Divider),
                h(SettingRow, {
                  title: item.filename,
                  description: formatSize(item.size),
                  control: h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                    h(ActionButton, {
                      label: t('notify.sounds.preview'),
                      onClick: () => playNotificationSound(item.id, cfg.soundVolume),
                    }),
                    h(ActionButton, {
                      label: t('context.delete'),
                      tone: 'danger',
                      onClick: () => onDeleteSound(item.filename),
                    }),
                  ),
                }),
              ),
            ),
          )
          : h(
            'div',
            null,
            h(Divider),
            h(
              'div',
              {
                style: {
                  padding: '12px 16px 14px',
                  fontSize: 12,
                  color: 'var(--ds-text-secondary, rgba(128, 128, 128, 0.85))',
                },
              },
              t('notify.sounds.empty'),
            ),
          ),
      ),
    )
  }
}
