# roles permissions

SUPPORT_TICKETING requires support.ticket.view. Own requests require support.create and replies use support.update. Non-family agents need support.queue.<department> for their queue. support.ticket.manage handles all queues and escalations. Never derive ticket access from BOT_ASSISTANT.
