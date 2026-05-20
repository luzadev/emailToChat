import nodemailer, { type Transporter } from 'nodemailer'
import type { EmailAccount, Attachment } from '@shared/types'
import { refreshAccessToken } from './gmail-oauth'

export class SmtpService {
  async verify(account: EmailAccount): Promise<void> {
    const t = await this.buildTransporter(account)
    try {
      await t.verify()
    } finally {
      t.close()
    }
  }

  async send(
    account: EmailAccount,
    opts: {
      to: string
      cc?: string
      bcc?: string
      subject?: string
      text?: string
      html?: string
      attachments?: Attachment[]
    }
  ): Promise<{ messageId: string }> {
    const t = await this.buildTransporter(account)
    try {
      const from = account.smtp.fromName
        ? `${account.smtp.fromName} <${account.smtp.fromAddress}>`
        : account.smtp.fromAddress
      const info = await t.sendMail({
        from,
        to: opts.to,
        cc: opts.cc,
        bcc: opts.bcc,
        subject: opts.subject,
        text: opts.text,
        html: opts.html,
        attachments: opts.attachments?.map((a) => ({
          filename: a.filename,
          path: a.path,
          content: a.data ? Buffer.from(a.data, 'base64') : undefined,
          contentType: a.contentType
        }))
      })
      return { messageId: info.messageId }
    } finally {
      t.close()
    }
  }

  private async buildTransporter(account: EmailAccount): Promise<Transporter> {
    if (account.authType === 'oauth_google') {
      const accessToken = await refreshAccessToken(account)
      return nodemailer.createTransport({
        host: account.smtp.host || 'smtp.gmail.com',
        port: account.smtp.port || 465,
        secure: account.smtp.secure ?? true,
        auth: {
          type: 'OAuth2',
          user: account.smtp.user || account.smtp.fromAddress,
          accessToken
        }
      })
    }
    return nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.smtp.user, pass: account.smtp.pass }
    })
  }

  invalidate(_accountId: number): void {
    // No-op: transporter is built per-send to support OAuth refresh
  }
}

export const smtpService = new SmtpService()
