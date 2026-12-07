import React, { useState } from "react"
import { Button } from "../../components/ui/button"
import { Input } from "../../components/ui/input"
import { TextField, SelectField, TextAreaField } from "../../components/ui/field"
import { Card, CardHeader, CardTitle, CardContent } from "../../components/ui/card"
import { Panel } from "../../components/ui/panel"
import { Modal } from "../../components/ui/modal"
import { DatePicker } from "../../components/ui/date-picker"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../../components/ui/select"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "../../components/ui/dropdown-menu"
import { StatusBadge } from "../../components/ui/status-badge"
import { useNotification } from "../../lib/hooks/use-notification"
import { ImagePreviewModal } from "../../components/ui/image-preview-modal"
import { DocumentPreview } from "../../components/ui/document-preview"

export function Catalogue() {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState<Date>()
  const [mediaOpen, setMediaOpen] = useState(false)
  const image = new URLSearchParams(location.search).has('broken-media') ? '/missing-image.png' : 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#e2e8f0"/><text x="30" y="80" font-size="32">Local preview</text></svg>')
  const { setNotification, notificationElement } = useNotification()
  return <main className="space-y-4 p-4">
    <h1 className="text-2xl font-semibold">Shared component states</h1>
    <Panel className="flex flex-wrap gap-2">
      {(["default", "destructive", "info", "warning", "outline", "secondary", "ghost", "link"] as const).map(variant => <Button key={variant} type="button" variant={variant}>{variant}</Button>)}
      <Button disabled>Disabled</Button><Button disabled aria-busy="true">กำลังบันทึก...</Button>
      <Button onClick={() => setOpen(true)}>Open dialog</Button>
      <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Menu</Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>รายการตัวอย่าง</DropdownMenuItem><DropdownMenuItem disabled>Disabled</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    </Panel>
    <Card><CardHeader><CardTitle>ฟอร์มตัวอย่าง</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
      <TextField label="ชื่อ" placeholder="ชื่อผู้เช่า" /><TextField label="ข้อผิดพลาด" error="กรุณาระบุชื่อ" />
      <label>Disabled<Input disabled value="Disabled" readOnly /></label>
      <SelectField label="Native select"><option>ตัวอย่าง</option></SelectField>
      <TextAreaField label="รายละเอียด" hint="ข้อความภาษาไทยที่อ่านได้ครบถ้วน" />
      <DatePicker label="วันที่" value={date} onChange={setDate} />
      <Select><SelectTrigger aria-label="Radix select"><SelectValue placeholder="เลือก" /></SelectTrigger><SelectContent><SelectItem value="one">ตัวอย่าง</SelectItem><SelectItem value="two" disabled>Disabled</SelectItem></SelectContent></Select>
    </CardContent></Card>
    <Panel className="flex flex-wrap gap-3">{(["neutral", "success", "warning", "danger", "info"] as const).map(tone => <StatusBadge key={tone} tone={tone}>{tone}</StatusBadge>)}</Panel>
    <Button onClick={() => setNotification({ message: "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง", type: "error" })}>Show error</Button>
    <Button onClick={() => setMediaOpen(true)}>Open media</Button>
    <ImagePreviewModal isOpen={mediaOpen} onClose={() => setMediaOpen(false)} imageUrl={image} imageName="Local media" />
    <DocumentPreview documents={[{ id: 'local-document', name: 'Local document.png', file_url: image, document_type: 'other', file_type: 'image/png', created_at: new Date().toISOString() }]} documentTypes={[{ value: 'other', label: 'ตัวอย่าง' }]} />
    <Modal isOpen={open} onClose={() => setOpen(false)} title="Dialog test" description="ตรวจ focus และการแจ้งเตือน">
      <TextField label="ชื่อใน dialog" /><Button onClick={() => setNotification({ message: "ทดสอบการแจ้งเตือนใน dialog", type: "error" })}>Dialog error</Button>
    </Modal>{notificationElement}
  </main>
}
