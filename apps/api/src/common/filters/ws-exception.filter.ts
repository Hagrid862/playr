import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { BaseWsExceptionFilter, WsException } from '@nestjs/websockets';

/** What a failed message's acknowledgement receives. */
export type WsErrorAck = { error: string; code: string };

function toErrorAck(exception: unknown): WsErrorAck | null {
  if (exception instanceof HttpException) {
    return { error: exception.message, code: HttpStatus[exception.getStatus()] };
  }
  if (exception instanceof WsException) {
    const error = exception.message;
    const status = error.startsWith('Unauthorized')
      ? HttpStatus.UNAUTHORIZED
      : HttpStatus.INTERNAL_SERVER_ERROR;
    return { error, code: HttpStatus[status] };
  }
  return null;
}

/**
 * A client that asked for an acknowledgement gets the failure there, so it never waits for one
 * that will not come. Without an acknowledgement the error is emitted as an `exception` event.
 */
@Catch()
export class PlaybackWsExceptionFilter extends BaseWsExceptionFilter {
  private readonly logger = new Logger(PlaybackWsExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ack = host
      .getArgs()
      .find((arg): arg is (response: WsErrorAck) => void => typeof arg === 'function');

    if (ack) {
      const response = toErrorAck(exception);
      if (!response) {
        const error = exception instanceof Error ? exception : new Error(String(exception));
        this.logger.error(error.message, error.stack);
      }
      ack(response ?? { error: 'Internal server error', code: 'INTERNAL_SERVER_ERROR' });
      return;
    }

    if (exception instanceof HttpException) {
      const client = host.switchToWs().getClient();
      const pattern = host.switchToWs().getPattern();
      const data = host.switchToWs().getData();
      const body = exception.getResponse();
      return this.handleError(client, new WsException(body), { pattern, data });
    }
    return super.catch(exception, host);
  }
}
