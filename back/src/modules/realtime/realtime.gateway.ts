import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service.js';

@WebSocketGateway({
  namespace: '/updates',
  cors: { origin: true, credentials: true },
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly snapshots = new Map<string, Map<string, unknown>>();

  constructor(private readonly authService: AuthService) {}

  async handleConnection(client: Socket) {
    const token = this.extractToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }
    try {
      const user = await this.authService.verifyAccessToken(token);
      client.data.userId = user.id;
      await client.join(this.room(user.id));
      this.replaySnapshots(client, user.id);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket) {}

  @SubscribeMessage('subscribe')
  subscribe(client: Socket) {
    const userId = client.data.userId as string | undefined;
    if (userId) this.replaySnapshots(client, userId);
  }

  @SubscribeMessage('subscribe-music')
  subscribeMusic(client: Socket) {
    const userId = client.data.userId as string | undefined;
    if (userId) this.replaySnapshot(client, userId, 'music-updated');
  }

  publish(userId: string, event: string, payload: unknown) {
    this.setSnapshot(userId, event, payload);
    this.server?.to(this.room(userId)).emit(event, payload);
  }

  emit(userId: string, event: string, payload: unknown) {
    this.server?.to(this.room(userId)).emit(event, payload);
  }

  private extractToken(client: Socket): string | undefined {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    if (typeof auth?.token === 'string' && auth.token) return auth.token;
    const queryToken = client.handshake.query?.token;
    if (typeof queryToken === 'string' && queryToken) return queryToken;
    return undefined;
  }

  private room(userId: string): string {
    return `user:${userId}`;
  }

  private setSnapshot(userId: string, event: string, payload: unknown) {
    let userSnapshots = this.snapshots.get(userId);
    if (!userSnapshots) {
      userSnapshots = new Map<string, unknown>();
      this.snapshots.set(userId, userSnapshots);
    }
    userSnapshots.set(event, payload);
  }

  private replaySnapshots(client: Socket, userId: string) {
    const userSnapshots = this.snapshots.get(userId);
    if (!userSnapshots) return;
    for (const [event, payload] of userSnapshots) {
      client.emit(event, payload);
    }
  }

  private replaySnapshot(client: Socket, userId: string, event: string) {
    const userSnapshots = this.snapshots.get(userId);
    if (userSnapshots?.has(event)) {
      client.emit(event, userSnapshots.get(event));
    }
  }
}
