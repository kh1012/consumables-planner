import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { ConfirmSheet } from './components/ConfirmSheet'
import { GeminiAppSheet } from './components/GeminiAppSheet'
import { ItemFormSheet } from './components/ItemFormSheet'
import { TabBar, type TabId } from './components/TabBar'
import { useToast } from './components/toast-context'
import { useConsumables } from './hooks/useConsumables'
import { useToday } from './hooks/useToday'
import { type AppAnswer, finishAppSession, hasPendingAppSession } from './lib/appPrompt'
import { formatMonthDay } from './lib/date'
import { withObjectParticle } from './lib/josa'
import type { ItemPreset } from './lib/presets'
import { needsPurchase } from './lib/schedule'
import type { ItemDraft } from './types'
import { HomeView } from './views/HomeView'
import { SettingsView } from './views/SettingsView'
import { ShoppingView } from './views/ShoppingView'

const FAB_SPACE = '62px'
const UPDATE_CHECK_MS = 60 * 60 * 1000

interface FormState {
  open: boolean
  session: number
  editId: string | null
  preset: ItemPreset | null
}

export default function App() {
  const toast = useToast()
  const today = useToday()
  const store = useConsumables()
  const { items } = store

  const [tab, setTab] = useState<TabId>('home')
  const [form, setForm] = useState<FormState>({ open: false, session: 0, editId: null, preset: null })
  const [replaceSheet, setReplaceSheet] = useState<{ open: boolean; id: string | null }>({ open: false, id: null })
  const [deleteSheet, setDeleteSheet] = useState(false)
  // Gemini 로 보낸 뒤 iOS 가 이 앱을 닫았다가 다시 열면 결과 붙여넣기 창부터 연다
  const [appSheet, setAppSheet] = useState(() => {
    const pending = hasPendingAppSession()
    return { open: pending, session: 0, returning: pending }
  })
  const swRegistration = useRef<ServiceWorkerRegistration | null>(null)

  const buyCount = useMemo(() => items.filter((item) => needsPurchase(item, today)).length, [items, today])
  const editingItem = form.editId ? items.find((item) => item.id === form.editId) : undefined
  const replaceTarget = replaceSheet.id ? items.find((item) => item.id === replaceSheet.id) : undefined
  const showFab = tab === 'home' && items.length > 0

  // 새 버전이 올라오면 알림으로 묻고, 앱을 오래 켜 두어도 한 시간마다 확인한다
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      swRegistration.current = registration
      window.setInterval(() => {
        if (navigator.onLine) void registration.update()
      }, UPDATE_CHECK_MS)
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    toast({
      message: '새 버전이 있어요',
      action: { label: '업데이트', onClick: () => void updateServiceWorker(true) },
      duration: Number.POSITIVE_INFINITY,
    })
  }, [needRefresh, toast, updateServiceWorker])

  useEffect(() => {
    document.documentElement.style.setProperty('--fab-space', showFab ? FAB_SPACE : '0px')
  }, [showFab])

  // 설정을 열 때 바로 새 버전을 확인한다. 새 버전이 받아지면 needRefresh 가 켜진다
  const checkForUpdate = useCallback(() => {
    if (navigator.onLine) void swRegistration.current?.update().catch(() => {})
  }, [])

  const changeTab = useCallback((next: TabId) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }, [])

  const openCreate = useCallback((preset?: ItemPreset) => {
    setForm((prev) => ({ open: true, session: prev.session + 1, editId: null, preset: preset ?? null }))
  }, [])

  const openEdit = useCallback((id: string) => {
    setForm((prev) => ({ open: true, session: prev.session + 1, editId: id, preset: null }))
  }, [])

  const closeForm = useCallback(() => setForm((prev) => ({ ...prev, open: false })), [])

  const formInitial: ItemDraft = editingItem
    ? {
        name: editingItem.name,
        category: editingItem.category,
        cycleDays: editingItem.cycleDays,
        lastReplacedAt: editingItem.lastReplacedAt,
        spareCount: editingItem.spareCount,
      }
    : {
        name: form.preset?.name ?? '',
        category: form.preset?.category ?? '욕실',
        cycleDays: form.preset?.cycleDays ?? 30,
        lastReplacedAt: today,
        spareCount: 0,
      }

  const submitForm = (draft: ItemDraft) => {
    if (form.editId) {
      store.update(form.editId, draft)
      toast({ message: '저장했어요' })
    } else {
      const item = store.add(draft)
      toast({ message: `${withObjectParticle(item.name)} 추가했어요` })
    }
    closeForm()
  }

  const confirmDelete = () => {
    setDeleteSheet(false)
    if (!editingItem) return
    const snapshot = editingItem
    store.remove(snapshot.id)
    closeForm()
    toast({
      message: `${withObjectParticle(snapshot.name)} 삭제했어요`,
      action: { label: '되돌리기', onClick: () => store.restore(snapshot) },
    })
  }

  // 카드를 왼쪽으로 밀어 나온 삭제 단추: 묻지 않고 지우고 알림에서 되돌린다
  const deleteItem = (id: string) => {
    const snapshot = items.find((item) => item.id === id)
    if (!snapshot) return
    store.remove(id)
    toast({
      message: `${withObjectParticle(snapshot.name)} 삭제했어요`,
      action: { label: '되돌리기', onClick: () => store.restore(snapshot) },
    })
  }

  const confirmReplace = () => {
    const id = replaceSheet.id
    setReplaceSheet((prev) => ({ ...prev, open: false }))
    if (!id) return
    const result = store.replace(id, today)
    if (!result) return
    const { before, after } = result
    const spare = before.spareCount > 0 ? `, 여분 ${after.spareCount}개 남음` : ''
    toast({
      message: `${after.name} 교체 완료${spare}`,
      action: { label: '되돌리기', onClick: () => store.restore(before) },
    })
  }

  const startImport = () => {
    setAppSheet((prev) => ({ open: true, session: prev.session + 1, returning: false }))
  }

  // Gemini 앱 결과는 확인 창 없이 바로 더하고 새 소모품을 등록한 뒤, 알림에서 되돌릴 수 있게 한다
  const applyFromGeminiApp = ({ matches, newItems }: AppAnswer) => {
    const ids = new Set(matches.map((match) => match.itemId))
    const before = items.filter((item) => ids.has(item.id))
    const names = new Map(items.map((item) => [item.id, item.name]))
    const { changed, total, created } = store.importOrder(
      matches,
      newItems.map((item) => ({
        name: item.name,
        category: item.category,
        cycleDays: item.cycleDays,
        lastReplacedAt: today,
        spareCount: item.quantity,
      })),
    )
    finishAppSession()
    setAppSheet((prev) => ({ ...prev, open: false }))
    const stocked =
      matches.length === 0
        ? ''
        : matches.length <= 3
          ? matches.map((match) => `${names.get(match.itemId)} +${match.addedQuantity}`).join(', ')
          : `${changed}개 품목에 여분 ${total}개`
    const registered =
      created.length === 0
        ? ''
        : created.length <= 2
          ? `${withObjectParticle(created.map((item) => item.name).join(', '))} 새로 등록`
          : `새 소모품 ${created.length}개를 등록`
    const message = stocked && registered ? `${stocked} 더하고, ${registered}했어요` : stocked ? `${stocked} 더했어요` : `${registered}했어요`
    toast({
      message,
      action: {
        label: '되돌리기',
        onClick: () => {
          before.forEach((item) => store.restore(item))
          created.forEach((item) => store.remove(item.id))
        },
      },
      duration: 8000,
    })
  }

  return (
    <div className="mx-auto min-h-dvh max-w-[480px]">
      <main
        style={{
          paddingBottom: `calc(env(safe-area-inset-bottom) + var(--tabbar-h) + 28px + ${showFab ? FAB_SPACE : '0px'})`,
        }}
      >
        {tab === 'home' && (
          <HomeView
            items={items}
            today={today}
            onAdd={openCreate}
            onEdit={openEdit}
            onReplace={(id) => setReplaceSheet({ open: true, id })}
            onDelete={deleteItem}
            onImport={startImport}
          />
        )}
        {tab === 'buy' && <ShoppingView items={items} today={today} onEdit={openEdit} onImport={startImport} />}
        {tab === 'settings' && (
          <SettingsView
            items={items}
            today={today}
            onRestore={store.replaceAll}
            onClearAll={store.clearAll}
            updateAvailable={needRefresh}
            onCheckUpdate={checkForUpdate}
            onUpdate={() => void updateServiceWorker(true)}
          />
        )}
      </main>

      <TabBar tab={tab} onChange={changeTab} buyCount={buyCount} />

      <ItemFormSheet
        key={form.session}
        open={form.open && (!form.editId || Boolean(editingItem))}
        item={editingItem}
        initial={formInitial}
        today={today}
        onSubmit={submitForm}
        onDelete={editingItem ? () => setDeleteSheet(true) : undefined}
        onClose={closeForm}
      />

      <ConfirmSheet
        open={deleteSheet}
        onClose={() => setDeleteSheet(false)}
        onConfirm={confirmDelete}
        tone="danger"
        title={editingItem ? `${withObjectParticle(editingItem.name)} 삭제할까요?` : '삭제할까요?'}
        message="교체 기록도 함께 지워져요."
        confirmLabel="삭제"
      />

      <ConfirmSheet
        open={replaceSheet.open && Boolean(replaceTarget)}
        onClose={() => setReplaceSheet((prev) => ({ ...prev, open: false }))}
        onConfirm={confirmReplace}
        title={replaceTarget ? `${replaceTarget.name} 교체했나요?` : '교체했나요?'}
        message={
          replaceTarget ? (
            <>
              마지막 교체일을 오늘({formatMonthDay(today)})로 기록해요.
              <br />
              {replaceTarget.spareCount > 0
                ? `여분은 ${replaceTarget.spareCount}개에서 ${replaceTarget.spareCount - 1}개가 돼요.`
                : '여분 재고가 없어 수량은 그대로예요.'}
              {replaceTarget.lastReplacedAt === today && (
                <>
                  <br />
                  오늘 이미 교체한 기록이 있어요.
                </>
              )}
            </>
          ) : undefined
        }
        confirmLabel="교체 완료"
      />

      <GeminiAppSheet
        key={appSheet.session}
        open={appSheet.open}
        items={items}
        returning={appSheet.returning}
        onClose={() => {
          finishAppSession()
          setAppSheet((prev) => ({ ...prev, open: false }))
        }}
        onResult={applyFromGeminiApp}
      />
    </div>
  )
}
