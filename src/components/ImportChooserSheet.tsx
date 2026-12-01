import { ChevronRight, ImagePlus, MessageSquareShare } from 'lucide-react'
import type { ReactNode } from 'react'
import { Sheet } from './Sheet'

export interface ImportChooserSheetProps {
  open: boolean
  hasKey: boolean
  onClose: () => void
  /** 파일 고르기 창은 사용자가 누른 순간에만 열 수 있어 이 핸들러 안에서 바로 연다 */
  onPhotos: () => void
  onGeminiApp: () => void
}

/** 주문내역 입고 방법 고르기: 사진을 올려 API 로 바로 읽기, Gemini 앱에서 읽고 결과 붙여넣기 */
export function ImportChooserSheet({ open, hasKey, onClose, onPhotos, onGeminiApp }: ImportChooserSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="주문내역으로 입고" description="쇼핑몰 주문내역 캡처로 여분 재고를 채워요.">
      <div className="flex flex-col gap-2.5 pt-1 pb-2">
        <Option
          icon={<ImagePlus size={22} />}
          title="사진 올려 바로 읽기"
          detail={hasKey ? 'Gemini API 로 읽어요. 사진은 10장까지 올릴 수 있어요.' : 'Gemini API Key 를 넣으면 이 앱에서 바로 읽어요.'}
          onClick={onPhotos}
        />
        <Option
          icon={<MessageSquareShare size={22} />}
          title="Gemini 앱으로 읽기"
          detail="사진을 Gemini 앱으로 보내고, 답을 붙여 넣으면 바로 더해요. API Key 가 없어도 돼요."
          onClick={onGeminiApp}
        />
      </div>
    </Sheet>
  )
}

function Option({ icon, title, detail, onClick }: { icon: ReactNode; title: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="pressable-soft flex w-full items-center gap-3.5 rounded-2xl bg-fill px-4 py-3.5 text-left"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-ink">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-[18px] text-ink-3">{detail}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-ink-3" />
    </button>
  )
}
