import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Check, Copy, QrCode } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/lib/i18n'
import { useToast } from '@/components/Toast'

export function QrCodeBox({ url, label }: { url: string; label: string }) {
  const [dataUrl, setDataUrl] = useState<string>('')
  const [copied, setCopied] = useState(false)
  const hi = useI18n().lang === 'hi'
  const { toast } = useToast()

  useEffect(() => {
    let active = true
    QRCode.toDataURL(url, {
      width: 148,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((res) => {
        if (active) setDataUrl(res)
      })
      .catch(() => {
        if (active) setDataUrl('')
      })
    return () => {
      active = false
    }
  }, [url])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast(hi ? 'सड़क पासपोर्ट का लिंक कॉपी हो गया' : 'Shareable road passport link copied', {
        description: label,
        tone: 'success',
      })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
      toast(hi ? 'इस ब्राउज़र में लिंक कॉपी नहीं कर सकते' : 'Copy unavailable in this browser context', { tone: 'warning' })
    }
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 flex flex-col sm:flex-row sm:items-center gap-4 w-full max-w-full min-w-0">
      <div className="size-28 shrink-0 rounded-lg border border-line bg-white p-1.5 flex items-center justify-center">
        {dataUrl ? (
          <img src={dataUrl} alt={hi ? `${label} का QR कोड` : `QR code for ${label}`} className="w-full h-full object-contain" />
        ) : (
          <QrCode size={42} className="text-muted" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1 grid gap-2 text-xs">
        <div className="min-w-0">
          <p className="font-semibold text-sm">{hi ? 'डिजिटल सड़क पासपोर्ट QR' : 'Digital Road Passport QR'}</p>
          <p className="text-muted mt-0.5 break-all">{url}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="max-w-full whitespace-normal h-auto py-1.5"
            onClick={() => void copyLink()}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {hi ? (copied ? 'लिंक कॉपी हो गया' : 'लिंक कॉपी करें') : copied ? 'Copied passport link' : 'Copy shareable link'}
          </Button>
        </div>
      </div>
    </div>
  )
}
