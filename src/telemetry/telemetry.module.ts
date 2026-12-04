import { Injectable, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { getRegisteredSdk } from './telemetry.js';

/** Sends the last batch of spans once Nest has finished its own shutdown. */
@Injectable()
export class TelemetryShutdown implements OnApplicationShutdown {
  private readonly logger = new Logger(TelemetryShutdown.name);

  async onApplicationShutdown(): Promise<void> {
    const sdk = getRegisteredSdk();
    if (!sdk) return;
    try {
      await sdk.shutdown();
    } catch (error) {
      this.logger.warn({ err: error }, 'OpenTelemetry SDK did not shut down cleanly');
    }
  }
}

@Module({ providers: [TelemetryShutdown] })
export class TelemetryModule {}
