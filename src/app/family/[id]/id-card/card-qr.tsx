'use client'
import { QRCodeSVG } from 'qrcode.react'

/** The admission number, as on the printed card. */
export const CardQr = ({ text }: { text: string }) => <QRCodeSVG value={text} title={`QR code for ${text}`} size={112} marginSize={2} className="shrink-0 rounded-md" />
