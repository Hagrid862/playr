/** Published whenever a session stops being valid (logout, refresh-token reuse, reset). */
export class SessionRevokedEvent {
  constructor(public readonly sessionId: string) {}
}
