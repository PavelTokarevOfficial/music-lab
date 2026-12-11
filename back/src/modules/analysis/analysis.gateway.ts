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
  private modelsSnapshot: unknown[] = [];

  handleConnection(client: Socket) {
    if (this.snapshot.length > 0) {
      client.emit('library-updated', this.snapshot);
    }
    if (this.modelsSnapshot.length > 0) {
      client.emit('models-updated', this.modelsSnapshot);
    }
  }

  handleDisconnect(_client: Socket) {}

  @SubscribeMessage('subscribe-library')
  subscribe(client: Socket) {
    if (this.snapshot.length > 0) {
      client.emit('library-updated', this.snapshot);
    }
    if (this.modelsSnapshot.length > 0) {
      client.emit('models-updated', this.modelsSnapshot);
    }
  }

  broadcastLibrary(files: unknown[]) {
    this.snapshot = files;
    this.server?.emit('library-updated', files);
  }

  broadcastModels(models: unknown[]) {
    this.modelsSnapshot = models;
    this.server?.emit('models-updated', models);
  }
}
