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
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly snapshots = new Map<string, unknown>();

  handleConnection(client: Socket) {
    this.replaySnapshots(client);
  }

  handleDisconnect(_client: Socket) {}

  @SubscribeMessage('subscribe')
  subscribe(client: Socket) {
    this.replaySnapshots(client);
  }

  @SubscribeMessage('subscribe-music')
  subscribeMusic(client: Socket) {
    this.replaySnapshot(client, 'music-updated');
  }

  publish(event: string, payload: unknown) {
    this.snapshots.set(event, payload);
    this.server?.emit(event, payload);
  }

  emit(event: string, payload: unknown) {
    this.server?.emit(event, payload);
  }

  private replaySnapshots(client: Socket) {
    for (const [event, payload] of this.snapshots) {
      client.emit(event, payload);
    }
  }

  private replaySnapshot(client: Socket, event: string) {
    if (this.snapshots.has(event)) {
      client.emit(event, this.snapshots.get(event));
    }
  }
}
