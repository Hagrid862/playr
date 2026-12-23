import { createMock } from '@repo/testing/nestjs';
import { describe, expect, it } from 'vitest';
import { SessionRevokedEvent } from '../../auth/events/session-revoked.event';
import { PlaybackGateway } from '../playback.gateway';
import { SessionRevokedHandler } from './session-revoked.handler';

describe('SessionRevokedHandler', () => {
  it('disconnects the sockets of the revoked session', () => {
    const gateway = createMock<PlaybackGateway>();
    new SessionRevokedHandler(gateway).handle(new SessionRevokedEvent('s1'));
    expect(gateway.disconnectSession).toHaveBeenCalledWith('s1');
  });
});
