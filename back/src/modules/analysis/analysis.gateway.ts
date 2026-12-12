import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  namespace: '/updates',
  cors: { origin: true, credentials: true },
})
export class AnalysisGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private snapshot: unknown[] = [];

  handleConnection(client: Socket) {
    if (this.snapshot.length > 0) {
      client.emit('library-updated', this.snapshot);
    }
  }

  handleDisconnect(_client: Socket) {}

  @SubscribeMessage('subscribe-library')
  subscribe(client: Socket) {
    if (this.snapshot.length > 0) {
      client.emit('library-updated', this.snapshot);
    }
  }

  broadcastLibrary(files: unknown[]) {
    this.snapshot = files;
    this.server?.emit('library-updated', files);
  }
}
