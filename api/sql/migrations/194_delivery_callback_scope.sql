CREATE INDEX IF NOT EXISTS channel_delivery_provider_lookup
  ON channel_delivery_logs(provider_code,provider_message_id)
  WHERE status IN ('SENT','DELIVERED') AND provider_message_id IS NOT NULL;
