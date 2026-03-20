# Digital Notice Board Workflows

## 1. Create & Publish Notice

1. user creates notice
2. selects audience
3. sets publish time
4. uploads attachments
5. saves
6. system triggers delivery
7. logs delivery

---

## 2. Scheduled Notice

1. notice saved with future publish_at
2. scheduler picks it
3. publishes automatically
4. triggers delivery

---

## 3. Read Tracking

1. user opens notice
2. read logged
3. analytics updated

---

## 4. Acknowledgement Flow

1. notice requires acknowledgement
2. user clicks acknowledge
3. system logs
4. compliance updated

---

## 5. Display Mode Flow

1. screen loads display URL
2. fetch active notices
3. rotate content
4. auto-refresh periodically

---

## 6. Expiry Flow

1. notice reaches expire_at
2. auto-hidden from feed
3. archived for audit