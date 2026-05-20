import { randomUUID } from 'node:crypto'
import { ToolError } from '@zentao-bugfix/zentao-core'

export type FileDownloadTicket = {
  fileId: number
  fileName?: string
  expiresAt: number
}

export class FileDownloadTicketStore {
  private readonly tickets = new Map<string, FileDownloadTicket>()

  constructor(private readonly ttlSeconds: number) {}

  create(fileId: number, fileName?: string): { token: string, expiresAt: string } {
    this.prune()
    const token = randomUUID()
    const expiresAt = Date.now() + this.ttlSeconds * 1000
    this.tickets.set(token, { fileId, fileName, expiresAt })
    return {
      token,
      expiresAt: new Date(expiresAt).toISOString()
    }
  }

  consume(token: string): FileDownloadTicket {
    this.prune()
    const ticket = this.tickets.get(token)
    if (!ticket) {
      throw new ToolError('FILE_DOWNLOAD_TOKEN_INVALID', 'Download token is invalid or already used')
    }

    this.tickets.delete(token)
    if (ticket.expiresAt < Date.now()) {
      throw new ToolError('FILE_DOWNLOAD_TOKEN_EXPIRED', 'Download token has expired')
    }

    return ticket
  }

  private prune() {
    const now = Date.now()
    for (const [token, ticket] of this.tickets) {
      if (ticket.expiresAt < now) this.tickets.delete(token)
    }
  }
}
