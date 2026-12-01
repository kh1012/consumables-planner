import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { ApiKeySheet } from './components/ApiKeySheet'
import { ConfirmSheet } from './components/ConfirmSheet'
import { GeminiAppSheet } from './components/GeminiAppSheet'
import { ImportChooserSheet } from './components/ImportChooserSheet'
import { ImportSheet } from './components/ImportSheet'
import { ItemFormSheet } from './components/ItemFormSheet'
import { TabBar, type TabId } from './components/TabBar'
import { useToast } from './components/toast-context'
import { useConsumables } from './hooks/useConsumables'
import { useApiKey, useGeminiModel } from './hooks/useSettings'
import { useToday } from './hooks/useToday'
import { finishAppSession, hasPendingAppSession } from './lib/appPrompt'
import { formatMonthDay } from './lib/date'
import { MAX_IMAGES } from './lib/image'
import { DEFAULT_GEMINI_MODEL } from './services/gemini'
import { withObjectParticle } from './lib/josa'
import type { ItemPreset } from './lib/presets'
import { needsPurchase } from './lib/schedule'
import type { ItemDraft, StockMatch } from './types'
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

interface KeySheetState {
  open: boolean
  session: number
  mode: 'first' | 'retry'
}

interface ImportState {
  open: boolean
  session: number
  files: File[]
}

export default function App({ apiKeyFromUrl }: { apiKeyFromUrl: boolean }) {
  const toast = useToast()
  const today = useToday()
  const store = useConsumables()
  const { items } = store
  const [apiKey] = useApiKey()
  const [model, setModel, resetModel] = useGeminiModel()

  const [tab, setTab] = useState<TabId>('home')
  const [form, setForm] = useState<FormState>({ open: false, session: 0, editId: null, preset: null })
  const [replaceSheet, setReplaceSheet] = useState<{ open: boolean; id: string | null }>({ open: false, id: null })
  const [deleteSheet, setDeleteSheet] = useState(false)
  const [keySheet, setKeySheet] = useState<KeySheetState>({ open: false, session: 0, mode: 'first' })
  const [importState, setImportState] = useState<ImportState>({ open: false, session: 0, files: [] })
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [chooserOpen, setChooserOpen] = useState(false)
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
    if (apiKeyFromUrl) toast({ message: '주소에 있던 API Key 를 저장했어요' })
  }, [apiKeyFromUrl, toast])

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
    if (items.length === 0) {
      toast({ message: '먼저 소모품을 등록해 주세요' })
      return
    }
    setChooserOpen(true)
  }

  const choosePhotos = () => {
    setChooserOpen(false)
    if (!apiKey.trim()) {
      setKeySheet((prev) => ({ open: true, session: prev.session + 1, mode: 'first' }))
      return
    }
    imageInputRef.current?.click()
  }

  const chooseGeminiApp = () => {
    setChooserOpen(false)
    setAppSheet((prev) => ({ open: true, session: prev.session + 1, returning: false }))
  }

  const closeKeySheet = () => setKeySheet((prev) => ({ ...prev, open: false }))

  const onKeySaved = () => {
    if (keySheet.mode !== 'retry') return
    // 키를 바꿨으면 같은 캡처로 바로 다시 분석한다
    closeKeySheet()
    setImportState((prev) => ({ open: prev.files.length > 0, session: prev.session + 1, files: prev.files }))
    toast({ message: 'API Key 를 저장했어요' })
  }

  // Gemini 앱 결과는 확인 창 없이 바로 더하고, 알림에서 되돌릴 수 있게 한다
  const applyFromGeminiApp = (matches: StockMatch[]) => {
    const ids = new Set(matches.map((match) => match.itemId))
    const before = items.filter((item) => ids.has(item.id))
    const names = new Map(items.map((item) => [item.id, item.name]))
    const { changed, total } = store.addStock(matches)
    finishAppSession()
    setAppSheet((prev) => ({ ...prev, open: false }))
    const message =
      matches.length <= 3
        ? `${matches.map((match) => `${names.get(match.itemId)} +${match.addedQuantity}`).join(', ')} 더했어요`
        : `${changed}개 품목에 여분 ${total}개를 더했어요`
    toast({
      message,
      action: { label: '되돌리기', onClick: () => before.forEach((item) => store.restore(item)) },
      duration: 8000,
    })
  }

  const applyImport = (matches: StockMatch[]) => {
    const { changed, total } = store.addStock(matches)
    setImportState((prev) => ({ ...prev, open: false }))
    toast({ message: changed > 0 ? `${changed}개 품목에 여분 ${total}개를 더했어요` : '더한 재고가 없어요' })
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

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (picked.length === 0) return
          const files = picked.slice(0, MAX_IMAGES)
          if (picked.length > MAX_IMAGES) {
            toast({ message: `사진은 한 번에 ${MAX_IMAGES}장까지 읽어요. 앞의 ${MAX_IMAGES}장만 올렸어요.` })
          }
          setImportState((prev) => ({ open: true, session: prev.session + 1, files }))
        }}
      />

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

      <ApiKeySheet
        key={keySheet.session}
        open={keySheet.open}
        mode={keySheet.mode}
        onClose={closeKeySheet}
        onSaved={onKeySaved}
        next={
          keySheet.mode === 'first'
            ? {
                label: '주문내역 사진 고르기',
                onClick: () => {
                  closeKeySheet()
                  imageInputRef.current?.click()
                },
              }
            : undefined
        }
      />

      <ImportChooserSheet
        open={chooserOpen}
        hasKey={Boolean(apiKey.trim())}
        onClose={() => setChooserOpen(false)}
        onPhotos={choosePhotos}
        onGeminiApp={chooseGeminiApp}
      />

      <GeminiAppSheet
        key={appSheet.session}
        open={appSheet.open && items.length > 0}
        items={items}
        returning={appSheet.returning}
        onClose={() => {
          finishAppSession()
          setAppSheet((prev) => ({ ...prev, open: false }))
        }}
        onResult={applyFromGeminiApp}
      />

      <ImportSheet
        key={importState.session}
        open={importState.open}
        files={importState.files}
        items={items}
        apiKey={apiKey}
        model={model}
        onApply={applyImport}
        onOpenSettings={() => {
          setImportState((prev) => ({ ...prev, open: false }))
          changeTab('settings')
        }}
        onChangeModel={(next) => {
          if (next === DEFAULT_GEMINI_MODEL) resetModel()
          else setModel(next)
          toast({ message: `모델을 ${next} 로 바꿨어요` })
        }}
        onFixKey={() => {
          setImportState((prev) => ({ ...prev, open: false }))
          setKeySheet((prev) => ({ open: true, session: prev.session + 1, mode: 'retry' }))
        }}
        onClose={() => setImportState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  )
}
