import { EventsHandler, IEventHandler } from '@nestjs/cqrs';
import { SessionRevokedEvent } from '../../auth/events/session-revoked.event';
import { PlaybackGateway } from '../playback.gateway';

/** Closes idle playback sockets of a session the moment it is revoked. */
@EventsHandler(SessionRevokedEvent)
export class SessionRevokedHandler implements IEventHandler<SessionRevokedEvent> {
  constructor(private readonly gateway: PlaybackGateway) {}

  handle(event: SessionRevokedEvent): void {
    this.gateway.disconnectSession(event.sessionId);
  }
}
