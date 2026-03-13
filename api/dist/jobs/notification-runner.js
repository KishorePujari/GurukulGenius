import { processNotificationQueue } from '../services/notification-center-service.js';
import { runCommunicationScenariosSystem } from '../services/notification-scenarios-service.js';
export async function runNotificationRunner() {
    await runCommunicationScenariosSystem({
        scenarioCodes: ['LEAVE_PENDING_REMINDER', 'STAFF_DOC_EXPIRY'],
        dryRun: false
    });
    const out = await processNotificationQueue({ limit: 200 });
    if (!out.ok)
        return;
}
