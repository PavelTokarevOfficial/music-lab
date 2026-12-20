import { Kafka } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'test-producer',
  brokers: [process.env.KAFKA_BROKERS || 'kafka:9092'],
  logLevel: 0,
});

const producer = kafka.producer();
await producer.connect();
console.log('PRODUCER CONNECTED');
await producer.send({
  topic: 'music.download.jobs',
  messages: [{ key: 'test', value: JSON.stringify({ trackId: 'test', deezerId: '1', title: 'Test', artist: 'Test' }) }],
});
console.log('MESSAGE SENT');
await producer.disconnect();
console.log('PRODUCER DISCONNECTED');
