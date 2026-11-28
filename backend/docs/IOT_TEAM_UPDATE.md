# Backend update — IoT readings APIs

IoT sensor ingest + listing is implemented on the backend. I will wire the real APIs into the client (replace mocks across the app) in the next 2–3 days.

Until then, **Pushkar** — please continue your side of the development as planned.

## Routes

| Method | Path                         | Auth                   | Purpose                |
| ------ | ---------------------------- | ---------------------- | ---------------------- |
| `POST` | `/api/iot/readings`          | Public (no token)      | Device ingest          |
| `GET`  | `/api/iot/readings/:batchNo` | Public                 | Readings for one batch |
| `GET`  | `/api/org/iot-readings`      | Bearer + `x-org-id`    | Org-scoped list        |
| `GET`  | `/api/admin/iot-readings`    | Bearer (`super_admin`) | All readings           |

## Record reading — `POST /api/iot/readings`

```json
{
  "sensor_id": "DHT22_001",
  "batchNo": "DEMO-BATCH-INV",
  "temperature": 25.5,
  "humidity": 60.2,
  "location": {
    "latitude": 28.6139,
    "longitude": 77.209
  }
}
```

| Field         | Required | Notes                                                         |
| ------------- | -------- | ------------------------------------------------------------- |
| `sensor_id`   | Yes      | String, stored as-is                                          |
| `batchNo`     | Yes      | Batch number (not UUID)                                       |
| `temperature` | Yes      | Number or string (e.g. `"25.5°C"`)                            |
| `humidity`    | Yes      | Number or string (e.g. `"60.2%"`)                             |
| `location`    | No       | Object; `latitude` / `longitude` optional if location is sent |

- Temp / humidity / lat / long are normalized (strips degree, `%`, etc.).
- Success `200` · batch missing `404`.

## List / Scan — `GET /api/iot/readings/:batchNo`

Query params (all optional except path):

| Param       | Default | Notes                                           |
| ----------- | ------- | ----------------------------------------------- |
| `page`      | `1`     |                                                 |
| `limit`     | `50`    |                                                 |
| `sort`      | `desc`  | `asc` \| `desc` (latest first)                  |
| `sensorId`  | —       | Optional filter                                 |
| `startDate` | —       | If only this, filters `recordedAt >= startDate` |
| `endDate`   | —       | If only this, filters `recordedAt <= endDate`   |

### Scan UX

```
GET /api/iot/readings/{batchNo}?limit=1&sort=desc
```

Use `data.items[0].temperature` / `.humidity`. Inputs stay editable if empty/error.

### Example item

```json
{
  "id": "...",
  "sensorId": "DHT22_001",
  "batchNo": "DEMO-BATCH-INV",
  "temperature": 4.2,
  "humidity": 42.5,
  "latitude": 28.6139,
  "longitude": 77.209,
  "recordedAt": "..."
}
```

Response also includes `pagination` and `dateRange: { from, to }` (`null` when that bound was not sent).

## Notes for Frontend later

- Dispatch / receive / condition forms: add Scan → fill temp/humidity from `items[0]`; manual edit still allowed.
- Postman: `.postman/API.postman_collection.json` (IoT folder)

Thanks — backend side is in. Client real-API swap coming shortly.
