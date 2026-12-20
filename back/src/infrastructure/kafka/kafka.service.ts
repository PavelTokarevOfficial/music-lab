import {
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Kafka, logLevel, type Consumer, type Producer } from 'kafkajs';

export interface KafkaSubscribeOptions {
  /**
   * How many partitions one worker process consumes at the same time.
   * Keep this at 1 for CPU-heavy analysis unless the host has spare cores.
   */
  partitionsConsumedConcurrently?: number;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

@Injectable()
export class KafkaService implements OnApplicationShutdown {
  private readonly logger = new Logger(KafkaService.name);
  private readonly enabled =
    process.env.KAFKA_ENABLED !== 'false' && process.env.NODE_ENV !== 'test';
  private readonly kafka = new Kafka({
    clientId: process.env.KAFKA_CLIENT_ID ?? 'music-lab',
    brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092')
      .split(',')
      .map((broker) => broker.trim())
      .filter(Boolean),
    logLevel: logLevel.ERROR,
    retry: {
      initialRetryTime: 300,
      retries: 10,
    },
  });

  private producer?: Producer;
  private producerReady?: Promise<Producer>;
  private readonly consumers = new Set<Consumer>();
  private shuttingDown = false;

  async publish<T>(topic: string, key: string, value: T): Promise<void> {
    if (!this.enabled) return;
    const producer = await this.getProducer();
    await producer.send({
      topic,
      acks: -1,
      messages: [
        {
          key,
          value: JSON.stringify(value),
        },
      ],
    });
  }

  subscribe<T>(
    topic: string,
    groupId: string,
    handler: (value: T) => Promise<void>,
    options: KafkaSubscribeOptions = {},
  ): void {
    if (!this.enabled) return;
    void this.runConsumer(topic, groupId, handler, options);
  }

  async onApplicationShutdown(): Promise<void> {
    this.shuttingDown = true;
    await Promise.all(
      [...this.consumers].map((consumer) =>
        consumer.disconnect().catch(() => undefined),
      ),
    );
    await this.producer?.disconnect().catch(() => undefined);
  }

  private async getProducer(): Promise<Producer> {
    if (this.producerReady) return this.producerReady;
    const producer = this.kafka.producer({
      idempotent: true,
      maxInFlightRequests: 1,
    });
    this.producer = producer;
    this.producerReady = producer
      .connect()
      .then(() => producer)
      .catch((error: unknown) => {
        this.producerReady = undefined;
        throw error;
      });
    return this.producerReady;
  }

  private async runConsumer<T>(
    topic: string,
    groupId: string,
    handler: (value: T) => Promise<void>,
    options: KafkaSubscribeOptions,
  ): Promise<void> {
    let attempt = 0;
    while (!this.shuttingDown) {
      const consumer = this.kafka.consumer({
        groupId,
        sessionTimeout: 30_000,
        heartbeatInterval: 3_000,
        rebalanceTimeout: 60_000,
      });
      try {
        await consumer.connect();
        await consumer.subscribe({ topic, fromBeginning: true });
        this.consumers.add(consumer);
        consumer.on(consumer.events.CRASH, ({ payload }) => {
          this.logger.error(
            `Kafka consumer ${groupId}/${topic} crashed: ${
              payload?.error instanceof Error
                ? payload.error.message
                : String(payload?.error)
            }`,
          );
          if (payload?.restart === false) {
            this.consumers.delete(consumer);
            void consumer
              .disconnect()
              .catch(() => undefined)
              .finally(() => {
                if (!this.shuttingDown) {
                  void this.runConsumer(topic, groupId, handler, options);
                }
              });
          }
        });
        await consumer.run({
          partitionsConsumedConcurrently:
            options.partitionsConsumedConcurrently ?? 1,
          eachMessage: async ({ message }) => {
            if (!message.value) return;
            let payload: T;
            try {
              payload = JSON.parse(message.value.toString()) as T;
            } catch (error) {
              this.logger.error(
                `Ignoring malformed message on ${topic}: ${
                  error instanceof Error ? error.message : String(error)
                }`,
              );
              return;
            }
            await handler(payload);
          },
        });
        this.logger.log(`Kafka consumer ${groupId} listening on ${topic}`);
        return;
      } catch (error) {
        this.consumers.delete(consumer);
        this.logger.error(
          `Kafka consumer ${groupId}/${topic} failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        await consumer.disconnect().catch(() => undefined);
        if (this.shuttingDown) return;
        attempt += 1;
        await delay(Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5)));
      }
    }
  }
}
